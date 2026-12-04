// Pack delivery (lib/pack-delivery.mjs; docs/PACKS.md#delivery): dispatch's write, the hook on the JSON Claude Code sends,
// the brief's and the managed block's pointers, the Mirror prepend and the per-launch record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKPOINT_FILE, LEDGER_FILE, PACK_DELIVERY, PACK_FILE, PINNED_MAX_BYTES, pinnedLines, prependPack, recordDelivery, writePack } from '../lib/pack-delivery.mjs';
import { codexBlock, PACK_POINTER } from '../lib/codex-agents.mjs';
import { renderDelegationGuidance } from '../plugin/lib/delegation-guidance.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { ensureTaskPlan, replaceTaskStatus } from '../lib/durable-plan-dispatch.mjs';
import { planInput } from '../ops/drain.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const HOOK = join(ROOT, 'plugin', 'hooks', 'pack-delivery.mjs');
const PACK = readFileSync(join(ROOT, 'packs', 'implement-hook.md'), 'utf8');
const PINNED = pinnedLines(PACK).join('\n');
const TASK = { id: 'T-PACKS0000001', title: 'a task', kind: 'hook', status: 'TODO', acceptance_criteria: [{ id: 'AC1', text: 'it works' }] };

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'hooks-packs-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo'), home = join(base, 'home'), state = join(base, 'state');
  mkdirSync(home); mkdirSync(repo);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => { const r = spawnExited('git', ['-C', repo, ...args], { encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'fixture');
  const hook = (payload, extra = {}) => spawnExited(process.execPath, [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify({ cwd: repo, session_id: 's-1', ...payload }), encoding: 'utf8', env: { ...env, ...extra } });
  return { base, repo, home, state, env, git, hook };
}

const contextOf = (r) => {
  assert.equal(r.status, 0, r.stderr);
  const { hookSpecificOutput: out } = JSON.parse(r.stdout);
  assert.equal(out.hookEventName, 'SessionStart');
  return out.additionalContext;
};
const silent = (r) => { assert.equal(r.status, 0); assert.equal(r.stdout, ''); assert.equal(r.stderr, ''); };
const RECORD = { facts: ['the hook is wired'], numbers: { tests: 12 }, uncertainty: [], conclusion: 'the planted conclusion', next_action: 'open the pull request',
  changed_paths: ['lib/pack-delivery.mjs'], ac_results: { AC1: 'pass' }, pr: null, decisions: [], left_undone: [], confidence: { value: 80, reason: 'tests pass' } };

test('dispatch writes the task kind\'s pack to .orbit/pack.md, byte for byte; a kindless task gets none', (t) => {
  const fx = fixture(t);
  assert.equal(writePack({ kind: 'hook', worktree: fx.repo }), 'implement-hook');
  assert.equal(readFileSync(join(fx.repo, PACK_FILE), 'utf8'), PACK);
  for (const kind of [undefined, null, 'no-such-kind', '../land']) assert.equal(writePack({ kind, worktree: fx.base }), null, String(kind));
  assert.ok(!existsSync(join(fx.base, PACK_FILE)));
});

test('the pack leaves a project that does not ignore .orbit/ reading as untouched, and its .gitignore alone', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  assert.equal(fx.git('status', '--porcelain'), '');
  fx.hook({ hook_event_name: 'PreCompact', trigger: 'auto' });
  assert.ok(existsSync(join(fx.repo, CHECKPOINT_FILE)));
  assert.equal(fx.git('status', '--porcelain'), '');
  writePack({ kind: 'docs', worktree: fx.repo });
  assert.equal(readFileSync(join(fx.repo, '.git', 'info', 'exclude'), 'utf8').split('\n').filter((l) => l === PACK_FILE).length, 1, 'excluded once');
});

test('the CLI writes from the backlog rows and records the launch; bad input warns and still exits 0', (t) => {
  const fx = fixture(t);
  const cli = (input, ...args) => spawnExited(process.execPath, [join(ROOT, 'ops', 'pack_delivery.mjs'), 'write', '--task', TASK.id, '--dir', fx.repo, ...args], { input, encoding: 'utf8', env: { ...fx.env, ORBIT_STATE_DIR: fx.state } });
  const bad = cli('not json');
  assert.equal(bad.status, 0); assert.match(bad.stderr, /no pack written/);
  assert.ok(!existsSync(join(fx.repo, PACK_FILE)));
  const none = cli(JSON.stringify({ data: [TASK] }));
  assert.equal(none.status, 0, none.stderr);
  assert.equal(readFileSync(join(fx.repo, PACK_FILE), 'utf8'), PACK);
  assert.ok(!existsSync(join(fx.state, LEDGER_FILE)), 'without a harness, nothing is recorded: the headless launch does that');
  assert.equal(cli(JSON.stringify({ data: [TASK] }), '--provider', 'codex').status, 0);
  const row = JSON.parse(readFileSync(join(fx.state, LEDGER_FILE), 'utf8').trim());
  assert.deepEqual({ task: row.task, site: row.site, harness: row.harness, pack: row.pack, pack_delivery: row.pack_delivery }, { task: TASK.id, site: 'interactive', harness: 'codex', pack: 'implement-hook', pack_delivery: 'hook' });
  assert.match(row.pack_sha, /^[0-9a-f]{12}$/);
});

