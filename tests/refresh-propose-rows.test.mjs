// REFRESH's proposal rows: the picker items pickerItems builds (each card judged cold, the mechanical group apart
// from the proposals), the file edit writeProposal makes, and apply() on a temporary git repository refusing a
// proposal on a row picked to close; then the command with --propose and a failing stand-in claude.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockers, parseTask } from '../ops/backlog_cli.mjs';
import { piles } from '../ops/backlog_refresh.mjs';
import { pickerItems, propose, writeProposal } from '../ops/refresh_propose.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');

const ac = (id, f = {}) => ({ id, text: `criterion ${id}`, done: true, check: { command: 'true', expected_exit: 0 }, ...f });
const row = (id, f = {}) => ({ id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, summary: 'Why it matters.', acceptance_criteria: [], kind: null, spec: null, file: `backlog/${id.toLowerCase()}.md`, ...f });
function ledgerOf(rows, closed = {}) {
  const status = new Map([...Object.entries(closed), ...rows.map((r) => [r.id, r.status])]);
  return { rows, blockers: blockers({ rows, statusOf: (id) => status.get(id) ?? null }) };
}

/** A small backlog with one of each mechanical item and three proposals, drafted through a stubbed model. */
async function drafted() {
  const ledger = ledgerOf([
    row('T-CLOSEME00001', { title: 'Retry the flaky upload', status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')], summary: 'Uploads fail one time in fifty. Retry once.' }),
    row('T-UNBLOCKME001', { title: 'Ship the retry flag', status: 'BLOCKED', depends_on: ['T-LANDED000001'], summary: 'Waits for the landed parser.' }),
    row('T-PARSER000001', { title: 'Parse the config once' }),
    row('T-MENU00000001', { title: 'Speed up the menu', summary: 'The menu redraws on every keypress. This needs T-PARSER000001 to land first.' }),
    row('T-NOSUMMARY001', { title: 'Cache the key in ops/cache.mjs', summary: '' }),
  ], { 'T-LANDED000001': 'DONE' });
  const p = piles(ledger);
  const result = await propose({ ledger, piles: p, draft: async () => ({ proposals: [
    { row: 'T-MENU00000001', kind: 'edge', depends_on: 'T-PARSER000001' },
    { row: 'T-NOSUMMARY001', kind: 'summary', text: 'Every lookup rebuilds the key in ops/cache.mjs; build it once per run.', quote: 'Cache the key in ops/cache.mjs' },
  ] }) });
  return { ledger, p, result, items: pickerItems(ledger, p, result, { branch: 'chore/refresh-2026-11-17' }) };
}

test('a picker item can be judged cold: its card says what the row is about, what the change does, the evidence, and what accepting or rejecting does', async () => {
  const { items } = await drafted();
  const card = (key) => items.find((i) => i.key === key).card;
  const edge = card('T-MENU00000001#edge:T-PARSER000001');
  assert.match(edge, /The task: "Speed up the menu"\. The menu redraws on every keypress\./, 'what the row is about, from its own title and summary');
  assert.match(edge, /The change: T-MENU00000001 would wait on T-PARSER000001 "Parse the config once" \(TODO\): T-PARSER000001 is added to T-MENU00000001's depends_on, so T-MENU00000001 is not dispatched until T-PARSER000001 is DONE\./);
  assert.match(edge, /Why: T-MENU00000001's own words: "This needs T-PARSER000001 to land first\."/);
  assert.match(edge, /Evidence: checked: 2 of 2 pass\n {2}✓ the target is open: T-PARSER000001 is TODO[^\n]*\n {2}✓ the row's words say it waits/);
  assert.match(edge, /Accept: written to T-MENU00000001's task file on chore\/refresh-2026-11-17 and landed in the close-out pull request/);
  assert.match(edge, /Reject: T-MENU00000001's depends_on stays empty; nothing is written\./);
  const summary = card('T-NOSUMMARY001#summary');
  assert.match(summary, /The task: "Cache the key in ops\/cache\.mjs"\. It has no summary yet\./);
  assert.match(summary, /The change: writes this summary as T-NOSUMMARY001's body: "Every lookup rebuilds the key/);
  assert.match(summary, /Reject: T-NOSUMMARY001 keeps no summary, so REFRESH cannot judge it/);
  const close = card('T-CLOSEME00001');
  assert.match(close, /The task: "Retry the flaky upload"\. Uploads fail one time in fifty\./);
  assert.match(close, /The change: marks it DONE\. It is IN_REVIEW with every criterion done; REFRESH re-runs its checks on chore\/refresh-2026-11-17 first/);
  assert.match(close, /Reject: it stays IN_REVIEW/);
  assert.match(card('T-UNBLOCKME001'), /The change: status BLOCKED → TODO\. Every task it depends on \(T-LANDED000001\) is DONE\./);
  // Every card stands alone: a sentence on the row, the change, and both outcomes.
  for (const i of items) for (const part of [/The task: "/, /The change: /, /Accept: /, /Reject: /]) assert.match(i.card, part, `${i.key} lacks ${part}`);
});

test('a picker item can be judged cold: mechanical items form one group, accepted in one step, apart from the proposals that need judgement', async () => {
  const { items } = await drafted();
  assert.deepEqual(items.map((i) => [i.key, i.group]), [
    ['T-CLOSEME00001', 'mechanical'], ['T-UNBLOCKME001', 'mechanical'],
    ['T-MENU00000001#edge:T-PARSER000001', 'judgement'], ['T-NOSUMMARY001#summary', 'judgement'],
  ], 'the mechanical group first, then the proposals, best evidence first');
  for (const i of items.filter((x) => x.group === 'mechanical')) assert.match(i.card, /\(mechanical\)/);
  for (const i of items.filter((x) => x.group === 'judgement')) {
    assert.match(i.card, /\(needs your judgement\)/);
    assert.match(i.line, /\[(checked: \d+ of \d+ pass|\d+ of \d+ checks? failed|unverified)\]$/, 'its one line carries its evidence label');
  }
});

test('writeProposal writes one field and keeps the rest of the file as it was; a layout it cannot prove is refused', () => {
  const text = '---\nid: T-MENU00000001\ntitle: "Speed up the menu"\nstatus: TODO\ndepends_on: [T-OLD000000001]  \nacceptance_criteria: []\n---\n\nThe menu redraws.\n';
  const edge = writeProposal(text, { row: 'T-MENU00000001', kind: 'edge', depends_on: 'T-PARSER000001' });
  assert.equal(edge, text.replace('[T-OLD000000001]  ', '[T-OLD000000001, T-PARSER000001]'));
  const block = writeProposal('---\nid: T-MENU00000001\ndepends_on:\n  - T-OLD000000001\nstatus: TODO\n---\n\nBody.\n', { row: 'T-MENU00000001', kind: 'edge', depends_on: 'T-PARSER000001' });
  assert.deepEqual(parseTask(block).fm.depends_on, ['T-OLD000000001', 'T-PARSER000001']);
  assert.match(block, /^ {2}- T-PARSER000001\nstatus: TODO$/m);
  const criteria = writeProposal(text, { row: 'T-MENU00000001', kind: 'criteria', criteria: [
    { covers: 'behaviour-test', text: 'A test says "fast".', check: "node --test tests/menu.test.mjs" },
    { covers: 'suite-green', text: 'The suite passes.', check: 'npm test' },
  ] });
  assert.deepEqual(parseTask(criteria).fm.acceptance_criteria, [
    { id: 'AC1', covers: 'behaviour-test', text: 'A test says "fast".', check: { command: 'node --test tests/menu.test.mjs', expected_exit: 0, timeout_s: 300 } },
    { id: 'AC2', covers: 'suite-green', text: 'The suite passes.', check: { command: 'npm test', expected_exit: 0, timeout_s: 300 } },
  ]);
  assert.equal(parseTask(criteria).body, 'The menu redraws.');
  const placeholder = '---\nid: T-NOSUMMARY001\nstatus: TODO\n---\n\n(What is wrong or wanted, and why. ...)\n';
  assert.equal(writeProposal(placeholder, { row: 'T-NOSUMMARY001', kind: 'summary', text: 'Build the key once.' }), '---\nid: T-NOSUMMARY001\nstatus: TODO\n---\n\nBuild the key once.\n');
  const notes = '---\nid: T-NOSUMMARY001\nstatus: TODO\n---\n\n(What is wrong or wanted, and why. ...)\n\nA note someone left.\n';
  assert.throws(() => writeProposal(notes, { row: 'T-NOSUMMARY001', kind: 'summary', text: 'Build the key once.' }), /cannot edit safely/, 'notes below the placeholder are never replaced');
  // A row that already has criteria, or a depends_on written in a layout the line edit does not know, is never guessed at.
  const filled = '---\nid: T-MENU00000001\nacceptance_criteria:\n  - id: AC1\n    text: x\n---\n';
  assert.throws(() => writeProposal(filled, { row: 'T-MENU00000001', kind: 'criteria', criteria: [] }), /T-MENU00000001: its task file has a layout the proposal step cannot edit safely/);
  assert.throws(() => writeProposal('---\nid: T-MENU00000001\ndepends_on: T-OLD000000001\n---\n', { row: 'T-MENU00000001', kind: 'edge', depends_on: 'T-PARSER000001' }), /cannot edit safely/);
});

// ── apply() and the command on a temporary git repository ──

function task(dir, id, f = {}, body = `Why ${id} matters.`) {
  const fm = { id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, created: '2026-10-06', ...f };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  writeFileSync(join(dir, `${id.toLowerCase()}.md`), `---\n${yaml}\n---\n\n${body}\n`);
}
const passing = [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { command: 'true', expected_exit: 0 } }];
const failing = [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { command: 'exit 3', expected_exit: 0 } }];

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-propose-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  mkdirSync(home);
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_CLAUDE|OPS_CODEX)/.test(k)));
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', CHAIN_RUNS_DIR: join(base, 'runs'), CHAIN_PROGRAMS_DIR: join(base, 'programs') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Refresh Test\n\temail = refresh@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  const main = join(base, 'main'), origin = join(base, 'origin.git');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  config.commands.refresh = 'node ops/backlog_refresh.mjs --propose';
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  const dir = join(main, 'backlog');
  mkdirSync(join(dir, 'archive'), { recursive: true });
  task(join(dir, 'archive'), 'T-LANDED000001', { status: 'DONE' });
  task(dir, 'T-CLOSEME00001', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: passing });
  task(dir, 'T-FAILSCHECK01', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: failing });
  task(dir, 'T-PARSER000001', { title: 'Parse the config once' });
  task(dir, 'T-MENU00000001', { title: 'Speed up the menu' }, 'The menu redraws on every keypress. This needs T-PARSER000001 to land first.');
  git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', config.branches.base);
  // The real worktree and task gather; only the machine-wide agent probe is a controlled stand-in.
  const stubs = join(base, 'agent-probe.zsh');
  writeFileSync(stubs, '_agent_holds() {\n  print -rn -- "$REFRESH_HOLDS"\n}\n');
  env.OPS_TEST_STUBS = stubs;
  const bin = join(base, 'fake-bin');
  mkdirSync(bin);
  env.PATH = `${bin}:${env.PATH}`;
  const wt = join(base, 'wt');
  const script = (code) => spawnExited(process.execPath, ['--input-type=module', '-e', code], { cwd: main, env, encoding: 'utf8' });
  const run = (...a) => spawnExited(process.execPath, [join(OPS, 'backlog_refresh.mjs'), '--root', wt, ...a], { cwd: main, env, encoding: 'utf8' });
  return { base, bin, env, git, main, wt, script, run };
}

test('a picker item can be judged cold: a proposal on a row picked to close is refused at apply with its reason, even when the close itself is dropped', (t) => {
  const p = project(t);
  const proposals = [
    { key: 'T-CLOSEME00001#summary', row: 'T-CLOSEME00001', kind: 'summary', text: 'A summary for a row being closed.', confidence: { label: 'unverified' } },
    { key: 'T-FAILSCHECK01#edge:T-PARSER000001', row: 'T-FAILSCHECK01', kind: 'edge', depends_on: 'T-PARSER000001', confidence: { label: 'unverified' } },
    { key: 'T-MENU00000001#edge:T-PARSER000001', row: 'T-MENU00000001', kind: 'edge', depends_on: 'T-PARSER000001', confidence: { label: 'checked: 2 of 2 pass' } },
    // Accepted in the same run as the edge above, it would close a cycle with it.
    { key: 'T-PARSER000001#edge:T-MENU00000001', row: 'T-PARSER000001', kind: 'edge', depends_on: 'T-MENU00000001', confidence: { label: 'unverified' } },
  ];
  const r = p.script(`
    import { apply } from ${JSON.stringify(join(OPS, 'backlog_refresh.mjs'))};
    import { loadProject } from ${JSON.stringify(join(ROOT, 'plugin/lib/config.mjs'))};
    const out = await apply({ project: loadProject(process.cwd()), root: ${JSON.stringify(p.wt)}, land: false,
      picked: [{ id: 'T-CLOSEME00001', pile: 'closable' }, { id: 'T-FAILSCHECK01', pile: 'closable' }],
      proposals: ${JSON.stringify(proposals)} });
    console.log(JSON.stringify(out));
  `);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  const why = Object.fromEntries(out.dropped.map((d) => [d.id, d.why]));
  assert.match(why['T-CLOSEME00001#summary'], /^refused: T-CLOSEME00001 is closing in this run \(the closable pile, or picked to close\): a closing row gains no summary, criterion or dependency$/);
  assert.match(why['T-FAILSCHECK01#edge:T-PARSER000001'], /^refused: T-FAILSCHECK01 is closing in this run/, 'refused although its close is dropped');
  assert.match(why['T-FAILSCHECK01'], /AC1: `exit 3` exited 3, expected 0/);
  assert.match(why['T-PARSER000001#edge:T-MENU00000001'], /^T-MENU00000001 already waits on T-PARSER000001 \(T-MENU00000001 → T-PARSER000001\): the edge would close a cycle$/);
  assert.deepEqual(out.applied.map((a) => [a.id, a.to]), [['T-CLOSEME00001', 'DONE'], ['T-MENU00000001#edge:T-PARSER000001', 'proposal']]);
  const read = (id) => readFileSync(join(out.worktree, 'backlog', `${id.toLowerCase()}.md`), 'utf8');
  assert.equal(parseTask(read('T-CLOSEME00001')).body, 'Why T-CLOSEME00001 matters.', 'the closed row gained no summary');
  assert.deepEqual(parseTask(read('T-FAILSCHECK01')).fm.depends_on, [], 'nor the row whose close was dropped an edge');
  assert.deepEqual(parseTask(read('T-MENU00000001')).fm.depends_on, ['T-PARSER000001'], 'the open row gained its accepted edge');
  assert.deepEqual(parseTask(read('T-PARSER000001')).fm.depends_on, [], 'and its reverse was not written');
  const body = p.git('-C', out.worktree, 'log', '-1', '--format=%B');
  assert.match(body, /^Refresh the backlog: close T-CLOSEME00001; accept 1 proposal$/m);
  assert.match(body, /^- T-MENU00000001: accepted proposal: depends on T-PARSER000001 \(checked: 2 of 2 pass\)$/m);
  assert.match(body, /^- T-CLOSEME00001#summary not applied: refused: T-CLOSEME00001 is closing in this run/m);
});

test('REFRESH --propose with a failing model reports it and carries on with the plain piles', (t) => {
  const p = project(t);
  // The model boundary: a claude that fails the way a rate-limited turn does.
  writeFileSync(join(p.bin, 'claude'), '#!/bin/sh\ncat >/dev/null\necho \'{"is_error":true,"result":"rate limited, retry later"}\'\nexit 1\n');
  chmodSync(join(p.bin, 'claude'), 0o755);
  const r = p.run('--propose');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /proposal step: model call failed: rate limited, retry later; REFRESH carries on with the plain piles/);
  assert.match(r.stdout, /^closable · 2/m, 'the plain piles are printed as before');
  assert.match(r.stdout, /^proposals · 0$/m);
  assert.match(r.stderr, /no terminal to pick on: nothing changed/);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), '');
});
