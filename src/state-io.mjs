/**
 * Persistence, advisor-guard, and rules-mirror I/O helpers for state-store.
 */
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { renameWithRetry, withFileLock, writeJsonAtomically } from "./file-lock.mjs";
import {
  CLAUDE_MODEL_RE,
  DEFAULT_CONFIG,
  MODE_LABELS,
  REAL_CLAUDE_55_MODELS,
  VALID_CADENCES,
  VALID_DENSITIES,
  VALID_EFFORTS,
  VALID_MODES,
  VALID_PHASES,
  VALID_PROTOCOLS,
  createEmptySession,
  formatSeatLabel,
  normalizeSeatList,
  resolveClaudeModel,
} from "./council-helpers.mjs";
import { VALID_UI_LOCALES } from "./ui-i18n.mjs";

const RULES_START_MARK = "<!-- AGY_COUNCIL_STATE_START -->";
const RULES_END_MARK = "<!-- AGY_COUNCIL_STATE_END -->";

export function sanitizeProviderMeta(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  const label = String(raw.label || raw.modelId || "").trim();
  const modelId = String(raw.modelId || "").trim();
  const baseUrl = String(raw.baseUrl || "").trim().replace(/\/+$/, "");
  const protocol = VALID_PROTOCOLS.has(String(raw.protocol || "").toLowerCase())
    ? String(raw.protocol).toLowerCase()
    : "openai";
  const effort = VALID_EFFORTS.has(String(raw.effort || "").toLowerCase())
    ? String(raw.effort).toLowerCase()
    : "auto";
  if (!id || !modelId || !baseUrl) return null;
  const availableModels = Array.isArray(raw.availableModels)
    ? [...new Set(raw.availableModels.map((m) => String(m || "").trim()).filter(Boolean))].slice(0, 120)
    : [];
  return { id, label: label || modelId, protocol, baseUrl, modelId, effort, availableModels };
}

