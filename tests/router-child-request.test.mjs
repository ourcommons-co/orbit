import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, execFileSync } from 'node:child_process';
import { practicalFixture, childSpec } from './helpers/practical-router.mjs';
import { childRequest, childRouteInput, registerParent, beginChild, reconcileChild, finishChild, readParent, revokeParent, delegationBrief, nativeLifecycle, READ_ONLY_AGENT } from '../lib/router/children.mjs';
import { activationFile, writeActivation } from '../lib/router/activation.mjs';
import { readPlan, writePlan } from '../lib/durable-plan-store.mjs';
import { readAttempts } from '../lib/router/attempts.mjs';
import { main as routerCommand } from '../ops/router.mjs';
import { contractHash } from '../lib/router/acceptance.mjs';
import { route } from '../lib/router/controller.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { tupleHash } from '../lib/router/fallback.mjs';
import { recordGrant, withdrawGrant } from '../lib/router/grants.mjs';
import { DispatchController } from '../lib/router/dispatch-keys.mjs';
import { spawnExited } from './helpers/child-status.mjs';

test('a child has its own policy decision, frozen contract and dispatch identity; duplicates reuse it after restart', t => {
  const f = practicalFixture(t), spec = childSpec();
  const d = childRequest(f.parent, spec, { env: f.env });
  assert.equal(d.choice.profile, 'fable-low'); assert.equal(d.coverage, 'child');
  assert.deepEqual(childRequest(f.parent, spec, { env: f.env }), d);
  assert.equal(childRequest(f.parent, { ...spec, summary: 'changed' }, { env: f.env }).reasons[0].code, 'child-key-conflict');
  assert.equal(readParent(f.parent).children.one.contract.owner, 'orbit-controller');
});

// The process races run ops/router.mjs as a subprocess and keep its status and stderr, so a lock refusal (exit 1, empty
// stdout) is reported as what it is rather than as unparseable JSON (BF-MX4E94DI6T9O).
const routerCli = fileURLToPath(new URL('../ops/router.mjs', import.meta.url));
function requestChild(f, file, env = f.env) {
  return new Promise(resolveRun => {
    const started = Date.now();
    execFile(process.execPath, [routerCli, 'child', 'request', '--input', file], { cwd: f.root, env, timeout: 30_000 }, (e, stdout, stderr) => {
      const status = e ? (typeof e.code === 'number' ? e.code : `${e.code ?? 'error'}/${e.signal}`) : 0;
      let body = null; try { body = JSON.parse(stdout); } catch { /* reported through status and stderr */ }
      resolveRun({ status, stdout, stderr, body, ms: Date.now() - started });
    });
  });
}
const shown = r => `status ${r.status} after ${r.ms}ms\nstdout: ${r.stdout}\nstderr: ${r.stderr}`;
const until = async (ready, what, ms = 20_000) => {
  for (const end = Date.now() + ms; !ready();) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise(r => setTimeout(r, 20));
  }
};

test('two process requests racing for one parent slot reserve only once', async t => {
  const f = practicalFixture(t, { maxChildren: 1 });
  const files = ['a', 'b'].map(key => { const file = join(f.root, `${key}.json`); writeFileSync(file, JSON.stringify(childSpec({ key }))); return file; });
  const responses = await Promise.all(files.map(file => requestChild(f, file)));
  assert.deepEqual(responses.map(r => r.status).sort(), [0, 3], responses.map(shown).join('\n'));
  assert.equal(responses.filter(r => r.body?.choice).length, 1);
  assert.equal(responses.find(r => r.status === 3).body.reasons[0].code, 'child-concurrency');
  assert.equal(Object.keys(readParent(f.parent).allowance.reservations).length, 1);
});

test('parent lock contention preserves the child request verdict', async t => {
  const f = practicalFixture(t, { maxChildren: 1 });
  // A git shim on the fixture PATH holds the first request's discovery (the plan store's worktree listing) until the
  // test releases it, so the first request is deterministically mid-transaction while the second one runs. Real git is
  // resolved on the fixture PATH before the shim exists.
  const gate = join(f.root, 'gate'), realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8', env: f.env }).trim();
  mkdirSync(gate);
  writeFileSync(join(f.env.HOME, 'bin', 'git'), `#!/bin/sh
if [ "$3" = worktree ] && [ "$4" = list ] && mkdir "${gate}/reached" 2>/dev/null; then
  ticks=0; deadline=600; while [ ! -e "${gate}/release" ] && [ "$ticks" -lt "$deadline" ]; do sleep 0.05; ticks=$((ticks+1)); done
fi
exec "${realGit}" "$@"
`, { mode: 0o755 });
  const [a, b] = ['a', 'b'].map(key => { const file = join(f.root, `${key}.json`); writeFileSync(file, JSON.stringify(childSpec({ key }))); return file; });
  const first = requestChild(f, a);
  let firstDone = false; first.then(() => { firstDone = true; });
  await until(() => existsSync(join(gate, 'reached')) || firstDone, 'the first request to reach discovery');
  assert.equal(firstDone, false, 'the first request ended before discovery');
  const second = await requestChild(f, b);
  writeFileSync(join(gate, 'release'), '');
  const winner = await first;
  assert.equal(second.status, 3, shown(second));
  assert.equal(second.body.choice, null, shown(second));
  assert.equal(second.body.reasons[0].code, 'child-concurrency', shown(second));
  assert.equal(winner.status, 0, shown(winner));
  assert.ok(winner.body.choice, shown(winner));
  const parent = readParent(f.parent);
  assert.deepEqual(Object.keys(parent.allowance.reservations), ['a']);
  assert.equal(parent.children.a.state, 'reserved');
  assert.equal(parent.children.b, undefined);
  assert.equal(parent.claims, undefined, 'a finished request leaves no claim on the slot');
});

