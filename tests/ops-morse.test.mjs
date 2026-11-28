// The Ops menu's MORSE row (ops/morse_row.mjs, ops/ops_view.sh, ops/ops_menu.zsh; docs/OPS-MENU.md "Morse"): its line is
// a pure function over Morse's journal (host running, stopped or dead; stage; grant and its expiry; waiting questions),
// the view draws it from <cache>/morse.row, the row exists only where morse.enabled is set, and its actions pretype
// `orbit morse grant project-lead`, `run`, `stop` and `status` at the prompt instead of running them (EN-MWK1WMD4O20O).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, existsSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ask, close, enroll, propose } from '../lib/morse/broker.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { heartbeat, startHost, stopHost } from '../lib/morse/host.mjs';
import { load, transact } from '../lib/morse/store.mjs';
import { resolveConfig, shellEnv } from '../plugin/lib/config.mjs';
import { MORSE_ACTIONS, morseCommand, morseRow, morseRowFacts } from '../ops/morse_row.mjs';
import { morseModel, morsePreview } from '../ops/morse_home.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { onTty } from './helpers/ops-menu-pty.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const OPS = join(import.meta.dirname, '..', 'ops');
const VIEW = join(OPS, 'ops_view.sh'), MENU = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');
const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner); the source-level assertions pin this contract';
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const menuBody = (name) => MENU.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`ops_menu.zsh defines ${name}()`);
const folder = (t, prefix = 'ops-morse-') => { const dir = mkdtempSync(join(tmpdir(), prefix)); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };
const rows = (cache, env = {}) => plain(spawnExited('sh', [VIEW, 'rows', '0', '0', 'off', '0', '', '', '', '', '', cache], { encoding: 'utf8', env: { ...hermeticEnv(), ...env } }).stdout);
const morseLine = (cache, env) => rows(cache, env).split('\n').find((l) => l.startsWith('__morse__\t')) ?? null;
const NOW = Date.parse('2026-11-18T10:00:00Z');
const ITEMS = [{ question: 'Which parser should the importer use?', options: [{ label: 'yaml' }, { label: 'json' }] }];
const grantAt = (dir, extra = {}) => transact(dir, (state, emit) => { emit('grant.set', { grant: projectLeadGrant({ project: '/p', revision: (state.grant?.revision ?? 0) + 1, now: new Date(NOW), ...extra }) }); });
const digest = (dir) => readdirSync(dir, { recursive: true }).sort().map((f) => { const p = join(dir, f); return statSync(p).isFile() ? `${f}:${createHash('sha256').update(readFileSync(p)).digest('hex')}` : `${f}/`; }).join('\n');

test('the MORSE row says what the host and grant are', (t) => {
  const dir = folder(t);
  // nothing in the journal yet, and a journal with no host started
  assert.equal(morseRow(null), 'idle\tMORSE · ○ stopped · questions come to you');
  assert.equal(morseRow(load(dir).state, { now: NOW }), 'idle\tMORSE · ○ stopped · questions come to you');
  // a running host, its grant, a question Morse is on, then one only the operator decides
  startHost(dir, { pid: 4242, isAlive: () => true, identity: 'fixture-host', stage: 'coordinate', now: new Date(NOW - 5_000) });
  grantAt(dir, { validUntil: '2026-11-20T09:00:00Z' });
  const w = enroll(dir, { project: '/p', provider: 'codex', native: '0000-w', mode: 'exec', task: 'T-AAAA', worktree: '/p/wt' });
  ask(dir, { credential: w.token, items: ITEMS, blocked: 'the importer' });
  const alive = { now: NOW, isAlive: () => true };
  assert.equal(morseRow(load(dir).state, alive), 'live\tMORSE · ● running · 1 enrolled');
  ask(dir, { credential: w.token, items: [{ question: 'May I push to main?' }] });
  const facts = morseRowFacts(load(dir).state, alive);
  assert.deepEqual([facts.waiting, facts.forYou], [2, 1]);
  assert.match(morseRow(load(dir).state, alive), /^needs\tMORSE · 1 needs you( · 1 only you)? · ● running$/, 'questions for you lead, as DRAIN\'s do');
  // the same journal, with the host's process gone: dead, and every question the operator's
  assert.equal(morseRowFacts(load(dir).state, { now: NOW, isAlive: () => false }).host, 'dead');
  assert.match(morseRow(load(dir).state, { now: NOW, isAlive: () => false }), /^needs\tMORSE · 2 need you( · \d only you)? · ✗ dead: the host went without stopping$/);
  // a heartbeat too old while the process is there: unresponsive, not dead (SPEC.md, example 7)
  assert.equal(morseRowFacts(load(dir).state, { now: NOW + 3_600_000, isAlive: () => true }).host, 'unresponsive');
  // stopped: the waiting questions handed back to the operator
  stopHost(dir, { now: new Date(NOW + 10_000) });
  assert.match(morseRow(load(dir).state, alive), /^needs\tMORSE · 2 need you( · \d only you)? · ○ stopped$/);
  for (const state of [null, load(dir).state]) assert.match(morseRow(state, alive), /^(needs|live|idle)\tMORSE · /, 'always a level the view colours by');
});

