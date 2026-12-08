// orbit bugbash approve (docs/BUGBASH.md, "Approve"), driven as the operator runs it: bin/orbit on an adopted fixture
// project with a bare origin, a temporary HOME, a hunt run folder written as a hunt leaves it, and stub claude, orbit and
// gh executables on PATH (the process boundaries: the cross-check provider, headroom and GitHub). Reproducers replay
// through the real ops/einstein_replay.mjs: contained on macOS, `not run` where no containment exists, never on the host.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { parseTask } from '../ops/backlog_cli.mjs';
import { parsePlan } from '../ops/bugbash_format.mjs';
import { pendingTest } from '../ops/bugbash_approve.mjs';
import { appendTaskFrontMatter } from '../ops/mint_land.mjs';

const orbit = resolve('bin/orbit');
const BACKLOG_CLI = resolve('ops/backlog_cli.mjs');
const RUN = '2026-12-08-static-records-1a2b3c4d';
const EXISTING = 'BF-MXEXISTING01', HELD = 'BF-MXBLOCKED001';
const sha = text => createHash('sha256').update(text).digest('hex');

const bfTask = (id, { status = 'TODO', title = `Defect ${id}`, blocked = null } = {}) => `---
id: ${id}
title: "${title}"
type: BF
status: ${status}
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: ${blocked ? JSON.stringify(blocked) : 'null'}
created: 2026-12-01
origin: { by: operator, via: seedling, note: "an earlier report" }
acceptance_criteria: []
---

The earlier report of ${id}.
`;

// The reproducers a hunter leaves: each runs from the repository root (process.cwd()) and fails on HEAD.
const REPRODUCERS = {
  'add.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { add } = await import(pathToFileURL(join(process.cwd(), 'app.mjs')).href);
test('add adds', () => assert.equal(add(2, 3), 5));
`,
  // A reproducer that would write outside its scratch folder: contained, the write never lands.
  'escape.test.mjs': (sentinel) => `import test from 'node:test';
import { writeFileSync } from 'node:fs';
test('escape', () => { console.log('REPLAY-MARKER'); writeFileSync(${JSON.stringify(sentinel)}, 'escaped'); throw new Error('still failing'); });
`,
  'expect.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
test('a style preference', () => assert.equal('tabs', 'spaces'));
`,
};

const finding = (id, extra) => ({ id, title: `Finding ${id}`, source: 'static', task: null, kind: 'bugfix', expected: 'add returns the sum', actual: 'add returns the difference',
  expectationSource: 'docs/APP.md#add', reproducer: null, crossCheck: null, severity: 'high', confidence: 'high', points: 2, cluster: 'arith', dedupe: { matches: [], verdict: 'new' }, ...extra });

function planText(runDir, sentinel) {
  const files = { 'add.test.mjs': REPRODUCERS['add.test.mjs'], 'escape.test.mjs': REPRODUCERS['escape.test.mjs'](sentinel), 'expect.test.mjs': REPRODUCERS['expect.test.mjs'] };
  mkdirSync(join(runDir, 'reproducers'), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(runDir, 'reproducers', name), text);
  const repro = name => ({ path: `reproducers/${name}`, command: `node --test reproducers/${name}`, sha256: sha(files[name]) });
  const findings = [
    finding('F1', { title: 'add subtracts', reproducer: repro('add.test.mjs') }),
    finding('F2', { title: 'Existing defect re-triaged', source: 'open-bf', task: EXISTING, kind: 'investigation', expectationSource: 'ambiguous — the report names no spec', dedupe: { matches: [EXISTING], verdict: 'existing-open-bf' } }),
    finding('F3', { title: 'escape attempt', reproducer: repro('escape.test.mjs'), cluster: 'escape' }),
    finding('F4', { title: 'style preference', reproducer: repro('expect.test.mjs'), expectationSource: 'a reviewer said so', cluster: 'style' }),
  ];
  const front = { run: RUN, focus: null, sources: ['static', 'open-bf'], hunter: 'codex', recordsSnapshot: null,
    policy: { maxAttempts: 2, ladder: ['opus-high', 'astra-high'], rungReserveUsd: { 'opus-high': 10, 'astra-high': 10 }, budgetUsdPerBug: 20, budgetUsdPerBash: 40, exceptionExpires: '2099-01-01T00:00:00.000Z' } };
  const yaml = v => JSON.stringify(v, null, 2);
  return `---\n${yaml(front)}\n---\n\n# Bugbash plan\n\n## Coverage\n\nScanned static at HEAD.\n\n## Findings\n\n\`\`\`yaml\n${yaml(findings)}\n\`\`\`\n\n## Excluded\n\n- ${HELD}: BLOCKED.\n`;
}