test('a held or abandoned parent lock refuses a child request within a bound and is left in place', async t => {
  const f = practicalFixture(t, { maxChildren: 1 }), lock = `${f.parent}.lock`;
  const file = join(f.root, 'a.json'); writeFileSync(file, JSON.stringify(childSpec({ key: 'a' })));
  mkdirSync(lock, { mode: 0o700 });
  const r = await requestChild(f, file);
  assert.equal(r.status, 1, shown(r));
  assert.match(r.stderr, /state lock busy: .*parent-fixture\.json\.lock; inspect the writer/, shown(r));
  assert.ok(r.ms < 15_000, shown(r));
  assert.ok(statSync(lock).isDirectory(), 'the refusal never removes a lock it does not own');
  rmSync(lock, { recursive: true });
  const parent = readParent(f.parent);
  assert.deepEqual(Object.keys(parent.allowance.reservations), []);
  assert.deepEqual(parent.children, {});
});

// beginChild and finishChild run as a subprocess, so the test process can make a concurrent change on the same parent
// while one of them is held mid-step. Each hold is an event the test releases: a stub harness CLI's `--version`, a git
// shim on the plan store's worktree listing, or the child's own acceptance check, each waiting for a release file
// (T-MX8GCW9VAANI).
const childrenModule = new URL('../lib/router/children.mjs', import.meta.url).href;
const stepScript = `const { beginChild, finishChild } = await import(${JSON.stringify(childrenModule)});
const { STEP_OP: op, STEP_FILE: file, STEP_KEY: key, STEP_INPUT: input } = process.env;
try {
  // env-allow: the step runs under the hermetic fixture environment the test passed it
  const r = op === 'begin' ? beginChild(file, key, { env: process.env }) : finishChild(file, key, { ...JSON.parse(input), env: process.env });
  process.stdout.write(JSON.stringify(r));
} catch (e) { process.stderr.write(e.message); process.exitCode = 1; }`;
function childStep(f, op, key, input = {}) {
  return new Promise(resolveRun => {
    const started = Date.now();
    execFile(process.execPath, ['--input-type=module', '-e', stepScript], { cwd: f.root, timeout: 60_000,
      env: { ...f.env, STEP_OP: op, STEP_FILE: f.parent, STEP_KEY: key, STEP_INPUT: JSON.stringify(input) } }, (e, stdout, stderr) => {
      const status = e ? (typeof e.code === 'number' ? e.code : `${e.code ?? 'error'}/${e.signal}`) : 0;
      let body = null; try { body = JSON.parse(stdout); } catch { /* reported through status and stderr */ }
      resolveRun({ status, stdout, stderr, body, ms: Date.now() - started });
    });
  });
}
// A shell prologue that, the first time `condition` holds, marks the gate reached and waits for its release file.
const holdOnce = (gate, condition) => `if ${condition} && mkdir "${gate}/reached" 2>/dev/null; then
  ticks=0; deadline=600; while [ ! -e "${gate}/release" ] && [ "$ticks" -lt "$deadline" ]; do sleep 0.05; ticks=$((ticks+1)); done
fi
`;
function holdChildStep(f, stage, gate) {
  const bin = join(f.env.HOME, 'bin');
  if (stage === 'version probe') {
    const stub = readFileSync(join(bin, 'claude'), 'utf8');
    writeFileSync(join(bin, 'claude'), stub.replace('#!/bin/sh\n', `#!/bin/sh\n${holdOnce(gate, '[ "$1" = --version ]')}`), { mode: 0o755 });
  } else if (stage === 'stage revalidation') {
    const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8', env: f.env }).trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh\n${holdOnce(gate, '[ "$3" = worktree ] && [ "$4" = list ]')}exec "${realGit}" "$@"\n`, { mode: 0o755 });
  }
}
// A frozen acceptance check that fails an assertion once released, so verifyCompletion records a verified failure.
const heldCheck = gate => `import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
mkdirSync(${JSON.stringify(join(gate, 'reached'))}, { recursive: true });
for (const end = Date.now() + 30000; !existsSync(${JSON.stringify(join(gate, 'release'))}) && Date.now() < end;) await new Promise(r => setTimeout(r, 50));
assert.equal(1, 2);
`;

test('slow child launch and completion leave the parent lock free', async t => {
  for (const stage of ['version probe', 'stage revalidation', 'completion check']) await t.test(stage, async t => {
    const f = practicalFixture(t), gate = join(f.root, 'gate'), completing = stage === 'completion check';
    mkdirSync(gate); mkdirSync(join(f.root, 'tests'));
    writeFileSync(join(f.root, 'tests/check.test.mjs'), heldCheck(gate));
    writeFileSync(join(f.env.HOME, 'bin/gh'), '#!/bin/sh\necho "no pull requests found" >&2\nexit 1\n', { mode: 0o755 });
    const d = childRequest(f.parent, childSpec(), { env: f.env });
    assert.ok(d.choice, JSON.stringify(d.reasons));
    let input = {};
    if (completing) {
      beginChild(f.parent, 'one', { env: f.env });
      reconcileChild(f.parent, 'one', 'native-one');
      const contract = readParent(f.parent).children.one.contract;
      input = { observed: d.choice, artifact: 'fixture:artifact',
        evidence: [{ kind: 'AC1', source: 'independent', pass: false, contract_hash: contractHash(contract) }] };
    } else holdChildStep(f, stage, gate);
    const step = childStep(f, completing ? 'finish' : 'begin', 'one', input);
    let stepDone = false; step.then(() => { stepDone = true; });
    await until(() => existsSync(join(gate, 'reached')) || stepDone, `the child step to reach its ${stage}`);
    if (stepDone) assert.fail(`the child step ended before its ${stage}: ${shown(await step)}`);
    // Each concurrent change answers while the step is held, instead of waiting out the lock and failing.
    const hook = nativeLifecycle(f.parent, { hook_event_name: 'SubagentStart', agent_id: 'native-other', agent_type: READ_ONLY_AGENT }, { env: f.env });
    assert.equal(hook, null, 'no launching native child matches the SubagentStart record');
    const other = childRequest(f.parent, childSpec({ key: 'two' }), { env: f.env });
    assert.equal(other.reasons[0].code, 'child-concurrency', JSON.stringify(other));
    // The held step owns its transition: a duplicate is refused rather than launching or completing twice.
    assert.throws(() => completing ? finishChild(f.parent, 'one', { ...input, env: f.env }) : beginChild(f.parent, 'one', { env: f.env }),
      /already launched|in progress/);
    writeFileSync(join(gate, 'release'), '');
    const r = await step;
    assert.equal(r.status, 0, shown(r));
    const parent = readParent(f.parent), child = parent.children.one, attempts = readAttempts(f.root, child.artifact_key).attempts;
    assert.equal(attempts.length, 1, 'one attempt, launched once');
    assert.equal(Object.keys(parent.controller.launches).length, 1, 'one dispatch identity, used once');
    assert.equal(child.step_claim, undefined, 'a finished step leaves no claim on its child');
    if (completing) {
      assert.equal(r.body.state, 'held');
      assert.equal(child.state, 'held');
      assert.equal(attempts[0].state, 'stopped');
      assert.equal(attempts[0].failure?.class, 'local-code-error', JSON.stringify(attempts[0]));
      assert.equal(parent.allowance.spent, 1);
    } else {
      assert.equal(r.body.state, 'launching');
      assert.equal(child.state, 'launching');
      assert.equal(attempts[0].state, 'launching');
    }
    assert.equal(parent.children.two, undefined);
  });
});