test('the MORSE row and its preview in each host state', (t) => {
  const dir = folder(t);
  const preview = (state, now = NOW, isAlive = () => true) => plain(morsePreview(morseModel(state, { now, health: morseRowFacts(state, { now, isAlive }).host === 'running' ? { label: 'Running' } : undefined }), { width: 80, height: 40 }));
  // Running, holding a transfer and an enrolled session (1b).
  startHost(dir, { pid: 4242, isAlive: () => true, identity: 'fixture-host', stage: 'transfer', now: new Date(NOW - 5_000) });
  grantAt(dir, { transfer: true });
  const w = enroll(dir, { project: '/p', provider: 'codex', native: 'a3f0-w', mode: 'exec', task: 'BF-MWK1WN', worktree: '/p/wt' });
  transact(dir, (_s, emit) => emit('transfer.recorded', { ticket: { v: 1, id: 'tr-19', worktree: 'orbit-dev-bf-mwk1', predecessor: 'morse:claude:7c21-c', successor: w.ref.id, expected: 'x', state: 'assigned', writer_stop: null, snapshot: null, acknowledged: null, reason: 'handover', requested: new Date(NOW).toISOString() } }));
  const alive = { now: NOW, isAlive: () => true };
  assert.equal(morseRow(load(dir).state, alive), 'live\tMORSE · ● running · 1 transfer · 1 enrolled');
  let p = preview(load(dir).state);
  assert.match(p, /^📨 MORSE · ● running · seen 5s ago$/m);
  assert.match(p, /^ {3}grant r1 · 2 workers$/m);
  assert.match(p, /^NOW {2}○ idle between ticks .* host seen 5s$/m);
  assert.match(p, /^IN HAND +0\/20 turns this hour/m);
  assert.match(p, /^NEEDS YOU\n  ✓ nothing needs you$/m, "a transfer is Morse's to carry: it shows under IN HAND, not NEEDS YOU");
  assert.match(p, /⇄ transfer assigned · orbit-dev-bf-mwk1 +claude:7c21 → codex:a3f0/);
  assert.match(p, /decisions read: grant r1 · 0 guidance notes · 0 decisions · never discussions/);
  assert.match(p, /^SESSIONS +1 enrolled · s all$/m);
  assert.match(p, /⇄ codex:a3f0 +in a transfer +BF-MWK1WN/);
  assert.match(p, /^RECENT +a all activity$/m);
  assert.match(p, /enter open console · v messages · ctrl-x stop host$/m);
  // A question Morse suggests an answer for: it needs you, and the row leads with it (1c).
  const q = ask(dir, { credential: w.token, items: ITEMS });
  propose(dir, q.id, { v: 1, question: q.id, question_revision: 0, action: 'answer', answers: { [ITEMS[0].question]: 'yaml' }, rationale: 'fixtures are yaml', evidence: [], alternatives: [], grant_revision: 1, source: 'model' });
  assert.equal(morseRow(load(dir).state, alive), 'needs\tMORSE · 1 needs you · ● running');
  p = preview(load(dir).state);
  assert.match(p, /^NEEDS YOU +1$/m);
  assert.match(p, /✋ codex · BF-MWK1WN · Which parser should the importer use\?/);
  assert.match(p, /↩ Morse · suggestion · yaml/);
  close(dir, q.id, { by: 'operator', reason: 'done' });
  // Unresponsive: the heartbeat is overdue though the process is there (example 7).
  const late = NOW + 3_600_000;
  assert.equal(morseRow(load(dir).state, { now: late, isAlive: () => true }), 'needs\tMORSE · ⚠ unresponsive');
  assert.match(preview(load(dir).state, late), /^📨 MORSE · ⚠ unresponsive · seen 60m ago$/m);
  assert.match(preview(load(dir).state, late), /NOW  ○ no heartbeat for 60m · the host may be stuck/);
  // The grant expired: Morse answers nothing, and renewing it is the operator's (example 11).
  const after = Date.parse('2026-12-02T00:00:00Z');
  grantAt(dir, { validUntil: '2026-12-01T09:00:00Z' });
  heartbeat(dir, { generation: load(dir).state.host.generation, now: new Date(after - 1000) });
  assert.equal(morseRow(load(dir).state, { now: after, isAlive: () => true }), 'needs\tMORSE · ✗ grant expired 12-01 · answers nothing');
  p = preview(load(dir).state, after);
  assert.match(p, /grant r2 expired 2026-12-01 · retries never renew it/);
  assert.match(p, /✗ renew or replace the grant · Morse answers nothing until then/);
  // Stopped: questions come to you, and the footer offers to start it again.
  grantAt(dir);
  stopHost(dir, { now: new Date(after) });
  assert.equal(morseRow(load(dir).state, { now: after, isAlive: () => true }), 'idle\tMORSE · ○ stopped · questions come to you');
  p = preview(load(dir).state, after);
  assert.match(p, /^WHILE STOPPED$/m);
  assert.match(p, /every question goes to FOR YOU; nothing is answered for you/);
  assert.match(p, /enter open console · ctrl-s start in the background · v messages$/m);
  // An unreadable journal says so, and never draws an empty NEEDS YOU (example 12).
  const bad = plain(morsePreview(morseModel(null, { error: 'journal line 4 is unreadable' }), { width: 80 }));
  assert.match(bad, /✗ status unavailable: journal line 4 is unreadable/);
  assert.doesNotMatch(bad, /nothing needs you/);
  // The row's keys: enter opens the console; ctrl-s and ctrl-x start and stop the host, only on MORSE, each after a confirm.
  const loop = menuBody('ops');
  assert.match(loop, /--bind="ctrl-s:transform:\[ \{1\} = __morse__ \] && echo start >\| \$\{\(q\)_OPS_CACHE\}\/morse\.host && echo accept"/);
  assert.match(loop, /--bind="ctrl-x:transform:\[ \{1\} = __morse__ \] && echo stop >\| \$\{\(q\)_OPS_CACHE\}\/morse\.host && echo accept"/);
  assert.match(loop, /_ops_cache_stop; _ops_morse_host "\$morse_host"; continue/);
  const host = menuBody('_ops_morse_host');
  assert.match(host, /if ! read -q -u 0 "\?\$ask"; then print; return 0; fi/, 'nothing happens without a y');
  assert.match(host, /\(cd "\$ORBIT_MAIN" && node "\$OPS_DIR\/morse\.mjs" "\$1"\)/);
  assert.doesNotMatch(MENU, /_ops_morse_menu|_ops_morse_actions|__morse_actions__/, 'the six-action picker is gone');
});

