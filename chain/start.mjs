#!/usr/bin/env node
// start.mjs: start a batch run: pre-flight, init, grant, optional smoke run, supervisor tab.
//
// Usage: orbit chain start <plan> <run-id> [--smoke | --no-smoke] [--first-unit N] [--yes-drops] [--program <id>]
//        (node chain/start.mjs ..., from the project's main checkout or a worktree of it)
//
// The Ops BATCH row's "start a run" and the planning session (after its plan PR lands) call this; it
// is also the by-hand way in. In order:
//   0. brings the main checkout level with origin/<base>, fast-forward only, by the rule
//      launch-agent.sh and the Ops sync keep: a dirty, off-base or diverged checkout is left as it
//      is and reported as a block.
//   1. the fire-time pre-flight (ready.mjs, which includes the plan's dry run on stub agents).
//      Any BLOCK refuses to fire: nothing is initialised and no tab opens.
//   2. any DROP needs your OK (a prompt, or --yes-drops); the dropped tasks are named in the
//      first handover so the agents leave them out. Without the OK it stops. With no terminal
//      to ask on, the answer is no. In yolo, agreed without asking. A clean pre-flight asks nothing.
//      A task kept though it waits on an earlier unit (the in-plan-dependency WARN) is named in a
//      paragraph of its own after the drops, so that unit's agent re-checks the dependency.
//   3. a plan on the standard backlog unit brief gets no smoke run; any other is offered one
//      (or --smoke / --no-smoke). A smoke run is initialised as <run-id>-smoke with
//      `init --smoke`; start the real run with --no-smoke once it ends with smoke-complete.
//   4. `run.mjs init` in the main checkout, then the grant: the run's authorisation.md, copied from
//      the authorisation.md landed beside the plan when the run has none, or else, in yolo, the yolo grant,
//      or else the project's standing grant (chain.standingGrant) for a plan inside it. No grant, no start.
//   5. opens a fresh supervisor (`claude --model <chain.supervisorModel> --permission-mode manual`, or `bypassPermissions` in yolo)
//      on the supervisor brief in a new Ghostty tab in the main checkout. Outside Ghostty it prints
//      the command to run instead.
// Every effect goes through injectable hooks (sync, gatherFacts, ask, openTab, sh), so the test
// stubs the checkout sync, the tab opener and the prompts.
//
// Exit: 0 started (or a smoke run started), 1 refused or stopped, 2 usage.
import { releaseStartup } from '../lib/activation-entry.mjs';
import { acquireActivation } from '../lib/update-gate.mjs';
import { spawnSync } from "node:child_process";
import { shq as shellQuote } from "../plugin/lib/config.mjs";
import { autonomy } from "../plugin/lib/autonomy.mjs";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { BACKLOG_UNIT_BRIEF, CHAIN, DEFAULT_BRIEFS, STANDING_GRANT, chainConfig } from "./plan-check.mjs";
import { claudeOnlySeatProblem } from "./harnesses.mjs";
import { fetchBase, formatVerdict, gather, judge, mainCheckout, spawnRunner, yoloVerdict } from "./ready.mjs";
import { acquireLaunchLock } from '../plugin/lib/launch-lock.mjs';
import { checkFreezes, describeFreeze } from '../lib/freeze.mjs';

const HERE = import.meta.dirname;
import { runPath, validRunId } from "../plugin/lib/paths.mjs";
export const SUPERVISOR_MODEL = CHAIN.supervisorModel ?? "opus";
const BASE = CHAIN.base;
// Never the user's default mode: a supervisor opened in auto mode ignores the project's Bash(*)
// allow, and its classifier refused the run-log reads, the ack wait and the guard kills. `manual` is the name
// `claude --help` lists for the ask-before-acting mode whose config value is `default` (docs/PROVIDERS.md).
export const SUPERVISOR_PERMISSION_MODE = "manual";

