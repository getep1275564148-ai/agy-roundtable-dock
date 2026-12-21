#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PLUGIN_NAME = "agy-council";
const RULES_START_MARK = "<!-- AGY_COUNCIL_STATE_START -->";
const RULES_END_MARK = "<!-- AGY_COUNCIL_STATE_END -->";

const RUNTIME_FILES = [
  "plugin.json",
  "LICENSE",
  "README.md",
  "assets/logo.svg",
  "skills/council/SKILL.md",
  "src/council-helpers.mjs",
  "src/ui-i18n.mjs",
  "src/verdict-gate.mjs",
  "src/blocker-crosscheck.mjs",
  "src/prompt-profiles.mjs",
  "src/url-guard.mjs",
  "src/sse-aggregate.mjs",
  "src/file-lock.mjs",
  "src/secret-store.mjs",
  "src/provider-presets.mjs",
  "src/external-client.mjs",
  "src/provider-probe.mjs",
  "src/state-io.mjs",
  "src/state-store.mjs",
  "src/panel-styles.mjs",
  "src/panel-render.mjs",
  "src/panel-profiles-ui.mjs",
  "src/panel-html.mjs",
  "src/mcp-handlers.mjs",
  "src/mcp-server.mjs",
  "dist/mcp-server.mjs",
  "scripts/install.mjs",
  "sidecars/dock/overlay-helpers.mjs",
  "sidecars/dock/overlay-profiles.mjs",
  "sidecars/dock/overlay-styles.mjs",
  "sidecars/dock/overlay-script.mjs",
  "sidecars/dock/cdp-client.mjs",
  "sidecars/dock/server.mjs",
];

function getHomeDir() {
  if (process.platform === "win32") {
    return (
      process.env.USERPROFILE ||
      (process.env.HOMEDRIVE && process.env.HOMEPATH
        ? `${process.env.HOMEDRIVE}${process.env.HOMEPATH}`
        : "") ||
      process.env.HOME ||
      os.homedir()
    );
  }
  return process.env.HOME || process.env.USERPROFILE || os.homedir();
}

export function getTargetPluginDir() {
  return path.join(getHomeDir(), ".gemini", "config", "plugins", PLUGIN_NAME);
}

function testNodeCommand(cmd, extraEnv = {}, minMajor = 18) {
  try {
    const res = spawnSync(cmd, ["--version"], {
      env: { ...process.env, ...extraEnv },
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
    });
    if (res.status !== 0) return null;
    const ver = (res.stdout || "").trim();
    const m = /^v(\d+)\./.exec(ver);
    const major = m ? Number.parseInt(m[1], 10) : 0;
    return major >= minMajor ? ver : null;
  } catch {
    return null;
  }
}

export function detectNodeOrElectronRuntime() {
  // Prefer Node >= 22 so the Dock sidecar has native globalThis.WebSocket.
  const sysModern = testNodeCommand("node", {}, 22);
  if (sysModern) {
    return { command: "node", env: null, label: `node (${sysModern})` };
  }

  const candidates = [];
  if (process.execPath) candidates.push(process.execPath);
  if (process.platform === "win32") {
    const localApp = process.env.LOCALAPPDATA || path.join(getHomeDir(), "AppData", "Local");
    candidates.push(path.join(localApp, "Programs", "antigravity", "Antigravity.exe"));
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Antigravity.app/Contents/MacOS/Antigravity");
  } else {
    candidates.push("/usr/bin/antigravity", "/opt/Antigravity/antigravity");
  }

  const seen = new Set();
  const validBins = [];
  for (const bin of candidates) {
    if (!bin || seen.has(bin)) continue;
    seen.add(bin);
    if (!fsSync.existsSync(bin)) continue;
    validBins.push(bin);
    const verModern = testNodeCommand(bin, { ELECTRON_RUN_AS_NODE: "1" }, 22);
    if (verModern) {
      return {
        command: bin,
        env: { ELECTRON_RUN_AS_NODE: "1" },
        label: `${path.basename(bin)} via ELECTRON_RUN_AS_NODE (${verModern})`,
      };
    }
  }

  const sysLegacy = testNodeCommand("node", {}, 18);
  if (sysLegacy) {
    console.warn(`[WARN] 检测到系统 Node ${sysLegacy} (< 22)，核心 MCP 可用，但悬浮 Dock 胶囊需要 Node >= 22。`);
    return { command: "node", env: null, label: `node (${sysLegacy}, dock requires >=22)` };
  }
  for (const bin of validBins) {
    const ver = testNodeCommand(bin, { ELECTRON_RUN_AS_NODE: "1" }, 18);
    if (ver) {
      return {
        command: bin,
        env: { ELECTRON_RUN_AS_NODE: "1" },
        label: `${path.basename(bin)} via ELECTRON_RUN_AS_NODE (${ver})`,
      };
    }
  }
  throw new Error("未检测到 Node.js >= 18 或可用的 Antigravity 内核运行时。");
}

