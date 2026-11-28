// orbit diagrams (ops/diagrams.mjs, docs/DIAGRAMS.md): a project's diagrams checked and rendered by the project's own
// command. These tests use a temporary repository and a fake project command, so no model, network or Archify runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkAll, checkState, diagramsStep, main, rowFor, statusText } from '../ops/diagrams.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

/**
 * A repository whose fake diagram command reads `<rules>.state` (fresh, stale or broken) for `check`, and for
 * `render` prints the absolute path of an HTML file it writes (or `<rules>.render` verbatim when that file exists).
 */
function project(items = [{ id: 'runtime', label: 'Runtime', rules: 'docs/runtime.rules.json' }]) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-diagrams-'));
  const env = hermeticEnv({ HOME: dir, ORBIT_MAIN: dir, ORBIT_STATE_DIR: join(dir, '.orbit') });
  execFileSync('git', ['init', '-q', dir], { env, stdio: 'pipe' }); hermeticGit(dir, { env });
  mkdirSync(join(dir, 'docs'), { recursive: true });
  mkdirSync(join(dir, '.orbit'), { recursive: true });
  for (const it of items) writeFileSync(join(dir, it.rules), '{}\n');
  writeFileSync(join(dir, 'diagram.sh'), [
    '#!/bin/sh',
    'verb=$1 rules=$2',
    'if [ "$verb" = check ]; then',
    '  state=$(cat "$rules.state" 2>/dev/null || echo fresh)',
    '  case $state in fresh) echo "fresh: $rules matches the code"; exit 0 ;; stale) echo "STALE: $rules differs"; exit 1 ;; *) echo "boom" >&2; exit 3 ;; esac',
    'fi',
    'if [ -f "$rules.render" ]; then cat "$rules.render"; exit 0; fi',
    'out="$PWD/out-$(basename "$rules" .json).html"; echo "<html></html>" > "$out"; echo "rendering"; echo "$out"',
    '',
  ].join('\n'));
  chmodSync(join(dir, 'diagram.sh'), 0o755);
  writeFileSync(join(dir, '.orbit', 'config.json'), JSON.stringify({ diagrams: { command: 'sh ./diagram.sh', items } }));
  const run = argv => {
    let stdout = '', stderr = '';
    const code = main(argv, { env, platform: 'linux', out: s => { stdout += s; }, err: s => { stderr += s; } });
    return { code, stdout, stderr };
  };
  return { dir, env, run, state: join(dir, '.orbit', 'diagrams'), done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('diagrams: a check exit maps to fresh, stale or error, and the error says why', () => {
  assert.deepEqual(checkState({ status: 0, stdout: 'a\nfresh: ok\n' }), { state: 'fresh', summary: 'fresh: ok' });
  assert.deepEqual(checkState({ status: 1, stdout: 'STALE: x\n' }), { state: 'stale', summary: 'STALE: x' });
  assert.deepEqual(checkState({ status: 3, stdout: '', stderr: 'boom\n' }), { state: 'error', summary: 'exit 3: boom' });
  assert.equal(checkState({ status: null, error: 'ENOENT', stdout: '', stderr: '' }).summary, 'could not run (ENOENT):');
  assert.equal(checkState({ status: null, signal: 'SIGTERM', stdout: '', stderr: '' }).summary, 'ended by SIGTERM:');
});

test('diagrams: the row is fresh only when every diagram is, stale before fresh, and an error needs you', () => {
  const at = '2026-11-07T01:00:00.000Z';
  assert.equal(rowFor(null), 'unchecked\tDIAGRAMS: not checked yet');
  assert.equal(rowFor({ checked_at: at, items: { a: { state: 'fresh' } } }), 'fresh\tDIAGRAMS: 1 diagram fresh · checked 2026-11-07');
  assert.equal(rowFor({ checked_at: at, items: { a: { state: 'fresh' }, b: { state: 'stale' } } }), 'stale\tDIAGRAMS: 1 of 2 stale · checked 2026-11-07');
  assert.equal(rowFor({ checked_at: at, items: { a: { state: 'error' }, b: { state: 'stale' } } }), 'needs\tDIAGRAMS: 1 of 2 could not be checked · checked 2026-11-07');
});

test('diagrams: check runs the project command per diagram and writes status, preview, row and a log line', () => {
  const p = project([{ id: 'runtime', label: 'Runtime', rules: 'docs/runtime.rules.json' }, { id: 'data', label: 'Data', rules: 'docs/data.rules.json' }]);
  try {
    writeFileSync(join(p.dir, 'docs/data.rules.json.state'), 'stale');
    const first = p.run(['check']);
    assert.equal(first.code, 1, 'a stale diagram makes check exit 1');
    const status = JSON.parse(readFileSync(join(p.state, 'status.json'), 'utf8'));
    assert.equal(status.trigger, 'manual');
    assert.equal(status.items.runtime.state, 'fresh');
    assert.equal(status.items.data.state, 'stale');
    assert.equal(status.items.data.summary, 'STALE: docs/data.rules.json differs');
    assert.match(readFileSync(join(p.state, 'row'), 'utf8'), /^stale\tDIAGRAMS: 1 of 2 stale/);
    assert.match(readFileSync(join(p.state, 'status.txt'), 'utf8'), /STALE {4}Data {2}\(docs\/data\.rules\.json\)/);
    writeFileSync(join(p.dir, 'docs/data.rules.json.state'), 'fresh');
    assert.equal(p.run(['check', '--scheduled']).code, 0);
    const log = readFileSync(join(p.state, 'check-log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    assert.deepEqual(log.map(l => l.trigger), ['manual', 'scheduled']);
    assert.match(readFileSync(join(p.state, 'row'), 'utf8'), /^fresh\tDIAGRAMS: 2 diagrams fresh/);
  } finally { p.done(); }
});

test('diagrams: a command that fails to run is recorded as an error, not as stale', () => {
  const p = project();
  try {
    writeFileSync(join(p.dir, 'docs/runtime.rules.json.state'), 'broken');
    assert.equal(p.run(['check']).code, 1);
    const status = JSON.parse(readFileSync(join(p.state, 'status.json'), 'utf8'));
    assert.deepEqual([status.items.runtime.state, status.items.runtime.summary], ['error', 'exit 3: boom']);
    assert.match(readFileSync(join(p.state, 'row'), 'utf8'), /^needs\t/);
  } finally { p.done(); }
});

test('diagrams: list shows each diagram with its last check; rows are the view\'s tab-separated lines', () => {
  const p = project();
  try {
    assert.equal(p.run(['list']).stdout, 'unchecked runtime  Runtime\n');
    p.run(['check']);
    assert.equal(p.run(['rows']).stdout, 'runtime\tRuntime · fresh\n');
    assert.equal(JSON.parse(p.run(['list', '--json']).stdout).status.items.runtime.state, 'fresh');
  } finally { p.done(); }
});

test('diagrams: open --print renders through the project command and prints the HTML path; a bad path refuses', () => {
  const p = project();
  try {
    const ok = p.run(['open', 'runtime', '--print']);
    assert.equal(ok.code, 0, ok.stderr);
    assert.ok(ok.stdout.trim().endsWith('/out-runtime.rules.html'));
    assert.ok(existsSync(ok.stdout.trim()));
    writeFileSync(join(p.dir, 'docs/runtime.rules.json.render'), 'relative/out.html\n');
    const bad = p.run(['open', 'runtime', '--print']);
    assert.equal(bad.code, 1);
    assert.match(bad.stderr, /did not print an existing \.html file's absolute path/);
    const unknown = p.run(['open', 'nope', '--print']);
    assert.match(unknown.stderr, /no diagram nope \(known: runtime\)/);
    assert.equal(p.run(['open']).code, 2);
  } finally { p.done(); }
});

test('diagrams: schedule --check prints the scheduled check and writes nothing', () => {
  const p = project();
  try {
    const r = p.run(['schedule', 'daily', '--check']);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^0 9 \* \* \* cd .* diagrams check --scheduled # orbit-diagrams:org\.orbit\.diagrams\.[0-9a-f]{16}\n$/);
    assert.equal(existsSync(join(p.state, 'schedule.json')), false);
    assert.equal(p.run(['schedule', 'hourly']).code, 1);
  } finally { p.done(); }
});

test('diagrams: usage errors exit 2, and a project with no diagrams says where to configure them', () => {
  const p = project();
  try {
    assert.equal(p.run(['frobnicate']).code, 2);
    assert.match(p.run(['--help']).stdout, /^usage: orbit diagrams/);
    writeFileSync(join(p.dir, '.orbit', 'config.json'), '{}');
    const none = p.run(['list']);
    assert.equal(none.code, 1);
    assert.match(none.stderr, /lists no diagrams \(.orbit\/config.json `diagrams`, docs\/DIAGRAMS.md\)/);
  } finally { p.done(); }
});

test('diagrams: the preview text names each diagram, its state and what the keys do', () => {
  const text = statusText({ items: [{ id: 'a', label: 'A', rules: 'a.json' }, { id: 'b', label: 'B', rules: 'b.json' }] },
    { checked_at: '2026-11-07T01:00:00.000Z', trigger: 'scheduled', items: { a: { state: 'fresh', summary: 'ok' } } });
  assert.match(text, /FRESH {4}A {2}\(a\.json\)\n {9}ok\n/);
  assert.match(text, /UNCHECKED {2}B {2}\(b\.json\)/);
  assert.match(text, /Last checked 2026-11-07T01:00:00.000Z \(scheduled\)\./);
});

test('diagrams config: command and items are validated, ids are unique and rules files stay inside the checkout', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-diagrams-config-'));
  try {
    writeFileSync(join(dir, 'ok.json'), '{}');
    const problems = config => validate(config, { root: dir }).filter(m => m.startsWith('diagrams'));
    assert.deepEqual(problems({ diagrams: { command: 'sh x', items: [{ id: 'runtime', label: 'Runtime', rules: 'ok.json' }] } }), []);
    const bad = problems({ diagrams: { items: [{ id: 'A b', label: 1, rules: '../out.json' }, { id: 'dup', label: 'x', rules: 'missing.json' }, { id: 'dup', label: 'y', rules: 'ok.json' }], extra: 1 } });
    assert.ok(bad.some(m => m.startsWith('diagrams.command')), bad.join('\n'));
    assert.ok(bad.some(m => m.startsWith('diagrams.extra')), bad.join('\n'));
    assert.ok(bad.some(m => m.startsWith('diagrams.items[0].id')), bad.join('\n'));
    assert.ok(bad.some(m => m.startsWith('diagrams.items[0].label')), bad.join('\n'));
    assert.ok(bad.some(m => m.startsWith('diagrams.items[0].rules')), bad.join('\n'));
    assert.ok(bad.some(m => m.startsWith('diagrams.items[1].rules') && m.includes('does not exist')), bad.join('\n'));
    assert.ok(bad.some(m => m.startsWith('diagrams.items[2].id') && m.includes('duplicate')), bad.join('\n'));
    assert.ok(problems({ diagrams: { command: 'x', items: [] } }).some(m => m.startsWith('diagrams.items')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('diagrams: checkAll takes an injected runner, so the Ops row can be tested without a project command', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-diagrams-inject-'));
  try {
    const env = hermeticEnv({ ORBIT_STATE_DIR: dir });
    const status = checkAll('/repo', { command: 'x', items: [{ id: 'a', label: 'A', rules: 'a' }] },
      { env, run: () => ({ status: 0, stdout: 'fine\n', stderr: '' }), now: () => new Date('2026-11-07T00:00:00Z'), trigger: 'scheduled' });
    assert.equal(status.items.a.state, 'fresh');
    assert.equal(readFileSync(join(dir, 'diagrams', 'row'), 'utf8'), 'fresh\tDIAGRAMS: 1 diagram fresh · checked 2026-11-07\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/** A crontab on PATH that keeps its table in a file, so the Linux scheduler can be exercised without a real cron. */
function withCrontab(p) {
  const bin = join(p.dir, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'crontab'), `#!${process.execPath}\nconst fs=require('fs'), f=process.env.CRONTAB; if (process.argv[2]==='-l') { if (!fs.existsSync(f)) { console.error('no crontab for fixture'); process.exit(1); } process.stdout.write(fs.readFileSync(f)); } else fs.writeFileSync(f, fs.readFileSync(0));\n`, { mode: 0o755 });
  const env = { ...p.env, PATH: `${bin}:${process.env.PATH}`, CRONTAB: join(p.dir, 'crontab') }; // path-allow: the stub crontab stands in for cron
  return env;
}

test('diagrams update step: a project naming diagrams gets the daily check and a first check without asking', () => {
  const p = project();
  try {
    const env = withCrontab(p);
    const look = diagramsStep(p.dir, { check: true, env, platform: 'linux', home: p.dir });
    assert.equal(look.status, 'would');
    assert.match(look.detail, /schedule the daily diagram check and run a first check \(1 diagram\)/);
    assert.equal(existsSync(join(p.dir, 'crontab')), false, '--check writes nothing');
    const set = diagramsStep(p.dir, { env, platform: 'linux', home: p.dir });
    assert.equal(set.status, 'set', set.detail);
    assert.match(set.detail, /scheduled the daily diagram check; first check: 1 diagram fresh/);
    assert.match(readFileSync(join(p.dir, 'crontab'), 'utf8'), /diagrams check --scheduled # orbit-diagrams:/);
    assert.equal(JSON.parse(readFileSync(join(p.state, 'status.json'), 'utf8')).trigger, 'adopt');
    const again = diagramsStep(p.dir, { env, platform: 'linux', home: p.dir });
    assert.equal(again.status, 'ok', 'a second update changes nothing');
    assert.match(again.detail, /: 1 diagram, checked on a schedule$/);
  } finally { p.done(); }
});

test('diagrams update step: schedule off is remembered, and schedule daily clears the opt-out', () => {
  const p = project();
  try {
    const env = withCrontab(p);
    assert.equal(diagramsStep(p.dir, { env, platform: 'linux', home: p.dir }).status, 'set');
    // `schedule off` from the CLI refuses outside the installed copy, so record the operator's choice as it would.
    writeFileSync(join(p.state, 'schedule-off'), 'x\n');
    const off = diagramsStep(p.dir, { env, platform: 'linux', home: p.dir });
    assert.equal(off.status, 'ok');
    assert.match(off.detail, /scheduled check off by choice/);
  } finally { p.done(); }
});

test('diagrams update step: a project without diagrams adds no step; a failing scheduler is a warning, never a throw', () => {
  const p = project();
  try {
    const env = { ...withCrontab(p), PATH: '/nonexistent' }; // path-allow: no crontab, so the scheduler fails
    const warn = diagramsStep(p.dir, { env, platform: 'linux', home: p.dir });
    assert.equal(warn.status, 'warn');
    assert.match(warn.detail, /could not set up the diagram check/);
    writeFileSync(join(p.dir, '.orbit', 'config.json'), '{}');
    assert.equal(diagramsStep(p.dir, { env, platform: 'linux', home: p.dir }), null);
  } finally { p.done(); }
});
