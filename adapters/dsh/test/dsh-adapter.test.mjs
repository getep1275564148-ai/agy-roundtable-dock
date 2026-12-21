import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  APPROVAL_ERROR_CODES,
  formatApprovalSummary,
  verifyDshApproval,
} from "../approval-protocol.mjs";
import {
  buildDshBrief,
  buildSafeSnippet,
  fenceFor,
  isSensitivePath,
} from "../context-builder.mjs";
import { createDshDispatcher, parseDshArgs } from "../dsh-mcp-entry.mjs";
import {
  buildCordisPatchBlock,
  installToCordisPatch,
  resolvePatchFilePath,
  resolveSkillInstallPath,
  uninstallFromCordisPatch,
} from "../install-dsh.mjs";
import { callExternalAdvisor } from "../../../src/external-client.mjs";
import { SseAggregateError, aggregateSseStream } from "../../../src/sse-aggregate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENTRY_PATH = path.resolve(__dirname, "../dsh-mcp-entry.mjs");

test("parseDshArgs enforces --data-dir > ROUNDTABLE_DATA_DIR > default fallback", () => {
  const fakeHome = path.resolve(os.tmpdir(), "dsh-home-sim");
  const d1 = parseDshArgs([], {}, fakeHome);
  assert.equal(d1.dataDir, path.join(fakeHome, ".dsh", "plugin-data", "agy-roundtable"));
  assert.equal(d1.hostAdapter, "dsh");
  assert.equal(d1.pluginRoot, "");

  const envDir = path.join(os.tmpdir(), "dsh-env-data");
  const d2 = parseDshArgs([], { ROUNDTABLE_DATA_DIR: envDir }, fakeHome);
  assert.equal(d2.dataDir, path.resolve(envDir));

  const cliDir = path.join(os.tmpdir(), "dsh-cli-data");
  const d3 = parseDshArgs(["--data-dir", cliDir], { ROUNDTABLE_DATA_DIR: envDir }, fakeHome);
  assert.equal(d3.dataDir, path.resolve(cliDir));
});

test("fenceFor scales beyond 3/4/5 embedded backticks", () => {
  assert.equal(fenceFor("plain text"), "```");
  assert.equal(fenceFor("```js\nconst a = 1;\n```"), "````");
  assert.equal(fenceFor("````md\n```js\nx\n```\n````"), "`````");
  assert.equal(fenceFor("`````txt\nhi\n`````"), "``````");
});

test("isSensitivePath blocks secrets/keys and allows normal source files", () => {
  const blocked = [
    ".env", ".env.production", "certs/server.pem", "config/private.key",
    "data/secrets.json", "app/credentials.yaml", ".ssh/id_rsa", "keys/cert.pfx",
    "keys/store.p12", ".npmrc", ".netrc", "db/app.sqlite3",
  ];
  for (const p of blocked) assert.equal(isSensitivePath(p), true, `expected blocked: ${p}`);

  const allowed = ["src/mcp-server.mjs", "adapters/dsh/context-builder.mjs", "README.md", "test/run-tests.mjs"];
  for (const p of allowed) assert.equal(isSensitivePath(p), false, `expected allowed: ${p}`);
});

test("buildSafeSnippet redacts inline secrets, truncates safely, and blocks sensitive files", () => {
  const blk = buildSafeSnippet({ path: ".env.local", content: "TOKEN=1234567890123456" });
  assert.equal(blk.ok, false);
  assert.equal(blk.blocked, true);

  const fakeKey = "sk-" + "aB3dE5fG7hI9jK1lM3nO5pQ7";
  const body = `const k = "${fakeKey}";\n` + "x".repeat(200);
  const res = buildSafeSnippet({ path: "src/demo.mjs", content: body, maxChars: 80, lang: "js" });
  assert.equal(res.ok, true);
  assert.equal(res.redacted, true);
  assert.equal(res.truncated, true);
  assert.ok(!res.text.includes(fakeKey));
  assert.ok(res.text.includes("[REDACTED]"));

  const briefRes = buildDshBrief({
    goal: "Review adapter",
    constraints: ["Zero deps"],
    facts: ["Node 18+"],
    questions: ["Edge cases?"],
    snippets: [
      { path: ".env", content: "SECRET=1" },
      { path: "src/a.mjs", content: "export const a = 1;" },
    ],
  });
  assert.equal(briefRes.ok, true);
  assert.deepEqual(briefRes.blockedPaths, [".env"]);
  assert.ok(briefRes.brief.includes("[目标]"));
});

