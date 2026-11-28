// Shared by the backlog UI tests and the MINT sibling PTY ownership regression.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnExited } from './child-status.mjs';
import { ownedProcesses } from './owned-processes.mjs';
import { probe } from './probe.mjs';
import { adoptFixture } from './ops-fixture.mjs';
import { hermeticEnv } from './hermetic-env.mjs';

const OPS = new URL('../../ops/', import.meta.url).pathname;
const PTY_RUN = new URL('./pty-run.py', import.meta.url).pathname;
const read = (file) => readFileSync(file, 'utf8');

export function removeAfterScans(base) {
  const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  for (let i = 0; ; i += 1) {
    const reading = probe(base);
    if (reading.state === 'dead') break;
    assert.equal(reading.state, 'alive', `scan exit probe: ${reading.detail}`);
    assert.ok(i < 150, `scans still name ${base}: ${reading.pids.join(' ')}`);
    nap(200);
  }
  for (let i = 0; ; i += 1) {
    try { rmSync(base, { recursive: true, force: true }); return; }
    catch (e) { if (e.code !== 'ENOTEMPTY' || i >= 50) throw e; nap(200); }
  }
}

export function zshFixture(t, { ledger = { rows: [], actionable: [], blockers: [] }, remove = removeAfterScans } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-zsh-')));
  const sessions = join(base, 'pty-sessions');
  const track = ownedProcesses(t, base, { remove: (directory) => {
    // The fixture outlives siblingPicker's driver, even when its caller kills it. End all PTY groups before scans
    // and deletion; a failed ownership query must retain scratch so cleanup can be retried with valid evidence.
    const cleanup = spawnExited('python3', [new URL('./open_view_processes.py', import.meta.url).pathname, sessions], {
      encoding: 'utf8', timeout: 10000, env: hermeticEnv(),
    });
    assert.equal(cleanup.status, 0, cleanup.error?.message || cleanup.stderr);
    remove(directory);
  } });
  const main = join(base, 'main'), bin = join(base, 'bin'), home = join(base, 'home');
  for (const d of [join(main, 'scripts'), bin, home, join(base, 'tmp')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(base, 'ledger.json'), JSON.stringify(ledger));
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!${process.execPath}\nconst fs = require('fs'); const a = process.argv.slice(2);\n` +
    `const l = JSON.parse(fs.readFileSync(${JSON.stringify(join(base, 'ledger.json'))}, 'utf8'));\n` +
    "const data = a[0] === 'blockers' ? l.blockers : a[0] === 'unblockers' ? l.unblockers : a[0] === 'show' ? {} : l.rows;\n" +
    "process.stdout.write(JSON.stringify({ ok: true, data }));\n");
  chmodSync(join(main, 'scripts', 'backlog.sh'), 0o755);
  const log = join(base, 'calls.jsonl');
  const logger = (tool) => `#!${process.execPath}\nconst fs = require('fs');\nconst stdin = ${tool === 'fzf' ? "fs.readFileSync(0, 'utf8')" : "''"};\n` +
    `fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: '${tool}', cwd: process.cwd(), argv: process.argv.slice(2), stdin }) + '\\n');\n` +
    // FAKE_FZF answers a key: JS run with argv in scope, whose value is the exit code (else esc, 130)
    `process.exit(${tool === 'fzf' ? "process.env.FAKE_FZF ? Number(new Function('argv', 'fs', process.env.FAKE_FZF)(process.argv.slice(2), fs)) : 130" : 0});\n`;
  for (const tool of ['fzf', 'claude']) { writeFileSync(join(bin, tool), logger(tool)); chmodSync(join(bin, tool), 0o755); }
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho "[]"\n'); chmodSync(join(bin, 'gh'), 0o755);
  const env = {
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), TERM_PROGRAM: '', // path-allow: git, zsh and node exercise backlog commands against scratch repositories
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
    OPS_PROGRESS_TTY: '/dev/null', OPS_ACTIVITY_LOG: join(base, 'activity.log'), OPEN_VIEW_SESSIONS: sessions,
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n');
  writeFileSync(join(main, '.gitignore'), '.claude/\n');   // a clean checkout: dispatch refuses a dirty one
  adoptFixture(main);
  for (const a of [['init', '-q', '-b', 'staging', main], ['-C', main, 'config', 'maintenance.auto', 'false'], ['-C', main, 'config', 'gc.auto', '0'], ['-C', main, 'add', '.'], ['-C', main, 'commit', '-q', '-m', 'fixture'], ['-C', main, 'remote', 'add', 'origin', main], ['-C', main, 'fetch', '-q', 'origin']]) {
    assert.equal(spawnExited('git', a, { env }).status, 0, a.join(' '));
  }
  const prelude = [
    `source ${JSON.stringify(join(OPS, 'agents.zsh'))}`,
    '_agent_roots() { return 0; }', '_bg_sessions() { return 0; }', '_agent_jobs() { return 0; }', '_wt_signal() { return 1; }', '_ops_merged_refresh() { return 0; }',
    '_agent_holds() { [[ -n $STUB_HOLDS ]] && print -r -- "$STUB_HOLDS"; return 0; }',
  ].join('\n');
  const run = (text, extra = {}) => spawnExited('zsh', ['-f', '-c', `${prelude}\n${text}`], { cwd: main, encoding: 'utf8', timeout: 90_000, env: { ...env, ...extra } });
  const shell = (cmd) => spawnExited('zsh', ['-f', '-c', cmd], { cwd: main, encoding: 'utf8', timeout: 90_000, env });
  // the Ops menu's own context: an interactive zsh on a terminal of its own (tests/helpers/pty-run.py), which types
  // `reply` once the output holds `marker`; the text runs as a menu action does, never on the operator's terminal
  const runTty = (text, { marker, reply, extra = {} }) => spawnExited('python3', [PTY_RUN, marker, reply, 'zsh', '-f', '-i', '-c', `${prelude}\n${text}`],
    { cwd: main, encoding: 'utf8', timeout: 120_000, env: { ...env, ...extra, TERM: 'xterm', OPS_PTY_TIMEOUT: '90' } });
  // an interactive zsh with no terminal at all (CI): a session of its own, so /dev/tty cannot be opened even when the
  // suite runs from a terminal
  const runNoTty = (text, extra = {}) => {
    const r = spawnExited('zsh', ['-f', '-i', '-c', `${prelude}\n${text}`],
      { cwd: main, encoding: 'utf8', timeout: 90_000, env: { ...env, ...extra }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    track(r.pid);
    return r;
  };
  const calls = (tool) => (existsSync(log) ? read(log).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).filter((c) => c.tool === tool);
  return { base, main, env, run, runTty, runNoTty, shell, calls };
}
