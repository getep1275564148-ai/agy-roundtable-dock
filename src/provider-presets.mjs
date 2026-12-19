/**
 * Native provider presets (Operit-style) and extensible JSON plugin manifests (Magpie-style).
 * Stores zero API keys: keys remain strictly isolated in secrets.json.
 */
import fsSync from "node:fs";
import path from "node:path";
import { withFileLock, writeJsonAtomically } from "./file-lock.mjs";
import { VALID_PROTOCOLS } from "./council-helpers.mjs";

export const BUILTIN_PROVIDER_PRESETS = Object.freeze([
  {
    id: "deepseek",
    label: "DeepSeek",
    protocol: "openai",
    baseUrl: "https://api.deepseek.com",
    models: ["deepseek-reasoner", "deepseek-chat"],
    source: "builtin",
  },
  {
    id: "moonshot",
    label: "Kimi / Moonshot",
    protocol: "openai",
    baseUrl: "https://api.moonshot.cn/v1",
    models: ["kimi-k3.1-pro", "kimi-k2.5", "kimi-k2-thinking", "moonshot-v1-128k"],
    source: "builtin",
  },
  {
    id: "opencode",
    label: "OpenCode",
    protocol: "openai",
    baseUrl: "https://opencode.ai/zen/v1",
    models: ["deepseek-r1", "claude-sonnet-4", "grok-code", "big-pickle"],
    source: "builtin",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    models: ["deepseek/deepseek-r1", "anthropic/claude-sonnet-4", "openai/o3-mini", "google/gemini-2.5-pro"],
    source: "builtin",
  },
  {
    id: "siliconflow",
    label: "SiliconFlow 硅基流动",
    protocol: "openai",
    baseUrl: "https://api.siliconflow.cn/v1",
    models: ["deepseek-ai/DeepSeek-R1", "Qwen/Qwen3-235B-A22B", "moonshotai/Kimi-K2-Instruct"],
    source: "builtin",
  },
  {
    id: "zhipu",
    label: "智谱 GLM",
    protocol: "openai",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    models: ["glm-z1-air", "glm-4.5", "glm-4-plus"],
    source: "builtin",
  },
  {
    id: "dashscope",
    label: "通义千问 DashScope",
    protocol: "openai",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    models: ["qwq-plus", "qwen3-235b-a22b", "qwen-max"],
    source: "builtin",
  },
  {
    id: "volcengine",
    label: "火山方舟 Doubao",
    protocol: "openai",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    models: ["deepseek-r1-250528", "doubao-1-5-thinking-pro-250415"],
    source: "builtin",
  },
  {
    id: "minimax",
    label: "MiniMax",
    protocol: "openai",
    baseUrl: "https://api.minimaxi.com/v1",
    models: ["minimax-m4", "MiniMax-M1"],
    source: "builtin",
  },
  {
    id: "xai",
    label: "xAI Grok",
    protocol: "openai",
    baseUrl: "https://api.x.ai/v1",
    models: ["grok-3-mini", "grok-3"],
    source: "builtin",
  },
  {
    id: "groq",
    label: "Groq",
    protocol: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    models: ["llama-3.3-70b-versatile", "deepseek-r1-distill-llama-70b"],
    source: "builtin",
  },
  {
    id: "ollama",
    label: "Ollama 本地",
    protocol: "openai",
    baseUrl: "http://127.0.0.1:11434/v1",
    models: ["deepseek-r1:14b", "qwen3:14b", "llama3.1:8b"],
    optionalKey: true,
    source: "builtin",
  },
  {
    id: "openai",
    label: "OpenAI",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    models: ["o4-mini", "o3-mini", "gpt-4.1", "gpt-4o"],
    source: "builtin",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com",
    models: ["claude-sonnet-4-20250514", "claude-opus-4-20250514"],
    source: "builtin",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com",
    models: ["gemini-2.5-pro", "gemini-2.5-flash"],
    source: "builtin",
  },
  {
    id: "custom",
    label: "自定义供应商",
    protocol: "openai",
    baseUrl: "",
    models: [],
    source: "builtin",
  },
]);

