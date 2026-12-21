/**
 * Loopback-only CDP client that attaches to Antigravity renderer pages,
 * keeps the composer dock overlay alive, and bridges UI actions to state-store.
 */
import fsSync from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { buildOverlayRuntimeCode } from "./overlay-script.mjs";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const ALLOWED_TARGET_SCHEMES = new Set(["vscode-webview:", "vscode-file:"]);
const MAX_CDP_JSON_BYTES = 1024 * 1024;
const TRUSTED_BROWSER_RE = /\b(?:Chrome|Chromium|Electron|Antigravity)\//i;
const BINDING_NAME = "__agyCouncilInvoke";
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function extractConvIdFromUrl(url) {
  const m = String(url || "").match(UUID_RE);
  return m ? m[0] : "";
}

export function resolveDevToolsPortCandidates({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
} = {}) {
  const candidates = [];
  if (platform === "win32") {
    const appData = env.APPDATA || path.join(home, "AppData", "Roaming");
    candidates.push(
      path.join(appData, "Antigravity", "DevToolsActivePort"),
      path.join(appData, "Antigravity - Insiders", "DevToolsActivePort"),
      path.join(appData, "Antigravity IDE", "DevToolsActivePort")
    );
  } else if (platform === "darwin") {
    const base = path.join(home, "Library", "Application Support");
    candidates.push(
      path.join(base, "Antigravity", "DevToolsActivePort"),
      path.join(base, "Antigravity - Insiders", "DevToolsActivePort"),
      path.join(base, "Antigravity IDE", "DevToolsActivePort")
    );
  } else {
    const xdg = env.XDG_CONFIG_HOME || path.join(home, ".config");
    candidates.push(
      path.join(xdg, "Antigravity", "DevToolsActivePort"),
      path.join(xdg, "antigravity", "DevToolsActivePort"),
      path.join(xdg, "Antigravity - Insiders", "DevToolsActivePort"),
      path.join(home, ".gemini", "antigravity", "DevToolsActivePort")
    );
  }
  return candidates;
}

export function isAllowedTargetUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl) return false;
  if (rawUrl.startsWith("devtools://") || rawUrl.startsWith("chrome://") || rawUrl === "about:blank") return false;
  try {
    const u = new URL(rawUrl);
    if (ALLOWED_TARGET_SCHEMES.has(u.protocol)) return true;
    if (u.protocol === "http:" || u.protocol === "https:") {
      return LOOPBACK_HOSTS.has(u.hostname.toLowerCase());
    }
    return false;
  } catch {
    return false;
  }
}

export function filterLoopbackPageTargets(targets, port) {
  if (!Array.isArray(targets)) return [];
  return targets.filter((t) => {
    if (!t || t.type !== "page" || typeof t.id !== "string" || !t.id) return false;
    if (!isAllowedTargetUrl(t.url)) return false;
    if (typeof t.webSocketDebuggerUrl !== "string") return false;
    try {
      const ws = new URL(t.webSocketDebuggerUrl);
      return (
        ws.protocol === "ws:" &&
        Number(ws.port) === Number(port) &&
        LOOPBACK_HOSTS.has(ws.hostname.toLowerCase()) &&
        ws.pathname === `/devtools/page/${t.id}` &&
        !ws.username &&
        !ws.password
      );
    } catch {
      return false;
    }
  });
}

function fetchJsonLoopback(port, urlPath, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      { host: "127.0.0.1", port: Number(port), path: urlPath, timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = "";
        let bytes = 0;
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          bytes += Buffer.byteLength(chunk, "utf8");
          if (bytes > MAX_CDP_JSON_BYTES) {
            req.destroy(new Error("CDP JSON response exceeded size limit"));
            return;
          }
          body += chunk;
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error("timeout"));
    });
  });
}

export function isTrustedBrowserVersion(info) {
  return Boolean(info && typeof info.Browser === "string" && TRUSTED_BROWSER_RE.test(info.Browser));
}

