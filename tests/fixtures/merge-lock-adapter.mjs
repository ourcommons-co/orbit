// A stand-in project adapter for the Ops tests (docs/ADAPTER.md): a merge lock like a merge
// coordinator's, the JSON file <state dir>/merge-coordinator.lock holding { pid, pr, startedAt }. It is
// live while it is younger than LOCK_STALE_MS and its pid is alive.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const LOCK_STALE_MS = 90 * 60 * 1000;

export function readMergeLock(stateDir) {
  try { return JSON.parse(readFileSync(join(stateDir, "merge-coordinator.lock"), "utf8")); } catch { return null; }
}

const alive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e?.code === "EPERM"; }
};

export function mergeLockTakeoverReason(lock, nowMs, { staleMs = LOCK_STALE_MS, isAlive = alive } = {}) {
  if (!lock) return "unreadable";
  const started = Date.parse(lock.startedAt ?? "");
  if (!Number.isFinite(started) || nowMs - started > staleMs) return "expired";
  if (!isAlive(lock.pid)) return "dead-pid";
  return null;
}
