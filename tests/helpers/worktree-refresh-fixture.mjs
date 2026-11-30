import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openViewFixture } from './open-view-fixture.mjs';
import { siblingPicker, shellQuote } from './sibling-producer-fixture.mjs';
import { hermeticGit } from './hermetic-git.mjs';
import { spawnExited } from './child-status.mjs';

const OPS = new URL('../../ops/', import.meta.url).pathname.replace(/\/$/, '');
const read = file => readFileSync(file, 'utf8');
export function remainingProducerFixture(t) {
  const fx = openViewFixture(t);
  Object.assign(fx.env, { CODEX_HOME: join(fx.base, '.codex'),
    OPS_CODEX_SESSIONS: join(fx.base, '.codex/sessions'), CLAUDE_CONFIG_DIR: join(fx.base, '.claude'),
    ORBIT_TOKENS_CONFIG: join(fx.base, 'tokens.json'), ORBIT_TOKENS_GH: join(fx.base, 'no-gh'),
    CHAIN_RUNS_DIR: join(fx.base, 'runs'), CHAIN_PROGRAMS_DIR: join(fx.base, 'programs'),
    TMPDIR: fx.cache });
  writeFileSync(fx.env.ORBIT_TOKENS_CONFIG, '{"planFetchMinutes":0}');
  for (const bin of ['gh', 'claude', 'codex', 'security']) {
    const file = join(fx.base, 'bin', bin);
    writeFileSync(file, '#!/bin/sh\nexit 1\n'); chmodSync(file, 0o755);
  }
  return fx;
}