/** The supervisor's mode: manual, except in yolo, where no prompt waits for an operator who may be away. */
export const supervisorPermissionMode = (yolo) => (yolo?.yolo ? "bypassPermissions" : SUPERVISOR_PERMISSION_MODE);

/** The run grant start.mjs records for a yolo run whose plan has no authorisation.md of its own. */
export function yoloGrantRecord({ runId, planPath, migrations, since }) {
  return [`# Run authorisation: ${runId}`, "",
    `The plan \`${planPath}\` has no grant of its own and yolo is on for this repository (since ${since}), so start.mjs recorded the yolo grant here. ` +
      "It stands in for a plan grant, for this run only; the plan's limits (budget, unit cap, wall-clock, hang) still apply. " +
      "A plan's own narrower authorisation terms (e.g. merge: none) still win.",
    "", "- merge: coordinator", "- mint: unattended", `- migrations: ${migrations}`, "- production: never", ""].join("\n");
}

const lastLine = (s) => String(s || "").trim().split("\n").filter(Boolean).pop() || "";

/**
 * Ask on the terminal; true only for an explicit y/yes. With no terminal (a Claude session's Bash, a
 * pipe) the answer is no: readline would wait on a closed stdin until node exited 0, unstarted and silent.
 */
export async function askTerminal(question, { input = process.stdin, output = process.stdout } = {}) {
  if (!input.isTTY) { output.write(`${question}no terminal to answer on: no\n`); return false; }
  const rl = createInterface({ input, output });
  try { return /^y(es)?$/i.test((await rl.question(question)).trim()); } catch { return false; } finally { rl.close(); }
}

/**
 * A new Ghostty tab running `command` in `cwd`, titled `title`: the same mechanism as the Ops
 * menu's _agent_tab (ops/agents.zsh), whose shell hook runs AGENT_RUN at the first prompt.
 */
export function ghosttyTab({ role, cwd, title, command }) {
  if (process.env.TERM_PROGRAM !== "ghostty") return { ok: false, detail: "not in Ghostty" };
  const script = ['on run argv', 'tell application "Ghostty"',
    'set t to new tab in front window with configuration {initial working directory:(item 2 of argv), environment variables:{"AGENT_ROLE=" & (item 1 of argv), "AGENT_RUN=" & (item 4 of argv)}}',
    'perform action ("set_tab_title:" & (item 3 of argv)) on focused terminal of t', "select tab t", "end tell", "end run"];
  const r = spawnSync("osascript", [...script.flatMap((l) => ["-e", l]), role, cwd, title, command], { encoding: "utf8" });
  return r.status === 0 ? { ok: true, detail: `tab "${title}"` } : { ok: false, detail: lastLine(r.stderr) || `osascript exit ${r.status}` };
}

/**
 * Bring the main checkout level with origin/<base>, fast-forward only, by the rule launch-agent.sh and
 * the Ops sync (_main_sync in ops/agents.zsh) keep: only a clean checkout on the base that holds no
 * commit origin/<base> lacks moves. Anything else is a block, and the checkout is left as it is.
 * @returns {{block: {code: string, detail: string}[], behind: number, fastForwarded: boolean}}
 */