export function createCdpDockClient({ store, ownerId = Date.now(), onInvoke, onLog } = {}) {
  const sockets = new Map();
  const bundle = buildOverlayRuntimeCode({ ownerId, bindingName: BINDING_NAME });
  let stopped = false;
  let busy = false;
  let timer = null;
  const log = (ev, detail = "") => { try { onLog?.(ev, detail); } catch {} };

  const retire = (id) => {
    const entry = sockets.get(id);
    if (!entry) return;
    sockets.delete(id);
    for (const [, cb] of entry.pending) {
      try {
        cb({ error: { message: "closed" } });
      } catch {}
    }
    entry.pending.clear();
    try {
      entry.ws.close();
    } catch {}
  };

  const command = (entry, method, params = {}, timeoutMs = 5000) =>
    new Promise((resolve) => {
      if (entry.ws.readyState !== 1) return resolve(null);
      const id = ++entry.seq;
      const t = setTimeout(() => {
        entry.pending.delete(id);
        resolve(null);
      }, timeoutMs);
      entry.pending.set(id, (msg) => {
        clearTimeout(t);
        resolve(msg?.error ? null : msg?.result ?? {});
      });
      entry.ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async (entry, expression) => {
    const res = await command(entry, "Runtime.evaluate", {
      expression,
      returnByValue: true,
    });
    return res?.result?.value;
  };

  const connectTarget = async (target) => {
    if (typeof globalThis.WebSocket !== "function") {
      throw new Error("WebSocket global unavailable");
    }
    const ws = new globalThis.WebSocket(target.webSocketDebuggerUrl);
    const entry = {
      id: target.id,
      ws,
      seq: 0,
      pending: new Map(),
      lastSnapJson: "",
    };

    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("ws connect timeout")), 4000);
      ws.addEventListener("open", () => {
        clearTimeout(t);
        resolve();
      });
      ws.addEventListener("error", (err) => {
        clearTimeout(t);
        reject(err instanceof Error ? err : new Error("ws error"));
      });
    });

    ws.addEventListener("message", (event) => {
      try {
        const msg = JSON.parse(String(event.data || ""));
        if (msg.id && entry.pending.has(msg.id)) {
          const cb = entry.pending.get(msg.id);
          entry.pending.delete(msg.id);
          cb(msg);
          return;
        }
        if (msg.method === "Runtime.bindingCalled" && msg.params?.name === BINDING_NAME) {
          Promise.resolve(onInvoke?.(msg.params.payload))
            .then((snap) => {
              if (snap) pushSnapshotToAll(snap, "", Boolean(snap._actionResult || snap.fetchedModels));
            })
            .catch(() => {});
        }
      } catch {}
    });

    ws.addEventListener("close", () => {
      log("ws-close", `target=${target.id}`);
      retire(target.id);
    });
    sockets.set(target.id, entry);
    await command(entry, "Runtime.enable", {});
    await command(entry, "Runtime.addBinding", { name: BINDING_NAME });
    return entry;
  };

  const pushSnapshotToAll = (snapshot, targetSessionId = "", force = false) => {
    const snapJson = JSON.stringify(snapshot);
    for (const entry of sockets.values()) {
      if (targetSessionId && entry.convId && entry.convId !== targetSessionId) continue;
      if (!force && entry.lastSnapJson === snapJson) continue;
      entry.lastSnapJson = snapJson;
      void evaluate(entry, `globalThis.__agyCouncilDock?.updateState(${snapJson})`);
    }
  };

  const notifyAll = (msg, isErr = false) => {
    for (const entry of sockets.values()) {
      void evaluate(entry, `globalThis.__agyCouncilDock?.notify(${JSON.stringify(msg)}, ${Boolean(isErr)})`);
    }
  };

  const listActivePages = async () => {
    const files = resolveDevToolsPortCandidates();
    const ports = new Set();
    for (const file of files) {
      try {
        const firstLine = fsSync.readFileSync(file, "utf8").split(/\r?\n/)[0].trim();
        if (/^\d{1,5}$/.test(firstLine)) ports.add(firstLine);
      } catch {}
    }
    for (const port of ports) {
      try {
        const versionInfo = await fetchJsonLoopback(port, "/json/version");
        if (!isTrustedBrowserVersion(versionInfo)) continue;
        const targets = await fetchJsonLoopback(port, "/json/list");
        const pages = filterLoopbackPageTargets(targets, port);
        if (pages.length > 0) return pages;
      } catch {}
    }
    return [];
  };

  const tick = async () => {
    if (stopped || busy) return;
    busy = true;
    try {
      const pages = await listActivePages();
      const pageIds = new Set(pages.map((p) => p.id));
      for (const id of sockets.keys()) {
        if (!pageIds.has(id)) {
          log("target-gone", `target=${id}`);
          retire(id);
        }
      }
      if (pages.length === 0) return;

      const snap = store.getSnapshot();
      const snapJson = JSON.stringify(snap);

      for (const target of pages) {
        if (stopped) break;
        try {
          const entry = sockets.get(target.id) || (await connectTarget(target));
          const pageUrl = await evaluate(entry, "String(window.location.href || '')");
          const convId = extractConvIdFromUrl(pageUrl || target.url);
          entry.convId = convId;
          const pageSnap = convId ? store.getSnapshot(convId) : snap;
          const pageSnapJson = JSON.stringify(pageSnap);
          const status = await evaluate(
            entry,
            "globalThis.__agyCouncilDock ? { owner: globalThis.__agyCouncilDock.owner } : null"
          );
          if (status && status.owner > ownerId) {
            log("owner-superseded", `otherOwner=${status.owner}`);
            await stop("owner-superseded");
            return;
          }
          if (!status || status.owner !== ownerId) {
            const installed = await evaluate(entry, bundle.code);
            if (installed === "superseded") {
              log("installed-superseded", `target=${target.id}`);
              await stop("installed-superseded");
              return;
            }
            entry.lastSnapJson = "";
          }
          if (entry.lastSnapJson !== pageSnapJson) {
            await evaluate(entry, `globalThis.__agyCouncilDock?.updateState(${pageSnapJson})`);
            entry.lastSnapJson = pageSnapJson;
          }
        } catch {
          retire(target.id);
        }
      }
    } finally {
      busy = false;
    }
  };

  const start = () => {
    if (timer) return;
    timer = setInterval(() => void tick(), 1500);
    void tick();
  };

  const stop = async (reason = "manual") => {
    if (stopped) return;
    stopped = true;
    log("client-stop", `reason=${reason} sockets=${sockets.size}`);
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    await Promise.all(
      [...sockets.entries()].map(async ([id, entry]) => {
        try {
          await evaluate(
            entry,
            `globalThis.__agyCouncilDock?.owner === ${JSON.stringify(ownerId)} && globalThis.__agyCouncilDock.dispose()`
          );
        } finally {
          retire(id);
        }
      })
    );
  };

  return { start, stop, tick, pushSnapshotToAll, notifyAll };
}
