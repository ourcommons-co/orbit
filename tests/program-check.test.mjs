import './helpers/no-chain-env.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { stringify, parse } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { checkProgram, checkProgramFile, programGrantProblems, surface, surfacesOverlap, containsSurface, LIMITS } from '../chain/program-check.mjs';
import { initProgram, rebaseProgram, logProgram } from '../chain/program.mjs';
import { readyProgram } from '../chain/program-ready.mjs';
import { spawnExited } from './helpers/child-status.mjs';
const script = path.resolve('chain/program-check.mjs');
// These fixtures own ordinary Git repositories, as the shell does when it exports
// ORBIT_MAIN. Give config readers that fact; retain real Git for every other query.
function fixtureMain(root) {
  const previous = process.env.ORBIT_MAIN;
  if (root === undefined) delete process.env.ORBIT_MAIN;
  else process.env.ORBIT_MAIN = root;
  return () => {
    if (previous === undefined) delete process.env.ORBIT_MAIN;
    else process.env.ORBIT_MAIN = previous;
  };
}
let root, raw, data, plans, restoreMain;
before(() => {
  root = makeProject();
  restoreMain = fixtureMain(root);
  raw = readFileSync(path.join(root, 'plans/fixture-program/PROGRAM.md'), 'utf8');
  data = parse(raw.split('---')[1]);
  plans = Object.fromEntries(data.stages.flatMap(s => s.lanes.map(l => [l.plan, readFileSync(path.join(root, l.plan), 'utf8')])));
});
after(() => { restoreMain?.(); rmSync(root, { recursive: true, force: true }); });
const text = p => `---\n${stringify(p)}---\n# Program body\n`;
function check(change = () => {}, options = {}) {
  const p = structuredClone(data); change(p);
  return checkProgram(text(p), { root, readPlan: f => plans[f], ...options });
}
function bad(name, change, pattern) { test(name, () => { const r = check(change); assert.equal(r.ok, false); assert.match(r.errors.join('\n'), pattern); }); }
test('worked example is exact, valid against the fixture project, with two two-unit plans', async () => {
  const documented = readFileSync('docs/PROGRAM.md', 'utf8').split('```markdown\n')[1].split('\n```')[0];
  assert.equal(raw.trim(), documented.trim());
  const r = await checkProgramFile('plans/fixture-program/PROGRAM.md', { root, readPlan: f => plans[f] });
  assert.deepEqual(r.errors, []);
  assert.equal(r.program.stages.length, 2);
  assert.deepEqual(r.program.stages.map(s => s.lanes[0].plan_snapshot.units.length), [2, 2]);
});
for (const [name, change] of [
  ['root', p => { p.typo = true; }], ['limits', p => { p.limits.lane = 1; }],
  ['stage', p => { p.stages[0].lanse = []; }], ['lane', p => { p.stages[0].lanes[0].surface = []; }],
]) bad(`unknown ${name} key`, change, /unknown key/);
for (const [key, [lo, hi, integer]] of Object.entries(LIMITS)) {
  bad(`missing ${key}`, p => { delete p.limits[key]; }, /invalid limit/);
  bad(`invalid ${key} lower bound`, p => { p.limits[key] = integer ? lo - 1 : 0; }, /invalid limit/);
  if (Number.isFinite(hi)) bad(`invalid ${key} upper bound`, p => { p.limits[key] = hi + 1; }, /invalid limit/);
  if (integer) bad(`fractional ${key}`, p => { p.limits[key] = lo + 0.5; }, /invalid limit/);
}
bad('wrong version', p => { p.program_version = 2; }, /program_version/);
bad('bad slug', p => { p.program = '../escape'; }, /slug/);
bad('empty title', p => { p.title = ' '; }, /non-empty/);
bad('empty stages', p => { p.stages = []; }, /non-empty list/);
bad('empty lanes', p => { p.stages[0].lanes = []; }, /non-empty list/);
bad('empty surfaces', p => { p.stages[0].lanes[0].surfaces = []; }, /non-empty list/);
bad('duplicate stage id', p => { p.stages[1].id = p.stages[0].id; }, /duplicate stage/);
bad('duplicate plan', p => { p.stages[1].lanes[0].plan = p.stages[0].lanes[0].plan; }, /duplicate plan/);
for (const id of ['unknown', 'briefs', 'engine']) bad(`replaces ${id} from first stage`, p => { p.stages[0].replaces = id; }, /earlier stage/);
test('replaces an earlier stage', () => assert.equal(check(p => { p.stages[1].replaces = 'engine'; }).ok, true));
test('optional program and stage outcomes survive checking while older files remain valid', () => {
  assert.equal(check().ok, true);
  const r = check(p => {
    p.outcome = 'Operators can explain the work.';
    p.stages[0].outcome = 'The engine exposes purpose.';
  });
  assert.equal(r.ok, true, r.errors.join('\n'));
  assert.equal(r.program.outcome, 'Operators can explain the work.');
  assert.equal(r.program.stages[0].outcome, 'The engine exposes purpose.');
  assert.equal(r.program.stages[1].outcome, undefined);
});
for (const value of [null, 3, [], {}, '', ' \n ']) {
  bad(`invalid program outcome ${JSON.stringify(value)}`, p => { p.outcome = value; }, /outcome: must be non-empty/);
  bad(`invalid stage outcome ${JSON.stringify(value)}`, p => { p.stages[0].outcome = value; }, /stage.outcome: must be non-empty/);
}
bad('lane cap', p => { p.stages[0].lanes.push(p.stages[1].lanes[0]); p.stages.pop(); }, /more lanes/);
for (const [a, b] of [['bin/**', 'bin/future/**'], ['bin/**', 'bin/new.js'], ['bin/hub.js', 'bin/hub.js'], ['app/api/x/[id]/**', 'app/api/x/[id]/route.ts'], ['app/api/x/[id]/**', 'app/api/x/[id]/nested/**']]) {
  bad(`overlap by grammar: ${a}, ${b}`, p => { p.limits.lanes = 2; p.stages[0].lanes[0].surfaces = [a]; p.stages[1].lanes[0].surfaces = [b]; p.stages[0].lanes.push(p.stages.pop().lanes[0]); }, /overlapping surfaces/);
}
test('shared surfaces are exempt from lane overlap', () => {
  const shared = ['backlog/**', 'routes.json'];
  const r = check(p => {
    p.shared = shared; p.limits.lanes = 2;
    p.stages[0].lanes.push(p.stages.pop().lanes[0]);
  }, { readPlan: f => plans[f].replace('pool: "nothing: the dry agent does no unit work"',
    'pool: nothing\n      paths: [backlog/archive/task.md, routes.json]') });
  assert.equal(r.ok, true, r.errors.join('\n'));
  assert.deepEqual(r.program.shared, shared);
  assert.deepEqual(check().program.shared, []);
  assert.equal(check(p => { p.shared = []; }).ok, true);
});
for (const [shared, lane] of [['bin/shared/**', 'bin/**'], ['bin/**', 'bin/new.js'], ['bin/hub.js', 'bin/hub.js']]) {
  bad(`lane surface overlaps shared: ${shared}, ${lane}`, p => {
    p.shared = [shared]; p.stages[0].lanes[0].surfaces = [lane];
  }, /lane surface .* overlaps shared surface/);
}
for (const value of ['./backlog/**', 'backlog/*.md', '**/**', 'backlog/../x']) {
  bad(`invalid shared surface ${value}`, p => { p.shared = [value]; }, /not a canonical surface/);
}
for (const value of [null, 'backlog/**', {}]) bad(`shared must be a list: ${JSON.stringify(value)}`, p => { p.shared = value; }, /shared: must be a list/);
bad('shared paths use canonical git casing', p => { p.shared = ['BIN/shared/**']; }, /not canonical git path casing/);
test('similar prefixes and disjoint sibling modules are independent', () => {
  assert.equal(surfacesOverlap(surface('bin/**', root), surface('binary/**', root)), false);
  assert.equal(surfacesOverlap(surface('bin/a/**', root), surface('bin/b/**', root)), false);
  assert.equal(containsSurface(surface('bin/hub.js', root), surface('bin/**', root)), false);
});
test('a bracketed segment is a literal path', () => {
  assert.deepEqual(surface('bin/[a].js', root), { name: 'bin/[a].js', module: false });
  for (const [value, expected] of [
    ['app/api/x/[id]/route.ts', { name: 'app/api/x/[id]/route.ts', module: false }],
    ['app/api/x/[id]/**', { name: 'app/api/x/[id]', module: true }],
  ]) {
    assert.deepEqual(surface(value, root), expected);
    const r = check(p => {
      for (const stage of p.stages) stage.lanes[0].surfaces = [value];
    }, { readPlan: f => plans[f].replace('pool: "nothing: the dry agent does no unit work"',
      `pool: nothing\n      paths: ["${value}"]`) });
    assert.equal(r.ok, true, r.errors.join('\n'));
  }
});
test('bracketed sibling modules are disjoint', () => {
  const a = 'app/api/x/[id]/**', b = 'app/api/x/[other]/**';
  assert.equal(surfacesOverlap(surface(a, root), surface(b, root)), false);
  assert.equal(containsSurface(surface(a, root), surface('app/api/x/id/route.ts', root)), false);
  const r = check(p => {
    p.limits.lanes = 2;
    p.stages[0].lanes[0].surfaces = [a]; p.stages[1].lanes[0].surfaces = [b];
    p.stages[0].lanes.push(p.stages.pop().lanes[0]);
  }, { readPlan: f => plans[f].replace('pool: "nothing: the dry agent does no unit work"',
    `pool: nothing\n      paths: ["app/api/x/${f.includes('two-unit-b') ? '[other]' : '[id]'}/route.ts"]`) });
  assert.equal(r.ok, true, r.errors.join('\n'));
});
bad('a root module **/** is refused', p => { p.stages[0].lanes[0].surfaces = ['**/**']; }, /not a canonical surface/);
for (const value of ['./bin/**', '/bin/**', 'bin/../x', 'bin//x', 'bin/*.sh', 'bin/?.js', 'bin\\x', 'bin/', 'bin/**/x', 'bin/{a}.js', 'bin/}.js', 'bin/\x00x', 'bin/\x1fx', 'bin/\x7fx', 'app/api/x/[id]/*.ts', 'app/api/x/[id]?/**']) bad(`invalid surface ${JSON.stringify(value)}`, p => { p.stages[0].lanes[0].surfaces = [value]; }, /not a canonical surface/);
test('scope paths must be canonical and inside lane surfaces', () => {
  for (const entry of ['plans/x.md', './bin/file.js', 'bin/*.js', 'binary/**']) {
    const r = check(() => {}, { readPlan: f => plans[f].replace('pool: "nothing: the dry agent does no unit work"', `pool: nothing\n      paths: ["${entry}"]`) });
    assert.equal(r.ok, false, entry);
  }
  assert.equal(check(() => {}, { readPlan: f => plans[f].replace('pool: "nothing: the dry agent does no unit work"', `pool: nothing\n      paths: ["${f.includes('two-unit-b') ? 'briefs' : 'bin'}/new.js"]`) }).ok, true);
});
test('bad plan is rejected', () => assert.match(check(() => {}, { readPlan: () => 'no front matter' }).errors.join('\n'), /front matter/));
test('strict YAML rejects duplicate keys and non-mapping front matter', () => {
  assert.equal(checkProgram('---\nprogram: one\nprogram: two\n---\n', { root }).ok, false);
  assert.equal(checkProgram('---\n- list\n---\n', { root }).ok, false);
});
const A = 'T-000000000001', B = 'T-000000000002', C = 'T-000000000003', D = 'T-000000000004';
function taskPlans(f) {
  const p = parse(plans[f].split('---')[1]);
  p.units[0].scope = { tasks: [f.includes('two-unit-b') ? C : A] };
  p.units[1].scope = { tasks: [f.includes('two-unit-b') ? D : B] };
  return `---\n${stringify(p)}---\n## Unit brief\nWork.\n`;
}
for (const [label, task, dep, ok] of [['earlier same-plan unit', B, A, true], ['same unit', A, A, false], ['later unit', A, B, false], ['earlier stage', C, B, true], ['later stage', A, C, false], ['outside program', A, 'T-000000000099', false]]) {
  test(`dependency: ${label}`, () => {
    const records = [A, B, C, D].map(id => ({ id, status: 'TODO', depends_on: id === task ? [dep] : [] }));
    const r = check(() => {}, { readPlan: taskPlans, records });
    assert.equal(r.ok, ok, r.errors.join('\n'));
  });
}
const E = 'T-000000000005', F = 'T-000000000006';
test('three-stage program: later stages depend on earlier stages and on earlier units of their own plan (DO-MVI04PGQ559M)', () => {
  const third = 'plans/two-unit-c/PLAN.md';
  const readPlan = f => {
    const p = parse(plans[f === third ? 'plans/two-unit-b/PLAN.md' : f].split('---')[1]);
    const tasks = f === third ? [E, F] : f.includes('two-unit-b') ? [C, D] : [A, B];
    p.units[0].scope = { tasks: [tasks[0]] }; p.units[1].scope = { tasks: [tasks[1]] };
    return `---\n${stringify(p)}---\n## Unit brief\nWork.\n`;
  };
  const threeStages = p => { p.stages.push({ id: 'plans', title: 'Then the plans', lanes: [{ plan: third, surfaces: ['plans/**'] }] }); };
  const records = deps => [A, B, C, D, E, F].map(id => ({ id, status: 'TODO', depends_on: deps[id] ?? [] }));
  const r = check(threeStages, { readPlan, records: records({ [C]: [A], [E]: [B, D], [F]: [E] }) });
  assert.deepEqual(r.errors, []);
  assert.equal(r.program.stages.length, 3);
  assert.deepEqual(r.program.stages.map(s => s.lanes[0].plan_snapshot.units.flatMap(u => u.scope.tasks)), [[A, B], [C, D], [E, F]]);
  const backwards = check(threeStages, { readPlan, records: records({ [A]: [E] }) });
  assert.equal(backwards.ok, false);
  assert.match(backwards.errors.join('\n'), /T-000000000001: open dependency T-000000000005/);
});
test('DONE dependencies outside the program pass; same-stage sibling dependency fails', () => {
  const records = [A, B, C, D].map(id => ({ id, status: 'TODO', depends_on: id === C ? [B] : [] }));
  assert.equal(check(p => { p.limits.lanes = 2; p.stages[0].lanes.push(p.stages.pop().lanes[0]); }, { readPlan: taskPlans, records }).ok, false);
  records.find(r => r.id === B).status = 'DONE';
  assert.equal(check(p => { p.limits.lanes = 2; p.stages[0].lanes.push(p.stages.pop().lanes[0]); }, { readPlan: taskPlans, records }).ok, true);
});
test('CLI verifies landed plans and returns usage/invalid/success exit codes with isolated HOME', () => {
  const home = path.join(root, 'test-home'); mkdirSync(home);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_'))), HOME: home, CHAIN_REPO_ROOT: root };
  const call = args => spawnExited(process.execPath, [script, ...args], { cwd: root, env, encoding: 'utf8' });
  assert.equal(call([]).status, 2);
  assert.equal(call(['plans/fixture-program/PROGRAM.md']).status, 1);
  execFileSync('git', ['update-ref', 'refs/remotes/origin/staging', 'HEAD'], { cwd: root, env });
  const good = call(['plans/fixture-program/PROGRAM.md', '--json']);
  assert.equal(good.status, 0, good.stderr + good.stdout);
  assert.equal(JSON.parse(good.stdout).ok, true);
  writeFileSync(path.join(root, 'plans/two-unit-b/PLAN.md'), plans['plans/two-unit-b/PLAN.md'] + '\nchanged\n');
  const bad = call(['plans/fixture-program/PROGRAM.md', '--json']);
  assert.equal(bad.status, 1); assert.match(bad.stdout, /differs from/);
});