test('the row\'s hand-run commands: p pretypes status; grant, run and stop stay the operator\'s to type', () => {
  assert.deepEqual(MORSE_ACTIONS.map((a) => [a.key, a.command]), [['status', 'orbit morse status'], ['grant', 'orbit morse grant project-lead'], ['run', 'orbit morse run'], ['stop', 'orbit morse stop']]);
  assert.equal(morseCommand('grant'), 'orbit morse grant project-lead');
  assert.equal(morseCommand('open'), null);
  assert.equal(morseCommand('delete'), null, 'an unknown key names nothing');
  const loop = menuBody('ops');
  const morseCase = loop.slice(loop.indexOf('__morse__)'), loop.indexOf('__brainstorm__)'));
  assert.doesNotMatch(morseCase, /orbit morse (grant|run|stop)\b/, 'the loop itself never runs grant, run or stop');
});

test('enter on the MORSE row opens the console from the main checkout', (t) => {
  // T-MWRO4WZKCKM5: the picker ran inside $(…), whose stdout is a pipe, so its stdout tty guard printed all six rows,
  // no case arm matched and the menu was rebuilt. Enter now opens the console directly, from the main checkout.
  const loop = menuBody('ops');
  const morseCase = loop.slice(loop.indexOf('__morse__)'), loop.indexOf('__brainstorm__)'));
  assert.match(morseCase, /__morse__\)[^\n]*\n\s*\{ _ops_morse_open "\$morse_discovery"/, 'enter runs the console, in every host state');
  assert.doesNotMatch(morseCase, /\$\(_ops_morse_menu\)/, 'no picker captured in $(…)');
  assert.match(menuBody('_ops_morse_open'), /ORBIT_MORSE_DISCOVERY=[^\n]*_ops_morse_terminal node "\$OPS_DIR\/morse\.mjs" console/, 'uses the direct terminal helper');
  assert.match(menuBody('_ops_morse_terminal'), /\(cd "\$ORBIT_MAIN" && "\$@"\)/, 'from the main checkout, as respond runs');
  if (NO_ZSH) return;
  // The real function, with no split to focus: it runs `morse.mjs console` in ORBIT_MAIN, whatever the shell's cwd.
  const root = folder(t, 'ops-morse-open-'), main = join(root, 'main'), ops = join(root, 'ops'), elsewhere = join(root, 'elsewhere');
  for (const d of [main, ops, elsewhere]) mkdirSync(d);
  writeFileSync(join(ops, 'morse.mjs'), "console.log(JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), discovery: process.env.ORBIT_MORSE_DISCOVERY }));\n");
  const body = `source ${JSON.stringify(join(OPS, 'agents.zsh'))}\n_ops_morse_focus() { return 1 }\nOPS_DIR=${JSON.stringify(ops)}\ncd ${JSON.stringify(elsewhere)}\n_ops_morse_open`;
  const r = spawnExited('zsh', ['-f', '-c', body], { cwd: elsewhere, encoding: 'utf8', env: { ...hermeticEnv(), HOME: root, ORBIT_MAIN: main, ORBIT_BASE: 'main', TERM_PROGRAM: '' } });
  assert.equal(r.status, 0, r.stderr);
  const ran = JSON.parse(r.stdout.trim().split('\n').at(-1));
  assert.equal(ran.cwd, realpathSync(main));
  assert.deepEqual(ran.args, ['console']);
  assert.equal(ran.discovery, '', 'no source means no discovery path');
});

