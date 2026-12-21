/**
 * Zero-dependency HTTP/HTTPS client for external API-key advisor models.
 * Supports OpenAI-compatible, Anthropic Messages, and Gemini generateContent APIs.
 * Uses internal SSE stream aggregation (src/sse-aggregate.mjs) on OpenAI/Anthropic
 * to keep connections alive during long reasoning phases and prevent 524 timeouts,
 * while transparently supporting JSON responses and non-streaming fallbacks.
 */
import { estimateTokens, redactSecretText } from "./council-helpers.mjs";
import { aggregateSseStream } from "./sse-aggregate.mjs";

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const REASONING_MODEL_RE =
  /(?:^|\/)(?:o[134](?:-|$)|deepseek-r1|deepseek-flash|kimi-k(?:2\.5|3(?:\.\d+)?)(?:-|$)|minimax-m\d+(?:\.\d+)?(?:-|$)|glm-z1(?:-|$)|qwq(?:-|$))|reasoner|thinking/i;

export function isReasoningModel(modelId) {
  return REASONING_MODEL_RE.test(String(modelId || "").trim());
}

async function readResponseTextLimited(resp, maxBytes = MAX_RESPONSE_BYTES) {
  if (!resp.body || typeof resp.body.getReader !== "function") {
    const txt = await resp.text();
    if (Buffer.byteLength(txt, "utf8") > maxBytes) throw new Error("外部模型响应体超过 2MB 上限");
    return txt;
  }
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("外部模型响应体超过 2MB 上限");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total).toString("utf8");
}

export function validateBaseUrl(raw) {
  const input = typeof raw === "string" ? raw.trim() : "";
  if (!input) return { ok: false, error: "Base URL 不能为空" };
  let u;
  try {
    u = new URL(input);
  } catch {
    return { ok: false, error: `Base URL 格式无效: ${input}` };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    return { ok: false, error: "Base URL 仅支持 http:// 或 https://" };
  }
  return { ok: true, normalized: input.replace(/\/+$/, "") };
}

export function buildOpenAiUrl(baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (/\/v\d+(?:alpha|beta)?$/i.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

export function buildAnthropicUrl(baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/\/messages$/i.test(clean)) return clean;
  if (/\/v1$/i.test(clean)) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

export function buildGeminiUrl(baseUrl, modelId) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/:generateContent$/i.test(clean)) return clean;
  const encodedModel = encodeURIComponent(modelId);
  if (/\/models$/i.test(clean)) return `${clean}/${encodedModel}:generateContent`;
  if (/\/v\d+(?:alpha|beta)?$/i.test(clean)) return `${clean}/models/${encodedModel}:generateContent`;
  return `${clean}/v1beta/models/${encodedModel}:generateContent`;
}

function extractOpenAiText(data) {
  const msg = data?.choices?.[0]?.message;
  if (!msg) return "";
  if (typeof msg.content === "string") return msg.content.trim();
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((p) => (typeof p?.text === "string" ? p.text : ""))
      .filter(Boolean)
      .join("\n")
      .trim();
  }
  return "";
}

