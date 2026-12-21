/**
 * Structured verdict gate & same-seat Concern folding for multi-model roundtables (v0.4).
 *
 * Design guarantees:
 * - Strips fenced code blocks before inspecting the strict final non-empty line.
 * - [VERDICT: PASS] is accepted as a strict alias for [CONSENSUS].
 * - Short-circuits ONLY from round 2+ when ALL seats pass AND zero [Blocker] items are open.
 * - Fails closed to REVISE on missing/ambiguous verdicts or any open [Blocker].
 * - NEVER deduplicates [Blocker] items; NEVER deduplicates across seats.
 * - Folds duplicate [Concern] items only within the same seatId (adds count).
 */

const FENCED_BLOCK_RE = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g;
const FINAL_PASS_RE = /^\[(?:VERDICT:\s*PASS|CONSENSUS)\]$/i;
const FINAL_REVISE_RE = /^\[VERDICT:\s*REVISE\]$/i;
const FINAL_DECISION_RE = /^\[NEED_USER_DECISION\]$/i;
const FINAL_INFO_RE = /^\[NEED_INFO\]$/i;
const FINDING_LINE_RE = /^\s*(?:(?:[-*]|\d+[.)])\s*)?(?:\*\*)?\[(Blocker|Concern|Suggestion)\](?:\*\*)?\s*(.+)$/i;
const TABLE_SEP_RE = /^\s*\|?[\s:-]+\|[\s|:-]*$/;
const TABLE_SEV_RE = /^(?:\*\*)?\[?(Blocker|Concern|Suggestion)\]?(?:\*\*)?(?:[（(][^）)]*[）)])?$/i;

function parseTableFinding(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith("|") || !trimmed.includes("|", 1) || TABLE_SEP_RE.test(trimmed)) return null;
  const cells = trimmed.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  if (cells.length < 2) return null;
  for (let i = 0; i < cells.length; i += 1) {
    const m = TABLE_SEV_RE.exec(cells[i]);
    if (!m) continue;
    const rawLevel = m[1].toLowerCase();
    const level = rawLevel === "blocker" ? "Blocker" : rawLevel === "concern" ? "Concern" : "Suggestion";
    const desc = cells.filter((_, idx) => idx !== i && cells[idx]).join(" | ");
    if (!desc) return null;
    return { level, text: desc };
  }
  return null;
}

export function stripCodeFences(text) {
  return String(text || "").replace(FENCED_BLOCK_RE, "\n");
}

export function parseFinalVerdict(text) {
  const cleaned = stripCodeFences(text);
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const last = lines.length > 0 ? lines[lines.length - 1] : "";
  if (FINAL_PASS_RE.test(last)) return "PASS";
  if (FINAL_DECISION_RE.test(last)) return "NEED_USER_DECISION";
  if (FINAL_INFO_RE.test(last)) return "NEED_INFO";
  if (FINAL_REVISE_RE.test(last)) return "REVISE";
  return "REVISE"; // fail-closed
}

export function extractTaggedFindings(text, seatId = "seat") {
  const cleaned = stripCodeFences(text);
  const findings = [];
  for (const line of cleaned.split(/\r?\n/)) {
    const m = FINDING_LINE_RE.exec(line);
    if (m) {
      const rawLevel = m[1].toLowerCase();
      const level =
        rawLevel === "blocker" ? "Blocker" : rawLevel === "concern" ? "Concern" : "Suggestion";
      const body = m[2].trim();
      if (body) findings.push({ seatId: String(seatId || "seat"), level, text: body });
      continue;
    }
    const tb = parseTableFinding(line);
    if (tb) findings.push({ seatId: String(seatId || "seat"), level: tb.level, text: tb.text });
  }
  return findings;
}

function normalizeConcernKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\s，。、；：！？,.;:!?()[\]{}"'`]+/g, "");
}

/**
 * Fold repeated [Concern] items ONLY within the same seatId.
 * [Blocker] and [Suggestion] items and cross-seat findings are never merged.
 */
