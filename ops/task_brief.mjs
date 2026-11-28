// task_brief.mjs: Orbit's default starting brief for a task dispatched from the Ops menu (agents.zsh), used
// when the project's Orbit config names no taskBrief command. A project with its own rules for closing and
// landing work supplies its own brief through that command, called the same way (docs/CONFIG.md).
//
//   <backlog CLI> list --json | node task_brief.mjs <id> --branch <repo>
//       prints the branch name for a new worktree: feat/<token>-<title slug> (feat/bf-<id>-<slug> for BF-<id>)
//   <backlog CLI> list --json | node task_brief.mjs <id> <claude|codex|mirror|antigravity> <repo> [branch] [worktree] [fresh] [inside] [headless]
//       prints the brief; inside = the session is launched in <worktree> (so must not enter another); headless =
//       `orbit dispatch --headless` started it, with no operator at a terminal to answer
//
//   <backlog CLI> list --json | node task_brief.mjs <id> --design-map <repo>
//       prints only consultation for a BATCH approach; existing CHAIN_RUN_ID/CHAIN_UNIT select study enrolment
//
// ORBIT_BASE and ORBIT_PROJECT (the shell layer exports them) name the base branch and the project.
import { readFileSync } from 'node:fs';
import { stringify as stringifyYaml } from 'yaml';
import { TASK_ID } from './backlog_cli.mjs';
import { FOUND_WORK_STEP, YOLO_POINTER } from '../plugin/lib/autonomy.mjs';
import { section, TEMPLATES, templatePath } from './templates.mjs';
import { designMapConsultation } from '../lib/design-map-brief.mjs';
import { STATE_RECORD_BRIEF } from '../lib/state-record.mjs';
import { inboxBrief } from '../lib/inbox.mjs';
import { morseBrief, morseConfig } from '../lib/morse/session.mjs';
import { uiDesignBrief, uiScope } from '../lib/ui-design.mjs';
import { optionalProject } from '../plugin/lib/config.mjs';

const [id, mode, repo, branch = '', worktree = '', fresh = '', inside = '', headless = ''] = process.argv.slice(2);
const base = process.env.ORBIT_BASE || 'main';
const project = process.env.ORBIT_PROJECT || 'this';
/** Found work where Morse is on and the session may not mint it: the operator decides, through MINT. */
const MORSE_MINT_STEP = 'Where your found-work authorisation does not let you mint, and in a project with Morse on, propose it instead: `orbit morse propose-mint --title "<title>" --summary "<what and why>" [--why "<evidence>"] [--type EN|BF|NF|...]`. Only the operator decides it (Mint it, Edit first or Discard), and the outcome reaches you as a Morse message.';

const rows = JSON.parse(readFileSync(0, 'utf8')).data ?? [];
const task = rows.find((t) => t.id === id);
if (!task) { console.error(`task_brief: ${id} not found in backlog list`); process.exit(1); }

/** feat/<id token>-<title slug>: the id in the branch name, so every view finds the task's worktree. */
export function branchNameFor(t) {
  const token = TASK_ID.test(t.id.toUpperCase()) ? t.id.toLowerCase() : t.id.toLowerCase().replace(/\./g, '');
  const slug = String(t.title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, '');
  return `feat/${token}${slug ? `-${slug}` : ''}`;
}

if (mode === '--branch') { console.log(branchNameFor(task)); process.exit(0); }

const claude = mode === 'claude', mirror = mode === 'mirror', antigravity = mode === 'antigravity';
const rules = claude ? 'CLAUDE.md' : 'AGENTS.md';
const acs = (task.acceptance_criteria ?? []).map((a) =>
  `- ${a.id}${a.done ? ' (already done)' : ''}: ${a.text}` +
  (a.check ? `\n  check: \`${a.check.command}\` (expect exit ${a.check.expected_exit ?? 0})` : '')).join('\n');

// A session Ops launched inside its worktree is isolated from its first turn. Entering it again, or any
// worktree outside .claude/worktrees/, makes Claude Code stop and ask for approval.
const launched = inside
  ? ' This session was launched inside that worktree, so it is already isolated: do not call EnterWorktree or create another worktree.'
  : '';