export function syncMain({ sh = spawnRunner, main, base = BASE, home, mode = 'dispatch' }) {
  const frozen = checkFreezes({ scope: 'pull', project: main, home, mode });
  if (frozen.blocked) return { block: [{ code: 'freeze', detail: [...frozen.blocks.map(describeFreeze), ...frozen.notices].join('; ') }], behind: 0, fastForwarded: false };
  const git = (...a) => sh("git", ["-C", main, ...a]);
  const read = (...a) => { const r = git(...a); return r.code === 0 ? r.stdout.trim() : null; };
  const left = (code, detail) => ({ block: [{ code, detail: `${detail}; the main checkout was left as it is` }], behind: 0, fastForwarded: false });
  const trunk = `origin/${base}`;
  const fetched = fetchBase(sh, main, base);
  if (fetched.code !== 0) return left("fetch-failed", `could not fetch ${trunk} (${lastLine(fetched.stderr || fetched.stdout) || `git fetch exited ${fetched.code}`})`);
  const branch = read("branch", "--show-current");
  if (branch !== base) return left("main-not-base", `${main} is on ${branch || "a detached HEAD"}, not ${base}`);
  const status = git("status", "--porcelain");
  const dirty = status.code === 0 ? status.stdout.split("\n").filter(Boolean) : null;
  if (!dirty) return left("main-dirty", `cannot read ${main}'s status (${lastLine(status.stderr) || `git status exited ${status.code}`})`);
  if (dirty.length) return left("main-dirty", `${main} has ${dirty.length} uncommitted change(s): ${dirty.slice(0, 3).join("; ")}`);
  const head = read("rev-parse", "--verify", "HEAD^{commit}"), target = read("rev-parse", "--verify", `${trunk}^{commit}`);
  if (!head || !target) return left("main-not-base", `cannot resolve ${main}'s HEAD and ${trunk}`);
  if (head === target) return { block: [], behind: 0, fastForwarded: false };
  const ancestor = git("merge-base", "--is-ancestor", head, target).code;
  if (ancestor === 1) return left("main-diverged", `${main} holds commits ${trunk} lacks, so it cannot fast-forward`);
  if (ancestor !== 0) return left("main-not-base", `cannot compare ${main} with ${trunk}`);
  const behind = Number(read("rev-list", "--count", `${head}..${target}`)) || 0;
  const merged = git("merge", "-q", "--ff-only", target);
  if (merged.code !== 0) return left("main-not-base", `${main} could not fast-forward to ${trunk} (${lastLine(merged.stderr || merged.stdout) || `git merge exited ${merged.code}`})`);
  return { block: [], behind, fastForwarded: true };
}