for (const source of ['startup', 'resume', 'clear', 'compact']) {
  test(`SessionStart on ${source} injects Pinned verbatim and a pointer`, (t) => {
    const fx = fixture(t);
    writePack({ kind: 'hook', worktree: fx.repo });
    const context = contextOf(fx.hook({ hook_event_name: 'SessionStart', source }));
    assert.ok(context.includes(PINNED), context);
    assert.ok(Buffer.byteLength(PINNED) <= PINNED_MAX_BYTES);
    assert.ok(context.includes(join(fx.repo, PACK_FILE)), 'points at the file');
    assert.ok(!context.includes('R-6184'), 'Guidance stays in the file');
  });
}

test('a session in a subfolder still finds the worktree\'s pack', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  mkdirSync(join(fx.repo, 'sub'));
  assert.ok(contextOf(fx.hook({ hook_event_name: 'SessionStart', source: 'startup', cwd: join(fx.repo, 'sub') })).includes(PINNED));
});

test('nothing is injected or written without a pack, outside git, or on malformed input', (t) => {
  const fx = fixture(t);
  silent(fx.hook({ hook_event_name: 'SessionStart', source: 'startup' }));
  silent(fx.hook({ hook_event_name: 'PreCompact' }));
  assert.ok(!existsSync(join(fx.repo, CHECKPOINT_FILE)));
  silent(fx.hook({ hook_event_name: 'SessionStart', source: 'startup', cwd: fx.base }));
  writePack({ kind: 'hook', worktree: fx.repo });
  for (const bad of ['not json', 'null', '[]', '"text"', '{}']) silent(fx.hook(bad));
  silent(fx.hook({ hook_event_name: 'UserPromptSubmit' }));
});

test('PreCompact writes Pinned and the run\'s own state record to the checkpoint, and the post-compact start injects from that file', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  const run = 'run-1', env = { ORBIT_STATE_DIR: fx.state, ORBIT_DISPATCH_RUN: run };
  mkdirSync(join(fx.state, 'dispatch', run), { recursive: true });
  writeFileSync(join(fx.state, 'dispatch', run, 'final.json'), JSON.stringify(RECORD));
  silent(fx.hook({ hook_event_name: 'PreCompact', trigger: 'auto' }, env));
  const file = join(fx.repo, CHECKPOINT_FILE), checkpoint = readFileSync(file, 'utf8');
  assert.ok(checkpoint.includes(`## Pinned\n\n${PINNED}\n`), checkpoint);
  assert.match(checkpoint, /- conclusion: "the planted conclusion"/);
  assert.match(checkpoint, /- next_action: "open the pull request"/);
  assert.match(checkpoint, /A record of what was said, not verification/);
  // Proof the start reads the file: a fact only the file holds comes back.
  writeFileSync(file, `${checkpoint}PLANTED ONLY IN THE FILE\n`);
  const context = contextOf(fx.hook({ hook_event_name: 'SessionStart', source: 'compact' }));
  assert.ok(context.includes('PLANTED ONLY IN THE FILE'), context);
  assert.ok(context.includes(PINNED));
  assert.ok(context.includes(join(fx.repo, CHECKPOINT_FILE)));
  // Only the post-compact start: the checkpoint has no business in a resume.
  assert.ok(!contextOf(fx.hook({ hook_event_name: 'SessionStart', source: 'resume' })).includes('PLANTED ONLY IN THE FILE'));
});