test('a held or abandoned parent lock refuses a child launch or completion and is left in place', async t => {
  const f = practicalFixture(t), lock = `${f.parent}.lock`;
  const d = childRequest(f.parent, childSpec(), { env: f.env });
  mkdirSync(lock, { mode: 0o700 });
  assert.throws(() => beginChild(f.parent, 'one', { env: f.env }), /state lock busy: .*parent-fixture\.json\.lock; inspect the writer/);
  assert.ok(statSync(lock).isDirectory(), 'the refusal never removes a lock it does not own');
  rmSync(lock, { recursive: true });
  assert.equal(readParent(f.parent).children.one.state, 'reserved', 'a refused launch changes nothing');
  beginChild(f.parent, 'one', { env: f.env });
  reconcileChild(f.parent, 'one', 'native-one');
  mkdirSync(lock, { mode: 0o700 });
  assert.throws(() => finishChild(f.parent, 'one', { observed: d.choice, artifact: 'fixture:artifact', env: f.env }), /state lock busy/);
  assert.ok(statSync(lock).isDirectory(), 'the refusal never removes a lock it does not own');
  rmSync(lock, { recursive: true });
  const child = readParent(f.parent).children.one;
  assert.equal(child.state, 'running', 'a refused completion changes nothing');
  assert.equal(readAttempts(f.root, child.artifact_key).attempts[0].state, 'launching');
  // A lock taken while the launch is outside it refuses the launch's commit, and is still left in place. The claim the
  // refused launch leaves names its ended process, so the next launch takes it over.
  const g = practicalFixture(t), gate = join(g.root, 'gate'), glock = `${g.parent}.lock`;
  mkdirSync(gate);
  assert.ok(childRequest(g.parent, childSpec(), { env: g.env }).choice);
  holdChildStep(g, 'version probe', gate);
  const step = childStep(g, 'begin', 'one');
  await until(() => existsSync(join(gate, 'reached')), 'the launch to reach its version probe');
  mkdirSync(glock, { mode: 0o700 });
  writeFileSync(join(gate, 'release'), '');
  const r = await step;
  assert.equal(r.status, 1, shown(r));
  assert.match(r.stderr, /state lock busy/, shown(r));
  assert.ok(statSync(glock).isDirectory(), 'the refusal never removes a lock it does not own');
  rmSync(glock, { recursive: true });
  assert.equal(readParent(g.parent).children.one.state, 'reserved');
  assert.equal(beginChild(g.parent, 'one', { env: g.env }).state, 'launching');
  assert.equal(readParent(g.parent).children.one.step_claim, undefined);
});

test('a live claim on the parent slot holds a request; an ended claimant\'s claim is dropped', t => {
  const f = practicalFixture(t, { maxChildren: 1 });
  const claim = pid => { const p = readParent(f.parent); p.claims = { other: { key: 'other', pid, start: null, at: new Date().toISOString() } };
    writeFileSync(f.parent, `${JSON.stringify(p, null, 2)}\n`); };
  claim(process.pid);
  const live = childRequest(f.parent, childSpec(), { env: f.env });
  assert.equal(live.reasons[0].code, 'child-concurrency');
  assert.deepEqual(Object.keys(readParent(f.parent).claims), ['other'], 'a live claim is never taken over');
  claim(spawnExited('true').pid);
  const freed = childRequest(f.parent, childSpec(), { env: f.env });
  assert.ok(freed.choice, JSON.stringify(freed.reasons));
  const parent = readParent(f.parent);
  assert.equal(parent.claims, undefined);
  assert.deepEqual(Object.keys(parent.allowance.reservations), ['one']);
});

test('only independent evidence and a native receipt release dependencies, and total child allowance persists', t => {
  const f = practicalFixture(t), first = childRequest(f.parent, childSpec(), { env: f.env });
  beginChild(f.parent, 'one', { env: f.env });
  assert.throws(() => beginChild(f.parent, 'one', { env: f.env }), /already launched/);
  reconcileChild(f.parent, 'one', 'native-one');
  const contract = readParent(f.parent).children.one.contract;
  const observed = { provider: 'anthropic', model: first.choice.model, effort: first.choice.effort };
  const result = finishChild(f.parent, 'one', { observed, artifact: 'fixture:artifact', env: f.env,
    evidence: [{ kind: 'AC1', source: 'independent', pass: true, contract_hash: contractHash(contract) }] });
  assert.equal(result.state, 'accepted');
  const second = childRequest(f.parent, childSpec({ key: 'two', role: 'review', depends_on: ['one'] }), { env: f.env });
  assert.equal(second.choice.profile, 'opus-high');
  beginChild(f.parent, 'two', { env: f.env });
  reconcileChild(f.parent, 'two', 'native-two');
  finishChild(f.parent, 'two', { observed: null, artifact: null, env: f.env });
  assert.equal(childRequest(f.parent, childSpec({ key: 'three' }), { env: f.env }).reasons[0].code, 'child-allowance');
});