test('the console opened from Ops gets a discovery file that exists', { skip: NO_ZSH }, async (t) => {
  const root = folder(t, 'ops-morse-discovery-'), main = join(root, 'main'), ops = join(root, 'ops');
  mkdirSync(main); mkdirSync(ops);
  writeFileSync(join(ops, 'ops_view.sh'), 'exit 0\n');
  const fixture = { agents: [{ tool: 'codex', session: 'fixture-session', cwd: main, pid: 4242 }] };
  writeFileSync(join(root, 'live.json'), JSON.stringify(fixture));
  const captured = new Date(Date.now() - 180_000);
  utimesSync(join(root, 'live.json'), captured, captured);
  writeFileSync(join(ops, 'morse.mjs'), `import { readFileSync, appendFileSync, statSync } from 'node:fs';
const discovery = process.env.ORBIT_MORSE_DISCOVERY || '';
let live = null, mtime = null; try { live = JSON.parse(readFileSync(discovery, 'utf8')); mtime = statSync(discovery).mtimeMs; } catch {}
appendFileSync(process.env.RESULT, JSON.stringify({ discovery, live, mtime, cache: process.env._OPS_CACHE || '' }) + '\\n');
`);
  // Only the cache producer and terminal UI are fixtures. The menu loop, teardown, binding and open are real.
  writeFileSync(join(ops, 'agents.zsh'), `source ${JSON.stringify(join(OPS, 'agents.zsh'))} --defer-project-load
OPS_DIR=${JSON.stringify(ops)}
_orbit_here() { return 0 }
_ops_morse_split() { return 1 }
_ops_morse_focus() { return 1 }
_ops_drain() { : }
_ops_terminal() { : }
_ops_pretype() { return 1 }
_ops_cache_start() {
  _ops_cache_stop
  _OPS_CACHE=$(mktemp -d "$TMPDIR/ops-cache.XXXXXX")
  mkdir "$_OPS_CACHE/backlog"
  [[ $DISCOVERY == yes ]] && cp -p "$HOME/live.json" "$_OPS_CACHE/backlog/live.json"
  touch "$_OPS_CACHE/header" "$_OPS_CACHE/menu.on" "$_OPS_CACHE/unavailable"
}
ops_fzf() {
  if [[ -f $HOME/selected ]]; then return 0; fi
  touch "$HOME/selected"
  if [[ $LAUNCH == row ]]; then print __morse__; return; fi
  local arg cmd
  for arg in "$@"; do
    if [[ $arg == --bind=*m:execute* ]]; then
      cmd=\${arg#*'m:execute('}; cmd=\${cmd%%\\)*}
      zsh -f -c "$cmd"
      return
    fi
  done
  return 1
}
`);
  for (const launch of ['row', 'key']) for (const discovery of ['yes', 'no']) await t.test(`${launch}, discovery ${discovery}`, () => {
    rmSync(join(root, 'selected'), { force: true });
    const result = join(root, 'result'); rmSync(result, { force: true });
    const r = spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(ops, 'agents.zsh'))}\nops`], {
      cwd: main, encoding: 'utf8', timeout: 15000,
      env: { ...hermeticEnv(), HOME: root, TMPDIR: root, ORBIT_MAIN: main, ORBIT_BASE: 'main',
        ORBIT_MORSE_ENABLED: '1', ORBIT_MORSE_DISCOVERY: '/missing-inherited-discovery', TERM_PROGRAM: '', LAUNCH: launch, DISCOVERY: discovery, RESULT: result },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(existsSync(result), `${launch}/${discovery}: ${r.stderr} ${r.stdout}`);
    const ran = JSON.parse(readFileSync(result, 'utf8').trim());
    assert.doesNotMatch(ran.discovery, /^\/backlog/);
    assert.deepEqual(ran.live, discovery === 'yes' ? fixture : null, `${launch}: console reads the menu's sessions`);
    if (discovery === 'yes') assert.ok(Math.abs(ran.mtime - captured.getTime()) < 1000, 'copy preserves age for the stale warning');
    if (discovery === 'no') assert.equal(ran.discovery, '', 'missing discovery is not advertised');
    if (launch === 'key') assert.equal(ran.cache, '', 'fzf shell does not inherit the menu global');
    if (ran.discovery) assert.throws(() => statSync(ran.discovery), /ENOENT/, 'snapshot cleaned up after console returns');
    assert.deepEqual(readdirSync(root).filter(n => n.startsWith('ops-cache.') || n.startsWith('ops-morse-discovery.')), []);
  });
});

