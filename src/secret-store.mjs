/**
 * Isolated credential storage for external advisor API keys.
 * Keys live exclusively in <dataDir>/secrets.json and never enter state.json or UI snapshots.
 */
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

export function maskSecret(raw) {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return "";
  if (s.length <= 8) return `${s.slice(0, 2)}***${s.slice(-2)}`;
  return `${s.slice(0, 4)}...${s.slice(-4)}`;
}

export function createSecretStore(dataDir) {
  const resolvedDir = path.resolve(dataDir);
  const secretsPath = path.join(resolvedDir, "secrets.json");
  const backupPath = `${secretsPath}.bak`;
  let cache = {};
  let lastSig = "";
  let writeSeq = 0;
  let persistChain = Promise.resolve();

  function parseJsonObject(filePath) {
    const parsed = JSON.parse(fsSync.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const next = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && v.trim()) next[k] = v.trim();
    }
    return next;
  }

  function reloadSync() {
    let st;
    try {
      st = fsSync.statSync(secretsPath);
    } catch {
      if (fsSync.existsSync(backupPath)) {
        try { const fb = parseJsonObject(backupPath); if (fb) { cache = fb; return; } } catch {}
      }
      cache = {};
      lastSig = "";
      return;
    }
    const sig = `${st.mtimeMs}:${st.size}`;
    if (sig === lastSig) return;
    try {
      const next = parseJsonObject(secretsPath);
      cache = next || cache;
      lastSig = sig;
    } catch {
      try { const fb = parseJsonObject(backupPath); if (fb) cache = fb; } catch {}
    }
  }

  async function renameRetry(src, dest) {
    let lastErr;
    for (let i = 0; i < 5; i += 1) {
      try { await fs.rename(src, dest); return; } catch (err) {
        lastErr = err;
        if (err?.code !== "EPERM" && err?.code !== "EBUSY" && err?.code !== "EACCES") throw err;
        await new Promise((r) => setTimeout(r, 25 * (i + 1)));
      }
    }
    throw lastErr;
  }

  function persistAsync() {
    const payload = JSON.stringify(cache, null, 2);
    const job = persistChain.catch(() => {}).then(async () => {
      await fs.mkdir(resolvedDir, { recursive: true });
      writeSeq += 1;
      const rand = crypto.randomBytes(3).toString("hex");
      const tmp = path.join(resolvedDir, `secrets.json.tmp.${process.pid}.${writeSeq}.${rand}`);
      try {
        await fs.writeFile(tmp, payload, { encoding: "utf8", mode: 0o600 });
        await renameRetry(tmp, secretsPath);
        await fs.writeFile(backupPath, payload, { encoding: "utf8", mode: 0o600 }).catch(() => {});
      } catch (err) {
        await fs.unlink(tmp).catch(() => {});
        throw err;
      }
      try {
        const st = await fs.stat(secretsPath);
        lastSig = `${st.mtimeMs}:${st.size}`;
      } catch {
        // ignore
      }
    });
    persistChain = job.catch(() => {});
    return job;
  }

  return {
    getSecret(id) {
      reloadSync();
      return cache[String(id || "")] || "";
    },
    hasSecret(id) {
      reloadSync();
      return Boolean(cache[String(id || "")]);
    },
    getKeyHint(id) {
      return maskSecret(this.getSecret(id));
    },
    async setSecret(id, apiKey) {
      reloadSync();
      const keyId = String(id || "").trim();
      const val = typeof apiKey === "string" ? apiKey.trim() : "";
      if (!keyId) return;
      if (!val) {
        delete cache[keyId];
      } else {
        cache[keyId] = val;
      }
      await persistAsync();
    },
    async deleteSecret(id) {
      reloadSync();
      const keyId = String(id || "").trim();
      if (!keyId || !(keyId in cache)) return;
      delete cache[keyId];
      await persistAsync();
    },
  };
}
