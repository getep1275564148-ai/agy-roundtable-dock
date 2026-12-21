#!/usr/bin/env node
/**
 * Zero-dependency installer for DeepSeek Harness (DSH 0.2.x).
 * Installs/uninstalls BOTH:
 *   1. Cordis MCP patch row (@deepseek-ai/dsh-mcp-client) into cordis.patch.yml
 *   2. Auto-discovered DSH Skill into ~/.dsh/skills/roundtable-dsh/SKILL.md
 *
 * Usage:
 *   node adapters/dsh/install-dsh.mjs print [--data-dir <dir>]
 *   node adapters/dsh/install-dsh.mjs install [--profile web|desktop|global] [--dsh-home <dir>] [--data-dir <dir>]
 *   node adapters/dsh/install-dsh.mjs uninstall [--profile web|desktop|global] [--dsh-home <dir>]
 *   node adapters/dsh/install-dsh.mjs status [--profile web|desktop|global] [--dsh-home <dir>]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENTRY_FILE = path.resolve(__dirname, "dsh-mcp-entry.mjs");
const SKILL_SRC = path.resolve(__dirname, "SKILL.md");
const BLOCK_START = "# >>> agy-roundtable-dock DSH MCP start >>>";
const BLOCK_END = "# <<< agy-roundtable-dock DSH MCP end <<<";

function yamlQuote(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

export function buildCordisPatchBlock({ entryPath = ENTRY_FILE, dataDir = "" } = {}) {
  const lines = [
    BLOCK_START,
    "- insert:",
    "    - id: mcp-agy-council",
    "      name: '@deepseek-ai/dsh-mcp-client'",
    "      config:",
    "        serverName: agy-council",
    "        transport: stdio",
    "        command: node",
    "        args:",
    `          - ${yamlQuote(path.resolve(entryPath))}`,
  ];
  if (dataDir && String(dataDir).trim()) {
    lines.push("        env:");
    lines.push(`          ROUNDTABLE_DATA_DIR: ${yamlQuote(path.resolve(dataDir))}`);
  }
  lines.push(BLOCK_END);
  return `${lines.join("\n")}\n`;
}

export function resolveDshHome(dshHome = "", env = process.env, homeDir = os.homedir()) {
  return path.resolve(dshHome || env?.DSH_HOME || path.join(homeDir || ".", ".dsh"));
}

export function resolvePatchFilePath({ profile = "web", dshHome = "" } = {}, env = process.env, homeDir = os.homedir()) {
  const base = resolveDshHome(dshHome, env, homeDir);
  if (profile === "global") return path.join(base, "cordis.patch.yml");
  return path.join(base, "profiles", profile, "cordis.patch.yml");
}

export function resolveSkillInstallPath({ dshHome = "" } = {}, env = process.env, homeDir = os.homedir()) {
  return path.join(resolveDshHome(dshHome, env, homeDir), "skills", "roundtable-dsh", "SKILL.md");
}

function parseArgs(argv) {
  const cmd = argv[0] && !argv[0].startsWith("-") ? argv[0] : "print";
  let profile = "web";
  let dshHome = "";
  let dataDir = "";
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--profile" && argv[i + 1]) profile = argv[++i];
    else if (a.startsWith("--profile=")) profile = a.slice("--profile=".length);
    else if (a === "--dsh-home" && argv[i + 1]) dshHome = argv[++i];
    else if (a.startsWith("--dsh-home=")) dshHome = a.slice("--dsh-home=".length);
    else if (a === "--data-dir" && argv[i + 1]) dataDir = argv[++i];
    else if (a.startsWith("--data-dir=")) dataDir = a.slice("--data-dir=".length);
  }
  return { cmd, profile, dshHome, dataDir };
}

export function installToCordisPatch(opts = {}) {
  const target = resolvePatchFilePath(opts);
  const skillTarget = resolveSkillInstallPath(opts);
  const block = buildCordisPatchBlock({ dataDir: opts.dataDir });

  fs.mkdirSync(path.dirname(target), { recursive: true });
  const existing = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  let alreadyInstalled = false;
  if (existing.includes("id: mcp-agy-council")) {
    alreadyInstalled = true;
  } else {
    if (existing.trim()) {
      fs.writeFileSync(`${target}.bak.${Date.now()}`, existing, "utf8");
    }
    const next = existing.trim() ? `${existing.trimEnd()}\n\n${block}` : block;
    fs.writeFileSync(target, next, "utf8");
  }

  let skillInstalled = false;
  if (fs.existsSync(SKILL_SRC)) {
    fs.mkdirSync(path.dirname(skillTarget), { recursive: true });
    fs.copyFileSync(SKILL_SRC, skillTarget);
    skillInstalled = true;
  }

  return { ok: true, alreadyInstalled, target, skillTarget, skillInstalled };
}

export function uninstallFromCordisPatch(opts = {}) {
  const target = resolvePatchFilePath(opts);
  const skillTarget = resolveSkillInstallPath(opts);
  let patchRemoved = false;
  if (fs.existsSync(target)) {
    const existing = fs.readFileSync(target, "utf8");
    const markerRe = new RegExp(`\\n?${BLOCK_START}[\\s\\S]*?${BLOCK_END}\\n?`, "g");
    if (markerRe.test(existing)) {
      fs.writeFileSync(`${target}.bak.${Date.now()}`, existing, "utf8");
      const cleaned = existing.replace(markerRe, "\n").trim();
      fs.writeFileSync(target, cleaned ? `${cleaned}\n` : "", "utf8");
      patchRemoved = true;
    }
  }
  let skillRemoved = false;
  if (fs.existsSync(skillTarget)) {
    fs.rmSync(path.dirname(skillTarget), { recursive: true, force: true });
    skillRemoved = true;
  }
  return { ok: true, target, patchRemoved, skillTarget, skillRemoved };
}

function isSameEntrypoint(argPath, metaUrl) {
  if (!argPath) return false;
  const a = path.resolve(argPath);
  const b = path.resolve(fileURLToPath(metaUrl));
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

if (isSameEntrypoint(process.argv[1], import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.cmd === "print") {
    process.stdout.write(buildCordisPatchBlock({ dataDir: opts.dataDir }));
  } else if (opts.cmd === "status") {
    const target = resolvePatchFilePath(opts);
    const skillTarget = resolveSkillInstallPath(opts);
    const exists = fs.existsSync(target);
    const installed = exists && fs.readFileSync(target, "utf8").includes("id: mcp-agy-council");
    const skillInstalled = fs.existsSync(skillTarget);
    process.stdout.write(`${JSON.stringify({ target, exists, installed, skillTarget, skillInstalled, entry: ENTRY_FILE }, null, 2)}\n`);
  } else if (opts.cmd === "install") {
    const res = installToCordisPatch(opts);
    process.stdout.write(
      `[dsh:install] patch=${res.alreadyInstalled ? "already-present" : "added"} (${res.target}) | skill=${res.skillInstalled ? "installed" : "skipped"} (${res.skillTarget})\n`,
    );
  } else if (opts.cmd === "uninstall") {
    const res = uninstallFromCordisPatch(opts);
    process.stdout.write(
      `[dsh:uninstall] patchRemoved=${res.patchRemoved} (${res.target}) | skillRemoved=${res.skillRemoved} (${res.skillTarget})\n`,
    );
  } else {
    process.stderr.write("Usage: node adapters/dsh/install-dsh.mjs <print|install|uninstall|status> [--profile web|desktop|global] [--data-dir <dir>]\n");
    process.exit(1);
  }
}