test('a console or respond that exits non-zero waits for a key before the menu redraws', { skip: NO_ZSH }, (t) => {
  // BF-MWSJTA6Z1CKD: the menu's fzf painted over a refusal at once, so a failed open looked like no open at all.
  const loop = menuBody('ops');
  const arm = loop.slice(loop.indexOf('__for_you_morse_*__)'), loop.indexOf('__pull__)'));
  const root = folder(t, 'ops-morse-fail-'), main = join(root, 'main'), ops = join(root, 'ops');
  for (const d of [main, ops]) mkdirSync(d);
  // The stub fails once the driver's first key is queued: a key typed before the prompt must not answer it.
  writeFileSync(join(ops, 'morse.mjs'), `import { existsSync } from 'node:fs';
process.stderr.write('orbit morse: refused fixture ' + process.argv[2] + '\\n');
if (process.env.STUB_STATUS === '2') { const end = Date.now() + 15000; while (!existsSync(process.env.TMPDIR + '/key-0') && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); }
process.exit(Number(process.env.STUB_STATUS));
`);
  const env = (status) => ({ ORBIT_MAIN: main, ORBIT_BASE: 'main', TERM_PROGRAM: '', STUB_STATUS: status });
  const calls = { console: '_ops_morse_open', respond: `sel=__for_you_morse_q1__; case $sel in\n${arm}\nesac` };
  for (const [verb, call] of Object.entries(calls)) {
    const script = `_ops_morse_focus() { return 1 }\nOPS_DIR=${JSON.stringify(ops)}\n${call}\nrc=$?; [[ -e $TMPDIR/key-1 ]] && keyed=after || keyed=before\nprint -r -- "RETURNED rc=$rc keyed=$keyed"`;
    const failed = onTty(t, script, [[0, 'x', `refused fixture ${verb}`], [0.3, 'y', 'press any key']], env('2')).out;
    assert.match(failed, new RegExp(`orbit morse: refused fixture ${verb}[\\s\\S]*press any key for the menu[\\s\\S]*RETURNED rc=0 keyed=after`), 'the message and the prompt stay until a key, then the menu goes on');
    const fine = onTty(t, script, [], env('0')).out;
    assert.match(fine, /RETURNED rc=0 keyed=before/);
    assert.doesNotMatch(fine, /press any key/, 'exit 0 returns at once');
  }
});

