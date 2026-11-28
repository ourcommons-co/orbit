// tests/helpers/child-status.mjs: a child that ends without an exit status is reported with how it ended. On the
// parent commit (BF-MVT5ZGWOOY2N) the runners returned the raw spawnSync result, and the callers' status assertions,
// `assert.equal(r.status, 0, r.stderr)`, printed only `null !== 0` for a signal, and for a child that never
// started a TypeError about the undefined message (Node 26) or the same `null !== 0` (Node 22): neither named the
// signal or the spawn error, so BF-MVRNPP1RHPUT's macOS CI failure could not say which it had seen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ended, exited, spawnExited } from './helpers/child-status.mjs';

const NOWHERE = '/nonexistent/orbit-no-such-binary';

test('child status: a child ended by a signal is reported with the signal, never as a bare null status', () => {
  const r = spawnSync('sh', ['-c', 'echo partial >&2; kill -KILL $$'], { encoding: 'utf8' });
  assert.equal(r.status, null, 'the reproduction: SIGKILL leaves no exit status');
  assert.throws(() => exited(r, 'sh kill'), (e) => {
    assert.ok(e instanceof assert.AssertionError, `an assertion failure, not another error: ${e}`);
    assert.equal(e.message, 'sh kill ended without an exit status: status null, signal SIGKILL\nstderr: partial\n');
    return true;
  });
  assert.throws(() => spawnExited('sh', ['-c', 'kill -KILL $$'], { encoding: 'utf8' }),
    { message: 'sh -c kill -KILL $$ ended without an exit status: status null, signal SIGKILL\nstderr: ' });
});

test('child status: a child that never started is reported with its spawn error', () => {
  const r = spawnSync(NOWHERE, ['--flag'], { encoding: 'utf8' });
  assert.equal(r.status, null); assert.equal(r.error?.code, 'ENOENT', 'the reproduction: a missing executable');
  assert.throws(() => exited(r), { message: `child ended without an exit status: status null, signal null, error ENOENT\nstderr: ${r.stderr}` });
  assert.throws(() => spawnExited(NOWHERE, ['--flag'], { encoding: 'utf8' }), (e) => {
    assert.ok(e.message.startsWith(`${NOWHERE} --flag ended without an exit status: status null, signal null, error ENOENT\n`), e.message);
    return true;
  });
});

test('child status: a child that exited passes through unchanged, whatever its status', () => {
  for (const code of [0, 3]) {
    const r = spawnExited('sh', ['-c', `echo out; echo err >&2; exit ${code}`], { encoding: 'utf8' });
    assert.deepEqual([r.status, r.signal, r.stdout, r.stderr], [code, null, 'out\n', 'err\n']);
    assert.equal(ended(r), `status ${code}, signal null\nstderr: err\n`);
  }
  assert.equal(exited(spawnSync('true')).status, 0, 'a Buffer result passes too');
  assert.equal(spawnExited('true').status, 0, 'the default argument list is empty');
});