test('revoked parents, unqualified builds, cycles and unaccepted inputs never grant a child', t => {
  const f = practicalFixture(t);
  assert.equal(childRequest(f.parent, childSpec(), { env: f.env, probe: () => ({ status: 0, stdout: 'changed-build' }) }).choice, null);
  assert.equal(childRequest(f.parent, childSpec({ depends_on: ['one'] }), { env: f.env }).reasons[0].code, 'dependency-cycle');
  assert.equal(childRequest(f.parent, childSpec({ depends_on: ['missing'] }), { env: f.env }).reasons[0].code, 'child-input-unaccepted');
  revokeParent(f.parent);
  assert.equal(childRequest(f.parent, childSpec(), { env: f.env }).reasons[0].code, 'parent-revoked');
});

test('child build comparisons preserve validated identity', async t => {
  for (const build of [' fixture ', 'x'.repeat(4096)]) await t.test(`exact valid identity (${build.length} units)`, t => {
    const f = practicalFixture(t), spec = childSpec();
    f.activation.builds.claude = build;
    f.activation.grants.boundaryQualifications.find(q => q.harness === 'claude').build = build;
    writeActivation(f.root, { ready: true, record: f.activation }, { env: f.env });
    const parent = registerParent({ main: f.root, dir: f.root, id: 'identity-parent', choice: readParent(f.parent).choice,
      readOnly: true, activation: f.activation });
    const options = { env: f.env, probe: () => ({ status: 0, stdout: build + '\n' }) };
    assert.equal(childRouteInput(parent, spec, options).ctx.builds.claude, build);
    assert.ok(childRequest(parent, spec, options).choice);
    beginChild(parent, spec.key, options);
    assert.equal(readParent(parent).children.one.state, 'launching');
  });
  for (const [name, build] of [['leading tab', '\tfixture'], ['trailing tab', 'fixture\t'],
    ['C1 control', 'fixture\x85'], ['bidi', 'fixture\u202e'], ['lone surrogate', 'fixture\ud800'], ['4200 units', 'x'.repeat(4200)]]) {
    await t.test(name, t => {
      const f = practicalFixture(t), before = readFileSync(f.parent);
      const options = { env: f.env, probe: () => ({ status: 0, stdout: build + '\n' }) };
      assert.throws(() => childRequest(f.parent, childSpec(), options), /builds\.claude.*(control|4096)/);
      assert.deepEqual(readFileSync(f.parent), before);
      childRequest(f.parent, childSpec(), { env: f.env });
      const reserved = readFileSync(f.parent);
      assert.throws(() => beginChild(f.parent, 'one', options), /builds\.claude.*(control|4096)/);
      assert.deepEqual(readFileSync(f.parent), reserved);
      assert.deepEqual(readParent(f.parent).controller.launches, {});
    });
  }
  for (const observed of [{ status: 1, stdout: 'fixture\n' }, { status: null, stdout: null },
    { status: 0, stdout: ' fixture \n' }]) await t.test(`unqualified or failed read ${observed.status}`, t => {
    const f = practicalFixture(t), options = { env: f.env, probe: () => observed };
    assert.equal(childRequest(f.parent, childSpec(), options).choice, null);
    assert.deepEqual(readParent(f.parent).children, {});
    childRequest(f.parent, childSpec(), { env: f.env });
    const before = readFileSync(f.parent);
    assert.throws(() => beginChild(f.parent, 'one', options), /build changed/);
    assert.deepEqual(readFileSync(f.parent), before);
    assert.deepEqual(readParent(f.parent).controller.launches, {});
  });
});

test('a native build change after reservation cannot launch the child', t => {
  const f = practicalFixture(t);
  childRequest(f.parent, childSpec(), { env: f.env });
  assert.throws(() => beginChild(f.parent, 'one', { env: f.env, probe: () => ({ status: 0, stdout: 'new-build' }) }), /build changed/);
  assert.equal(readParent(f.parent).children.one.state, 'reserved');
});

test('child contracts reject duplicate acceptance ids and scope escapes before reserving', t => {
  const f = practicalFixture(t), spec = childSpec();
  for (const invalid of [{ scope: ['../outside'] }, { scope: ['/outside'] }, { readOnly: 'true' },
    { acceptance: [spec.acceptance[0], spec.acceptance[0]] }]) {
    assert.throws(() => childRequest(f.parent, { ...spec, ...invalid }, { env: f.env }), /invalid child request contract/);
  }
  assert.deepEqual(readParent(f.parent).children, {});
});


test('replacing activation cannot renew a parent grant with the same reference', t => {
  const f = practicalFixture(t);
  childRequest(f.parent, childSpec(), { env: f.env });
  const replacement = { ...f.activation, created_at: new Date(Date.now() + 1000).toISOString() };
  writeFileSync(activationFile(f.root, f.env), JSON.stringify(replacement));
  assert.equal(childRequest(f.parent, childSpec({ key: 'two' }), { env: f.env }).reasons[0].code, 'parent-grant-unavailable');
  assert.throws(() => beginChild(f.parent, 'one', { env: f.env }), /activation or launch gates withdrawn/);
});


