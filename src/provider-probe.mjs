/**
 * Manual single-provider lightweight streaming probe (v0.4).
 * Sends max_tokens: 64 with SSE + stream_options.include_usage, retries HTTP 400
 * by stripping stream_options then reasoning_effort (max 3 attempts), and records
 * TTFT, TTFC, SSE support, reasoning field/tokens, and effort rejection status.
 */
import { redactSecretText } from "./council-helpers.mjs";
import { validateBaseUrl } from "./external-client.mjs";

const MAX_PROBE_BYTES = 512 * 1024;

function buildOpenAiUrl(baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (/\/v\d+(?:alpha|beta)?$/i.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function buildAnthropicUrl(baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/\/messages$/i.test(clean)) return clean;
  if (/\/v1$/i.test(clean)) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

function buildGeminiUrl(baseUrl, modelId) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/:generateContent$/i.test(clean)) return clean;
  const enc = encodeURIComponent(modelId);
  if (/\/models$/i.test(clean)) return `${clean}/${enc}:generateContent`;
  if (/\/v\d+(?:alpha|beta)?$/i.test(clean)) return `${clean}/models/${enc}:generateContent`;
  return `${clean}/v1beta/models/${enc}:generateContent`;
}

async function readStreamProbe(resp, startedAt) {
  const ctype = String(resp.headers.get("content-type") || "").toLowerCase();
  const isSse = ctype.includes("text/event-stream");
  let ttftMs = null;
  let ttfcMs = null;
  let reasoningField = "none";
  let reasoningTokens = 0;
  let contentPreview = "";
  let rawTotal = 0;

  if (!resp.body || typeof resp.body.getReader !== "function") {
    const raw = await resp.text();
    return { sse: isSse, ttftMs: Date.now() - startedAt, ttfcMs: Date.now() - startedAt, reasoningField, reasoningTokens, preview: raw.slice(0, 80) };
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder("utf8");
  let pending = "";
  const fullChunks = [];

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const now = Date.now() - startedAt;
      if (ttftMs === null) ttftMs = now;
      rawTotal += value.byteLength;
      if (rawTotal > MAX_PROBE_BYTES) {
        await reader.cancel().catch(() => {});
        break;
      }
      const chunkText = decoder.decode(value, { stream: true });
      if (!isSse) {
        fullChunks.push(chunkText);
        continue;
      }
      pending += chunkText;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const obj = JSON.parse(dataStr);
          const delta = obj?.choices?.[0]?.delta;
          if (delta) {
            if (delta.reasoning_content && reasoningField === "none") reasoningField = "reasoning_content";
            else if (delta.reasoning && reasoningField === "none") reasoningField = "reasoning";
            if (typeof delta.content === "string" && delta.content.length > 0) {
              if (ttfcMs === null) ttfcMs = now;
              if (contentPreview.length < 80) contentPreview += delta.content;
            }
          }
          const rTok = obj?.usage?.completion_tokens_details?.reasoning_tokens;
          if (Number.isFinite(rTok) && rTok > reasoningTokens) reasoningTokens = rTok;
        } catch {
          // ignore partial SSE event
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!isSse) {
    const joined = fullChunks.join("");
    try {
      const data = JSON.parse(joined);
      const msg = data?.choices?.[0]?.message;
      if (msg?.reasoning_content) reasoningField = "reasoning_content";
      else if (msg?.reasoning) reasoningField = "reasoning";
      if (typeof msg?.content === "string") contentPreview = msg.content.slice(0, 80);
      else if (Array.isArray(data?.content)) {
        contentPreview = data.content.filter((b) => b?.type === "text").map((b) => b.text).join("").slice(0, 80);
      } else if (Array.isArray(data?.candidates?.[0]?.content?.parts)) {
        contentPreview = data.candidates[0].content.parts.map((p) => p?.text || "").join("").slice(0, 80);
      }
      const rTok = data?.usage?.completion_tokens_details?.reasoning_tokens;
      if (Number.isFinite(rTok)) reasoningTokens = rTok;
    } catch {
      contentPreview = joined.slice(0, 80);
    }
    if (ttfcMs === null && contentPreview) ttfcMs = Date.now() - startedAt;
  }

  return {
    sse: isSse,
    ttftMs,
    ttfcMs,
    reasoningField,
    reasoningTokens,
    preview: contentPreview.trim().slice(0, 80),
  };
}