// Raw spawns are intentional only at these reviewed sites. Count references as well as calls so an indirect
// runner (e.g. launch = spawnSync) cannot slip through. Counts prevent a new raw runner hiding beside a probe.
// Strings, generated child programs, regexps and comments are not host runner references.
const RAW_SPAWNS = {
  'adopt.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'agent-deck-recovery.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'aristotle-bar.test.mjs': [2, "discarded setup results"],
  'aristotle.test.mjs': [4, "discarded setup results"],
  'autonomy-flags.test.mjs': [19, "availability probes, delays or best-effort cleanup; discarded setup results; output or pid only"],
  'autonomy.test.mjs': [3, "discarded setup results; stdout-only CLI runner"],
  'backlog-cli.test.mjs': [4, "output or pid only"],
  'backlog-lint.test.mjs': [2, "lint result immediately passes through childExited; source fixture pins its spawn spelling"],
  'base-verdict.test.mjs': [5, "availability probes, delays or best-effort cleanup; discarded setup results; output or pid only"],
  'batch-briefs.test.mjs': [4, "availability probes, delays or best-effort cleanup; discarded setup results"],
  'brainstorm-brief.test.mjs': [2, "discarded setup results"],
  'chain-isolation.test.mjs': [2, 'discarded git setup results'],
  'child-status.test.mjs': [4, "signal and ENOENT reproductions, plus explicit exited pass-through"],
  'ci-workflow.test.mjs': [4, "optional ShellCheck ENOENT probes; started children pass through exited"],
  'config.test.mjs': [4, "availability probes, delays or best-effort cleanup; output or pid only"],
  'design-map-depth-corpus.test.mjs': [2, "optional Poppler availability probe"],
  'design-map-repair.test.mjs': [2, "output or pid only"],
  'design-map-setup.test.mjs': [2, "output or pid only"],
  'design-map-study.test.mjs': [3, "discarded setup results; output or pid only"],
  'dispatch-headless.test.mjs': [6, "output or pid only; availability probes"],
  'einstein-schedule.test.mjs': [2, "discarded setup results"],
  'einstein.test.mjs': [2, "discarded setup results"],
  'for-you-preview.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'for-you.test.mjs': [4, "availability probes, delays or best-effort cleanup; output or pid only"],
  'headroom.test.mjs': [4, "output or pid only"],
  'helpers/child-status.mjs': [2, "the one implementation that validates the raw result"],
  'helpers/ci-evidence.mjs': [2, "GitHub evidence transport handles its own spawn errors and exit codes"],
  'helpers/ci-shard.mjs': [2, "suite launcher propagates child status and spawn errors, without test assertions"],
  'helpers/handoff-clipboard-trace.mjs': [2, "instrumentation records raw process outcomes"],
  'helpers/jev-project.mjs': [2, "discarded setup results"],
  'helpers/latency-backlog-fixture.mjs': [2, "git setup helper throws its own error; no result reaches a status assertion"],
  'helpers/latency-calibration.mjs': [2, "exited runs after the timing sample, outside the measured interval"],
  'helpers/open-view-fixture.mjs': [2, "PTY timeout reproduction needs raw errors; check and normal callers use exited"],
  'helpers/pty-run.mjs': [2, "intentional caller-timeout reproduction; normal callers use exited"],
  'helpers/shared-state-benchmark.mjs': [4, "resource-gated benchmark handles its own child failures; no test assertions"],
  'helpers/pgrep-fixture.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'helpers/probe.mjs': [4, "process observations preserve unknown, signal and spawn-error outcomes"],
  'helpers/program-report-clock.mjs': [4, "instrumentation wraps and delegates the original builtin"],
  'helpers/sibling-producer-fixture.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'helpers/trash-recovery.mjs': [2, "failure diagnostics record raw lsof observations"],
  'helpers/worktree-refresh-fixture.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'helpers/yolo.mjs': [2, "discarded git setup results"],
  'hooks.test.mjs': [3, "availability probes, delays or best-effort cleanup; discarded setup results"],
  'installed-behind.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'installed-copy.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'machine-hygiene.test.mjs': [3, "output or pid only"],
  'memory-inbox-add.test.mjs': [2, "output or pid only"],
  'memory-swap.test.mjs': [2, "output or pid only"],
  'mint-sibling-pty-teardown.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'mirror-dispatch.test.mjs': [4, "availability probes, delays or best-effort cleanup; output or pid only"],
  'mirror-workers.test.mjs': [3, "output or pid only; availability probes"],
  'open-view-processes.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'open-view-teardown.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'operator-help.test.mjs': [2, "optional zsh ENOENT probe, then exited before status assertions"],
  'ops-aristotle.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'ops-backlog.test.mjs': [7, "availability probes, delays or best-effort cleanup; output or pid only"],
  'ops-brainstorm.test.mjs': [8, "availability probe, discarded git setup, and zsh runner already returns exited(r)"],
  'ops-chain-watch.test.mjs': [6, "availability probes, delays or best-effort cleanup; discarded setup results; output or pid only"],
  'ops-codex.test.mjs': [2, "output or pid only"],
  'ops-einstein.test.mjs': [7, "availability probes, delays or best-effort cleanup; output or pid only"],
  'ops-help.test.mjs': [4, "availability probes and stdout-only fzf filtering"],
  'ops-home.test.mjs': [4, "availability probes, delays or best-effort cleanup"],
  'ops-keep-awake.test.mjs': [4, "availability probes, delays or best-effort cleanup; availability probes"],
  'ops-latency.test.mjs': [7, "availability probes, delays or best-effort cleanup; output or pid only"],
  'ops-load.test.mjs': [3, "raw ps failure evidence and a dead-pid fixture"],
  'ops-memory-view.test.mjs': [3, "availability probes, delays or best-effort cleanup; output or pid only"],
  'ops-menu-pty-teardown.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'ops-program-watch.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'ops-tokens.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'ops-tooling-agent-holds.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'ops-tooling.test.mjs': [5, "availability probes, delays or best-effort cleanup; output or pid only"],
  'ops-ui.test.mjs': [12, "availability probes, delays or best-effort cleanup; output or pid only"],
  'ops-worktrees.test.mjs': [4, "availability probes, delays or best-effort cleanup; output or pid only"],
  'orbit-status.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'owned-processes.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'plan-check.test.mjs': [2, "discarded setup results"],
  'probe.test.mjs': [2, "output or pid only"],
  'program-dry-launch.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'program-pty-teardown.test.mjs': [2, "intentional outer ETIMEDOUT; other outcomes pass through childExited"],
  'pty-run-teardown.test.mjs': [3, "zsh and Python availability probes"],
  'propagation.test.mjs': [3, "availability probes, delays or best-effort cleanup; output or pid only"],
  'rule-guard.test.mjs': [4, "discarded git/hook setup results and dead-pid fixture"],
  'run.test.mjs': [7, "availability probes, delays or best-effort cleanup; output or pid only"],
  'session-record.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'static-safety.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'tab-speech.test.mjs': [2, "discarded setup results"],
  'ui-design-flow.test.mjs': [3, "discarded setup results; output or pid only"],
  'unblock.test.mjs': [3, "availability probes, delays or best-effort cleanup"],
  'worktree-claim.test.mjs': [3, "output or pid only"],
  'worktree-footprint.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'worktree-owner.test.mjs': [3, "output or pid only"],
  'yolo-hooks.test.mjs': [2, "discarded setup results"],
  'yolo-report.test.mjs': [2, "availability probes, delays or best-effort cleanup"],
  'yolo.test.mjs': [2, "discarded setup results"],
};

