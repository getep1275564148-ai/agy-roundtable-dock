/**
 * DSH unified Zero-Reemission approval protocol wrapper.
 * Delegates core invariant checks to src/verdict-gate.mjs#validateApprovalNote
 * (bridging both string and string[] checked fields cleanly).
 */
import { validateApprovalNote } from "../../src/verdict-gate.mjs";

export const APPROVAL_ERROR_CODES = Object.freeze({
  INVALID_PAYLOAD: "ERR_INVALID_PAYLOAD",
  ROUND1_FORBIDDEN: "ERR_ROUND1_FORBIDDEN",
  NOT_AGREED: "ERR_NOT_AGREED",
  STALE_REV: "ERR_STALE_REV",
  OPEN_BLOCKERS: "ERR_OPEN_BLOCKERS",
  MISSING_CHECKED: "ERR_MISSING_CHECKED",
  CORE_REJECTED: "ERR_CORE_REJECTED",
});

export function normalizeApprovalPayload(raw) {
  let obj = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;

  let checked = [];
  if (Array.isArray(obj.checked)) {
    checked = obj.checked.map((x) => String(x || "").trim()).filter(Boolean);
  } else if (typeof obj.checked === "string" && obj.checked.trim()) {
    checked = [obj.checked.trim()];
  }

  const revNum = Number(obj.rev);
  const roundNum = obj.roundNumber !== undefined ? Number(obj.roundNumber) : undefined;
  return {
    agreed: obj.agreed === true,
    rev: Number.isInteger(revNum) && revNum >= 0 ? revNum : -1,
    checked,
    checkedText: checked.join("; "),
    seatId: String(obj.seatId || "").trim() || "ext:unknown",
    roundNumber: Number.isInteger(roundNum) && roundNum >= 1 ? roundNum : undefined,
  };
}

export function verifyDshApproval(rawPayload, context = {}) {
  const payload = normalizeApprovalPayload(rawPayload);
  if (!payload) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.INVALID_PAYLOAD,
      reason: "审批载荷必须为合法对象或 JSON 字符串。",
      payload: null,
    };
  }

  const roundNumber = Number.isInteger(context.roundNumber)
    ? context.roundNumber
    : (payload.roundNumber ?? 1);
  const currentRev = Number.isInteger(context.currentRev) ? context.currentRev : 0;
  const openBlockers = Array.isArray(context.openBlockers) ? context.openBlockers : [];

  if (roundNumber <= 1) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.ROUND1_FORBIDDEN,
      reason: "首轮盲审严禁使用零复述审批，必须输出完整独立发现。",
      payload,
    };
  }
  if (!payload.agreed) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.NOT_AGREED,
      reason: "agreed 必须显式为 true 才允许零复述放行。",
      payload,
    };
  }
  if (payload.rev !== currentRev) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.STALE_REV,
      reason: `审批版本号过期或不一致（收到 rev=${payload.rev}，当前 currentRev=${currentRev}）。`,
      payload,
    };
  }
  if (openBlockers.length > 0) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.OPEN_BLOCKERS,
      reason: `尚有 ${openBlockers.length} 项未关闭 [Blocker]，禁止零复述放行。`,
      payload,
    };
  }
  if (payload.checked.length === 0) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.MISSING_CHECKED,
      reason: "checked 复核项列表不能为空。",
      payload,
    };
  }

  const coreRes = validateApprovalNote(
    { agreed: payload.agreed, rev: payload.rev, checked: payload.checkedText },
    { roundNumber, currentRev, openBlockers },
  );
  if (!coreRes || coreRes.ok !== true) {
    return {
      ok: false,
      code: APPROVAL_ERROR_CODES.CORE_REJECTED,
      reason: (coreRes && (coreRes.reason || coreRes.error)) || "核心判定门卫拒绝了该审批载荷。",
      payload,
    };
  }

  return {
    ok: true,
    code: "OK",
    reason: "",
    payload: { ...payload, roundNumber },
  };
}

export function formatApprovalSummary(result) {
  if (!result || !result.ok) {
    return `[REJECTED:${result?.code || "UNKNOWN"}] ${result?.reason || "审批校验失败"}`;
  }
  const p = result.payload;
  return `[APPROVED] seat=${p.seatId} round=${p.roundNumber} rev=${p.rev} checked=${p.checked.length}`;
}
