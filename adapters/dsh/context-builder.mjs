/**
 * Zero-dependency safe context builder for DSH adapter layer.
 * Provides dynamic backtick fencing, sensitive path blocking, and inline secret redaction.
 */

const SENSITIVE_BASENAME_PATTERNS = Object.freeze([
  /^\.env(\..+)?$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
  /^\.netrc$/i,
  /^secrets?\.(json|ya?ml|toml|txt|ini|cfg)$/i,
  /^credentials?(\.[a-z0-9_-]+)?$/i,
  /^shadow$/i,
  /^passwd$/i,
]);

const SENSITIVE_EXT_RE = /\.(pem|key|pfx|p12|jks|keystore|kdbx|sqlite|sqlite3|db)$/i;
const SENSITIVE_PATH_SEGMENT_RE = /(^|\/)(\.ssh|\.aws|\.gnupg|secrets?)(\/|$)/i;
const SENSITIVE_KEYWORD_RE = /(secrets|credential)/i;

const INLINE_SECRET_PATTERNS = Object.freeze([
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /(Bearer\s+)[A-Za-z0-9._~+/-]{24,}=*/gi,
  /((?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?)[^\s"';,]{12,}(["']?)/gi,
]);

export function normalizePosixPath(filePath) {
  return String(filePath || "").trim().replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function isSensitivePath(filePath) {
  const norm = normalizePosixPath(filePath);
  if (!norm) return false;
  const base = norm.split("/").pop() || "";
  if (SENSITIVE_BASENAME_PATTERNS.some((re) => re.test(base))) return true;
  if (SENSITIVE_EXT_RE.test(base)) return true;
  if (SENSITIVE_PATH_SEGMENT_RE.test(norm)) return true;
  if (SENSITIVE_KEYWORD_RE.test(base)) return true;
  if (/\.git\/config$/i.test(norm)) return true;
  return false;
}

export function fenceFor(text) {
  const str = String(text ?? "");
  let maxRun = 2;
  const matches = str.match(/`{3,}/g);
  if (matches) {
    for (const run of matches) {
      if (run.length > maxRun) maxRun = run.length;
    }
  }
  return "`".repeat(maxRun + 1);
}

export function redactInlineSecrets(text) {
  let out = String(text ?? "");
  let redacted = false;
  for (const re of INLINE_SECRET_PATTERNS) {
    out = out.replace(re, (...args) => {
      redacted = true;
      if (re.source.startsWith("(Bearer")) return `${args[1]}[REDACTED]`;
      if (re.source.startsWith("((?:api")) return `${args[1]}[REDACTED]${args[2] || ""}`;
      return "[REDACTED]";
    });
  }
  return { text: out, redacted };
}

export function buildSafeSnippet({ path: filePath = "", content = "", maxChars = 4000, lang = "" } = {}) {
  const cleanPath = normalizePosixPath(filePath);
  if (isSensitivePath(cleanPath)) {
    return {
      ok: false,
      blocked: true,
      reason: "sensitive_path",
      path: cleanPath,
      redacted: false,
      truncated: false,
      fence: "```",
      text: "",
    };
  }
  const limit = Number.isFinite(Number(maxChars)) && Number(maxChars) > 0 ? Math.round(Number(maxChars)) : 4000;
  const { text: safeRaw, redacted } = redactInlineSecrets(content);
  let body = safeRaw;
  let truncated = false;
  if (body.length > limit) {
    const dropped = body.length - limit;
    body = `${body.slice(0, limit)}\n/* ... [truncated ${dropped} chars] ... */`;
    truncated = true;
  }
  const fence = fenceFor(body);
  const safeLang = String(lang || "").replace(/[^a-zA-Z0-9_+-]/g, "");
  const header = cleanPath ? `### File: ${cleanPath}\n` : "";
  const text = `${header}${fence}${safeLang}\n${body}\n${fence}`;
  return {
    ok: true,
    blocked: false,
    reason: "",
    path: cleanPath,
    redacted,
    truncated,
    fence,
    text,
  };
}

function formatBulletSection(title, items) {
  const list = Array.isArray(items)
    ? items.map((x) => String(x || "").trim()).filter(Boolean)
    : typeof items === "string" && items.trim()
      ? [items.trim()]
      : [];
  const body = list.length ? list.map((x) => `- ${x}`).join("\n") : "- （未提供）";
  return `[${title}]\n${body}`;
}

export function buildDshBrief({
  goal = "",
  constraints = [],
  facts = [],
  questions = [],
  snippets = [],
  maxBriefChars = 6000,
} = {}) {
  const sections = [
    formatBulletSection("目标", goal ? [goal] : []),
    formatBulletSection("硬约束", constraints),
    formatBulletSection("实测事实", facts),
    formatBulletSection("待解问题", questions),
  ];
  const blockedPaths = [];
  let redactedCount = 0;
  const renderedSnippets = [];

  for (const item of Array.isArray(snippets) ? snippets : []) {
    const res = buildSafeSnippet(item);
    if (res.blocked) {
      blockedPaths.push(res.path || "(unnamed)");
      continue;
    }
    if (res.redacted) redactedCount += 1;
    renderedSnippets.push(res.text);
  }

  if (renderedSnippets.length > 0) {
    sections.push(`## 附带脱敏片段\n${renderedSnippets.join("\n\n")}`);
  }
  if (blockedPaths.length > 0) {
    sections.push(`## 已拦截敏感路径（未附内容）\n${blockedPaths.map((p) => `- ${p}`).join("\n")}`);
  }

  let brief = sections.join("\n\n");
  const cap = Number.isFinite(Number(maxBriefChars)) && Number(maxBriefChars) >= 500 ? Math.round(Number(maxBriefChars)) : 6000;
  let truncated = false;
  if (brief.length > cap) {
    brief = `${brief.slice(0, cap)}\n\n[Brief truncated at ${cap} chars]`;
    truncated = true;
  }
  return {
    ok: true,
    brief,
    blockedPaths,
    redactedCount,
    truncated,
    charCount: brief.length,
  };
}