function buildMcpConfig(runtime) {
  const entry = {
    command: runtime.command,
    args: [
      "${PLUGIN_ROOT}/dist/mcp-server.mjs",
      "--data-dir=${PLUGIN_DATA}",
      "--plugin-root=${PLUGIN_ROOT}",
    ],
    tools: {
      council_panel: {
        eager: true,
      },
    },
  };
  if (runtime.env) {
    entry.env = runtime.env;
  }
  return { mcpServers: { council: entry } };
}

function buildSidecarConfig(runtime) {
  const cfg = {
    command: runtime.command,
    args: ["server.mjs"],
    restart_policy: "always",
    display_name: "圆桌顾问快捷按钮",
    description: "在 Antigravity 会话对话框附近渲染「圆桌顾问」一键呼出胶囊与悬浮会诊抽屉。",
    has_web_ui: false,
  };
  if (runtime.env) cfg.env = runtime.env;
  return cfg;
}

async function copyRulesPreservingState(srcRulesPath, destRulesPath) {
  const srcText = await fs.readFile(srcRulesPath, "utf8");
  let merged = srcText;
  try {
    const existing = await fs.readFile(destRulesPath, "utf8");
    const exStart = existing.indexOf(RULES_START_MARK);
    const exEnd = existing.indexOf(RULES_END_MARK);
    const srcStart = srcText.indexOf(RULES_START_MARK);
    const srcEnd = srcText.indexOf(RULES_END_MARK);
    if (exStart !== -1 && exEnd > exStart && srcStart !== -1 && srcEnd > srcStart) {
      const preservedBlock = existing.slice(exStart, exEnd + RULES_END_MARK.length);
      merged = `${srcText.slice(0, srcStart)}${preservedBlock}${srcText.slice(srcEnd + RULES_END_MARK.length)}`;
    }
  } catch {
    // Fresh install
  }
  await fs.mkdir(path.dirname(destRulesPath), { recursive: true });
  await fs.writeFile(destRulesPath, merged, "utf8");
}

export async function runSmokeTest(pluginDir, runtime) {
  const entryPath = path.join(pluginDir, "dist", "mcp-server.mjs");
  const tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "agy-council-smoke-"));
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(
        runtime.command,
        [entryPath, `--data-dir=${tempDataDir}`, `--plugin-root=${pluginDir}`],
        {
          env: { ...process.env, ...(runtime.env || {}) },
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
        }
      );

      let buf = "";
      let stderr = "";
      const seenIds = new Map();
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`MCP smoke test timed out. stderr=${stderr}`));
      }, 6000);

      child.stderr.on("data", (d) => {
        stderr += d.toString("utf8");
      });

      child.stdout.on("data", (chunk) => {
        buf += chunk.toString("utf8");
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);
            if (msg.id !== undefined) seenIds.set(msg.id, msg);
          } catch {
            // ignore non-json
          }
        }

        if (seenIds.has(1) && seenIds.has(2) && seenIds.has(3) && seenIds.has(4)) {
          clearTimeout(timer);
          try {
            const init = seenIds.get(1);
            const tools = seenIds.get(2);
            const res = seenIds.get(3);
            const call = seenIds.get(4);
            if (!init?.result?.serverInfo?.name) throw new Error("initialize failed");
            if (!tools?.result?.tools?.some((t) => t.name === "council_panel")) {
              throw new Error("tools/list missing council_panel");
            }
            const html = res?.result?.contents?.[0]?.text || "";
            if (!html.includes("ui/initialize") || !html.includes("2026-01-26")) {
              throw new Error("resources/read returned invalid MCP App HTML");
            }
            if (!call?.result?.structuredContent?.config?.mode) {
              throw new Error("council_panel({}) missing structuredContent");
            }
            child.kill();
            resolve();
          } catch (err) {
            child.kill();
            reject(err);
          }
        }
      });

      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });

      const send = (obj) => child.stdin.write(`${JSON.stringify(obj)}\n`);
      send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } });
      send({ jsonrpc: "2.0", method: "notifications/initialized", params: {} });
      send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
      send({ jsonrpc: "2.0", id: 3, method: "resources/read", params: { uri: "ui://agy-council/panel.html" } });
      send({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "council_panel", arguments: {} },
      });
    });
  } finally {
    await fs.rm(tempDataDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function refreshLanguageServerMcp() {
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !token) return { attempted: false, reason: "no-ls-env" };

  const [host, portStr] = addr.split(":");
  const port = Number.parseInt(portStr || "5387", 10);
  const payload = JSON.stringify({ serverName: "agy-council_council" });

  return new Promise((resolve) => {
    const req = http.request(
      {
        host: host || "127.0.0.1",
        port,
        path: "/exa.language_server_pb.LanguageServerService/RefreshMcpServers",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-codeium-csrf-token": token,
          "Content-Length": Buffer.byteLength(payload, "utf8"),
        },
        timeout: 4000,
      },
      (res) => {
        res.resume();
        resolve({ attempted: true, statusCode: res.statusCode });
      }
    );
    req.on("error", (err) => resolve({ attempted: true, error: err.message }));
    req.on("timeout", () => {
      req.destroy();
      resolve({ attempted: true, error: "timeout" });
    });
    req.write(payload);
    req.end();
  });
}