test('child recovery retains its durable contract and receipt history and uses the one stronger successor', t => {
  const f = practicalFixture(t), spec = childSpec();
  mkdirSync(join(f.root, 'tests'));
  writeFileSync(join(f.root, 'tests/check.test.mjs'), 'import assert from "node:assert/strict"; assert.equal(1, 2);');
  writeFileSync(join(f.env.HOME, 'bin/gh'), '#!/bin/sh\necho "no pull requests found" >&2\nexit 1\n', { mode: 0o755 });
  const first = childRequest(f.parent, spec, { env: f.env });
  beginChild(f.parent, spec.key, { env: f.env });
  reconcileChild(f.parent, spec.key, 'first-native-session');
  const c = readParent(f.parent).children.one;
  finishChild(f.parent, spec.key, { env: f.env, observed: first.choice, artifact: 'fixture:artifact',
    evidence: [{ kind: 'AC1', source: 'independent', pass: false, contract_hash: contractHash(c.contract) }] });
  const retry = childRequest(f.parent, spec, { env: f.env });
  assert.equal(retry.choice?.profile, 'opus-high', JSON.stringify(retry));
  assert.equal(retry.recovery.attempt, 2);
  assert.deepEqual(childRequest(f.parent, spec, { env: f.env }), retry);
  beginChild(f.parent, spec.key, { env: f.env });
  assert.throws(() => beginChild(f.parent, spec.key, { env: f.env }), /already launched/);
  reconcileChild(f.parent, spec.key, 'second-native-session');
  finishChild(f.parent, spec.key, { env: f.env, observed: retry.choice, artifact: 'fixture:artifact',
    evidence: [{ kind: 'AC1', source: 'independent', pass: false, contract_hash: contractHash(c.contract) }] });
  assert.equal(childRequest(f.parent, spec, { env: f.env }).choice, null);
  const state = readParent(f.parent), attempts = readAttempts(f.root, c.artifact_key);
  assert.equal(attempts.attempts.length, 2);
  assert.deepEqual(attempts.attempts[0].acceptance, attempts.attempts[1].acceptance);
  assert.equal(state.allowance.spent, 2);
  const plan = readPlan({ cwd: f.root, home: f.env.HOME }).plan;
  assert.equal(plan.extensions.routing.assignments.length, 2);
  assert.equal(plan.extensions.routing.receipts.length, 2);
});

test('an orphan parent and an unreconciled child cannot grant or release work', t => {
  const f = practicalFixture(t), spec = childSpec();
  const d = childRequest(f.parent, spec, { env: f.env });
  beginChild(f.parent, spec.key, { env: f.env });
  const c = readParent(f.parent).children.one;
  const end = finishChild(f.parent, spec.key, { env: f.env, observed: d.choice, artifact: 'fixture:artifact',
    evidence: [{ kind: 'AC1', source: 'independent', pass: true, contract_hash: contractHash(c.contract) }] });
  assert.equal(end.state, 'held');
  assert.equal(childRequest(f.parent, childSpec({ key: 'two' }), { env: f.env }).reasons[0].code, 'child-concurrency');
  const parent = readParent(f.parent); parent.owner_start = 'different process';
  writeFileSync(f.parent, JSON.stringify(parent));
  assert.equal(childRequest(f.parent, spec, { env: f.env }).reasons[0].code, 'parent-revoked');
});


test('child input requires the parent grant and builds facts without recording an assignment', t => {
  const f = practicalFixture(t), spec = childSpec(), file = join(f.root, 'contract.json'), output = join(f.root, 'decision.json');
  writeFileSync(file, JSON.stringify(spec));
  const args = ['request', 'T-CHILD', '--role', spec.role, '--boundary', 'child', '--input', file, '--out', output];
  let error = '';
  assert.notEqual(routerCommand(args, { cwd: f.root, env: { ...f.env, ORBIT_ROUTER_PARENT: '' }, out() {}, err(s) { error += s; } }), 0);
  assert.match(error, /routed parent grant/);
  assert.equal(routerCommand(args, { cwd: f.root, env: f.env, out() {}, err(s) { throw new Error(s); } }), 0);
  const input = JSON.parse(readFileSync(output, 'utf8'));
  assert.deepEqual(input.request.child, { parent: 'parent-fixture', harness: 'claude', mechanism: 'native' });
  assert.equal(input.ctx.builds.claude, 'fixture');
  assert.deepEqual(readParent(f.parent).children, {});
  assert.throws(() => readPlan({ cwd: f.root, home: f.env.HOME }), /no active plan/);
});

test('a removed durable child stage cannot launch its previously reserved assignment', t => {
  const f = practicalFixture(t), d = childRequest(f.parent, childSpec(), { env: f.env });
  const at = { cwd: f.root, home: f.env.HOME, planId: d.plan.plan_id }, plan = readPlan(at).plan;
  writePlan('update', { writer: d.plan.writer, reason: 'withdraw the child stage', steps: [] }, { ...at, expectedRevision: plan.revision });
  assert.throws(() => beginChild(f.parent, 'one', { env: f.env }), /no longer eligible/);
  assert.equal(readParent(f.parent).children.one.state, 'reserved');
});

const cli = fileURLToPath(new URL('../ops/router.mjs', import.meta.url));
function command(f, args, extra = {}) {
  return spawnExited(process.execPath, [cli, ...args], { cwd: f.root,
    env: { ...withoutOrbitEnv(f.env), ORBIT_ROUTER_PARENT: f.parent, ...extra }, encoding: 'utf8', timeout: 15_000 });
}
function contractFile(f, spec = childSpec()) {
  const file = join(f.root, `${spec.key}.json`);
  writeFileSync(file, JSON.stringify(spec)); return file;
}
/** The chosen profile's provider becomes unavailable: its worker home loses its own Codex login. */
function withdraw(f) {
  rmSync(join(f.homes.openai, 'auth.json'));
}

function ask(f, spec = childSpec(), extra = {}) {
  const result = command(f, ['child', 'request', '--input', contractFile(f, spec)], extra);
  return { ...result, decision: result.stdout ? JSON.parse(result.stdout) : null };
}

