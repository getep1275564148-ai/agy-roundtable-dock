import path from "node:path";
import {
  CLAUDE_MODEL_RE,
  DEFAULT_CONFIG,
  MODELS_CACHE_TTL_MS,
  REAL_CLAUDE_55_MODELS,
  VALID_CADENCES,
  VALID_DENSITIES,
  VALID_EFFORTS,
  VALID_MODES,
  VALID_PHASES,
  VALID_PROTOCOLS,
  VALID_STRATEGIES,
  buildMinutesMarkdown,
  computeResetHint,
  createEmptySession,
  estimateTokens,
  makeNativeSeatId,
  normalizeSeatList,
  normalizeStringArray,
  parseSeatId,
  resolveClaudeModel,
  validateBlindBrief,
} from "./council-helpers.mjs";
import { validateBaseUrl } from "./external-client.mjs";
import { createProviderPluginStore } from "./provider-presets.mjs";
import { createSecretStore } from "./secret-store.mjs";
import { createStatePersistence } from "./state-io.mjs";
import { VALID_UI_LOCALES } from "./ui-i18n.mjs";

export {
  DEFAULT_CONFIG,
  REAL_CLAUDE_55_MODELS,
  VALID_CADENCES,
  VALID_DENSITIES,
  VALID_MODES,
  VALID_PHASES,
  VALID_STRATEGIES,
  VALID_UI_LOCALES,
  buildMinutesMarkdown,
  estimateTokens,
  resolveClaudeModel,
};

