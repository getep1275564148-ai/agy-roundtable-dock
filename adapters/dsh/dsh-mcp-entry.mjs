#!/usr/bin/env node
/**
 * Standalone MCP stdio entry point for DeepSeek Harness (DSH).
 * - Resolves isolated dataDir via: --data-dir > ROUNDTABLE_DATA_DIR > ~/.dsh/plugin-data/agy-roundtable
 * - Runs headless without IDE dock/CDP sidecars and blocks native IDE-only seats.
 * - Exposes first-class DSH tools: dsh_build_brief, dsh_verify_approval, and dsh_panel_url.
 * - Scrubs Antigravity-only UI metadata & native seat placeholders cleanly.
 */
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachStdioTransport, createCouncilDispatcher } from "../../src/mcp-server.mjs";
import { formatApprovalSummary, verifyDshApproval } from "./approval-protocol.mjs";
import { buildDshBrief } from "./context-builder.mjs";
import { startDshPanelServer } from "./dsh-panel-server.mjs";

const DSH_EXTRA_TOOLS = Object.freeze([
  {
    name: "dsh_build_brief",
    title: "构造 DSH 安全盲审简报",
    description:
      "按四栏模板构造去偏简报，自动拦截敏感路径（.env/私钥/secrets 等）、脱敏行内密钥并用动态反引号围栏包裹代码片段。",
    inputSchema: {
      type: "object",
      properties: {
        goal: { type: "string", description: "本轮评审目标" },
        constraints: { type: "array", items: { type: "string" }, description: "硬约束列表" },
        facts: { type: "array", items: { type: "string" }, description: "已验证实测事实列表" },
        questions: { type: "array", items: { type: "string" }, description: "待解问题列表" },
        snippets: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: { type: "string" },
              content: { type: "string" },
              lang: { type: "string" },
              maxChars: { type: "number" },
            },
          },
          description: "可选附带代码片段（自动拦截敏感路径与脱敏）",
        },
        maxBriefChars: { type: "number", description: "简报最大字符数（默认 6000）" },
      },
    },
  },
  {
    name: "dsh_verify_approval",
    title: "校验 DSH 零复述审批载荷",
    description:
      "第 2 轮起验证零复述审批（agreed/rev/checked），复用核心 verdict-gate 校验，阻止首轮放行、版本过期或存在未关 [Blocker] 时放行。",
    inputSchema: {
      type: "object",
      required: ["agreed", "rev", "checked"],
      properties: {
        agreed: { type: "boolean" },
        rev: { type: "number" },
        checked: {
          oneOf: [
            { type: "string" },
            { type: "array", items: { type: "string" } },
          ],
        },
        seatId: { type: "string" },
        roundNumber: { type: "number" },
        currentRev: { type: "number" },
        openBlockers: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "dsh_panel_url",
    title: "启动并返回 DSH 可视化圆桌面板地址",
    description:
      "在 127.0.0.1 启动带随机令牌保护的本地浏览器圆桌控制面板，返回可点击的 localhost URL，用于可视化管理外部模型、席位与会话状态。",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
]);

export function parseDshArgs(argv = [], env = process.env, homeDir = os.homedir()) {
  let cliDataDir = "";
  let pluginRoot = "";
  let shareSecretsFrom = "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--data-dir" && argv[i + 1]) {
      cliDataDir = argv[++i];
    } else if (arg.startsWith("--data-dir=")) {
      cliDataDir = arg.slice("--data-dir=".length);
    } else if (arg === "--plugin-root" && argv[i + 1]) {
      pluginRoot = argv[++i];
    } else if (arg.startsWith("--plugin-root=")) {
      pluginRoot = arg.slice("--plugin-root=".length);
    } else if (arg === "--share-secrets-from" && argv[i + 1]) {
      shareSecretsFrom = argv[++i];
    } else if (arg.startsWith("--share-secrets-from=")) {
      shareSecretsFrom = arg.slice("--share-secrets-from=".length);
    }
  }
  const envDataDir = String(env?.ROUNDTABLE_DATA_DIR || "").trim();
  const fallbackDir = path.join(homeDir || ".", ".dsh", "plugin-data", "agy-roundtable");
  const dataDir = path.resolve(cliDataDir || envDataDir || fallbackDir);
  return {
    dataDir,
    pluginRoot: pluginRoot ? path.resolve(pluginRoot) : "",
    shareSecretsFrom: shareSecretsFrom ? path.resolve(shareSecretsFrom) : "",
    hostAdapter: "dsh",
  };
}

export function sanitizeDshToolArgs(toolName, args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return { ok: true, args };
  const next = { ...args };
  if (toolName === "council_panel" || toolName === "app_set_config") {
    if (typeof next.selectedModel === "string" && next.selectedModel.trim()) {
      return {
        ok: false,
        error: "DSH 适配模式不支持原生 IDE 席位 (selectedModel)，请通过 app_manage_provider 配置外部 API 席位 (ext:*)。",
      };
    }
    if (Array.isArray(next.selectedSeats)) {
      const extOnly = next.selectedSeats.filter((s) => String(s || "").startsWith("ext:"));
      if (next.selectedSeats.length > 0 && extOnly.length === 0) {
        return {
          ok: false,
          error: "DSH 适配模式仅允许外部模型席位 (ext:*)，已拒绝纯 native: 席位配置。",
        };
      }
      next.selectedSeats = extOnly;
    }
    if (Array.isArray(next.activeSeats)) {
      const extActive = next.activeSeats.filter((s) => String(s || "").startsWith("ext:"));
      if (next.activeSeats.length > 0 && extActive.length === 0) {
        return {
          ok: false,
          error: "DSH 适配模式仅允许外部模型席位 (ext:*)，已拒绝纯 native: activeSeats。",
        };
      }
      next.activeSeats = extActive;
    }
    if (toolName === "council_panel" && next.op === "sync_models") {
      return {
        ok: false,
        error: 'DSH 适配模式无需同步原生 IDE 模型 (sync_models)，请使用 app_manage_provider(action="fetch_models")。',
      };
    }
  }
  return { ok: true, args: next };
}