// Keep the shell list/row builders and real repositories. Only enumeration latency and
// external services are controlled; generation labels are actual fixture commit subjects.
export function worktreeRefreshPicker(t, { suppressReload = false, suppressInitial = false, pendingTimer = false,
  initialEofBarrier = false, missingReadiness = false, startupDelayMs = 0,
  initialTraceDelayMs = 0, initialEnumerationDelayMs = 0, bypassIdleGate = false, missingAcknowledgement = false, gatedManualRefresh = false } = {}) {
  const fx = remainingProducerFixture(t), q = shellQuote;
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const git = (...args) => {
    const r = spawnExited(realGit, ['-C', fx.main, ...args], { env: fx.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  Object.assign(fx.env, { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' });
  git('init', '-q', '-b', 'main'); hermeticGit(fx.main);
  git('commit', '-qm', 'WT_INITIAL', '--allow-empty');
  const tracked = join(fx.base, 'tracked');
  git('worktree', 'add', '-qb', 'feat/tracked', tracked);
  fx.env.GIT_COMMITTER_DATE = new Date(Date.now() + 60000).toISOString();
  git('-C', tracked, 'commit', '-qm', 'TRACKED_ROW', '--allow-empty');
  delete fx.env.GIT_COMMITTER_DATE;
  const initialTrees = git('worktree', 'list', '--porcelain');
  for (const bin of ['ps', 'lsof']) {
    writeFileSync(join(fx.base, 'bin', bin), '#!/bin/sh\nexit 0\n'); chmodSync(join(fx.base, 'bin', bin), 0o755);
  }
  const traceFile = join(fx.base, 'wt-trace'), started = join(fx.base, 'wt-reload-started');
  // Every timer tick logs fzf's idle clock here, so a test can tell a reload the idle gate opened from a manual
  // one by event order instead of a wall-clock bound: both the gate tick and the producer it starts are spawned
  // under the same host load, so their order holds when a fixed number of milliseconds does not.
  const gateTrace = join(fx.base, 'wt-gate-trace');
  const tick = `zmodload zsh/datetime; printf '{"event":"tick","idle":%s,"at":%.0f}\\n' "\${FZF_IDLE_TIME:-0}" "$(( EPOCHREALTIME * 1000 ))" >> ${q(gateTrace)}`;
  const acknowledgements = join(fx.base, 'wt-acknowledgements.json'), ackError = join(fx.base, 'wt-ack-error');
  const wrapper = join(fx.base, 'bin/git');
  const instrument = join(fx.base, 'git-delay.cjs');
  writeFileSync(instrument, `    const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs');
    const { spawnSync } = require('node:child_process');
    const args = process.argv.slice(2), realGit = ${JSON.stringify(realGit)};
    const run = argv => spawnSync(realGit, argv, { env: process.env, encoding: 'utf8' }); // env-allow: the git wrapper forwards the environment it was given to the real git
    (async () => {
      if (args.includes('worktree') && args.includes('--porcelain')) {
        const counter = ${JSON.stringify(join(fx.base, 'wt-generation'))};
        const generation = existsSync(counter) ? Number(readFileSync(counter, 'utf8')) + 1 : 0; // safety-allow: the wrapper's own counter, written whole at the start of the enumeration before it
        writeFileSync(counter, String(generation));
        const trace = event => appendFileSync(${JSON.stringify(traceFile)}, JSON.stringify({ event, generation, pid: process.pid, at: Date.now() }) + '\\n');
        // Hold the initial wrapper after fzf is raw, before its first trace timestamp.
        if (!generation) await new Promise(r => setTimeout(r, ${initialTraceDelayMs}));
        trace('started');
        process.on('SIGTERM', () => { trace('cancelled'); process.exit(143); });
        // Fault injection: let fzf's real idle clock accrue while enumeration is scheduled out.
        if (!generation) await new Promise(r => setTimeout(r, ${initialEnumerationDelayMs}));
        if (!generation && ${suppressInitial}) { trace('suppressed'); process.exit(0); }
        if (generation) {
          writeFileSync(${JSON.stringify(started)}, String(generation));
          const { files: expected, cancel } = JSON.parse(readFileSync(${JSON.stringify(acknowledgements)}, 'utf8'));
          const deadline = Date.now() + 5000;
          while (expected.some(file => !existsSync(file))) {
            if (Date.now() >= deadline) {
              const message = 'missing acknowledgement: ' + expected.filter(file => !existsSync(file)).join(', ');
              writeFileSync(${JSON.stringify(ackError)}, message);
              throw new Error(message);
            }
            await new Promise(r => setTimeout(r, 10));
          }
          if (cancel) {
            // Writing Escape acknowledges delivery, not consumption: fzf may
            // still be decoding the escape sequence. Let its abort kill us.
            for (const end = Date.now() + 5000; Date.now() < end;) {
              await new Promise(r => setTimeout(r, 10));
            }
            const message = 'pending enumeration was not cancelled after key acknowledgement';
            writeFileSync(${JSON.stringify(ackError)}, message);
            throw new Error(message);
          }
          if (${suppressReload}) { trace('suppressed'); process.exit(7); }
          // Move main ahead of the tracked worktree so reloads change its row position.
          process.env.GIT_COMMITTER_DATE = new Date(Date.now() + 120000).toISOString();
          const commit = run(['-C', ${JSON.stringify(fx.main)}, 'commit', '-qm', 'refresh WT_GENERATION_' + generation, '--allow-empty']);
          if (commit.status) throw new Error(commit.stderr);
        }
        const result = run(args);
        if (result.status) throw new Error(result.stderr);
        trace('completed');
        process.stdout.write(result.stdout);
      } else {
        const result = run(args);
        process.stdout.write(result.stdout); process.stderr.write(result.stderr);
        process.exitCode = result.status ?? 1;
      }
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `);
  // Instrumentation must not give a Node child a tty descriptor of its own.
  writeFileSync(wrapper, `#!/bin/sh\nexec ${q(process.execPath)} ${q(instrument)} "$@" </dev/null 2>>${q(join(fx.base, 'git-errors'))}\n`);
  chmodSync(wrapper, 0o755);
  const timerStarted = join(fx.base, 'wt-timer-started');
  if (pendingTimer) {
    const realZsh = spawnSync('sh', ['-c', 'command -v zsh'], { encoding: 'utf8' }).stdout.trim();
    const shell = join(fx.base, 'timer-shell');
    writeFileSync(shell, `#!${realZsh} -f
      if [[ $2 == *FZF_IDLE_TIME* ]] && (( \${FZF_IDLE_TIME:-0} >= 3 )); then
        print ready > ${q(timerStarted)}
        gate_deadline=$(( SECONDS + 120 ))
        while [[ ! -f ${q(started)} ]]; do
          [[ -d ${q(fx.base)} ]] && (( SECONDS < gate_deadline )) || exit 1
          sleep 0.01
        done
        [[ -d ${q(fx.base)} ]] || exit 1
      fi
      exec ${q(realZsh)} "$@"
    `);
    chmodSync(shell, 0o755);
    fx.env.SHELL = shell;
  }
  const trace = () => existsSync(traceFile) ? read(traceFile).trim().split('\n').map(JSON.parse) : [];
  const ticks = () => existsSync(gateTrace) ? read(gateTrace).trim().split('\n').map(JSON.parse) : [];
  return {
    fx, started, timerStarted, tracked, trace, ticks,
    inputs: () => existsSync(acknowledgements)
      ? JSON.parse(read(acknowledgements)).files.filter(existsSync).map(file => ({ file, at: statSync(file).mtimeMs })) : [],
    // The first timer tick after `at` whose idle clock passed the production three-second gate, so its
    // bg-transform printed a reload; undefined when the gate never opened again.
    gateOpenedAfter: at => ticks().find(row => row.idle >= 3 && row.at > at),
    run(keys = [{ after: 'WT_INITIAL', send: 'refresh' }, { after: 'WT_GENERATION_2', send: '\x1b' }]) {
      const expected = [];
      const cancel = keys.some(key => key.afterFile === started && key.send === '\x1b');
      keys = keys.map((key, index) => {
        if (key.afterFile !== started) return key;
        const sentFile = join(fx.base, 'wt-key-' + index + '-sent');
        expected.push(sentFile);
        return { ...key, sentFile: missingAcknowledgement ? undefined : sentFile };
      });
      // Publish the complete wait list before starting any producer. With no
      // pending-window action, enumeration answers at once. The pendingTimer
      // callback can be killed by production bg-cancel before observing started.
      writeFileSync(acknowledgements, JSON.stringify({ files: expected, cancel }));
      const ready = join(fx.base, 'wt-action-ready.mjs');
      const holdFile = join(fx.base, 'wt-startup-held');
      writeFileSync(ready, `import { appendFileSync, readFileSync } from 'node:fs';
        const generation = readFileSync(${JSON.stringify(join(fx.base, 'wt-generation'))}, 'utf8');
        const signal = 'WT_ACTION_READY_' + generation;
        appendFileSync(${JSON.stringify(gateTrace)}, JSON.stringify({ event: 'load', generation: Number(generation), at: Date.now() }) + '\\n');
        if (${JSON.stringify(keys.map(key => key.ready).filter(Boolean))}.includes(signal)) {
          // Reserve only a requested action's window after production rebind(ctrl-r).
          console.log('unbind(every(0.2))' + (${missingReadiness} ? '' : '+change-header(' + signal + ')'));
        }
      `);
      try {
        const r = siblingPicker(fx, { shellProducer: '_wt_list', command: '_wt_pick', initialEofBarrier,
          // A missing ack must produce its own error; no row can publish.
          expectedError: missingAcknowledgement ? { afterFile: started, file: ackError } : undefined,
          // Startup, each real generation and Escape get separate bounded waits.
          // This observes publication without changing production timer ownership.
          publications: ['WT_INITIAL', 'WT_GENERATION_1', 'WT_GENERATION_2'],
          startupHold: { file: holdFile, delayMs: startupDelayMs },
          // Delay the child before fzf exists, so its idle clock cannot accrue
          // while initial rows are held and race the driver's first filter key.
          setup: `sleep ${startupDelayMs / 1000}
            touch ${q(holdFile)}
            _WT_PICK_REFRESH=0.2
            _task_pick() { print UNEXPECTED_TASK >> ${q(join(fx.base, 'actions'))}; }
            _agent_retitle() { print UNEXPECTED_RETITLE >> ${q(join(fx.base, 'actions'))}; }
            _agent_pretype() { print UNEXPECTED_AGENT >> ${q(join(fx.base, 'actions'))}; }
            # Hide the preview so a commit subject proves row publication, not preview output.
            functions[_fixture_fzf]=$functions[fzf]
            fzf() {
              local -a args; local arg
              for arg in "$@"; do
                if [[ $arg == --bind=load:* && $arg == *'rebind(ctrl-r)'* ]]; then
                  arg+=${q(`+transform(${q(process.execPath)} ${q(ready)})`)}
                elif [[ $arg == --bind=ctrl-r:* ]]; then
                  ${gatedManualRefresh ? `# Negative control: a manual refresh only re-arms the timer and waits for the idle
                  # gate, the regression the serialized refreshes of 52e43777 guard against.
                  arg="--bind=ctrl-r:rebind(every(0.2))"` : `# End the reservation before production pauses/cancels its own timer.
                  arg="--bind=ctrl-r:rebind(every(0.2))+\${arg#--bind=ctrl-r:}"`}
                elif [[ $arg == "--bind=every(0.2):bg-transform:"* ]]; then
                  ${bypassIdleGate ? `# Negative control: bypass only production's predicate, retaining its reload actions.
                  arg=\${arg/'>= 3'/'>= 0'}` : ''}
                  # Log the tick's idle clock before production's gate decides whether to reload.
                  arg="--bind=every(0.2):bg-transform:"${q(tick)}"; \${arg#'--bind=every(0.2):bg-transform:'}"
                fi
                args+=("$arg")
              done
              _fixture_fzf "\${args[@]}" --preview-window=hidden --bind='ctrl-g:transform-header:print -r -- FOCUS:{1}'
            }`, keys });
        if (existsSync(ackError)) assert.fail(read(ackError));
        assert.match(r.output, /PICKER_RETURNED/);
        assert.ok(r.events.includes('terminal-restored'), 'Escape restores terminal attributes');
        assert.equal(existsSync(join(fx.base, 'actions')), false, 'Escape never selects a task or starts an agent');
        assert.equal(git('worktree', 'list', '--porcelain').replace(/^HEAD .*$/gm, ''),
          initialTrees.replace(/^HEAD .*$/gm, ''), 'Escape never creates a worktree');
        return r;
      } catch (error) {
        if (existsSync(ackError)) error.message += '\n' + read(ackError);
        t.diagnostic(JSON.stringify({ trace: trace(), ticks: ticks() }));
        throw error;
      }
    },
  };
}
