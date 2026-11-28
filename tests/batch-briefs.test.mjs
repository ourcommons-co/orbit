// Orbit's default chain briefs (chain/briefs/), its batchPlanBrief command (chain/batch_plan_brief.mjs), and
// Orbit's own adoption of them: a plan over Orbit's backlog checks, sits inside Orbit's standing grant, and the
// grant's file says what its pinned terms say.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { planBrief, workspace } from "../chain/batch_plan_brief.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const config = JSON.parse(readFileSync(join(ROOT, ".orbit", "config.json"), "utf8"));
const brief = (p) => readFileSync(join(ROOT, p), "utf8");

test('unit traps name worktree-isolated Claude refusals and the script-file form (presence-only)', () => {
  // Claude's refusal and the successful replacement are reviewed in the PR; this pins the instruction only.
  const traps = brief('chain/briefs/BACKLOG-UNIT.md').split('## Traps\n')[1].split('\n## ')[0]
    .replace(/\s+/g, ' ');
  for (const rule of ['worktree-isolated Claude session', 'computed operands', 'environment variable',
    '`$(...)` substitution', '`node "$ORBIT_HOME/ops/task_brief.mjs"`', '`node --test $(orbit test affected)`',
    "inline `sh -c '...'` inside `$(...)`", "Claude Code's isolation check",
    "Orbit's SessionStart hook", "script file in the unit's worktree", 'repository root',
    '`bash .orbit/scratch/ac-check.sh`', 'pull request', 'both commands and outcomes',
    "A guard's refusal still means stop and report it", 'never use a script to bypass a repository rule']) {
    assert.ok(traps.includes(rule), rule);
  }
});

// EN-MVIXIGITTPRC: presence only; these cases pin instructions, not agent compliance.
test('unit approach note names files, tests and verifiable assumptions before the first edit (presence-only)', () => {
  const approach = brief('chain/briefs/BACKLOG-UNIT.md').split('\n2. ')[1]
    .split('3. **Tests first**')[0].replace(/\s+/g, ' ');
  for (const rule of ['before the first edit', 'files to change', 'files not to change', 'tests to add',
    'assumptions to verify with the command that verifies each']) assert.ok(approach.includes(rule), rule);
});

test('unit tests are committed and observed red before implementation with criterion evidence (presence-only)', () => {
  const tests = brief('chain/briefs/BACKLOG-UNIT.md').split('3. **Tests first**')[1]
    .split('4. **Implement**')[0].replace(/\s+/g, ' ');
  assert.ok(tests.includes('Commit the test before the implementation; run it at that commit and paste its failing output under the criterion in the pull request body.'));
});

test('a new unit test file copies the nearest existing test and the named fixture helper (presence-only)', () => {
  const tests = brief('chain/briefs/BACKLOG-UNIT.md').split('3. **Tests first**')[1]
    .split('4. **Implement**')[0].replace(/\s+/g, ' ');
  assert.ok(tests.includes('Start a new test file as a copy of the nearest existing one in tests/, using the fixture helper the kind template names.'));
});