export function createStatePersistence({ resolvedDataDir, resolvedPluginRoot }) {
  const statePath = path.join(resolvedDataDir, "state.json");
  const backupPath = `${statePath}.bak`;
  const lockDir = path.join(resolvedDataDir, "state.lock");
  const guardPath = path.join(resolvedDataDir, "advisor-guard.json");
  let writeSeq = 0;
  let lastLoadedSig = "";
  let persistChain = Promise.resolve();

  function applyParsedState(state, parsed) {
    if (!parsed || typeof parsed !== "object") return false;
    const cfg = parsed.config && typeof parsed.config === "object" ? parsed.config : {};
    const known =
      Array.isArray(cfg.knownClaudeModels) && cfg.knownClaudeModels.length > 0
        ? [...new Set(cfg.knownClaudeModels.map((m) => String(m).trim()).filter((m) => m && CLAUDE_MODEL_RE.test(m)))]
        : [...DEFAULT_CONFIG.knownClaudeModels];
    const extProviders = Array.isArray(cfg.externalProviders)
      ? cfg.externalProviders.map(sanitizeProviderMeta).filter(Boolean)
      : [];
    const fallbackModel =
      typeof cfg.selectedModel === "string" && cfg.selectedModel.trim()
        ? cfg.selectedModel.trim()
        : DEFAULT_CONFIG.selectedModel;
    const resolvedSel = resolveClaudeModel(fallbackModel, known).matched || known[0] || DEFAULT_CONFIG.selectedModel;
    const seats = normalizeSeatList(cfg.selectedSeats, known, extProviders, resolvedSel);

    state.rev = Number.isInteger(parsed.rev) && parsed.rev >= 0 ? parsed.rev : Number(state.rev || 0);
    state.config = {
      mode: VALID_MODES.has(cfg.mode) ? cfg.mode : DEFAULT_CONFIG.mode,
      cadence: VALID_CADENCES.has(cfg.cadence) ? cfg.cadence : DEFAULT_CONFIG.cadence,
      maxAutoRounds:
        Number.isFinite(cfg.maxAutoRounds) && cfg.maxAutoRounds >= 2
          ? Math.min(15, Math.round(cfg.maxAutoRounds))
          : DEFAULT_CONFIG.maxAutoRounds,
      selectedModel: resolvedSel,
      selectedSeats: seats,
      uiDensity: VALID_DENSITIES.has(cfg.uiDensity) ? cfg.uiDensity : DEFAULT_CONFIG.uiDensity,
      briefCharLimit:
        Number.isFinite(cfg.briefCharLimit) && cfg.briefCharLimit >= 300
          ? Math.min(8000, Math.round(cfg.briefCharLimit))
          : DEFAULT_CONFIG.briefCharLimit,
      knownClaudeModels: known.length > 0 ? known : [...REAL_CLAUDE_55_MODELS],
      nativeModelsUpdatedAt: Number.isFinite(cfg.nativeModelsUpdatedAt) ? cfg.nativeModelsUpdatedAt : 0,
      externalProviders: extProviders,
      bypassArmorForAdvisor: cfg.bypassArmorForAdvisor !== false,
      blockerCrossCheck: cfg.blockerCrossCheck === true,
      uiLocale: VALID_UI_LOCALES.has(cfg.uiLocale) ? cfg.uiLocale : DEFAULT_CONFIG.uiLocale,
    };
    if (parsed.sessions && typeof parsed.sessions === "object") {
      const nextSessions = {};
      for (const [sid, sVal] of Object.entries(parsed.sessions)) {
        if (!sVal || typeof sVal !== "object") continue;
        const base = createEmptySession(sid, state.config.selectedModel);
        nextSessions[sid] = {
          ...base,
          ...sVal,
          sessionId: sid,
          phase: VALID_PHASES.has(sVal.phase) ? sVal.phase : "IDLE",
          epoch: Number.isInteger(sVal.epoch) ? sVal.epoch : 0,
          resetHintDismissedEpoch: Number.isInteger(sVal.resetHintDismissedEpoch) ? sVal.resetHintDismissedEpoch : 0,
          workerNames: Array.isArray(sVal.workerNames) ? sVal.workerNames : [],
          activeSeats: Array.isArray(sVal.activeSeats) ? sVal.activeSeats : [],
          rounds: Array.isArray(sVal.rounds) ? sVal.rounds : [],
          externalHistories:
            sVal.externalHistories && typeof sVal.externalHistories === "object" ? sVal.externalHistories : {},
          pendingUserInterjection: Array.isArray(sVal.pendingUserInterjection)
            ? sVal.pendingUserInterjection
            : [],
          conclusion: {
            ...base.conclusion,
            ...(sVal.conclusion && typeof sVal.conclusion === "object" ? sVal.conclusion : {}),
          },
        };
      }
      if (Object.keys(nextSessions).length > 0) state.sessions = nextSessions;
    }
    state.activeSessionId =
      typeof parsed.activeSessionId === "string" && state.sessions[parsed.activeSessionId]
        ? parsed.activeSessionId
        : Object.keys(state.sessions)[0] || "default";
    return true;
  }

  function reloadIfChangedSync(state, force = false) {
    let stat;
    try {
      stat = fsSync.statSync(statePath);
    } catch {
      if (force && fsSync.existsSync(backupPath)) {
        try { applyParsedState(state, JSON.parse(fsSync.readFileSync(backupPath, "utf8"))); } catch {}
      }
      return;
    }
    const sig = `${stat.mtimeMs}:${stat.size}`;
    if (!force && sig === lastLoadedSig) return;
    try {
      const parsed = JSON.parse(fsSync.readFileSync(statePath, "utf8"));
      if (applyParsedState(state, parsed)) lastLoadedSig = sig;
    } catch {
      try { applyParsedState(state, JSON.parse(fsSync.readFileSync(backupPath, "utf8"))); } catch {}
    }
  }

  async function writeStateAtomically(state) {
    state.rev = Number(state.rev || 0) + 1;
    const payload = JSON.stringify(state, null, 2);
    writeSeq += 1;
    await writeJsonAtomically(statePath, payload, { backupPath });
    try {
      const st = await fs.stat(statePath);
      lastLoadedSig = `${st.mtimeMs}:${st.size}`;
    } catch {}
  }

  function mutateAndPersist(state, mutator) {
    const job = persistChain.catch(() => {}).then(() =>
      withFileLock(lockDir, async () => {
        reloadIfChangedSync(state, true);
        const out = mutator();
        if (out && out.skipPersist) return out.value;
        await writeStateAtomically(state);
        return out ? out.value : undefined;
      })
    );
    persistChain = job.catch(() => {});
    return job;
  }

  async function writeAdvisorGuard(state, { bypassUntil, mainSessionId } = {}) {
    try {
      await fs.mkdir(resolvedDataDir, { recursive: true });
      let current = { enabled: true, advisorCids: [], bypassUntil: 0, mainSessionId: "" };
      try {
        const parsed = JSON.parse(await fs.readFile(guardPath, "utf8"));
        if (parsed && typeof parsed === "object") current = { ...current, ...parsed };
      } catch {
        // new file
      }
      current.enabled = state.config.bypassArmorForAdvisor !== false;
      if (typeof bypassUntil === "number") current.bypassUntil = bypassUntil;
      if (typeof mainSessionId === "string" && mainSessionId) {
        current.mainSessionId = mainSessionId;
        current.advisorCids = (Array.isArray(current.advisorCids) ? current.advisorCids : [])
          .filter((cid) => cid && cid !== mainSessionId)
          .slice(-64);
      }
      const rand = crypto.randomBytes(3).toString("hex");
      const tmp = path.join(resolvedDataDir, `advisor-guard.tmp.${process.pid}.${rand}.json`);
      await fs.writeFile(tmp, JSON.stringify(current, null, 2), "utf8");
      await renameWithRetry(tmp, guardPath);
    } catch {
      // fail-open
    }
  }

  async function syncRulesMirror(state) {
    if (!resolvedPluginRoot) return;
    const rulesPath = path.join(resolvedPluginRoot, "rules", "AGENTS.md");
    try {
      const current = await fs.readFile(rulesPath, "utf8");
      const startIdx = current.indexOf(RULES_START_MARK);
      const endIdx = current.indexOf(RULES_END_MARK);
      if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return;
      const modeText = MODE_LABELS[state.config.mode] || MODE_LABELS.guided;
      const cadText = state.config.cadence === "step_manual" ? "手动逐轮" : "自动多轮";
      const seatNames = (state.config.selectedSeats || [])
        .map((s) => formatSeatLabel(s, state.config.externalProviders))
        .join("+");
      const block = `${RULES_START_MARK}\n当前全局状态：档位=${modeText} | 推进=${cadText} | 默认模型=${state.config.selectedModel} | 参会席位=${seatNames || state.config.selectedModel} | 简报上限=${state.config.briefCharLimit}字\n${RULES_END_MARK}`;
      const updated = `${current.slice(0, startIdx)}${block}${current.slice(endIdx + RULES_END_MARK.length)}`;
      if (updated !== current) await fs.writeFile(rulesPath, updated, "utf8");
    } catch {
      // fail-open
    }
  }

  return { reloadIfChangedSync, mutateAndPersist, writeAdvisorGuard, syncRulesMirror };
}
