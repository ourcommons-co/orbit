// Observe the shell separately from pipe closure, and own the deliberately stopped handoff child.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readPs } from './probe.mjs';
import { readPidFile } from './pid-file.mjs';
import { endGroups } from './owned-processes.mjs';
import { waitForResidentCleanup } from './resident-cleanup.mjs';

const read = path => { try { return readFileSync(path, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

// Functional recovery tests own scheduling at the external priority boundary. Keep
// the real sweep, rm and its exit status; the wt-clean integration cases separately
// assert the production nice/taskpolicy/ionice command contract.
export function fixturePriority(fx) {
  const bin = fx.env.PATH.split(':')[0];
  for (const [tool, flags] of [['nice', ['-n', '19']], ['taskpolicy', ['-b']]]) {
    const file = join(bin, tool);
    if (existsSync(file)) continue; // The concurrent case adds its deletion barrier to nice.
    writeFileSync(file, '#!/bin/sh\n' +
      `printf '%s\\n' '${tool}'" $*" >> "$TRASH/priority.calls"\n` +
      flags.map(flag => `[ "$1" = '${flag}' ] || exit 25\nshift\n`).join('') +
      (tool === 'taskpolicy' ? 'printf "deletion-child\\n" > "$TRASH/phase"\nprintf "before-rm\\n" > "$TRASH/last-marker"\n' : '') +
      'exec "$@"\n');
    chmodSync(file, 0o755);
  }
}

// The sweeper stops between writing its next owner and publishing it, with the real claim lock held.
// On release it exits: the kernel must release the lock even though the publisher failed.
const handoff = `
  mkdir -p "$TRASH/run.handoff"
  (
    trap 'print -r -- "$?" > "$TRASH/holder.exit"' EXIT
    mv() {
      print -r -- "$sysparams[pid]" > "$TRASH/holder.pid.next"
      command mv "$TRASH/holder.pid.next" "$TRASH/holder.pid"
      kill -STOP "$sysparams[pid]"
      exit 19
    }
    _wt_sweep_trash "$TRASH/run.handoff"
  ) >"$TRASH/holder.out" 2>"$TRASH/holder.err" &
  holder=$!
  trap 'kill -KILL "$holder" 2>/dev/null; wait "$holder" 2>/dev/null' EXIT
  zmodload zsh/datetime
  until [[ -f $TRASH/observed ]]; do
    [[ -d $TRASH ]] || exit 20
    (( EPOCHSECONDS - started < 15 )) || { print -u2 'handoff observation stalled'; exit 20; }
    sleep 0.02
  done
  print claim > "$TRASH/phase"
  _wt_sweep_trash "$TRASH/run.missing"
  claim_rc=$?
  [[ $claim_rc == 1 ]] || { print -u2 "expected bounded claim refusal, got $claim_rc"; exit 21; }
  print refused > "$TRASH/phase"
  : > "$TRASH/handoff.release"
  kill -CONT "$holder"
  # zsh can report STOP or 255 after CONT, and can lose the final wait notification.
  # Wait until the publisher is absent, then use its own EXIT-trap status.
  stop_rc=$((128 + $(kill -l STOP)))
  reap_started=$EPOCHSECONDS
  while true; do
    wait "$holder"
    holder_rc=$?
    [[ $holder_rc == 19 || $holder_rc == $stop_rc || $holder_rc == 255 ]] || break
    if ! command ps -p "$holder" -o stat= >/dev/null 2>&1; then
      [[ -f $TRASH/holder.exit ]] && holder_rc=$(<"$TRASH/holder.exit")
      break
    fi
    (( EPOCHSECONDS - reap_started < 15 )) || { print -u2 'publisher reap stalled'; exit 23; }
    sleep 0.02
  done
  [[ $holder_rc == 19 ]] || { print -u2 "publisher wait exit $holder_rc"; exit 22; }
  trap - EXIT
`;

export async function recoverTrash(fx, text, { contend = false, env = {}, progressTimeoutMs, handoffSetup = '' } = {}) {
  fixturePriority(fx);
  const trash = env.TRASH;
  let evidence, cleanup;
  const launch = async (file, args, options) => {
    const child = spawn(file, args, { ...options, timeout: undefined, detached: true });
    if (child.pid) fx.recoveryGroups.push(child.pid);
    let stdout = '', stderr = '', status = null, signal = null, error, closed = false, exited = false;
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', e => { error = e; });
    child.on('exit', (code, sig) => { status = code; signal = sig; exited = true; });
    child.on('close', () => { closed = true; });
    const snapshot = () => {
      const holder = contend ? readPidFile(join(trash, 'holder.pid')) : null;
      const reading = readPs(null, { fields: ['pid', 'ppid', 'pgid', 'stat', 'comm'], env: options.env });
      const processes = { state: reading.state, rows: reading.rows.filter(row => row.pgid === String(child.pid)) };
      const pids = processes.rows.map(row => row.pid);
      if (!pids.length) pids.push(String(child.pid));
      const pipes = spawnSync('lsof', ['-nP', '-a', '-p', pids.join(','), '-d', '0,1,2'], {
        encoding: 'utf8', timeout: 1000, env: options.env,
      });
      return { status, signal, error: error?.code, exited, closed,
        caller: child.pid, boundary: readPidFile(join(trash, 'boundary.pid')),
        lastMarker: read(join(trash, 'last-marker')), claimFree: existsSync(join(trash, 'claim-free')),
        processes,
        owner: read(join(trash, 'run.handoff.pid')), nextOwner: read(join(trash, 'run.handoff.pid.next')),
        holder, phase: read(join(trash, 'phase')), handoffRelease: existsSync(join(trash, 'handoff.release')),
        owners: Object.fromEntries(['run.old', 'run.first', 'run.second'].map(run => [run, read(join(trash, run + '.pid'))])),
        release: existsSync(join(trash, 'release')),
        deleting: existsSync(join(trash, 'deleting')),
        pipes: { status: pipes.status, error: pipes.error?.code, stdout: pipes.stdout, stderr: pipes.stderr } };
    };
    try {
      const deadline = performance.now() + options.timeout; // Keep the fixture's 90-second outer bound.
      let progressDeadline = Infinity;
      while (!closed && performance.now() < Math.min(deadline, progressDeadline)) {
        if (contend && !evidence) {
          const holder = contend ? readPidFile(join(trash, 'holder.pid')) : null;
          if (holder) {
            const state = readPs(holder, { fields: ['stat'], env: options.env });
            if (state.state === 'alive' && state.rows[0].stat.startsWith('T')) {
              evidence = snapshot();
              // Acknowledgement follows an observed stopped process, never an elapsed delay.
              writeFileSync(join(trash, 'observed'), '');
            }
          }
        }
        if (progressTimeoutMs !== undefined && progressDeadline === Infinity) {
          const boundary = readPidFile(join(trash, 'boundary.pid'));
          if (boundary) {
            const state = readPs(boundary, { fields: ['stat'], env: options.env });
            if (state.state === 'alive' && state.rows[0].stat.startsWith('T')) {
              // The refusal budget starts at observed non-progress, not shell startup.
              progressDeadline = performance.now() + progressTimeoutMs;
            }
          }
        }
        await sleep(20);
      }
      if (!closed) {
        error = Object.assign(new Error(`trash recovery stalled in ${read(join(trash, 'phase'))?.trim()}; last marker: ${read(join(trash, 'last-marker'))?.trim()}`), { code: 'ETIMEDOUT' });
        evidence = snapshot();
        evidence.deadline = progressDeadline < deadline ? 'progress' : 'outer';
      }
    } finally {
      // Kill stopped children first so the shell can reap them and release its wait/EXIT trap.
      const holder = contend ? readPidFile(join(trash, 'holder.pid')) : null;
      const boundary = readPidFile(join(trash, 'boundary.pid'));
      const pids = [holder, boundary].filter(Boolean);
      if (!closed) for (const pid of pids) {
        try { process.kill(pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
      }
      if (!closed) child.kill('SIGTERM');
      for (const end = performance.now() + 2000; !closed && performance.now() < end;) await sleep(20);
      await endGroups([child.pid].filter(Boolean));
      await waitForResidentCleanup({ pids, groups: child.pid ? [child.pid] : [] });
      assert.ok(closed, 'trash recovery shell was not reaped');
      cleanup = { group: child.pid, pids, closed };
    }
    return { status, signal, error, stdout, stderr, evidence, cleanup,
      detail: JSON.stringify({ status, signal, error: error?.message, stdout, stderr, evidence, cleanup }) };
  };
  return fx.run((contend ? 'zmodload zsh/datetime; started=$EPOCHSECONDS\n' + handoffSetup + handoff : '') + text, { env, launch });
}