/** Create an atomic file-backed store with single-source-of-truth FSM and isolated secrets. */
export function createCouncilStore({ dataDir, pluginRoot = "" } = {}) {
  if (!dataDir || typeof dataDir !== "string") {
    throw new Error("createCouncilStore requires a valid dataDir");
  }
  const resolvedDataDir = path.resolve(dataDir);
  const resolvedPluginRoot = pluginRoot ? path.resolve(pluginRoot) : "";
  const secretStore = createSecretStore(resolvedDataDir);
  const pluginStore = createProviderPluginStore(resolvedDataDir);
  const io = createStatePersistence({ resolvedDataDir, resolvedPluginRoot });

  let state = {
    version: 2,
    rev: 0,
    config: {
      mode: DEFAULT_CONFIG.mode,
      cadence: DEFAULT_CONFIG.cadence,
      maxAutoRounds: DEFAULT_CONFIG.maxAutoRounds,
      selectedModel: DEFAULT_CONFIG.selectedModel,
      selectedSeats: [...DEFAULT_CONFIG.selectedSeats],
      uiDensity: DEFAULT_CONFIG.uiDensity,
      briefCharLimit: DEFAULT_CONFIG.briefCharLimit,
      knownClaudeModels: [...DEFAULT_CONFIG.knownClaudeModels],
      nativeModelsUpdatedAt: 0,
      externalProviders: [],
      bypassArmorForAdvisor: true,
      blockerCrossCheck: false,
      uiLocale: DEFAULT_CONFIG.uiLocale,
    },
    activeSessionId: "default",
    sessions: {
      default: createEmptySession("default", DEFAULT_CONFIG.selectedModel),
    },
  };

  function getOrCreateSession(sessionId) {
    io.reloadIfChangedSync(state);
    const sid =
      typeof sessionId === "string" && sessionId.trim()
        ? sessionId.trim()
        : state.activeSessionId || "default";
    if (!state.sessions[sid]) {
      state.sessions[sid] = createEmptySession(sid, state.config.selectedModel);
    }
    return state.sessions[sid];
  }

  function pruneOldSessions() {
    const entries = Object.entries(state.sessions);
    if (entries.length <= 16) return;
    entries.sort((a, b) => String(b[1].updatedAt || "").localeCompare(String(a[1].updatedAt || "")));
    const kept = {};
    for (const [sid, sess] of entries.slice(0, 12)) kept[sid] = sess;
    if (!kept[state.activeSessionId] && state.sessions[state.activeSessionId]) {
      kept[state.activeSessionId] = state.sessions[state.activeSessionId];
    }
    state.sessions = kept;
  }

  function publicConfig() {
    const updatedAt = Number(state.config.nativeModelsUpdatedAt || 0);
    return {
      ...state.config,
      nativeModelsCacheFresh: Boolean(updatedAt > 0 && Date.now() - updatedAt < MODELS_CACHE_TTL_MS && state.config.knownClaudeModels.length > 0),
      knownClaudeModels: [...state.config.knownClaudeModels],
      selectedSeats: [...state.config.selectedSeats],
      externalProviders: state.config.externalProviders.map((p) => ({
        ...p,
        hasKey: secretStore.hasSecret(p.id),
        keyHint: secretStore.getKeyHint(p.id),
      })),
      providerPresets: pluginStore.listAllPresets(),
    };
  }

  async function importProviderPlugins(rawJson) {
    const res = await pluginStore.importPlugins(rawJson);
    if (!res.ok) return res;
    return { ok: true, imported: res.imported, snapshot: getSnapshot() };
  }

  async function removeProviderPlugin(id) {
    const res = await pluginStore.removePlugin(id);
    if (!res.ok) return res;
    return { ok: true, snapshot: getSnapshot() };
  }

  function getSnapshot(sessionId) {
    io.reloadIfChangedSync(state);
    const active = getOrCreateSession(sessionId);
    const sessionSummaries = Object.values(state.sessions)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
      .map((s) => ({
        sessionId: s.sessionId,
        topicSummary: s.topicSummary || "未命名会话",
        phase: s.phase,
        claudeReplies: s.claudeReplies,
        externalReplies: s.externalReplies || 0,
        updatedAt: s.updatedAt,
      }));
    const clone = JSON.parse(JSON.stringify(active));
    delete clone.externalHistories;
    clone.resetHint = computeResetHint(active);
    return { config: publicConfig(), activeSessionId: active.sessionId, session: clone, sessions: sessionSummaries };
  }

  function transitionSession(session, nextPhase) {
    session.phase = nextPhase;
    session.epoch += 1;
    session.updatedAt = new Date().toISOString();
    state.activeSessionId = session.sessionId;
  }

  async function setConfig({
    mode, cadence, maxAutoRounds, selectedModel, selectedSeats, uiDensity, uiLocale, briefCharLimit, bypassArmorForAdvisor, blockerCrossCheck, sessionId,
  } = {}) {
    let changed = false, guardChanged = false, targetSid = sessionId;
    const outcome = await io.mutateAndPersist(state, () => {
      changed = false; guardChanged = false;
      const activeSess = getOrCreateSession(sessionId);
      targetSid = activeSess.sessionId;
      if (mode !== undefined) {
        const m = String(mode).trim().toLowerCase();
        if (!VALID_MODES.has(m)) return { skipPersist: true, value: { ok: false, error: `无效档位: ${mode}，仅支持 off / guided / auto` } };
        if (state.config.mode !== m) { state.config.mode = m; changed = true; }
        if (m === "off" && (activeSess.phase === "DEBATING" || activeSess.phase === "AWAITING_APPROVAL" || activeSess.phase === "ROUND_PAUSED")) {
          activeSess.pauseRequested = true; activeSess.epoch += 1; activeSess.updatedAt = new Date().toISOString();
        }
      }
      if (cadence !== undefined) {
        const c = String(cadence).trim().toLowerCase();
        if (!VALID_CADENCES.has(c)) return { skipPersist: true, value: { ok: false, error: `无效推进模式: ${cadence}，仅支持 auto_consensus / step_manual` } };
        if (state.config.cadence !== c) { state.config.cadence = c; changed = true; }
      }
      if (maxAutoRounds !== undefined) {
        const r = Number(maxAutoRounds);
        if (!Number.isFinite(r) || r < 2 || r > 15) return { skipPersist: true, value: { ok: false, error: "自动多轮上限需在 2–15 之间" } };
        const rounded = Math.round(r);
        if (state.config.maxAutoRounds !== rounded) { state.config.maxAutoRounds = rounded; changed = true; }
      }
      let seatsChanged = false;
      if (selectedModel !== undefined) {
        const model = String(selectedModel).trim();
        if (!model) return { skipPersist: true, value: { ok: false, error: "模型名称不能为空" } };
        if (!CLAUDE_MODEL_RE.test(model)) return { skipPersist: true, value: { ok: false, error: `原生顾问仅允许选择 Claude 系列模型，已拒绝 "${model}"` } };
        if (state.config.selectedModel !== model) { state.config.selectedModel = model; changed = true; seatsChanged = true; }
        if (!state.config.knownClaudeModels.includes(model)) state.config.knownClaudeModels = [model, ...state.config.knownClaudeModels];
        state.config.selectedSeats = [makeNativeSeatId(model), ...state.config.selectedSeats.filter((s) => s.startsWith("ext:"))];
      }
      if (selectedSeats !== undefined) {
        const normalized = normalizeSeatList(selectedSeats, state.config.knownClaudeModels, state.config.externalProviders, state.config.selectedModel);
        if (JSON.stringify(normalized) !== JSON.stringify(state.config.selectedSeats)) { state.config.selectedSeats = normalized; changed = true; seatsChanged = true; }
        const firstNative = normalized.find((s) => s.startsWith("native:"));
        if (firstNative) { const m = parseSeatId(firstNative).value; if (m && state.config.selectedModel !== m) { state.config.selectedModel = m; changed = true; } }
      }
      if (seatsChanged) {
        if (activeSess.phase === "DEBATING") activeSess.modelChangedPending = true;
        else if (activeSess.phase === "SLEEPING" && (JSON.stringify(activeSess.activeSeats || []) !== JSON.stringify(state.config.selectedSeats || []) || (activeSess.modelUsed && activeSess.modelUsed !== state.config.selectedModel))) {
          activeSess.resetRequested = Boolean(activeSess.workerName || (activeSess.workerNames || []).length);
        }
      }
      if (uiDensity !== undefined) {
        const d = String(uiDensity).trim().toLowerCase();
        if (!VALID_DENSITIES.has(d)) return { skipPersist: true, value: { ok: false, error: `无效面板复杂度: ${uiDensity}` } };
        state.config.uiDensity = d;
      }
      if (uiLocale !== undefined) {
        const loc = String(uiLocale).trim();
        if (!VALID_UI_LOCALES.has(loc)) return { skipPersist: true, value: { ok: false, error: `无效界面语言: ${uiLocale}，仅支持 zh-CN / en-US` } };
        state.config.uiLocale = loc;
      }
      if (briefCharLimit !== undefined) {
        const num = Number(briefCharLimit);
        if (!Number.isFinite(num) || num < 300 || num > 8000) return { skipPersist: true, value: { ok: false, error: "简报字数上限需在 300–8000 之间" } };
        state.config.briefCharLimit = Math.round(num); changed = true;
      }
      if (bypassArmorForAdvisor !== undefined) { state.config.bypassArmorForAdvisor = Boolean(bypassArmorForAdvisor); guardChanged = true; }
      if (blockerCrossCheck !== undefined) { state.config.blockerCrossCheck = blockerCrossCheck === true; }
      return { value: { ok: true } };
    });
    if (!outcome || !outcome.ok) return outcome;
    if (changed) await io.syncRulesMirror(state);
    if (guardChanged) await io.writeAdvisorGuard(state);
    return { ok: true, snapshot: getSnapshot(targetSid) };
  }

  async function syncModels(models = [], sessionId) {
    const claudeOnly = [...new Set((Array.isArray(models) ? models : []).map((x) => String(x || "").trim()).filter((n) => n && CLAUDE_MODEL_RE.test(n)))];
    if (claudeOnly.length > 0) {
      await io.mutateAndPersist(state, () => {
        state.config.knownClaudeModels = claudeOnly;
        state.config.nativeModelsUpdatedAt = Date.now();
        const resolved = resolveClaudeModel(state.config.selectedModel, claudeOnly);
        state.config.selectedModel = resolved.matched || claudeOnly[0];
        state.config.selectedSeats = normalizeSeatList(state.config.selectedSeats, claudeOnly, state.config.externalProviders, state.config.selectedModel);
      });
      await io.syncRulesMirror(state);
    }
    return { ok: true, claudeModels: [...state.config.knownClaudeModels], snapshot: getSnapshot(sessionId) };
  }

  async function saveExternalProvider(input = {}) {
    const label = String(input.label || input.modelId || "").trim();
    const modelId = String(input.modelId || "").trim();
    const protocol = VALID_PROTOCOLS.has(String(input.protocol || "").toLowerCase()) ? String(input.protocol).toLowerCase() : "openai";
    const effort = VALID_EFFORTS.has(String(input.effort || "").toLowerCase()) ? String(input.effort).toLowerCase() : "auto";
    const urlCheck = validateBaseUrl(input.baseUrl);
    if (!urlCheck.ok) return { ok: false, error: urlCheck.error };
    if (!modelId) return { ok: false, error: "外部模型 Model ID 不能为空" };
    const rawId = String(input.id || "").trim();
    const id = rawId || `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
    if (apiKey) await secretStore.setSecret(id, apiKey);
    const nextMeta = await io.mutateAndPersist(state, () => {
      const idx = state.config.externalProviders.findIndex((p) => p.id === id);
      const prevModels = idx >= 0 && Array.isArray(state.config.externalProviders[idx].availableModels)
        ? state.config.externalProviders[idx].availableModels
        : [];
      const incomingModels = Array.isArray(input.availableModels) ? input.availableModels : prevModels;
      const availableModels = [...new Set([modelId, ...incomingModels].map((m) => String(m || "").trim()).filter(Boolean))].slice(0, 120);
      const meta = { id, label: label || modelId, protocol, baseUrl: urlCheck.normalized, modelId, effort, availableModels };
      if (idx >= 0) state.config.externalProviders[idx] = meta;
      else state.config.externalProviders.push(meta);
      if (input.autoSelect !== false && !state.config.selectedSeats.includes(`ext:${id}`)) {
        state.config.selectedSeats = [...state.config.selectedSeats, `ext:${id}`];
      }
      return { value: meta };
    });
    await io.syncRulesMirror(state);
    return { ok: true, provider: nextMeta, snapshot: getSnapshot() };
  }

  async function setExternalProviderModels(id, models = []) {
    const targetId = String(id || "").trim();
    const res = await io.mutateAndPersist(state, () => {
      const idx = state.config.externalProviders.findIndex((p) => p.id === targetId);
      if (idx < 0) return { skipPersist: true, value: { ok: false, error: "未找到该外部模型配置" } };
      const cur = state.config.externalProviders[idx];
      const clean = [...new Set(models.map((m) => String(m || "").trim()).filter(Boolean))].slice(0, 120);
      const nextModelId = clean.length > 0 && !clean.includes(cur.modelId) ? clean[0] : cur.modelId;
      state.config.externalProviders[idx] = { ...cur, modelId: nextModelId, availableModels: clean.length > 0 ? clean : [cur.modelId] };
      return { value: { ok: true, provider: state.config.externalProviders[idx] } };
    });
    if (!res.ok) return res;
    return { ok: true, provider: res.provider, snapshot: getSnapshot() };
  }

  async function switchExternalModel(id, modelId, effort) {
    const targetId = String(id || "").trim();
    const nextMod = typeof modelId === "string" ? modelId.trim() : "";
    const hasEff = typeof effort === "string" && VALID_EFFORTS.has(effort.trim().toLowerCase());
    const nextEff = hasEff ? effort.trim().toLowerCase() : "";
    if (!nextMod && !hasEff) return { ok: false, error: "缺少有效 Model ID 或思考强度" };
    const res = await io.mutateAndPersist(state, () => {
      const idx = state.config.externalProviders.findIndex((p) => p.id === targetId);
      if (idx < 0) return { skipPersist: true, value: { ok: false, error: "未找到该外部模型配置" } };
      const cur = state.config.externalProviders[idx];
      const modelVal = nextMod || cur.modelId;
      const models = nextMod ? [...new Set([modelVal, ...(Array.isArray(cur.availableModels) ? cur.availableModels : [])])].slice(0, 120) : (Array.isArray(cur.availableModels) ? cur.availableModels : []);
      state.config.externalProviders[idx] = { ...cur, modelId: modelVal, effort: hasEff ? nextEff : (cur.effort || "auto"), availableModels: models };
      return { value: { ok: true, provider: state.config.externalProviders[idx] } };
    });
    if (!res.ok) return res;
    await io.syncRulesMirror(state);
    return { ok: true, provider: res.provider, snapshot: getSnapshot() };
  }

  async function deleteExternalProvider(id) {
    const targetId = String(id || "").trim();
    if (!targetId) return { ok: false, error: "缺少模型 ID" };
    await io.mutateAndPersist(state, () => {
      state.config.externalProviders = state.config.externalProviders.filter((p) => p.id !== targetId);
      state.config.selectedSeats = normalizeSeatList(
        state.config.selectedSeats.filter((s) => s !== `ext:${targetId}`),
        state.config.knownClaudeModels, state.config.externalProviders, state.config.selectedModel
      );
    });
    await secretStore.deleteSecret(targetId);
    await io.syncRulesMirror(state);
    return { ok: true, snapshot: getSnapshot() };
  }

  function getExternalProviderAuth(id) {
    io.reloadIfChangedSync(state);
    const provider = state.config.externalProviders.find((p) => p.id === String(id || "").trim());
    return provider ? { provider, apiKey: secretStore.getSecret(provider.id) } : null;
  }

  async function awaitApproval({ sessionId, topicSummary, strategy, modelUsed, brief } = {}) {
    const sidOut = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      session.topicSummary = (topicSummary || session.topicSummary || "待评估议题").trim();
      session.strategy = VALID_STRATEGIES.has(strategy) ? strategy : "blind_first";
      session.modelRequested = state.config.selectedModel;
      if (modelUsed) session.modelUsed = String(modelUsed).trim();
      session.lastError = "";
      session.pendingApprovalBrief = typeof brief === "string" ? brief.trim() : "";
      transitionSession(session, "AWAITING_APPROVAL");
      pruneOldSessions();
      return { value: session.sessionId };
    });
    return { ok: true, snapshot: getSnapshot(sidOut) };
  }

  async function beginSession({ sessionId, topicSummary, strategy, modelUsed, workerName, workerNames, activeSeats, brief, allowLongBrief = false } = {}) {
    const briefText = typeof brief === "string" ? brief.trim() : "";
    if (!briefText) return { ok: false, code: "EMPTY_BRIEF", error: "简报内容不能为空" };
    const outcome = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      if (!allowLongBrief && briefText.length > state.config.briefCharLimit) {
        return {
          skipPersist: true,
          value: { ok: false, code: "BRIEF_TOO_LONG", limit: state.config.briefCharLimit, actual: briefText.length, error: `简报长度 ${briefText.length} 字超出上限 ${state.config.briefCharLimit} 字` },
        };
      }
      const nextSeats = Array.isArray(activeSeats) && activeSeats.length > 0 ? [...activeSeats] : [...state.config.selectedSeats];
      const hasNative = nextSeats.some((s) => String(s).startsWith("native:"));
      const nextWorker = hasNative ? String(workerName || session.workerName || "claude-advisor").trim() : "";
      const nextWorkers = hasNative
        ? (Array.isArray(workerNames) && workerNames.length > 0 ? workerNames.map((w) => String(w).trim()).filter(Boolean) : [nextWorker])
        : [];
      const seatsSwitched = JSON.stringify(session.activeSeats || []) !== JSON.stringify(nextSeats);
      const workersSwitched = JSON.stringify(session.workerNames || []) !== JSON.stringify(nextWorkers);
      if (session.resetRequested || (hasNative && (!session.workerName || session.workerName !== nextWorker)) || (session.roundCount > 0 && (seatsSwitched || workersSwitched))) {
        Object.assign(session, {
          rounds: [], roundCount: 0, claudeReplies: 0, externalReplies: 0, totalChars: 0,
          estClaudeInputTokens: 0, estClaudeOutputTokens: 0, estClaudeTokens: 0, estExternalTokens: 0,
          claudeContextChars: 0, externalHistories: {}, pendingUserInterjection: [],
          conclusion: createEmptySession(session.sessionId, state.config.selectedModel).conclusion,
        });
      }
      const normStrategy = VALID_STRATEGIES.has(strategy) ? strategy : "blind_first";
      const blindCheck = normStrategy === "blind_first" ? validateBlindBrief(briefText) : { ok: true, missing: [] };
      session.workerName = nextWorker; session.workerNames = nextWorkers; session.activeSeats = nextSeats;
      session.topicSummary = (topicSummary || session.topicSummary || "会诊议题").trim();
      session.strategy = normStrategy;
      session.modelRequested = state.config.selectedModel;
      session.modelUsed = String(modelUsed || state.config.selectedModel).trim();
      session.resetRequested = false; session.resetHintDismissedEpoch = 0;
      session.pauseRequested = false; session.modelChangedPending = false;
      session.lastError = ""; delete session.pendingApprovalBrief;

      const tok = estimateTokens(briefText);
      session.estClaudeInputTokens += Math.round(session.claudeContextChars * 0.45) + tok;
      session.estClaudeTokens = session.estClaudeInputTokens + session.estClaudeOutputTokens;
      session.claudeContextChars += briefText.length;
      session.totalChars += briefText.length;
      session.roundCount += 1;
      session.rounds.push({
        id: session.roundCount, actor: "gemini", seatKind: "main", seatLabel: "主模型",
        kind: session.strategy === "red_team" ? "red_team_brief" : "blind_brief",
        content: briefText, chars: briefText.length, estTokens: tok, timestamp: new Date().toISOString(),
      });
      transitionSession(session, "DEBATING");
      pruneOldSessions();
      return { value: { ok: true, sid: session.sessionId, missing: blindCheck.missing } };
    });
    if (!outcome.ok) return outcome;
    await io.writeAdvisorGuard(state, { bypassUntil: Date.now() + 90_000, mainSessionId: outcome.sid });
    return { ok: true, blindBriefMissing: outcome.missing, snapshot: getSnapshot(outcome.sid) };
  }

  async function appendRound({ sessionId, actor, kind, content, seatId, seatLabel, seatKind } = {}) {
    const text = typeof content === "string" ? content.trim() : "";
    if (!text) return { ok: false, error: "轮次内容不能为空" };
    const normActor = actor === "claude" ? "claude" : actor === "user" ? "user" : "gemini";
    const normKind = seatKind || (normActor === "claude" ? "native" : normActor === "user" ? "user" : "main");
    const tok = estimateTokens(text);
    const meta = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      if (normActor === "claude") {
        if (normKind === "external") { session.externalReplies = (session.externalReplies || 0) + 1; session.estExternalTokens = (session.estExternalTokens || 0) + tok; }
        else { session.claudeReplies += 1; session.estClaudeOutputTokens += tok; session.claudeContextChars += text.length; }
      } else if (normActor === "gemini") {
        session.estClaudeInputTokens += Math.round(session.claudeContextChars * 0.45) + tok;
        session.claudeContextChars += text.length;
      }
      session.estClaudeTokens = session.estClaudeInputTokens + session.estClaudeOutputTokens;
      session.totalChars += text.length; session.roundCount += 1;
      session.rounds.push({
        id: session.roundCount, actor: normActor, seatId: seatId ? String(seatId) : "", seatKind: normKind,
        seatLabel: seatLabel ? String(seatLabel) : normActor === "claude" ? "圆桌顾问" : normActor === "user" ? "插话" : "主模型",
        kind: String(kind || (normActor === "claude" ? "critique" : "rebuttal")), content: text, chars: text.length, estTokens: tok, timestamp: new Date().toISOString(),
      });
      if (session.rounds.length > 60) session.rounds = session.rounds.slice(-60);
      if (normActor === "gemini" && session.pendingUserInterjection.length > 0) session.pendingUserInterjection = [];
      if (session.phase === "IDLE" || session.phase === "SLEEPING" || session.phase === "ROUND_PAUSED") transitionSession(session, "DEBATING");
      else { session.updatedAt = new Date().toISOString(); state.activeSessionId = session.sessionId; }
      return { value: { sid: session.sessionId, pauseRequested: session.pauseRequested || state.config.mode === "off", resetRequested: session.resetRequested, pendingUserInterjection: [...session.pendingUserInterjection] } };
    });
    return { ok: true, mode: state.config.mode, cadence: state.config.cadence, maxAutoRounds: state.config.maxAutoRounds, abortedByOff: state.config.mode === "off", pauseRequested: meta.pauseRequested, resetRequested: meta.resetRequested, pendingUserInterjection: meta.pendingUserInterjection, snapshot: getSnapshot(meta.sid) };
  }

  async function recordExternalTurn({ sessionId, provider, prompt, replyText, usage, resetHistory = false } = {}) {
    const sidOut = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      if (!session.externalHistories || typeof session.externalHistories !== "object") session.externalHistories = {};
      const prev = resetHistory ? [] : Array.isArray(session.externalHistories[provider.id]) ? session.externalHistories[provider.id] : [];
      session.externalHistories[provider.id] = [...prev, { role: "user", content: prompt }, { role: "assistant", content: replyText }].slice(-24);
      const tok = Number(usage?.totalTokens || estimateTokens(replyText));
      session.externalReplies = (session.externalReplies || 0) + 1; session.estExternalTokens = (session.estExternalTokens || 0) + tok;
      session.totalChars += replyText.length; session.roundCount += 1;
      session.rounds.push({
        id: session.roundCount, actor: "claude", seatId: `ext:${provider.id}`, seatKind: "external",
        seatLabel: `${provider.label} (API)`, kind: "external_critique", content: replyText, chars: replyText.length, estTokens: tok, timestamp: new Date().toISOString(),
      });
      if (session.rounds.length > 60) session.rounds = session.rounds.slice(-60);
      if (session.phase === "IDLE" || session.phase === "SLEEPING" || session.phase === "ROUND_PAUSED") transitionSession(session, "DEBATING");
      else { session.updatedAt = new Date().toISOString(); state.activeSessionId = session.sessionId; }
      return { value: session.sessionId };
    });
    return getSnapshot(sidOut);
  }

  async function awaitNextRound({ sessionId, summary } = {}) {
    const sidOut = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      if (typeof summary === "string" && summary.trim()) session.pendingApprovalBrief = summary.trim();
      session.pauseRequested = false;
      transitionSession(session, "ROUND_PAUSED");
      return { value: session.sessionId };
    });
    return { ok: true, snapshot: getSnapshot(sidOut) };
  }

  function getExternalHistory(sessionId, providerId) {
    io.reloadIfChangedSync(state);
    const hist = getOrCreateSession(sessionId).externalHistories?.[providerId];
    return Array.isArray(hist) ? [...hist] : [];
  }

  async function concludeSession({ sessionId, summary, blindSpots, pendingDecisions } = {}) {
    const sidOut = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      session.conclusion = { summary: typeof summary === "string" ? summary.trim() : "", blindSpots: normalizeStringArray(blindSpots), pendingDecisions: normalizeStringArray(pendingDecisions), consensusMarkdown: "", concludedAt: new Date().toISOString() };
      session.conclusion.consensusMarkdown = buildMinutesMarkdown(session, state.config);
      session.pauseRequested = false;
      session.modelChangedPending = false;
      session.lastError = "";
      transitionSession(session, "SLEEPING");
      return { value: session.sessionId };
    });
    return { ok: true, snapshot: getSnapshot(sidOut) };
  }

  async function recordError({ sessionId, error } = {}) {
    const sidOut = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      session.lastError = String(error || "圆桌顾问调用失败").trim();
      session.pauseRequested = false;
      transitionSession(session, "ERROR");
      return { value: session.sessionId };
    });
    return { ok: true, snapshot: getSnapshot(sidOut) };
  }

  async function controlSession({ sessionId, control, text } = {}) {
    const res = await io.mutateAndPersist(state, () => {
      const session = getOrCreateSession(sessionId);
      if (control === "pause") {
        session.pauseRequested = true;
        if (session.phase === "DEBATING") transitionSession(session, "PAUSING");
        else { session.epoch += 1; session.updatedAt = new Date().toISOString(); }
        return { value: { ok: true, sid: session.sessionId } };
      }
      if (control === "reset") {
        const next = createEmptySession(session.sessionId, state.config.selectedModel);
        next.epoch = session.epoch + 1;
        next.resetRequested = Boolean(session.workerName || (session.workerNames || []).length);
        next.workerName = session.workerName;
        next.workerNames = [...(session.workerNames || [])];
        state.sessions[session.sessionId] = next;
        state.activeSessionId = session.sessionId;
        return { value: { ok: true, sid: session.sessionId } };
      }
      if (control === "interject") {
        const note = typeof text === "string" ? text.trim() : "";
        if (!note) return { skipPersist: true, value: { ok: false, error: "插话内容不能为空" } };
        session.pendingUserInterjection.push(note);
        session.roundCount += 1;
        session.totalChars += note.length;
        session.rounds.push({ id: session.roundCount, actor: "user", seatKind: "user", seatLabel: "你的插话", kind: "interjection", content: note, chars: note.length, estTokens: estimateTokens(note), timestamp: new Date().toISOString() });
        session.updatedAt = new Date().toISOString();
        state.activeSessionId = session.sessionId;
        return { value: { ok: true, sid: session.sessionId } };
      }
      if (control === "clear_interjection") { session.pendingUserInterjection = []; session.updatedAt = new Date().toISOString(); return { value: { ok: true, sid: session.sessionId } }; }
      if (control === "dismiss_reset_hint") { session.resetHintDismissedEpoch = Number(session.epoch || 0) || 1; session.updatedAt = new Date().toISOString(); return { value: { ok: true, sid: session.sessionId } }; }
      if (control === "select_session") {
        if (sessionId && state.sessions[sessionId]) { state.activeSessionId = sessionId; return { value: { ok: true, sid: state.activeSessionId } }; }
        return { skipPersist: true, value: { ok: true, sid: state.activeSessionId } };
      }
      return { skipPersist: true, value: { ok: false, error: `未知控制指令: ${control}` } };
    });
    if (!res.ok) return res;
    return { ok: true, snapshot: getSnapshot(res.sid) };
  }

  return {
    getSnapshot, setConfig, syncModels, saveExternalProvider, deleteExternalProvider,
    setExternalProviderModels, switchExternalModel,
    importProviderPlugins, removeProviderPlugin,
    getExternalProviderAuth, getExternalHistory, recordExternalTurn,
    awaitApproval, awaitNextRound, beginSession, appendRound, concludeSession, recordError, controlSession,
    syncRulesMirror: () => io.syncRulesMirror(state),
  };
}