test('a FOR YOU transfer row shows its status until a key', { skip: NO_ZSH }, t => {
  const loop = menuBody('ops');
  const arm = loop.slice(loop.indexOf('__for_you_morse_*__)'), loop.indexOf('__pull__)'));
  const root = folder(t, 'ops-morse-transfer-'), main = join(root, 'main'), ops = join(root, 'ops');
  for (const d of [main, ops]) mkdirSync(d);
  writeFileSync(join(ops, 'morse.mjs'), `
if (process.argv[2] !== 'respond' || process.argv[3] !== 'tr-0001') process.exit(3);
process.stdout.write('tr-0001  pausing\\n');
process.exit(Number(process.env.STUB_STATUS));
`);
  for (const status of [0, 2]) {
    const script = `OPS_DIR=${JSON.stringify(ops)}
sel=__for_you_morse_tr-0001__; case $sel in
${arm}
esac
[[ -e $TMPDIR/key-0 ]] && keyed=after || keyed=before
print -r -- "RETURNED keyed=$keyed"`;
    const { out } = onTty(t, script, [[0.3, 'y', 'press any key']], {
      ORBIT_MAIN: main, ORBIT_BASE: 'main', STUB_STATUS: String(status),
    });
    assert.match(out, /tr-0001  pausing[\s\S]*press any key for the menu[\s\S]*RETURNED keyed=after/,
      `transfer exit ${status}: status stays until the key`);
  }
});

test('Enter on a FOR YOU Morse question runs respond on the terminal, not through _ops_run', () => {
  // _ops_run pipes its command's output into the activity log, so a child's stdout is no terminal and the panel's
  // picker (ops/morse_terminal.mjs) refuses with "requires an interactive terminal". respond runs as open does.
  const loop = menuBody('ops');
  const forYou = loop.slice(loop.indexOf('__for_you_morse_*__)'), loop.indexOf('__pull__)'));
  assert.match(forYou, /_ops_morse_terminal node "\$OPS_DIR\/morse\.mjs" respond "\$\{morse_id%__\}"/, 'Enter still answers the question, from the main checkout whose journal the row came from (BF-MWQ2Y1GMR9DA)');
  assert.doesNotMatch(forYou, /_ops_run\b/, 'respond is interactive: its output is never piped');
  assert.match(menuBody('_ops_run'), /\| node "\$OPS_DIR\/activity\.mjs" record/, 'the reason: _ops_run pipes what it runs');
});