test('check reads an unlanded plan from the working tree', t => {
  const p = grantProject(t), plan = 'plans/unlanded/PLAN.md';
  const fm = parse(p.read('plans/two-unit/PLAN.md').split('---')[1]);
  fm.units[0].scope.paths = ['app/x/*.ts', '**/**'];
  mkdirSync(path.dirname(path.join(p.root, plan)), { recursive: true });
  p.write(plan, `---\n${stringify(fm)}---\n## Unit brief\nWork.\n`);
  const program = parse(p.read(p.file).split('---')[1]);
  program.stages[0].lanes[0].plan = plan;
  p.write(p.file, text(program));

  const check = p.cli('check', p.file, '--json');
  assert.equal(check.status, 1, check.stderr + check.stdout);
  const errors = JSON.parse(check.stdout).errors;
  assert.ok(errors.some(e => e.includes(`${plan}: not landed on origin/staging`)), errors.join('\n'));
  for (const entry of ['app/x/*.ts', '**/**']) assert.ok(errors.some(e => e.includes(`not a canonical surface: ${entry}`)), errors.join('\n'));
  assert.equal(errors.join('\n').match(/not a canonical surface:/g)?.length, 2);

  const local = p.cli('check', '--local', p.file, '--json');
  assert.equal(local.status, 1, local.stderr + local.stdout);
  const localErrors = JSON.parse(local.stdout).errors;
  assert.equal(localErrors.join('\n').match(/not a canonical surface:/g)?.length, 2, localErrors.join('\n'));
  assert.doesNotMatch(localErrors.join('\n'), /not landed|differs from/);
  const planCheck = spawnExited(process.execPath, [path.resolve('chain/plan-check.mjs'), plan, '--root', p.root, '--json'], {
    cwd: p.root, env: { ...withoutOrbitEnv(), CHAIN_REPO_ROOT: p.root }, encoding: 'utf8',
  });
  assert.equal(planCheck.status, 1, planCheck.stderr + planCheck.stdout);
  for (const entry of ['app/x/*.ts', '**/**']) assert.ok(planCheck.stdout.includes(`not a canonical surface: ${entry}`), planCheck.stdout);

  fm.units[0].scope.paths = ['bin/future.js'];
  p.write(plan, `---\n${stringify(fm)}---\n## Unit brief\nWork.\n`);
  assert.equal(p.ok('check', p.file, '--local', '--json').ok, true);
  p.land();
  assert.equal(p.ok('check', p.file, '--json').ok, true);
  fm.units[0].scope.paths = ['app/x/*.ts'];
  p.write(plan, `---\n${stringify(fm)}---\n## Unit brief\nWork.\n`);
  const dirty = p.cli('check', p.file, '--json');
  assert.equal(dirty.status, 1);
  assert.match(dirty.stdout, /differs from origin\/staging/);
  assert.doesNotMatch(dirty.stdout, /not a canonical surface/);
  const dirtyLocal = p.cli('check', p.file, '--local', '--json');
  assert.equal(dirtyLocal.status, 1);
  assert.match(dirtyLocal.stdout, /not a canonical surface/);
  assert.doesNotMatch(dirtyLocal.stdout, /not landed|differs from/);
});

