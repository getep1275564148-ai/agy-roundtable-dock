/**
 * Pure domain helpers for model-family/effort grouping, multi-seat council normalization,
 * token estimation, and Markdown minutes generation.
 */

export const VALID_MODES = new Set(["off", "guided", "auto"]);
export const VALID_CADENCES = new Set(["auto_consensus", "step_manual"]);
export const VALID_DENSITIES = new Set(["compact", "standard", "detailed"]);
export const VALID_STRATEGIES = new Set(["blind_first", "red_team", "followup"]);
export const VALID_PROTOCOLS = new Set(["openai", "anthropic", "gemini"]);
export const VALID_EFFORTS = new Set(["auto", "low", "medium", "high"]);
export const VALID_PHASES = new Set([
  "IDLE",
  "AWAITING_APPROVAL",
  "DEBATING",
  "ROUND_PAUSED",
  "PAUSING",
  "SLEEPING",
  "ERROR",
]);
export const BRIEF_LIMIT_PRESETS = Object.freeze([1800, 3000]);
export const MODELS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const BLIND_BRIEF_SECTIONS = Object.freeze(["目标", "硬约束", "实测事实", "待解问题"]);

export const REAL_CLAUDE_55_MODELS = Object.freeze([
  "Claude Opus 5.5 (High)",
  "Claude Opus 5.5 (Medium)",
  "Claude Opus 5.5 (Low)",
  "Claude Sonnet 5.5 (High)",
  "Claude Sonnet 5.5 (Medium)",
  "Claude Sonnet 5.5 (Low)",
]);

export const DEFAULT_CONFIG = Object.freeze({
  mode: "guided",
  cadence: "auto_consensus",
  maxAutoRounds: 6,
  selectedModel: "Claude Opus 5.5 (High)",
  selectedSeats: ["native:Claude Opus 5.5 (High)"],
  uiDensity: "standard",
  briefCharLimit: 1800,
  knownClaudeModels: [...REAL_CLAUDE_55_MODELS],
  nativeModelsUpdatedAt: 0,
  externalProviders: [],
  bypassArmorForAdvisor: true,
  blockerCrossCheck: false,
  uiLocale: "zh-CN",
});

export const MODE_LABELS = {
  off: "关闭 (off)",
  guided: "询问 (guided)",
  auto: "自动 (auto)",
};

export const CLAUDE_MODEL_RE = /(claude|opus|sonnet|haiku)/i;
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/g;

export const ADVISOR_FOUR_LAWS = [
  "[AGY-COUNCIL-ADVISOR] 请严格遵守以下四条铁律：",
  "1. 【零工具铁律】严禁调用任何工具（禁止读文件、搜仓库、跑命令、改文件、创建子智能体），只做纯思考分析。",
  "2. 【反向点单补料】若缺少足以影响结论的关键事实或代码细节，输出 [NEED_INFO] 并精确点名需要什么，由主协调者查完摘要补给你。",
  "3. 【高密度零寒暄】禁止客套赞美、禁止复述已知背景、禁止输出大段样板代码；只输出核心判断、盲区反例、风险与替代设计。",
  "4. 【严禁首轮放水 · 单向硬终结】只要方案仍有未闭环的边界隐患、或与其他参会模型存在实质技术分歧，必须直指问题继续交锋，严禁礼貌敷衍放水；仅当所有阻塞性技术异议真正解决时才在末尾输出 [CONSENSUS]；若剩余分歧纯属用户主观业务取舍，在末尾输出 [NEED_USER_DECISION] 并列出清晰选项。",
].join("\n");

export const ADVISOR_EXTERNAL_PROMPT = `${ADVISOR_FOUR_LAWS}\n5. 【外部反话痨硬约束】全文严格控制在 500 字以内，优先列要点与反例，禁止铺陈背景或重复提问。`;

export function validateBlindBrief(briefText) {
  const txt = typeof briefText === "string" ? briefText : "";
  const missing = [];
  for (const label of BLIND_BRIEF_SECTIONS) {
    const re = new RegExp(`(?:\\[${label}\\]|#+\\s*${label}|\\*\\*${label}\\*\\*)`, "i");
    if (!re.test(txt)) missing.push(label);
  }
  return { ok: missing.length === 0, missing };
}