test('the row exists only with morse.enabled: the capability, its shell export and the view', (t) => {
  // the export the shell reads
  const env = (morse) => shellEnv(resolveConfig({ orbit: 1, name: 'demo', branches: { base: 'main', protected: ['main'] }, ...(morse ? { morse } : {}) }, '/h/demo', '/h'));
  assert.match(env({ enabled: true }), /^export ORBIT_MORSE_ENABLED='1'$/m);
  assert.match(env({ enabled: false }), /^export ORBIT_MORSE_ENABLED=''$/m);
  assert.match(env(null), /^export ORBIT_MORSE_ENABLED=''$/m, 'without the key, nothing');
  // the capability
  assert.match(menuBody('_ops_capabilities'), /\[\[ -n \$ORBIT_MORSE_ENABLED \]\] \|\| print -r -- \$'__morse__\\tmorse\.enabled'/);
  // the view: the row from its cache file, hidden while unavailable, shown with the reason on u
  const cache = folder(t, 'ops-morse-view-');
  assert.equal(plain(morseLine(cache)), '__morse__\t  📨  MORSE · reading the journal', 'before the publisher wrote the row');
  writeFileSync(join(cache, 'morse.row'), 'live\tMORSE · running · observe · no grant\n');
  assert.equal(morseLine(cache), '__morse__\t  📨  MORSE · running · observe · no grant');
  const styled = spawnExited('sh', [VIEW, 'rows', '0', '0', 'off', '0', '', '', '', '', '', cache], { encoding: 'utf8', env: { ...hermeticEnv(), FORCE_COLOR: '1' } }).stdout.split('\n').find((l) => l.startsWith('__morse__\t'));
  assert.match(styled, /\x1b\[[0-9;]*m📨  MORSE · running/, 'a running host is coloured');
  writeFileSync(join(cache, 'morse.row'), 'needs\tMORSE · dead: the host went without stopping · no grant · 1 waiting, 1 for you\n');
  assert.match(morseLine(cache), /MORSE · dead: the host went without stopping · no grant · 1 waiting, 1 for you/);
  writeFileSync(join(cache, 'unavailable'), '__morse__\tmorse.enabled\n');
  assert.equal(morseLine(cache), null, 'without the key there is no row');
  writeFileSync(join(cache, 'show-unavailable'), '');
  assert.match(morseLine(cache), /MORSE · dead[^\n]* · unavailable: morse\.enabled$/, 'u shows it with what to configure');
  // the menu rebuilds its rows when morse.row changes, and once the publisher has written it
  assert.match(menuBody('_ops_menu_state'), /for f in [^\n]*\bmorse\.row\b[^\n]*; do/);
  assert.match(menuBody('_ops_morse_put'), /\[\[ -r \$c\/morse\.row \]\] && _ops_menu_state "\$c"/);
});

test('the publisher writes the row beside the pane from the journal, and reading it writes nothing there', (t) => {
  const root = folder(t, 'ops-morse-publish-');
  const main = join(root, 'main'), journal = join(root, 'morse'), cache = join(root, 'cache');
  mkdirSync(main); mkdirSync(cache);
  const env = { ...hermeticEnv(), ORBIT_MAIN: main, ORBIT_MORSE_DIR: journal, ORBIT_BASE: 'main' };
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'main', main], { env, encoding: 'utf8' }).status, 0); hermeticGit(main);
  startHost(journal, { pid: process.pid, stage: 'answer', now: new Date() });
  grantAt(journal);
  const before = digest(journal);
  const r = spawnExited(process.execPath, [join(OPS, 'menu_state.mjs'), cache, 'morse'], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(join(cache, 'morse.row'), 'utf8'), /^live\tMORSE · ● running · 0 enrolled\n$/);
  assert.match(plain(readFileSync(join(cache, 'pane.__morse__'), 'utf8')), /^📨 MORSE · ● running/);
  rows(cache, env);
  assert.equal(digest(journal), before, 'the view reads the journal and writes nothing to it');
  stopHost(journal);
  const stage = join(cache, '.local-test');
  mkdirSync(stage);
  const next = spawnExited(process.execPath, [join(OPS, 'menu_state.mjs'), cache, 'local', stage],
    { env: { ...env, ORBIT_MORSE_ENABLED: '1' }, encoding: 'utf8' });
  assert.equal(next.status, 0, next.stderr);
  assert.match(plain(readFileSync(join(cache, 'pane.__morse__'), 'utf8')), /○ stopped[\s\S]*WHILE STOPPED/);
  assert.equal(readFileSync(join(cache, 'gen.__morse__'), 'utf8'), '2');
  assert.match(readFileSync(join(cache, 'morse.row'), 'utf8'), /^idle\tMORSE · ○ stopped · questions come to you\n$/);
});

