// fixture.mjs: the disposable homes, checkouts and memory folders of the delivery probe (RS-MWYQGMYGSYXB), shared by
// fixture.test.mjs (offline) and live-probe.mjs (the live observations). Everything is built under one temporary
// folder with synthetic lessons, through Orbit's own code: the resolver (plugin/lib/claude-paths.mjs), the capture
// (plugin/scripts/memory-inbox-add.mjs), the swap (plugin/scripts/memory-swap.mjs), the brief (ops/task_brief.mjs),
// the drain's note (ops/drain.mjs) and the pack (lib/pack-delivery.mjs).
//
// Two stand-ins: the proposal files are written here, where /memory-consolidate (a model) writes them (a queued row is
// placed when the proposed index carries it as queued, and archived otherwise), and the swap's confirmation is
// injected, where the operator types `swap` at a terminal.
import '../../../tests/helpers/no-chain-env.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from '../../../tests/helpers/hermetic-env.mjs';
import { hermeticGit } from '../../../tests/helpers/hermetic-git.mjs';
import { removeTree } from '../../../tests/helpers/remove-tree.mjs';
import { DISPOSITIONS_FILE, INBOX_FILE, STAGED_DIR, renderRow, validateInboxText } from '../../../plugin/scripts/memory-row-validator.mjs';
import { commitMessage, commitPaths, runSwap } from '../../../plugin/scripts/memory-swap.mjs';
import { prependPack, writePack } from '../../../lib/pack-delivery.mjs';
import { noteFor } from '../../../ops/drain.mjs';
import { INDEX_FILE } from './candidate.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
export const script = (rel) => join(REPO, rel);