export function sanitizeProviderPlugin(raw) {
  if (!raw || typeof raw !== "object") return null;
  const label = String(raw.label || raw.name || "").trim();
  const baseUrl = String(raw.baseUrl || raw.endpoint || raw.apiBase || "").trim().replace(/\/+$/, "");
  if (!label || !baseUrl) return null;
  try {
    const u = new URL(baseUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  } catch {
    return null;
  }
  const rawId = String(raw.id || label).trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  const id = rawId || `plugin-${Date.now().toString(36)}`;
  const rawProto = String(raw.protocol || raw.apiType || raw.type || "openai").toLowerCase();
  const protocol = VALID_PROTOCOLS.has(rawProto) ? rawProto : "openai";
  const models = Array.isArray(raw.models)
    ? [...new Set(raw.models.map((m) => (typeof m === "string" ? m : m?.id)).map((s) => String(s || "").trim()).filter(Boolean))].slice(0, 40)
    : [];
  return {
    id,
    label,
    protocol,
    baseUrl,
    models,
    optionalKey: Boolean(raw.optionalKey),
    source: "plugin",
  };
}

export function parseProviderPluginJson(rawJson) {
  let parsed;
  if (typeof rawJson === "string") {
    try {
      parsed = JSON.parse(rawJson.trim());
    } catch {
      return { ok: false, error: "供应商插件 JSON 解析失败，请检查格式" };
    }
  } else {
    parsed = rawJson;
  }
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.providers)
    ? parsed.providers
    : parsed && typeof parsed === "object"
    ? [parsed]
    : [];
  if (list.length === 0) {
    return { ok: false, error: "未在 JSON 中找到供应商定义（支持对象、数组或 { providers: [...] }）" };
  }
  const plugins = list.map(sanitizeProviderPlugin).filter(Boolean);
  if (plugins.length === 0) {
    return { ok: false, error: "供应商插件缺少有效的 name/label 或 http(s) baseUrl" };
  }
  return { ok: true, plugins };
}

export function createProviderPluginStore(dataDir) {
  const resolvedDir = path.resolve(dataDir);
  const pluginsPath = path.join(resolvedDir, "provider-plugins.json");
  const lockDir = path.join(resolvedDir, "provider-plugins.lock");

  function loadPluginsSync() {
    try {
      const raw = JSON.parse(fsSync.readFileSync(pluginsPath, "utf8"));
      return Array.isArray(raw?.plugins) ? raw.plugins.map(sanitizeProviderPlugin).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function listAllPresets() {
    const plugins = loadPluginsSync();
    const byId = new Map();
    for (const p of BUILTIN_PROVIDER_PRESETS) {
      if (p.id !== "custom") byId.set(p.id, { ...p, models: [...p.models] });
    }
    for (const pl of plugins) {
      byId.set(pl.id, pl);
    }
    const custom = BUILTIN_PROVIDER_PRESETS.find((p) => p.id === "custom");
    return [...byId.values(), { ...custom, models: [] }];
  }

  async function importPlugins(rawJson) {
    const parsed = parseProviderPluginJson(rawJson);
    if (!parsed.ok) return parsed;
    await withFileLock(lockDir, async () => {
      const current = loadPluginsSync();
      const map = new Map(current.map((p) => [p.id, p]));
      for (const p of parsed.plugins) map.set(p.id, p);
      const merged = [...map.values()].slice(0, 60);
      await writeJsonAtomically(pluginsPath, JSON.stringify({ version: 1, plugins: merged }, null, 2));
    });
    return { ok: true, imported: parsed.plugins, presets: listAllPresets() };
  }

  async function removePlugin(id) {
    const target = String(id || "").trim();
    if (!target) return { ok: false, error: "缺少插件 ID" };
    let found = false;
    await withFileLock(lockDir, async () => {
      const current = loadPluginsSync();
      const next = current.filter((p) => p.id !== target);
      if (next.length === current.length) return;
      found = true;
      await writeJsonAtomically(pluginsPath, JSON.stringify({ version: 1, plugins: next }, null, 2));
    });
    if (!found) return { ok: false, error: `未找到自定义供应商插件: ${target}` };
    return { ok: true, presets: listAllPresets() };
  }

  return { loadPluginsSync, listAllPresets, importPlugins, removePlugin };
}