for (const mechanism of ['managed', 'native']) {
  test(`the ${mechanism} child template needs no parent and its filled contract passes request validation`, t => {
    const f = practicalFixture(t, { harness: mechanism === 'managed' ? 'codex' : 'claude' });
    const result = command(f, ['child', 'template', '--mechanism', mechanism], { ORBIT_ROUTER_PARENT: '' });
    assert.equal(result.status, 0, result.stderr);
    const template = JSON.parse(result.stdout);
    assert.equal(template.mechanism, mechanism);
    assert.deepEqual(Object.keys(template).sort(), ['acceptance', 'harness', 'key', 'mechanism', 'readOnly', 'role', 'scope', 'summary']);
    for (const field of ['model', 'effort', 'provider', 'budget', 'grant']) assert.equal(Object.hasOwn(template, field), false);
    template.key = 'review-one'; template.summary = 'Review the supplied identifiers';
    template.scope = ['fixture.txt']; template.acceptance[0].text = 'Every identifier is reviewed';
    template.acceptance[0].check.command = 'node --test tests/check.test.mjs';
    const requested = ask(f, template);
    assert.equal(requested.status, 0, requested.stderr + requested.stdout);
    assert.ok(requested.decision.choice);
    assert.equal(requested.decision.child.key, template.key);
  });
}

test('child template defaults to managed and rejects an unknown mechanism', t => {
  const f = practicalFixture(t);
  const result = command(f, ['child', 'template'], { ORBIT_ROUTER_PARENT: '' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).mechanism, 'managed');
  const invalid = command(f, ['child', 'template', '--mechanism', 'other']);
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /must be managed or native/);
});

test('router help lists child template and run with JSON output', t => {
  const result = command(practicalFixture(t), ['--help']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /child template \[--mechanism managed\|native\]/);
  assert.match(result.stdout, /child run --input <child-contract.json> \[--json\]/);
});

test('T02: both commands report an unqualified observed child build without recording anything', t => {
  const f = practicalFixture(t), before = readFileSync(f.parent, 'utf8');
  writeFileSync(join(f.env.HOME, 'bin/claude'), '#!/bin/sh\necho unqualified-build\n', { mode: 0o755 });
  const inputFile = contractFile(f), output = join(f.root, 'input.json');
  const built = command(f, ['request', 'T-CHILD', '--role', 'extract', '--boundary', 'child', '--input', inputFile, '--out', output]);
  assert.equal(built.status, 0, built.stderr);
  const input = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(input.ctx.builds.claude, 'unqualified-build');
  assert.equal(route(input.request, input.ctx).outcome, 'unsupported');
  const requested = ask(f);
  assert.equal(requested.status, 3, requested.stderr);
  assert.equal(requested.decision.outcome, 'unsupported');
  assert.equal(readFileSync(f.parent, 'utf8'), before);
  assert.throws(() => readPlan({ cwd: f.root, home: f.env.HOME }), /no active plan/);
});

test('T40: subprocess handoff preserves child requirements and records its own stage before launch', t => {
  const f = practicalFixture(t), spec = childSpec({ requirements_ref: 'requirements:extraction-v2' });
  const writer = { provider: 'orbit', session_id: 'fixture-parent' }, scope = { kind: 'run', id: 'parent-fixture' };
  writePlan('create', { writer, reason: 'fixture parent stage', goal: { text: 'Parent implementation', source: { kind: 'run', ref: scope.id } },
    bindings: [scope], steps: [{ id: 'parent-stage', text: 'Implement', status: 'pending', requirements_ref: 'requirements:parent' }] },
  { cwd: f.root, home: f.env.HOME, expectedRevision: 0 });
  const file = contractFile(f, spec), out = join(f.root, 'input.json'), before = readFileSync(f.parent, 'utf8');
  const built = command(f, ['request', 'T-CHILD', '--role', 'extract', '--boundary', 'child', '--harness', 'claude', '--input', file, '--out', out]);
  assert.equal(built.status, 0, built.stderr);
  const input = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(input.request.requirements_ref, spec.requirements_ref);
  assert.equal(input.request.caller.session, scope.id);
  assert.deepEqual(input.request.child, { parent: scope.id, harness: 'claude', mechanism: 'native' });
  assert.equal(input.ctx.builds.claude, 'fixture');
  assert.ok(input.ctx.boundaryQualifications.some(q => q.harness === 'claude' && q.build === 'fixture'));
  assert.equal(readFileSync(f.parent, 'utf8'), before);
  const first = ask(f, spec);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.decision.choice.profile, 'fable-low');
  assert.equal(first.decision.child.requirements_ref, spec.requirements_ref);
  assert.equal(first.decision.child.tuple_hash, tupleHash(first.decision.choice));
  const plan = readPlan({ cwd: f.root, home: f.env.HOME }).plan;
  const assignment = plan.extensions.routing.assignments[0];
  assert.notEqual(assignment.step_id, 'parent-stage');
  assert.equal(assignment.acceptance_ref, spec.requirements_ref);
  assert.equal(plan.extensions.routing.receipts.length, 0);
  const state = readParent(f.parent);
  assert.equal(state.allowance.reservations.one.amount, 1);
  assert.deepEqual(state.controller.decisions.one, first.decision);
  assert.deepEqual(state.controller.launches, {});
  assert.equal(statSync(f.parent).mode & 0o777, 0o600);
  assert.equal(statSync(join(f.root, '.orbit/router/parents')).mode & 0o777, 0o700);
  const restarted = ask(f, spec);
  assert.equal(restarted.status, 0, restarted.stderr);
  assert.deepEqual(restarted.decision, first.decision);
  assert.equal(readPlan({ cwd: f.root, home: f.env.HOME }).plan.extensions.routing.assignments.length, 1);
});