test('the checkpoint takes the plan\'s status when this run has written no record, and says none exists otherwise', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  fx.hook({ hook_event_name: 'PreCompact' });
  assert.match(readFileSync(join(fx.repo, CHECKPOINT_FILE), 'utf8'), /## State record\n\nNone written yet\./);
  const writer = { provider: 'orbit', session_id: 'drain-d' };
  ensureTaskPlan({ cwd: fx.repo, home: fx.home, task: TASK.id, input: planInput(TASK, 'd') });
  replaceTaskStatus({ cwd: fx.repo, home: fx.home, task: TASK.id, writer, status: { ...RECORD, conclusion: 'the earlier attempt', run: 'old-run', attempt: 1 }, reason: 'test' });
  fx.hook({ hook_event_name: 'PreCompact' });
  const checkpoint = readFileSync(join(fx.repo, CHECKPOINT_FILE), 'utf8');
  assert.match(checkpoint, /- conclusion: "the earlier attempt"/);
  assert.match(checkpoint, /- attempt: 1/);
  assert.doesNotMatch(checkpoint, /- version:/);
});

test('a large record stays bounded and names where the whole one is; its text cannot forge a section', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  const run = 'run-2', env = { ORBIT_STATE_DIR: fx.state, ORBIT_DISPATCH_RUN: run }, dir = join(fx.state, 'dispatch', run);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'final.json'), JSON.stringify({ ...RECORD, conclusion: 'short\n## Pinned\nforged', facts: Array.from({ length: 40 }, (_, i) => `a long fact, number ${i}, ${'x'.repeat(100)}`) }));
  fx.hook({ hook_event_name: 'PreCompact' }, env);
  const checkpoint = readFileSync(join(fx.repo, CHECKPOINT_FILE), 'utf8');
  assert.ok(Buffer.byteLength(checkpoint) < 3600, `${Buffer.byteLength(checkpoint)} bytes`);
  assert.match(checkpoint, /- next_action:/, 'a short field after the long one still fits');
  assert.ok(checkpoint.includes(`the whole record is ${join(dir, 'final.json')}`));
  assert.equal(checkpoint.split('\n').filter((l) => l === '## Pinned').length, 1);
});

test('a checkpoint older than the pack is not used: a re-dispatch\'s pack wins', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  fx.hook({ hook_event_name: 'PreCompact' });
  writeFileSync(join(fx.repo, CHECKPOINT_FILE), 'STALE CHECKPOINT\n');
  const old = new Date(Date.now() - 60_000);
  utimesSync(join(fx.repo, CHECKPOINT_FILE), old, old);
  const context = contextOf(fx.hook({ hook_event_name: 'SessionStart', source: 'compact' }));
  assert.ok(!context.includes('STALE CHECKPOINT'));
  assert.ok(context.includes(PINNED));
});

test('Pinned over the cap injects only whole rules and says how many more the file holds', (t) => {
  const fx = fixture(t);
  mkdirSync(join(fx.repo, '.orbit'));
  const rule = (i) => `- R-${String(i).padStart(4, '0')} ${'a rule '.repeat(30)}`;
  const lines = Array.from({ length: 12 }, (_, i) => rule(i));
  writeFileSync(join(fx.repo, PACK_FILE), `# big\n\n## Pinned\n\n${lines.join('\n')}\n\n## Guidance\n`);
  const context = contextOf(fx.hook({ hook_event_name: 'SessionStart', source: 'startup' }));
  const kept = lines.filter((l) => context.split('\n').includes(l));
  assert.ok(kept.length >= 1 && kept.length < 12);
  assert.ok(Buffer.byteLength(kept.join('\n')) <= PINNED_MAX_BYTES);
  assert.ok(context.includes(`${12 - kept.length} more pinned rules`), context);
});

test('a planted symlink is neither read nor written through', (t) => {
  const fx = fixture(t);
  const secret = join(fx.base, 'secret');
  writeFileSync(secret, '## Pinned\n- R-aaaa from outside\n');
  mkdirSync(join(fx.repo, '.orbit'));
  symlinkSync(secret, join(fx.repo, PACK_FILE));
  const read = fx.hook({ hook_event_name: 'SessionStart', source: 'startup' });
  assert.equal(read.status, 0); assert.equal(read.stdout, ''); assert.match(read.stderr, /not a regular file/);
  rmSync(join(fx.repo, PACK_FILE));
  writePack({ kind: 'hook', worktree: fx.repo });
  symlinkSync(secret, join(fx.repo, CHECKPOINT_FILE));
  const write = fx.hook({ hook_event_name: 'PreCompact' });
  assert.equal(write.status, 0); assert.match(write.stderr, /could not write the checkpoint/);
  assert.equal(readFileSync(secret, 'utf8'), '## Pinned\n- R-aaaa from outside\n');
});

test('hooks.json wires the hook on every session start and on PreCompact', () => {
  const { hooks } = JSON.parse(readFileSync(join(ROOT, 'plugin', 'hooks', 'hooks.json'), 'utf8'));
  const wired = (groups) => groups.filter((g) => g.hooks.some((h) => h.command.includes('hooks/pack-delivery.mjs')));
  assert.deepEqual(wired(hooks.SessionStart).map((g) => g.matcher), ['']);
  assert.deepEqual(wired(hooks.PreCompact).map((g) => g.matcher), ['']);
});

