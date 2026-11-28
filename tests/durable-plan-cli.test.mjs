import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, symlinkSync, unlinkSync, chmodSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixture, actor, createInput, assignmentInput, firstCreate, mutation, orbit } from './helpers/durable-plan-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { LIMITS } from '../lib/durable-plan.mjs';

function parsed(r) { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); }
function refused(r, pattern, status = 2) { assert.equal(r.status, status, r.stderr); assert.match(r.stderr, pattern); }

test('a missing --input on a plan mutation is named as missing', t => {
  const f = fixture(t), input = join(f.worktree, 'missing.json');
  const snapshot = () => readdirSync(f.home, { recursive: true, withFileTypes: true }).map(entry => [
    join(entry.parentPath, entry.name), entry.isFile() ? readFileSync(join(entry.parentPath, entry.name)) : null,
  ]);
  for (const existing of [false, true]) {
    const plan = existing ? parsed(f.cli(firstCreate, createInput())).plan : null;
    for (const command of ['create', 'update', 'attach', 'retire', 'replace', 'revise', 'receipt']) {
      const before = snapshot();
      const r = f.cli([command, '--expected-revision', String(plan?.revision ?? 0), '--input', input]);
      assert.equal(r.status, 2, r.stderr);
      assert.equal(r.stdout, '');
      assert.deepEqual(snapshot(), before);
      assert.equal(r.stderr, `orbit plan: invalid: --input: missing file ${JSON.stringify(input)}\n`);
    }
  }
});

for (const kind of ['symlink', 'dangling-symlink', 'group-writable', 'world-writable']) {
  test(`plan mutation ${kind} --input keeps its trust refusal and durable state`, t => {
    const f = fixture(t), created = parsed(f.cli(firstCreate, createInput()));
    const input = join(f.worktree, 'mutation.json'), target = join(f.worktree, 'target.json');
    if (kind === 'symlink' || kind === 'dangling-symlink') {
      if (kind === 'symlink') writeFileSync(target, '{}', { mode: 0o600 });
      symlinkSync(target, input);
    } else {
      writeFileSync(input, '{}', { mode: 0o600 });
      chmodSync(input, kind === 'group-writable' ? 0o620 : 0o602);
    }
    const before = readFileSync(created.record);
    for (const command of ['create', 'update', 'receipt']) {
      const r = f.cli([command, '--expected-revision', '1', '--input', input]);
      refused(r, /symlink input\/record path refused|untrusted plan path/);
      assert.doesNotMatch(r.stderr, /missing file/);
      assert.deepEqual(readFileSync(created.record), before);
    }
  });
}

for (const kind of ['missing', 'symlink', 'dangling-symlink', 'group-writable', 'world-writable', 'oversized']) {
  test(`plan route ${kind} --input preserves existing durable state and writes no decision`, t => {
    const f = fixture(t), created = parsed(f.cli(firstCreate, createInput()));
    const input = join(f.worktree, 'route-contract.json'), output = join(f.worktree, 'decision.json');
    if (kind === 'symlink' || kind === 'dangling-symlink') {
      const target = join(f.worktree, 'target.json');
      if (kind === 'symlink') writeFileSync(target, '{}', { mode: 0o600 });
      symlinkSync(target, input);
    } else if (kind !== 'missing') {
      writeFileSync(input, kind === 'oversized' ? ' '.repeat(LIMITS.input + 1) : '{}', { mode: 0o600 });
      if (kind === 'group-writable') chmodSync(input, 0o620);
      if (kind === 'world-writable') chmodSync(input, 0o602);
    }
    const snapshot = () => readdirSync(f.home, { recursive: true, withFileTypes: true }).map(entry => [
      join(entry.parentPath, entry.name), entry.isFile() ? readFileSync(join(entry.parentPath, entry.name)) : null,
    ]);
    const before = snapshot();
    const r = f.cli(['route', '--step', 'build', '--binding', 'task:T-FIXTURE', '--input', input, '--out', output, '--json']);
    assert.equal(r.status, 2, r.stderr);
    assert.equal(r.stdout, '');
    assert.equal(existsSync(output), false);
    assert.deepEqual(snapshot(), before);
    if (kind === 'missing') {
      assert.ok(r.stderr.includes(input), r.stderr);
      assert.match(r.stderr, /--input: missing file/);
    } else {
      assert.match(r.stderr, kind === 'oversized' ? /byte limit/ : /symlink|untrusted/);
      assert.doesNotMatch(r.stderr, /missing file/);
    }
    assert.equal(parsed(f.cli(['show', '--json'])).plan.revision, created.plan.revision);
  });
}

