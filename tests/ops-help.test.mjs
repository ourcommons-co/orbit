import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { glossary, termForAction, keyEntries, helpRows, helpHeader, helpPreview, initialPosition, helpFooter } from '../ops/help_view.mjs';
import { sections } from '../ops/menu_sections.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { exited } from './helpers/probe.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const OPS = join(ROOT, 'ops');
const read = path => readFileSync(path, 'utf8');
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const q = s => `'${s.replaceAll("'", "'\\''")}'`;
const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
const NO_FZF = spawnSync('fzf', ['--version']).status !== 0;

test('help maps every shipped menu action and excludes dividers and unshipped actions', () => {
  const rows = spawnExited('sh', [join(OPS, 'ops_view.sh'), 'rows', '1', '0', 'on', '2'], {
    encoding: 'utf8', env: hermeticEnv({ ORBIT_UPDATE_BEHIND: '3' }),
  });
  assert.equal(rows.status, 0, rows.stderr);
  for (const id of [...rows.stdout.split('\n').filter(Boolean).map(row => row.split('\t')[0]), ...sections.flatMap(s => s[2])]) {
    const term = termForAction(id);
    if (/^__(sep|spacer)_/.test(id)) assert.equal(term, null);
    else assert.ok(glossary.terms.some(t => t.term === term), id);
  }
  assert.equal(termForAction('__for_you_agent_fixture__'), 'Agent Deck');
  assert.equal(termForAction('__for_you_mq__'), 'MERGE QUEUE');
  assert.equal(termForAction('__for_you_memory__'), null);
  assert.equal(termForAction('__update__'), 'UPDATE');
  assert.equal(termForAction('__stranded__'), 'NOT LANDED');
  assert.ok(keyEntries().every(row => glossary.terms.some(t => t.term === row.term)));
  assert.ok(keyEntries().some(row => row.term === 'ARISTOTLE'));
  assert.ok(!keyEntries().some(row => row.term === 'SOCRATES'));
  for (const [index, [, label]] of sections.entries()) {
    assert.ok(keyEntries().some(r => r.key === String(index + 1) && r.action.includes(label)));
  }
  for (const term of ['SEEDLING', 'WORKTREES', 'UPDATE']) {
    assert.equal(keyEntries().find(row => row.term === term).key, 'enter on row', 'section jump does not select each action');
  }
});

test('separate lenses, invocation target, reviewed preview and cell-bounded layout', () => {
  const keys = helpRows('keys'), terms = helpRows('glossary');
  assert.equal(terms.length, 31);
  assert.ok(keys.some(row => row.includes('d (full view)')));
  assert.ok(keys.some(row => row.startsWith('ARISTOTLE\t')));
  assert.ok(keys.some(row => row.startsWith('BUGBASH\t')));
  assert.ok(!keys.some(row => row.startsWith('SOCRATES\t')));
  assert.ok(terms.some(row => row.startsWith('ARISTOTLE\t')));
  assert.ok(terms.some(row => row.startsWith('BUGBASH\t')));
  assert.ok(terms.some(row => row.startsWith('PM\t')));
  for (const target of ['__pm__', '__backlog__', '__update__', '__for_you_mq__', '__aristotle__', '__bugbash__']) {
    assert.equal(keys[initialPosition(target) - 1].split('\t')[0], termForAction(target));
  }
  assert.equal(keys[initialPosition('BACKLOG') - 1].split('\t')[0], 'BACKLOG');
  assert.match(plain(helpHeader('keys')), /KEYS.*GLOSSARY/);
  assert.match(plain(helpPreview('ARISTOTLE', 80)), /choose Claude or Codex/);
  for (const width of [1, 2, 5, 12, 24, 40, 80]) {
    for (const lens of ['keys', 'glossary']) {
      for (const row of helpRows(lens, width)) assert.ok(textCols(row.split('\t')[1]) <= width, `${width}: ${row}`);
      for (const line of helpHeader(lens, width).split('\n')) assert.ok(textCols(line) <= width);
    }
    for (const line of helpPreview('BACKLOG', width).split('\n')) assert.ok(textCols(line) <= width, `${width}: ${line}`);
  }
  const entry = glossary.terms.find(t => t.term === 'BACKLOG');
  assert.match(plain(helpPreview('BACKLOG', 200)), new RegExp(entry.where));
  assert.ok(plain(helpPreview('BACKLOG', 200)).replace(/\s+/g, ' ').includes(entry.text));
});

