// Whether yolo is on for a directory, and what it means (docs/superpowers/specs/2026-10-06-yolo-mode-design.md).
// The repository allows it (.orbit/config.json `yolo`); this machine switches it on (`orbit yolo on`, <state>/yolo.json,
// keyed by main checkout). Every launcher, hook and brief asks autonomy() and nothing else decides it. Any error: off,
// except config keys this Orbit does not know yet, which loadProject tolerates too (runtimeProblems).
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mainCheckout, readConfig, registryFile, routerSeatConfig, runtimeProblems } from "./config.mjs";
import { landerState } from "./lander-state.mjs";
import { DECISION_FORMAT } from "./yolo-decisions.mjs";

export const OFF = Object.freeze({ yolo: false, role: "execute" });
// mirror: the unattended first turn of a Mirror dispatch (ops/mirror_dispatch.mjs) approves every tool call; the
// flag is never passed to an interactive `mirror`, which would save it as the operator's default approval mode.
export const FLAGS = Object.freeze({ claude: ["--dangerously-skip-permissions"], codex: ["--dangerously-bypass-approvals-and-sandbox"], mirror: ["--approval-mode", "auto"], antigravity: ["--dangerously-skip-permissions"] });
export const ASK_CAP = 2;
export const ASK_TAGS = Object.freeze({
  access: "only a human can provide it: a credential, a login or 2FA, an account invite, a payment, a physical action",
  irreversible: "the step cannot be undone and is outside what yolo grants: spending beyond the budget, sending to real people or external services, deleting data beyond the migration ceiling",
  "rule-clash": "the task can be finished only by breaking a repository rule",
  premise: "the task's premise is false or its acceptance criteria contradict each other, so any choice changes what is delivered",
});
export const YOLO_POINTER = "If `orbit yolo rules` prints rules, follow them; repository rules hold. In yolo, `ORBIT_SESSION_ROLE=scoping` keeps BRAINSTORM, MINT and /unblock questions; execution follows its ask rules, even for found-work mints. Codex asks in prose; headless cannot ask.";
export const FOUND_WORK_STEP = 'During execution, keep your role and ask rules. Mint work outside your assigned scope on your own task branch and worktree. Commit it in the same pull request as your assigned work. List each new task ID and title in the PR body under Found work, then carry on with your own task. Do not open a separate MINT session or pull request. In a BATCH unit, obey authorisation.mint and reserve a program mint-slot before minting in a member run. With mint: none or a refused slot, only record the discovery under found in unit-end and in the cursor. For a BATCH mint, log task-minted as directed by the agent brief (step 5). ' +
  'In your assigned worktree, run `<backlog cli> new "<title>"` (the CLI is `orbit config get backlog.cli`), then `<backlog cli> kind <id> <kind>`. Follow `$ORBIT_HOME/plugin/skills/orbit-mint/SKILL.md` to fill the task. Run `<backlog cli> ready <id>` before committing the new task.';

export function orbitStateDir(env = process.env, home = env.HOME || homedir()) {
  return dirname(registryFile(env, home));
}
export const switchFile = (env = process.env, home = env.HOME || homedir()) => join(orbitStateDir(env, home), "yolo.json");