test('actual command supports create/read/update/attach/revise/receipt/retire and prints the persisted bytes', t => {
  const f = fixture(t), created = parsed(f.cli(firstCreate, createInput()));
  let p = created.plan;
  assert.deepEqual(JSON.parse(readFileSync(created.record)).revisions, [p]);
  const human = f.cli(['show']);
  assert.equal(human.status, 0, human.stderr); assert.match(human.stdout, /revision 1 active/); assert.match(human.stdout, /in_progress build: Build/);
  p = parsed(f.cli(mutation('revise', p), { writer: actor, reason: 'Qualified explicit choice', assignments: [assignmentInput()] })).plan;
  p = parsed(f.cli(mutation('receipt', p), { writer: actor, reason: 'External launcher receipt', receipt: { attempt_id: 'a1', dispatch_key: 'd1', step_id: 'build', decision_revision: 1, receipt_ref: 'receipt:a1', actual: null, observation: 'unknown' } })).plan;
  const writer = { provider: 'claude', session_id: 'restored' };
  p = parsed(f.cli(mutation('attach', p), { writer, reason: 'Explicit same-task restore', binding: createInput().bindings[0] })).plan;
  p = parsed(f.cli(mutation('update', p), { writer, reason: 'Progress', pr: 'pr:10' })).plan;
  p = parsed(f.cli(mutation('retire', p), { writer, reason: 'Accepted independently' })).plan;
  const history = parsed(f.cli(['history', '--plan', p.plan_id, '--json']));
  assert.equal(history.revisions.length, 6); assert.deepEqual(history.revisions.at(-1), p);
  assert.deepEqual(JSON.parse(readFileSync(created.record)).revisions, history.revisions);
  refused(f.cli(['show']), /no active plan/, 4);
});

test('input files, JSON errors, unknown options and missing compare-and-swap produce bounded exit messages', t => {
  const f = fixture(t), inputFile = join(f.root, 'input.json');
  writeFileSync(inputFile, JSON.stringify(createInput()));
  const args = ['create', '--expected-revision', '0', '--input', inputFile, '--json'];
  parsed(f.cli(args));
  refused(f.cli(['update', '--input', inputFile]), /expected-revision/);
  refused(f.cli(['show', '--wrong']), /unknown/);
  refused(f.cli(['show', '--input', inputFile]), /read commands/);
  const bad = spawnExited(orbit, ['plan', ...firstCreate], { cwd: f.other, env: f.env, encoding: 'utf8', input: '{' });
  refused(bad, /corrupt JSON/);
});

test('control sequences, oversized input, prototype keys, duplicate ids and multiple current steps never persist', t => {
  const f = fixture(t);
  for (const modify of [
    x => { x.goal.text = 'hello\x1b[31mred'; },
    x => { x.goal.source.ref = 'bad\u202efact'; },
    x => { x.goal.text = 'x'.repeat(4097); },
    x => { x.extensions = JSON.parse('{"future":{"version":1,"__proto__":{"polluted":true}}}'); },
    x => { x.steps[1].id = 'build'; },
    x => { x.steps[1].status = 'in_progress'; },
  ]) {
    const input = createInput(); modify(input);
    refused(f.cli(firstCreate, input), /invalid/);
    refused(f.cli(['show', '--json']), /no active plan/, 4);
  }
  const large = spawnExited(orbit, ['plan', ...firstCreate], { cwd: f.worktree, env: f.env, encoding: 'utf8', input: ' '.repeat(LIMITS.input + 1) });
  refused(large, /byte limit/);
});

test('corrupt, foreign, oversized and unsupported persisted records are refused without overwriting evidence', t => {
  const f = fixture(t), created = parsed(f.cli(firstCreate, createInput()));
  const ledger = JSON.parse(readFileSync(created.record));
  const variants = [
    '{',
    JSON.stringify({ ...ledger, version: 9 }),
    JSON.stringify({ ...ledger, identity: { ...ledger.identity, worktree: f.other } }),
    JSON.stringify({ ...ledger, revisions: [{ ...created.plan, steps: [] }] }),
    ' '.repeat(LIMITS.record + 1),
  ];
  for (const bytes of variants) {
    writeFileSync(created.record, bytes);
    refused(f.cli(['show', '--json']), /invalid/);
    refused(f.cli(mutation('update', created.plan), { writer: actor, reason: 'Attempt update', pr: 'pr:1' }), /invalid/);
    assert.equal(readFileSync(created.record, 'utf8'), bytes);
  }
});

test('symlink input, record, state ancestor and Git marker are rejected without touching their targets', t => {
  const f = fixture(t), input = join(f.root, 'real.json'), link = join(f.root, 'link.json');
  writeFileSync(input, JSON.stringify(createInput())); symlinkSync(input, link);
  refused(f.cli(['create', '--expected-revision', '0', '--input', link]), /symlink|untrusted/);
  const directoryLink = join(f.root, 'directory-link'); symlinkSync(f.worktree, directoryLink);
  refused(f.cli(['create', '--expected-revision', '0', '--input', `${directoryLink}/../real.json`]), /symlink/);
  const created = parsed(f.cli(firstCreate, createInput()));
  const bytes = readFileSync(created.record);
  const target = join(f.root, 'target.json'); writeFileSync(target, bytes, { mode: 0o600 });
  unlinkSync(created.record); symlinkSync(target, created.record);
  refused(f.cli(['show']), /symlink|untrusted/);
  refused(f.cli(mutation('update', created.plan), { writer: actor, reason: 'Attempt', pr: 'pr:1' }), /symlink|untrusted/);
  assert.deepEqual(readFileSync(target), bytes);
  const otherHome = join(f.root, 'other-home'), outside = join(f.root, 'outside');
  mkdirSync(otherHome); mkdirSync(outside); symlinkSync(outside, join(otherHome, '.local'));
  refused(f.cli(firstCreate, createInput(), f.other, { HOME: otherHome }), /untrusted/);
  assert.deepEqual(readdirSync(outside), []);
  const marker = join(f.other, '.git'), realMarker = join(f.root, 'git-marker');
  writeFileSync(realMarker, readFileSync(marker)); unlinkSync(marker); symlinkSync(realMarker, marker);
  refused(f.cli(firstCreate, createInput(), f.other), /symlink Git/);
});