test('fzf filters only the active lens, including question marks and quotes', { skip: NO_FZF }, () => {
  const filter = (lens, query) => spawnSync('fzf', ['--delimiter=\t', '--with-nth=2..', '--filter', query], {
    input: helpRows(lens).join('\n'), encoding: 'utf8', env: hermeticEnv({ FZF_DEFAULT_OPTS: '', FZF_DEFAULT_OPTS_FILE: '' }),
  });
  assert.equal(filter('keys', 'SOCRATES').stdout, '');
  assert.match(filter('glossary', 'SOCRATES').stdout, /SOCRATES/);
  assert.match(filter('keys', 'ARISTOTLE').stdout, /ARISTOTLE/);
  assert.match(filter('glossary', 'ARISTOTLE').stdout, /ARISTOTLE/);
  assert.match(filter('keys', '?').stdout, /keys & glossary/);
  assert.match(filter('glossary', "what's").stdout, /BACKLOG/);
});

test('shared footer retains help at every tiny width', { skip: NO_ZSH }, () => {
  for (const width of [1, 2, 5, 6, 16, 17, 25, 40, 70, 120]) {
    for (const mode of ['pick', 'menu']) {
      const r = spawnExited('zsh', ['-fc', `source ${q(join(OPS, 'fzf_style.sh'))}; fzf() { printf '%s\\n' "$@"; }; ops_fzf --mode ${mode} --keys 'enter open,? keys & glossary,tab next lens,esc back' --`], {
        encoding: 'utf8', env: hermeticEnv({ COLUMNS: String(width + 4), NO_COLOR: '1' }),
      });
      assert.equal(r.status, 0, r.stderr);
      const footer = r.stdout.split('\n').find(s => s.startsWith('--footer=')).slice(9);
      assert.ok(footer.includes('?'), footer);
      assert.ok(textCols(footer) <= width, `${width}: ${footer}`);
    }
  }
  assert.equal(helpFooter(17, []), '? keys & glossary');
  assert.equal(helpFooter(6, []), '? help');
  assert.equal(helpFooter(1, []), '?');
});

test('BACKLOG help footer fits the list beside its preview and composes with caller resize', { skip: NO_ZSH }, () => {
  const r = spawnExited('zsh', ['-fc', `source ${q(join(OPS, 'fzf_style.sh'))}; fzf() { printf '%s\\n' "$@"; }; ops_fzf --size wide --preview true --keys "$(node ${q(join(OPS, 'help_view.mjs'))} backlog-keys)" -- --bind='resize:transform:echo change-header(caller)'`], {
    encoding: 'utf8', env: hermeticEnv({ COLUMNS: '140', NO_COLOR: '1' }),
  });
  assert.equal(r.status, 0, r.stderr);
  const args = r.stdout.trim().split('\n');
  const footer = args.find(s => s.startsWith('--footer=')).slice(9);
  assert.ok(textCols(footer) <= 50, footer);
  assert.ok(footer.includes('? keys & glossary'), footer);
  assert.match(args.at(-1), /^--bind=resize:\+transform-footer:/, 'append to the caller resize binding');
});