test('unlanded plans still get containment, task and dependency checks', t => {
  const p = grantProject(t), plan = 'plans/unlanded/PLAN.md';
  const fm = parse(p.read('plans/two-unit/PLAN.md').split('---')[1]);
  fm.units[0].scope = { tasks: [A, B], paths: ['elsewhere/file.js'] };
  mkdirSync(path.dirname(path.join(p.root, plan)), { recursive: true });
  p.write(plan, `---\n${stringify(fm)}---\n## Unit brief\nWork.\n`);
  const program = parse(p.read(p.file).split('---')[1]);
  program.stages[0].lanes[0].plan = plan;
  const r = checkProgram(text(program), { root: p.root, records: [{ id: A, status: 'TODO', depends_on: [C] }] });
  assert.equal(r.ok, false);
  for (const pattern of [/not landed/, /outside lane surfaces/, /missing ledger record/, /open dependency/]) assert.match(r.errors.join('\n'), pattern);
});

test('BF-MVGL13KIYLQA: check --local reads task records from the working tree; the landed forms still refuse an unlanded task', async t => {
  // The plans land with their task scopes; the tasks themselves are committed on the branch only, as a planning
  // unit mints a member in its own pull request. Only the record source separates the local and landed forms.
  const p = grantProject(t), ids = [A, B, C, D];
  for (const f of ['plans/two-unit/PLAN.md', 'plans/two-unit-b/PLAN.md']) p.write(f, taskPlans(f));
  p.land();
  for (const [i, id] of ids.entries()) p.write(`backlog/${id}.md`, `---\n${stringify({ id, title: `Fixture ${i}`, type: 'T', status: 'TODO', owner: 'agent', depends_on: [] })}---\nFixture task\n`);
  p.git('add', 'backlog'); p.git('commit', '-qm', 'draft: mint the program members');
  assert.equal(p.ok('check', p.file, '--local', '--json').ok, true);
  const landed = p.cli('check', p.file, '--json');
  assert.equal(landed.status, 1, landed.stderr + landed.stdout);
  const errors = JSON.parse(landed.stdout).errors;
  for (const id of ids) assert.ok(errors.includes(`${id}: missing ledger record`), errors.join('\n'));
  const ready = await readyProgram(p.file, { root: p.root });
  assert.deepEqual(ready.block.map(b => b.code), ['program-invalid']);
  assert.match(ready.block[0].detail, /missing ledger record/);
  const init = p.cli('init', p.file);
  assert.equal(init.status, 1, init.stderr + init.stdout);
  assert.match(init.stderr, /missing ledger record/);
  assert.equal(existsSync(p.dir), false);
});

