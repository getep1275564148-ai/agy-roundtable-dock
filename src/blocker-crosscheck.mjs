/**
 * Optional lightweight [Blocker]-only cross-check prompt builder
 * for multi-seat (>= 3) roundtable reviews.
 *
 * Design goals:
 * - Zero third-party dependencies, Node >= 18 compatible.
 * - Default OFF (0 extra token / quota overhead unless explicitly enabled).
 * - Only activates when seatCount >= 3 and at least one unclosed [Blocker] exists.
 * - Strips fenced code blocks (line-based, handles unclosed fences) to prevent spoofed markers.
 * - Excludes [Concern] and [Suggestion] prose completely.
 * - Anonymizes seat identifiers (Seat-A, Seat-B, ...) to keep cross-checks blind.
 */

export const DEFAULT_BLOCKER_CROSS_CHECK = false;
export const MIN_SEATS_FOR_CROSS_CHECK = 3;

const BLOCKER_TAG_RE = /^\s*(?:[-*•]|\d+[.)]|>+)?\s*\[blocker\]\s*[:：\-—]?\s*(.+)$/i;
const FALLBACK_SECRET_RE = /\b(sk-[A-Za-z0-9_\-]{12,}|AIza[0-9A-Za-z_\-]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9\-]{12,})\b/g;

export function normalizeBlockerCrossCheck(value) {
  return value === true;
}

function stripFences(text) {
  if (typeof text !== "string" || text.length === 0) return "";
  const lines = text.split(/\r?\n/);
  const out = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (const line of lines) {
    const trimmed = line.trimStart();
    const match = trimmed.match(/^(`{3,}|~{3,})/);
    if (!inFence && match) {
      inFence = true;
      fenceChar = match[1][0];
      fenceLen = match[1].length;
      continue;
    }
    if (inFence) {
      if (
        match &&
        match[1][0] === fenceChar &&
        match[1].length >= fenceLen &&
        trimmed.slice(match[1].length).trim() === ""
      ) {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

export function anonymizeSeatLabel(index) {
  let n = Number.isInteger(index) && index >= 0 ? index : 0;
  let label = "";
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Seat-${label}`;
}

function safeRedact(text, redactFn) {
  const base = typeof text === "string" ? text : "";
  const redacted = typeof redactFn === "function" ? redactFn(base) : base;
  return String(redacted).replace(FALLBACK_SECRET_RE, "[REDACTED]");
}

export function extractBlockerItems(text, options = {}) {
  const maxItems = Number.isInteger(options.maxItems) && options.maxItems > 0 ? options.maxItems : 20;
  const maxChars = Number.isInteger(options.maxChars) && options.maxChars > 0 ? options.maxChars : 500;
  const cleaned = stripFences(typeof text === "string" ? text : "");
  if (!cleaned.trim()) return [];

  const items = [];

  if (typeof options.extractFindingsFn === "function") {
    const findings = options.extractFindingsFn(cleaned) || [];
    for (const item of findings) {
      // Align with verdict-gate.mjs extractTaggedFindings (`level`) as well as generic (`tag`/`severity`).
      const tag = String(item?.level ?? item?.tag ?? item?.severity ?? "").trim().toLowerCase();
      if (tag !== "blocker") continue;
      const raw = String(item?.text ?? item?.content ?? item?.message ?? "").trim();
      if (!raw) continue;
      items.push(safeRedact(raw, options.redactFn).slice(0, maxChars));
      if (items.length >= maxItems) break;
    }
    return items;
  }

  for (const line of cleaned.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(BLOCKER_TAG_RE);
    if (!match) continue;
    const body = match[1].trim();
    if (!body) continue;
    items.push(safeRedact(body, options.redactFn).slice(0, maxChars));
    if (items.length >= maxItems) break;
  }

  return items;
}

function collectAnonymousBlockers(entries, options = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const grouped = [];
  let totalBlockers = 0;

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i] || {};
    const text = typeof entry.text === "string"
      ? entry.text
      : typeof entry.content === "string"
        ? entry.content
        : typeof entry.output === "string"
          ? entry.output
          : "";
    const items = extractBlockerItems(text, options);
    if (items.length === 0) continue;
    grouped.push({
      anonSeat: anonymizeSeatLabel(i),
      items,
    });
    totalBlockers += items.length;
  }

  return { grouped, totalBlockers };
}

export function evaluateBlockerCrossCheck(params = {}) {
  const enabled = normalizeBlockerCrossCheck(params.enabled);
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const seatCount = Number.isInteger(params.seatCount) ? params.seatCount : entries.length;
  const roundNumber = Number.isInteger(params.roundNumber) ? params.roundNumber : 1;

  if (!enabled) {
    return { trigger: false, reason: "disabled", seatCount, blockerCount: 0 };
  }
  if (roundNumber < 1) {
    return { trigger: false, reason: "invalid_round", seatCount, blockerCount: 0 };
  }
  if (seatCount < MIN_SEATS_FOR_CROSS_CHECK) {
    return { trigger: false, reason: "insufficient_seats", seatCount, blockerCount: 0 };
  }
  if (params.hasOpenBlockers === false) {
    return { trigger: false, reason: "no_unclosed_blockers", seatCount, blockerCount: 0 };
  }

  const { totalBlockers } = collectAnonymousBlockers(entries, {
    extractFindingsFn: params.extractFindingsFn,
    redactFn: params.redactFn,
  });

  if (totalBlockers === 0) {
    return { trigger: false, reason: "no_blockers", seatCount, blockerCount: 0 };
  }

  return { trigger: true, reason: "unclosed_blockers_present", seatCount, blockerCount: totalBlockers };
}

export function buildBlockerCrossCheckPrompt(params = {}) {
  const decision = evaluateBlockerCrossCheck(params);
  if (!decision.trigger) return null;

  const { grouped } = collectAnonymousBlockers(params.entries, {
    extractFindingsFn: params.extractFindingsFn,
    redactFn: params.redactFn,
    maxItems: params.maxItemsPerSeat,
    maxChars: params.maxItemChars,
  });
  if (grouped.length === 0) return null;

  const roundLabel = Number.isInteger(params.roundNumber) ? params.roundNumber : 1;
  const lines = [
    `[Round ${roundLabel} · Blocker-Only Cross-Check]`,
    "以下仅列出各席位已匿名化的 [Blocker] 条目（已排除 [Concern] 与 [Suggestion]）。",
    "请逐条核验是否为真实阻塞问题，仅输出精简结论，勿复述已通过项：",
    "- 每条格式：`[B-序号] CONFIRMED | DISPUTED | NEED_EVIDENCE — 一句话理由`",
    "",
  ];

  let idx = 1;
  for (const group of grouped) {
    lines.push(`### ${group.anonSeat}`);
    for (const item of group.items) {
      lines.push(`- [B-${idx}] [Blocker] ${item}`);
      idx += 1;
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

export function summarizeCrossCheckDecision(decision) {
  if (!decision || !decision.trigger) {
    const reason = decision?.reason || "disabled";
    return `blockerCrossCheck: skip (${reason})`;
  }
  return `blockerCrossCheck: ready (${decision.blockerCount} blocker(s) across ${decision.seatCount} seats)`;
}
