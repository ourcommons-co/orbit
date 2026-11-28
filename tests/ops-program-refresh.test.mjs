import './helpers/no-chain-env.mjs';
import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { programFixture } from './helpers/program-fixture.mjs';
import { shellQuote as q, NO_SIBLING_PTY } from './helpers/sibling-producer-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const orbit = resolve(import.meta.dirname, '..');
async function refresh(t, view, scenario = 'delayed', { suppress = false, driverDelayMs = 0,
  missingAcknowledgement = false } = {}) {
  const p = await programFixture(t), member = p.member();
  p.edit(s => { s.terminal = { reason: 'INITIAL', at: new Date().toISOString() }; });
  member.append('unit-start', { unit: 1, plan_unit: 'INITIAL' });
  const bin = join(p.home, 'bin'), cache = join(p.home, 'tmp');
  mkdirSync(bin); mkdirSync(cache);
  for (const name of ['gh', 'claude', 'codex', 'security', 'ps', 'lsof']) {
    writeFileSync(join(bin, name), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  }
  const trace = join(p.home, 'trace.jsonl'), preload = join(p.home, 'observe.mjs');
  const watcher = view === 'status' ? 'program_watch.mjs' : 'chain_watch.mjs';
  // Instrument startup/exit without substituting rows or the real change probe. The
  // visible generation comes from program state / run log consumed by real builders.
  writeFileSync(preload, `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
    import { setTimeout } from 'node:timers/promises';
    if (process.argv[1] === ${JSON.stringify(join(orbit, 'ops', watcher))}) {
      const args = process.argv.slice(2);
      const read = file => { try { return readFileSync(file, 'utf8'); } catch { return null; } };
      const log = row => appendFileSync(${JSON.stringify(trace)}, JSON.stringify({ ...row, pid: process.pid, at: Date.now() }) + '\\n');
      if (args.includes('--changed')) {
        const stamp = args[args.indexOf('--stamp') + 1], before = read(stamp);
        process.on('exit', () => { const after = read(stamp); log({ event: 'probe', changed: before !== after, fingerprint: after }); });
        if (${JSON.stringify(scenario)} === 'pending-probe' && before) {
          log({ event: 'probe-pending' });
          while (Number(read(${JSON.stringify(join(p.home, 'generation'))})) < 1) await setTimeout(10);
        }
      }
      if (args.includes('--rows')) {
        const counter = ${JSON.stringify(join(p.home, 'generation'))};
        const generation = existsSync(counter) ? Number(read(counter)) + 1 : 0;
        writeFileSync(counter, String(generation));
        log({ event: 'started', generation });
        process.on('SIGTERM', () => { log({ event: 'cancelled', generation }); process.exit(143); });
        if (generation) {
          const acknowledgement = ${JSON.stringify(join(p.home, 'driver-ack'))} + '-' + generation;
          const fail = message => {
            log({ event: 'acknowledgement-error', generation, message });
            throw new Error(message);
          };
          const deadline = Date.now() + 8000;
          while (!existsSync(acknowledgement)) {
            if (Date.now() >= deadline) fail('missing driver acknowledgement for generation ' + generation + ': ' + acknowledgement);
            await setTimeout(10);
          }
          if (read(acknowledgement) === 'cancel') {
            // Escape delivery precedes fzf decoding it. Let fzf cancel the
            // pending producer instead of publishing beneath that input.
            for (const end = Date.now() + 5000; Date.now() < end;) await setTimeout(10);
            fail('generation ' + generation + ' was not cancelled after driver acknowledgement: ' + acknowledgement);
          }
          if (${suppress}) { log({ event: 'suppressed', generation }); process.exit(7); }
          const label = 'REFRESH_G' + generation;
          if (${JSON.stringify(view)} === 'status') {
            const file = ${JSON.stringify(join(p.dir, 'program.json'))};
            const state = JSON.parse(read(file)); state.terminal.reason = label;
            writeFileSync(file, JSON.stringify(state));
          } else {
            appendFileSync(${JSON.stringify(join(member.dir, 'log.jsonl'))}, JSON.stringify({ event: 'unit-start', unit: 1, plan_unit: label, ts: new Date().toISOString() }) + '\\n');
          }
        }
        process.on('exit', code => { if (!code) log({ event: 'completed', generation }); });
      }
    }
  `);
  const config = {
    scenario, trace, log: join(member.dir, 'log.jsonl'),
    acknowledgement: join(p.home, 'driver-ack'), driverDelayMs, missingAcknowledgement,
    script: `source ${q(join(orbit, 'ops/agents.zsh'))}
      # Enable the required no-match control in this read-only view. Keep tracking.
      # Hide previews: a marker must come from published rows, never a preview.
      fzf() {
        local arg; local -a input_args
        for arg; do [[ $arg == --no-input ]] || input_args+=("$arg"); done
        command fzf "$input_args[@]" --preview-window=hidden \
          --bind='result:transform-header:printf "MATCHES:%s" "$FZF_MATCH_COUNT"'
      }
      ${view === 'status' ? '_wt_program_status' : '_wt_batch_status'}
      print PICKER_RETURNED`,
  };
  const r = spawnExited('python3', [join(orbit, 'tests/helpers/program-refresh-pty.py'), JSON.stringify(config)], {
    cwd: p.root, env: { ...p.env, ORBIT_HOME: orbit, ORBIT_MAIN: p.root, OPS_NO_SIGNAL: '1',
      CODEX_HOME: join(p.home, '.codex'), OPS_CODEX_SESSIONS: join(p.home, '.codex/sessions'),
      PATH: `${bin}:${process.env.PATH}`, TMPDIR: cache, TERM: 'xterm-256color', SHELL: '/bin/sh', // path-allow: zsh, fzf and python3 drive the scratch program refresh terminal
      FZF_DEFAULT_OPTS: '', FZF_DEFAULT_OPTS_FILE: '', NODE_OPTIONS: `--import=${preload}` },
    encoding: 'utf8', timeout: 65_000,
  });
  return r;
}

for (const view of ['status', 'history']) {
  test(`PROGRAMS ${view}: driver held two seconds beyond the minimum duration keeps ctrl-r inside the pending reload`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view, 'manual', { driverDelayMs: 2000 });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const { trace } = JSON.parse(r.stdout);
    assert.deepEqual(trace.filter(r => ['started', 'pending-key', 'driver-acknowledged', 'completed', 'cancelled'].includes(r.event))
      .map(r => [r.event, r.generation]), [
      ['started', 0], ['completed', 0], ['started', 1], ['pending-key', 1],
      ['driver-acknowledged', 1], ['completed', 1], ['started', 2], ['driver-acknowledged', 2], ['completed', 2],
    ]);
    const started = trace.find(r => r.event === 'started' && r.generation === 1);
    const key = trace.find(r => r.event === 'pending-key');
    assert.ok(key.at - started.at >= 5600, 'the driver outlasted the old release window by two seconds');
  });

  test(`PROGRAMS ${view}: missing driver acknowledgement fails with its generation and file`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view, 'delayed', { missingAcknowledgement: true });
    assert.equal(r.error, undefined, 'the fixture diagnoses failure before the outer timeout');
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /missing driver acknowledgement for generation 1: .*driver-ack-1/);
    assert.doesNotMatch(r.stderr, /"event": "completed", "generation": 1/);
  });

  test(`PROGRAMS ${view}: delayed publication survives changed fingerprints and continued log churn`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const { events, trace } = JSON.parse(r.stdout);
    assert.ok(events.includes('terminal restored'));
    for (const generation of [0, 1, 2]) {
      const started = trace.find(r => r.event === 'started' && r.generation === generation);
      const completed = trace.find(r => r.event === 'completed' && r.generation === generation);
      assert.ok(started && completed, `missing generation ${generation}: ${JSON.stringify(trace)}`);
      assert.equal(started.pid, completed.pid, 'the original producer must finish');
      if (generation) {
        assert.ok(completed.at - started.at >= 3600);
        const acknowledgement = trace.find(r => r.event === 'driver-acknowledged' && r.generation === generation);
        assert.ok(trace.indexOf(started) < trace.indexOf(acknowledgement));
        assert.ok(trace.indexOf(acknowledgement) < trace.indexOf(completed));
      }
    }
    assert.ok(trace.filter(r => r.event === 'probe' && r.changed).length >= 3);
    assert.equal(trace.some(r => r.event === 'cancelled'), false);
    t.diagnostic(JSON.stringify(trace.map(({ fingerprint, ...r }) => ({ ...r, ...(fingerprint ? { fingerprintBytes: fingerprint.length } : {}) }))));
  });
  test(`PROGRAMS ${view}: ctrl-r during pending refresh preserves the producer and works after publication`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view, 'manual');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const { events, trace } = JSON.parse(r.stdout);
    assert.ok(events.includes('ctrl-r while pending'));
    assert.ok(events.includes('ctrl-r after publication'));
    assert.deepEqual(trace.filter(r => ['started', 'completed', 'cancelled'].includes(r.event)).map(r => [r.event, r.generation]),
      [['started', 0], ['completed', 0], ['started', 1], ['completed', 1], ['started', 2], ['completed', 2]]);
    const first = trace.findIndex(r => r.event === 'completed' && r.generation === 1);
    const second = trace.findIndex(r => r.event === 'started' && r.generation === 2);
    // Probe order proves the manual path bypasses polling even when host scheduling delays the producer.
    assert.equal(trace.slice(first, second).some(r => r.event === 'probe'), false, 'manual refresh starts before another poll');
  });

  test(`PROGRAMS ${view}: ctrl-r invalidates a probe already in flight`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view, 'pending-probe');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const { trace } = JSON.parse(r.stdout);
    assert.ok(trace.some(r => r.event === 'probe-pending'));
    assert.deepEqual(trace.filter(r => ['started', 'completed'].includes(r.event)).map(r => [r.event, r.generation]),
      [['started', 0], ['completed', 0], ['started', 1], ['completed', 1]]);
  });

  test(`PROGRAMS ${view}: suppressed refresh diagnoses the missing generation`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view, 'delayed', { suppress: true });
    assert.equal(r.error, undefined, 'the helper must diagnose failure before the outer timeout');
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /missing generation\/transition: REFRESH_G1/);
    assert.match(r.stderr, /"event": "suppressed", "generation": 1/);
    assert.match(r.stderr, /"event": "probe", "changed": true/);
    assert.doesNotMatch(r.stderr, /"event": "completed", "generation": 1/);
  });

  for (const scenario of ['escape', 'tracked-escape']) {
    test(`PROGRAMS ${view}: ${scenario} during pending refresh returns with terminal restored`, { skip: NO_SIBLING_PTY }, async t => {
      const r = await refresh(t, view, scenario);
      assert.equal(r.status, 0, r.stderr + r.stdout);
      const { events, trace } = JSON.parse(r.stdout);
      assert.ok(events.includes('Escape sent'));
      assert.ok(events.includes('terminal restored'));
      assert.deepEqual(trace.filter(r => r.event === 'started').map(r => r.generation), [0, 1]);
      assert.equal(trace.some(r => r.event === 'completed' && r.generation === 1), false);
    });
  }

  test(`PROGRAMS ${view}: unchanged source ticks do no extra row work`, { skip: NO_SIBLING_PTY }, async t => {
    const r = await refresh(t, view, 'unchanged');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.ok(JSON.parse(r.stdout).events.includes('two unchanged ticks'));
  });

}