test('a missing working plan does not hide errors in its landed copy', t => {
  const p = grantProject(t), plan = 'plans/two-unit/PLAN.md';
  const fm = parse(p.read(plan).split('---')[1]);
  fm.units[0].scope.paths = ['app/x/*.ts'];
  p.write(plan, `---\n${stringify(fm)}---\n## Unit brief\nWork.\n`);
  p.land();
  rmSync(path.join(p.root, plan));
  const r = p.cli('check', p.file, '--json');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /ENOENT/);
  assert.ok(r.stdout.includes('not a canonical surface: app/x/*.ts'), r.stdout);
});

for (const mode of ['unlanded', 'dirty']) test(`local checking does not relax init or rebase for a ${mode} lane plan`, async t => {
  const p = grantProject(t), plan = 'plans/two-unit/PLAN.md', original = p.read(plan);
  await p.init();
  const attempt = p.attempt();
  if (mode === 'unlanded') rmSync(path.join(p.root, plan));
  p.change(program => { program.title = 'Updated fixture program'; });
  p.write(plan, original + '\nLocal plan\n');
  assert.equal(p.ok('check', p.file, '--local', '--json').ok, true);
  const before = p.read('programs/fixture-program/program.json'), log = p.read('programs/fixture-program/log.jsonl');
  for (const args of [['init', p.file], ['rebase', 'fixture-program', '--attempt', attempt]]) {
    const r = p.cli(...args);
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.match(r.stderr, mode === 'unlanded' ? /not landed on origin\/staging/ : /differs from origin\/staging/);
    assert.equal(p.read('programs/fixture-program/program.json'), before);
    assert.equal(p.read('programs/fixture-program/log.jsonl'), log);
  }
});