/** The run's authorisation.md for a plan inside the standing grant: which run and plan, then the grant as it stood. */
export function standingGrantRecord({ runId, planPath, text }) {
  return [`# Run authorisation: ${runId}`, "",
    `The plan \`${planPath}\` is inside the project's standing grant for batch runs (\`${STANDING_GRANT}\`) and has no grant of its own, ` +
      "so start.mjs recorded the standing grant here, as the main checkout held it when the run started. It overrides the rules it names, for this run only.",
    "", text.trimEnd().replace(/^(#+) /gm, "#$1 "), ""].join("\n");
}

/** The first handover's paragraph naming the tasks the operator agreed to leave out. */
export function dropParagraph(drops) {
  return ["Left out of this run at fire time, with the operator's OK (the pre-flight, orbit chain ready): do not take these, even where the plan names them.",
    ...drops.map((d) => `- ${d.task} (unit ${d.unit}): ${d.reasons.map((r) => `${r.code}, ${r.detail}`).join("; ")}`)].join("\n");
}

/** The first handover's paragraph naming the tasks kept though they wait on an earlier unit (ready.mjs, in-plan-dependency). */
export function inPlanParagraph(kept) {
  return ["Kept at fire time though a dependency is not DONE yet, because it is planned for an earlier unit of this run: at each of these units' refresh, drop the task if its dependency is still not DONE.",
    ...kept.map((k) => `- ${k.task} (unit ${k.unit}) waits on ${k.waits_on.map((w) => `${w.task} (unit ${w.unit})`).join(", ")}`)].join("\n");
}

/**
 * The whole start. Returns {fired, runId?, smoke?, tab?, reason?}.
 * @param {object} o
 * @param {(q: string) => Promise<boolean>} o.ask    yes/no prompts (drops, smoke)
 * @param {(t: {role, cwd, title, command}) => {ok, detail}} o.openTab
 */
export async function startRun(...args) {
  const release = acquireActivation();
  try { return await startRunActivated(...args); } finally { release(); }
}

async function startRunActivated({ planPath, runId, smoke = null, firstUnit = null, yesDrops = false, program = null,
  sh = spawnRunner, main = mainCheckout(sh), runs = path.join(main, ".orbit", "chain"),
  sync = syncMain, gatherFacts = gather, ask = askTerminal, openTab = ghosttyTab, out = process.stdout,
  yoloOf = (m) => autonomy(m), member = {} } = {}) {
  runPath(runs, runId);
  if (program) return (await import('./program-start.mjs')).startMemberRun({ planPath, runId, firstUnit, yesDrops, program, sh, main, runs, sync, out, yoloOf, ...member });
  const yolo = yoloOf(main);
  const say = (s) => out.write(`${s}\n`);
  const stop = (reason, msg) => { say(msg); return { fired: false, reason }; };

  // Reject an unsupported seat before sync, run initialisation or opening a terminal.
  const supervisorModel = chainConfig(main).supervisorModel ?? SUPERVISOR_MODEL;
  const seat = claudeOnlySeatProblem(supervisorModel);
  if (seat) return stop("launch-failed", `not started: chain.supervisorModel ${seat}`);

  // The main checkout first, so the pre-flight reads the landed plan; a checkout it may not move is a block
  // of the pre-flight's own, said once (the pre-flight's line for the same code wins).
  let synced;
  const unlock = acquireLaunchLock(runs);
  try { synced = sync({ sh, main }); } finally { unlock(); }
  if (synced.fastForwarded) say(`main checkout: fast-forwarded ${synced.behind} commit(s) to origin/${BASE}`);
  const facts = await gatherFacts({ planPath, runId, sh, main, runs });
  const verdict = yoloVerdict(judge(facts), facts, yolo);
  verdict.block.unshift(...synced.block.filter((b) => !verdict.block.some((v) => v.code === b.code)));
  say(formatVerdict(verdict, { planPath: facts.planPath, runId }));
  if (verdict.block.length) return stop("block", `\nrefusing to fire: ${verdict.block.length} block(s). Fix them and run start again; nothing was initialised.`);
  say(`dry run: ${facts.dryRun.ran ? (facts.dryRun.ok ? `passed (${facts.dryRun.detail})` : "failed") : facts.dryRun.detail}`);

  if (verdict.drop.length && !yesDrops && !yolo.yolo && !(await ask(`Leave these ${verdict.drop.length} plan task(s) out of run ${runId}? [y/N] `))) {
    return stop("drops-declined", "not started: the drops were not agreed. With the operator's OK, run start again with --yes-drops; or edit the plan through a PR, or resolve the tasks, and start again.");
  }
  // In yolo the standing grant's atMost limits still apply; its exactly terms (merge, migrations, mint) do not.
  if (verdict.limit) {
    return stop("yolo-limits", `not started: the plan exceeds the project's limits: ${verdict.limit.detail}`);
  }
  const standardBrief = facts.plan.unitBrief === BACKLOG_UNIT_BRIEF;
  if (smoke === null && standardBrief) say("no smoke run: the plan is on the standard backlog unit brief");
  const useSmoke = smoke ?? (standardBrief || yolo.yolo ? false : await ask("Start with a smoke run first (agents do no unit work, two units, a few dollars)? [y/N] "));
  const target = useSmoke ? `${runId}-smoke` : runId;

  const env = { CHAIN_RUNS_DIR: runs, CHAIN_REPO_ROOT: main };
  const args = [path.join(HERE, "run.mjs"), "init", facts.planPath, target];
  if (useSmoke) args.push("--smoke");
  if (program) args.push("--program", program);
  if (firstUnit !== null) args.push("--first-unit", String(firstUnit));
  const kept = verdict.warn.filter((w) => w.code === "in-plan-dependency");
  if (verdict.drop.length || kept.length) {
    const body = path.join(mkdtempSync(path.join(tmpdir(), "chain-start-")), "drops.md");
    const paragraphs = [verdict.drop.length && dropParagraph(verdict.drop), kept.length && inPlanParagraph(kept)].filter(Boolean);
    writeFileSync(body, `${paragraphs.join("\n\n")}\n`);
    args.push("--body-file", body);
  }
  const init = sh("node", args, { cwd: main, env });
  if (init.code !== 0) return stop("init-failed", `run.mjs init ${target} failed: ${lastLine(init.stderr || init.stdout)}`);
  say(`initialised run ${target}${useSmoke ? " (SMOKE)" : ""}`);

  const grant = path.join(runs, target, "authorisation.md");
  if (!existsSync(grant) && facts.authorisation.plan) { copyFileSync(facts.authorisation.plan, grant); say(`authorisation.md: copied from ${facts.authorisation.plan}`); }
  else if (!existsSync(grant) && yolo.yolo) {
    writeFileSync(grant, yoloGrantRecord({ runId: target, planPath: facts.planPath, migrations: yolo.migrations, since: yolo.since }));
    say(`authorisation.md: the yolo grant (migrations up to ${yolo.migrations})`);
  }
  else if (!existsSync(grant) && facts.authorisation.standing) {
    writeFileSync(grant, standingGrantRecord({ runId: target, planPath: facts.planPath, text: readFileSync(facts.authorisation.standing, "utf8") }));
    say(`authorisation.md: the project's standing grant (${STANDING_GRANT}); the plan is inside it`);
  }
  if (!existsSync(grant)) return stop("authorisation-missing", `not started: ${grant} is missing. Record the run's grant there, then start the supervisor (docs/BATCH.md).`);

  const brief = facts.plan.supervisorBrief ?? DEFAULT_BRIEFS.supervisor;
  const prompt = `You are the supervisor of batch run \`${target}\`. Read \`${brief}\` and follow it.`;
  const command = `unset ORBIT_SESSION_ROLE; node --import ${shellQuote(path.join(HERE, '../lib/activation-entry.mjs'))} ${shellQuote(path.join(HERE, '../lib/run-update-freeze-cli.mjs'))} ${shellQuote(`run ${target}`)} claude --model ${shellQuote(supervisorModel)} --permission-mode ${shellQuote(supervisorPermissionMode(yolo))} ${shellQuote(prompt)}`;
  const tab = openTab({ role: "claude", cwd: main, title: `🔵 batch ${target}`, command });
  say(tab.ok ? `supervisor started on ${SUPERVISOR_MODEL} in a new tab (${tab.detail})` : `could not open a tab (${tab.detail}): in ${main}, run\n  ${command}`);
  if (useSmoke) say(`smoke run: once it stops with smoke-complete, start the real run with: orbit chain start ${facts.planPath} ${runId} --no-smoke`);
  return { fired: true, runId: target, smoke: useSmoke, tab };
}

export async function main(argv, opts = {}) {
  const err = opts.err ?? process.stderr;
  const positional = [], flags = { smoke: null, firstUnit: null, yesDrops: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--smoke") flags.smoke = true;
    else if (a === "--no-smoke") flags.smoke = false;
    else if (a === "--yes-drops") flags.yesDrops = true;
    else if (a === "--program") { flags.program = argv[++i]; if (!flags.program) positional.push(null); }
    else if (a === "--first-unit") flags.firstUnit = Number(argv[++i]);
    else if (a.startsWith("--")) positional.push(null);
    else positional.push(a);
  }
  const [planPath, runId] = positional;
  if (positional.length !== 2 || !planPath || !validRunId(runId) || (flags.firstUnit !== null && !(flags.firstUnit >= 1))) {
    err.write("usage: start.mjs <plan> <run-id> [--smoke | --no-smoke] [--first-unit N] [--yes-drops] [--program <id>]\n");
    return 2;
  }
  const r = await startRun({ planPath, runId, ...flags, ...opts });
  return r.fired ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).finally(releaseStartup);
}
