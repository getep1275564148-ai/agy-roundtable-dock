#!/usr/bin/env node
/**
 * Loopback-only (127.0.0.1) Visual Roundtable Control Panel server for DSH.
 * Reuses src/panel-html.mjs inside a token-authenticated host shell bridged to
 * POST /rpc -> dshDispatcher.handleMessage(), giving DSH users the full bilingual
 * roundtable UI (providers, seats, mode, cadence, live stream, interject/pause).
 */
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderPanelHtml } from "../../src/panel-html.mjs";

const MAX_RPC_BODY = 1024 * 1024;

function buildHostShellHtml(token) {
  const safeTok = JSON.stringify(token);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Roundtable Advisor — DSH Control Panel</title>
<style>
html, body { margin: 0; padding: 0; height: 100%; background: #0f1117; color: #e6edf3; font-family: system-ui, sans-serif; }
.bar { display: flex; align-items: center; justify-content: space-between; padding: 8px 14px; background: #161b22; border-bottom: 1px solid #30363d; font-size: 13px; }
.badge { background: #1f6feb; color: #fff; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
iframe { display: block; width: 100%; height: calc(100vh - 38px); border: 0; }
</style>
</head>
<body>
<div class="bar">
  <span><strong>Roundtable Advisor</strong> · DeepSeek Harness (DSH) Panel</span>
  <span class="badge">External Seats · Localhost Only</span>
</div>
<iframe id="panel-frame" src="/panel?token=${encodeURIComponent(token)}"></iframe>
<script>
(function () {
  const TOKEN = ${safeTok};
  const frame = document.getElementById("panel-frame");
  window.addEventListener("message", async (event) => {
    if (event.source !== frame.contentWindow) return;
    const msg = event.data;
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;
    if (msg.method === "ui/initialize") {
      frame.contentWindow.postMessage({
        jsonrpc: "2.0",
        id: msg.id,
        result: { protocolVersion: "2026-01-26", hostCapabilities: {}, hostContext: { theme: "dark" } },
      }, "*");
      return;
    }
    if (msg.method === "ui/notifications/initialized" || msg.method === "ui/notifications/size-changed") return;
    if (msg.method === "tools/call") {
      try {
        const res = await fetch("/rpc", {
          method: "POST",
          headers: { "content-type": "application/json", "x-dsh-token": TOKEN },
          body: JSON.stringify(msg),
        });
        const data = await res.json();
        frame.contentWindow.postMessage(data, "*");
      } catch (err) {
        frame.contentWindow.postMessage({
          jsonrpc: "2.0",
          id: msg.id,
          error: { code: -32603, message: err && err.message ? err.message : "RPC failed" },
        }, "*");
      }
    }
  });
})();
</script>
</body>
</html>`;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_RPC_BODY) {
        reject(new Error("RPC body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

export async function startDshPanelServer({ dispatcher, port = 0, token = "" } = {}) {
  if (!dispatcher || typeof dispatcher.handleMessage !== "function") {
    throw new Error("startDshPanelServer requires a valid dispatcher");
  }
  const authToken = token || crypto.randomBytes(24).toString("hex");
  const panelHtml = renderPanelHtml();
  const shellHtml = buildHostShellHtml(authToken);

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || "/", "http://127.0.0.1");
    const qToken = urlObj.searchParams.get("token") || "";
    const hToken = String(req.headers["x-dsh-token"] || "");

    if (req.method === "GET" && urlObj.pathname === "/") {
      if (qToken !== authToken) {
        res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
        res.end("Forbidden: missing or invalid panel token");
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(shellHtml);
      return;
    }

    if (req.method === "GET" && urlObj.pathname === "/panel") {
      if (qToken !== authToken) {
        res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(panelHtml);
      return;
    }

    if (req.method === "POST" && urlObj.pathname === "/rpc") {
      if (hToken !== authToken) {
        res.writeHead(403, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized" } }));
        return;
      }
      try {
        const msg = await readJsonBody(req);
        const rpcRes = await dispatcher.handleMessage(msg);
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(rpcRes || { jsonrpc: "2.0", id: msg?.id ?? null, result: {} }));
      } catch (err) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }));
      }
      return;
    }

    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not Found");
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const url = `http://127.0.0.1:${actualPort}/?token=${authToken}`;

  return {
    server,
    port: actualPort,
    token: authToken,
    url,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

function isSameEntrypoint(argPath, metaUrl) {
  if (!argPath) return false;
  const a = path.resolve(argPath);
  const b = path.resolve(fileURLToPath(metaUrl));
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

if (isSameEntrypoint(process.argv[1], import.meta.url)) {
  const { createDshDispatcher, parseDshArgs } = await import("./dsh-mcp-entry.mjs");
  const parsed = parseDshArgs(process.argv.slice(2));
  const portArg = process.argv.find((a) => a.startsWith("--panel-port="));
  const port = portArg ? Number(portArg.slice("--panel-port=".length)) || 0 : 0;
  const dispatcher = createDshDispatcher(parsed);
  const handle = await startDshPanelServer({ dispatcher, port });
  process.stdout.write(`[agy-roundtable:dsh-panel] listening at ${handle.url}\n`);
  process.stdout.write(`[agy-roundtable:dsh-panel] dataDir: ${parsed.dataDir}\n`);
}