test("approval-protocol enforces round1, stale rev, open blockers, checked list, and passes core validateApprovalNote", () => {
  assert.equal(
    verifyDshApproval({ agreed: true, rev: 1, checked: ["api"] }, { roundNumber: 1, currentRev: 1, openBlockers: [] }).code,
    APPROVAL_ERROR_CODES.ROUND1_FORBIDDEN,
  );
  assert.equal(
    verifyDshApproval({ agreed: true, rev: 1, checked: ["api"] }, { roundNumber: 2, currentRev: 2, openBlockers: [] }).code,
    APPROVAL_ERROR_CODES.STALE_REV,
  );
  assert.equal(
    verifyDshApproval({ agreed: true, rev: 2, checked: ["api"] }, { roundNumber: 2, currentRev: 2, openBlockers: ["[Blocker] x"] }).code,
    APPROVAL_ERROR_CODES.OPEN_BLOCKERS,
  );
  assert.equal(
    verifyDshApproval({ agreed: true, rev: 2, checked: [] }, { roundNumber: 2, currentRev: 2, openBlockers: [] }).code,
    APPROVAL_ERROR_CODES.MISSING_CHECKED,
  );

  const passArr = verifyDshApproval(
    { agreed: true, rev: 2, checked: ["security", "tests"], seatId: "ext:ds" },
    { roundNumber: 2, currentRev: 2, openBlockers: [] },
  );
  assert.equal(passArr.ok, true);
  assert.match(formatApprovalSummary(passArr), /^\[APPROVED\] seat=ext:ds round=2 rev=2 checked=2$/);
});

test("install-dsh.mjs installs and uninstalls both cordis.patch.yml and SKILL.md idempotently", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "agy-dsh-inst-"));
  try {
    const patchPath = resolvePatchFilePath({ profile: "web", dshHome: tmpHome });
    const skillPath = resolveSkillInstallPath({ dshHome: tmpHome });
    assert.equal(patchPath, path.join(tmpHome, "profiles", "web", "cordis.patch.yml"));
    assert.equal(skillPath, path.join(tmpHome, "skills", "roundtable-dsh", "SKILL.md"));
    const yaml = buildCordisPatchBlock({ dataDir: path.join(tmpHome, "data") });
    assert.ok(yaml.includes("id: mcp-agy-council") && yaml.includes("@deepseek-ai/dsh-mcp-client"));

    const r1 = installToCordisPatch({ profile: "web", dshHome: tmpHome });
    assert.equal(r1.alreadyInstalled, false);
    assert.equal(r1.skillInstalled, true);
    assert.equal(fs.existsSync(skillPath), true);

    const r2 = installToCordisPatch({ profile: "web", dshHome: tmpHome });
    assert.equal(r2.alreadyInstalled, true);

    const u = uninstallFromCordisPatch({ profile: "web", dshHome: tmpHome });
    assert.equal(u.patchRemoved, true);
    assert.equal(u.skillRemoved, true);
    assert.equal(fs.existsSync(skillPath), false);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("dsh dispatcher exposes dsh_build_brief, dsh_verify_approval, dsh_panel_url (with live HTTP /rpc) and runs SSE call_external", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-dsh-e2e-"));
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8" });
    res.write(": heartbeat\n\n");
    res.write('data: {"choices":[{"delta":{"reasoning_content":"先检查边界","content":"- [Suggestion] Keep core decoupled."}}]}\n\n');
    res.write('data: {"choices":[{"delta":{"content":"\\n[VERDICT: PASS]"},"finish_reason":"stop"}],"usage":{"prompt_tokens":15,"completion_tokens":20,"total_tokens":35}}\n\n');
    res.end("data: [DONE]\n\n");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const dispatcher = createDshDispatcher({ dataDir: tmpDir });

  try {
    // 1. Scrub native seat placeholder on get
    const getRes = await dispatcher.handleMessage({
      jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "council_panel", arguments: { op: "get" } },
    });
    assert.equal(getRes.result.structuredContent.config.selectedModel, "");
    assert.deepEqual(getRes.result.structuredContent.config.knownClaudeModels, []);
    assert.ok(getRes.result.content[0].text.includes("未配置外部席位"));

    // 2. dsh_build_brief MCP tool
    const briefRes = await dispatcher.handleMessage({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: {
        name: "dsh_build_brief",
        arguments: { goal: "Audit", snippets: [{ path: ".env", content: "K=1" }, { path: "src/x.mjs", content: "const x=1;" }] },
      },
    });
    assert.deepEqual(briefRes.result.structuredContent.blockedPaths, [".env"]);

    // 3. dsh_verify_approval MCP tool
    const appRes = await dispatcher.handleMessage({
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "dsh_verify_approval",
        arguments: { agreed: true, rev: 2, checked: ["sse", "isolation"], seatId: "ext:mock-ds", roundNumber: 2, currentRev: 2, openBlockers: [] },
      },
    });
    assert.equal(appRes.result.isError, false);
    assert.equal(appRes.result.structuredContent.ok, true);

    // 4. dsh_panel_url + live loopback HTTP shell, /panel, and /rpc auth check
    const panelRes = await dispatcher.handleMessage({
      jsonrpc: "2.0", id: 13, method: "tools/call", params: { name: "dsh_panel_url", arguments: {} },
    });
    const panelUrl = panelRes.result.structuredContent.url;
    assert.ok(panelUrl.startsWith("http://127.0.0.1:"));
    const u = new URL(panelUrl);
    const token = u.searchParams.get("token");

    const forbidden = await fetch(`${u.origin}/`);
    assert.equal(forbidden.status, 403);
    const okShell = await fetch(panelUrl);
    assert.equal(okShell.status, 200);
    assert.ok((await okShell.text()).includes("DeepSeek Harness"));

    const rpcResp = await fetch(`${u.origin}/rpc`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-dsh-token": token },
      body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/call", params: { name: "app_get_state", arguments: {} } }),
    });
    assert.equal(rpcResp.status, 200);
    const rpcJson = await rpcResp.json();
    assert.equal(rpcJson.result.structuredContent.hostAdapter, "dsh");

    // 5. Save external provider and run real SSE streaming call_external
    const saveRes = await dispatcher.handleMessage({
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "app_manage_provider",
        arguments: {
          action: "save", id: "mock-ds", label: "Mock DeepSeek SSE", protocol: "openai",
          baseUrl: `http://127.0.0.1:${port}/v1`, modelId: "deepseek-reasoner", apiKey: "dummy-local-key-123456", autoSelect: true,
        },
      },
    });
    assert.ok(!saveRes.result.isError);

    const callRes = await dispatcher.handleMessage({
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: {
        name: "council_panel",
        arguments: { op: "call_external", sessionId: "dsh-e2e", seatIds: ["ext:mock-ds"], prompt: "[目标] 验证 SSE 聚合链路", resetHistory: true },
      },
    });
    assert.ok(!callRes.result.isError, `call_external failed: ${JSON.stringify(callRes.result)}`);
    assert.ok(callRes.result.content[0].text.includes("Keep core decoupled"));
  } finally {
    await dispatcher.closePanel();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("callExternalAdvisor falls back gracefully when server rejects stream=true with HTTP 400", async () => {
  let seenStreamTrue = false;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body.stream) {
      seenStreamTrue = true;
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "stream parameter is not supported" } }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "fallback-ok" } }] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const res = await callExternalAdvisor({
      provider: { label: "FallbackTest", protocol: "openai", baseUrl: `http://127.0.0.1:${port}/v1`, modelId: "gpt-test" },
      apiKey: "dummy-key",
      messages: [{ role: "user", content: "hi" }],
    });
    assert.equal(seenStreamTrue, true);
    assert.equal(res.text, "fallback-ok");
  } finally {
    server.close();
  }
});