let where;
if (branch && fresh) {
  where = `You are in a fresh worktree (${worktree}) on branch ${branch}, cut from origin/${base}. Work only here.${launched}`;
} else if (branch) {
  where = `Work already exists on branch ${branch}` +
    (worktree ? `, checked out in the worktree ${worktree}. This task names that worktree, so work there` : '') +
    `. Continue it: rebase onto origin/${base} first, then finish it. Do not start the implementation over.` + launched;
} else {
  where = `Create your own worktree from origin/${base} on the branch ${branchNameFor(task)}. Work only there, never in the main checkout.`;
}

// Orbit's hold scan (agent_holds.mjs) reads a cd or git -C into a worktree as working there, so a look into another
// task's worktree would block that task's dispatch for as long as this session lives.
where += ' Never cd into, or run git -C against, another task\'s worktree: Orbit reads that as working there and blocks that task\'s dispatch. To look at one, read its files by absolute path, or run git log or git show <branch>:<path> from your own worktree.';

// Codex has no hooks to re-inject the task kind's pack (docs/PACKS.md#delivery), so this line is its delivery. It sits here,
// not in "How to finish", which the land pack takes over when T-MW63KVBA41KD's trigger holds: this line outlives that prose.
if (mode === 'codex' && Object.hasOwn(TEMPLATES, task.kind ?? '')) where += ' Re-read `.orbit/pack.md` before every push and after any context summary: dispatch wrote the rules for this task\'s kind there.';

// BATCH calls the same renderer. Its existing run context selects the frozen exposure, never an arm flag.
async function consultationForTask() {
  const runId = process.env.CHAIN_RUN_ID, unit = Number(process.env.CHAIN_UNIT);
  // Ops can inherit a caller's run variables while constructing a new dispatch brief. Only BATCH requests
  // consultation-only output; ordinary dispatches are outside the program study.
  if (mode === '--design-map' && (runId || process.env.CHAIN_UNIT)) {
    if (!runId || !Number.isSafeInteger(unit) || unit < 1) throw new Error('consultation needs valid CHAIN_RUN_ID and CHAIN_UNIT');
    const { loadRun, repoRoot } = await import('../chain/run.mjs');
    const { programsDir } = await import('../chain/program-paths.mjs');
    const { unitEntryFor } = await import('../chain/plan-check.mjs');
    const { readEnrolment, studyUnit, treatmentBrief } = await import('./design_map_study.mjs');
    const ctx = loadRun(runId), programsRoot = programsDir(repoRoot());
    if (ctx.run.program && readEnrolment(ctx.run.program, programsRoot)) {
      const entry = unitEntryFor(ctx.plan, unit);
      if (!entry) throw new Error(`no plan unit ${unit}`);
      const { study, row } = studyUnit({ program: ctx.run.program, plan: ctx.run.plan, unit: entry.id, programsRoot, scope: 'arm' });
      return row.arm === 'B' ? treatmentBrief(study, row.domains, row).brief : '';
    }
  }
  return designMapConsultation(repo || process.cwd(), { task });
}
let map;
try { map = (await consultationForTask()).trimEnd(); }
catch (error) { console.error(`task_brief: ${error.message}`); process.exit(1); }
if (mode === '--design-map') { process.stdout.write(map ? `${map}\n` : ''); process.exit(0); }
// A UI-scoped task (an explicit `ui` tag, or one of the project's uiDesign.tags): the UI tools, the handoff record
// and the evidence record for this provider (docs/UI-DESIGN.md). Rendering a brief probes no tool and asks no login.
let uiDesign;
try { uiDesign = optionalProject(repo || process.cwd())?.uiDesign; } catch { /* not adopted, or unreadable: the defaults */ }
const scope = uiScope({ task, config: uiDesign });
const uiSection = scope.ui ? uiDesignBrief({ flow: 'task', provider: claude ? 'claude' : 'codex', task, handoffs: uiDesign?.handoffs, by: scope.by }) : '';
// A headless session (orbit dispatch --headless) has nobody to ask, and a session told to wait for a person waits for
// ever: it must route what only the operator can decide and finish the rest.
const opening = headless
  ? `You are working on backlog task ${task.id} in the ${project} repository, dispatched headless from the command line (orbit dispatch --headless). ` +
    'No operator is at a terminal or watching this session: nobody can answer a question, and nobody will come back to a session that waits. ' +
    'Work independently to the end. Where a decision is genuinely the operator\'s, do not ask or wait: route the task to the operator with the reason (the backlog CLI\'s route command, or its owner and stream), finish what you can, and say so in your final message, which is logged.' +
    // A headless Mirror dispatch is one unattended exec turn: nothing prompts, and the turn is not resumed unattended.
    (mirror ? ' This session is one unattended Mirror turn: a tool call that needs approval fails the turn rather than asking, and nobody reopens it, so finish within it and leave the branch in a state the next session can continue.' : '') +
    // A headless Antigravity dispatch is one unattended `agy -p` turn under a worker HOME of its own (NF-MWWRKC0OCHUR).
    (antigravity ? ' This session is one unattended Antigravity turn. Finish within it. Git uses the configured commit identity, and git push and gh pr create use this repository\'s token. Follow the project\'s publication rules. If GitHub refuses access, report the reason and preserve the committed branch.' : '')
  : mirror
    // A Mirror dispatch runs the brief as one unattended exec turn (approvals fail rather than prompt), then opens the
    // same conversation interactively in the operator's tab (ops/mirror_dispatch.mjs; docs/OPS-MENU.md, "Beam (Mirror)").
    ? `You are working on backlog task ${task.id} in the ${project} repository, dispatched from the Ops menu to Mirror. ` +
      'This first turn runs unattended: nobody answers a question and a tool call that needs approval fails the turn, so do what the brief allows and stop at anything that needs the operator. ' +
      'The operator then joins this conversation interactively in its tab, where approvals and questions are answered. Work as independently as you can and ask only when a decision is genuinely theirs.'
    : `You are working on backlog task ${task.id} in the ${project} repository, dispatched from the Ops menu. ` +
    (claude ? 'The operator watches this session in agent view and can answer questions there' : 'The operator is at this terminal and can answer questions') +
    ', but work as independently as you can and ask only when a decision is genuinely theirs.';