export async function probeExternalProvider({ provider, apiKey, timeoutMs = 18000 } = {}) {
  const check = validateBaseUrl(provider?.baseUrl);
  if (!check.ok) throw new Error(check.error);
  const modelId = String(provider?.modelId || "").trim();
  if (!modelId) throw new Error("探测需要指定 Model ID");
  const protocol = String(provider?.protocol || "openai").toLowerCase();
  const effort = String(provider?.effort || "auto").toLowerCase();
  const key = typeof apiKey === "string" ? apiKey.trim() : "";

  if (protocol === "anthropic" || protocol === "gemini") {
    const startedAt = Date.now();
    const url = protocol === "anthropic" ? buildAnthropicUrl(check.normalized) : buildGeminiUrl(check.normalized, modelId);
    const headers = { "Content-Type": "application/json" };
    if (protocol === "anthropic") {
      if (key) headers["x-api-key"] = key;
      headers["anthropic-version"] = "2023-06-01";
    } else if (key) {
      headers["x-goog-api-key"] = key;
    }
    const payload =
      protocol === "anthropic"
        ? { model: modelId, max_tokens: 64, messages: [{ role: "user", content: "Reply OK." }] }
        : { contents: [{ role: "user", parts: [{ text: "Reply OK." }] }], generationConfig: { maxOutputTokens: 64 } };
    const resp = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs) });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      throw new Error(`${provider?.label || modelId} 探针失败 (HTTP ${resp.status}): ${redactSecretText(txt.slice(0, 180), key)}`);
    }
    const stats = await readStreamProbe(resp, startedAt);
    return { ok: true, protocol, modelId, ...stats, totalMs: Date.now() - startedAt, effortStatus: "untested", attempts: 1, probedAt: new Date().toISOString() };
  }

  // OpenAI-compatible SSE probe with max 3 HTTP-400 fallback attempts
  const url = buildOpenAiUrl(check.normalized);
  const headers = { "Content-Type": "application/json" };
  if (key) headers.Authorization = `Bearer ${key}`;

  let includeUsage = true;
  let sendEffort = effort === "low" || effort === "medium" || effort === "high";
  let effortStatus = sendEffort ? "not_rejected" : "untested";
  let lastErr = "";

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const payload = {
      model: modelId,
      stream: true,
      max_tokens: 64,
      messages: [{ role: "user", content: "Reply OK." }],
    };
    if (includeUsage) payload.stream_options = { include_usage: true };
    if (sendEffort) payload.reasoning_effort = effort;

    const startedAt = Date.now();
    const resp = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs) });
    if (resp.ok) {
      const stats = await readStreamProbe(resp, startedAt);
      return {
        ok: true,
        protocol,
        modelId,
        ...stats,
        totalMs: Date.now() - startedAt,
        effortStatus,
        attempts: attempt,
        probedAt: new Date().toISOString(),
      };
    }

    const errText = await resp.text().catch(() => "");
    lastErr = redactSecretText(errText.slice(0, 200), key);
    if (resp.status !== 400 || attempt === 3) {
      throw new Error(`${provider?.label || modelId} 探针失败 (HTTP ${resp.status}): ${lastErr}`);
    }
    if (includeUsage && /stream_options|include_usage/i.test(errText)) {
      includeUsage = false;
      continue;
    }
    if (sendEffort && /reasoning_effort/i.test(errText)) {
      sendEffort = false;
      effortStatus = "rejected";
      continue;
    }
    throw new Error(`${provider?.label || modelId} 探针失败 (HTTP 400): ${lastErr}`);
  }
  throw new Error(`${provider?.label || modelId} 探针失败: ${lastErr}`);
}

export function formatProbeSummary(res) {
  if (!res || !res.ok) return "探针未成功";
  const effMap = { rejected: "已拒绝", not_rejected: "未拒绝", untested: "未测" };
  const parts = [
    res.sse ? "SSE" : "非SSE",
    res.ttftMs != null ? `TTFT ${res.ttftMs}ms` : "",
    res.ttfcMs != null ? `TTFC ${res.ttfcMs}ms` : "",
    `推理字段=${res.reasoningField || "none"}`,
    res.reasoningTokens > 0 ? `推理tok=${res.reasoningTokens}` : "",
    `effort=${effMap[res.effortStatus] || res.effortStatus}`,
  ].filter(Boolean);
  return `探针完成 (${parts.join(" · ")})`;
}