test("dsh-mcp-entry.mjs stdio smoke test: initialize + tools/list exposes all 8 DSH tools", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-dsh-smoke-"));
  const child = spawn(process.execPath, [ENTRY_PATH, "--data-dir", tmpDir], {
    stdio: ["pipe", "pipe", "pipe"],
  });

  try {
    const responses = [];
    let buf = "";
    const waitForCount = (n, timeoutMs = 8000) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`stdio timeout waiting for ${n} messages`)), timeoutMs);
        const onData = (chunk) => {
          buf += chunk.toString("utf8");
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try { responses.push(JSON.parse(trimmed)); } catch {}
          }
          if (responses.length >= n) {
            clearTimeout(timer);
            child.stdout.off("data", onData);
            resolve(responses);
          }
        };
        child.stdout.on("data", onData);
      });

    const pending = waitForCount(2);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "dsh-smoke", version: "0.1" } } }) + "\n");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");

    const msgs = await pending;
    const listRes = msgs.find((m) => m.id === 2);
    const names = listRes.result.tools.map((t) => t.name);
    for (const expected of ["council_panel", "app_manage_provider", "dsh_build_brief", "dsh_verify_approval", "dsh_panel_url"]) {
      assert.ok(names.includes(expected), `missing tool: ${expected}`);
    }
    const panelTool = listRes.result.tools.find((t) => t.name === "council_panel");
    assert.equal(panelTool._meta, undefined);
  } finally {
    child.kill();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("src/sse-aggregate.mjs handles UTF-8 split chunks, heartbeats, [DONE], and truncation", async () => {
  const full = Buffer.from(
    ': keep-alive\n\ndata: {"choices":[{"delta":{"reasoning_content":"思考","content":"你好"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"世界"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    "utf8",
  );
  async function* splitStream() {
    for (let i = 0; i < full.length; i += 3) yield full.subarray(i, i + 3);
  }
  const out = await aggregateSseStream(splitStream(), { strictDone: true });
  assert.equal(out.reasoning, "思考");
  assert.equal(out.content, "你好世界");
  assert.equal(out.sawDone, true);

  async function* truncStream() {
    yield Buffer.from('data: {"choices":[{"delta":{"content":"hi"}}]}\n\n', "utf8");
  }
  await assert.rejects(
    () => aggregateSseStream(truncStream(), { strictDone: true }),
    (err) => err instanceof SseAggregateError && err.code === "SSE_TRUNCATED",
  );
});
