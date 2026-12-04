#!/usr/bin/env node
// orbit yolo on | off | status [--json] | rules [dir]  (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §1)
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { autonomy, readSwitch, switchFile, yoloRules } from "../plugin/lib/autonomy.mjs";
import { CONFIG_FILE, mainCheckout, omitUnknown, readConfig } from "../plugin/lib/config.mjs";
import { where } from "../plugin/lib/installed.mjs";
import { withLock, writeAtomic } from "../plugin/lib/state.mjs";
import { logEvent, readLog } from "../plugin/lib/yolo-log.mjs";
import { mergedPrs, renderReport, sinceDate } from "./yolo-report.mjs";

export const CLAUSE = "In a yolo session (`orbit yolo rules` prints rules), those rules are the operator's approval to push, open pull requests and merge as they say; nothing else in these rules changes.";

const defaults = (o = {}) => {
  const env = o.env ?? process.env, home = o.home ?? (env.HOME || homedir());
  const warn = o.warn ?? ((m) => process.stderr.write(`orbit: ${m}\n`));
  return { env, home, now: o.now ?? new Date(), warn, installed: o.installed ?? ((p) => where(p, { home }).state === "installed") };
};

/**
 * The repository at dir and its config, or { error }. Read as loadProject and the autonomy check read it: a key
 * this Orbit does not know is named once through warn and skipped, a malformed known key refuses (T-MWC1PDTW6O2T).
 * No root is passed: whether a path the config names exists is `orbit config check`'s question, and a missing
 * backlog script or grant file must not blank the Ops menu's yolo badge or refuse the switch.
 */
function repo(dir, installed, warn) {
  const main = mainCheckout(dir);
  if (!main) return { error: `${dir} is not inside a git repository` };
  if (installed(main)) return { error: `${main} is the installed copy of Orbit: yolo is never switched on there` };
  let config;
  try { config = readConfig(main); } catch (e) { return { error: `${main}: ${e.message}` }; }
  if (!config) return { error: `${main} has not adopted Orbit (no .orbit/config.json)` };
  const { errors, ignored } = omitUnknown(config);
  if (errors.length) return { error: `${main}/${CONFIG_FILE} is invalid:\n  ${errors.join("\n  ")}` };
  if (ignored.length) warn(`${join(main, CONFIG_FILE)}: ignoring ${ignored.join(", ")}, unknown to this Orbit, which is likely older than the config: an orbit update is likely due`);
  return { main, config };
}

function edit(env, home, fn) {
  const file = switchFile(env, home);
  withLock(`${file}.lock`, () => { const s = readSwitch(env, home); fn(s); writeAtomic(file, `${JSON.stringify(s, null, 2)}\n`); });
}

export function switchOn(dir, o) {
  const { env, home, now, installed, warn } = defaults(o);
  const r = repo(dir, installed, warn);
  if (r.error) return { ok: false, message: r.error };
  if (!r.config.yolo) return { ok: false, message: `${r.main} does not allow yolo: add "yolo": { "migrations": "additive" } to .orbit/config.json through a pull request (docs/CONFIG.md)` };
  try { edit(env, home, (s) => { s[r.main] = { since: now.toISOString() }; }); } catch (e) { return { ok: false, message: `could not switch yolo on: ${e.message}` }; }
  logEvent(r.config.name, "on", { main: r.main }, { env, home, now });
  const hasClause = ["AGENTS.md", "CLAUDE.md"].map((f) => join(r.main, f)).filter(existsSync).some((f) => readFileSync(f, "utf8").includes("orbit yolo rules"));
  return {
    ok: true,
    message: `yolo on for ${r.main} (migrations: ${r.config.yolo.migrations ?? "additive"})`,
    warning: hasClause ? null : `Neither AGENTS.md nor CLAUDE.md in ${r.main} says the yolo rules approve landing, so agents may still stop to ask. Add this through a pull request:\n\n  ${CLAUSE}`,
  };
}

export function switchOff(dir, o) {
  const { env, home, now } = defaults(o);
  const main = mainCheckout(dir);
  if (!main) return { ok: false, message: `${dir} is not inside a git repository` };
  try { edit(env, home, (s) => { delete s[main]; }); } catch (e) { return { ok: false, message: `could not switch yolo off: ${e.message}` }; }
  let name = null; try { name = readConfig(main)?.name ?? null; } catch { /* the log is best effort */ }
  if (name) logEvent(name, "off", { main }, { env, home, now });
  return { ok: true, message: `yolo off for ${main}` };
}

export function statusData(dir, o) {
  const { env, home, installed, warn } = defaults(o);
  const r = repo(dir, installed, warn);
  const reason = r.error ?? (!r.config.yolo ? "no yolo block in .orbit/config.json" : null);
  const a = reason ? null : autonomy(r.main, { env, home });
  return {
    state: reason ? "not-allowed" : a.yolo ? "on" : "off",
    since: a?.yolo ? a.since : null,
    reason,
    limits: "unrestricted",
    migrations: { policy: reason ? null : r.config.yolo.migrations ?? "additive", enforced: false },
  };
}

export function renderStatus(s) {
  if (s.state === "not-allowed") return `not allowed (${s.reason})`;
  const mode = s.state === "on" ? `on since ${s.since} · ${s.limits}` : "off (allowed here)";
  return `${mode} · migration policy: ${s.migrations.policy} (not enforced)`;
}

export function status(dir, o) {
  return renderStatus(statusData(dir, o));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  const dir = (cmd === "status" ? args.filter(a => a !== "--json") : args)[0] ?? process.cwd();
  const say = (r) => { process.stdout.write(`${r.message}\n`); if (r.warning) process.stderr.write(`${r.warning}\n`); process.exit(r.ok ? 0 : 1); };
  if (cmd === "on") say(switchOn(dir));
  else if (cmd === "off") say(switchOff(dir));
  else if (cmd === "status") process.stdout.write(`${args.includes("--json") ? JSON.stringify(statusData(dir)) : status(dir)}\n`);
  else if (cmd === "rules") { const a = autonomy(dir); if (a.yolo) process.stdout.write(`${yoloRules(a)}\n`); }
  else if (cmd === "report") {
    const usage = "usage: orbit yolo on|off|status|rules|report [dir]; orbit yolo status --json [dir]\n";
    const args = process.argv.slice(3);
    let spec = "1d", target = null;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "--since" || a.startsWith("--since=")) {
        const v = a === "--since" ? args[++i] : a.slice(8);
        if (!v || v.startsWith("--")) { process.stderr.write("--since needs a value (Nd, Nh or a date)\n"); process.exit(2); }
        spec = v;
      } else if (a.startsWith("--")) { process.stderr.write(usage); process.exit(2); }
      else target ??= a;
    }
    try {
      const since = sinceDate(spec);
      target ??= process.cwd();
      const main = mainCheckout(target);
      const name = main && readConfig(main)?.name;
      if (!name) { process.stderr.write(`${target} has not adopted Orbit\n`); process.exit(1); }
      process.stdout.write(renderReport({ name, since, events: readLog(name), prs: mergedPrs(main, since) }));
    } catch (e) { process.stderr.write(`orbit yolo report: ${e.message}\n`); process.exit(1); }
  }
  else { process.stderr.write("usage: orbit yolo on|off|status|rules|report [dir]; orbit yolo status --json [dir]\n"); process.exit(2); }
}