function extractAnthropicText(data) {
  if (!Array.isArray(data?.content)) return "";
  return data.content
    .filter((b) => b && b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function extractGeminiText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((p) => p && typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("\n")
    .trim();
}

function normalizeUsage(protocol, data, promptText, replyText) {
  if (protocol === "openai" && data?.usage) {
    const inTok = Number(data.usage.prompt_tokens || 0);
    const outTok = Number(data.usage.completion_tokens || 0);
    const total = Number(data.usage.total_tokens || inTok + outTok);
    if (total > 0) return { inputTokens: inTok, outputTokens: outTok, totalTokens: total };
  }
  if (protocol === "anthropic" && data?.usage) {
    const inTok = Number(data.usage.input_tokens || 0);
    const outTok = Number(data.usage.output_tokens || 0);
    if (inTok + outTok > 0) return { inputTokens: inTok, outputTokens: outTok, totalTokens: inTok + outTok };
  }
  if (protocol === "gemini" && data?.usageMetadata) {
    const inTok = Number(data.usageMetadata.promptTokenCount || 0);
    const outTok = Number(data.usageMetadata.candidatesTokenCount || 0);
    const total = Number(data.usageMetadata.totalTokenCount || inTok + outTok);
    if (total > 0) return { inputTokens: inTok, outputTokens: outTok, totalTokens: total };
  }
  const estIn = estimateTokens(promptText);
  const estOut = estimateTokens(replyText);
  return { inputTokens: estIn, outputTokens: estOut, totalTokens: estIn + estOut };
}

export async function callExternalAdvisor({
  provider,
  apiKey,
  systemPrompt = "",
  messages = [],
  timeoutMs = 60000,
  stream = true,
} = {}) {
  const check = validateBaseUrl(provider?.baseUrl);
  if (!check.ok) throw new Error(check.error);

  const protocol = String(provider?.protocol || "openai").toLowerCase();
  const modelId = String(provider?.modelId || "").trim();
  if (!modelId) throw new Error("外部模型 Model ID 不能为空");

  const effort = String(provider?.effort || "").toLowerCase();
  const normMsgs = Array.isArray(messages)
    ? messages
        .filter((m) => m && typeof m.content === "string" && m.content.trim())
        .map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content.trim(),
        }))
    : [];
  const promptText = [systemPrompt, ...normMsgs.map((m) => m.content)].filter(Boolean).join("\n");

  let url = "";
  const headers = { "Content-Type": "application/json" };
  let payload = {};
  const canStream = stream !== false && (protocol === "openai" || protocol === "anthropic");

  if (protocol === "anthropic") {
    url = buildAnthropicUrl(check.normalized);
    if (apiKey) headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    payload = {
      model: modelId,
      max_tokens: 2048,
      messages: normMsgs,
    };
    if (systemPrompt) payload.system = systemPrompt;
    if (canStream) payload.stream = true;
  } else if (protocol === "gemini") {
    url = buildGeminiUrl(check.normalized, modelId);
    if (apiKey) headers["x-goog-api-key"] = apiKey;
    payload = {
      contents: normMsgs.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
    };
    if (systemPrompt) {
      payload.systemInstruction = { parts: [{ text: systemPrompt }] };
    }
  } else {
    url = buildOpenAiUrl(check.normalized);
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const apiMessages = systemPrompt
      ? [{ role: "system", content: systemPrompt }, ...normMsgs]
      : normMsgs;
    const isReasoning = isReasoningModel(modelId);
    payload = {
      model: modelId,
      messages: apiMessages,
      max_tokens: isReasoning ? 8192 : 2048,
    };
    if (!isReasoning && effort === "auto") {
      payload.temperature = 0.4;
    }
    if (effort === "low" || effort === "medium" || effort === "high") {
      payload.reasoning_effort = effort;
    }
    if (canStream) payload.stream = true;
  }

  const startedAt = Date.now();
  const postRequest = async (bodyObj) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const reqHeaders = bodyObj.stream ? { ...headers, Accept: "text/event-stream, application/json" } : headers;
    const r = await fetch(url, {
      method: "POST",
      headers: reqHeaders,
      body: JSON.stringify(bodyObj),
      signal,
    });
    const contentType = String(r.headers?.get?.("content-type") || "").toLowerCase();
    if (r.ok && contentType.includes("text/event-stream") && r.body) {
      let sseUsage = null;
      const agg = await aggregateSseStream(r.body, {
        signal,
        onChunk: (_delta, evt) => {
          if (evt?.usage) sseUsage = evt.usage;
          else if (evt?.message?.usage) sseUsage = evt.message.usage;
        },
      });
      return { resp: r, rawText: "", data: sseUsage ? { usage: sseUsage } : null, sse: agg };
    }
    const txt = await readResponseTextLimited(r);
    let parsed = null;
    try { parsed = JSON.parse(txt); } catch { parsed = null; }
    return { resp: r, rawText: txt, data: parsed, sse: null };
  };

  let activePayload = payload;
  let { resp, rawText, data, sse } = await postRequest(activePayload);
  // Targeted HTTP 400 fallbacks (max 3 retries): strip reasoning_effort, temperature, or stream only when rejected.
  for (let retry = 0; retry < 3 && !resp.ok && resp.status === 400; retry += 1) {
    if (activePayload.reasoning_effort !== undefined && /reasoning_effort/i.test(rawText)) {
      activePayload = { ...activePayload };
      delete activePayload.reasoning_effort;
      ({ resp, rawText, data, sse } = await postRequest(activePayload));
      continue;
    }
    if (activePayload.temperature !== undefined && /temperature/i.test(rawText)) {
      activePayload = { ...activePayload };
      delete activePayload.temperature;
      ({ resp, rawText, data, sse } = await postRequest(activePayload));
      continue;
    }
    if (activePayload.stream && /stream/i.test(rawText)) {
      activePayload = { ...activePayload };
      delete activePayload.stream;
      ({ resp, rawText, data, sse } = await postRequest(activePayload));
      continue;
    }
    break;
  }

  if (!resp.ok) {
    const rawMsg =
      data?.error?.message ||
      data?.message ||
      rawText.slice(0, 220) ||
      `HTTP ${resp.status}`;
    const errMsg = redactSecretText(String(rawMsg).slice(0, 240), apiKey);
    throw new Error(`${provider?.label || modelId} 调用失败 (HTTP ${resp.status}): ${errMsg}`);
  }

  const text = sse
    ? String(sse.content || "").trim()
    : protocol === "anthropic"
      ? extractAnthropicText(data)
      : protocol === "gemini"
        ? extractGeminiText(data)
        : extractOpenAiText(data);

  if (!text) {
    const finishReason = data?.choices?.[0]?.finish_reason || data?.candidates?.[0]?.finishReason || "";
    const hasReasoning = Boolean(
      (sse && sse.reasoning) ||
      data?.choices?.[0]?.message?.reasoning_content ||
      data?.choices?.[0]?.message?.reasoning,
    );
    const hint = hasReasoning ? "（思考内容未落入正文，可能 max_tokens 不足）" : finishReason ? `（finish_reason=${finishReason}）` : "";
    throw new Error(`${provider?.label || modelId} 返回空内容${hint}`);
  }

  return {
    text,
    latencyMs: Date.now() - startedAt,
    usage: normalizeUsage(protocol, data, promptText, text),
  };
}

