/**
 * Endpoint URL & redirect security guard (v0.6).
 * Enforces HTTPS for non-loopback hosts, exact loopback matching (prevents localhost.evil.com),
 * rejects embedded userinfo credentials, and strips auth headers on cross-origin redirects.
 * Zero external dependencies.
 */

const IPV4_LOOPBACK_RE = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isExactLoopbackHost(rawHostname) {
  const host = String(rawHostname || "").trim().toLowerCase();
  if (!host) return false;
  if (host === "localhost" || host === "::1" || host === "[::1]") return true;
  const m = IPV4_LOOPBACK_RE.exec(host);
  if (!m) return false;
  const o1 = Number(m[1]);
  const o2 = Number(m[2]);
  const o3 = Number(m[3]);
  return o1 <= 255 && o2 <= 255 && o3 <= 255;
}

export function validateEndpointUrl(rawUrl, { allowInsecure = false } = {}) {
  const input = String(rawUrl || "").trim();
  if (!input) return { ok: false, error: "Base URL 不能为空" };
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    return { ok: false, error: `Base URL 格式无效: ${input}` };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Base URL 仅支持 https://（本机回环允许 http://）" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Base URL 禁止内嵌用户名或密码凭据（userinfo）" };
  }
  const loopback = isExactLoopbackHost(parsed.hostname);
  if (parsed.protocol === "http:" && !loopback && !allowInsecure) {
    return {
      ok: false,
      error: "非本机回环地址必须使用 https://（仅 localhost / 127.0.0.0/8 / ::1 允许明文 http://）",
    };
  }
  return {
    ok: true,
    normalized: input.replace(/\/+$/, ""),
    origin: parsed.origin,
    isLoopback: loopback,
    isInsecureNonLoopback: parsed.protocol === "http:" && !loopback,
  };
}

export function validateRedirectTarget(fromUrl, locationHeader, { allowInsecure = false } = {}) {
  const loc = String(locationHeader || "").trim();
  if (!loc) return { ok: false, error: "重定向缺少 Location 头" };
  let base;
  let next;
  try {
    base = new URL(fromUrl);
    next = new URL(loc, base);
  } catch {
    return { ok: false, error: "重定向目标 URL 无效" };
  }
  const check = validateEndpointUrl(next.toString(), { allowInsecure });
  if (!check.ok) return { ok: false, error: `重定向被拦截：${check.error}` };
  const sameOrigin = base.origin === next.origin;
  return {
    ok: true,
    url: next.toString(),
    origin: next.origin,
    sameOrigin,
    stripAuth: !sameOrigin,
  };
}

export function stripSensitiveHeaders(headers) {
  const out = {};
  if (!headers || typeof headers !== "object") return out;
  for (const [k, v] of Object.entries(headers)) {
    const lk = k.toLowerCase();
    if (lk === "authorization" || lk === "proxy-authorization" || lk === "x-api-key" || lk === "x-goog-api-key" || lk === "cookie") continue;
    out[k] = v;
  }
  return out;
}