test('source wiring uses nested execute, shared style and no printable actions inside help', () => {
  const help = read(join(OPS, 'help.zsh')), menu = read(join(OPS, 'ops_menu.zsh')), backlog = read(join(OPS, 'backlog.zsh'));
  assert.match(read(join(OPS, 'agents.zsh')), /source "\$OPS_DIR\/help.zsh"/);
  assert.match(menu, /\?:execute\([^\n]*_ops_help \{1\}/);
  assert.match(backlog, /\?:execute\([^\n]*_ops_help BACKLOG/);
  assert.match(help, /--title 'keys & glossary' --prompt find --size half/);
  assert.match(help, /tab:transform/);
  assert.doesNotMatch(help, /--bind=["']?[a-z?]:/);
  assert.doesNotMatch(help, /change-query|\{q\}|\$FZF_QUERY/);
  assert.doesNotMatch(read(join(OPS, 'help_view.mjs')), /child_process|writeFile|execSync|spawnSync/);
});

test('nonterminal invocation prints both lenses and details, writes nothing and never starts fzf', { skip: NO_ZSH }, t => {
  const repo = mkdtempSync(join(tmpdir(), 'ops-help-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  writeFileSync(join(repo, 'keep'), 'untouched');
  const digest = () => createHash('sha256').update(JSON.stringify(readdirSync(repo).map(f => [f, read(join(repo, f))]))).digest('hex');
  const before = digest();
  const r = spawnExited('zsh', ['-fc', `OPS_DIR=${q(OPS)}; source "$OPS_DIR/help.zsh"; ops_fzf() { print FZF_WAS_CALLED; return 2; }; _ops_help __update__`], {
    cwd: repo, encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '1' }),
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /KEYS/); assert.match(r.stdout, /GLOSSARY/);
  assert.match(r.stdout, /where: Ops · MAINTAIN/); assert.match(r.stdout, /choose Claude or Codex/);
  assert.doesNotMatch(r.stdout, /FZF_WAS_CALLED|\x1b|__tokens__/);
  assert.equal(digest(), before);
});

test('help uses shared foreground and active lens roles, NO_COLOR wins', () => {
  for (const colour of [true, false]) {
    const r = spawnExited(process.execPath, [join(OPS, 'help_view.mjs'), 'rows', 'glossary'], {
      encoding: 'utf8', env: hermeticEnv({ FORCE_COLOR: '1', NO_COLOR: colour ? '' : '1' }),
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.includes('\x1b[38;2;169;177;214m'), colour);
  }
  const r = spawnExited(process.execPath, [join(OPS, 'help_view.mjs'), 'header', 'keys'], {
    encoding: 'utf8', env: hermeticEnv({ FORCE_COLOR: '1', NO_COLOR: '' }),
  });
  assert.match(r.stdout, /\x1b\[1;7mKEYS/);
});

// preview replaces the picker's preview command, for a test of what fzf starts in a process group of its own.
// Teardown ends every process in the recorded PTY session, whatever its process group, and proves them gone before
// scratch is deleted; a failed ownership query keeps scratch (the Ops menu fixture's rule, tests/helpers/ops-menu-pty.mjs).
function terminalFixture(t, { preview, snapshotDelay = 0, snapshotStallQuery } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'help-pty-'));
  const sessions = join(base, 'pty-sessions');
  const cleanup = () => {
    const result = spawnExited('python3', [join(ROOT, 'tests/helpers/open_view_processes.py'), sessions], {
      encoding: 'utf8', timeout: 10000,
    });
    assert.equal(result.status, 0, result.error?.message || result.stderr);
    rmSync(base, { recursive: true, force: true });
  };
  t.after(cleanup);
  const repo = join(base, 'repo'), cache = join(base, 'cache'), log = join(base, 'snapshots');
  for (const path of [repo, cache, join(base, 'tmp')]) mkdirSync(path);
  writeFileSync(join(repo, 'keep'), 'must not change');
  const snapshot = join(base, 'snapshot.mjs');
  writeFileSync(snapshot, `import { appendFileSync, writeFileSync } from 'node:fs';
    import { setTimeout } from 'node:timers/promises';
    if (process.argv[2] === ${JSON.stringify(snapshotStallQuery ?? null)}) {
      writeFileSync(${JSON.stringify(join(base, 'stalled-snapshot'))}, String(process.pid));
      await setTimeout(60_000);
    }
    await setTimeout(${snapshotDelay});
    appendFileSync(${JSON.stringify(log)}, JSON.stringify({ query: process.argv[2], id: process.argv[3], header: process.env.FZF_HEADER }) + '\\n');`);
  // Delay the acknowledgement in a background producer, after execute-silent has returned. A long synchronous
  // fzf action can temporarily restore canonical mode, which would test a different failure than latency.
  const background = snapshotDelay || snapshotStallQuery !== undefined;
  const capture = `execute-silent(node ${q(snapshot)} {q} {1}${background ? ' >/dev/null 2>&1 &' : ''})`;
  const stubs = join(base, 'stubs.zsh');
  writeFileSync(stubs, `
    fzf() { command fzf "$@" --bind=${q(`ctrl-g:${capture}`)}${snapshotDelay ? ` --bind=${q(`load:+${capture}`)}` : ''}${preview ? ` --preview=${q(preview)}` : ''}; }
    _orbit_here() { return 0; }
    _main_sync() { return 0; }
    _backlog_live() { return 0; }
    _ops_cache_start() { _OPS_CACHE=${q(cache)}; }
    _ops_cache_stop() { :; }
    _ops_drain() { :; }
    _ops_terminal() { :; }
  `);
  const digest = () => createHash('sha256').update(JSON.stringify(readdirSync(repo).map(f => [f, read(join(repo, f))]))).digest('hex');
  // Each key plus shell exit gets one bounded wait; allow another two seconds for driver teardown and one for
  // scheduling. callerTimeout can still force an earlier outer kill to exercise session ownership.
  function drive(command, keys, { timeout = 25, callerTimeout = (keys.length + 1) * timeout * 1000 + 3000, readyFile = null, startupTimeout = 10000 } = {}) {
    const before = digest();
    const script = `export OPS_TEST_STUBS=${q(stubs)}; source ${q(join(OPS, 'agents.zsh'))}; ${command}`;
    const driverArgs = [join(ROOT, 'tests/helpers/help-pty.py'), JSON.stringify({ script, keys, log, timeout })];
    const options = {
      cwd: repo, encoding: 'utf8', env: hermeticEnv({ OPEN_VIEW_SESSIONS: sessions, HOME: base, TMPDIR: join(base, 'tmp'),
        ORBIT_MAIN: repo, ORBIT_BASE: 'main', ORBIT_BACKLOG_CLI: '', ORBIT_OPS: OPS,
        TERM: 'xterm-256color', SHELL: '/bin/zsh', NO_COLOR: '1', FZF_DEFAULT_OPTS: '', FZF_DEFAULT_OPTS_FILE: '' }),
    };
    let r;
    if (!readyFile) {
      r = spawnExited('python3', driverArgs, { ...options, timeout: callerTimeout });
    } else {
      // Keep synchronous callers, but observe the atomically published identity before arming cancellation.
      // Session ownership cleanup remains with terminalFixture, even when the caller kills the driver.
      const orchestrator = `
        const { spawn } = require('node:child_process');
        const { existsSync } = require('node:fs');
        const [readyFile, startupTimeout, callerTimeout, args] = process.argv.slice(1);
        (async () => {
          const child = spawn('python3', JSON.parse(args), { stdio: ['ignore', 'pipe', 'pipe'] });
          let stdout = '', stderr = '', ended = false;
          child.stdout.on('data', data => { stdout += data; });
          child.stderr.on('data', data => { stderr += data; });
          const closed = new Promise((resolve, reject) => {
            child.on('error', reject);
            child.on('close', code => { ended = true; resolve(code); });
          });
          const ready = await new Promise(resolve => {
            const deadline = Date.now() + Number(startupTimeout);
            const check = () => {
              if (existsSync(readyFile)) resolve(true);
              else if (ended || Date.now() >= deadline) resolve(false);
              else setTimeout(check, 10);
            };
            check();
          });
          let timer, killedByCaller = false;
          if (!ready) {
            child.kill('SIGKILL');
            stderr += 'PTY startup failed: preview writer not ready: ' + readyFile + '\\n';
          } else {
            timer = setTimeout(() => {
              killedByCaller = true;
              child.kill('SIGKILL');
            }, Number(callerTimeout));
          }
          const code = await closed;
          clearTimeout(timer);
          process.stdout.write(stdout);
          process.stderr.write(stderr);
          if (killedByCaller) process.stderr.write('PTY caller timeout after preview writer readiness\\n');
          process.exitCode = !ready || killedByCaller ? 1 : (code ?? 1);
        })().catch(error => { console.error(error); process.exitCode = 1; });
      `;
      r = spawnExited(process.execPath, ['-e', orchestrator, readyFile, String(startupTimeout), String(callerTimeout), JSON.stringify(driverArgs)], {
        ...options, timeout: startupTimeout + callerTimeout + 10000,
      });
    }
    assert.equal(digest(), before, 'picker wrote to the repository');
    if (r.status === 0) assert.ok(!readdirSync(join(base, 'tmp')).some(f => f.startsWith('ops-help.')), 'help cache removed');
    return { ...r, snapshots: existsSync(log) ? read(log).trim().split('\n').map(JSON.parse) : [] };
  }
  return { base, repo, cache, log, cleanup, drive, run(...args) {
    const r = drive(...args);
    assert.equal(r.status, 0, r.error?.message || r.stderr);
    return r.snapshots;
  } };
}

const ptyEvents = text => text.split('\n').filter(line => line.startsWith('{')).map(JSON.parse);

test('help PTY cumulative latency: every slow progressing key step gets its own wait', { skip: NO_ZSH || NO_FZF }, t => {
  const fx = terminalFixture(t, { snapshotDelay: 2700 });
  const queries = ['U', 'UP', 'UPD', 'UPDA', 'UPDAT', 'UPDATE', '?', `"quote'`, 'BACKLOG'];
  const keys = [...queries.map((query, i) => ({ snapshots: i + 1, send: `\x15${query}\x07` })),
    { snapshots: 10, send: '\x1b' }];
  const started = performance.now();
  const r = fx.drive('_ops_help __update__', keys);
  assert.equal(r.error, undefined, r.error?.message);
  assert.equal(r.status, 0, r.stderr);
  const { snapshots } = r;
  assert.ok(performance.now() - started > 25_000, 'ten progressing acknowledgements exceed the old shared deadline');
  assert.deepEqual(snapshots.map(s => s.query), ['', ...queries], 'each listed key was consumed once, in order');
  assert.equal(snapshots[0].id, 'UPDATE');
  // Query input is immediate; fzf may still be recomputing the selection when ctrl-g captures {1}.
  const completed = ptyEvents(r.stdout).find(event => event.event === 'pty-complete');
  assert.equal(completed?.step_index, keys.length, r.stdout);
  assert.ok(completed.elapsed > 25);
  assert.deepEqual(completed.events.map(event => event.step_index), keys.map((_, i) => i));
  assert.deepEqual(completed.events.map(event => event.key), keys, 'exactly the listed keys, with no retries');
  assert.ok(completed.events.every(event => event.step_elapsed >= 2.7), JSON.stringify(completed));
  t.diagnostic(JSON.stringify(completed));
});

test('help PTY stalled step reports its budget and last progress and terminates its processes', { skip: NO_ZSH || NO_FZF }, t => {
  const fx = terminalFixture(t, { snapshotStallQuery: 'STALL' });
  const keys = [{ after: 'recovery instructions.', send: '\x07' },
    { snapshots: 1, send: 'STALL\x07' }, { snapshots: 2, send: '\x1b' }];
  const r = fx.drive('_ops_help __update__', keys, { timeout: 10 });
  assert.equal(r.error, undefined, 'the step deadline must fire before the caller timeout');
  assert.equal(r.status, 1, r.stderr);
  const diagnostics = ptyEvents(r.stderr);
  const failure = diagnostics.find(event => event.event === 'pty-failure');
  assert.equal(failure?.step_index, 2, r.stderr);
  assert.deepEqual(failure.expected, keys[2]);
  assert.ok(failure.step_elapsed >= 10, JSON.stringify(failure));
  assert.ok(failure.elapsed >= failure.step_elapsed, JSON.stringify(failure));
  assert.equal(failure.last_progress.step_index, 1);
  assert.deepEqual(failure.last_progress.key, keys[1]);
  assert.deepEqual(failure.events.map(event => event.step_index), [0, 1]);
  assert.equal(r.snapshots.length, 1, 'the second acknowledgement never completed');
  const cleanup = diagnostics.find(event => event.event === 'pty-cleanup');
  assert.equal(cleanup?.reaped, true, r.stderr);
  assert.equal(alive(cleanup.pid), false, 'the driver reaped the PTY shell');
  const stalled = Number(read(join(fx.base, 'stalled-snapshot')));
  assert.ok(stalled > 1, 'the producer started before the timeout');
  fx.cleanup();
  assert.equal(alive(stalled), false, 'session teardown ended the stalled producer before removing scratch');
  assert.equal(existsSync(fx.base), false);
  t.diagnostic(JSON.stringify(failure));
});

test('real help switches with a quoted query, searches ? and returns only on Escape', { skip: NO_ZSH || NO_FZF }, t => {
  const fx = terminalFixture(t);
  const query = `?"quote'`;
  const snapshots = fx.run('_ops_help __update__', [
    { after: 'recovery instructions.', send: '\x07' },
    { snapshots: 1, send: query + '\x07' },
    { snapshots: 2, send: '\t' },
    { after: 'Orbit terms and where', send: '\x07' },
    { snapshots: 3, send: '\x15SOCRATES' },
    { after: `1/${glossary.terms.length}`, send: '\x07' },
    { snapshots: 4, send: '\t' },
    { after: 'Keys in Ops', send: '' },
    { after: `0/${keyEntries().length}`, send: '\x07' },
    { snapshots: 5, send: '\x1b' },
  ]);
  assert.equal(snapshots[0].id, 'UPDATE');
  assert.equal(snapshots[1].query, query);
  assert.equal(snapshots[2].query, query);
  assert.equal(snapshots[3].id, 'SOCRATES');
  assert.equal(snapshots[4].id, '', 'unshipped term is absent from KEYS');
  assert.equal(snapshots[4].query, 'SOCRATES');
});

test('real Ops ? targets the current action and Escape restores its selection', { skip: NO_ZSH || NO_FZF }, t => {
  const fx = terminalFixture(t);
  writeFileSync(join(fx.cache, 'menu.on'), '__backlog__\tBACKLOG\n__update__\tUPDATE\n');
  writeFileSync(join(fx.cache, 'header'), 'CALLER_OPS');
  writeFileSync(join(fx.cache, 'unavailable'), '');
  const snapshots = fx.run('ops', [
    { after: 'CALLER_OPS', send: '\x0e\x07' },
    { snapshots: 1, send: '?' },
    { after: 'recovery instructions.', send: '\x07' },
    { snapshots: 2, send: '\x1b' },
    { after: 'CALLER_OPS', send: '\x07' },
    { snapshots: 3, send: '\x1b' },
  ]);
  assert.equal(snapshots[0].id, '__update__');
  assert.equal(snapshots[1].id, 'UPDATE');
  assert.equal(snapshots[2].id, snapshots[0].id);
});

test('real BACKLOG ? preserves caller lens, query and task selection', { skip: NO_ZSH || NO_FZF }, t => {
  const fx = terminalFixture(t);
  writeFileSync(join(fx.cache, 'ledger.json'), JSON.stringify({ rows: [
    { id: 'T-FIXTURE', title: 'Unique task', status: 'TODO', owner: 'operator', stream: 'implement', depends_on: [], summary: 'Fixture task detail' },
  ], actionable: [], blockers: [], unblockers: [] }));
  const snapshots = fx.run(`_task_select ${q(fx.cache)} all`, [
    { after: 'Unique task', send: 'Unique\x07' },
    { snapshots: 1, send: '?' },
    { after: 'Browse ready', send: '\x07' },
    { snapshots: 2, send: '\x1b' },
    { after: 'Unique task', send: '\x07' },
    { snapshots: 3, send: '\x1b' },
  ]);
  assert.equal(snapshots[0].query, 'Unique');
  assert.equal(snapshots[0].id, 'T-FIXTURE');
  assert.equal(snapshots[1].id, 'BACKLOG');
  assert.deepEqual(snapshots[2], snapshots[0]);
  assert.equal(read(join(fx.cache, 'lens')).trim(), 'all');
});

// The help picker's PTY fixture (terminalFixture over tests/helpers/help-pty.py) must end every process its PTY
// session started before it deletes scratch, including a writer fzf's preview leaves in a process group of its own,
// whether the picker returns, the driver's deadline kills the PTY leader's group, or the caller's timeout kills the
// driver (BF-MVRMUA5IV34F, the help sibling of tests/ops-menu-pty-teardown.test.mjs). The writer publishes its identity
// to a control folder outside scratch, waits for the test's release, then recreates scratch until it is killed; an
// unrelated sentinel must survive.
const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = pid => {
  try { process.kill(pid, 0); return true; } catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
const running = pid => alive(pid) && !exited(pid);

// Each preview run forks a child that moves to a group of its own, so neither the PTY leader's group nor fzf's
// cancellation of a superseded preview (the help picker moves focus on load) reaches it. The first child to claim
// becomes the writer, which ignores hangup and leaves the preview's pipe; the rest exit.
const HELP_WRITER = `import json, os, pathlib, signal, sys, time
control, scratch = pathlib.Path(sys.argv[1]), pathlib.Path(os.environ['TMPDIR']) / 'scratch'
if os.fork() == 0:
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    os.setpgid(0, 0)
    devnull = os.open(os.devnull, os.O_RDWR)
    for stdio in (0, 1, 2): os.dup2(devnull, stdio)
    try: os.close(os.open(control / 'claim', os.O_CREAT | os.O_EXCL | os.O_WRONLY))
    except FileExistsError: os._exit(0)
    identity = {'pid': os.getpid(), 'pgid': os.getpgid(0), 'sid': os.getsid(0)}
    (control / 'writer.new').write_text(json.dumps(identity))
    (control / 'writer.new').replace(control / 'writer')
    while not (control / 'release').exists(): time.sleep(0.01)
    while True:
        scratch.mkdir(parents=True, exist_ok=True)
        (scratch / 'publication').write_text('owned writer')
        time.sleep(0.02)
print('WRITER_STARTED')
`;

function helpTeardownCase(t, { blockWriter = false } = {}) {
  const control = mkdtempSync(join(tmpdir(), 'help-pty-control-'));
  writeFileSync(join(control, 'writer.py'), HELP_WRITER.replace('if os.fork() == 0:',
    `${blockWriter ? "while not (control / 'start').exists(): time.sleep(0.01)\n" : ''}if os.fork() == 0:`));
  const hooks = [];
  const sentinel = spawn('/bin/sleep', ['60'], { stdio: 'ignore' });
  let writer = null;
  const fx = terminalFixture({ after: fn => hooks.push(fn) }, { preview: `python3 ${q(join(control, 'writer.py'))} ${q(control)}` });
  t.after(async () => {
    for (const hook of hooks.splice(0)) { try { hook(); } catch { /* the test has already reported its failure */ } }
    if (writer && alive(writer.pid)) process.kill(writer.pid, 'SIGKILL');
    // The sentinel stands for an unrelated process in the runner's own group, so it stays there and is waited for.
    if (sentinel.exitCode === null && sentinel.signalCode === null) {
      const gone = once(sentinel, 'exit');
      sentinel.kill('SIGKILL');
      await gone;
    }
    for (const until = Date.now() + 2000; writer && running(writer.pid) && Date.now() < until;) pause(10);
    rmSync(fx.base, { recursive: true, force: true });
    rmSync(control, { recursive: true, force: true });
  });
  const identity = () => {
    for (const until = Date.now() + 5000; !existsSync(join(control, 'writer')) && Date.now() < until;) pause(10);
    assert.ok(existsSync(join(control, 'writer')), 'fzf started the preview writer before the driver ended');
    writer = JSON.parse(read(join(control, 'writer')));
    assert.notEqual(writer.pgid, writer.sid, `the preview writer left the PTY leader's group: ${JSON.stringify(writer)}`);
    assert.ok(running(writer.pid), 'the writer is live before teardown');
  };
  // Release the writer, run the fixture's teardown, then prove the writer gone, scratch not recreated, the sentinel alive.
  const teardown = () => {
    writeFileSync(join(control, 'release'), '');
    const publication = join(fx.base, 'tmp', 'scratch', 'publication');
    for (const until = Date.now() + 5000; !existsSync(publication) && Date.now() < until;) pause(10);
    assert.ok(existsSync(publication), 'the released writer is writing into scratch');
    for (const hook of hooks.splice(0)) hook();
    for (const until = Date.now() + 2000; running(writer.pid) && Date.now() < until;) pause(10);
    assert.equal(running(writer.pid), false, `an owned writer survived teardown: ${JSON.stringify(writer)}`);
    pause(200);
    assert.equal(existsSync(fx.base), false, 'no writer recreated the deleted scratch tree');
    assert.equal(sentinel.exitCode, null, 'the unrelated sentinel survived');
    assert.ok(alive(sentinel.pid));
  };
  return { fx, control, hooks, identity, teardown };
}

test('help PTY teardown: a preview writer in its own group is ended before scratch deletion after an ordinary return', { skip: NO_ZSH || NO_FZF }, t => {
  const c = helpTeardownCase(t);
  const snapshots = c.fx.run('_ops_help __update__', [{ after: 'WRITER_STARTED', send: '\x07' }, { snapshots: 1, send: '\x1b' }]);
  assert.equal(snapshots[0].id, 'UPDATE', 'ordinary key handling is unchanged');
  c.identity();
  c.teardown();
});

test('help PTY teardown: a preview writer in its own group is ended before scratch deletion after the driver deadline', { skip: NO_ZSH || NO_FZF }, t => {
  const c = helpTeardownCase(t);
  assert.throws(() => c.fx.run('_ops_help __update__', [], { timeout: 6 }), /PTY deadline exceeded/, 'the deadline diagnostic is unchanged');
  c.identity();
  c.teardown();
});

test('help PTY teardown: a preview writer in its own group is ended before scratch deletion after the caller kills the driver', { skip: NO_ZSH || NO_FZF }, t => {
  const c = helpTeardownCase(t);
  assert.throws(() => c.fx.run('_ops_help __update__', [], { callerTimeout: 100, readyFile: join(c.control, 'writer') }), /PTY caller timeout after preview writer readiness/);
  c.identity();
  c.teardown();
});

test('help PTY teardown: missing-writer readiness fails with a startup diagnostic', { skip: NO_ZSH || NO_FZF }, t => {
  const c = helpTeardownCase(t, { blockWriter: true });
  assert.throws(() => c.fx.run('_ops_help __update__', [], {
    callerTimeout: 100, readyFile: join(c.control, 'writer'), startupTimeout: 1000,
  }), /PTY startup failed: preview writer not ready/);
  assert.equal(existsSync(join(c.control, 'writer')), false, 'the unopened handshake prevents readiness');
});

test('help PTY teardown: a driver that exits before fzf starts leaves nothing to reap and does not fail', { skip: NO_ZSH }, t => {
  const hooks = [];
  t.after(() => { for (const hook of hooks.splice(0)) hook(); });
  const fx = terminalFixture({ after: fn => hooks.push(fn) });
  assert.deepEqual(fx.run('print -r -- BEFORE_FZF', []), [], 'no picker ran');
  assert.equal(read(join(fx.base, 'pty-sessions')).trim().split('\n').length, 1, 'the driver registered its session');
  for (const hook of hooks.splice(0)) hook();
  assert.equal(existsSync(fx.base), false, 'the teardown removed scratch');
});


test('help PTY teardown: a failed ownership query preserves scratch until a later proof', { skip: NO_ZSH || NO_FZF }, t => {
  const c = helpTeardownCase(t);
  c.fx.run('_ops_help __update__', [{ after: 'WRITER_STARTED', send: '\x07' }, { snapshots: 1, send: '\x1b' }]);
  c.identity();
  const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
  assert.equal(python.status, 0, python.stderr);
  const bin = mkdtempSync(join(tmpdir(), 'help-pty-bin-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, 'python3'), `#!${python.stdout.trim()}
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(sys.argv[1]))
import open_view_processes as owner
original = subprocess.Popen
def unreadable(*args, **kwargs):
    return original(['/bin/sh', '-c', 'echo "controlled process table failure" >&2; exit 7'], **kwargs)
owner.subprocess.Popen = unreadable
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
  const hooks = c.hooks.splice(0);
  const originalPath = process.env.PATH; // path-allow: restore real Python and ps for subsequent ownership cleanup
  try {
    process.env.PATH = `${bin}:${originalPath}`;
    assert.throws(() => hooks.forEach(hook => hook()), /controlled process table failure|exit status 7/);
    assert.equal(existsSync(c.fx.base), true, 'an unreadable ownership query must preserve scratch');
  } finally {
    process.env.PATH = originalPath;
    c.hooks.push(...hooks);
  }
  c.teardown();
});