export async function testExternalProvider({ provider, apiKey, timeoutMs = 15000 } = {}) {
  const res = await callExternalAdvisor({
    provider,
    apiKey,
    systemPrompt: "Reply with OK only.",
    messages: [{ role: "user", content: "Ping" }],
    timeoutMs,
  });
  return { ok: true, latencyMs: res.latencyMs, preview: res.text.slice(0, 60) };
}

function buildModelsUrl(protocol, baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (protocol === "gemini") {
    return /\/v\d+(?:alpha|beta)?$/i.test(clean) ? `${clean}/models` : `${clean}/v1beta/models`;
  }
  if (/\/models$/i.test(clean)) return clean;
  if (/\/v\d+(?:alpha|beta)?$/i.test(clean)) return `${clean}/models`;
  return `${clean}/v1/models`;
}

export async function fetchProviderModels({ protocol = "openai", baseUrl, apiKey = "", timeoutMs = 12000 } = {}) {
  const check = validateBaseUrl(baseUrl);
  if (!check.ok) throw new Error(check.error);
  const proto = String(protocol || "openai").toLowerCase();
  const url = buildModelsUrl(proto, check.normalized);
  const headers = {};
  if (proto === "anthropic") {
    if (apiKey) headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (proto === "gemini") {
    if (apiKey) headers["x-goog-api-key"] = apiKey;
  } else if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const resp = await fetch(url, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const rawText = await readResponseTextLimited(resp);
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }
  if (!resp.ok) {
    const rawMsg = data?.error?.message || data?.message || rawText.slice(0, 180) || `HTTP ${resp.status}`;
    const errMsg = redactSecretText(String(rawMsg).slice(0, 220), apiKey);
    throw new Error(`拉取模型列表失败 (HTTP ${resp.status}): ${errMsg}`);
  }
  const rawList = proto === "gemini"
    ? (Array.isArray(data?.models) ? data.models.map((m) => String(m?.name || "").replace(/^models\//, "")) : [])
    : (Array.isArray(data?.data) ? data.data.map((m) => String(m?.id || m?.name || "")) : []);
  const models = [...new Set(rawList.map((s) => s.trim()).filter(Boolean))].sort().slice(0, 120);
  if (models.length === 0) throw new Error("接口返回成功，但未发现可用模型 ID");
  return { ok: true, models };
}
