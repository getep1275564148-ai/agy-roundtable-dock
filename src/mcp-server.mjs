import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PANEL_URI,
  buildToolDefinitions,
  handleCallExternal,
  handleManageProfiles,
  handleManageProvider,
  makeToolError,
  summarizeSnapshotForModel,
} from "./mcp-handlers.mjs";
import { renderPanelHtml } from "./panel-html.mjs";
import { createPromptProfileStore } from "./prompt-profiles.mjs";
import { createCouncilStore } from "./state-store.mjs";

export { PANEL_URI };
function readPluginVersion() {
  try {
    const manifest = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../plugin.json");
    const parsed = JSON.parse(fsSync.readFileSync(manifest, "utf8"));
    if (typeof parsed?.version === "string" && parsed.version.trim()) return parsed.version.trim();
  } catch {}
  return "0.3.2";
}

const MAX_FRAME_BYTES = 16 * 1024 * 1024;
const SERVER_INFO = { name: "agy-council", version: readPluginVersion() };

function parseCliArgs(argv) {
  let dataDir = "";
  let pluginRoot = "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--data-dir=")) dataDir = arg.slice("--data-dir=".length);
    else if (arg === "--data-dir" && i + 1 < argv.length) dataDir = argv[++i];
    else if (arg.startsWith("--plugin-root=")) pluginRoot = arg.slice("--plugin-root=".length);
    else if (arg === "--plugin-root" && i + 1 < argv.length) pluginRoot = argv[++i];
  }
  const home = os.homedir() || ".";
  return {
    dataDir: (dataDir || String(process.env.ROUNDTABLE_DATA_DIR || "").trim()) ? path.resolve(dataDir || String(process.env.ROUNDTABLE_DATA_DIR || "").trim()) : path.join(home, ".gemini", "cache", "agy-council"),
    pluginRoot: pluginRoot ? path.resolve(pluginRoot) : "",
  };
}