export function readSwitch(env = process.env, home = env.HOME || homedir()) {
  const f = switchFile(env, home);
  if (!existsSync(f)) return {};
  const v = JSON.parse(readFileSync(f, "utf8"));
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${f}: not a JSON object`);
  return v;
}

export function autonomy(dir = process.cwd(), { env = process.env, home = env.HOME || homedir() } = {}) {
  const role = env.ORBIT_SESSION_ROLE === "scoping" ? "scoping" : "execute";
  const off = role === "execute" ? OFF : { ...OFF, role };
  try {
    const main = mainCheckout(dir);
    if (!main) return off;
    const config = readConfig(main);
    if (!config || runtimeProblems(config).length || !config.yolo) return off;
    const entry = readSwitch(env, home)[main];
    if (!entry || typeof entry.since !== "string") return off;
    const landing = config.landing?.authority ?? null;
    // Local files only: a lander on another machine shows only in the remote lease, which a session start never reads.
    const lander = landing === "lander" ? landerState(join(env.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, ".orbit"), "land")).state : null;
    const seatHold = routerSeatConfig(config.router?.seat).enabled === true && Boolean(typeof env.ORBIT_DRAIN_ID === "string" && env.ORBIT_DRAIN_ID.trim());
    return { yolo: true, role, migrations: config.yolo.migrations ?? "additive", since: entry.since, main, name: config.name, landing, lander, seatHold };
  } catch { return off; }
}

export function launchFlags(tool, dir, opts) {
  if (!Object.hasOwn(FLAGS, tool)) throw new Error(`launchFlags: unknown tool ${tool}`);
  return autonomy(dir, opts).yolo ? [...FLAGS[tool]] : [];
}

const CEILING = {
  none: "No migrations.",
  additive: "Additive migrations only: new tables, columns, indexes.",
  "destructive-staging": "Additive migrations, and destructive ones (dropping, renaming or rewriting data) only in environments other than production.",
};

// Rule 4 under `landing.authority: lander`, where orbit land is the only writer on the base (docs/LAND.md).
const LANDER_HANDOFF = {
  live: "`orbit land` tests it in a batch and lands it, so nobody waits on it.",
  // lander.json or STOP on this machine says stopped: the hand-off still goes ahead, and the final message says nobody is there to take it.
  stopped: "no lander is running on this machine, so the pull request waits until the operator starts one (`orbit land start`), and your final message must say the pull request waits for the operator to start one.",
};
// Rule 4's CI recovery allowance, the same words under either landing authority (chain/briefs/AGENT.md, section 3).
const RECOVERY_RULE = "A CI recovery rerun is not a repair round: running CI again on unchanged code (`gh run rerun <run> --failed`, an uncertain diagnostic rerun included) draws on a separate CI recovery allowance of at most two reruns for the same work, across heads, agents and replacement pull requests, never a third, while a patch that fixes a defect is a repair round whatever it is labelled. Read the job evidence before reproducing locally: a failure with no test verdict (no runner, a service fault) waits for a recovery signal or one ten-minute backoff, then reruns. A second rerun needs new evidence of a transient cause; a changed signature alone, or a local pass alone, is not that, and the same failure without new evidence goes to diagnosis, repair or routing. Before any rerun, count those already used from `## CI attempts` and the run's attempts (`gh run view <run> --json attempt`) and record the request there first; when the recovery history is unknown, do not rerun: route the task with the gap. An operator line `CI recovery: declined` in the task or the pull request ends the allowance (docs/BATCH.md, \"CI recovery allowance\").";

const LANDER_RULE = "4. Landing. Push, open the pull request and apply ready-to-land, pinning the head: `gh pr edit <n> --add-label ready-to-land`, then `gh pr comment <n> --body \"ready-to-land: <head sha>\"`. The pin is the last thing you do: push every commit, the task-file record included, before `ready-to-land: <sha>`, and push nothing after it unless the lander comments. Then write the final message: `orbit land` tests it in a batch and lands it, so nobody waits on it. Never `gh pr merge`: landing.authority is lander and the guard refuses it. Never merge the base unless the lander comments `conflict` with a tip SHA: then merge that tip into your branch in your worktree, push (never force), record the cause `conflict` in `## CI attempts`, and apply ready-to-land again at the new head. A push moves the head, which drops the pull request from the queue until you pin the new one. Fix failures of the pull request's own checks up to two rounds; still red after two, or a lander comment `red-at-landing` you cannot fix in two: leave the pull request open and route the task. " + RECOVERY_RULE + " Never `--admin`.";

const landerRule = (lander) => lander === "stopped" ? LANDER_RULE.replace(LANDER_HANDOFF.live, LANDER_HANDOFF.stopped) : LANDER_RULE;

const SEAT_HOLD_RULE = {
  agents: " In a drain with the independent seat on, the guard holds `gh pr merge` on a High-tier head until the seat accepts that exact head: if refused as pending, run `orbit router seat run <n>` once and retry the merge; if still refused as rejected or unavailable, stop without retrying or seeking findings and leave the pull request open so the drain escalates it to the operator.",
  lander: " In a drain with the independent seat on, `orbit land` holds High-tier heads until the seat accepts that exact head; pin `ready-to-land` as usual and exit so the drain runs the seat and escalates any rejected or unavailable head to the operator.",
};

export function yoloRules({ migrations, since, role = "execute", landing = null, lander = null, seatHold = false }) {
  const tags = Object.entries(ASK_TAGS).map(([t, what]) => `   - \`${t}\`: ${what}`).join("\n");
  const seatSuffix = seatHold ? (landing === "lander" ? SEAT_HOLD_RULE.lander : SEAT_HOLD_RULE.agents) : "";
  return [
    `YOLO is on for this repository (switched on ${String(since).slice(0, 10)}). The operator has approved ${role === "scoping" ? "landing while keeping operator questions" : "working without asking"}, under these rules. They override the steps in any brief or rules file that ask the operator; they never override the repository's rules.`,
    "",
    role === "scoping"
      ? "1. Scoping decisions. Consult the operator about premise, scope, acceptance, priority and trade-offs. Decide implementation detail yourself. Record each answer as `Operator decision (YYYY-MM-DD): <answer>.` in the idea note or task body and carry it into the pull request when landing."
      : `1. Decisions. Where you would ask the operator to choose, do not. Take the option you would recommend: the one that keeps the existing patterns and is easiest to undo. Act on it, and record it on one line in the task file and in the pull request body under \`## Agent decisions\` as \`${DECISION_FORMAT}\`. List at least two distinct alternatives, each with a nonempty rejection reason. A decision never routes a task to the operator.`,
    role === "scoping"
      ? "2. Scoping questions. Ask with concrete options and the recommendation first, with why. AskUserQuestion is untagged and uncapped; Codex asks in prose. In a headless session questions are always refused: route the task to the operator with the reason and carry on with the rest."
      : `2. Asking. AskUserQuestion is refused unless every question's header is one of these tags, its first option ends with "(Recommended)" (not needed for \`access\`), and this session has asked fewer than ${ASK_CAP} such questions. In a headless session it is always refused: route the task to the operator with the reason instead, and carry on with the rest. On Orbit's built-in backlog, route with \`backlog_cli.mjs route <id> <class> --detail "<tag>: <why>"\`: class product for \`premise\` or \`rule-clash\`, ops for \`access\`, irreversible for \`irreversible\`. A final message that asks a question must open with the tag in brackets, e.g. [access].`,
    ...(role === "scoping" ? [] : [tags,
    "   Never a reason to ask: design choices, naming, which library, trimming scope, which batch, whether to push or merge, missing acceptance criteria."]),
    "3. Missing acceptance criteria. Write them into the task, record that as an agent decision, and continue.",
    (landing === "lander" ? landerRule(lander) : "4. Landing. Push and open the pull request without asking. If its base branch has required checks (`gh pr checks <n> --required` lists any, or its base branch's rules (`rules/branches/<base>`) require one), queue the merge at once with `gh pr merge <n> --auto` and the repository's merge method (default `--merge --delete-branch`): GitHub merges when they pass. Omit --delete-branch for native merge queues. Only when GitHub reports a conflict (DIRTY), merge origin/<base> into your branch in your worktree and push (never `gh pr update-branch`, never force), and record the cause `conflict` in `## CI attempts`. A branch that is merely behind lands as it is: never merge the base for that, unless the base's rules require an up-to-date branch and the guard refuses the merge for it (cause `main integration`). Without required checks, wait with `gh pr checks <n> --watch --interval 60 --fail-fast` (once a minute: every session on the account draws on one GitHub API pool) and merge with `gh pr merge <n>` once every check has passed. Either way, watch the checks and fix failures, up to two rounds (each automatic re-entry costs a full CI run, and two is where the odds stop improving); once they are green you may finish without waiting for the merge to land. In a member BATCH unit (authorisation.merge: coordinator) on a base with required checks, a queued pull request may hand over with merge_sha: null and queued_files when the successor paths and task dependencies are independent; chain/briefs/AGENT.md and the run gate enforce it. Keep the MERGED wait without required checks, for overlapping or dependent successors, and for standalone BATCH runs. The supervisor observes landing or ejection; acceptance moves to the program boundary. Still red after two: leave the pull request open and route the task. " + RECOVERY_RULE + " Never `--admin`.") + seatSuffix,
    `5. Found work. Mint it without asking. ${FOUND_WORK_STEP}`,
    `6. Migrations. ${CEILING[migrations] ?? CEILING.none} One commit per migration, with a rollback where the framework has one, listed in the pull request body.`,
    "7. Worktrees. Work only in a worktree you created (EnterWorktree), or the one you were launched in when nobody else holds it. A session launched in a worktree does not create another; if ownership fails, stop and route the task to the operator. Never edit or commit in the main checkout, never touch another session's worktree: do not edit in it, cd into it or run git -C against it, since Orbit's hold scan reads any of those as working there and blocks that task's dispatch. To look at one, read its files by absolute path, or run git log or git show <branch>:<path> from your own worktree. A subagent resumed after it finished does not own its old worktree again; give its work to a new subagent in a worktree of its own.",
    "8. Never, yolo or not: production writes or writes to a read-only environment; force push; committing or pushing to a protected branch; setting an ORBIT_ALLOW_* override or skipping hooks (--no-verify, core.hooksPath); `orbit update` or `install.sh`. A guard's refusal means stop and route: do not work around it.",
  ].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "flags") { for (const f of launchFlags(a, b ?? process.cwd())) process.stdout.write(`${f}\n`); }
  else if (cmd === "rules") { const y = autonomy(a ?? process.cwd()); if (y.yolo) process.stdout.write(`${yoloRules(y)}\n`); }
  else { process.stderr.write("usage: autonomy.mjs flags <claude|codex|mirror|antigravity> [dir] | rules [dir]\n"); process.exit(2); }
}