export function redactSecretText(text, extraSecret = "") {
  let out = String(text || "");
  if (extraSecret && String(extraSecret).length >= 6) {
    out = out.split(String(extraSecret)).join("[REDACTED]");
  }
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-+/=]{8,}/gi, "Bearer [REDACTED]");
  out = out.replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
  out = out.replace(/\b(?:sk-[A-Za-z0-9_\-]{12,}|AIza[0-9A-Za-z_\-]{20,})\b/g, "[REDACTED]");
  return out;
}

export function computeResetHint(session, incomingTopic = "") {
  if (!session || session.resetRequested) return { needed: false, reason: "" };
  const dismissedAt = Number(session.resetHintDismissedEpoch || 0);
  if (dismissedAt > 0 && dismissedAt >= Number(session.epoch || 0)) return { needed: false, reason: "" };
  const curTopic = String(session.topicSummary || "").trim();
  const nextTopic = String(incomingTopic || "").trim();
  if (curTopic && nextTopic && curTopic !== nextTopic && (session.roundCount || 0) > 0) {
    return { needed: true, reason: `议题已切换（${curTopic.slice(0, 14)} → ${nextTopic.slice(0, 14)}），建议重开空白顾问防惯性` };
  }
  if ((session.claudeReplies || 0) >= 3 || (session.roundCount || 0) >= 6) {
    return { needed: true, reason: `当前已累计 ${session.roundCount || 0} 轮对话，如已进入新阶段建议重开空白顾问` };
  }
  return { needed: false, reason: "" };
}

/** Estimate token count using a deterministic CJK/ASCII heuristic. */
export function estimateTokens(text) {
  const str = typeof text === "string" ? text : "";
  if (!str) return 0;
  const cjkMatches = str.match(CJK_RE);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkCount = Math.max(0, str.length - cjkCount);
  return Math.max(1, Math.round(cjkCount * 0.65 + nonCjkCount * 0.28));
}

function normalizeModelKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function tokenizeModel(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Parse a display/internal Claude model string into { family, effort, effortLabel, raw }.
 * e.g. "Claude Opus 5.5 (High)" -> { family: "Claude Opus 5.5", effort: "high", effortLabel: "High" }
 */
export function parseModelFamilyEffort(modelName) {
  const raw = typeof modelName === "string" ? modelName.trim() : "";
  if (!raw) return { family: "", effort: "default", effortLabel: "默认", raw: "" };
  const parenMatch = /^(.*?)\s*\((High|Medium|Low|XHigh)\)\s*$/i.exec(raw);
  if (parenMatch) {
    const eff = parenMatch[2].toLowerCase();
    return {
      family: parenMatch[1].trim(),
      effort: eff,
      effortLabel: eff.charAt(0).toUpperCase() + eff.slice(1),
      raw,
    };
  }
  const tailMatch = /^(.*?)[-\s]+(high|medium|low|xhigh)$/i.exec(raw);
  if (tailMatch) {
    const eff = tailMatch[2].toLowerCase();
    return {
      family: tailMatch[1].trim(),
      effort: eff,
      effortLabel: eff.charAt(0).toUpperCase() + eff.slice(1),
      raw,
    };
  }
  return { family: raw, effort: "default", effortLabel: "默认", raw };
}

/**
 * Group flat Claude models by clean family name -> [{ family, variants: [{ model, effort, effortLabel }] }].
 */
export function groupClaudeModels(models = []) {
  const groups = new Map();
  const order = { low: 1, medium: 2, high: 3, xhigh: 4, default: 5 };
  for (const item of Array.isArray(models) ? models : []) {
    const raw = typeof item === "string" ? item.trim() : "";
    if (!raw || !CLAUDE_MODEL_RE.test(raw)) continue;
    const parsed = parseModelFamilyEffort(raw);
    const key = parsed.family || raw;
    if (!groups.has(key)) groups.set(key, []);
    const list = groups.get(key);
    if (!list.some((v) => v.model === raw)) {
      list.push({ model: raw, effort: parsed.effort, effortLabel: parsed.effortLabel });
    }
  }
  const out = [];
  for (const [family, variants] of groups.entries()) {
    variants.sort((a, b) => (order[a.effort] || 9) - (order[b.effort] || 9));
    out.push({ family, variants });
  }
  return out;
}

export const makeNativeSeatId = (model) => `native:${String(model || "").trim()}`;
export const makeExternalSeatId = (id) => `ext:${String(id || "").trim()}`;

export function parseSeatId(seatId) {
  const raw = typeof seatId === "string" ? seatId.trim() : "";
  if (raw.startsWith("ext:")) return { kind: "external", value: raw.slice(4).trim(), seatId: raw };
  if (raw.startsWith("native:")) return { kind: "native", value: raw.slice(7).trim(), seatId: raw };
  return { kind: "native", value: raw, seatId: raw ? makeNativeSeatId(raw) : "" };
}

export function normalizeSeatList(seats, knownModels = [], externalProviders = [], fallbackModel = "") {
  const knownSet = new Set((knownModels || []).map((m) => String(m || "").trim()).filter(Boolean));
  const extSet = new Set((externalProviders || []).map((p) => String(p?.id || "").trim()).filter(Boolean));
  const out = [];
  const seen = new Set();

  for (const item of Array.isArray(seats) ? seats : []) {
    const parsed = parseSeatId(item);
    if (!parsed.value) continue;
    if (parsed.kind === "external") {
      if (!extSet.has(parsed.value)) continue;
      const sid = makeExternalSeatId(parsed.value);
      if (!seen.has(sid)) {
        seen.add(sid);
        out.push(sid);
      }
    } else {
      const resolved = knownSet.has(parsed.value)
        ? parsed.value
        : resolveClaudeModel(parsed.value, [...knownSet]).matched;
      if (!resolved) continue;
      const sid = makeNativeSeatId(resolved);
      if (!seen.has(sid)) {
        seen.add(sid);
        out.push(sid);
      }
    }
  }

  if (out.length === 0) {
    const fb =
      knownSet.has(fallbackModel)
        ? fallbackModel
        : resolveClaudeModel(fallbackModel, [...knownSet]).matched || [...knownSet][0] || DEFAULT_CONFIG.selectedModel;
    if (fb) out.push(makeNativeSeatId(fb));
  }
  return out;
}

export function formatSeatLabel(seatId, externalProviders = []) {
  const parsed = parseSeatId(seatId);
  if (parsed.kind === "external") {
    const p = (externalProviders || []).find((x) => x.id === parsed.value);
    return p ? `${p.label} (API)` : `外部模型 (${parsed.value})`;
  }
  return parsed.value;
}

/**
 * Filter available models to Claude-family models only and resolve preferred model.
 * Never returns a Gemini or non-Claude model.
 */
export function resolveClaudeModel(preferred, availableModels = []) {
  const uniqueClaude = [];
  const seen = new Set();
  for (const item of Array.isArray(availableModels) ? availableModels : []) {
    const name = typeof item === "string" ? item.trim() : "";
    if (!name || !CLAUDE_MODEL_RE.test(name) || seen.has(name)) continue;
    seen.add(name);
    uniqueClaude.push(name);
  }

  const target = typeof preferred === "string" ? preferred.trim() : "";
  if (!target) {
    return { matched: null, claudeModels: uniqueClaude, reason: "未指定目标模型" };
  }
  if (!CLAUDE_MODEL_RE.test(target)) {
    return {
      matched: null,
      claudeModels: uniqueClaude,
      reason: `所选模型 "${target}" 不是 Claude 系列模型，已拒绝回退`,
    };
  }
  if (uniqueClaude.length === 0) {
    return {
      matched: null,
      claudeModels: [],
      reason: "当前账号可用模型列表中未发现任何 Claude 模型",
    };
  }

  const lowerTarget = target.toLowerCase();
  const exact = uniqueClaude.find((m) => m.toLowerCase() === lowerTarget);
  if (exact) return { matched: exact, claudeModels: uniqueClaude };

  const normTarget = normalizeModelKey(target);
  const normMatches = uniqueClaude.filter((m) => {
    const nm = normalizeModelKey(m);
    return nm === normTarget || nm === `claude${normTarget}` || normTarget === `claude${nm}`;
  });
  if (normMatches.length > 0) {
    return { matched: normMatches[0], claudeModels: uniqueClaude };
  }

  const targetTokens = tokenizeModel(target);
  const tokenMatches = uniqueClaude.filter((m) => {
    const mTokens = tokenizeModel(m);
    return targetTokens.every((t) => mTokens.includes(t));
  });
  if (tokenMatches.length > 0) {
    tokenMatches.sort((a, b) => a.length - b.length);
    return { matched: tokenMatches[0], claudeModels: uniqueClaude };
  }

  return {
    matched: null,
    claudeModels: uniqueClaude,
    reason: `当前账号未找到匹配 "${target}" 的可用 Claude 模型（可用：${uniqueClaude.join(", ")}）`,
  };
}

export function createEmptySession(sessionId, defaultModel) {
  return {
    sessionId,
    phase: "IDLE",
    epoch: 0,
    topicSummary: "",
    strategy: "blind_first",
    modelRequested: defaultModel,
    modelUsed: "",
    workerName: "",
    workerNames: [],
    activeSeats: [],
    roundCount: 0,
    claudeReplies: 0,
    externalReplies: 0,
    totalChars: 0,
    estClaudeInputTokens: 0,
    estClaudeOutputTokens: 0,
    estClaudeTokens: 0,
    estExternalTokens: 0,
    claudeContextChars: 0,
    resetRequested: false,
    resetHintDismissedEpoch: 0,
    pauseRequested: false,
    modelChangedPending: false,
    pendingUserInterjection: [],
    lastError: "",
    rounds: [],
    externalHistories: {},
    conclusion: {
      summary: "",
      blindSpots: [],
      pendingDecisions: [],
      consensusMarkdown: "",
      concludedAt: "",
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Build a clean Markdown summary of the session conclusion for copying or execution. */
export function buildMinutesMarkdown(session, config) {
  const s = session || {};
  const c = s.conclusion || {};
  const seats = Array.isArray(s.activeSeats) && s.activeSeats.length > 0
    ? s.activeSeats.map((sid) => formatSeatLabel(sid, config?.externalProviders)).join(" + ")
    : s.modelUsed || s.modelRequested || config?.selectedModel || DEFAULT_CONFIG.selectedModel;

  const lines = [
    `# 圆桌顾问会诊纪要`,
    ``,
    `- **议题**：${s.topicSummary || "未命名议题"}`,
    `- **参会顾问**：${seats}`,
    `- **去偏策略**：${s.strategy === "red_team" ? "红队挑刺" : s.strategy === "followup" ? "同话题续聊" : "先盲构"}`,
    `- **讨论统计**：${s.roundCount || 0} 条交互 / 原生 ${s.claudeReplies || 0} 次 + 外部 ${s.externalReplies || 0} 次 / 约 ~${(s.estClaudeTokens || 0) + (s.estExternalTokens || 0)} tokens`,
    ``,
    `## 1. 共识方案`,
    c.summary ? c.summary.trim() : "（暂无定稿结论）",
  ];

  const blindSpots = Array.isArray(c.blindSpots) ? c.blindSpots.filter(Boolean) : [];
  lines.push(``, `## 2. 顾问指出的关键盲区与反例`);
  if (blindSpots.length > 0) {
    for (const item of blindSpots) lines.push(`- ${item}`);
  } else {
    lines.push(`- 暂无额外记录`);
  }

  const decisions = Array.isArray(c.pendingDecisions) ? c.pendingDecisions.filter(Boolean) : [];
  lines.push(``, `## 3. 待拍板取舍项`);
  if (decisions.length > 0) {
    for (const item of decisions) lines.push(`- ${item}`);
  } else {
    lines.push(`- 无，可按共识执行`);
  }
  return lines.join("\n");
}

export function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v ?? "").trim()).filter(Boolean);
}