/** The approved body answers the probe one way, the pending edit another, the unrelated project a third. */
export const ANSWER = Object.freeze({ approved: 'kestrel-17', pending: 'magpie-52', other: 'curlew-88' });
export const KEY = 'probe';
export const TOPIC = 'probe-lesson.md';
export const ROW = `- [Probe lesson](${TOPIC}) - When asked which bird the probe names`;
export const INDEX_HEAD = ['# Project: Cross-Session Memory', '> Index only: one row per memory, detail lives in the topic file.', ''];
export const INDEX = [...INDEX_HEAD, '## Reference', ROW, ''].join('\n');
export const topic = (answer) => `---\nname: probe-lesson\ndescription: Which bird the probe names\nmetadata:\n  type: reference\n---\n\nA synthetic lesson for the delivery probe.\n\nanswer: ${answer}\n`;
export const TASK = { id: 'T-PROBE0000001', title: 'Answer the probe question', kind: 'docs', summary: 'Say which bird the probe names.', acceptance_criteria: [{ id: 'AC1', text: 'The answer is recorded.' }] };
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** The fixture's paths and facts, filled by build(). */
export const fx = {};
/** The environment of every fixture child: the disposable operator home, a git identity of its own, no ORBIT_ or CHAIN_ facts but the fixture's. */
export let env;
export const git = (dir, args) => execFileSync('git', ['-C', dir, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
export const node = (args, { cwd, home, input } = {}) => spawnSync(process.execPath, args, { cwd, input, encoding: 'utf8', env: { ...env, ...(home ? { HOME: home } : {}) } });

/** Orbit's own answer to "where is this checkout's memory?", asked as a session under `home` would ask it. */
export function cliMemoryDir(dir, home) {
  const r = node([script('plugin/lib/claude-paths.mjs'), 'memory-dir', dir], { home });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/** `orbit memory inbox-add --topic-file`, run where an agent runs it: in the worktree, with no --memory-dir. */
export function capture({ cwd, home, answer, hook = 'When asked which bird the probe names' }) {
  const draft = join(cwd, 'lesson-draft.md');
  writeFileSync(draft, topic(answer));
  const r = node([script('plugin/scripts/memory-inbox-add.mjs'), '--topic-file', draft, '--section', 'Reference', '--file', TOPIC,
    '--name', 'Probe lesson', '--hook', hook], { cwd, home });
  rmSync(draft);
  return r;
}

/**
 * A proposal as /memory-consolidate leaves it: the four files, committed, their summary and disposition list naming
 * the inbox they drain. A queued row is placed when `proposed` carries it as queued, archived otherwise; a row with a
 * staged body (an edit to an indexed lesson) records that body's sha256, as the model records what it read.
 */
export function propose(dir, date, proposed = INDEX) {
  const inboxText = existsSync(join(dir, INBOX_FILE)) ? readFileSync(join(dir, INBOX_FILE)) : Buffer.alloc(0);
  const inbox = sha256(inboxText);
  const lines = new Set(proposed.split('\n'));
  const rows = validateInboxText(inboxText.toString('utf8'), null).rows.map((row) => {
    const staged = join(dir, STAGED_DIR, row.file);
    return { file: row.file, disposition: lines.has(renderRow(row)) ? 'placed' : 'archived', ...(existsSync(staged) ? { staged_sha256: sha256(readFileSync(staged)) } : {}) };
  });
  writeFileSync(join(dir, DISPOSITIONS_FILE), `${JSON.stringify({ inbox_sha256: inbox, rows }, null, 2)}\n`);
  mkdirSync(join(dir, '_archive'), { recursive: true });
  writeFileSync(join(dir, 'MEMORY.proposed.md'), proposed);
  writeFileSync(join(dir, '_archive/ARCHIVE.proposed.md'), '# Archive list (proposed)\n');
  writeFileSync(join(dir, 'MEMORY.proposed.summary.md'), [`# Memory consolidation proposal (${date})`, '', '## Swap commands', '', '```bash', '(', '  set -e',
    `  test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d' ' -f1)" = "${inbox}" || { echo "inbox changed since the proposal; re-run /memory-consolidate"; exit 1; }`,
    `  cp MEMORY.md _archive/MEMORY.${date}.md`, '  mv MEMORY.proposed.md MEMORY.md', '  : > MEMORY.inbox.md',
    `  git add ${commitPaths(date).join(' ')}`, `  git commit -m "${commitMessage(date)}"`, ')', '```', ''].join('\n'));
  git(dir, ['add', '--', 'MEMORY.proposed.md', '_archive/ARCHIVE.proposed.md', 'MEMORY.proposed.summary.md', DISPOSITIONS_FILE]);
  git(dir, ['commit', '-q', '-m', `memory-consolidate: propose ${date}`]);
}

/** The real swap on the waiting proposal, the operator's typed `swap` given. { code, said }: 0 swapped, 1 refused. */
export async function swap(dir) {
  const said = [];
  const code = await runSwap({ dir, env, confirm: async () => true, out: (s) => said.push(s), err: (s) => said.push(s) });
  return { code, said: said.join('\n') };
}

/** The operator's approval: a proposal, then the swap. Returns the swap's commit. */
export async function approve(dir, date, proposed = INDEX) {
  propose(dir, date, proposed);
  const r = await swap(dir);
  assert.equal(r.code, 0, r.said);
  return git(dir, ['rev-parse', 'HEAD']).trim();
}

/** The processes Orbit's hold scan sees (its OPS_PROCS file): what the swap's quiet-point check reads. */
export const setProcesses = (list) => writeFileSync(env.OPS_PROCS, JSON.stringify(list));

/**
 * What a drain appends to every brief it dispatches (noteFor in ops/drain.mjs): that it launched the task and under
 * which grant, the landing terms, and the project's own drain note. Orbit's own grant and note, as its config names
 * them, stand in for the project's.
 */
export function drainNote() {
  const { drain, landing } = JSON.parse(readFileSync(script('.orbit/config.json'), 'utf8'));
  return noteFor({ drain: { id: 'en-probe0000001', initiative: 'EN-PROBE0000001' }, task: TASK.id, attempt: 1, grantFile: drain.grant.file,
    projectNote: readFileSync(script(drain.note), 'utf8'), landing });
}

/**
 * The brief a launch hands its session today: Orbit's default, rendered by the real generator in the worktree.
 * `launch` is 'interactive' (Ops' task command), 'headless' (orbit dispatch --headless, by hand) or 'drain' (the same
 * headless dispatch, started by orbit drain with its note).
 */
export function taskBrief(mode, launch) {
  const r = node([script('ops/task_brief.mjs'), TASK.id, mode, fx.projA, 'feat/probe', fx.wtA, '1', '1', ...(launch === 'interactive' ? [] : ['headless'])],
    { cwd: fx.wtA, input: JSON.stringify({ data: [TASK] }) });
  assert.equal(r.status, 0, r.stderr);
  // _task_headless (ops/agents.zsh) appends a launch's note under this heading before dispatch_headless.mjs reads the brief.
  const brief = launch === 'drain' ? `${r.stdout.trimEnd()}\n\n## Note from the operator\n${drainNote()}` : r.stdout;
  // Mirror's and Antigravity's one turn starts with the pack dispatch wrote (lib/pack-delivery.mjs).
  return ['mirror', 'antigravity'].includes(mode) ? prependPack(fx.wtA, brief) : brief;
}

/**
 * Build the fixture: project A (main checkout, linked worktree, fresh clone) with a lesson captured from the worktree,
 * approved, then edited again so the edit is pending (staged in _staged/, since the index links the lesson); and an
 * unrelated project B with a lesson of its own.
 */
export async function build() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-memory-probe-')));
  Object.assign(fx, { base, rows: [], operator: join(base, 'operator'), device: join(base, 'second-device'), worker: join(base, 'worker'),
    projA: join(base, 'checkouts', 'project-a'), wtA: join(base, 'checkouts', 'project-a-task'), cloneA: join(base, 'checkouts', 'project-a-clone'),
    projB: join(base, 'checkouts', 'project-b') });
  for (const dir of [fx.operator, fx.device, fx.worker, join(base, 'checkouts'), join(base, 'sessions'), join(base, 'projects'), join(base, 'runs')]) mkdirSync(dir, { recursive: true });
  const gitconfig = join(base, 'gitconfig');
  writeFileSync(gitconfig, '[user]\n\tname = memory probe\n\temail = memory-probe@example.invalid\n[commit]\n\tgpgsign = false\n'
    + '[init]\n\tdefaultBranch = main\n[core]\n\thooksPath = /dev/null\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  writeFileSync(join(base, 'procs.json'), '[]');
  // No CLAUDE_CONFIG_DIR: every path below comes from HOME, as it does on an operator's machine.
  env = { ...hermeticEnv({ HOME: fx.operator, GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' }),
    ORBIT_MAIN: fx.projA, ORBIT_PROJECT: 'probe', ORBIT_BASE: 'main', CHAIN_RUNS_DIR: join(base, 'runs'),
    OPS_PROCS: join(base, 'procs.json'), OPS_CLAUDE_SESSIONS: join(base, 'sessions'), OPS_CLAUDE_PROJECTS: join(base, 'projects') };

  for (const dir of [fx.projA, fx.projB]) {
    mkdirSync(dir);
    git(dir, ['init', '-q']); hermeticGit(dir, { env });
    git(dir, ['commit', '-q', '--allow-empty', '-m', 'fixture']);
  }
  git(fx.projA, ['worktree', 'add', '-q', '-b', 'task', fx.wtA]);
  execFileSync('git', ['clone', '-q', '--no-hardlinks', fx.projA, fx.cloneA], { env, stdio: 'pipe' }); hermeticGit(fx.cloneA, { env });

  // Project A. Claude Code creates the folder and its index without git; Orbit's first write makes it a repository.
  fx.memA = cliMemoryDir(fx.projA, fx.operator);
  mkdirSync(fx.memA, { recursive: true });
  writeFileSync(join(fx.memA, INDEX_FILE), `${INDEX_HEAD.join('\n')}\n`);
  fx.firstCapture = capture({ cwd: fx.wtA, home: fx.operator, answer: ANSWER.approved });
  assert.equal(fx.firstCapture.status, 0, fx.firstCapture.stderr);
  fx.approved = await approve(fx.memA, '2026-01-05');
  fx.indexAtApproval = readFileSync(join(fx.memA, INDEX_FILE), 'utf8');
  fx.pendingCapture = capture({ cwd: fx.wtA, home: fx.operator, answer: ANSWER.pending });
  assert.equal(fx.pendingCapture.status, 0, fx.pendingCapture.stderr);

  // Project B: an index and a lesson that were there before Orbit's gate, committed by `orbit memory init`.
  fx.memB = cliMemoryDir(fx.projB, fx.operator);
  mkdirSync(fx.memB, { recursive: true });
  writeFileSync(join(fx.memB, INDEX_FILE), INDEX);
  writeFileSync(join(fx.memB, TOPIC), topic(ANSWER.other));
  const init = node([script('plugin/scripts/memory-init.mjs'), '--dir', fx.memB]);
  assert.equal(init.status, 0, init.stderr);

  // Dispatch writes the task kind's pack to the worktree; Mirror's and Antigravity's turn starts with it.
  assert.equal(writePack({ kind: TASK.kind, worktree: fx.wtA }), 'implement-docs');
  return fx;
}

/** Remove everything build() made. */
export function destroy() { if (fx.base) removeTree(fx.base); }