test('world-readable records and foreign worktree copies fail ownership validation', t => {
  const f = fixture(t), a = parsed(f.cli(firstCreate, createInput()));
  chmodSync(a.record, 0o644);
  refused(f.cli(['show']), /untrusted/);
  chmodSync(a.record, 0o600);
  const b = parsed(f.cli(firstCreate, createInput(), f.other));
  writeFileSync(b.record, readFileSync(a.record));
  refused(f.cli(['show'], undefined, f.other), /foreign/);
  const fake = join(f.root, 'unregistered'); mkdirSync(fake);
  writeFileSync(join(fake, '.git'), `gitdir: ${a.plan.identity.git_dir}\n`);
  refused(f.cli(firstCreate, createInput(), fake), /foreign|unregistered/);
});

test('held writer lock reports a conflict and is never stolen by age', t => {
  const f = fixture(t), created = parsed(f.cli(firstCreate, createInput()));
  const lock = join(dirname(created.record), 'writer.lock');
  mkdirSync(lock, { mode: 0o700 });
  writeFileSync(join(lock, 'owner.json'), '{"pid":99999999,"started_at":"2000-01-01"}');
  const bytes = readFileSync(created.record);
  refused(f.cli(mutation('update', created.plan), { writer: actor, reason: 'Try', pr: 'pr:1' }), /writer conflict/, 3);
  assert.deepEqual(readFileSync(created.record), bytes); assert.ok(existsSync(lock));
  assert.equal(parsed(f.cli(['show', '--json'])).plan.revision, 1);
});

test('OS file-size write failure preserves the committed bytes and permits explicit retry', t => {
  const f = fixture(t), created = parsed(f.cli(firstCreate, createInput()));
  const before = readFileSync(created.record);
  const input = { writer: actor, reason: 'Exercise failed write', pr: 'x'.repeat(4000) };
  // Actual OS failure at the process boundary; no stub replaces the store or filesystem implementation.
  const r = spawnExited('bash', ['-c', 'trap "" XFSZ; ulimit -f 2; exec "$@"', 'write-limit', orbit, 'plan', ...mutation('update', created.plan)], {
    cwd: f.worktree, env: f.env, encoding: 'utf8', input: JSON.stringify(input), timeout: 15000,
  });
  refused(r, /I\/O failed/);
  assert.deepEqual(readFileSync(created.record), before);
  assert.deepEqual(readdirSync(dirname(created.record)), ['record.json']);
  const retried = parsed(f.cli(mutation('update', created.plan), input));
  assert.equal(retried.plan.revision, 2); assert.equal(retried.plan.pr, input.pr);
});

test('commands never call providers/network tools or alter provider settings when native checklist tools are disabled', t => {
  const f = fixture(t), bin = join(f.root, 'bin'); mkdirSync(bin);
  const touched = join(f.root, 'unexpected');
  for (const tool of ['claude', 'codex', 'mirror', 'gh', 'curl', 'wget']) {
    writeFileSync(join(bin, tool), '#!/bin/sh\nprintf unexpected > "$HOME/../unexpected"\nexit 99\n', { mode: 0o755 });
  }
  mkdirSync(join(f.home, '.codex')); mkdirSync(join(f.home, '.claude'));
  const codex = join(f.home, '.codex', 'config.toml'), claude = join(f.home, '.claude', 'settings.json');
  writeFileSync(codex, '[tools.update_plan]\nenabled = false\n'); writeFileSync(claude, '{}\n');
  const settings = [readFileSync(codex), readFileSync(claude)];
  const env = { PATH: `${bin}:${f.env.PATH}`, CLAUDE_CODE_ENABLE_TODO_TOOLS: '0' }; // path-allow: bash, node and git run the actual local CLI; providers/network tools are refusal stubs
  const p = parsed(f.cli(firstCreate, createInput(), f.worktree, env)).plan;
  parsed(f.cli(mutation('update', p), { writer: actor, reason: 'Explicit fallback', pr: 'pr:1' }, f.worktree, env));
  assert.equal(existsSync(touched), false);
  assert.deepEqual([readFileSync(codex), readFileSync(claude)], settings);
});