const runInbox = headless ? inboxBrief(mode, morseConfig(repo).enabled) : '';
console.log([
  opening,
  `## Objective\n${task.title}${task.summary ? `\n\n${task.summary}` : ''}${task.spec ? `\n\nSpec: ${typeof task.spec === 'string' ? task.spec : `\n\`\`\`yaml\n${stringifyYaml(task.spec).trimEnd()}\n\`\`\``}` : ''}`,
  `## Acceptance criteria (the Definition of Done)\n${acs || '- (none recorded: agree the done condition with the operator first, unless `orbit yolo rules` prints rules)'}`,
  ...(task.kind === 'bugfix' ? [`## How (a bugfix)\n${section('bugfix', 'How')}`] : []),
  // A row whose kind has a template (templates.mjs) gets the tests that prove that kind; a row with none, as before.
  ...(Object.hasOwn(TEMPLATES, task.kind ?? '') ? [`## Tests that prove it (a ${task.kind})\nWrite the tests this kind needs, from its template (${templatePath(task.kind)}):\n\n${section(task.kind, 'Tests that prove it')}\n\n` +
    'Do not edit the kind templates (templates/kinds/) unless this task is about them. An observation about a template goes to memory: a topic file, then `orbit memory inbox-add` (docs/MEMORY.md).\n' +
    'Before capture: a repeated multi-step procedure → a skill; a stable repository fact → docs; a violated invariant → a test or guard; only a lesson that is none of those → memory.'] : []),
  ...(map ? [map] : []),
  ...(uiSection ? [uiSection] : []),
  `## Where to work\n${where}`,
  ...(runInbox ? [runInbox] : []),
  // Headless dispatch calls morseLaunch for Claude and Codex. Mirror uses its native monitor.
  ...(headless && (claude || mode === 'codex') && morseConfig(repo).enabled ? [morseBrief()] : []),
  `## Found work\nFollow the repository's found-work authorisation; in yolo, mint without asking. ${FOUND_WORK_STEP}\nKind templates: ${templatePath('<kind>')} (choose the new task's kind).`
    // Claude's SessionStart hook enrolls interactive sessions; headless dispatch enrolls Claude and Codex.
    + ((claude || (headless && mode === 'codex')) && morseConfig(repo).enabled ? `\n${MORSE_MINT_STEP}` : ''),
  '## How to finish\n' + [
    `Read ${rules} first and follow it; its rules override anything here.`,
    YOLO_POINTER,
    "Run `orbit test affected` as you work and once after the last change. From the repository root run the listed files with `node --test <files>`; an empty list means no test run (never invoke bare `node --test`). Run targeted test files outside the slot. Run each non-suite acceptance criterion's check command before you finish. The pull request's `ci-ok` run is the suite-green evidence: name its run id in the pull request body, with the final PR head SHA and result; keep suite-green pending until it passes, and replace superseded evidence after every push. In the pull request body, keep a `## CI attempts` section: every ordinary pull-request run of this pull request, oldest first, one line each as `- run <id>, head <sha>, <success|failure>, <cause>`, the cause one of `first`, `fix round`, `flaky retry`, `flaky republication`, `main integration`, `conflict` or `evidence`. The CI evidence collector reads it, so a flake and a fix round are told apart. A rerun of CI on unchanged code is a recovery rerun (cause `flaky retry`), apart from the two fix rounds: at most two for this task's work, across agents and replacement pull requests. Before one, count the reruns already used from this section and the run's attempts (`gh run view <run> --json attempt`) and record the request here first; a second needs new evidence of a transient cause, and when the recovery history is unknown, route the task with the gap instead of rerunning (docs/BATCH.md, \"CI recovery allowance\"). Do not run the project's full test command locally. Leave suite-green criterion commands unchanged and discharge them through CI.",
    'At the end, consider at most one lesson from this task. Before capture: a repeated multi-step procedure → a skill; a stable repository fact → docs; a violated invariant → a test or guard; only a lesson that is none of those → memory. If none qualifies, put `Lesson: none` in the PR body. Otherwise draft a topic file inside your task worktree with YAML front matter (`name`, `description`, `metadata.type`), then publish it through `orbit memory inbox-add --topic-file <worktree topic path> --section <Feedback|Procedural|Reference|Episodic|Project> --file <topic.md> --name "<short name>" --hook "<when to open it, at most 80 characters>"` (docs/MEMORY.md). Never edit the memory folder directly for this step. List the captured name under `Lesson` in the PR body. A capture refusal means `Lesson: none`, with its reason; do not bypass the gate or invent a lesson.',
    // A backlog CLI that keeps tasks in the repository says how to mark a criterion done (mark_with) and how to
    // close the task (close_with), so the marks and the close travel on the branch and land in the PR that does
    // the work: progress costs no pull request or CI run of its own. A CLI with no `ac` gives no mark_with.
    ...(task.mark_with ? [`Mark each local criterion in your worktree as soon as it holds (its check passes, or you have verified it another way): \`${task.mark_with} <AC-id>\` sets \`done: true\` on it in the task file. Commit the mark with the work that met it, so BACKLOG shows your progress from this worktree. Never push or open a pull request just to record a mark: the marks land in the pull request that closes the task. For CI evidence, leave the local suite-green mark unset and record the result in the pull request body; do not create an evidence-only commit or another CI publication just to set that mark.`] : []),
    ...(task.close_with ? [`Close the task in the same pull request: run \`${task.close_with}\` in your worktree once local criteria pass, and commit the change with your work as a proposed closure, conditional on CI. It becomes accepted only when the final PR head's ci-ok is green and the pull request merges; on failure, fix within the retry limit or route the task.`] : []),
    headless
      ? `Commit with explicit paths, then land the work through a pull request to ${base} the way ${rules} says. With nobody to ask before pushing: push and open it only when \`orbit yolo rules\` prints rules; otherwise leave the commits on the branch and say so in your final message.`
      : `Commit with explicit paths, then land the work through a pull request to ${base} the way ${rules} says (ask before pushing, unless \`orbit yolo rules\` prints rules).`,
  ].map((l) => `- ${l}`).join('\n'),
  `## Final message\nEnd with a short report: what changed (files), each AC with its check result, the PR, decisions you made, and anything left undone.${headless ? `\n\n${STATE_RECORD_BRIEF}` : ''}`,
].join('\n\n'));