test('T45: an interrupted Codex child reserves its recorded fallback after qualification expiry and refuses launch after withdrawal', t => {
  // Both profiles share the worker login. Only sol-low's qualification expires between the two requests.
  const firstAt = Date.now() - 60_000;
  const f = practicalFixture(t, { harness: 'codex', fallbacks: [], now: firstAt,
    qualificationExpiries: { 'activation-sol-low': new Date(firstAt + 30_000).toISOString() } });
  const spec = childSpec({ harness: 'codex', mechanism: 'managed' });
  const grant = recordGrant(f.root, 'fallback', { harness: 'codex', model: 'gpt-6.1-sol', effort: 'high',
    role: [spec.role], consequence: 'high', reference: 'fixture', expires: f.activation.expires_at }, { now: firstAt });
  const before = readFileSync(f.parent);
  let output = '', error = '';
  const status = routerCommand(['child', 'request', '--input', contractFile(f, spec)], {
    env: f.env, cwd: f.root, now: firstAt, out(s) { output += s; }, err(s) { error += s; },
  });
  assert.equal(status, 0, error + output);
  assert.equal(JSON.parse(output).choice.profile, 'sol-low');

  // The durable assignment survived the interruption, but the parent reservation did not.
  writeFileSync(f.parent, before);
  const retry = ask(f, spec);
  assert.equal(retry.status, 0, retry.stderr + retry.stdout);
  assert.equal(retry.decision.source, 'fallback');
  assert.equal(retry.decision.choice.profile, 'sol-high');
  assert.equal(retry.decision.fallback.id, grant.id);
  assert.ok(retry.decision.reasons.some(r => r.code === 'fallback-used'));
  const original = retry.decision.excluded.find(e => e.config.profile === 'sol-low');
  assert.ok(original?.reasons.some(r => r.code === 'qualification-expired'));
  const { assignments } = readPlan({ cwd: f.root, home: f.env.HOME }).plan.extensions.routing;
  assert.deepEqual(assignments.map(a => a.requested.profile_id), ['sol-low', 'sol-high']);
  assert.equal(readParent(f.parent).allowance.reservations[spec.key].amount, 1);

  withdrawGrant(f.root, 'fallback', grant.id, { reference: 'fixture:withdrawn' });
  assert.throws(() => beginChild(f.parent, spec.key, { env: f.env }), /child launch guard: no fallback record/);
  assert.deepEqual(readParent(f.parent).controller.launches, {});
});

// Until DeepSeek's retirement (BF-MX3WI4TYVTEF) a Codex child's first choice was a DeepSeek profile, so its recorded
// OpenAI fallbacks stood on another provider. Codex now has OpenAI alone: when its worker home loses its login, every
// recorded Codex fallback loses it too, and the interrupted decision holds rather than taking one.
test('T45: an interrupted child decision holds when its provider becomes unavailable and every recorded fallback shares it', t => {
  const f = practicalFixture(t, { harness: 'codex' }), spec = childSpec({ harness: 'codex', mechanism: 'managed' });
  const before = readFileSync(f.parent, 'utf8'), first = ask(f, spec);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.decision.choice.profile, 'sol-low');
  // Crash window: the durable stage was committed, but the parent transaction was not.
  writeFileSync(f.parent, before);
  withdraw(f);
  const held = ask(f, spec);
  assert.equal(held.status, 3, held.stderr + held.stdout);
  assert.equal(held.decision.choice, null);
  assert.deepEqual(held.decision.reasons.map(r => r.code).filter(c => c !== 'profile-unavailable').slice(0, 1), ['binding-invalid']);
  assert.ok(held.decision.reasons.some(r => r.code === 'no-authorized-fallback'));
  assert.match(readParent(f.parent).holds.one.packet.missing, /no recorded, available and still-qualified fallback/);
  assert.deepEqual(readParent(f.parent).allowance.reservations, {});
});

test('T45: unavailable assignment without a recorded fallback writes a durable hold naming the missing input', t => {
  const f = practicalFixture(t, { harness: 'codex', fallbacks: [] }), spec = childSpec({ harness: 'codex', mechanism: 'managed' });
  const before = readFileSync(f.parent, 'utf8');
  assert.equal(ask(f, spec).status, 0);
  writeFileSync(f.parent, before);
  withdraw(f);
  const result = ask(f, spec);
  assert.equal(result.status, 3, result.stderr);
  assert.equal(result.decision.choice, null);
  assert.ok(result.decision.reasons.some(r => r.code === 'no-authorized-fallback'));
  const state = readParent(f.parent);
  assert.deepEqual(state.holds.one.packet, result.decision.hold);
  assert.match(state.holds.one.packet.missing, /no recorded, available and still-qualified fallback/);
  assert.equal(state.holds.one.packet.launch_grant, false);
  assert.deepEqual(state.allowance.reservations, {});
});

test('T38: a stale accepted predecessor stage refuses a successor and persists the hold', t => {
  const f = practicalFixture(t), d = childRequest(f.parent, childSpec(), { env: f.env });
  beginChild(f.parent, 'one', { env: f.env }); reconcileChild(f.parent, 'one', 'native-one');
  const c = readParent(f.parent).children.one;
  finishChild(f.parent, 'one', { observed: d.choice, artifact: 'fixture:accepted', env: f.env,
    evidence: [{ kind: 'AC1', source: 'independent', pass: true, contract_hash: contractHash(c.contract) }] });
  const at = { cwd: f.root, home: f.env.HOME, planId: d.plan.plan_id }, plan = readPlan(at).plan;
  writePlan('update', { writer: d.plan.writer, reason: 'requirements changed after acceptance', steps: plan.steps.map(({ semantic_revision, ...s }) => ({ ...s, requirements_ref: 'requirements:changed-after-acceptance' })) },
    { ...at, expectedRevision: plan.revision });
  const successor = ask(f, childSpec({ key: 'two', depends_on: ['one'] }));
  assert.equal(successor.status, 3, successor.stderr);
  assert.equal(successor.decision.reasons[0].code, 'stale-input');
  assert.equal(readParent(f.parent).holds.two.packet.failure.code, 'stale-input');
  assert.equal(readParent(f.parent).allowance.reservations.two, undefined);
});