test('canonical surfaces use git casing for known prefixes, including future files', () => {
  const r = check(p => { p.stages[0].lanes[0].surfaces = ['BIN/future/**']; });
  assert.equal(r.ok, false); assert.match(r.errors.join('\n'), /canonical git path casing/);
});

const grantTerms = {
  exactly: { program_version: 1 },
  atMost: { 'limits.lanes': 1, 'limits.budget_usd': 400, 'limits.supervisor_usd': 5, 'limits.boundary_usd': 10, 'limits.wall_clock_hours': 72, 'limits.replan_cycles_per_stage': 2, 'limits.unattended_mints': 3, 'limits.ask_usd_per_question': 1 },
  atLeast: { 'limits.replan_cooldown_units': 1 },
};
function grants() {
  const config = JSON.parse(readFileSync(path.join(root, '.orbit/config.json'), 'utf8')).chain;
  return { ...config, programGrant: { file: 'plans/PROGRAM-GRANT.md', terms: structuredClone(grantTerms) } };
}
for (const [op, key, good, bad, pattern] of [
  ['exactly', 'program_version', 1, 2, /program_version is 2, not 1/],
  ['atMost', 'limits.budget_usd', 400, 401, /limits.budget_usd 401 is above 400/],
  ['atLeast', 'limits.replan_cooldown_units', 1, 0, /limits.replan_cooldown_units 0 is below 1/],
]) test(`program grant ${op}: equality, breach and missing values`, () => {
  const p = check().program, config = grants(), parts = key.split('.'), field = parts.pop();
  const parent = parts.reduce((o, k) => o[k], p);
  parent[field] = good; assert.deepEqual(programGrantProblems(p, config), []);
  parent[field] = bad; assert.match(programGrantProblems(p, config).join('\n'), pattern);
  delete parent[field]; assert.ok(programGrantProblems(p, config).some(e => e.startsWith(key)));
  if (op !== 'exactly') for (const value of [null, String(good), NaN, Infinity]) {
    parent[field] = value; assert.ok(programGrantProblems(p, config).some(e => e.startsWith(key)), String(value));
  }
});
test('program grant checks every stage plan limit but leaves run authorisation to start', () => {
  const p = check().program, config = grants();
  for (const s of p.stages) {
    s.lanes[0].plan_snapshot.authorisation.mint = 'unattended';
  }
  assert.deepEqual(programGrantProblems(p, config), []);
  for (const s of p.stages) s.lanes[0].plan_snapshot.limits.budget_usd_per_agent = 61;
  assert.deepEqual(programGrantProblems(p, config), p.stages.map(s => `${s.lanes[0].plan}: limits.budget_usd_per_agent 61 is above 60`));
});
test('program grant lanes 2 (EN-MVI04POXB495, widened 2026-10-22): two disjoint lanes accepted, three refused', () => {
  const config = grants(); config.programGrant.terms.atMost['limits.lanes'] = 2;
  const two = check(p => { p.limits.lanes = 2; p.stages[0].lanes.push(p.stages.pop().lanes[0]); });
  assert.equal(two.ok, true, two.errors.join('\n'));
  assert.equal(two.program.stages[0].lanes.length, 2);
  assert.deepEqual(programGrantProblems(two.program, config), []);
  const three = check(p => { p.limits.lanes = 3; p.stages[0].lanes.push(p.stages.pop().lanes[0]); });
  assert.equal(three.ok, true, three.errors.join('\n'));
  assert.match(programGrantProblems(three.program, config).join('\n'), /limits\.lanes 3 is above 2/);
  const orbit = JSON.parse(readFileSync('.orbit/config.json', 'utf8')).chain.programGrant.terms.atMost['limits.lanes'];
  assert.equal(orbit, 2, "Orbit's own grant: limits.lanes at most 2 since 2026-10-22");
});
test('program grant reports absent program and standing grants', () => {
  const p = check().program;
  assert.match(programGrantProblems(p, {}).join(), /no program grant/);
  assert.match(programGrantProblems(p, { programGrant: grants().programGrant }).join(), /no standing grant/);
});