function rawSpawnCount(source) {
  // Skip comments, quoted strings and regexps, but visit the executable expressions inside templates.
  // This is a lexical convention pin; it counts imported/aliased and indirect references without dataflow.
  const opaque = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|(['"])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/(?:\\[^\r\n]|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[dgimsuvy]*/y;
  const identifier = /[A-Za-z_$][\w$]*/y;
  let at = 0, count = 0;
  function template() {
    at++;
    while (at < source.length) {
      if (source[at] === '\\') at += 2;
      else if (source[at] === '`') { at++; return; }
      else if (source.startsWith('${', at)) { at += 2; code(1); }
      else at++;
    }
  }
  function code(depth = 0) {
    let regexp = true;
    while (at < source.length) {
      if (source[at] === '`') { template(); regexp = false; continue; }
      opaque.lastIndex = at;
      const token = source[at] !== '/' || source.startsWith('//', at) || source.startsWith('/*', at) || regexp
        ? opaque.exec(source) : null;
      if (token) {
        if (!token[0].startsWith('//') && !token[0].startsWith('/*')) regexp = false;
        at = opaque.lastIndex;
        continue;
      }
      identifier.lastIndex = at;
      const name = identifier.exec(source);
      if (name) {
        if (name[0] === 'spawnSync') count++;
        regexp = /^(return|throw|case|yield|await|delete|typeof|void|in|of|instanceof)$/.test(name[0]);
        at = identifier.lastIndex;
        continue;
      }
      const char = source[at++];
      if (!/\s/.test(char)) regexp = /[=([{,:;!?&|+*%~<>^/-]/.test(char);
      if (depth && char === '{') depth++;
      else if (depth && char === '}' && --depth === 0) return;
    }
  }
  code();
  return count;
}

function rawSpawnViolations(sources, allowed = RAW_SPAWNS) {
  const violations = [];
  for (const [file, source] of Object.entries(sources)) {
    const count = rawSpawnCount(source), [expected, reason] = allowed[file] ?? [0, ''];
    if (count !== expected || (expected && !reason.trim())) violations.push(file);
  }
  for (const file of Object.keys(allowed)) if (!Object.hasOwn(sources, file)) violations.push(file);
  return violations.sort();
}

test('child status: every raw runner is named with its reason and reference count', () => {
  const sources = Object.fromEntries(readdirSync(import.meta.dirname, { recursive: true })
    .filter(file => file.endsWith('.mjs'))
    .map(file => [file, readFileSync(join(import.meta.dirname, file), 'utf8')]));
  assert.deepEqual(rawSpawnViolations(sources), [],
    'Route status-checked runners through spawnExited/exited; review and name any intentional raw exception.');
});

test('child status: the pin catches a new raw runner and a regression beside an allowed probe', () => {
  const runner = "const run = () => spawnSync('sh', ['-c', 'true']);";
  assert.deepEqual(rawSpawnViolations({ 'new.test.mjs': runner }, {}), ['new.test.mjs']);
  const probe = "const missing = spawnSync('sh', ['-c', 'command -v zsh']).status !== 0;";
  const allowed = { 'mixed.test.mjs': [1, 'availability probe'] };
  assert.deepEqual(rawSpawnViolations({ 'mixed.test.mjs': probe }, allowed), []);
  assert.deepEqual(rawSpawnViolations({ 'mixed.test.mjs': probe + runner }, allowed), ['mixed.test.mjs']);
  assert.deepEqual(rawSpawnViolations({ 'mixed.test.mjs': probe }, { 'mixed.test.mjs': [1, ''] }), ['mixed.test.mjs']);
  assert.deepEqual(rawSpawnViolations({}, allowed), ['mixed.test.mjs']);
  assert.equal(rawSpawnCount("const quote = s => `\"${s.replace(/'/g, `\\\\'`)}\"`; spawnSync('sh');"), 1,
    'nested templates do not hide the next raw runner');
  assert.equal(rawSpawnCount('`literal spawnSync() ${spawnSync("sh", [{ nested: true }])}`'), 1,
    'template expressions execute in the host while literal text does not');
  assert.equal(rawSpawnCount('`ratio ${(total / rows.length).toFixed(2)} attempts/PR`; spawnSync("sh");'), 1,
    'division in a template expression is not a regexp hiding the next runner');
  assert.equal(rawSpawnCount('const launch = spawnSync;'), 1, 'indirect runners count too');
  assert.equal(rawSpawnCount("import { spawnSync as raw } from 'node:child_process';"), 1, 'aliased imports count too');
  assert.equal(rawSpawnCount('// spawnSync(\n' + JSON.stringify(runner) + '; /spawnSync\\(/;'), 0,
    'comments, generated child programs and source regexps do not count');
});
