#!/usr/bin/env node
// Deprecated standalone batchPlanBrief command, retained for project integrations during migration.
// Ops → PROGRAMS uses program_brief.mjs; this module is no longer a menu action. Legacy callers run it twice:
//
//   node batch_plan_brief.mjs --workspace <main>      prints the planning branch, then its worktree:
//                                                    chore/batch-plan-<date>-<n> under the project's worktrees
//   node batch_plan_brief.mjs <branch> <worktree>     prints the planning session's brief
//
// The session surveys the backlog, puts two or three candidate batches to the operator in one question (the
// pick also lands the plan and starts the run), writes <chain.plans>/<batch>/PLAN.md on the standard backlog
// unit brief, checks it, lands it and starts the run with orbit chain start.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadProject } from "../plugin/lib/config.mjs";
import { YOLO_POINTER } from "../plugin/lib/autonomy.mjs";

const ORBIT = resolve(import.meta.dirname, "..");
const hasBranch = (main, b) => spawnSync("git", ["-C", main, "show-ref", "-q", "--verify", `refs/heads/${b}`]).status === 0;

/** The next free chore/batch-plan-<date>-<n> and its worktree under the project's worktrees folder. */
export function workspace(p, date = new Date().toISOString().slice(0, 10)) {
  for (let n = 1; ; n++) {
    const branch = `chore/batch-plan-${date}-${n}`;
    const worktree = join(p.worktrees, branch.replace(/\//g, "-"));
    if (!hasBranch(p.main, branch) && !existsSync(worktree)) return { branch, worktree };
  }
}

/** The planning brief for the project `p` (loadProject's resolved config). */
export function planBrief(p, { branch, worktree, date = new Date().toISOString().slice(0, 10) }) {
  const c = p.chain ?? {};
  const cli = p.backlog?.cli ?? "the backlog CLI";
  const grant = c.standingGrant?.file;
  const terms = c.standingGrant?.terms;
  const unitBrief = c.briefs?.backlogUnit;
  return [
    `You are planning a BATCH run for the ${p.name} repository, opened from the Ops menu (BATCH → plan a new batch). ` +
      "A batch run is a chain of headless agents, one at a time under a supervisor session, each doing units of a plan: one branch, " +
      "one pull request, landed, per unit. Your job ends when the plan is landed and the run is started; you do none of the work yourself.",
    `## Where you are\nThe worktree ${worktree} on branch ${branch}, cut from origin/${p.base}. This session was launched inside it, so it is ` +
      "already isolated: do not call EnterWorktree or create another worktree. The only file you write is the plan.",
    "## Read first\n" + [
      `${join(ORBIT, "docs", "BATCH.md")}: sections 3 (the plan format) and 4 (the unit loop). Every key you write must be there.`,
      ...(c.briefs?.agent ? [`\`${c.briefs.agent}\` and${unitBrief ? ` \`${unitBrief}\`` : " the unit brief"}: what each agent will do with your plan.`] : []),
      ...(grant ? [`\`${grant}\`: the operator's standing grant. A plan inside it starts with no other sign-off; stay inside it.`] : []),
      "CLAUDE.md (and what it points to): the project's rules, which the agents follow too.",
    ].map((l) => `- ${l}`).join("\n"),
    "## Steps\n" + [
      `Survey the work: \`${cli} list --json\`, \`${cli} blockers --json\`, open pull requests (\`gh pr list\`), and any live run (\`orbit chain run status <id>\` for each folder under \`.orbit/chain/\` in the main checkout ${p.main}). ` +
        "Read each candidate task's file whole: its criteria, size and the files it touches.",
      "Read `orbit chain headroom --json` without `--provider` for the account overview before shaping candidates. " +
        "Choose from `models.prefer` (`claude` when it is null); read `readings.claude.windows` and `readings.codex.windows` " +
        "for each usage window's label, pct, resets_at. Treat unknown readings as unknown, never zero. " +
        "Write explicit `engine: { provider, model }` into every plan: `claude-opus-5-5[1m]` for Claude or `gpt-6.1-sol` for Codex, unless choosing another model belonging to that provider.",
      "Shape two or three candidate batches. A unit is usually one task. Order the units so independent, low-risk tasks come first; " +
        "a task whose files overlap another's comes after it; a task that changes the tooling the run itself uses (the backlog CLI and its task format, the chain engine, the briefs) comes last. Leave out tasks that are BLOCKED, the operator's own, or held by an open pull request.",
      "Ask ONE blocking question with AskUserQuestion: each option is a candidate (its tasks in order, the unit count, the limits, and the most it can cost: unit count × the budget per agent, as an upper bound), your recommended one first; " +
        "each option names its provider, its usage window (label, pct, resets_at) and why it was chosen. " +
        `Say in the question that picking one is the operator's approval to land the plan (push, pull request to ${p.base}, merge once its checks pass) and start the run at once.`,
      "In yolo the ask guard refuses this choice; ask nothing, take the recommended candidate and follow `models.prefer` (`claude` when it is null). " +
        "Record `Agent decision (YYYY-MM-DD, yolo): <choice>. Why: <reason>. Alternatives: <...>` in the PLAN.md body and pull request body, " +
        "naming the provider, model and both providers' readings (including unknowns), so the choice can be reviewed afterwards.",
      `Write \`${c.plans ?? "<chain.plans>"}/<batch>/PLAN.md\` for the pick: \`plan_version: 1\`, a slug \`batch\`, a \`title\`` +
        (unitBrief ? `, \`briefs.unit: ${unitBrief}\` (the standard backlog unit brief: no smoke run is needed)` : "") +
        `, \`cursor.path: ${c.plans ?? "<plans>"}/<batch>/CURSOR.md\`, \`workspace.worktree: ".claude/worktrees/<batch>-unit-{unit}"\` and \`workspace.branch: "feat/<batch>-unit-{unit}"\`, ` +
        "the authorisation and limits inside the standing grant" + (terms ? ` (${JSON.stringify(terms)})` : "") + ", and one entry in `units` per unit: `id`, `title`, `scope.tasks`, " +
        "`acceptance` (every task's own criteria hold and their checks pass; each finished task closed in the unit's pull request; the pull request merged with its checks green), and `checks` (the project's full test command). " +
        "The body says what the batch is for, in a few lines, and any trap you found while reading the tasks (an overlap, an order that matters).",
      "`orbit chain plan-check <plan>` must pass. Fix what it reports.",
      `Commit the plan by explicit path, push, open the pull request (gh pr create --base ${p.base}), wait for its checks (gh pr checks --watch --interval 60 --fail-fast) and merge it (gh pr merge --merge --delete-branch).`,
      `Start the run from the main checkout: \`cd ${p.main} && orbit chain start <plan> <batch>-${date}\`. It pulls the main checkout, runs the pre-flight and opens the supervisor in a new tab. ` +
        "If it refuses (a block, or tasks it would drop), do not work around it: report what it said.",
    ].map((l, i) => `${i + 1}. ${l}`).join("\n"),
    `## Yolo\n${YOLO_POINTER}`,
    "## Final message\nThe batch, its units in order, the plan's pull request, the run id and whether the supervisor started (and where to watch it: the Ops BATCH row, or `wt chain <run>`). " +
      "If the run did not start, the first line says why.",
  ].join("\n\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === "--workspace" && args[1]) {
      const w = workspace(loadProject(resolve(args[1])));
      process.stdout.write(`${w.branch}\n${w.worktree}\n`);
    } else if (args.length === 2 && !args[0].startsWith("--")) {
      process.stdout.write(`${planBrief(loadProject(process.cwd()), { branch: args[0], worktree: args[1] })}\n`);
    } else {
      process.stderr.write("usage: batch_plan_brief.mjs --workspace <main> | <branch> <worktree>\n");
      process.exit(2);
    }
  } catch (e) {
    process.stderr.write(`batch plan: ${e.message}\n`);
    process.exit(1);
  }
}