test('zsh: the capability follows the export, and the row\'s start and stop run only after a y', { skip: NO_ZSH }, (t) => {
  const main = folder(t, 'ops-morse-zsh-');
  const run = (body, extra = {}) => spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(OPS, 'agents.zsh'))}\n${body}`], { cwd: main, encoding: 'utf8', env: { ...hermeticEnv(), HOME: main, ORBIT_MAIN: main, ORBIT_BASE: 'main', TERM_PROGRAM: '', ...extra } });   // ORBIT_BASE set and no config under ORBIT_MAIN: sourcing loads no project over these exports (_orbit_stale)
  const without = run('_ops_capabilities');
  assert.equal(without.status, 0, without.stderr);
  assert.match(without.stdout, /^__morse__\tmorse\.enabled$/m);
  const withKey = run('_ops_capabilities', { ORBIT_MORSE_ENABLED: '1' });
  assert.equal(withKey.status, 0, withKey.stderr);
  assert.doesNotMatch(withKey.stdout, /__morse__/);
  // _ops_morse_host with a stand-in morse.mjs: n (or nothing) runs nothing; y runs start or stop from ORBIT_MAIN.
  const ops = join(main, 'ops'), elsewhere = join(main, 'elsewhere');
  mkdirSync(ops); mkdirSync(elsewhere);
  writeFileSync(join(ops, 'morse.mjs'), 'console.log(`ran ${process.argv.slice(2).join(" ")} in ${process.cwd()}`);\n');
  const host = (verb, answer) => spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(OPS, 'agents.zsh'))}\nOPS_DIR=${JSON.stringify(ops)}\ncd ${JSON.stringify(elsewhere)}\n_ops_morse_host ${verb}`],
    { cwd: main, encoding: 'utf8', input: answer, env: { ...hermeticEnv(), HOME: main, ORBIT_MAIN: main, ORBIT_BASE: 'main', TERM_PROGRAM: '' } });
  for (const answer of ['n', '']) assert.doesNotMatch(host('start', answer).stdout, /ran /, `"${answer}" runs nothing`);
  assert.match(host('start', 'y').stdout, new RegExp(`ran start in ${realpathSync(main).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.match(host('stop', 'y').stdout, /ran stop in /);
  assert.notEqual(host('delete', 'y').status, 0, 'only start and stop');
});

test('respond and the console get a usable terminal from Ops and leave one behind', { skip: NO_ZSH }, t => {
  const loop = menuBody('ops');
  const arm = loop.slice(loop.indexOf('__for_you_morse_*__)'), loop.indexOf('__pull__)'));
  const root = folder(t, 'ops-morse-mode-'), main = join(root, 'main'), ops = join(root, 'ops');
  for (const d of [main, ops]) mkdirSync(d);
  writeFileSync(join(ops, 'morse.mjs'), `import { execFileSync } from 'node:child_process';
const stty = (...args) => execFileSync('stty', args, { stdio: [0, 'pipe', 2], encoding: 'utf8' });
process.stdout.write('ENTRY ' + stty('-a') + '\\n');
stty('raw', '-echo', '-opost');
process.stdout.write('fixture message\\r\\n');
process.exit(Number(process.env.STUB_STATUS));
`);
  const calls = ['_ops_morse_open', `sel=__for_you_morse_q1__; case $sel in\n${arm}\nesac`];
  for (const call of calls) for (const wrong of [true, false]) for (const status of [0, 2]) {
    const script = `_ops_morse_focus() { return 1 }\nOPS_DIR=${JSON.stringify(ops)}
stty -ixon </dev/tty
${wrong ? 'stty -opost </dev/tty' : ''}
# Darwin sets PENDIN itself when canonical input is restored. Compare every setting except that transient
# pending-input indicator, which even stty -pendin cannot clear without a terminal read.
mode() { python3 -c 'import termios; m=termios.tcgetattr(0); m[3] &= ~getattr(termios, "PENDIN", 0); print(m)' </dev/tty }
before=$(mode)
${call}
after=$(mode)
[[ $before = $after ]] && print EXACT
print -n 'AFTER '; stty -a </dev/tty
print NEXT
`;
    const { out } = onTty(t, script, status ? [[0.1, 'y', 'press any key']] : [], { ORBIT_MAIN: main, ORBIT_BASE: 'main', TERM_PROGRAM: '', STUB_STATUS: String(status) }, { keepCr: true });
    for (const part of [out.split('ENTRY ')[1]?.split('fixture message')[0], out.split('AFTER ')[1]]) {
      assert.ok(part, out);
      for (const flag of ['opost', 'onlcr', 'icanon', 'echo']) assert.match(part, new RegExp(`(?:^|[\\s;])${flag}(?=[\\s;])`), out);
      assert.match(part, /-ixon/);
    }
    if (!wrong) assert.match(out, /EXACT/);
    assert.match(out, /\r\nNEXT\r\n/);
    if (status) assert.match(out, /fixture message\r\n[^\n]*press any key[^\n]*\r\n/);
    else assert.doesNotMatch(out, /press any key/);
  }
  const silent = spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(OPS, 'agents.zsh'))}\n_ops_morse_terminal true`], {
    encoding: 'utf8', env: { ...hermeticEnv(), ORBIT_MAIN: main, ORBIT_BASE: 'main' },
  });
  assert.equal(silent.status, 0); assert.equal(silent.stdout, ''); assert.equal(silent.stderr, '');
});
