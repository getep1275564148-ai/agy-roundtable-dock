/**
 * Isolated credential storage for external advisor API keys.
 * Keys live exclusively in <dataDir>/secrets.json (no plaintext .bak copy),
 * guarded by a cross-process mkdir lock and atomic rename.
 */
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { withFileLock, writeJsonAtomically } from "./file-lock.mjs";

export function maskSecret(raw) {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return "";
  if (s.length <= 6) return "••••";
  return `••••${s.slice(-4)}`;
}

export function createSecretStore(dataDir) {
  const resolvedDir = path.resolve(dataDir);
  const secretsPath = path.join(resolvedDir, "secrets.json");
  const lockDir = path.join(resolvedDir, "secrets.lock");
  let cache = {};
  let lastSig = "";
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

  function reloadSync(force = false) {
    let st;
    try {
      st = fsSync.statSync(secretsPath);
    } catch {
      cache = {};
      lastSig = "";
      return;
    }
    const sig = `${st.mtimeMs}:${st.size}`;
    if (!force && sig === lastSig) return;
    try {
      const next = parseJsonObject(secretsPath);
      if (next) {
        cache = next;
        lastSig = sig;
      }
    } catch {
      // Keep last valid in-memory cache if transiently unreadable
    }
  }

  function mutateSecret(mutator) {
    const job = persistChain.catch(() => {}).then(() =>
      withFileLock(lockDir, async () => {
        reloadSync(true);
        const changed = mutator(cache);
        if (!changed) return;
        const payload = JSON.stringify(cache, null, 2);
        await writeJsonAtomically(secretsPath, payload, { mode: 0o600 });
        try {
          const st = await fs.stat(secretsPath);
          lastSig = `${st.mtimeMs}:${st.size}`;
        } catch {}
      })
    );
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
      const keyId = String(id || "").trim();
      const val = typeof apiKey === "string" ? apiKey.trim() : "";
      if (!keyId) return;
      await mutateSecret((map) => {
        if (!val) {
          if (!(keyId in map)) return false;
          delete map[keyId];
          return true;
        }
        map[keyId] = val;
        return true;
      });
    },
    async deleteSecret(id) {
      const keyId = String(id || "").trim();
      if (!keyId) return;
      await mutateSecret((map) => {
        if (!(keyId in map)) return false;
        delete map[keyId];
        return true;
      });
    },
  };
}