export function foldSameSeatConcerns(findings = []) {
  const result = [];
  const concernIndex = new Map();
  for (const item of findings) {
    if (!item || typeof item !== "object") continue;
    if (item.level !== "Concern") {
      result.push({ ...item, count: 1 });
      continue;
    }
    const key = `${item.seatId}::${normalizeConcernKey(item.text)}`;
    if (concernIndex.has(key)) {
      const idx = concernIndex.get(key);
      result[idx].count += 1;
    } else {
      concernIndex.set(key, result.length);
      result.push({ ...item, count: 1 });
    }
  }
  return result;
}

export function evaluateRoundVerdicts({ roundNumber = 1, entries = [] } = {}) {
  const list = Array.isArray(entries) ? entries.filter((e) => e && typeof e.text === "string") : [];
  const perSeat = [];
  const allFindings = [];
  const openBlockers = [];

  for (const entry of list) {
    const seatId = String(entry.seatId || entry.label || "seat");
    const verdict = parseFinalVerdict(entry.text);
    const findings = extractTaggedFindings(entry.text, seatId);
    const blockers = findings.filter((f) => f.level === "Blocker");
    allFindings.push(...findings);
    openBlockers.push(...blockers);
    perSeat.push({
      seatId,
      label: entry.label || seatId,
      verdict,
      blockerCount: blockers.length,
    });
  }

  const foldedFindings = foldSameSeatConcerns(allFindings);
  const foldedConcerns = foldedFindings.filter((f) => f.level === "Concern");
  const allPassed = perSeat.length > 0 && perSeat.every((s) => s.verdict === "PASS");
  const hasNeedDecision = perSeat.some((s) => s.verdict === "NEED_USER_DECISION");
  const hasNeedInfo = perSeat.some((s) => s.verdict === "NEED_INFO");

  let status = "REVISE";
  let canShortCircuit = false;
  let reason = "";

  if (perSeat.length === 0) {
    status = "REVISE";
    reason = "无有效席位回复";
  } else if (hasNeedInfo) {
    status = "NEED_INFO";
    reason = "有席位请求补充事实信息";
  } else if (hasNeedDecision) {
    status = "NEED_USER_DECISION";
    reason = "存在待用户拍板取舍项";
  } else if (openBlockers.length > 0) {
    status = "REVISE";
    reason = `仍有 ${openBlockers.length} 项未关 [Blocker]`;
  } else if (!allPassed) {
    status = "REVISE";
    reason = "尚有席位未给出末行 [VERDICT: PASS] / [CONSENSUS]";
  } else if (!Number.isInteger(Number(roundNumber)) || Number(roundNumber) < 2) {
    status = "REVISE";
    reason = "首轮盲审不提前短路（需第 2 轮起无未关 [Blocker]）";
  } else {
    status = "PASS";
    canShortCircuit = true;
    reason = `第 ${roundNumber} 轮全席位通过且 0 未关 [Blocker]`;
  }

  return {
    status,
    canShortCircuit,
    openBlockers,
    foldedConcerns,
    foldedFindings,
    perSeat,
    reason,
  };
}

/**
 * Optional S3: validate a revision-bound zero-reemission approval note.
 * Disabled on round 1 and whenever any open [Blocker] exists.
 */
export function validateApprovalNote(note, { roundNumber = 1, currentRev = 0, openBlockers = [] } = {}) {
  if (!note || typeof note !== "object" || note.agreed !== true) {
    return { ok: false, error: "缺少 agreed: true 确认" };
  }
  if (!Number.isInteger(Number(roundNumber)) || Number(roundNumber) < 2) {
    return { ok: false, error: "首轮禁止零复述同意" };
  }
  if (Array.isArray(openBlockers) && openBlockers.length > 0) {
    return { ok: false, error: `仍有 ${openBlockers.length} 项未关 [Blocker]，禁止零复述同意` };
  }
  if (!Number.isInteger(note.rev) || note.rev !== Number(currentRev)) {
    return { ok: false, error: `版本号不匹配（期望 rev=${currentRev}，收到 ${note.rev}）` };
  }
  if (typeof note.checked !== "string" || !note.checked.trim()) {
    return { ok: false, error: "须提供已核实边界 checked 描述" };
  }
  return { ok: true };
}