test('T37: revoked parents and dependency cycles refuse subprocess requests with durable holds', t => {
  const f = practicalFixture(t);
  const cycle = ask(f, childSpec({ depends_on: ['one'] }));
  assert.equal(cycle.status, 3, cycle.stderr);
  assert.equal(cycle.decision.reasons[0].code, 'dependency-cycle');
  revokeParent(f.parent);
  const revoked = ask(f);
  assert.equal(revoked.status, 3, revoked.stderr);
  assert.equal(revoked.decision.reasons[0].code, 'parent-revoked');
  assert.equal(readParent(f.parent).holds.one.packet.failure.code, 'parent-revoked');
  assert.deepEqual(readParent(f.parent).allowance.reservations, {});
});

test('fixed mode reports unchanged child selection without touching any parent or plan state', t => {
  const f = practicalFixture(t), configFile = join(f.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8')); config.router.mode = 'fixed';
  writeFileSync(configFile, JSON.stringify(config));
  const before = readFileSync(f.parent, 'utf8'), result = ask(f);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.decision.outcome, 'fixed');
  assert.match(result.decision.reasons[0].detail, /unchanged/);
  assert.equal(readFileSync(f.parent, 'utf8'), before);
  assert.throws(() => readPlan({ cwd: f.root, home: f.env.HOME }), /no active plan/);
});

for (const verb of ['request', 'run']) {
  for (const kind of ['missing', 'symlink', 'dangling symlink', 'group-writable', 'world-writable']) {
    test(`router child ${verb}: ${kind} --input contract fails without output or state mutation`, t => {
      const f = practicalFixture(t), input = 'child-contract.json', file = join(f.root, input);
      if (kind.includes('symlink')) {
        const target = join(f.root, 'target.json');
        if (kind === 'symlink') writeFileSync(target, JSON.stringify(childSpec()), { mode: 0o600 });
        symlinkSync(target, file);
      } else if (kind !== 'missing') {
        writeFileSync(file, JSON.stringify(childSpec()));
        chmodSync(file, kind === 'group-writable' ? 0o620 : 0o602);
      }
      const before = readFileSync(f.parent, 'utf8'), paths = readdirSync(f.root, { recursive: true }).sort();
      const result = command(f, ['child', verb, '--input', input]);
      assert.equal(result.status, 1, result.stderr);
      assert.equal(result.stdout, '');
      assert.equal(readFileSync(f.parent, 'utf8'), before);
      assert.deepEqual(readdirSync(f.root, { recursive: true }).sort(), paths);
      assert.throws(() => readPlan({ cwd: f.root, home: f.env.HOME }), /no active plan/);
      if (kind === 'missing') {
        assert.ok(result.stderr.includes(`--input: missing file ${file}`), result.stderr);
        assert.doesNotMatch(result.stderr, /untrusted plan path/);
      } else {
        assert.match(result.stderr, /untrusted|symlink .*refused/);
        assert.doesNotMatch(result.stderr, /missing file/);
      }
    });
  }
}

test('malformed child contracts fail before recording', t => {
  const f = practicalFixture(t), before = readFileSync(f.parent, 'utf8');
  const invalid = ask(f, childSpec({ model: 'self-selected' }));
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /invalid child request contract/);
  assert.equal(readFileSync(f.parent, 'utf8'), before);
});

test('logical decision registration survives restart without creating launch authority', () => {
  const parent = { id: 'fixture-parent', active: true }, decision = { choice: { harness: 'claude', model: 'fixture', effort: 'low' } };
  const controller = new DispatchController();
  assert.deepEqual(controller.register('one', { parent, decision }), decision);
  const restored = new DispatchController(controller.save());
  assert.deepEqual(restored.register('one', { parent, decision: { choice: null } }), decision);
  assert.deepEqual(restored.save().launches, {});
  assert.throws(() => restored.register('two', { parent: { ...parent, active: false }, decision }), /revoked/);
});

test('a read-only native child runs under a writable parent; a writable native child is held under any parent', t => {
  const writable = practicalFixture(t, { readOnly: false });
  const allowed = childRequest(writable.parent, childSpec(), { env: writable.env });
  assert.ok(allowed.choice, JSON.stringify(allowed.reasons));
  const wide = childRequest(writable.parent, childSpec({ key: 'wide', readOnly: false }), { env: writable.env });
  assert.equal(wide.choice, null);
  assert.equal(wide.reasons[0].code, 'child-permission-boundary');
  const readOnlyParent = practicalFixture(t);
  const raised = childRequest(readOnlyParent.parent, childSpec({ key: 'raised', readOnly: false }), { env: readOnlyParent.env });
  assert.equal(raised.choice, null);
  assert.equal(raised.reasons[0].code, 'child-permission-boundary');
});

test("a routed parent's delegation section names the commands, its grant, and the native route only for Claude", () => {
  const codex = delegationBrief({ harness: 'codex', limit: 2 });
  assert.match(codex, /^\n## Delegating read-only sub-work\n/);
  for (const text of ['ORBIT_ROUTER_PARENT', 'up to 2 bounded', 'orbit router child template > child.json', 'orbit router child run --input child.json',
    'Exit 0: its acceptance checks passed', 'Exit 3: held', 'readOnly: true', 'evidence, not a verdict']) assert.ok(codex.includes(text), text);
  assert.doesNotMatch(codex, /orbit-child:/, 'a Codex parent has no native route');
  const claude = delegationBrief({ harness: 'claude', limit: 1 });
  assert.ok(claude.includes('up to 1 bounded'));
  assert.match(claude, /orbit router child request --input child\.json/);
  assert.match(claude, /`orbit-child:<key>`/);
  assert.match(claude, /any other\n {3}Agent call is denied/);
  // Every command the section names is one the router CLI accepts.
  for (const sub of ['template', 'request', 'run']) assert.match(readFileSync(fileURLToPath(new URL('../ops/router.mjs', import.meta.url)), 'utf8'), new RegExp(`'${sub}'`));
});