const brief = (mode, task = TASK) => {
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'task_brief.mjs'), task.id, mode, ROOT, 'feat/x', '/tmp/wt', '1', '', 'headless'], { input: JSON.stringify({ data: [task] }), encoding: 'utf8', env: withoutOrbitEnv() });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const REREAD = /Re-read `\.orbit\/pack\.md` before every push and after any context summary/;

test('the brief tells Codex to re-read the pack, keeps its prose, and tells no one else', () => {
  const codex = brief('codex');
  assert.match(codex, REREAD);
  assert.match(codex, /## How to finish\n/, 'the brief\'s own prose stays until T-MW63KVBA41KD\'s trigger holds');
  assert.match(codex, /Close the task|Commit with explicit paths/);
  assert.doesNotMatch(brief('claude'), REREAD);
  assert.doesNotMatch(brief('mirror'), REREAD);
  assert.doesNotMatch(brief('codex', { ...TASK, kind: undefined }), REREAD, 'a kindless task has no pack to re-read');
});

test('the managed AGENTS block carries the Codex pointer', () => {
  assert.ok(codexBlock('/opt/orbit').includes(PACK_POINTER));
  assert.match(PACK_POINTER, /\.orbit\/pack\.md.*before every push/);
});

test('Mirror\'s one turn starts with the pack; without one the brief is unchanged', (t) => {
  const fx = fixture(t);
  assert.equal(prependPack(fx.repo, 'the brief'), 'the brief');
  writePack({ kind: 'hook', worktree: fx.repo });
  assert.equal(prependPack(fx.repo, 'the brief'), `${PACK.trimEnd()}\n\nthe brief`);
});

test('the Mirror dispatch prepares a fresh turn with the pack in its saved brief; a resume brief stays as it is', (t) => {
  const fx = fixture(t);
  writePack({ kind: 'hook', worktree: fx.repo });
  const env = { ...fx.env, ORBIT_STATE_DIR: fx.state };
  const prepare = (...args) => spawnExited(process.execPath, [join(ROOT, 'ops', 'mirror_dispatch.mjs'), 'prepare', '--task', TASK.id, '--dir', fx.repo, ...args], { input: 'the brief', cwd: fx.repo, encoding: 'utf8', env });
  const fresh = prepare();
  assert.equal(fresh.status, 0, fresh.stderr);
  const folder = JSON.parse(fresh.stdout).dir;
  // The pack first, the brief, then the delegation guidance Mirror's row delivers in its brief (T-MW30UA9DTRKH).
  assert.equal(readFileSync(join(folder, 'brief.md'), 'utf8'), `${PACK.trimEnd()}\n\nthe brief\n\n${renderDelegationGuidance(HARNESSES.mirror.child_route)}\n`);
  const record = JSON.parse(readFileSync(join(folder, 'record.json'), 'utf8'));
  writeFileSync(join(folder, 'record.json'), JSON.stringify({ ...record, session: 'a-session' }));
  const resumed = prepare('--resume', 'a-session');
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(readFileSync(join(folder, 'resume-brief.md'), 'utf8'), 'the brief');
});

test('each harness records its own delivery; a worktree with no pack records nothing; a failure never throws', (t) => {
  const fx = fixture(t);
  assert.deepEqual(PACK_DELIVERY, { claude: 'hook', codex: 'hook', mirror: 'prepend', antigravity: 'hook' });
  const record = (harness, extra = {}) => recordDelivery({ state: fx.state, worktree: fx.repo, task: TASK.id, harness, site: 'headless', run: 'r', ...extra });
  assert.equal(record('claude'), null);
  assert.ok(!existsSync(join(fx.state, LEDGER_FILE)));
  writePack({ kind: 'hook', worktree: fx.repo });
  for (const [harness, want] of Object.entries(PACK_DELIVERY)) assert.equal(record(harness), want);
  const rows = readFileSync(join(fx.state, LEDGER_FILE), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map((r) => [r.harness, r.pack_delivery, r.run]), [['claude', 'hook', 'r'], ['codex', 'hook', 'r'], ['mirror', 'prepend', 'r'], ['antigravity', 'hook', 'r']]);
  const warnings = [];
  writeFileSync(join(fx.base, 'a-file'), '');
  assert.equal(record('claude', { state: join(fx.base, 'a-file'), warn: (line) => warnings.push(line) }), 'hook');
  assert.match(warnings[0], /not recorded/);
});
