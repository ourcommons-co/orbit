// lander-state.mjs: whether this machine's lander is alive, read from <state>/land/ (ops/land.mjs). The one reading
// `orbit land`, `orbit status` and the yolo session rules share. Local files and one `ps`; no network.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The pid in lander.json, when that process is still a lander: drain's check, so a recycled pid frees the lock. */
export function liveLander(meta) {
  if (!Number.isInteger(meta?.pid) || meta.pid === process.pid) return null;
  const r = spawnSync("ps", ["-ww", "-o", "args=", "-p", String(meta.pid)], { encoding: "utf8" });
  return r.status === 0 && r.stdout.includes("land.mjs") ? meta.pid : null;
}

const readOrNull = (file) => {
  try { return readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
};

/**
 * `{ state, since, stop_requested, pid?, detail? }` for a land folder. `state` is running (a live process holds
 * lander.json), stopped (it ended, died or was told to STOP), absent (no lander has run here) or unavailable (the
 * state cannot be read, which never counts as running).
 */
export function landerState(dir) {
  let meta = null, stop = null;
  try {
    const raw = readOrNull(join(dir, "lander.json"));
    if (raw !== null) {
      meta = JSON.parse(raw);
      if (!meta || typeof meta !== "object" || Array.isArray(meta)) throw new Error("lander.json is not a JSON object");
    }
    stop = readOrNull(join(dir, "STOP"));
  } catch (e) { return { state: "unavailable", since: null, stop_requested: false, detail: e.message }; }
  const stop_requested = stop !== null;
  const pid = liveLander(meta);
  if (pid) return { state: "running", since: meta.started ?? null, stop_requested, pid };
  if (!meta && !stop_requested) return { state: "absent", since: null, stop_requested };
  const stopAt = stop?.trim();
  return { state: "stopped", since: meta?.ended ?? (Number.isFinite(Date.parse(stopAt)) ? stopAt : null) ?? meta?.last_tick ?? meta?.started ?? null, stop_requested };
}