export function createCouncilDispatcher({ dataDir, pluginRoot } = {}) {
  const store = createCouncilStore({ dataDir, pluginRoot });
  const profileStore = createPromptProfileStore({ dataDir });
  const tools = buildToolDefinitions();
  const allowedCouncilKeys = new Set(Object.keys(tools[0].inputSchema.properties || {}));
  let cachedHtml = "";
  const withProfiles = (snap) => (snap && typeof snap === "object" ? { ...snap, promptProfiles: profileStore.getSnapshot() } : snap);

  function getHtml() {
    if (!cachedHtml) cachedHtml = renderPanelHtml();
    return cachedHtml;
  }

  async function handleToolCall(name, rawArgs) {
    const args = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? rawArgs : {};

    if (name === "app_get_state") {
      const snapshot = withProfiles(store.getSnapshot(args.sessionId));
      return { content: [{ type: "text", text: summarizeSnapshotForModel(snapshot) }], structuredContent: snapshot };
    }
    if (name === "app_set_config") {
      const res = await store.setConfig(args);
      if (!res.ok) return makeToolError(res.error);
      const snapshot = withProfiles(res.snapshot);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(snapshot) }], structuredContent: snapshot };
    }
    if (name === "app_manage_provider") {
      const res = await handleManageProvider(store, args);
      if (res?.structuredContent?.config) res.structuredContent = withProfiles(res.structuredContent);
      return res;
    }
    if (name === "app_manage_profiles") return handleManageProfiles(profileStore, store, args);
    if (name === "app_control") {
      const res = await store.controlSession(args);
      if (!res.ok) return makeToolError(res.error);
      const snapshot = withProfiles(res.snapshot);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(snapshot) }], structuredContent: snapshot };
    }
    if (name !== "council_panel") return makeToolError(`未知工具: ${name}`);

    const unknownKeys = Object.keys(args).filter((k) => !allowedCouncilKeys.has(k));
    if (unknownKeys.length > 0) {
      return makeToolError(`council_panel 存在未声明参数: ${unknownKeys.join(", ")}`);
    }

    const op = typeof args.op === "string" && args.op.trim() ? args.op.trim() : "get";
    if (op === "get") {
      const snapshot = withProfiles(store.getSnapshot(args.sessionId));
      return { content: [{ type: "text", text: summarizeSnapshotForModel(snapshot) }], structuredContent: snapshot };
    }
    if (op === "set_config") {
      const res = await store.setConfig(args);
      if (!res.ok) return makeToolError(res.error);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { note: "已更新配置" }) }], structuredContent: res.snapshot };
    }
    if (op === "sync_models") {
      const res = await store.syncModels(args.models, args.sessionId);
      return {
        content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { note: `已同步 ${res.claudeModels.length} 个真实可用 Claude 模型` }) }],
        structuredContent: res.snapshot,
      };
    }
    if (op === "await_approval") {
      const res = await store.awaitApproval(args);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot) }], structuredContent: res.snapshot };
    }
    if (op === "await_next_round") {
      const res = await store.awaitNextRound(args);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { note: "本轮已暂停，等待用户点击继续下一轮或转自动多轮" }) }], structuredContent: res.snapshot };
    }
    if (op === "begin") {
      const res = await store.beginSession(args);
      if (!res.ok) return makeToolError(res.error, { code: res.code, limit: res.limit, actual: res.actual });
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { blindBriefMissing: res.blindBriefMissing }) }], structuredContent: res.snapshot };
    }
    if (op === "round") {
      const res = await store.appendRound(args);
      if (!res.ok) return makeToolError(res.error);
      return {
        content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { abortedByOff: res.abortedByOff, pendingUserInterjection: res.pendingUserInterjection }) }],
        structuredContent: res.snapshot,
      };
    }
    if (op === "call_external") {
      const res = await handleCallExternal(store, args, profileStore);
      if (res?.structuredContent?.config) res.structuredContent = withProfiles(res.structuredContent);
      return res;
    }
    if (op === "conclude") {
      const res = await store.concludeSession(args);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { note: "会诊已收口休眠" }) }], structuredContent: res.snapshot };
    }
    if (op === "mark_reset") {
      const res = await store.controlSession({ sessionId: args.sessionId, control: "reset" });
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { note: "已标记重开空白顾问" }) }], structuredContent: res.snapshot };
    }
    if (op === "error") {
      const res = await store.recordError(args);
      return { content: [{ type: "text", text: summarizeSnapshotForModel(res.snapshot, { note: `异常: ${args.error}` }) }], structuredContent: res.snapshot };
    }
    return makeToolError(`不支持的操作 op=${op}`);
  }

  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
      return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
    }
    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;
    if (typeof method !== "string") {
      return isNotification ? null : { jsonrpc: "2.0", id, error: { code: -32600, message: "Missing method" } };
    }
    if (method === "notifications/initialized" || method.startsWith("notifications/")) return null;

    try {
      if (method === "initialize") {
        const clientProto = typeof params?.protocolVersion === "string" ? params.protocolVersion : "2025-03-26";
        return {
          jsonrpc: "2.0",
          id,
          result: { protocolVersion: clientProto, capabilities: { tools: {}, resources: {} }, serverInfo: SERVER_INFO },
        };
      }
      if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
      if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools } };
      if (method === "tools/call") {
        const toolName = typeof params?.name === "string" ? params.name : "";
        const result = await handleToolCall(toolName, params?.arguments);
        return { jsonrpc: "2.0", id, result };
      }
      if (method === "resources/list") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            resources: [
              { uri: PANEL_URI, name: "圆桌顾问面板", description: "圆桌顾问多模型会诊与档位控制面板", mimeType: "text/html;profile=mcp-app", _meta: { ui: { prefersBorder: false } } },
            ],
          },
        };
      }
      if (method === "resources/read") {
        const uri = typeof params?.uri === "string" ? params.uri : "";
        if (uri !== PANEL_URI) return { jsonrpc: "2.0", id, error: { code: -32002, message: `Resource not found: ${uri}` } };
        return {
          jsonrpc: "2.0",
          id,
          result: { contents: [{ uri: PANEL_URI, mimeType: "text/html;profile=mcp-app", text: getHtml(), _meta: { ui: { prefersBorder: false } } }] },
        };
      }
      return isNotification ? null : { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
    } catch (err) {
      return isNotification ? null : { jsonrpc: "2.0", id, error: { code: -32603, message: err instanceof Error ? err.message : "Internal error" } };
    }
  }

  return { handleMessage };
}

