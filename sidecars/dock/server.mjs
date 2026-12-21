/**
 * Standalone sidecar process that hosts the composer dock CDP injector
 * and keeps state synchronized with the MCP server via state.json.
 */
import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchProviderModels, testExternalProvider } from "../../src/external-client.mjs";
import { formatProbeSummary, probeExternalProvider } from "../../src/provider-probe.mjs";
import { createPromptProfileStore } from "../../src/prompt-profiles.mjs";
import { createCouncilStore } from "../../src/state-store.mjs";
import { createCdpDockClient } from "./cdp-client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "../..");

function resolveDataDir() {
  if (process.env.PLUGIN_DATA && process.env.PLUGIN_DATA.trim()) {
    return path.resolve(process.env.PLUGIN_DATA.trim());
  }
  const home =
    process.platform === "win32"
      ? process.env.USERPROFILE || os.homedir()
      : process.env.HOME || os.homedir();
  return path.join(home, ".gemini", "antigravity", "plugin_data", "agy-council");
}

export function startDockSidecar() {
  const dataDir = resolveDataDir();
  const diagPath = path.join(dataDir, "dock-diag.log");
  const ownerId = Date.now();
  const diagLog = (event, detail = "") => {
    let fd = null;
    try {
      fsSync.mkdirSync(dataDir, { recursive: true });
      fd = fsSync.openSync(diagPath, "a+");
      const st = fsSync.fstatSync(fd);
      if (st.size > 256 * 1024) fsSync.ftruncateSync(fd, 0);
      const line = `${new Date().toISOString()} pid=${process.pid} ppid=${process.ppid} owner=${ownerId} ${event}${detail ? ` ${detail}` : ""}\n`;
      fsSync.writeSync(fd, line, null, "utf8");
    } catch {} finally {
      if (fd !== null) {
        try { fsSync.closeSync(fd); } catch {}
      }
    }
  };
  const store = createCouncilStore({ dataDir, pluginRoot: PLUGIN_ROOT });
  const profileStore = createPromptProfileStore({ dataDir });
  const storeWithProfiles = {
    ...store,
    getSnapshot: (sid) => ({ ...store.getSnapshot(sid), promptProfiles: profileStore.getSnapshot() }),
  };
  let client = null;
  diagLog("start", `node=${process.version}`);

  const buildActionReply = (sessionId, action, ok, error, reqId, extra = {}) => ({
    ...storeWithProfiles.getSnapshot(sessionId),
    ...extra,
    _actionResult: { action, ok, error: error || "", reqId: reqId || "" },
  });

  client = createCdpDockClient({
    store: storeWithProfiles,
    ownerId,
    onLog: diagLog,
    onInvoke: async (rawPayload) => {
      let msg;
      try {
        msg = JSON.parse(String(rawPayload || "{}"));
      } catch {
        return null;
      }
      try {
        if (msg.action === "setConfig") {
          const res = await store.setConfig({
            mode: msg.mode,
            cadence: msg.cadence,
            maxAutoRounds: msg.maxAutoRounds,
            selectedModel: msg.selectedModel,
            selectedSeats: msg.selectedSeats,
            uiDensity: msg.uiDensity,
            uiLocale: msg.uiLocale,
            briefCharLimit: msg.briefCharLimit,
            bypassArmorForAdvisor: msg.bypassArmorForAdvisor,
            sessionId: msg.sessionId,
          });
          if (!res.ok) { client?.notifyAll(res.error || "配置更新失败", true); return buildActionReply(msg.sessionId, "setConfig", false, res.error, msg.reqId); }
          return buildActionReply(msg.sessionId, "setConfig", true, "", msg.reqId);
        }
        if (msg.action === "fetchModels") {
          let apiKey = typeof msg.apiKey === "string" ? msg.apiKey.trim() : "";
          let protocol = msg.protocol || "openai";
          let baseUrl = msg.baseUrl;
          if (msg.id) {
            const auth = store.getExternalProviderAuth(msg.id);
            if (auth) {
              if (!apiKey) apiKey = auth.apiKey;
              if (!baseUrl) baseUrl = auth.provider.baseUrl;
              if (!msg.protocol) protocol = auth.provider.protocol;
            }
          }
          try {
            const res = await fetchProviderModels({ protocol, baseUrl, apiKey });
            if (msg.id) await store.setExternalProviderModels(msg.id, res.models);
            client?.notifyAll(`已拉取 ${res.models.length} 个模型，请从下拉列表选择`);
            return buildActionReply(msg.sessionId, "fetchModels", true, "", msg.reqId, {
              fetchedModels: res.models,
              fetchedSource: msg.source || "form",
              fetchedReqId: msg.reqId || "",
            });
          } catch (err) {
            const errText = err instanceof Error ? err.message : String(err);
            client?.notifyAll(errText, true);
            return buildActionReply(msg.sessionId, "fetchModels", false, errText, msg.reqId);
          }
        }
        if (msg.action === "switchExtModel") {
          const res = await store.switchExternalModel(msg.id, msg.modelId, msg.effort);
          if (!res.ok) { client?.notifyAll(res.error || "切换失败", true); return buildActionReply(msg.sessionId, "switchExtModel", false, res.error, msg.reqId); }
          return buildActionReply(msg.sessionId, "switchExtModel", true, "", msg.reqId);
        }
        if (msg.action === "importPlugin") {
          const res = await store.importProviderPlugins(msg.pluginJson || "");
          if (!res.ok) { client?.notifyAll(res.error || "导入失败", true); return buildActionReply(msg.sessionId, "importPlugin", false, res.error, msg.reqId); }
          client?.notifyAll(`已导入 ${res.imported.length} 个供应商插件`);
          return buildActionReply(msg.sessionId, "importPlugin", true, "", msg.reqId);
        }
        if (msg.action === "removePlugin") {
          const res = await store.removeProviderPlugin(msg.id);
          if (!res.ok) { client?.notifyAll(res.error || "移除失败", true); return buildActionReply(msg.sessionId, "removePlugin", false, res.error, msg.reqId); }
          client?.notifyAll("已移除自定义供应商插件");
          return buildActionReply(msg.sessionId, "removePlugin", true, "", msg.reqId);
        }
        if (msg.action === "saveProvider") {
          const res = await store.saveExternalProvider(msg);
          if (!res.ok) { client?.notifyAll(res.error || "保存失败", true); return buildActionReply(msg.sessionId, "saveProvider", false, res.error, msg.reqId); }
          client?.notifyAll("已保存 API 模型并加入圆桌");
          return buildActionReply(msg.sessionId, "saveProvider", true, "", msg.reqId);
        }
        if (msg.action === "deleteProvider") {
          const res = await store.deleteExternalProvider(msg.id);
          if (!res.ok) { client?.notifyAll(res.error || "删除失败", true); return buildActionReply(msg.sessionId, "deleteProvider", false, res.error, msg.reqId); }
          client?.notifyAll("已移除外部模型");
          return buildActionReply(msg.sessionId, "deleteProvider", true, "", msg.reqId);
        }
        if (msg.action === "testProvider" || msg.action === "probeProvider") {
          let provider = null;
          let apiKey = typeof msg.apiKey === "string" ? msg.apiKey.trim() : "";
          const pick = (v, fb) => (typeof v === "string" && v.trim() ? v.trim() : fb);
          if (msg.id) {
            const auth = store.getExternalProviderAuth(msg.id);
            if (auth) {
              provider = {
                ...auth.provider,
                label: pick(msg.label, auth.provider.label),
                protocol: pick(msg.protocol, auth.provider.protocol),
                baseUrl: pick(msg.baseUrl, auth.provider.baseUrl),
                modelId: pick(msg.modelId, auth.provider.modelId),
                effort: pick(msg.effort, auth.provider.effort),
              };
              if (!apiKey) apiKey = auth.apiKey;
            }
          }
          if (!provider) {
            provider = {
              id: "test",
              label: pick(msg.label, pick(msg.modelId, "测试模型")),
              protocol: pick(msg.protocol, "openai"),
              baseUrl: msg.baseUrl,
              modelId: msg.modelId,
              effort: pick(msg.effort, "auto"),
            };
          }
          try {
            if (msg.action === "probeProvider") {
              const res = await probeExternalProvider({ provider, apiKey });
              client?.notifyAll(formatProbeSummary(res));
              return buildActionReply(msg.sessionId, "probeProvider", true, "", msg.reqId, { probeResult: res });
            }
            const res = await testExternalProvider({ provider, apiKey });
            client?.notifyAll(`连接成功 (${res.latencyMs}ms): ${res.preview}`);
          } catch (err) {
            client?.notifyAll(err instanceof Error ? err.message : String(err), true);
          }
          return null;
        }
        if (msg.action === "manageProfiles") {
          const sub = String(msg.subAction || "").trim();
          let res = { ok: false, error: `未知策略操作: ${sub}` };
          if (sub === "select_mode") res = await profileStore.selectMode(String(msg.modeId || "").trim());
          else if (sub === "update_switches") res = await profileStore.updateSwitches(msg.switches);
          else if (sub === "update_roles") res = await profileStore.updateCustomRoles(msg.customRoles);
          else if (sub === "save_prompt") res = await profileStore.savePrompt(msg.promptText);
          else if (sub === "reset_current") res = await profileStore.resetCurrent();
          else if (sub === "reset_all") res = await profileStore.resetAll();
          if (!res.ok) {
            client?.notifyAll(res.error || "操作失败", true);
            return buildActionReply(msg.sessionId, "manageProfiles", false, res.error, msg.reqId);
          }
          if (sub === "save_prompt") client?.notifyAll("自定义提示词已保存");
          return buildActionReply(msg.sessionId, "manageProfiles", true, "", msg.reqId);
        }
        if (msg.action === "control") {
          const res = await store.controlSession({
            sessionId: msg.sessionId,
            control: msg.control,
            text: msg.text,
          });
          if (!res.ok) { client?.notifyAll(res.error || "操作失败", true); return null; }
          return buildActionReply(msg.sessionId, "control", true, "", msg.reqId);
        }
        return storeWithProfiles.getSnapshot(msg.sessionId);
      } catch (err) {
        const msgErr = err instanceof Error ? err.message : String(err);
        diagLog("invoke-error", `action=${msg.action} err=${msgErr.slice(0, 180)}`);
        client?.notifyAll(msgErr, true);
        return null;
      }
    },
  });

  client.start();

  const shutdown = (reason = "signal") => {
    diagLog("shutdown", `reason=${reason}`);
    void client.stop(reason).finally(() => {
      setTimeout(() => process.exit(0), 60).unref();
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  if (process.platform === "win32") process.on("SIGBREAK", () => shutdown("SIGBREAK"));
  process.on("beforeExit", (code) => diagLog("beforeExit", `code=${code}`));
  process.on("exit", (code) => diagLog("exit", `code=${code}`));
  process.on("uncaughtException", (err) => diagLog("uncaughtException", String(err?.stack || err).slice(0, 300)));
  process.on("unhandledRejection", (err) => diagLog("unhandledRejection", String(err?.stack || err).slice(0, 300)));

  return { client, shutdown };
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  (process.platform === "win32"
    ? path.resolve(process.argv[1]).toLowerCase() ===
      path.resolve(fileURLToPath(import.meta.url)).toLowerCase()
    : path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url)));

if (isEntrypoint) {
  startDockSidecar();
}
