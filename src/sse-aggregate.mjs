/**
 * Pure zero-dependency SSE stream aggregator (<= 100 lines).
 * Handles multi-byte UTF-8 chunk boundaries, CRLF/LF framing, heartbeat comments,
 * [DONE] termination, AbortSignal/timeout errors, and truncated stream detection.
 */

export class SseAggregateError extends Error {
  constructor(message, code = "SSE_ERROR", cause) {
    super(message);
    this.name = "SseAggregateError";
    this.code = code;
    if (cause !== undefined) this.cause = cause;
  }
}

export function extractDeltaFromEvent(payload) {
  if (!payload || typeof payload !== "object") return { content: "", reasoning: "", done: false };
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : null;
  if (choice) {
    const delta = choice.delta || choice.message || {};
    return {
      content: typeof delta.content === "string" ? delta.content : "",
      reasoning: typeof delta.reasoning_content === "string" ? delta.reasoning_content : (typeof delta.reasoning === "string" ? delta.reasoning : ""),
      done: Boolean(choice.finish_reason),
    };
  }
  if (payload.type === "content_block_delta" && payload.delta) {
    const d = payload.delta;
    return {
      content: d.type === "text_delta" ? String(d.text || "") : "",
      reasoning: d.type === "thinking_delta" ? String(d.thinking || "") : "",
      done: false,
    };
  }
  if (payload.type === "message_stop") return { content: "", reasoning: "", done: true };
  return { content: "", reasoning: "", done: false };
}

export async function aggregateSseStream(stream, { signal, strictDone = false, onChunk } = {}) {
  if (!stream || typeof stream[Symbol.asyncIterator] !== "function") {
    throw new SseAggregateError("SSE stream must be an AsyncIterable", "SSE_INVALID_STREAM");
  }
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let buffer = "";
  let content = "";
  let reasoning = "";
  let sawDone = false;
  let eventCount = 0;

  const flushEventBlock = (block) => {
    const dataLines = [];
    for (const rawLine of block.split(/\r?\n/)) {
      if (!rawLine || rawLine.startsWith(":")) continue;
      if (rawLine.startsWith("data:")) dataLines.push(rawLine.slice(5).trimStart());
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n").trim();
    if (!rawData) return;
    if (rawData === "[DONE]") { sawDone = true; return; }
    let parsed;
    try {
      parsed = JSON.parse(rawData);
    } catch (err) {
      throw new SseAggregateError("Truncated or malformed SSE JSON frame", "SSE_TRUNCATED", err);
    }
    eventCount += 1;
    const d = extractDeltaFromEvent(parsed);
    if (d.content) content += d.content;
    if (d.reasoning) reasoning += d.reasoning;
    if (d.done) sawDone = true;
    if (typeof onChunk === "function") onChunk(d, parsed);
  };

  try {
    for await (const chunk of stream) {
      if (signal?.aborted) throw new SseAggregateError("SSE stream aborted", "SSE_ABORTED", signal.reason);
      const bytes = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
      buffer += decoder.decode(bytes, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || "";
      for (const block of parts) flushEventBlock(block);
    }
    buffer += decoder.decode();
    if (buffer.trim()) flushEventBlock(buffer);
  } catch (err) {
    if (err instanceof SseAggregateError) throw err;
    if (signal?.aborted || err?.name === "AbortError") {
      throw new SseAggregateError("SSE stream aborted or timed out", "SSE_ABORTED", err);
    }
    throw new SseAggregateError(err?.message || "SSE read error", "SSE_READ_ERROR", err);
  }

  if (strictDone && !sawDone) {
    throw new SseAggregateError("SSE stream ended before [DONE] or finish_reason", "SSE_TRUNCATED");
  }
  return { content, reasoning, sawDone, eventCount };
}