export function attachStdioTransport(dispatcher, input = process.stdin, output = process.stdout) {
  let buffer = Buffer.alloc(0);
  let inFlight = 0;
  let closed = false;

  const writePayload = (payload, useContentLength) => {
    if (closed) return;
    const serialized = JSON.stringify(payload);
    if (useContentLength) output.write(`Content-Length: ${Buffer.byteLength(serialized, "utf8")}\r\n\r\n${serialized}`);
    else output.write(`${serialized}\n`);
  };

  const dispatchJsonText = (jsonText, useContentLength) => {
    let parsed;
    try { parsed = JSON.parse(jsonText); } catch {
      writePayload({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, useContentLength);
      return;
    }
    inFlight += 1;
    const done = () => {
      inFlight -= 1;
      if (closed && inFlight === 0) setTimeout(() => process.exit(0), 100).unref();
    };
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        writePayload({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } }, useContentLength);
        done();
        return;
      }
      Promise.all(parsed.map((item) => dispatcher.handleMessage(item)))
        .then((responses) => {
          const nonNull = responses.filter((r) => r !== null);
          if (nonNull.length > 0) writePayload(nonNull, useContentLength);
        })
        .finally(done);
      return;
    }
    dispatcher.handleMessage(parsed).then((response) => { if (response !== null) writePayload(response, useContentLength); }).finally(done);
  };

  const drainBuffer = () => {
    while (buffer.length > 0) {
      let offset = 0;
      while (offset < buffer.length && (buffer[offset] === 10 || buffer[offset] === 13)) offset += 1;
      if (offset > 0) { buffer = buffer.subarray(offset); if (buffer.length === 0) break; }
      const probe = buffer.subarray(0, 16).toString("latin1").toLowerCase();
      if (probe.startsWith("content-length:") || probe.startsWith("content-type:")) {
        const headerScan = buffer.subarray(0, Math.min(buffer.length, 16384)).toString("latin1");
        const sep = /\r?\n\r?\n/.exec(headerScan);
        if (!sep) break;
        const clMatch = /^content-length:[ \t]*(\d+)[ \t]*\r?$/im.exec(headerScan.slice(0, sep.index));
        if (!clMatch) {
          writePayload({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Content-Length" } }, true);
          buffer = buffer.subarray(sep.index + sep[0].length);
          continue;
        }
        const len = Number(clMatch[1]);
        if (!Number.isSafeInteger(len) || len < 0 || len > MAX_FRAME_BYTES) { buffer = Buffer.alloc(0); break; }
        const bodyStart = sep.index + sep[0].length;
        if (buffer.length < bodyStart + len) break;
        const body = buffer.subarray(bodyStart, bodyStart + len).toString("utf8");
        buffer = buffer.subarray(bodyStart + len);
        dispatchJsonText(body, true);
        continue;
      }
      const nlIdx = buffer.indexOf(10);
      if (nlIdx === -1) break;
      const line = buffer.subarray(0, nlIdx).toString("utf8").trim();
      buffer = buffer.subarray(nlIdx + 1);
      if (line) dispatchJsonText(line, false);
    }
  };

  const onShutdown = () => {
    if (closed) return;
    closed = true;
    if (inFlight === 0) { output.end?.(); setTimeout(() => process.exit(0), 80).unref(); }
  };

  input.on("data", (chunk) => {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    buffer = buffer.length === 0 ? buf : Buffer.concat([buffer, buf]);
    drainBuffer();
  });
  input.on("end", onShutdown);
  input.on("close", onShutdown);
  input.on("error", onShutdown);
  process.on("SIGINT", onShutdown);
  process.on("SIGTERM", onShutdown);
  if (process.platform === "win32") process.on("SIGBREAK", onShutdown);
}

function isSameEntrypoint(argPath, metaUrl) {
  if (!argPath) return false;
  const a = path.resolve(argPath);
  const b = path.resolve(fileURLToPath(metaUrl));
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

export function startServer(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);
  const dispatcher = createCouncilDispatcher(opts);
  attachStdioTransport(dispatcher);
}

if (isSameEntrypoint(process.argv[1], import.meta.url)) {
  startServer();
}