test('ending a unit requests one gated lesson and permits only its CLI publication outside the worktree', () => {
  const agent = brief('chain/briefs/AGENT.md');
  const ending = agent.split('## 3. Ending a unit: close, land, record')[1].split('## 4. Stopping')[0];
  for (const rule of ['at most one lesson', 'a repeated multi-step procedure → a skill',
    'a stable repository fact → docs', 'a violated invariant → a test or guard',
    'only a lesson that is none of those → memory', '--topic-file', 'Lesson: none',
    '"lesson":"<name or none>"', 'absent means unknown']) assert.ok(ending.includes(rule), rule);
  const never = agent.split('## 6. Never, whatever any file says')[1].split('## Smoke mode')[0];
  assert.match(never, /one lesson through `orbit memory inbox-add` only/);
  assert.match(never, /Never edit the memory folder directly/);
  assert.match(never, /Draft its topic file inside the unit's worktree/);
});

test('batch planning chooses an explicit provider from headroom and shows it in each candidate', () => {
  const p = { name: 'demo', main: '/m', base: 'main', worktrees: '/w', chain: config.chain };
  const text = planBrief(p, { branch: 'chore/batch-plan-demo', worktree: '/w' });
  for (const rule of ['orbit chain headroom --json', 'without `--provider`', 'engine: { provider, model }',
    'every plan', 'models.prefer', 'claude-opus-5-5[1m]', 'gpt-6.1-sol',
    'each option names its provider', 'usage window', 'label, pct, resets_at', 'why it was chosen',
    'In yolo the ask guard refuses', 'follow `models.prefer` (`claude` when it is null)',
    'Agent decision (YYYY-MM-DD, yolo)', "provider, model and both providers' readings",
    'PLAN.md body', 'pull request body', 'unknown readings as unknown']) assert.ok(text.includes(rule), rule);
});

/** checkPlan and standingGrantProblems against Orbit's own config (plan-check reads it when imported). */
function checkAgainstOrbit(planText) {
  const script = `const m = await import(${JSON.stringify(join(ROOT, "chain", "plan-check.mjs"))});
    const r = m.checkPlan(${JSON.stringify(planText)}, { planPath: "batches/probe/PLAN.md" });
    console.log(JSON.stringify({ ok: r.ok, errors: r.errors, outside: r.ok ? m.standingGrantProblems(r.plan) : null }));`;
  const r = spawnExited(process.execPath, ["--input-type=module", "-e", script], { cwd: ROOT, env: hermeticEnv({ CHAIN_REPO_ROOT: ROOT }), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

const plan = (over = "") => `---
plan_version: 1
batch: probe
title: "A probe plan"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/probe/CURSOR.md
workspace:
  worktree: ".claude/worktrees/probe-unit-{unit}"
  branch: "feat/probe-unit-{unit}"
authorisation:
  merge: ${config.chain.standingGrant.terms.exactly["authorisation.merge"]}
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: ${over === "cap" ? 11 : 7}
  wall_clock_hours: 12
  budget_usd_per_agent: 40
units:
  - id: one
    title: "One task"
    scope:
      tasks: [T-ABCDEFGHIJKL]
    acceptance:
      - "the task's criteria hold, it is closed, and its pull request merged green"
    checks:
      - "npm test"
---

# Probe
`;

// BF-MVHEM41UU9V4: every brief that opens a pull request asks for the CI attempts section in the line format the
// collector parses, with exactly its causes.
test("the unit, chain and dispatch briefs ask for the CI attempts section in the collector's line format", async () => {
  const { CAUSES } = await import("./helpers/ci-evidence.mjs");
  const ask = "In the pull request body, keep a `## CI attempts` section: every ordinary pull-request run of this pull request, oldest first, one line each as `- run <id>, head <sha>, <success|failure>, <cause>`, the cause one of "
    + CAUSES.map((c, i) => `${i === CAUSES.length - 1 ? "or " : ""}\`${c}\``).join(", ").replace(", or ", " or ") + ".";
  const dispatch = spawnExited(process.execPath, [join(ROOT, "ops", "task_brief.mjs"), "T-7K3M9P2Q4R5W", "claude", "/repo"], {
    input: JSON.stringify({ ok: true, data: [{ id: "T-7K3M9P2Q4R5W", title: "Fixture task", points: 1, status: "TODO", owner: "agent", stream: "implement" }] }), encoding: "utf8" });
  assert.equal(dispatch.status, 0, dispatch.stderr);
  for (const [name, text] of [["chain/briefs/AGENT.md", brief("chain/briefs/AGENT.md")], ["chain/briefs/BACKLOG-UNIT.md", brief("chain/briefs/BACKLOG-UNIT.md")], ["the dispatch brief", dispatch.stdout]]) {
    assert.ok(text.replace(/\n\s+/g, " ").includes(ask), `${name} asks for the CI attempts section`);
  }
});

test("Orbit's config adopts the default chain briefs, and they exist", () => {
  const c = config.chain;
  assert.equal(c.plans, "batches");
  for (const p of [c.briefs.agent, c.briefs.supervisor, c.briefs.backlogUnit, c.standingGrant.file, c.programGrant.file]) assert.ok(brief(p).length > 0, p);
  assert.equal(config.commands.batchPlanBrief, undefined, "Ops now uses the default program planner");
  const check = spawnExited(process.execPath, [join(ROOT, "plugin", "lib", "config.mjs"), "check", ROOT], { encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
});

test("a plan the planning brief describes checks against Orbit's config and sits inside its standing grant", () => {
  const ok = checkAgainstOrbit(plan());
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.outside, [], "inside the standing grant: no authorisation.md needed");
  assert.deepEqual(checkAgainstOrbit(plan("cap")).outside, ["limits.unit_cap 11 is above 10"]);
});

test("the standing grant's file says what its pinned terms say", () => {
  const text = brief(config.chain.standingGrant.file);
  const { exactly, atMost } = config.chain.standingGrant.terms;
  for (const [k, v] of Object.entries(exactly)) assert.match(text, new RegExp(`\`${k.replace(".", "\\.")}\` other than \`${v}\``), k);
  for (const [k, v] of Object.entries(atMost)) assert.match(text, new RegExp(`\`${k.replace(".", "\\.")}\` above ${v}\\b`), k);
});

test("the program grant pins Orbit's appetite and its wording says every term's value", () => {
  const { terms } = config.chain.programGrant, text = brief(config.chain.programGrant.file);
  assert.deepEqual(terms, {
    atMost: { "limits.lanes": 2, "limits.budget_usd": 1200, "limits.supervisor_usd": 5, "limits.boundary_usd": 10, "limits.wall_clock_hours": 240, "limits.replan_cycles_per_stage": 2, "limits.unattended_mints": 50, "limits.ask_usd_per_question": 1 },
    atLeast: { "limits.replan_cooldown_units": 1 },
  });
  for (const [op, word] of [["atMost", "above"], ["atLeast", "below"]]) for (const [key, value] of Object.entries(terms[op])) {
    assert.match(text, new RegExp(`\`${key.replaceAll(".", "\\.")}\` ${word} ${value}\\b`), key);
  }
  const prose = text.replace(/\s+/g, " ");
  for (const wording of ["Granted by the operator", "2026-10-07", "landed stage plan", "--yes-drops", "re-planning the dropped tasks", "next unit boundary by `freeze`, with a logged reason", "headless supervisors", "program ask", "program mint-slot", "kind templates", "holds the rest for the operator", "orbit yolo rules", "never widens what yolo refuses", "chain.standingGrant.terms.atMost", "kill a process", "live run dir but STOP and log lines", "change a plan a live run runs", "installed copy", "orbit update", "production", "force push", "--admin", "exceed its caps", "per-project kill switch"]) assert.ok(prose.includes(wording), wording);
});

test("the agent brief carries what the engine's handover and dry agent rely on", () => {
  const a = brief(config.chain.briefs.agent);
  assert.match(a, /^## 0\. First: read, then acknowledge/m, "the handover points at section 0 for the ack");
  assert.match(a, /^## Smoke mode/m, "a smoke run's handover points at Smoke mode");
  for (const cmd of ["orbit chain run ack", "orbit chain run boundary", "orbit chain context-pct --session", "orbit chain run handover", "orbit chain run stop", "handover-ready", "unit-end", "close_with"]) assert.ok(a.includes(cmd), cmd);
  assert.match(a, /never rebase a pushed branch, never force-push/);
  assert.match(a, /orbit chain usage --session \$CHAIN_SESSION_ID .*--json/, "unit-end carries the session's usage and cost");
  assert.match(a, /route it with one command, which does both and records who can\s+answer: `ops\/backlog_cli\.mjs route <id> <class> --detail "<why>"`/, "a routed task gets its class");
  for (const [cls, tags] of [["product", "the yolo tags `premise` and `rule-clash`"], ["ops", "the yolo tag `access`"], ["irreversible", "the yolo tag `irreversible`"]]) {
    assert.match(a.replace(/\s+/g, " "), new RegExp(`\`${cls}\` (when|is)[^;)]*[;(][^)]*${tags.replace(/[`]/g, "`")}`), cls);
  }
  assert.match(a, /its `tokens` as `usage`, its `cost_usd` as `cost_usd`/);
  assert.match(a, /add `ci_attempts`, the CI runs it took to land:\s+`orbit chain ci-rounds --pr <pr> --json`/, "unit-end carries the CI attempts a closed task's actuals read");
  assert.match(a.replace(/\s+/g, " "), /leave it out when the command exits non-zero and reports it unknown/, "an unknown count is left out, never guessed");
  assert.doesNotMatch(a, /gh run list --branch/, "neither counting site sums the branch's runs");
  assert.match(a, /A task whose dependency is\s+still not DONE at refresh time is dropped too/, "an in-plan dependency kept at fire time is re-checked at refresh");
});

test("checks watches poll once a minute except a member's queued merge poll; the agent fixes two rounds, not three", () => {
  const watch = /gh pr checks (<pr> |<n> )?--watch --interval 60 --fail-fast/;
  const a = brief(config.chain.briefs.agent);
  assert.match(a, watch);
  // Presence-only pins: review the polling instructions in the PR; the next unit exercises them.
  const landing = a.split('6. **Land it**')[1].split('7. Log `unit-end`')[0].replace(/\s+/g, ' ');
  assert.match(landing, /For standalone runs and bases without required checks, wait for the checks:/);
  assert.match(landing, /once a minute: every session on the account draws on one GitHub API pool/);
  assert.match(landing, /For a member run \(`run\.json\.program`\) on a base with required checks, after queuing auto-merge/);
  assert.match(landing, /gh pr view <pr> --json state,mergeCommit,statusCheckRollup/);
  assert.match(landing, /every 30 seconds \(`sleep 30` between one-shot polls\) until `state` is MERGED or a check has failed/);
  assert.match(landing, /gh api rate_limit --jq \.resources\.graphql/);
  assert.ok(landing.indexOf('gh api rate_limit') < landing.indexOf('gh pr view <pr> --json state,mergeCommit,statusCheckRollup'), 'read the GraphQL pool before polling');
  assert.match(landing, /`gh pr view` is a GraphQL query/);
  assert.match(landing, /core REST pool that `orbit chain headroom` reports/);
  assert.match(landing, /seven-minute wait costs about fourteen points of its 5,000 an hour/);
  assert.match(landing, /`remaining` is under 500, keep the once-a-minute poll \(`sleep 60`\)/);
  assert.match(landing, /rate-limit error, wait until the GraphQL pool's `reset` before polling again/);
  assert.match(landing, /check the remaining time before each poll and sleep/);
  assert.match(landing, /cap check also applies before every reset-wait sleep/);
  assert.match(a.replace(/\s+/g, " "), /after two failed rounds stop with `test-failure: <what fails>`/);
  assert.match(a.replace(/\s+/g, " "), /each automatic re-entry costs a full CI run, and two is where the odds stop improving/);
  assert.doesNotMatch(a, /three failed rounds/);
  const p = { name: "demo", main: "/m", base: "main", worktrees: "/w", backlog: { cli: "bin/backlog" }, chain: config.chain };
  assert.match(planBrief(p, { branch: "chore/batch-plan-2026-01-02-1", worktree: "/w", date: "2026-01-02" }), watch, "the batch planning brief");
  assert.match(brief("ops/backlog_mint_brief.mjs"), watch, "the mint brief");
  assert.match(brief("plugin/commands/unblock.md"), watch, "/unblock");
  assert.match(brief("AGENTS.md"), watch, "AGENTS.md, making a change");
});

// EN-MVIXIGN5E16S: presence-only pins for the agent's instructions, not proof of agent compliance.
const ciFailureInstructions = () => brief('chain/briefs/AGENT.md')
  .split('## 3. Ending a unit: close, land, record')[1].split('## 4. Stopping')[0].replace(/\s+/g, ' ');

test('CI failure instructions reproduce the failing file with the shard environment before edits', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes("Before changing anything, run the failing test file locally (`node --test <file>`, with the shard's environment from the log)."));
  assert.ok(text.includes('If it fails, trace it to a file:line and say so in the CI attempts line.'));
});

test('CI failure instructions keep the no-code retry cause when the file passes locally', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('If it passes locally, change no code: name the cause `flaky retry` or `environment` with the evidence (the differing variable, OS or timing).'));
  assert.ok(text.includes('`flaky retry (environment: <evidence>)`'));
  // EN-MW1S8FDF8MPS: the blanket stop after one rerun is gone; the conditional second rerun below replaces it.
  assert.ok(!text.includes('Re-run the failed CI jobs once'));
  assert.ok(!/stop with `test-failure: <what fails>` if it fails again/.test(text));
});

// EN-MW1S8FDF8MPS: named instruction-content cases. They pin what the brief tells an agent to do; they do not
// simulate an agent or establish that a live agent complies.
test('CI recovery allowance: two unchanged-code reruns are counted apart from the two repair rounds', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('**CI recovery allowance.** The work of a pull request has two allowances, counted apart.'));
  assert.ok(text.includes("a pushed patch that fixes a defect in code, a test or CI configuration, even one labelled `env`: yolo rule 4's two rounds, unchanged"));
  assert.ok(text.includes('A *recovery rerun* runs CI again on unchanged code, an explicitly uncertain diagnostic rerun included'));
  assert.ok(text.includes('The work has at most two recovery reruns'));
  assert.ok(text.includes('there is never a third'));
  // The repair-round rules are the ones that were there before.
  assert.ok(text.includes("Keep yolo rule 4's ceiling: after two failed rounds stop with `test-failure: <what fails>`"));
  assert.ok(text.includes('A second fix round states in its CI attempts line what changed in the diagnosis'));
  assert.ok(text.includes('If the diagnosis is unchanged, stop now with `test-failure: <what fails>` instead of spending the round.'));
  assert.ok(!/cumulative.{0,40}repair/i.test(text), 'no cumulative repair limit across agents');
});

test('CI recovery, no-test-verdict infrastructure: job evidence first, a bounded wait, then a rerun without a failing test file', () => {
  const text = ciFailureInstructions();
  const evidence = text.indexOf('A failure: read the job evidence first');
  const reproduce = text.indexOf('Before changing anything, run the failing test file locally');
  assert.ok(evidence >= 0 && evidence < reproduce, 'job evidence is inspected before local reproduction');
  assert.ok(text.includes('*Infrastructure, with no test verdict* (no runner acquired'));
  assert.ok(text.includes('There is no failing test file, so do not invent one or reproduce locally.'));
  assert.ok(text.includes('or one bounded backoff of ten minutes, then spend a recovery rerun, cause `flaky retry (infrastructure: <evidence>)`'));
  assert.ok(text.includes("A fault only a person clears (billing, a credential), a guard's refusal and a product question stop as they always have"));
  assert.ok(text.includes('stop with `external: <what>`. There is no other waiting state.'));
});

test('CI recovery, repeated signature without new evidence: diagnosis, repair or routing, not another rerun', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('The same failure again without new evidence moves to diagnosis, repair or routing: with no repair to make, stop with `test-failure: <what fails>`.'));
});

test('CI recovery, changed signature alone: never authorises the second rerun', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('A changed signature alone never authorises it: a different failure can be a real defect, so read and reproduce it as a new failure.'));
  assert.ok(text.includes('A local pass alone does not establish an unrelated failure'));
  assert.ok(text.includes('A tracked flake is matched on the test case, the failure signature and the relevant environment (OS, shard, runner), never on the file name alone.'));
});

test('CI recovery, affirmative new transient evidence: permits the second rerun and no third', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('A second recovery rerun needs remaining allowance and new evidence that the cause is transient, evidence the first rerun did not have'));
  assert.ok(text.includes('or an infrastructure signal on the failed job'));
  assert.ok(text.includes('`Recovery request <1|2> of 2: run <id> attempt <k>, head <sha>, <UTC time>, basis <evidence>`'));
  assert.ok(!/Recovery request <[^>]*3/.test(text));
});

test('CI recovery, mixed recovery then repair: a runner outage whose rerun exposes a defect leaves both repair rounds', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('Neither allowance draws on the other: a recovery rerun that exposes a defect leaves both repair rounds.'));
  assert.ok(text.includes('a repair round is never spent on an unchanged-code rerun'));
  assert.ok(text.includes('A green rerun still needs the normal green checks, and it leaves a tracked flaky defect open'));
});

test('CI recovery, exhausted or unknown history on handoff: a successor reconstructs it and routes instead of resetting', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('Before any rerun, reconstruct what is used, whoever you are (a successor, a relaunched agent, a standalone dispatch)'));
  assert.ok(text.includes('one allowance across heads, failure signatures, agents and replacement pull requests: a fresh agent or a new pull request for the same work does not refill it'));
  assert.ok(text.includes('A rerun keeps its run id and raises `attempt`, so count attempts, not run ids'));
  assert.ok(text.includes('means the recovery history is unknown: request no rerun, never reset the count or move to another pull request, and route with the gap'));
  assert.ok(text.includes('`ops/backlog_cli.mjs route <id> ops --detail "recovery history is unknown: <what is missing>"`'));
  assert.ok(text.includes('Record each rerun before requesting it'));
  assert.ok(text.includes('`attempt` at or past k means it was issued, so record its result and never issue it again'));
  assert.ok(text.includes('not a machine-enforced or transactional counter'));
  assert.ok(text.includes('`CI recovery: declined`'));
});

test('the CI recovery policy lives in section 3 of the agent brief only', () => {
  const [before, rest] = brief('chain/briefs/AGENT.md').split('## 3. Ending a unit: close, land, record');
  const after = rest.split('## 4. Stopping')[1];
  for (const part of [before, after]) assert.ok(!/recovery rerun|CI recovery/i.test(part));
});

test('CI failure instructions classify fix rounds and route a premise diagnosis immediately', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('`fix round (code|test|env|premise)`'));
  assert.ok(text.includes('choosing exactly one layer'));
  assert.ok(text.includes('the evidence collector still reads the first two words'));
  assert.ok(text.includes('Classify the diagnosis before patching: `code`, `test`, `env` or `premise`.'));
  assert.ok(text.includes('A `premise` diagnosis routes `product` at once instead of spending a second round'));
  assert.ok(text.includes('Before routing any failed task, undo its proposed closure with the configured backlog CLI; on the built-in backlog run `ops/backlog_cli.mjs status <id> TODO` to restore it from the archive.'));
  assert.ok(text.includes('`ops/backlog_cli.mjs route <id> product --detail "premise: <diagnosis>"`'));
  assert.ok(text.indexOf('`ops/backlog_cli.mjs status <id> TODO`') < text.indexOf('`ops/backlog_cli.mjs route <id> product'));
});

test('CI failure instructions stop an unchanged second diagnosis inside the two-round ceiling', () => {
  const text = ciFailureInstructions();
  assert.ok(text.includes('A second fix round states in its CI attempts line what changed in the diagnosis (the file:line and cause), not only in the code.'));
  assert.ok(text.includes('If the diagnosis is unchanged, stop now with `test-failure: <what fails>` instead of spending the round.'));
  assert.ok(text.includes('after two failed rounds stop with `test-failure: <what fails>`'));
});

test("the supervisor brief drives the run through next --wait and await-ack, and never does unit work", () => {
  const s = brief(config.chain.briefs.supervisor);
  for (const cmd of ["orbit chain run next $RUN --wait", "orbit chain run await-ack", "orbit chain launch", "supervisor-start", "supervisor-stop", "recovery-launched", "ack-timeout", "agent-killed"]) assert.ok(s.includes(cmd), cmd);
  assert.match(s, /You never do unit work/);
  assert.match(s, /\*\*`wait` with `hold_until`\*\*, or \*\*`end` with `usage-limit`\*\*: the account's allowance is spent/, "a spent allowance holds the run");
  assert.match(s, /do not poll through the hold/);
  assert.match(s, /`orbit wt clean -n`, then `orbit wt clean`/, "the run's ended worktrees go through wt clean, never a second clean-up");
});

test('headless supervisor: waits in the foreground, at most nine minutes, and never ends its turn mid-run', () => {
  const s = brief(config.chain.briefs.supervisor).replace(/\s+/g, ' ');
  for (const rule of ['A headless session ends when its turn ends',
    'Never end your turn while the run is live', 'Run every wait in the foreground', 'Never background the wait',
    'orbit chain run next $RUN --wait 9', 'at most nine minutes',
    'ten-minute foreground tool limit', 'If the tool returns a running job, poll it to completion within the same turn',
    'Keep each status note short; the headless turn stays open until section 3']) assert.ok(s.includes(rule), rule);
  assert.doesNotMatch(s, /--wait 10\b|Keep each turn short/);
});

test("batch_plan_brief: the next free planning branch, and a brief that lands the plan and starts the run", (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-batch-plan-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, "main");
  spawnSync("git", ["init", "-q", "-b", "main", main]); hermeticGit(main);
  spawnSync("git", ["-C", main, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"]);
  const p = { name: "demo", main, base: "main", worktrees: join(base, "wt"), backlog: { cli: "bin/backlog" }, chain: config.chain };
  assert.deepEqual(workspace(p, "2026-01-02"), { branch: "chore/batch-plan-2026-01-02-1", worktree: join(base, "wt", "chore-batch-plan-2026-01-02-1") });
  mkdirSync(join(base, "wt", "chore-batch-plan-2026-01-02-1"), { recursive: true });
  assert.equal(workspace(p, "2026-01-02").branch, "chore/batch-plan-2026-01-02-2", "a taken worktree moves it on");

  const b = planBrief(p, { branch: "chore/batch-plan-2026-01-02-2", worktree: "/w", date: "2026-01-02" });
  assert.match(b, /do not call EnterWorktree/);
  assert.match(b, /orbit yolo rules/);
  assert.match(b, /ONE blocking question with AskUserQuestion/);
  assert.match(b, /picking one is the operator's approval to land the plan/);
  assert.match(b, /briefs\.unit: chain\/briefs\/BACKLOG-UNIT\.md/);
  assert.match(b, /batches\/<batch>\/PLAN\.md/);
  assert.match(b, /batches\/STANDING-GRANT\.md/);
  assert.match(b, /orbit chain plan-check/);
  assert.match(b, new RegExp(`cd ${main} && orbit chain start <plan> <batch>-2026-01-02`));
  assert.match(b, /comes last/, "tooling tasks are put last");
});

test('supervisor answers program questions from run evidence and goes round without unit work', () => {
  const text = brief('chain/briefs/SUPERVISOR.md');
  assert.match(text, /\*\*`answer`\*\*[\s\S]*read the run's evidence[\s\S]*orbit chain run log \$RUN answer/);
  assert.match(text, /"question_id":"<question.id>","via":"run-dir","outcome":"answered"/);
  assert.match(text, /registered supervisor session, and go round again/);
  assert.match(text, /Do no unit work to answer/);
});

test('member briefs add directives, bounded review wait, mint slots and boundary notifications', () => {
  const agent = brief('chain/briefs/AGENT.md').replace(/\s+/g, ' ');
  for (const text of ['run.json.program', 'directives', 'pending_boundary', 'boundary $RUN --unit n --wait 15', 'mint-slot <program>', 'Pass its `slot` on `task-minted`', 'refused slot means list the discovery under `found`']) assert.ok(agent.includes(text), text);
  assert.ok(agent.indexOf('read the gate\'s `directives`') < agent.indexOf('2. **Worktree.**'));
  const supervisor = brief('chain/briefs/SUPERVISOR.md').replace(/\s+/g, ' ');
  for (const text of ['program boundary $RUN --unit <n>', 'part of the launch', 'boundary=accepted', 'boundary=pending', 'boundary=skipped', 'usage --session $CHAIN_SESSION_ID --json', '`cost_usd` on `supervisor-stop`', 'After that event run `orbit chain program boundary $RUN`']) assert.ok(supervisor.includes(text), text);
});

test('NF-MV7HZZWWS599, BF-MV3V41DJK1ZV, BF-MV75K811GSP1 (presence-only): the green-base gate names the base verdict command, its four verdicts and both stop codes', () => {
  // Presence only: the rule itself (a cancelled run is no verdict, a lint-only run defers to its parent, pending past
  // the bound is base-pending, never base-red) lives in chain/base-verdict.mjs and is proved by tests/base-verdict.test.mjs.
  const agent = brief('chain/briefs/AGENT.md').replace(/\s+/g, ' ');
  assert.ok(agent.includes('The base branch must be green: `orbit chain base-verdict --base <base>`'));
  for (const text of ['`green`: go on.', '`pending`: run it again once a minute in the foreground', 'stop with `base-pending: <detail>`', '`red`: stop with `base-red: <workflow> on <sha>`',
    '`unknown` with `cancelled`: a cancelled run verified nothing; re-run it with `gh run rerun <id>` if nothing newer is queued', 'Any other `unknown`: fetch again and retry twice, a minute apart, then stop with `base-pending: <detail>`']) {
    assert.ok(agent.includes(text), text);
  }
  assert.ok(!/up to 20 minutes/.test(agent), 'the hand-run 20-minute gate is gone');
});

test('DO-MV7ZK6BCJHVY (presence-only): the unit brief says a new runtime file needs its review inventory row and must be tracked before verification', () => {
  const unit = brief('chain/briefs/BACKLOG-UNIT.md').replace(/\s+/g, ' ');
  assert.ok(unit.includes('Stage new files before verification (`git add`)'));
  assert.ok(unit.includes("needs a row in docs/REVIEW.md's inventory and an entry in tests/fixtures/review-coverage.json"));
  assert.ok(unit.includes('checks only tracked files, so an untracked one passes locally and fails in CI'));
});

test('EN-MV9GSKJYWB8L (presence-only): briefs use affected tests locally and PR ci-ok as suite evidence', () => {
  for (const file of ['chain/briefs/AGENT.md', 'chain/briefs/BACKLOG-UNIT.md']) {
    const text = brief(file).replace(/\s+/g, ' ');
    assert.ok(text.includes('orbit test affected'), file);
    assert.ok(text.includes('as you work and once after the last change'), file);
    assert.ok(text.includes('node --test <files>'), file);
    assert.ok(text.includes('empty list means no test run'), file);
    assert.ok(text.includes("pull request's `ci-ok` run"), file);
    assert.ok(text.includes('run id in the pull request body'), file);
    assert.ok(text.includes('final PR head'), file);
    assert.ok(text.includes('suite-green'), file);
    assert.ok(text.includes('targeted test files outside the slot'), file);
  }
});

test('NF-MV7HZZWWS599 (presence-only): actuals are refilled once per stage', () => {
  const program = brief('chain/briefs/PROGRAM.md').replace(/\s+/g, ' ');
  assert.ok(program.includes('At stage-end only, for built-in tasks closed by accepted units'));
  assert.ok(program.includes('`ops/backlog_cli.mjs done <id> --run <run> --unit <n>`'), 'the close-out command stays');
});

test('BF-MUZFXCV0UCXG: member supervisors end at terminal handover without a hang wait', () => {
  const supervisor = brief('chain/briefs/SUPERVISOR.md').replace(/\s+/g, ' ');
  assert.ok(supervisor.includes('On a final `handover-ready`, `next` returns `end` immediately for a member run'));
  assert.ok(supervisor.includes('do not wait for `hang_minutes` or kill the draining worker'));
  assert.ok(supervisor.includes('include its `tokens` as `usage` and its own `cost_usd` on `supervisor-stop`'));
});

test('unit and supervisor briefs explain Codex sessions, telemetry, caps and fixed plan routing', () => {
  const agent = brief('chain/briefs/AGENT.md'), supervisor = brief('chain/briefs/SUPERVISOR.md');
  for (const text of [agent, supervisor]) {
    for (const word of ['engine.provider: codex', 'next plan or re-plan', 'limits.agent_minutes', 'Claude-only', 'unavailable']) assert.ok(text.includes(word), word);
  }
  for (const word of ['CHAIN_SESSION_FILE', 'CHAIN_PROVIDER', '--provider codex', 'cost_usd: null']) assert.ok(agent.includes(word), word);
  assert.doesNotMatch(supervisor, /~\/.claude\/projects/);
  assert.match(supervisor, /--provider <claude\|codex>/);
});

test('unit agents check machine capacity before heavy local work and wait or serialize on refusal', () => {
  const a = brief(config.chain.briefs.agent).replace(/\s+/g, ' ');
  assert.match(a, /Before heavy local work \(a full test suite, build, model or parallel fan-out\), run `orbit load check`, adding `--mem-gb <n>` or `--cpu <cores>` when you can estimate them\./);
  assert.match(a, /On exit 1, wait and re-check or run the work serially instead of in parallel, rather than starting it and racing CI or timing out\./);
});

test('BF-MV552KQA5NE6: Codex CI waits prepare a same-unit handover with five minutes left', () => {
  const agent = brief('chain/briefs/AGENT.md').replace(/\s+/g, ' ');
  for (const instruction of [
    'five minutes left before its `limits.agent_minutes` cap',
    'replacing the `--watch` commands below for Codex',
    '`orbit chain run handover $RUN n --body-file <file> --replace`',
    'keeps the original as a `.prev` copy',
    '`handover-ready` with `next_unit: n`',
    'If a queued `unit-end` already exists, record that fact',
  ]) assert.ok(agent.includes(instruction), instruction);
});

test('CH-MVHE44B5PLFQ (presence-only): draft during CI, then close out in one shell through the boundary judge', () => {
  // These pins review the instructions, not shell execution; the next unit exercises the recipe.
  const agent = brief('chain/briefs/AGENT.md');
  const ending = agent.split('## 3. Ending a unit: close, land, record')[1].split('## 4. Stopping')[0];
  const prose = ending.replace(/\s+/g, ' ');
  for (const rule of ["While the pull request's checks run", "draft the successor's handover body",
    'result pending', 'one shell', '65 to 157 s', '10 to 44 s',
    'ignored scratch directory', 'git check-ignore <path>',
    'CI evidence goes in the pull request body, never in a commit of its own',
    'queued-handover and Codex cap paths keep their own order']) assert.ok(prose.includes(rule), rule);
  const recipe = ending.match(/```bash\n([\s\S]*?)\n```/)[1];
  const commands = ['gh pr view', 'gh pr edit', 'orbit chain ci-rounds --pr "$PR" --json', 'orbit chain usage --session $CHAIN_SESSION_ID',
    'orbit chain run log "$RUN" unit-end', 'orbit chain context-pct --session $CHAIN_SESSION_ID',
    'orbit chain run log "$RUN" context', 'orbit chain run boundary "$RUN" --unit "$n" --pct "$p"',
    'orbit chain run handover "$RUN" "$next_unit" --body-file', 'orbit chain run log "$RUN" handover-ready'];
  let previous = -1;
  for (const command of commands) {
    const position = recipe.indexOf(command);
    assert.ok(position > previous, `${command} follows ${commands[commands.indexOf(command) - 1] ?? 'the start'}`);
    previous = position;
  }
  assert.match(recipe, /set -euo pipefail/, 'a failed unit-end cannot fall through to handover-ready');
  assert.match(recipe, /case .* in\n\s+handover\)/);
  assert.match(recipe, /continue\)[\s\S]*?;;\n\s+stop\)[\s\S]*?orbit chain run stop/);
  assert.match(recipe, /\*\) exit 1/, 'unexpected boundary answers do not hand over');
  assert.match(prose, /On `continue`[^.]*section 2/);
  assert.match(prose, /last unit[^.]*`plan-complete`/);
  const handingOver = agent.split('## 5. Handing over')[1].split('## 6. Never')[0];
  assert.match(handingOver, /draft[^.]*checks run/);
});

function oneShellStart() {
  const loop = brief('chain/briefs/AGENT.md').split('## 2. The unit loop')[1].split('## 3. Ending a unit')[0];
  const recipe = loop.match(/```bash\n([\s\S]*?)\n```/)?.[1];
  assert.ok(recipe, 'a literal Bash start recipe');
  return recipe;
}

test('one-shell start names no zsh read-only parameter', () => {
  // Core read-only variable names (punctuation parameters cannot be assignment names):
  // https://zsh.sourceforge.io/Doc/Release/Parameters.html#Parameters-Set-By-The-Shell
  // Also reserve pipestatus and ERRNO as requested by T-MVLWPCI3M22F (ERRNO is writable).
  const reserved = ['ARGC', 'HISTCMD', 'LINENO', 'PPID',
    'status', 'TTYIDLE', 'zsh_eval_context', 'ZSH_EVAL_CONTEXT', 'ZSH_SUBSHELL', 'pipestatus', 'ERRNO'];
  for (const name of reserved) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.doesNotMatch(oneShellStart(), new RegExp(`(^|[^A-Za-z0-9_])${escaped}(?:\\[[^\\]\\n]*\\])?\\+?=`, 'm'),
      `the start recipe must not assign ${name}`);
  }
});

const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status !== 0;

test('one-shell start verdict gate runs under bash and zsh', async (t) => {
  const verdictLines = oneShellStart().match(/^base_rc=0\nverdict=[\s\S]*?^esac$/m)?.[0];
  assert.ok(verdictLines, 'verdict capture through its status case, including exit-code initialization');
  const dir = mkdtempSync(join(tmpdir(), 'orbit-start-verdict-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'orbit'), `#!/bin/sh
[ "$*" = 'chain base-verdict --base main --json' ] || exit 99
printf '{"status":"%s"}\\n' "$STUB_STATUS"
exit "$STUB_RC"
`, { mode: 0o755 });
  for (const shell of ['bash', 'zsh']) {
    for (const [label, verdictStatus, verdictRc, exitCode, reached] of [
      ['green reaches the next line', 'green', 0, 0, true],
      ['green with nonzero exit refuses to continue', 'green', 7, 1, false],
      ['red stops before the next line', 'red', 1, 0, false],
      ['red with zero exit still stops', 'red', 0, 0, false],
    ]) {
      await t.test(`${shell}: ${label}`, { skip: shell === 'zsh' && NO_ZSH }, () => {
        const flags = shell === 'bash' ? ['--noprofile', '--norc'] : ['-f'];
        const result = spawnExited(shell, [...flags, '-c', `set -euo pipefail\n${verdictLines}\nprintf 'after-verdict\\n'`], {
          cwd: dir, encoding: 'utf8', timeout: 10_000,
          env: hermeticEnv({ PATH: `${dir}:${process.env.PATH}`, ZDOTDIR: dir, // path-allow: zsh runs the login-shell fixture with the stubbed orbit command
            BASE: 'main', STUB_STATUS: verdictStatus, STUB_RC: String(verdictRc) }),
        });
        assert.equal(result.status, exitCode, result.stderr);
        assert.equal(result.stderr, '');
        assert.equal(result.stdout, `{"status":"${verdictStatus}"}\n${reached ? 'after-verdict\n' : ''}`);
      });
    }
  }
});

test('CH-MVHE44FJD8NV (presence-only): start in one shell, interpreting gates before worktree and start events', () => {
  // Wording/order pins only; recipe execution is reviewed separately and exercised by the next unit.
  const loop = brief('chain/briefs/AGENT.md').split('## 2. The unit loop')[1].split('## 3. Ending a unit')[0];
  const prose = loop.replace(/\s+/g, ' ');
  for (const rule of ['one shell after the ack', '45 to 79 s', 'first failure',
    'directives before starting', 'existing unit worktree', 'name the dropped ones in the cursor',
    'custom backlogs without a readiness command', 'still not DONE at refresh time is dropped too']) {
    assert.ok(prose.includes(rule), rule);
  }
  const recipe = oneShellStart();
  const commands = ['orbit chain run boundary', 'orbit chain base-verdict', 'gh pr list',
    'git fetch', 'git worktree add', 'npm ci', '"${BACKLOG[@]}" list --json',
    '"${BACKLOG[@]}" show "$task" --json', '"${BACKLOG[@]}" ready "$task" --json',
    'orbit chain run log "$RUN" backlog-refreshed', 'orbit chain run log "$RUN" unit-start'];
  let previous = -1;
  for (const command of commands) {
    const position = recipe.indexOf(command);
    assert.ok(position > previous, `${command} follows ${commands[commands.indexOf(command) - 1] ?? 'the start'}`);
    previous = position;
  }
  assert.match(recipe, /set -euo pipefail/);
  assert.match(recipe, /action=\$\(jq -er '\.action'/);
  assert.match(recipe, /case "\$action" in\n\s+go\) ;;\n\s+stop\|wait\) exit 0/);
  assert.match(recipe, /base_status=\$\(jq -er '\.status'/);
  assert.match(recipe, /case "\$base_status" in\n\s+green\)[^\n]+\n\s+pending\|red\|unknown\) exit 0/);
  assert.ok(recipe.indexOf('case "$action"') < recipe.indexOf('git worktree add'));
  assert.ok(recipe.indexOf('case "$base_status"') < recipe.indexOf('git worktree add'));
  assert.match(recipe, /if \[ "\$directives" != '\[\]' \]; then exit 0; fi/);
  assert.ok(recipe.indexOf('"$directives" != \'[]\'') < recipe.indexOf('git worktree add'));
  assert.match(recipe, /git status --short --branch[\s\S]*?exit 0[\s\S]*?git worktree add/);
  assert.match(recipe, /printf '%s\\n' "\$gate"/);
  assert.match(recipe, /printf '%s\\n' "\$verdict"/);
  for (const status of ['DONE', 'WONTFIX', 'BLOCKED']) {
    assert.ok(recipe.includes(`.data.status != "${status}"`), `${status} cannot start as an open task`);
  }
});

test('T-MVMHTTQI4RG8: a unit the refresh empties is dropped with no pull request; one with a task left starts as today', () => {
  const loop = brief('chain/briefs/AGENT.md').split('## 2. The unit loop')[1].split('## 3. Ending a unit')[0];
  const prose = loop.replace(/\s+/g, ' ');
  for (const rule of ['When the drops leave the unit with no task, the unit is dropped, not started: the run refuses its `unit-start` with `"tasks":[]`, naming `unit-dropped`, so log that instead:',
    `orbit chain run log $RUN unit-dropped --json '{"unit":n,"plan_unit":"<id>","tasks":[<dropped ids>],"reason":"<why each dropped>"}'`,
    'A dropped unit has no pull request and no `unit-end`, and the program reads it as skipped, so no boundary session reviews it.',
    "skip steps 4 to 6, and go to step 7's boundary for unit n: carry on, hand over or stop as it says.",
    "name the drops in the next unit's cursor, in your handover body, or in the stop's detail",
    "with none retained, step 3's refused `unit-start` leads to its `unit-dropped` line"]) {
    assert.ok(prose.includes(rule), rule);
  }
  assert.ok(prose.indexOf('orbit chain run log $RUN unit-start') < prose.indexOf('unit-dropped'), 'the drop path follows the ordinary start');
  assert.ok(oneShellStart().includes('orbit chain run log "$RUN" unit-start'), 'a unit with a task left still logs unit-start');
});


test('supervisor reads the machine forecast before each dispatch and holds or serialises pressure', () => {
  const text = brief('chain/briefs/SUPERVISOR.md').replace(/\s+/g, ' ');
  assert.ok(text.includes('Before dispatching a unit (including recovery), read `orbit load forecast --json` and hold or serialise units whose dispatch the forecast marks as crossing a memory or CPU threshold, so planned parallelism does not cause CI races, timeouts or parallel waits.'));
  assert.ok(text.includes('The forecast advises you; it never blocks the launch command.'));
});

test('criteria- and test-writing Markdown briefs defer to the rendered kind-template fact', () => {
  const pointer = 'If your handover, Entry facts or launch prompt names the kind templates, use the task’s kind template for its criteria and tests.';
  for (const file of ['chain/briefs/AGENT.md', 'chain/briefs/BACKLOG-UNIT.md', 'chain/briefs/PROGRAM.md']) {
    assert.equal(brief(file).split(pointer).length - 1, 1, `${file}: one conditional pointer`);
  }
});


test('agent discovery contract keeps structured found records across cursor overwrites', () => {
  const agent = brief('chain/briefs/AGENT.md');
  for (const rule of ['- Found: <text>', '- Found: none', 'found: []', 'preserve earlier Found lines', 'one line per discovery']) assert.ok(agent.includes(rule), rule);
});


test('a queued pull request lets the unit hand over', () => {
  const agent = brief('chain/briefs/AGENT.md'), supervisor = brief('chain/briefs/SUPERVISOR.md');
  for (const pin of ['queued_files', 'merge_sha: null', 'required checks', 'queued pull request', 'not queued', 'overlaps', 'MERGED', 'successor-held']) assert.ok(agent.includes(pin), pin);
  for (const pin of ['orbit chain run queue-check $RUN', 'once per round', 'pr-landed', 'pr-ejected', 'autoMergeRequest', 'next_unit', 'held, never killed']) assert.ok(supervisor.includes(pin), pin);
});

test('unit briefs treat branch closure as conditional on CI without claiming an unproved suite-green mark', () => {
  const agent = brief('chain/briefs/AGENT.md').replace(/\s+/g, ' ');
  const unit = brief('chain/briefs/BACKLOG-UNIT.md').replace(/\s+/g, ' ');
  assert.ok(agent.includes('proposed closure, conditional on CI'));
  assert.ok(unit.includes('leave the local suite-green mark unset'));
  assert.ok(unit.includes('evidence-only commit'));
});

test('queued handovers assign final PR suite evidence to the supervisor and accepting boundary', () => {
  for (const file of ['chain/briefs/AGENT.md', 'chain/briefs/SUPERVISOR.md', 'chain/briefs/PROGRAM.md']) {
    const text = brief(file).replace(/\s+/g, ' ');
    assert.ok(text.includes('reconcile the final PR head'), file);
    assert.ok(text.includes('run id, head SHA and result in the pull request body'), file);
  }
});

test('BATCH approach step renders bounded consultation from the task brief and preserves the study gate', () => {
  const how = brief('chain/briefs/BACKLOG-UNIT.md').split('## How to do one')[1].split('## Traps')[0];
  const step = how.split('\n2. ')[1].split('\n3. ')[0].replace(/\s+/g, ' ');
  for (const text of ['design map', '--design-map', 'ops/task_brief.mjs', 'CHAIN_RUN_ID', 'CHAIN_UNIT',
    'study enrolment', 'control and excluded', 'project decisions and incidents first', 'two gets per domain', 'four in all',
    'none found', 'without rephrasing', '## Design map', 'optional']) assert.ok(step.includes(text), text);
  assert.ok(step.includes('`printenv ORBIT_HOME` and `pwd` as separate commands'));
  assert.ok(step.includes('`<backlog cli> list --json | node "<absolute Orbit path>/ops/task_brief.mjs" <id> --design-map "<absolute unit worktree>"`'));
  assert.ok(step.includes('Replace the placeholders with literal values'));
  assert.ok(step.includes('worktree-isolated'));
  assert.doesNotMatch(step, /node "\$ORBIT_HOME|--design-map "\$PWD/);
  assert.ok(step.indexOf('--design-map') < step.indexOf('files to change'));
});


test("lander workers hand off locally tested heads while code waits for CI", () => {
  const text = brief("chain/briefs/AGENT.md");
  const lander = text.split('   - `lander`:')[1].split('   - `none`:')[0].replace(/\n\s*/g, ' ');
  assert.match(lander, /After local checks pass/);
  assert.match(lander, /lander independently waits for green `ci-ok`/);
  assert.match(lander, /without polling or waiting for GitHub checks before handoff/);
  assert.match(lander, /`merge_sha: null`/);
  assert.doesNotMatch(lander, /--watch/);
});

// T-MWCPEHFUTPWH: step 5 publishes the body from a file the format check has passed, as consultationSteps says.
const pullRequestStep = () => brief('chain/briefs/AGENT.md').split('## 3. Ending a unit: close, land, record')[1]
  .split('\n5. **Pull request:**')[1].split('\n6. **Land it**')[0].replace(/\s+/g, ' ');

test('T-MWCPEHFUTPWH: step 5 checks the pull request body file, then publishes it with --body-file (presence-only)', () => {
  const step = pullRequestStep();
  const check = '`orbit design-map check-pr --body-file <file> --format-only`';
  const create = '`gh pr create --base <base> --title "<unit title>" --body-file <file>`';
  for (const rule of [check, create, 'Log `pr-opened` with `{"unit":n,"pr":<number>}`']) assert.ok(step.includes(rule), rule);
  assert.ok(step.indexOf(check) < step.indexOf(create), 'the check comes before the publish');
  assert.doesNotMatch(step, /gh pr create[^`]*--body "/, 'no inline body');
  assert.doesNotMatch(step, /--body(?!-file)/, 'the body is never given inline');
  assert.match(step, /On a refusal, fix the file and run the check again; never publish a body the check refuses/);
});

test("T-MWCPEHFUTPWH: step 5's check command refuses a malformed record and passes a well-formed one", () => {
  const command = pullRequestStep().match(/`orbit design-map check-pr ([^`]*)`/)[1];
  const dir = mkdtempSync(join(tmpdir(), 'orbit-brief-pr-body-'));
  try {
    const check = (name, body) => {
      const file = join(dir, name);
      if (body !== null) writeFileSync(file, body);
      return spawnExited(process.execPath, [join(ROOT, 'ops', 'design_map_check_pr.mjs'),
        ...command.split(' ').map(arg => arg === '<file>' ? file : arg)], { encoding: 'utf8', env: hermeticEnv() });
    };
    const good = check('good.md', 'What changed.\n\n## Design map\nDomains: testing-and-verification\n- none found (project map): "pr body from a file"\n');
    assert.equal(good.status, 0, good.stderr);
    const bad = check('bad.md', 'What changed.\n\n## Design map\nDomains: testing-and-verification\n- a remark, not a verdict\n');
    assert.equal(bad.status, 1, bad.stderr);
    assert.match(bad.stderr, /line 5: /);
    assert.notEqual(check('missing.md', null).status, 0, 'a missing body file is reported, not passed');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});


// EN-MW1D2UJ41PWU: the public command joins local traces without persisting their paths.
async function traceReportFixture(t) {
  const { makeProject } = await import('./helpers/project.mjs');
  const { withoutOrbitEnv } = await import('./helpers/ops-fixture.mjs');
  const dir = makeProject(), runs = join(dir, 'runs');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const versions = [{ agent: 'a', unit: 'u', supervisor: 's' }, { agent: 'b', unit: 'u', supervisor: 's' }];
  const at = join(runs, 'trace-run');
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, 'run.json'), JSON.stringify({ run_id: 'trace-run' }));
  const entries = [
    { event: 'agent-launched', unit: 1, session_id: 'original', briefs: versions[0] },
    { event: 'unit-end', unit: 1, session_id: 'original', merge_sha: 'merged', pr: 12 },
    { event: 'unit-end', unit: 2, session_id: 'original', merge_sha: 'merged', pr: 13 },
    { event: 'agent-launched', unit: 3, session_id: 'missing', briefs: versions[1] },
    { event: 'stop', unit: 3, session_id: 'missing', reason: 'crashed' },
    { event: 'agent-launched', unit: 4, session_id: 'live', briefs: versions[1] },
  ].map(e => ({ ts: '2026-11-01T00:00:00Z', ...e }));
  writeFileSync(join(at, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
  for (const file of ['handover-1.md', 'handover-2.md', 'agent-1-original.log', 'agent-3-unrelated.log']) writeFileSync(join(at, file), 'fixture');
  const run = (...args) => spawnExited('bash', [join(ROOT, 'bin/orbit'), 'chain', 'briefs-report', ...args], {
    cwd: dir, env: { ...withoutOrbitEnv(), HOME: dir, ORBIT_HOME: ROOT, ORBIT_STATE_DIR: join(dir, 'state'),
      CHAIN_REPO_ROOT: dir, CHAIN_RUNS_DIR: 'runs' }, encoding: 'utf8', timeout: 10000,
  });
  return { at, run };
}

test('briefs-report --units prints absolute trace paths and PRs beneath each version', async t => {
  const { at, run } = await traceReportFixture(t);
  const r = run('--units');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`| trace-run | 1 | accepted | 12 | ${at} | ${join(at, 'handover-1.md')} | ${join(at, 'agent-1-original.log')} |`));
  assert.ok(r.stdout.includes(`| trace-run | 2 | accepted | 13 | ${at} | ${join(at, 'handover-2.md')} | ${join(at, 'agent-1-original.log')} |`), 'continued unit points to its original launch log');
  assert.ok(r.stdout.indexOf('| a | u | s |') < r.stdout.indexOf('| trace-run | 1 |'));
  assert.ok(r.stdout.indexOf('| trace-run | 2 |') < r.stdout.indexOf('| b | u | s |'));
});

test('briefs-report JSON includes trace fields and reports absent files as unknown without guessing', async t => {
  const { at, run } = await traceReportFixture(t);
  for (const args of [['--json'], ['--units', '--json']]) {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    const versions = JSON.parse(r.stdout).versions;
    assert.equal(versions.length, 2);
    const pick = u => Object.fromEntries(['run', 'unit', 'outcome', 'pr', 'run_dir', 'handover', 'agent_log'].map(k => [k, u[k]]));
    assert.deepEqual(pick(versions[0].units[0]), { run: 'trace-run', unit: 1, outcome: 'accepted', pr: 12,
      run_dir: at, handover: join(at, 'handover-1.md'), agent_log: join(at, 'agent-1-original.log') });
    assert.deepEqual(versions[1].units.map(pick), [{ run: 'trace-run', unit: 3, outcome: 'stopped', pr: 'unknown',
      run_dir: at, handover: 'unknown', agent_log: 'unknown' }]);
  }
  assert.ok(run('--units').stdout.includes(`| trace-run | 3 | stopped | unknown | ${at} | unknown | unknown |`));
});

test('briefs-report default table remains byte-for-byte unchanged', async t => {
  const { run } = await traceReportFixture(t);
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `Brief versions (observations, not measured effects; missing values are unknown).

| agent | unit | supervisor | unit_count | accepted | median_ci_attempts | median_cost_usd | stops | routes | units |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | u | s | 2 | 2 | unknown | unknown | 0 | 0 | trace-run:1 (accepted), trace-run:2 (accepted) |
| b | u | s | 1 | 0 | unknown | unknown | 1 | 0 | trace-run:3 (stopped) |
`);
});

test('the hang check kills only on a found transcript older than hang_minutes', () => {
  const s = brief('chain/briefs/SUPERVISOR.md');
  const wait = s.slice(s.indexOf('   - **`wait`**'), s.indexOf('   - **`wait` with `hold_until`'));
  assert.ok(wait.includes('orbit chain transcript --provider <claude|codex> --session <session_id> --json'));
  assert.match(wait, /Claude or Codex/);
  assert.match(wait, /kill needs a transcript that was found/);
  assert.match(wait, /newest change, subagents included, is older than\s+`hang_minutes`/);
  assert.match(wait, /Exit 2 is a failed check, not idleness: do not kill; tell the operator and go round again/);
  assert.match(wait, /Mirror unit has no transcript Orbit reads: keep the check of the run log and agent log/);
  assert.doesNotMatch(wait, /~\/\.claude\/projects|context-pct/);
});