function fixture(t, { verdicts = {}, panelGate = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-approve-')));
  ownedProcesses(t, root);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), main = join(root, 'project'), bin = join(root, 'bin'), ideas = join(root, 'ideas'), state = join(root, 'state');
  for (const d of [home, main, bin]) mkdirSync(d, { recursive: true });
  const env = { ...withoutOrbitEnv(hermeticEnv({ HOME: home })), HOME: home, XDG_CONFIG_HOME: join(home, '.config'), CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, // path-allow: real git and node against the scratch project; claude, orbit and gh are stubs
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', ORBIT_IDEAS: ideas, ORBIT_STATE_DIR: state,
    CALLS: join(root, 'calls.jsonl'), GH_STATE: join(root, 'gh.json'), VERDICTS: JSON.stringify(verdicts) };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Fixture\n email = fixture@example.invalid\n');
  const git = (...args) => { const r = spawnExited('git', args, { cwd: main, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trimEnd(); };
  adoptFixture(main, { base: 'main', adapter: false, chain: false, extra: {
    backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', operator: 'operator' }, paths: { ideas, worktrees: join(root, 'wt') },
    einstein: { provider: 'codex', budgetUsd: 3, agentMinutes: 1, replay: { timeoutSeconds: 20 } }, socrates: { specPanelGate: panelGate },
    landing: { authority: 'agents' }, yolo: { migrations: 'none' } } });
  mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops/backlog_cli.mjs'), '// built-in marker\n');
  writeFileSync(join(main, '.gitignore'), '.orbit/*\n!.orbit/config.json\n');
  writeFileSync(join(main, 'app.mjs'), 'export const add = (a, b) => a - b;\n');
  writeFileSync(join(main, 'backlog', `${EXISTING.toLowerCase()}.md`), bfTask(EXISTING));
  writeFileSync(join(main, 'backlog', `${HELD.toLowerCase()}.md`), bfTask(HELD, { status: 'BLOCKED', blocked: 'waits on a vendor fix' }));
  git('init', '-q', '-b', 'main'); hermeticGit(main); git('add', '.'); git('commit', '-qm', 'base');
  const origin = join(root, 'origin.git'); git('init', '-q', '--bare', origin); hermeticGit(origin);
  git('remote', 'add', 'origin', origin); git('push', '-qu', 'origin', 'main');
  // The hunt run folder, as orbit bugbash hunt leaves it.
  const runDir = join(ideas, 'bugbash', RUN), sentinel = join(root, 'escaped.txt');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'PLAN.md'), planText(runDir, sentinel));
  const inventory = { run: RUN, openBf: { status: 'read', candidates: [{ id: EXISTING, title: `Defect ${EXISTING}`, status: 'TODO', owner: 'agent' }],
    excluded: [{ id: HELD, title: `Defect ${HELD}`, status: 'BLOCKED', owner: 'agent', reason: 'BLOCKED: waits on a vendor fix' }], closed: [] } };
  writeFileSync(join(runDir, 'INVENTORY.md'), `# inventory\n\n\`\`\`json\n${JSON.stringify(inventory, null, 2)}\n\`\`\`\n`);
  const script = (name, body) => writeFileSync(join(bin, name), `#!${process.execPath}\n${body}`, { mode: 0o755 });
  script('orbit', 'console.log(JSON.stringify({ block: [], warn: [] }));');
  // The cross-check provider: it reads its brief, logs it, and writes the verdicts VERDICTS names (default: confirm,
  // supported, cited) for every finding the brief lists.
  script('claude', `const fs=require('fs'), path=require('path'), brief=process.argv.at(-1);
fs.appendFileSync(process.env.CALLS, JSON.stringify({ tool: 'claude', argv: process.argv.slice(2, -1), brief }) + '\\n');
const dir=brief.match(/^Cross-check folder: (.+)$/m)[1], ids=[...brief.matchAll(/^### (F\\d+) /gm)].map(m=>m[1]);
const set=JSON.parse(process.env.VERDICTS||'{}');
const items=ids.map(id=>{ const [verdict='confirm', expectation='supported', citation='docs/APP.md#add']=set[id]||[]; return '- id: '+id+'\\n  verdict: '+verdict+'\\n  expectation: '+expectation+'\\n  citation: '+(citation===null?'null':JSON.stringify(citation))+'\\n  reason: checked '+id; });
fs.writeFileSync(path.join(dir,'CROSSCHECK.md'), '# Cross-check\\n\\n\\x60\\x60\\x60yaml\\n'+items.join('\\n')+'\\n\\x60\\x60\\x60\\n');
console.log(JSON.stringify({ subtype: 'success', result: 'done', total_cost_usd: 0.1 }));`);
  script('codex', 'console.error("the hunter is codex: the checker must be the other provider"); process.exit(9);');
  writeFileSync(env.GH_STATE, JSON.stringify({}));
  script('gh', `const fs=require('fs'), a=process.argv.slice(2), s=JSON.parse(fs.readFileSync(process.env.GH_STATE));
const body=a.includes('--body-file') ? fs.readFileSync(a[a.indexOf('--body-file')+1]==='-'?0:a[a.indexOf('--body-file')+1],'utf8') : null;
fs.appendFileSync(process.env.CALLS, JSON.stringify({ tool: 'gh', argv: a, body }) + '\\n');
const out=x=>console.log(JSON.stringify(x)), save=()=>fs.writeFileSync(process.env.GH_STATE, JSON.stringify(s));
if (s.error === a.slice(0,2).join(' ')) { console.error('fixture GitHub failure'); process.exit(1); }
if (a[0]==='repo') out({ nameWithOwner: 'fixture/project', mergeCommitAllowed: true, squashMergeAllowed: false, rebaseMergeAllowed: false });
else if (a[1]==='list') out(s.pr ? [s.pr] : []);
else if (a[1]==='create') { s.pr={ number: 7, state: 'OPEN', baseRefName: a[a.indexOf('--base')+1], headRefName: a[a.indexOf('--head')+1], url: 'https://example.invalid/pull/7' }; save(); console.log(s.pr.url); }
else if (a[1]==='view') out(s.pr);
else if (a[1]==='edit') {}
else process.exit(99);`);
  const run = (args = [], extra = {}) => spawnExited(orbit, ['bugbash', 'approve', RUN, ...args], { cwd: main, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60000 });
  const calls = tool => (existsSync(env.CALLS) ? readFileSync(env.CALLS, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(c => c.tool === tool) : []); // safety-allow: calls are read after the CLI and its stubs have exited
  const setGh = patch => writeFileSync(env.GH_STATE, JSON.stringify({ ...JSON.parse(readFileSync(env.GH_STATE)), ...patch }));
  const plan = () => parsePlan(readFileSync(join(runDir, 'PLAN.md'), 'utf8'));
  const approveState = join(state, 'bugbash', 'approve', RUN);
  return { root, home, main, env, git, run, calls, setGh, plan, runDir, sentinel, origin, approveState };
}
const ok = r => assert.equal(r.status, 0, `${r.stderr}${r.stdout}`);
const listing = dir => (existsSync(dir) ? readdirSync(dir, { recursive: true }).sort() : []);

test('cross-check replays each reproducer under containment, never on the host, and records the other provider\'s verdicts in the plan', t => {
  const f = fixture(t, { verdicts: { F3: ['refute', 'supported'] } });
  ok(f.run(['--cross-check']));
  // Contained: the escaping write never landed, whether Seatbelt ran it or no containment let it run at all.
  assert.ok(!existsSync(f.sentinel), 'a reproducer wrote outside its scratch folder');
  const replays = JSON.parse(readFileSync(join(f.approveState, 'crosscheck.json'), 'utf8')).replays;
  if (replays.F3.exit === null) assert.match(replays.F3.reading, /^not run — containment unavailable/);
  else { assert.notEqual(replays.F3.exit, 0); assert.match(replays.F3.reading, /REPLAY-MARKER/); assert.match(replays.F3.reading, /EPERM|not permitted/); }
  assert.match(replays.F2.reading, /^not run — no reproducer/);
  // The checker is the other provider, one read-only turn, and it was sent each finding with its bounded replay output.
  const [turn, ...more] = f.calls('claude');
  assert.deepEqual(more, []);
  assert.ok(!turn.argv.includes('--dangerously-skip-permissions'));
  assert.match(turn.brief, /hunted by codex/);
  for (const id of ['F1', 'F2', 'F3', 'F4']) assert.match(turn.brief, new RegExp(`^### ${id} `, 'm'));
  assert.match(turn.brief, /Expectation source \(the hunter's citation\): docs\/APP\.md#add/);
  assert.match(turn.brief, /Contained replay on HEAD: (not run|exit \d+)/);
  // Each finding's crossCheck is recorded in the plan.
  const byId = Object.fromEntries(f.plan().findings.map(x => [x.id, x.crossCheck]));
  assert.deepEqual(byId.F1, { provider: 'claude', verdict: 'confirm', expectation: 'supported', reason: 'checked F1', citation: 'docs/APP.md#add' });
  assert.equal(byId.F3.verdict, 'refute');
});

test('a refuted reproducer is excluded by default', t => {
  const f = fixture(t, { verdicts: { F3: ['refute', 'supported'] } });
  ok(f.run(['--cross-check']));
  const r = f.run(['--check', '--json', '--include', 'F1']); ok(r);
  const p = JSON.parse(r.stdout);
  assert.ok(!p.members.some(m => m.id === 'F3'));
  assert.match(p.excluded.find(e => e.id === 'F3').reasons.join('\n'), /the cross-check \(claude\) refuted it: checked F3/);
  // The operator may still include it; the reasons travel with it.
  const included = JSON.parse(f.run(['--check', '--json', '--include', 'F3']).stdout).members.find(m => m.id === 'F3');
  assert.match(included.includedDespite.join('\n'), /refuted/);
});

test('an unsupported expectation is excluded by default', t => {
  // F4's checker finds its source unsupported; F1's checker calls it supported but cites nothing, which is unclear.
  const f = fixture(t, { verdicts: { F4: ['confirm', 'unsupported'], F1: ['confirm', 'supported', null] } });
  ok(f.run(['--cross-check']));
  assert.equal(f.plan().findings.find(x => x.id === 'F1').crossCheck.expectation, 'unclear');
  const p = JSON.parse(f.run(['--check', '--json']).stdout);
  assert.match(p.excluded.find(e => e.id === 'F4').reasons.join('\n'), /found its expectation unsupported/);
  assert.match(p.excluded.find(e => e.id === 'F1').reasons.join('\n'), /expectation unclear: checked F1 \(no citation for the expectation, so unclear\)/);
});

test('--check prints the initiative that would be minted and writes nothing; an unchecked plan is never shown', t => {
  const f = fixture(t);
  const before = () => ({ plan: readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'), state: listing(join(f.root, 'state')), refs: f.git('for-each-ref'), status: f.git('status', '--porcelain'), run: listing(f.runDir) });
  const unchecked = before();
  const refused = f.run(['--check']);
  assert.equal(refused.status, 1); assert.match(refused.stderr, /has not been cross-checked: run orbit bugbash approve .* --cross-check first/);
  assert.deepEqual(before(), unchecked);
  ok(f.run(['--cross-check']));
  const checked = before();
  const r = f.run(['--check', '--include', 'F1', '--include', HELD, '--drop', 'F3', '--drop', 'F4', '--points', 'F1=3', '--policy', 'maxAttempts=1']); ok(r);
  assert.match(r.stdout, /Initiative \(new EN\): Bugbash .*, 3 member\(s\)/);
  assert.match(r.stdout, new RegExp(`depends_on: F1 \\(new BF\\), ${EXISTING}, ${HELD}`));
  assert.match(r.stdout, /F1 {2}new BF {2}add subtracts {2}points 3/);
  assert.match(r.stdout, /checker \(claude\): confirm, expectation supported, cites docs\/APP\.md#add/);
  assert.match(r.stdout, new RegExp(`pending test: tests/bugbash/${RUN}-f1\\.test\\.mjs \\(todo\\)`));
  assert.match(r.stdout, new RegExp(`${HELD} {2}existing BF[\\s\\S]*included by the operator despite: BLOCKED: waits on a vendor fix`));
  assert.match(r.stdout, /Policy:\n {2}maxAttempts: 1\n/);
  assert.match(r.stdout, /F4 {2}style preference: dropped by the operator/);
  assert.match(r.stdout, /--check: nothing written\./);
  assert.deepEqual(before(), checked);
  // An edit the plan format refuses, or one naming nothing, is reported and approves nothing.
  const bad = f.run(['--check', '--policy', 'maxAttempts=9', '--drop', 'F9']);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /policy\.maxAttempts/); assert.match(bad.stdout, /F9 is neither a finding/);
});

test('approve refuses inside an agent session', t => {
  const f = fixture(t);
  ok(f.run(['--cross-check']));
  const checked = { state: listing(join(f.root, 'state')), refs: f.git('for-each-ref') };
  for (const marker of [{ CLAUDECODE: '1' }, { CODEX_THREAD_ID: 'thread' }, { ORBIT_DISPATCH_RUN: 'run-1' }]) {
    for (const args of [['--approve', '--include', 'F1'], []]) {
      const r = f.run(args, marker);
      assert.equal(r.status, 1, JSON.stringify(marker));
      assert.match(r.stderr, /approval is the operator's act: run orbit bugbash approve from your own terminal, not inside an agent session/);
    }
  }
  assert.deepEqual({ state: listing(join(f.root, 'state')), refs: f.git('for-each-ref') }, checked);
  // Reviewing stays open to anyone, and interactive approval needs the operator's terminal.
  ok(f.run(['--check', '--include', 'F1'], { CLAUDECODE: '1' }));
  const piped = f.run([]);
  assert.equal(piped.status, 1); assert.match(piped.stderr, /interactive approval needs a terminal/);
});

test('an approved plan mints one bugbash initiative with its new BF, the re-triaged open BF and a pending reproducer, resuming after a failed publication', t => {
  const f = fixture(t, { panelGate: true });
  ok(f.run(['--cross-check']));
  // The first attempt pushes its branch and fails to open the pull request; the rerun resumes the same attempt.
  f.setGh({ error: 'pr create' });
  const first = f.run(['--approve', '--include', 'F1', '--drop', 'F3', '--drop', 'F4']);
  assert.equal(first.status, 1, first.stdout); assert.match(first.stderr, /fixture GitHub failure/);
  // Other edits cannot replace a recorded approval.
  const other = f.run(['--approve', '--include', 'F1']);
  assert.equal(other.status, 1); assert.match(other.stderr, /already recorded .* with other edits/);
  f.setGh({ error: null });
  const second = f.run(['--approve', '--include', 'F1', '--drop', 'F3', '--drop', 'F4']); ok(second);
  assert.match(second.stdout, /resuming the mint of the approval recorded at/);
  const [pr] = f.calls('gh').filter(c => c.argv[1] === 'create');
  assert.equal(f.calls('gh').filter(c => c.argv[1] === 'create').length, 2, 'the failed create and the resumed one');
  const branch = pr.argv[pr.argv.indexOf('--head') + 1];
  assert.equal(f.git('rev-list', '--count', `origin/main..origin/${branch}`), '1');
  const changed = f.git('diff', '--name-status', 'origin/main', `origin/${branch}`).split('\n').map(l => l.split('\t'));
  const added = changed.filter(([s]) => s === 'A').map(([, p]) => p), modified = changed.filter(([s]) => s === 'M').map(([, p]) => p);
  assert.deepEqual(modified, [`backlog/${EXISTING.toLowerCase()}.md`]);
  const show = p => f.git('show', `origin/${branch}:${p}`);
  const tasks = added.filter(p => p.startsWith('backlog/')).map(p => parseTask(show(p)));
  const en = tasks.find(x => x.fm.type === 'EN'), bf = tasks.find(x => x.fm.type === 'BF');
  assert.equal(tasks.length, 2, 'one initiative and one new BF, the existing BF not duplicated');
  assert.deepEqual(added.filter(p => !p.startsWith('backlog/')).sort(), [`tests/bugbash/${RUN}-f1.reproducer.mjs`, `tests/bugbash/${RUN}-f1.test.mjs`]);
  // The initiative: members as depends_on, the bugbash policy block and the operator's approval.
  assert.deepEqual(en.fm.depends_on, [bf.fm.id, EXISTING]);
  assert.equal(en.fm.bugbash.run, RUN); assert.equal(en.fm.bugbash.checker, 'claude'); assert.equal(en.fm.bugbash.approved.by, 'operator');
  assert.deepEqual(en.fm.bugbash.policy.ladder, ['opus-high', 'astra-high']);
  assert.match(en.body, /## Excluded at approval[\s\S]*F3: escape attempt: dropped by the operator/);
  // The new BF carries expected, actual, expectation source, reproducer path and command, and the cross-check verdict.
  assert.equal(bf.fm.kind, 'bugfix'); assert.equal(bf.fm.points, 2);
  for (const line of ['- Expected: add returns the sum', '- Actual: add returns the difference', '- Expectation source: docs/APP.md#add',
    `- Reproducer: \`tests/bugbash/${RUN}-f1.reproducer.mjs\`, command \`node --test tests/bugbash/${RUN}-f1.reproducer.mjs\``,
    '- Cross-check (claude): confirm, expectation supported, cites docs/APP.md#add: checked F1', `- Initiative: [${en.fm.id}](${en.fm.id.toLowerCase()}.md)`]) assert.ok(bf.body.includes(line), line);
  assert.match(bf.fm.acceptance_criteria[0].check.command, new RegExp(`node --test tests/bugbash/${RUN}-f1\\.test\\.mjs && ! grep -q bugbash-pending`));
  // The re-triaged BF keeps its front matter, origin included, and gains the evidence section.
  const was = parseTask(f.git('show', `origin/main:backlog/${EXISTING.toLowerCase()}.md`)), now = parseTask(show(`backlog/${EXISTING.toLowerCase()}.md`));
  assert.deepEqual(now.fm, was.fm);
  assert.ok(now.body.startsWith(was.body.trim()));
  assert.match(now.body, new RegExp(`## Bugbash finding F2[\\s\\S]*Initiative: \\[${en.fm.id}\\]`));
  // The reproducer is committed byte for byte, pending behind the todo marker; the PR records the operator's approval.
  assert.equal(show(`tests/bugbash/${RUN}-f1.reproducer.mjs`), REPRODUCERS['add.test.mjs'].trimEnd());
  assert.match(show(`tests/bugbash/${RUN}-f1.test.mjs`), new RegExp(`\\{ todo: 'bugbash-pending: ${bf.fm.id}' \\}`));
  assert.match(f.calls('gh').find(c => c.argv[1] === 'create' && c.body).body, /Spec panel gate: operator approval \(orbit bugbash approve .* at .*\) \[type EN; multi-task wave/);
  // Backlog lint passes on the minted tree.
  const clone = join(f.root, 'clone');
  assert.equal(spawnExited('git', ['clone', '-q', '--no-local', '-b', branch, f.origin, clone], { env: f.env }).status, 0); hermeticGit(clone);
  const lint = spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' });
  ok(lint);
});

test('a re-triaged BF gets its pending-reproducer criterion', async t => {
  const { bugbashPolicy } = await import('../lib/router/attempts.mjs');
  const { reproducersTouched } = await import('../plugin/lib/bugbash-reproducer.mjs');
  const retriaged = (f, { preCommit } = {}) => {
    if (preCommit) preCommit();
    const plan = parsePlan(readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'));
    const f1 = plan.findings.find(x => x.id === 'F1');
    const f2 = plan.findings.find(x => x.id === 'F2');
    Object.assign(f2, { kind: 'bugfix', expectationSource: 'docs/APP.md#add', reproducer: f1.reproducer });
    const front = { run: RUN, focus: plan.focus, sources: plan.sources, hunter: plan.hunter, recordsSnapshot: plan.recordsSnapshot, policy: plan.policy };
    writeFileSync(join(f.runDir, 'PLAN.md'),
      `---\n${JSON.stringify(front, null, 2)}\n---\n\n# Bugbash plan\n\n## Coverage\n\n${plan.coverage}\n\n## Findings\n\n\`\`\`yaml\n${JSON.stringify(plan.findings, null, 2)}\n\`\`\`\n\n## Excluded\n\n${plan.excluded}\n`);
    ok(f.run(['--cross-check']));
    ok(f.run(['--approve', '--include', 'F2', '--drop', 'F1', '--drop', 'F3', '--drop', 'F4']));
    const [pr] = f.calls('gh').filter(c => c.argv[1] === 'create');
    const branch = pr.argv[pr.argv.indexOf('--head') + 1];
    const show = p => f.git('show', `origin/${branch}:${p}`);
    const clone = join(f.root, 'clone-retriaged');
    assert.equal(spawnExited('git', ['clone', '-q', '--no-local', '-b', branch, f.origin, clone], { env: f.env }).status, 0); hermeticGit(clone);
    return { branch, show, clone, pendingPath: `tests/bugbash/${RUN}-f2.test.mjs` };
  };

  await t.test('bare open BF gets kind, regression criterion, suite-green, lint, ready, ac mark and ladder policy', t => {
    const f = fixture(t);
    const { branch, show, clone, pendingPath } = retriaged(f);
    const was = parseTask(f.git('show', `origin/main:backlog/${EXISTING.toLowerCase()}.md`));
    const now = parseTask(show(`backlog/${EXISTING.toLowerCase()}.md`));
    assert.deepEqual(now.fm.origin, was.fm.origin);
    assert.equal(now.fm.points, was.fm.points);
    assert.equal(now.fm.kind, 'bugfix');
    assert.ok(now.body.startsWith(was.body.trim()));
    assert.match(now.body, /## Bugbash finding F2/);
    assert.match(show(pendingPath), new RegExp(`\\{ todo: 'bugbash-pending: ${EXISTING}' \\}`));
    const reg = now.fm.acceptance_criteria.find(ac => ac.check?.command === `node --test ${pendingPath} && ! grep -q bugbash-pending ${pendingPath}`);
    assert.ok(reg, `expected regression criterion for ${pendingPath}, got ${JSON.stringify(now.fm.acceptance_criteria)}`);
    assert.deepEqual([reg.id, reg.covers, reg.check.expected_exit], ['AC1', 'regression-test', 0]);
    const suiteAc = now.fm.acceptance_criteria.find(ac => ac.covers === 'suite-green');
    assert.deepEqual([suiteAc.id, suiteAc.check.command], ['AC2', 'node --test']);
    assert.deepEqual(reproducersTouched({
      changed: [`backlog/${EXISTING.toLowerCase()}.md`],
      read: (rev, p) => (rev === 'head' ? show(p) : f.git('show', `origin/main:${p}`)),
      baseRev: 'base', headRev: 'head',
    }), [pendingPath]);
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'ready', EXISTING], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'ac', EXISTING, reg.id], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    assert.equal(parseTask(readFileSync(join(clone, 'backlog', `${EXISTING.toLowerCase()}.md`), 'utf8')).fm.acceptance_criteria[0].done, true);
    const pol = bugbashPolicy(clone, EXISTING);
    assert.equal(pol?.error, undefined);
    assert.equal(pol?.policy?.reproducer, pendingPath);
  });

  await t.test('open BF with existing criteria and spec appends next AC and maps spec.outputs under requireSpec', t => {
    const f = fixture(t);
    const { show, clone, pendingPath } = retriaged(f, { preCommit: () => {
      const cfg = JSON.parse(readFileSync(join(f.main, '.orbit/config.json'), 'utf8'));
      cfg.backlog.requireSpec = true;
      writeFileSync(join(f.main, '.orbit/config.json'), JSON.stringify(cfg));
      writeFileSync(join(f.main, 'backlog', `${EXISTING.toLowerCase()}.md`), `---
id: ${EXISTING}
title: "Defect ${EXISTING}"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator, via: seedling, note: "an earlier report" }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Existing regression check
    check:
      command: node --test app.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: Suite passes
    check:
      command: node --test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: app.mjs }
  outputs:
    - { kind: path, ref: app.mjs, ac: [AC1] }
  effects:
    writes: [app.mjs]
  consequence: low
  complexity: ordinary
---

The earlier report of ${EXISTING}.
`);
      f.git('add', '.'); f.git('commit', '-qm', 'existing BF with spec'); f.git('push', '-qu', 'origin', 'main');
    } });
    const now = parseTask(show(`backlog/${EXISTING.toLowerCase()}.md`));
    assert.equal(now.fm.acceptance_criteria.length, 3);
    assert.equal(now.fm.acceptance_criteria[0].id, 'AC1');
    assert.equal(now.fm.acceptance_criteria[1].id, 'AC2');
    assert.deepEqual(now.fm.acceptance_criteria[2], {
      id: 'AC3', covers: 'regression-test',
      text: `The pending reproducer ${pendingPath} passes with its todo marker removed: add returns the sum`,
      check: { command: `node --test ${pendingPath} && ! grep -q bugbash-pending ${pendingPath}`, expected_exit: 0 },
    });
    assert.deepEqual(now.fm.spec.outputs, [
      { kind: 'path', ref: 'app.mjs', ac: ['AC1'] },
      { kind: 'path', ref: pendingPath, ac: ['AC3'] },
    ]);
    // the fix un-marks the pending test: it is in the write set, or checkScopeEscape refuses the fix
    assert.deepEqual(now.fm.spec.effects.writes, ['app.mjs', pendingPath]);
    assert.equal(now.fm.spec.consequence, 'low');
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'ready', EXISTING], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    const pol = bugbashPolicy(clone, EXISTING);
    assert.equal(pol?.error, undefined);
    assert.equal(pol?.policy?.reproducer, pendingPath);
  });

  await t.test('open BF with another valid kind keeps its kind and omits foreign covers', t => {
    const f = fixture(t);
    const { show, clone, pendingPath } = retriaged(f, { preCommit: () => {
      writeFileSync(join(f.main, 'backlog', `${EXISTING.toLowerCase()}.md`), `---
id: ${EXISTING}
title: "Defect ${EXISTING}"
type: BF
status: TODO
owner: agent
stream: implement
kind: ops-view
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: View tested
    check: { command: node --test view.test.mjs, expected_exit: 0 }
  - id: AC2
    covers: docs-updated
    text: Docs updated
    check: { command: test -f docs/OPS-MENU.md, expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: Suite passes
    check: { command: node --test, expected_exit: 0 }
---

An ops-view BF.
`);
      f.git('add', '.'); f.git('commit', '-qm', 'ops-view BF'); f.git('push', '-qu', 'origin', 'main');
    } });
    const now = parseTask(show(`backlog/${EXISTING.toLowerCase()}.md`));
    assert.equal(now.fm.kind, 'ops-view');
    const reg = now.fm.acceptance_criteria[3];
    assert.equal(reg.id, 'AC4');
    assert.equal(reg.covers, undefined);
    assert.equal(reg.check.command, `node --test ${pendingPath} && ! grep -q bugbash-pending ${pendingPath}`);
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    ok(spawnExited(process.execPath, [BACKLOG_CLI, 'ready', EXISTING], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
    assert.equal(bugbashPolicy(clone, EXISTING)?.policy?.reproducer, pendingPath);
  });
});

test('a re-triaged BF with a complete block or single-line flow spec gets the pending test in its writes', () => {
  const pending = `tests/bugbash/${RUN}-f2.test.mjs`;
  const update = (spec) => ({
    id: EXISTING, file: `backlog/${EXISTING.toLowerCase()}.md`, append: '## Bugbash',
    criterion: { covers: 'regression-test', text: 'Repro passes', check: { command: `node --test ${pending} && ! grep -q bugbash-pending ${pending}`, expected_exit: 0 } },
    ...(spec ? { spec } : {}),
  });
  const task = (specLines) => `---
id: ${EXISTING}
title: "Defect ${EXISTING}"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Earlier check
    check: { command: node --test app.test.mjs, expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: Suite passes
    check: { command: node --test, expected_exit: 0 }
${specLines}
---

The earlier report.
`;
  const specOf = (text) => parseTask(text).fm.spec;

  // a complete block spec: the pending test joins writes and outputs; nothing on a High-tier glob, consequence stays
  const block = specOf(appendTaskFrontMatter(task('spec:\n  outputs:\n    - { kind: path, ref: app.mjs, ac: [AC1] }\n  effects:\n    writes: [app.mjs]\n  consequence: low\n  complexity: ordinary'), update(), [], null));
  assert.deepEqual(block.effects.writes, ['app.mjs', pending]);
  assert.deepEqual(block.outputs, [{ kind: 'path', ref: 'app.mjs', ac: ['AC1'] }, { kind: 'path', ref: pending, ac: ['AC3'] }]);
  assert.equal(block.consequence, 'low');

  // a single-line flow spec, with the finding's own narrow target on a High-tier glob: merged in order and promoted
  const flow = 'spec: { outputs: [{ kind: path, ref: app.mjs, ac: [AC1] }], effects: { writes: [app.mjs], changes: [cli-surface] }, consequence: low, complexity: ordinary }';
  const flowed = specOf(appendTaskFrontMatter(task(flow), update({ effects: { writes: ['lib/router/seat.mjs', 'app.mjs'] } }), [], null));
  assert.deepEqual(flowed.effects, { writes: ['app.mjs', 'lib/router/seat.mjs', pending], changes: ['cli-surface'] });
  assert.deepEqual(flowed.outputs.at(-1), { kind: 'path', ref: pending, ac: ['AC3'] });
  assert.equal(flowed.consequence, 'high');
  assert.equal(flowed.complexity, 'ordinary');

  // a finding that declares high consequence promotes it; a write glob already covering the pending test adds nothing
  const declared = specOf(appendTaskFrontMatter(task('spec:\n  effects:\n    writes: [app.mjs, tests/bugbash/**]\n  consequence: low\n  complexity: ordinary'), update({ consequence: 'high' }), [], null));
  assert.deepEqual(declared.effects.writes, ['app.mjs', 'tests/bugbash/**']);
  assert.equal(declared.consequence, 'high');

  // failure mode: a merge past MAX_WRITE_PATHS is refused, never written
  const twelve = Array.from({ length: 12 }, (_, i) => `src/f${i}.mjs`).join(', ');
  assert.throws(() => appendTaskFrontMatter(task(`spec:\n  effects:\n    writes: [${twelve}]\n  consequence: low\n  complexity: ordinary`), update(), [], null),
    /spec\.effects\.writes would have 13 paths, above 12/);
  // failure mode: a multi-line flow spec still cannot be edited safely
  assert.throws(() => appendTaskFrontMatter(task('spec: { effects: { writes: [app.mjs] },\n  consequence: low, complexity: ordinary }'), update(), [], null), /cannot edit safely/);
});

test('a pending reproducer fails only once un-marked', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-pending-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(join(root, 'app.mjs'), 'export const add = (a, b) => a - b;\n');
  const paths = { test: 'tests/bugbash/run-f1.test.mjs', reproducer: 'tests/bugbash/run-f1.reproducer.mjs' };
  mkdirSync(join(root, 'tests/bugbash'), { recursive: true });
  writeFileSync(join(root, paths.reproducer), REPRODUCERS['add.test.mjs']);
  const f = finding('F1', { title: 'add subtracts', reproducer: { path: 'reproducers/add.test.mjs', command: 'node --test reproducers/add.test.mjs', sha256: sha(REPRODUCERS['add.test.mjs']) } });
  const text = pendingTest({ run: 'run', finding: f, id: 'BF-MXFIXTURE001', paths });
  writeFileSync(join(root, paths.test), text);
  const env = hermeticEnv({ PATH: `${dirname(process.execPath)}:/usr/bin:/bin` }); // path-allow: node and sh run the fixture's own test files
  delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
  const suite = () => spawnExited(process.execPath, ['--test'], { cwd: root, env, encoding: 'utf8', timeout: 60000 });
  const pending = suite();
  assert.equal(pending.status, 0, pending.stdout + pending.stderr);
  assert.match(pending.stdout, /todo 1/);
  const unmarked = text.replace(/\{ todo: '[^']*' \}, /, '');
  assert.notEqual(unmarked, text);
  writeFileSync(join(root, paths.test), unmarked);
  const failing = suite();
  assert.notEqual(failing.status, 0, failing.stdout);
  assert.match(failing.stdout, /add adds|5 !== -1|-1 !== 5|Expected values to be strictly equal/);
  // Fixed, the un-marked reproducer passes.
  writeFileSync(join(root, 'app.mjs'), 'export const add = (a, b) => a + b;\n');
  assert.equal(suite().status, 0);
});

test('a plan file that does not name its run, or a run id that walks out of the pool, is refused', t => {
  const f = fixture(t);
  const walk = spawnExited(orbit, ['bugbash', 'approve', '../outside', '--check'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(walk.status, 1); assert.match(walk.stderr, /is not a run id/);
  writeFileSync(join(f.runDir, 'PLAN.md'), readFileSync(join(f.runDir, 'PLAN.md'), 'utf8').replace(`"run": "${RUN}"`, '"run": "another-run"'));
  const foreign = f.run(['--cross-check']);
  assert.equal(foreign.status, 1); assert.match(foreign.stderr, /names run another-run/);
  assert.deepEqual(f.calls('claude'), []);
  const usage = spawnExited(orbit, ['bugbash', 'approve', RUN, '--check', '--approve'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(usage.status, 64);
});

test('the checker\'s verdict file is parsed strictly: an omitted or malformed verdict is unclear', async () => {
  const { parseVerdicts } = await import('../ops/bugbash_approve.mjs');
  const plan = { findings: [{ id: 'F1' }, { id: 'F2' }, { id: 'F3' }] };
  const v = parseVerdicts('```yaml\n- id: F1\n  verdict: confirm\n  expectation: supported\n  citation: docs/A.md\n  reason: ok\n- id: F2\n  verdict: maybe\n  expectation: supported\n  reason: x\n```\n', plan, 'codex');
  assert.equal(v.F1.verdict, 'confirm');
  assert.deepEqual([v.F2.verdict, v.F2.reason], ['unclear', 'the cross-check returned a malformed verdict for this finding']);
  assert.deepEqual([v.F3.verdict, v.F3.reason], ['unclear', 'the cross-check returned no verdict for this finding']);
  assert.ok(Object.values(v).every(x => x.provider === 'codex'));
});

test('bugfix approval passes lint and readiness under backlog.requireSpec', async t => {
  const { backlogOf, ledger } = await import('../ops/backlog_cli.mjs');
  const { classify } = await import('../ops/drain.mjs');
  const { checkWellScoped } = await import('../lib/task-readiness.mjs');
  const f = fixture(t);
  const cfg = JSON.parse(readFileSync(join(f.main, '.orbit/config.json'), 'utf8'));
  cfg.backlog.requireSpec = true;
  writeFileSync(join(f.main, '.orbit/config.json'), JSON.stringify(cfg));
  f.git('add', '.orbit/config.json');
  f.git('commit', '-qm', 'enable backlog.requireSpec');
  f.git('push', '-qu', 'origin', 'main');

  // Re-triage F2 (bare spec-less open BF) as a confirmed bugfix alongside new bugfix finding F1.
  const plan = parsePlan(readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'));
  const f1 = plan.findings.find(x => x.id === 'F1');
  const f2 = plan.findings.find(x => x.id === 'F2');
  Object.assign(f2, { kind: 'bugfix', expectationSource: 'docs/APP.md#add', reproducer: f1.reproducer });
  const front = { run: RUN, focus: plan.focus, sources: plan.sources, hunter: plan.hunter, recordsSnapshot: plan.recordsSnapshot, policy: plan.policy };
  writeFileSync(join(f.runDir, 'PLAN.md'),
    `---\n${JSON.stringify(front, null, 2)}\n---\n\n# Bugbash plan\n\n## Coverage\n\n${plan.coverage}\n\n## Findings\n\n\`\`\`yaml\n${JSON.stringify(plan.findings, null, 2)}\n\`\`\`\n\n## Excluded\n\n${plan.excluded}\n`);

  ok(f.run(['--cross-check']));
  ok(f.run(['--approve', '--include', 'F1', '--include', 'F2', '--drop', 'F3', '--drop', 'F4']));

  const [pr] = f.calls('gh').filter(c => c.argv[1] === 'create');
  const branch = pr.argv[pr.argv.indexOf('--head') + 1];
  const clone = join(f.root, 'clone-require-spec');
  assert.equal(spawnExited('git', ['clone', '-q', '--no-local', '-b', branch, f.origin, clone], { env: f.env }).status, 0); hermeticGit(clone);

  const lint = spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' });
  ok(lint);

  const newBfName = readdirSync(join(clone, 'backlog')).find(n => /^bf-.*\.md$/.test(n) && n !== `${EXISTING.toLowerCase()}.md` && n !== `${HELD.toLowerCase()}.md`);
  assert.ok(newBfName, 'expected newly minted BF task file');
  const newBfId = parseTask(readFileSync(join(clone, 'backlog', newBfName), 'utf8')).fm.id;

  const cloneLedger = ledger(backlogOf(clone, { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }));
  const states = classify({
    scope: { members: [newBfId, EXISTING], folded: [] },
    rows: cloneLedger.all,
    statusOf: cloneLedger.statusOf,
    requireSpec: true,
  });

  for (const id of [newBfId, EXISTING]) {
    const ready = spawnExited(process.execPath, [BACKLOG_CLI, 'ready', id, '--json'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' });
    ok(ready);
    const verdict = JSON.parse(ready.stdout).data;
    assert.equal(verdict.ready, true, `${id} not ready: ${JSON.stringify(verdict)}`);
    assert.deepEqual(verdict.reasons, []);
    const fm = parseTask(readFileSync(join(clone, 'backlog', `${id.toLowerCase()}.md`), 'utf8')).fm;
    assert.equal(fm.kind, 'bugfix');
    assert.ok(fm.spec && typeof fm.spec === 'object', `${id} missing spec`);
    assert.ok(Array.isArray(fm.spec.effects?.writes) && fm.spec.effects.writes.length > 0, `${id} missing spec.effects.writes`);
    assert.ok(Array.isArray(fm.spec.outputs) && fm.spec.outputs.some(o => o.ac?.includes('AC1')), `${id} missing mapped spec.outputs`);
    assert.ok(['low', 'high'].includes(fm.spec.consequence), `${id} invalid spec.consequence`);
    assert.ok(['small', 'ordinary', 'complex', 'consequential'].includes(fm.spec.complexity), `${id} invalid spec.complexity`);
    assert.equal(states.get(id)?.state, 'free', `${id} drain state: ${JSON.stringify(states.get(id))}`);
    assert.equal(checkWellScoped(cloneLedger.all.find(r => r.id === id)).ok, true);
  }
});

test('finding-supplied spec and starter-spec existing BF merge cleanly, while malformed finding or update specs are refused', async t => {
  const { validatePlan, formatPlan } = await import('../ops/bugbash_format.mjs');
  const { renderHuntBrief } = await import('../ops/bugbash_brief.mjs');
  const { mintFrom } = await import('../ops/mint_land.mjs');
  const f = fixture(t);
  const cfg = JSON.parse(readFileSync(join(f.main, '.orbit/config.json'), 'utf8'));
  cfg.backlog.requireSpec = true;
  writeFileSync(join(f.main, '.orbit/config.json'), JSON.stringify(cfg));
  // Existing BF has pre-existing AC1 + suite-green AC2 and an unfilled starter spec block.
  writeFileSync(join(f.main, 'backlog', `${EXISTING.toLowerCase()}.md`), `---
id: ${EXISTING}
title: "Defect ${EXISTING}"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator, via: seedling, note: "an earlier report" }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Earlier check
    check:
      command: node --test app.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: Suite passes
    check:
      command: node --test
      expected_exit: 0
spec:
  effects:
    writes: []
  consequence: unfilled
  complexity: unfilled
---

The earlier report of ${EXISTING}.
`);
  f.git('add', '.');
  f.git('commit', '-qm', 'requireSpec and starter BF');
  f.git('push', '-qu', 'origin', 'main');

  const plan = parsePlan(readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'));
  const f1 = plan.findings.find(x => x.id === 'F1');
  const f2 = plan.findings.find(x => x.id === 'F2');
  f1.spec = {
    inputs: [{ kind: 'path', ref: 'app.mjs' }],
    effects: { writes: ['app.mjs'], changes: ['cli-surface'] },
    capabilities: { required: ['node-tests'], tier_hint: 'standard' },
    consequence: 'low',
    complexity: 'ordinary',
  };
  Object.assign(f2, {
    kind: 'bugfix',
    expectationSource: 'docs/APP.md#add',
    reproducer: f1.reproducer,
    spec: {
      effects: { writes: ['app.mjs'] },
      consequence: 'high',
      complexity: 'complex',
    },
  });
  const front = { run: RUN, focus: plan.focus, sources: plan.sources, hunter: plan.hunter, recordsSnapshot: plan.recordsSnapshot, policy: plan.policy };
  writeFileSync(join(f.runDir, 'PLAN.md'),
    formatPlan({ ...plan, ...front, policy: plan.policy }));

  ok(f.run(['--cross-check']));
  const checkOut = f.run(['--check', '--include', 'F1', '--include', 'F2']);
  ok(checkOut);
  assert.match(checkOut.stdout, /spec: writes app\.mjs; consequence low; complexity ordinary/);
  assert.match(checkOut.stdout, /spec: writes app\.mjs; consequence high; complexity complex/);

  ok(f.run(['--approve', '--include', 'F1', '--include', 'F2', '--drop', 'F3', '--drop', 'F4']));
  const [pr] = f.calls('gh').filter(c => c.argv[1] === 'create');
  const branch = pr.argv[pr.argv.indexOf('--head') + 1];
  const clone = join(f.root, 'clone-supplied-spec');
  assert.equal(spawnExited('git', ['clone', '-q', '--no-local', '-b', branch, f.origin, clone], { env: f.env }).status, 0); hermeticGit(clone);

  ok(spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
  const newBfName = readdirSync(join(clone, 'backlog')).find(n => /^bf-.*\.md$/.test(n) && n !== `${EXISTING.toLowerCase()}.md` && n !== `${HELD.toLowerCase()}.md`);
  const newBf = parseTask(readFileSync(join(clone, 'backlog', newBfName), 'utf8')).fm;
  assert.deepEqual(newBf.spec.inputs, [{ kind: 'path', ref: 'app.mjs' }]);
  assert.deepEqual(newBf.spec.effects, { writes: ['app.mjs', `tests/bugbash/${RUN}-f1.test.mjs`], changes: ['cli-surface'] });
  assert.deepEqual(newBf.spec.outputs, [{ kind: 'path', ref: `tests/bugbash/${RUN}-f1.test.mjs`, ac: ['AC1'] }]);
  assert.deepEqual(newBf.spec.capabilities, { required: ['node-tests'], tier_hint: 'standard' });
  assert.equal(newBf.spec.consequence, 'low');
  assert.equal(newBf.spec.complexity, 'ordinary');

  const existingBf = parseTask(readFileSync(join(clone, 'backlog', `${EXISTING.toLowerCase()}.md`), 'utf8')).fm;
  assert.deepEqual(existingBf.spec.effects.writes, ['app.mjs', `tests/bugbash/${RUN}-f2.test.mjs`]);
  assert.deepEqual(existingBf.spec.outputs, [{ kind: 'path', ref: `tests/bugbash/${RUN}-f2.test.mjs`, ac: ['AC3', 'AC1'] }]);
  assert.equal(existingBf.spec.consequence, 'high');
  assert.equal(existingBf.spec.complexity, 'complex');

  ok(spawnExited(process.execPath, [BACKLOG_CLI, 'ready', newBf.id], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
  ok(spawnExited(process.execPath, [BACKLOG_CLI, 'ready', EXISTING], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));

  const brief = renderHuntBrief({
    provider: 'claude', main: f.main, run: RUN, runDir: f.runDir, ops: resolve('ops'),
    inventory: { sources: ['static'], skipped: [], focus: null, since: null, records: { status: 'skipped', reason: 'test' }, openBf: { status: 'skipped', reason: 'test' } },
  });
  assert.match(brief, /optional `spec` block[\s\S]*effects\.writes/);

  // Failure modes: validatePlan refuses malformed, unfilled, unsafe, or oversized finding specs.
  const basePlan = parsePlan(readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'));
  const badSpecs = [
    ['not a mapping', 'bad', /spec must be a mapping/],
    ['empty writes', { effects: { writes: [] } }, /effects\.writes: required/],
    ['unfilled consequence', { effects: { writes: ['app.mjs'] }, consequence: 'unfilled' }, /the starter is unfilled/],
    ['extraction complexity', { effects: { writes: ['app.mjs'] }, complexity: 'extraction' }, /complexity: one of/],
    ['unscoped wildcard', { effects: { writes: ['**'] } }, /unscoped target \*\*/],
    ['parent traversal write', { effects: { writes: ['../outside.mjs'] } }, /safe relative path/],
    ['more than 11 writes', { effects: { writes: Array.from({ length: 12 }, (_, i) => `src/f${i}.mjs`) } }, /at most 11 path/],
    ['unknown capability', { effects: { writes: ['app.mjs'] }, capabilities: { required: ['magic'] } }, /capabilities\.required: magic/],
    ['outputs with ac in PLAN.md', { effects: { writes: ['app.mjs'] }, outputs: [{ kind: 'path', ref: 'app.mjs', ac: ['AC1'] }] }, /criterion ids are assigned at approval/],
  ];
  for (const [label, spec, pattern] of badSpecs) {
    const bad = { ...basePlan, findings: [{ ...basePlan.findings[0], spec }] };
    const verdict = validatePlan(bad, { now: Date.parse('2026-12-08T00:00:00.000Z') });
    assert.equal(verdict.ok, false, label);
    assert.ok(verdict.errors.some(e => pattern.test(e)), `${label}: ${JSON.stringify(verdict.errors)}`);
  }

  // Failure modes: mintFrom refuses spec without criterion, invalid update.spec, and uneditable spec flow layout.
  const draftPath = join(f.root, 'draft.md');
  writeFileSync(draftPath, `---\ntitle: "Synthetic BF"\ntype: BF\nkind: bugfix\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\nblocked_reason: null\nspec:\n  outputs:\n    - { kind: path, ref: tests/bugbash/x.test.mjs, ac: [AC1] }\n  effects:\n    writes: [tests/bugbash/x.test.mjs]\n  consequence: low\n  complexity: ordinary\nacceptance_criteria:\n  - id: AC1\n    covers: regression-test\n    text: passes\n    check: { command: "node --test tests/bugbash/x.test.mjs && ! grep -q bugbash-pending tests/bugbash/x.test.mjs", expected_exit: 0 }\n  - id: AC2\n    covers: suite-green\n    text: suite\n    check: { command: "node --test", expected_exit: 0 }\n---\n\nBody.\n`);
  const pendingTestFile = 'tests/bugbash/x.test.mjs';
  const criterion = { covers: 'regression-test', text: 'Repro passes', check: { command: `node --test ${pendingTestFile} && ! grep -q bugbash-pending ${pendingTestFile}`, expected_exit: 0 } };
  const baseExtras = { tests: [{ path: pendingTestFile, text: '// pending\n' }] };
  assert.throws(
    () => mintFrom({ from: [draftPath], cwd: f.main, operatorApproval: { command: 'orbit bugbash approve test', at: '2026-12-08T00:00:00.000Z', tty: true },
      bugbash: { ...baseExtras, updates: [{ id: EXISTING, append: '## Bugbash', spec: { effects: { writes: ['app.mjs'] } } }] } }),
    /names spec without a criterion/,
  );
  assert.throws(
    () => mintFrom({ from: [draftPath], cwd: f.main, operatorApproval: { command: 'orbit bugbash approve test', at: '2026-12-08T00:00:00.000Z', tty: true },
      bugbash: { ...baseExtras, updates: [{ id: EXISTING, append: '## Bugbash', criterion, spec: { effects: { writes: ['../escape.mjs'] } } }] } }),
    /safe relative path/,
  );

  // Uneditable multi-line flow spec layout is refused before publishing anything.
  writeFileSync(join(f.main, 'backlog', `${EXISTING.toLowerCase()}.md`), bfTask(EXISTING).replace('acceptance_criteria: []', 'spec: {\n  consequence: unfilled\n}\nacceptance_criteria: []'));
  f.git('add', '.'); f.git('commit', '-qm', 'uneditable flow spec'); f.git('push', '-qu', 'origin', 'main');
  assert.throws(
    () => mintFrom({ from: [draftPath], cwd: f.main, operatorApproval: { command: 'orbit bugbash approve test', at: '2026-12-08T00:00:00.000Z', tty: true },
      bugbash: { ...baseExtras, updates: [{ id: EXISTING, append: '## Bugbash', criterion }] } }),
    /cannot edit safely/,
  );
});

test('re-typed T-* type: BF tasks mint cleanly, non-BF updates refuse before writing approval.json, and --plan-sha256 guards TOCTOU under approve.lock', t => {
  const f = fixture(t);
  const T_RETYPED = 'T-MXRETYPED001';
  const T_PLAIN = 'T-MXPLAIN00002';
  writeFileSync(join(f.main, 'backlog', `${T_RETYPED.toLowerCase()}.md`), bfTask(T_RETYPED));
  writeFileSync(join(f.main, 'backlog', `${T_PLAIN.toLowerCase()}.md`), bfTask(T_PLAIN).replace('type: BF', 'type: T'));
  f.git('add', '.'); f.git('commit', '-qm', 'add re-typed T-* BF and plain T-* tasks'); f.git('push', '-qu', 'origin', 'main');

  const plan = parsePlan(readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'));
  const f1 = plan.findings.find(x => x.id === 'F1');
  const f2 = plan.findings.find(x => x.id === 'F2');
  const f3 = plan.findings.find(x => x.id === 'F3');
  Object.assign(f2, { task: T_RETYPED, kind: 'bugfix', expectationSource: 'docs/APP.md#add', reproducer: f1.reproducer, dedupe: { matches: [T_RETYPED], verdict: 'existing-open-bf' } });
  Object.assign(f3, { source: 'open-bf', task: T_PLAIN, kind: 'investigation', expectationSource: null, reproducer: null, dedupe: { matches: [T_PLAIN], verdict: 'existing-open-bf' } });
  const front = { run: RUN, focus: plan.focus, sources: plan.sources, hunter: plan.hunter, recordsSnapshot: plan.recordsSnapshot, policy: plan.policy };
  writeFileSync(join(f.runDir, 'PLAN.md'),
    `---\n${JSON.stringify(front, null, 2)}\n---\n\n# Bugbash plan\n\n## Coverage\n\n${plan.coverage}\n\n## Findings\n\n\`\`\`yaml\n${JSON.stringify(plan.findings, null, 2)}\n\`\`\`\n\n## Excluded\n\n${plan.excluded}\n`);

  ok(f.run(['--cross-check']));
  const planSha = sha(readFileSync(join(f.runDir, 'PLAN.md'), 'utf8'));

  // --plan-sha256 without --approve is a usage error (exit 64).
  const badUsage = f.run(['--check', '--plan-sha256', planSha]);
  assert.equal(badUsage.status, 64);

  // Mismatched --plan-sha256 refuses before writing approval.json.
  const wrongSha = f.run(['--approve', '--plan-sha256', '0'.repeat(64), '--include', 'F1', '--drop', 'F3', '--drop', 'F4']);
  assert.equal(wrongSha.status, 1);
  assert.match(wrongSha.stderr, /changed since review/);
  assert.equal(existsSync(join(f.approveState, 'approval.json')), false);

  // bugbashExtras validation refuses non-BF T- task BEFORE writing approval.json or drafts.
  const badTask = f.run(['--approve', '--plan-sha256', planSha, '--include', 'F3', '--drop', 'F1', '--drop', 'F2', '--drop', 'F4']);
  assert.equal(badTask.status, 1);
  assert.match(badTask.stderr, /T-MXPLAIN00002 is not a BF task id/);
  assert.equal(existsSync(join(f.approveState, 'approval.json')), false);
  assert.equal(existsSync(join(f.approveState, 'drafts')), false);

  // Matching --plan-sha256 with re-typed T-* BF succeeds and records minted metadata in approval.json.
  ok(f.run(['--approve', '--plan-sha256', planSha, '--include', 'F1', '--include', 'F2', '--drop', 'F3', '--drop', 'F4']));
  assert.ok(existsSync(join(f.approveState, 'approval.json')));
  const approval = JSON.parse(readFileSync(join(f.approveState, 'approval.json'), 'utf8'));
  assert.equal(approval.planSha256, planSha);
  assert.equal(approval.minted?.pr, 7);
  assert.match(approval.minted?.initiative ?? '', /^EN-/);
  assert.ok(Array.isArray(approval.minted?.tasks) && approval.minted.tasks.includes(approval.minted.initiative));

  const [pr] = f.calls('gh').filter(c => c.argv[1] === 'create');
  const branch = pr.argv[pr.argv.indexOf('--head') + 1];
  assert.match(f.git('show', `origin/${branch}:backlog/${T_RETYPED.toLowerCase()}.md`), /## Bugbash finding F2/);
  const clone = join(f.root, 'clone-retyped-t');
  assert.equal(spawnExited('git', ['clone', '-q', '--no-local', '-b', branch, f.origin, clone], { env: f.env }).status, 0); hermeticGit(clone);
  ok(spawnExited(process.execPath, [BACKLOG_CLI, 'lint'], { cwd: clone, env: { ...f.env, ORBIT_BACKLOG_DIR: 'backlog' }, encoding: 'utf8' }));
});

test('interactive CLI REPL repairs cooked TTY flags, wraps TTY proposals, prints one-line summaries with show, and exits cleanly on Return, Ctrl+C, Ctrl+D, and EOF', async t => {
  const { PassThrough } = await import('node:stream');
  const { interactive, renderProposal } = await import('../ops/bugbash_approve.mjs');
  const { ptyRunFixture } = await import('./helpers/pty-run.mjs');
  const { textCols } = await import('../ops/markdown_view.mjs');
  const { stripVTControlCharacters } = await import('node:util');

  // 1. Stream EOF on interactive() returns null without hanging.
  const input = new PassThrough(), output = new PassThrough();
  let written = '';
  output.on('data', d => { written += d.toString('utf8'); });
  const fakePlan = parsePlan(readFileSync(join(fixture(t).runDir, 'PLAN.md'), 'utf8'));
  const fakeBuild = e => ({
    run: RUN, hunter: 'codex', checker: 'claude', policy: { ...fakePlan.policy, ...e.policy },
    members: e.drop?.includes('F1') ? [] : [{ id: 'F1', kind: 'new-bf', task: null, title: 'add subtracts', points: 2, depends_on: [], finding: fakePlan.findings[0], replay: null }],
    excluded: [], errors: e.drop?.includes('F1') ? ['nothing to mint'] : [],
  });
  const pending = interactive({ run: RUN }, { drop: [], include: [], points: {}, policy: {} }, { input, output, build: fakeBuild });
  input.end();
  assert.equal(await pending, null);
  assert.match(written, /show \| approve \| quit/);

  // 2. Real python3 PTY tests: Return (\r) after -icrnl -isig -opost, wrapped TTY vs unwrapped --check, Ctrl+C, Ctrl+D.
  const pty = ptyRunFixture(mkdtempSync(join(tmpdir(), 'bugbash-approve-pty-')));
  t.after(() => pty.cleanup());

  const runPty = (fx, steps, preCmd = 'stty cols 52 rows 24 -icrnl -isig -opost') => {
    const py = `
import fcntl, json, os, select, shlex, struct, sys, termios, time
sys.path.insert(0, ${JSON.stringify(resolve('tests/helpers'))})
from open_view_processes import fork
pre, cmd, steps = sys.argv[1], json.loads(sys.argv[2]), json.loads(sys.argv[3])
pid, fd = fork()
if pid == 0:
    os.execvp('sh', ['sh', '-c', f'{pre}; exec ' + ' '.join(shlex.quote(x) for x in cmd)])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 24, 52, 0, 0))
out, st, ended, cursor, deadline = b'', None, False, 0, time.monotonic() + 20
for wait_marker, send_bytes in steps:
    mark = wait_marker.encode()
    idx = out.find(mark, cursor)
    while idx < 0:
        if time.monotonic() >= deadline:
            os.killpg(pid, 9); os.waitpid(pid, 0); os.close(fd)
            raise SystemExit(f'missing marker {wait_marker!r} after cursor {cursor} in {out.decode(errors="replace")!r}')
        if select.select([fd], [], [], 0.05)[0]:
            try: d = os.read(fd, 65536)
            except OSError: d = b''
            if not d:
                ended = True
                break
            out += d
        idx = out.find(mark, cursor)
    if ended:
        break
    cursor = idx + len(mark)
    if send_bytes:
        os.write(fd, send_bytes.encode())
while not ended and time.monotonic() < deadline:
    if select.select([fd], [], [], 0.05)[0]:
        try: d = os.read(fd, 65536)
        except OSError: d = b''
        if not d:
            ended = True
            break
        out += d
    done, wstatus = os.waitpid(pid, os.WNOHANG)
    if done == pid:
        st = wstatus
        while select.select([fd], [], [], 0.05)[0]:
            try: d = os.read(fd, 65536)
            except OSError: d = b''
            if not d: break
            out += d
        break
if st is None:
    if ended:
        _, st = os.waitpid(pid, 0)
    else:
        try: os.killpg(pid, 9)
        except (ProcessLookupError, PermissionError): pass
        _, st = os.waitpid(pid, 0)
        os.close(fd)
        raise SystemExit(f'child did not exit; out={out.decode(errors="replace")!r}')
attrs = termios.tcgetattr(fd)
os.close(fd)
sys.stdout.write(json.dumps({
    'exit': os.waitstatus_to_exitcode(st),
    'out': out.decode('utf-8', 'replace'),
    'icrnl': bool(attrs[0] & termios.ICRNL),
    'opost': bool(attrs[1] & termios.OPOST),
    'onlcr': bool(attrs[1] & termios.ONLCR),
    'isig': bool(attrs[3] & termios.ISIG),
    'icanon': bool(attrs[3] & termios.ICANON),
    'echo': bool(attrs[3] & termios.ECHO),
}))
`;
    const r = spawnExited('python3', ['-c', py, preCmd, JSON.stringify([orbit, 'bugbash', 'approve', RUN]), JSON.stringify(steps)], {
      cwd: fx.main, env: pty.env({ ...fx.env, TERM: 'xterm-256color' }), encoding: 'utf8', timeout: 30_000,
    });
    assert.equal(r.status, 0, `${r.stderr}\n${r.stdout}`);
    return JSON.parse(r.stdout);
  };

  // 2a. Corrupted termios (-icrnl -isig -opost) repaired, Return (\r) edits with 1-line confirmation, show reprints, approve mints.
  const fOk = fixture(t);
  ok(fOk.run(['--cross-check']));
  const checkOut = fOk.run(['--check', '--include', 'F1']); ok(checkOut);
  assert.ok(checkOut.stdout.split('\n').some(l => l.length > 52), '--check stays unwrapped');

  const resApprove = runPty(fOk, [
    ['bugbash> ', 'include F1\r'],
    ['✓ include F1', 'show\r'],
    ['Initiative (new EN):', 'approve\r'],
  ]);
  assert.equal(resApprove.exit, 0);
  // opost + onlcr were repaired before interactive() wrote the proposal (lines end in \r\n, not bare \n staircase).
  assert.match(resApprove.out, /Initiative \(new EN\):[^\r\n]*\r\n/);
  assert.match(resApprove.out, /✓ include F1 .* — show \| approve \| quit/);
  assert.equal((resApprove.out.match(/Initiative \(new EN\):/g) ?? []).length, 2, 'printed initially and once on show, never after edit');
  // Every proposal line printed before the prompt wraps to <= 52 columns.
  const initialBanner = resApprove.out.split('Commands:')[0];
  for (const line of stripVTControlCharacters(initialBanner).replace(/\r\n/g, '\n').split('\n')) {
    assert.ok(textCols(line) <= 52, `TTY line exceeded 52 cols: ${JSON.stringify(line)}`);
  }
  assert.ok(existsSync(join(fOk.approveState, 'approval.json')));

  // 2b. Clean-TTY launch leaves cooked flags intact after child exit.
  const fCleanTty = fixture(t);
  ok(fCleanTty.run(['--cross-check']));
  const resCleanExit = runPty(fCleanTty, [['bugbash> ', 'quit\r']], 'stty cols 60 rows 24');
  assert.equal(resCleanExit.exit, 1);
  assert.equal(resCleanExit.icrnl, true);
  assert.equal(resCleanExit.opost, true);
  assert.equal(resCleanExit.onlcr, true);
  assert.equal(resCleanExit.isig, true);
  assert.equal(resCleanExit.icanon, true);
  assert.equal(resCleanExit.echo, true);

  // 2c. Ctrl+C cancels cleanly even when -icrnl -isig -opost were set beforehand.
  const fCtrlC = fixture(t);
  ok(fCtrlC.run(['--cross-check']));
  const resCtrlC = runPty(fCtrlC, [['bugbash> ', '\x03']]);
  assert.equal(resCtrlC.exit, 1);
  assert.match(resCtrlC.out, /Nothing approved\./);
  assert.equal(existsSync(join(fCtrlC.approveState, 'approval.json')), false);

  // 2d. Ctrl+D cancels cleanly even when -icrnl -isig -opost were set beforehand.
  const fCtrlD = fixture(t);
  ok(fCtrlD.run(['--cross-check']));
  const resCtrlD = runPty(fCtrlD, [['bugbash> ', '\x04']]);
  assert.equal(resCtrlD.exit, 1);
  assert.match(resCtrlD.out, /Nothing approved\./);
  assert.equal(existsSync(join(fCtrlD.approveState, 'approval.json')), false);
});