// All command effects are confined to a scratch git project and HOME; no inherited Orbit or chain state.
function grantProject(t, { outside = false, adjacent = false, configured = true } = {}) {
  const root = makeProject({ patch(c) {
    if (configured) c.chain.programGrant = { file: 'plans/PROGRAM-GRANT.md', terms: structuredClone(grantTerms) };
  } });
  const restore = fixtureMain(root);
  t.after(() => { restore(); rmSync(root, { recursive: true, force: true }); });
  const home = path.join(root, 'test-home'); mkdirSync(home);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_'))), HOME: home, ORBIT_MAIN: root, CHAIN_REPO_ROOT: root, CHAIN_PROGRAMS_DIR: path.join(root, 'programs'), CHAIN_RUNS_DIR: path.join(root, 'runs') };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: root, env, encoding: 'utf8' });
  const file = 'plans/fixture-program/PROGRAM.md', grantFile = 'plans/fixture-program/authorisation.md', sharedFile = 'plans/PROGRAM-GRANT.md', dir = path.join(root, 'programs/fixture-program');
  const write = (file, value) => writeFileSync(path.join(root, file), value);
  const read = file => readFileSync(path.join(root, file), 'utf8');
  const land = () => { git('add', 'plans', '.orbit/config.json'); git('commit', '-qm', 'fixture grant change'); git('update-ref', 'refs/remotes/origin/staging', 'HEAD'); };
  const change = edit => { const p = parse(read(file).split('---')[1]); edit(p); write(file, text(p)); land(); };
  write(sharedFile, '# Shared fixture program grant\n');
  if (!adjacent) rmSync(path.join(root, grantFile));
  if (outside) change(p => { p.limits.budget_usd = 401; }); else land();
  const cli = (...args) => spawnExited(process.execPath, [path.resolve('chain/program.mjs'), ...args], { cwd: root, env, encoding: 'utf8' });
  const ok = (...args) => { const r = cli(...args); assert.equal(r.status, 0, r.stderr + r.stdout); return JSON.parse(r.stdout); };
  // In-process init, rebase and replan log take env's paths, as the CLI would; init skips the CLI's dry run.
  const opts = { root, programsRoot: path.join(root, 'programs'), dir, runRoot: path.join(root, 'runs') };
  const init = () => initProgram(file, opts), rebase = attempt => rebaseProgram('fixture-program', attempt, opts);
  const attempt = () => {
    const id = randomUUID(); logProgram('fixture-program', 'replan', { attempt: id, reason: 'tasks-left', outcome: 'attempted', stages: ['briefs'], cycles: { briefs: 1 } }, opts); return id;
  };
  return { root, file, dir, grantFile, sharedFile, write, read, land, change, cli, ok, init, rebase, attempt, git };
}
const hash = text => createHash('sha256').update(text).digest('hex');
// One successful CLI init per grant source; the second operator-grant case needs only initProgram.
for (const [label, opts, source, viaCli] of [
  ['inside terms uses the shared grant even with an adjacent file', { adjacent: true }, 'sharedFile', true],
  ['outside terms uses the landed operator grant', { outside: true, adjacent: true }, 'grantFile', true],
  ['no configured grant uses the landed operator grant', { configured: false, adjacent: true }, 'grantFile', false],
]) test(`program init: ${label}`, async t => {
  const p = grantProject(t, opts), state = viaCli ? p.ok('init', p.file) : await p.init();
  assert.equal(readFileSync(path.join(p.dir, 'authorisation.md'), 'utf8'), p.read(p[source]));
  assert.equal(state.grant_sha256, hash(p.read(p[source])));
  const event = JSON.parse(readFileSync(path.join(p.dir, 'log.jsonl'), 'utf8').trim());
  assert.equal(event.grant_sha256, state.grant_sha256);
});
test('program check reports grant breaches in text and JSON without rejecting a valid format', t => {
  const p = grantProject(t, { outside: true });
  const r = p.cli('check', p.file); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /program grant: outside it.*limits.budget_usd 401 is above 400/);
  const json = p.ok('check', p.file, '--json');
  assert.equal(json.ok, true); assert.deepEqual(json.grantProblems, ['limits.budget_usd 401 is above 400']);
  const missing = p.cli('init', p.file); assert.equal(missing.status, 1);
  assert.match(missing.stderr, /authorisation-missing/);
  assert.equal(existsSync(path.join(p.root, 'programs')), false, 'refusal must not initialise even the programs directory');
});
for (const mode of ['unlanded', 'dirty', 'empty']) test(`program init refuses a ${mode} adjacent grant before initialising`, t => {
  const p = grantProject(t, { outside: true });
  p.write(p.grantFile, mode === 'empty' ? ' \n' : '# Operator grant\n');
  if (mode !== 'unlanded') p.land();
  if (mode === 'dirty') p.write(p.grantFile, '# Operator grant changed locally\n');
  const r = p.cli('init', p.file); assert.equal(r.status, 1); assert.match(r.stderr, /authorisation-missing/);
  assert.equal(existsSync(path.join(p.root, 'programs')), false);
});
test('program init requires a landed shared grant', t => {
  const p = grantProject(t); p.write(p.sharedFile, '# Local grant only\n');
  const r = p.cli('init', p.file); assert.equal(r.status, 1); assert.match(r.stderr, /differs from/);
  assert.equal(existsSync(path.join(p.root, 'programs')), false);
});
// Setup may use p.init(); a refusal that must leave no programs directory proves it only through the CLI's own init.
test('init refusals that leave no programs directory stay on the CLI path', () => {
  const source = readFileSync(new URL(import.meta.url), 'utf8');
  for (const title of ['program check reports grant breaches', 'adjacent grant before initialising', 'program init requires a landed shared grant']) {
    const start = source.indexOf(title), body = source.slice(start, source.indexOf('\n});', start));
    assert.ok(start > 0, title);
    assert.match(body, /p\.cli\('init', p\.file\)/, title);
    assert.match(body, /existsSync\(path\.join\(p\.root, 'programs'\)\), false/, title);
    assert.doesNotMatch(body, /p\.init\(|initProgram\(/, title);
  }
});
for (const key of Object.keys(LIMITS)) test(`program rebase: widening ${key} needs a new landed adjacent grant`, async t => {
  const p = grantProject(t), state = await p.init(), attempt = p.attempt();
  const before = p.read('programs/fixture-program/program.json'), log = p.read('programs/fixture-program/log.jsonl');
  p.change(x => { x.limits[key] += key === 'replan_cooldown_units' ? -1 : 1; });
  // The grant rule repeats per key in-process; the revalidation cases below keep CLI rebase refusals.
  await assert.rejects(p.rebase(attempt), /limit widened beyond recorded grant/);
  assert.equal(p.read('programs/fixture-program/program.json'), before);
  assert.equal(p.read('programs/fixture-program/log.jsonl'), log);
  // A changed shared file cannot authorise the increase, nor an unchanged copy of the recorded grant.
  p.write(p.sharedFile, '# Updated shared grant\n'); p.write(p.grantFile, '# Shared fixture program grant\n'); p.land();
  await assert.rejects(p.rebase(attempt), /limit widened beyond recorded grant/);
  p.write(p.grantFile, `# Operator grant\nWiden ${key} for this program.\n`);
  await assert.rejects(p.rebase(attempt), /differs from/);
  p.land();
  assert.equal((await p.rebase(attempt)).changed, true);
  const next = JSON.parse(p.read('programs/fixture-program/program.json'));
  assert.notEqual(next.grant_sha256, state.grant_sha256);
  assert.equal(next.grant_sha256, hash(p.read(p.grantFile)));
  assert.equal(p.read('programs/fixture-program/authorisation.md'), p.read(p.grantFile));
  assert.equal(next.grant_limits[key], next.snapshot.limits[key]);
  assert.equal((await p.rebase(attempt)).changed, false);
  assert.equal(p.read('programs/fixture-program/log.jsonl').split('\n').filter(s => s && JSON.parse(s).outcome === 'attempted').length, 1);
});
test('program rebase retains the recorded grant on a narrower replan even when its source is gone', async t => {
  const p = grantProject(t, { outside: true, adjacent: true }), state = await p.init(), attempt = p.attempt();
  rmSync(path.join(p.root, p.grantFile));
  p.change(x => { x.limits.budget_usd = 400; x.stages[1].title = 'Replanned briefs'; });
  assert.equal(p.ok('rebase', 'fixture-program', '--attempt', attempt).changed, true);
  const next = JSON.parse(p.read('programs/fixture-program/program.json'));
  assert.equal(next.grant_sha256, state.grant_sha256); assert.deepEqual(next.grant_limits, state.grant_limits);
});
for (const mode of ['exactly', 'stage limit', 'recorded hash']) test(`program rebase revalidates ${mode}`, async t => {
  const p = grantProject(t);
  if (mode === 'exactly') {
    const c = JSON.parse(p.read('.orbit/config.json')); c.chain.programGrant.terms.exactly.title = data.title;
    p.write('.orbit/config.json', JSON.stringify(c)); p.land();
  }
  await p.init(); const attempt = p.attempt();
  if (mode === 'stage limit') p.write('plans/two-unit-b/PLAN.md', p.read('plans/two-unit-b/PLAN.md').replace('budget_usd_per_agent: 1', 'budget_usd_per_agent: 61'));
  if (mode === 'recorded hash') p.write('programs/fixture-program/authorisation.md', '# Altered recorded grant\n');
  // Removing a pinned exact term from the current config must not erase the recorded one.
  if (mode === 'exactly') { const c = JSON.parse(p.read('.orbit/config.json')); delete c.chain.programGrant.terms.exactly.title; p.write('.orbit/config.json', JSON.stringify(c)); }
  p.change(x => { x.title = 'Changed title'; });
  const before = p.read('programs/fixture-program/program.json'), r = p.cli('rebase', 'fixture-program', '--attempt', attempt);
  assert.equal(r.status, 1); assert.match(r.stderr, mode === 'recorded hash' ? /hash does not match/ : /limit widened beyond recorded grant/);
  assert.equal(p.read('programs/fixture-program/program.json'), before);
});

test('null historical-stage input returns validation errors rather than throwing', () => {
  const result = check(program => { program.stages = [null]; });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /stages\[0\].*mapping/);
});

test('fixture main hint preserves valid and wrong-case program checks with real Git', () => {
  const previous = process.env.ORBIT_MAIN;
  for (const main of [undefined, root]) {
    const restore = fixtureMain(main);
    try {
      assert.equal(check().ok, true, `valid program, hinted=${main !== undefined}`);
      const bad = check(p => { p.stages[0].lanes[0].surfaces = ['BIN/future/**']; });
      assert.equal(bad.ok, false, `wrong Git casing, hinted=${main !== undefined}`);
      assert.match(bad.errors.join('\n'), /canonical git path casing/);
    } finally { restore(); }
  }
  assert.equal(process.env.ORBIT_MAIN, previous, 'both controls restore the caller');
});

test('fixture main hints restore after independent asynchronous grant checks and refusals', async t => {
  const previous = process.env.ORBIT_MAIN, roots = [];
  for (const refuse of [false, true]) {
    await t.test(refuse ? 'refused grant' : 'valid grant', async t => {
      const p = grantProject(t);
      assert.ok(!roots.includes(p.root), 'mutable projects are independent');
      roots.push(p.root);
      assert.equal(process.env.ORBIT_MAIN, p.root, 'in-process reads use this fixture');
      const checked = p.cli('check', p.file, '--json');
      assert.equal(checked.status, 0, checked.stderr + checked.stdout);
      if (refuse) {
        p.write(p.sharedFile, '# Dirty shared grant\n');
        await assert.rejects(p.init(), /differs from/);
      } else {
        const state = await p.init();
        assert.equal(state.grant_sha256, hash(p.read(p.sharedFile)));
      }
    });
    assert.equal(process.env.ORBIT_MAIN, previous, 'teardown restores the outer fixture after await');
    assert.equal(existsSync(roots.at(-1)), false, 'teardown removes only the completed fixture');
  }
});