async function installCommand() {
  const targetDir = getTargetPluginDir();
  const runtime = detectNodeOrElectronRuntime();

  await fs.mkdir(targetDir, { recursive: true });
  for (const rel of RUNTIME_FILES) {
    const src = path.join(REPO_ROOT, rel);
    const dest = path.join(targetDir, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(src, dest);
  }
  await copyRulesPreservingState(
    path.join(REPO_ROOT, "rules", "AGENTS.md"),
    path.join(targetDir, "rules", "AGENTS.md")
  );
  await fs.writeFile(
    path.join(targetDir, "mcp_config.json"),
    `${JSON.stringify(buildMcpConfig(runtime), null, 2)}\n`,
    "utf8"
  );
  const sidecarDir = path.join(targetDir, "sidecars", "dock");
  await fs.mkdir(sidecarDir, { recursive: true });
  await fs.writeFile(
    path.join(sidecarDir, "sidecar.json"),
    `${JSON.stringify(buildSidecarConfig(runtime), null, 2)}\n`,
    "utf8"
  );

  await runSmokeTest(targetDir, runtime);
  const lsRes = await refreshLanguageServerMcp();

  console.log(`OK: agy-council 已安装到 ${targetDir}`);
  console.log(`- 运行时: ${runtime.label}`);
  console.log(`- MCP 冒烟检查: 通过 (tools/list + ui://agy-council/panel.html + council_panel)`);
  if (lsRes.attempted) {
    console.log(
      lsRes.error
        ? `- 热重载: 未连接 (${lsRes.error})，新建会话或重启 Antigravity 自动生效`
        : `- 热重载: RefreshMcpServers HTTP ${lsRes.statusCode}`
    );
  }
}

async function doctorCommand() {
  const targetDir = getTargetPluginDir();
  const runtime = detectNodeOrElectronRuntime();
  if (!fsSync.existsSync(path.join(targetDir, "plugin.json"))) {
    throw new Error(`未找到已安装插件: ${targetDir}`);
  }
  await runSmokeTest(targetDir, runtime);
  console.log(`OK: doctor 通过 (${targetDir}, runtime=${runtime.label})`);
}

async function statusCommand() {
  const targetDir = getTargetPluginDir();
  const installed = fsSync.existsSync(path.join(targetDir, "plugin.json"));
  console.log(JSON.stringify({ plugin: PLUGIN_NAME, targetDir, installed }, null, 2));
}

async function uninstallCommand() {
  const targetDir = getTargetPluginDir();
  if (!fsSync.existsSync(targetDir)) {
    console.log(`未安装: ${targetDir}`);
    return;
  }
  await fs.rm(targetDir, { recursive: true, force: true });
  console.log(`OK: 已移除 ${targetDir}`);
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  (process.platform === "win32"
    ? path.resolve(process.argv[1]).toLowerCase() ===
      path.resolve(fileURLToPath(import.meta.url)).toLowerCase()
    : path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url)));

if (isEntrypoint) {
  const sub = (process.argv[2] || "install").toLowerCase();
  const map = {
    install: installCommand,
    doctor: doctorCommand,
    status: statusCommand,
    uninstall: uninstallCommand,
  };
  const fn = map[sub];
  if (!fn) {
    console.error(`用法: install.mjs [install|doctor|status|uninstall]`);
    process.exit(1);
  }
  fn().catch((err) => {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
