/**
 * Shared cross-process atomic mkdir file lock and Windows-safe atomic rename helpers.
 * Used by state-io.mjs, secret-store.mjs, and provider-presets.mjs.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export function isPidDead(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return true;
  try {
    process.kill(n, 0);
    return false;
  } catch (err) {
    return err?.code === "ESRCH";
  }
}

export async function renameWithRetry(tmp, target) {
  let lastErr;
  for (let i = 0; i < 6; i += 1) {
    try {
      await fs.rename(tmp, target);
      return;
    } catch (err) {
      lastErr = err;
      if (err?.code !== "EPERM" && err?.code !== "EBUSY" && err?.code !== "EACCES") {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 20 * (i + 1) + Math.floor(Math.random() * 15)));
    }
  }
  throw lastErr;
}

export async function withFileLock(lockDir, fn, { maxAttempts = 80, staleMs = 10_000 } = {}) {
  await fs.mkdir(path.dirname(lockDir), { recursive: true });
  const metaFile = path.join(lockDir, "owner.json");
  const nonce = crypto.randomBytes(4).toString("hex");
  let acquired = false;

  for (let i = 0; i < maxAttempts; i += 1) {
    try {
      await fs.mkdir(lockDir);
      await fs.writeFile(metaFile, JSON.stringify({ pid: process.pid, nonce, ts: Date.now() }), "utf8");
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      try {
        const raw = JSON.parse(await fs.readFile(metaFile, "utf8"));
        if (Date.now() - Number(raw?.ts || 0) > staleMs && isPidDead(raw?.pid)) {
          const stale = `${lockDir}.stale.${process.pid}.${Date.now()}`;
          await fs.rename(lockDir, stale).catch(() => {});
          await fs.rm(stale, { recursive: true, force: true }).catch(() => {});
          continue;
        }
      } catch {
        try {
          const st = await fs.stat(lockDir);
          if (Date.now() - st.mtimeMs > staleMs + 2000) {
            const stale = `${lockDir}.stale.${process.pid}.${Date.now()}`;
            await fs.rename(lockDir, stale).catch(() => {});
            await fs.rm(stale, { recursive: true, force: true }).catch(() => {});
            continue;
          }
        } catch {}
      }
      await new Promise((r) => setTimeout(r, 15 + Math.floor(Math.random() * 20)));
    }
  }

  if (!acquired) {
    throw new Error(`获取 ${path.basename(lockDir)} 写锁超时`);
  }
  try {
    return await fn();
  } finally {
    try {
      const meta = JSON.parse(await fs.readFile(metaFile, "utf8"));
      if (meta?.nonce && meta.nonce !== nonce) return;
    } catch {}
    await fs.rm(lockDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function writeJsonAtomically(targetPath, payload, { mode, backupPath } = {}) {
  const dir = path.dirname(targetPath);
  await fs.mkdir(dir, { recursive: true });
  const rand = crypto.randomBytes(4).toString("hex");
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${rand}`;
  const writeOpts = mode ? { encoding: "utf8", mode } : "utf8";
  try {
    await fs.writeFile(tmpPath, payload, writeOpts);
    await renameWithRetry(tmpPath, targetPath);
    if (backupPath) {
      await fs.writeFile(backupPath, payload, writeOpts).catch(() => {});
    }
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}