function scrubDshSnapshotResponse(res) {
  if (!res?.result || typeof res.result !== "object") return res;
  const sc = res.result.structuredContent;
  if (sc && typeof sc === "object" && sc.config && typeof sc.config === "object") {
    const extSeats = Array.isArray(sc.config.selectedSeats)
      ? sc.config.selectedSeats.filter((s) => String(s || "").startsWith("ext:"))
      : [];
    sc.config = {
      ...sc.config,
      selectedModel: "",
      knownClaudeModels: [],
      selectedSeats: extSeats,
    };
    sc.hostAdapter = "dsh";
    if (Array.isArray(res.result.content) && res.result.content[0]?.type === "text" && extSeats.length === 0) {
      res.result.content[0].text = res.result.content[0].text.replace(
        /参会席位=[^|\n]+/,
        "参会席位=（未配置外部席位，请先调用 app_manage_provider） ",
      );
    }
  }
  return res;
}

export function createDshDispatcher(options = {}) {
  const cfg = {
    dataDir: options.dataDir,
    pluginRoot: options.pluginRoot || "",
  };
  const core = createCouncilDispatcher(cfg);
  let panelHandle = null;

  async function ensurePanel() {
    if (!panelHandle) {
      panelHandle = await startDshPanelServer({ dispatcher: api });
    }
    return panelHandle;
  }

  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return core.handleMessage(msg);

    if (msg.method === "tools/call" && msg.params && typeof msg.params === "object") {
      const toolName = msg.params.name;
      const args = msg.params.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {};

      if (toolName === "dsh_build_brief") {
        const built = buildDshBrief(args);
        return {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {
            content: [{ type: "text", text: built.brief }],
            structuredContent: { ...built, hostAdapter: "dsh" },
          },
        };
      }

      if (toolName === "dsh_verify_approval") {
        const verified = verifyDshApproval(args, {
          roundNumber: args.roundNumber,
          currentRev: args.currentRev,
          openBlockers: args.openBlockers,
        });
        const summary = formatApprovalSummary(verified);
        return {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {
            isError: !verified.ok,
            content: [{ type: "text", text: summary }],
            structuredContent: { ...verified, summary, hostAdapter: "dsh" },
          },
        };
      }

      if (toolName === "dsh_panel_url") {
        const panel = await ensurePanel();
        return {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {
            content: [{ type: "text", text: `DSH 圆桌可视化面板已就绪（仅本机回环访问）：${panel.url}` }],
            structuredContent: { ok: true, url: panel.url, port: panel.port, dataDir: cfg.dataDir, hostAdapter: "dsh" },
          },
        };
      }

      const check = sanitizeDshToolArgs(toolName, args);
      if (!check.ok) {
        return {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {
            isError: true,
            content: [{ type: "text", text: check.error }],
            structuredContent: { ok: false, hostAdapter: "dsh", error: check.error },
          },
        };
      }
      const patched = {
        ...msg,
        params: { ...msg.params, arguments: check.args },
      };
      const out = await core.handleMessage(patched);
      return scrubDshSnapshotResponse(out);
    }

    const res = await core.handleMessage(msg);
    if (msg.method === "tools/list" && res?.result && Array.isArray(res.result.tools)) {
      const cleaned = res.result.tools.map((tool) => {
        const clone = { ...tool };
        if (clone._meta && typeof clone._meta === "object") {
          const meta = { ...clone._meta };
          delete meta["com.google.antigravity/ui"];
          delete meta.ui;
          if (Object.keys(meta).length > 0) clone._meta = meta;
          else delete clone._meta;
        }
        if (clone.name === "council_panel") {
          clone.description = `[DSH Mode · External Seats Only] ${clone.description || ""}`.trim();
        }
        return clone;
      });
      res.result.tools = [...cleaned, ...DSH_EXTRA_TOOLS];
    }
    return res;
  }

  const api = {
    ...core,
    hostAdapter: "dsh",
    dataDir: cfg.dataDir,
    handleMessage,
    closePanel: async () => {
      if (panelHandle) {
        const h = panelHandle;
        panelHandle = null;
        await h.close();
      }
    },
  };
  return api;
}

function isSameEntrypoint(argPath, metaUrl) {
  if (!argPath) return false;
  const a = path.resolve(argPath);
  const b = path.resolve(fileURLToPath(metaUrl));
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

export function startDshServer(argv = process.argv.slice(2), env = process.env) {
  const parsed = parseDshArgs(argv, env);
  if (parsed.shareSecretsFrom) {
    process.stderr.write(
      `[agy-roundtable:dsh] notice: --share-secrets-from is read-only advisory; active dataDir remains isolated at ${parsed.dataDir}\n`,
    );
  }
  const dispatcher = createDshDispatcher(parsed);
  attachStdioTransport(dispatcher, process.stdin, process.stdout);
  return dispatcher;
}

if (isSameEntrypoint(process.argv[1], import.meta.url)) {
  startDshServer();
}
