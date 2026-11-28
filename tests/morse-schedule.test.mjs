// Morse's coordinate stage in a project with its own backlog (lib/morse/schedule.mjs; docs/MORSE.md "Launches"): the
// schedule reads the project's backlog CLI and judges by its adapter's hand-out rule, as the dispatch guard and `orbit
// drain` do, launches through the same `orbit dispatch --headless`, under the drain cap as well as the grant's workers,
// and a CLI that fails launches nothing and says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { load } from '../lib/morse/store.mjs';
import { main as morseMain } from '../ops/morse.mjs';
import { BACKLOG_STALE_AFTER_MS, hostBacklogCache, launchNext, scheduleInputs } from '../lib/morse/schedule.mjs';
import { startHost, tick } from '../lib/morse/host.mjs';

const check = { command: 'true', expected_exit: 0 };
const criteria = [{ id: 'AC1', covers: 'docs-accurate', text: 'docs', check }, { id: 'AC2', covers: 'suite-green', text: 'suite', check }];
const row = (id, extra = {}) => ({ id, title: id.toLowerCase(), status: 'TODO', owner: 'agent', stream: 'implement', kind: 'docs', depends_on: [], acceptance_criteria: criteria, ...extra });
// The custom backlog's open rows, as its CLI's `list --json` reports them. T-OLD is closed: the CLI lists it neither
// open nor unsatisfied, so it is DONE; T-GONE is a dependency the CLI's blockers call unsatisfied.
const ROWS = [
  row('T-HUB'),
  row('T-LEAF'),
  row('T-AFTER-OLD', { depends_on: ['T-OLD'] }),
  row('T-WAIT', { depends_on: ['T-HUB'] }),
  row('T-ON-GONE', { depends_on: ['T-GONE'] }),
  row('T-EXCL'),
  row('T-OP', { route: { class: 'product', detail: 'premise: which importer' } }),
  row('T-FROZEN', { frozen: true }),
  row('T-DRAFT', { acceptance_criteria: undefined }),
  row('T-LIVE'),
];
const BLOCKERS = [
  { id: 'T-WAIT', reasons: [{ kind: 'dependency', edges: [{ id: 'T-HUB', state: 'unsatisfied' }] }] },
  { id: 'T-ON-GONE', reasons: [{ kind: 'dependency', edges: [{ id: 'T-GONE', state: 'unsatisfied' }] }] },
];

/** A project whose backlog is its own: a CLI over a JSON store, an adapter with its own hand-out rule, a drain grant. */
function customProject(t, morse = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-schedule-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), home = join(base, 'home'), bin = join(base, 'bin');
  mkdirSync(main); mkdirSync(home); mkdirSync(bin);
  execFileSync('git', ['init', '-q', main]); hermeticGit(main);
  adoptFixture(main, { chain: false, extra: { morse: { enabled: true, ...morse }, drain: { grant: { file: 'DRAIN-GRANT.md', terms: { atMost: { workers: 2 } } } } } });
  writeFileSync(join(main, 'DRAIN-GRANT.md'), 'The operator grants unattended drains of at most 2 workers.\n');
  // The adapter's hand-out rule refuses a frozen row with a code of its own (docs/ADAPTER.md, handOut).
  writeFileSync(join(main, '.orbit', 'adapter.mjs'), [
    "import { handOut as orbit } from " + JSON.stringify(join(import.meta.dirname, '..', 'ops', 'hand_out.mjs')) + ';',
    "export function handOut(row, ctx) { const v = orbit(row, ctx); return row.frozen ? { free: false, reasons: [...v.reasons, { code: 'frozen', detail: 'the release freeze holds it' }] } : v; }",
  ].join('\n'));
  // The custom CLI answers the contract from a JSON store; with FAIL in the store's folder it fails as a broken one would.
  const store = join(main, 'docs', 'backlog');
  writeFileSync(join(store, 'rows.json'), JSON.stringify(ROWS));
  writeFileSync(join(store, 'blockers.json'), JSON.stringify(BLOCKERS));
  mkdirSync(join(main, 'scripts'));
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh
store=${JSON.stringify(store)}
printf '%s %s\\n' "$1" "$2" >> ${JSON.stringify(join(base, 'backlog-calls.log'))}
if [ "$1" = blockers ] && [ -e ${JSON.stringify(join(base, 'FAIL-BLOCKERS'))} ]; then echo 'blockers unavailable' >&2; exit 1; fi
if [ -e "$store/FAIL" ]; then echo 'backlog: the ticket store is unreachable' >&2; exit 1; fi
case "$1" in
  list) printf '{"ok":true,"data":%s}' "$(cat "$store/rows.json")" ;;
  blockers) printf '{"ok":true,"data":%s}' "$(cat "$store/blockers.json")" ;;
  *) printf '{"ok":false,"code":"USAGE","message":"unknown command %s"}' "$1"; exit 2 ;;
esac
`);
  chmodSync(join(main, 'scripts', 'backlog.sh'), 0o755);
  // `orbit` on PATH is the dispatch's stand-in at its process boundary: it records what it was asked, writes the run
  // folder as the dispatch does under the admission lock, and names the run.
  const dispatch = join(main, '.orbit', 'dispatch');
  writeFileSync(join(bin, 'orbit'), `#!/bin/sh
printf '%s ceiling=%s by=%s\\n' "$*" "$ORBIT_ADMISSION_CEILING" "$ORBIT_ADMISSION_BY" >> ${JSON.stringify(join(base, 'dispatched.log'))}
mkdir -p "${dispatch}/r-$2"
printf '{"id":"r-%s","task":"%s","pid":1}' "$2" "$2" > "${dispatch}/r-$2/run.json"
echo "run=r-$2 pid=1 log=${dispatch}/r-$2"
`);
  chmodSync(join(bin, 'orbit'), 0o755);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:/usr/bin:/bin` };   // the stub orbit, then the system tools the custom CLI's shell needs
  const lines = [];
  const run = async (args) => { lines.length = 0; const code = await morseMain(args, env, { cwd: main, tty: true, write: (x) => lines.push(x) }); return { code, out: lines.join('') }; };
  return { base, main, store, dispatch, env, run, dispatched: () => (existsSync(join(base, 'dispatched.log')) ? readFileSync(join(base, 'dispatched.log'), 'utf8') : '') };
}

/** A live headless run of `task`: a process whose command line names its run folder, as the dispatch's monitor does. */
function liveRun(t, dispatch, task) {
  const dir = join(dispatch, `r-${task}`);
  mkdirSync(dir, { recursive: true });
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)', dir], { stdio: 'ignore' });
  t.after(() => child.kill('SIGKILL'));
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: `r-${task}`, task, pid: child.pid, started: new Date().toISOString() }));
}

test('schedule orders a custom backlog and launches through its dispatch', async (t) => {
  const p = customProject(t);
  liveRun(t, p.dispatch, 'T-LIVE');
  assert.equal((await p.run(['grant', 'project-lead', '--workers', '3', '--exclude', 'T-EXCL'])).code, 0);

  const checked = await p.run(['schedule', '--check', '--json']);
  assert.equal(checked.code, 0);
  const plan = JSON.parse(checked.out);
  assert.deepEqual([plan.ceiling, plan.slots], [2, 1], "the drain cap of 2 bounds the grant's 3 workers, and the live run takes a slot");
  assert.deepEqual(plan.launch.map((x) => x.id), ['T-HUB'], 'the task that unblocks the most goes first');
  assert.deepEqual(plan.queued.map((x) => x.id), ['T-AFTER-OLD', 'T-LEAF'], 'a dependency the CLI no longer lists is done');
  const held = Object.fromEntries(plan.held.map((h) => [h.id, h.reason]));
  assert.deepEqual(Object.keys(held).sort(), ['T-DRAFT', 'T-EXCL', 'T-FROZEN', 'T-LIVE', 'T-ON-GONE', 'T-OP', 'T-WAIT']);
  assert.match(held['T-WAIT'], /waits on T-HUB/);
  assert.match(held['T-ON-GONE'], /waits on T-GONE/);
  assert.match(held['T-EXCL'], /excluded/);
  assert.match(held['T-OP'], /routed to the operator's: premise: which importer/);
  assert.match(held['T-LIVE'], /a headless run is live/);
  assert.match(held['T-DRAFT'], /not ready: readiness_unknown/);
  assert.match(held['T-FROZEN'], /hand-out rule holds it: frozen \(the release freeze holds it\)/, "the adapter's own rule");

  const text = await p.run(['schedule', '--check']);
  assert.match(text.out, /^Morse schedule: 1 of 2 slot\(s\) free \(the project's drain cap\)\n {2}launch T-HUB {2}t-hub {2}\(unblocks 1\)\n/);
  assert.equal(p.dispatched(), '', '--check launches nothing');

  const launched = await p.run(['schedule', '--stage', 'coordinate']);
  assert.equal(launched.code, 0, launched.out);
  assert.match(launched.out, /T-HUB: launched r-T-HUB/);
  const [call] = p.dispatched().trim().split('\n');
  assert.match(call, /^dispatch T-HUB --headless --provider claude --note \S+ ceiling=2 by=morse$/, "the drain's dispatch, admitted under the drain cap");
  assert.deepEqual(Object.values(load(join(p.main, '.orbit', 'morse')).state.launches).map((l) => [l.task, l.run, l.outcome]), [['T-HUB', 'r-T-HUB', 'launched']]);

  // The custom CLI fails: nothing is launched, and the CLI's own reason is reported.
  writeFileSync(join(p.store, 'FAIL'), '');
  const before = p.dispatched();
  const failed = await p.run(['schedule', '--stage', 'coordinate']);
  assert.equal(failed.code, 1);
  assert.match(failed.out, /the backlog could not be read, so nothing was launched: scripts\/backlog\.sh list --json failed: backlog: the ticket store is unreachable/);
  assert.equal(p.dispatched(), before, 'no dispatch ran');
  assert.equal(Object.keys(load(join(p.main, '.orbit', 'morse')).state.launches).length, 1, 'no launch recorded');
  const failedJson = await p.run(['schedule', '--check', '--json']);
  assert.deepEqual([failedJson.code, JSON.parse(failedJson.out).error], [1, 'scripts/backlog.sh list --json failed: backlog: the ticket store is unreachable']);
});

test('schedule holds the higher-ranked task and dispatches only the task named by the grant', async (t) => {
  const p = customProject(t);
  assert.equal((await p.run(['grant', 'project-lead', '--only', 'T-LEAF', '--workers', '3'])).code, 0);
  const checked = await p.run(['schedule', '--check', '--json']);
  assert.equal(checked.code, 0, checked.out);
  const plan = JSON.parse(checked.out);
  assert.deepEqual(plan.launch.map(x => x.id), ['T-LEAF']);
  assert.deepEqual(plan.queued, []);
  assert.deepEqual(plan.held.find(x => x.id === 'T-HUB'), { id: 'T-HUB', reason: 'T-HUB is not among the tasks the grant names (--only: T-LEAF)' });
  const preview = await p.run(['schedule', '--check']);
  assert.match(preview.out, /launches limited to T-LEAF \(the grant's --only\)\n  launch T-LEAF/);
  assert.equal(p.dispatched(), '');

  const launched = await p.run(['schedule', '--stage', 'coordinate']);
  assert.equal(launched.code, 0, launched.out);
  assert.deepEqual(p.dispatched().trim().split('\n').map(line => line.split(' ').slice(0, 2)), [['dispatch', 'T-LEAF']]);
});

test('the coordinate host launches a named task and holds the others on its next tick', async (t) => {
  const p = customProject(t);
  assert.equal((await p.run(['grant', 'project-lead', '--only', 'T-LEAF'])).code, 0);
  for (let i = 0; i < 2; i++) {
    const tick = await p.run(['run', '--stage', 'coordinate', '--once', '--json']);
    assert.equal(tick.code, 0, tick.out);
  }
  assert.deepEqual(p.dispatched().trim().split('\n').map(line => line.split(' ')[1]), ['T-LEAF']);
});

test('schedule reports a grant naming no open task and dispatches nothing', async (t) => {
  const p = customProject(t);
  assert.equal((await p.run(['grant', 'project-lead', '--only', 'T-NOSUCH'])).code, 0);
  const preview = await p.run(['schedule', '--check']);
  assert.match(preview.out, /T-NOSUCH is not an open task/);
  const plan = JSON.parse((await p.run(['schedule', '--check', '--json'])).out);
  assert.deepEqual(plan.launch, []);
  assert.match(plan.held.find(x => x.id === 'T-NOSUCH').reason, /not an open task/);
  assert.equal((await p.run(['schedule', '--stage', 'coordinate'])).code, 0);
  assert.equal(p.dispatched(), '');
});

test('schedule uses the project provider unless the command overrides it', async (t) => {
  for (const args of [[], ['--provider', 'claude']]) {
    const p = customProject(t, { provider: 'codex' });
    assert.equal((await p.run(['grant', 'project-lead', '--workers', '1'])).code, 0);
    const launched = await p.run(['schedule', '--stage', 'coordinate', ...args]);
    assert.equal(launched.code, 0, launched.out);
    const expected = args.length ? 'claude' : 'codex';
    assert.ok(p.dispatched().startsWith(`dispatch T-HUB --headless --provider ${expected} `), p.dispatched());
  }
});

test('a --stage above the repository stage launches nothing', async (t) => {
  const p = customProject(t, { stage: 'observe' });
  let error = '';
  t.mock.method(process.stderr, 'write', (message) => { error += message; return true; });
  const schedule = () => p.run(['schedule', '--stage', 'coordinate']);
  assert.equal((await schedule()).code, 2, 'the ceiling also applies to an empty launch plan');
  assert.equal((await p.run(['grant', 'project-lead'])).code, 0);
  assert.ok(JSON.parse((await p.run(['schedule', '--check', '--json'])).out).launch.length);
  error = '';
  assert.equal((await schedule()).code, 2);
  assert.match(error, /exceeds the repository configuration ceiling.*morse\.stage: observe/);
  assert.equal(p.dispatched(), '');
});


test('the host reads a project backlog CLI again only after a change', async (t) => {
  const p = customProject(t);
  await p.run(['grant', 'project-lead', '--workers', '1']);
  const at = { main: p.main, dir: join(p.main, '.orbit', 'morse') };
  const { generation } = startHost(at.dir, { stage: 'coordinate', provider: 'claude', interval: 30 });
  let time = Date.now();
  const cache = hostBacklogCache({ now: () => time });
  const external = join(p.base, 'external-rows.json');
  const cli = join(p.main, 'scripts', 'backlog.sh');
  writeFileSync(cli, readFileSync(cli, 'utf8').replace('$store/rows.json', external));
  mkdirSync(join(p.store, 'nested'));
  writeFileSync(join(p.store, 'nested', 'change'), 'initial');
  execFileSync('git', ['-C', p.main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '--allow-empty', '-qm', 'initial HEAD'], { env: p.env });
  const setRows = id => writeFileSync(external, JSON.stringify([row(id)]));
  const calls = () => readFileSync(join(p.base, 'backlog-calls.log'), 'utf8').trim().split('\n');
  const hostTick = async () => {
    const inputs = await scheduleInputs(at, p.env, { cache }).catch(e => e);
    return tick(at.dir, { generation, project: p.main, stage: 'coordinate', wakeEnv: p.env,
      launch: () => {
        if (inputs instanceof Error) throw inputs;
        return launchNext(at.dir, { main: p.main, inputs, env: p.env, now: new Date(time) });
      }, now: () => new Date(time) });
  };
  const launched = () => p.dispatched().trim().split('\n').map(line => line.split(' ')[1]);
  setRows('T-FIRST');
  for (let i = 0; i < 5; i++) await hostTick();
  assert.deepEqual(launched(), ['T-FIRST']);
  assert.deepEqual(calls(), ['list --json', 'blockers --json']);

  setRows('T-FILE');
  writeFileSync(join(p.store, 'nested', 'change'), 'changed');
  await hostTick();
  assert.deepEqual(launched(), ['T-FIRST', 'T-FILE']);
  assert.equal(calls().length, 4);

  // Change the source outside the watched folder: HEAD and age must independently refresh it.
  setRows('T-HEAD');
  execFileSync('git', ['-C', p.main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '--allow-empty', '-qm', 'move HEAD'], { env: p.env });
  await hostTick();
  assert.deepEqual(launched(), ['T-FIRST', 'T-FILE', 'T-HEAD']);
  assert.equal(calls().length, 6);

  writeFileSync(external, JSON.stringify([row('T-AGE')]));
  time += BACKLOG_STALE_AFTER_MS - 1;
  await hostTick();
  assert.deepEqual(launched(), ['T-FIRST', 'T-FILE', 'T-HEAD']);
  assert.equal(calls().length, 6);
  time++;
  await hostTick();
  assert.deepEqual(launched(), ['T-FIRST', 'T-FILE', 'T-HEAD', 'T-AGE']);
  assert.equal(calls().length, 8);

  writeFileSync(external, JSON.stringify([row('T-RECOVERED')]));
  const failure = join(p.base, 'FAIL-BLOCKERS');
  writeFileSync(failure, '');
  time += BACKLOG_STALE_AFTER_MS;
  const failed = await hostTick();
  assert.match(JSON.stringify(failed), /launch-error.*blockers unavailable/);
  assert.deepEqual(launched(), ['T-FIRST', 'T-FILE', 'T-HEAD', 'T-AGE']);
  rmSync(failure); // No watched signal changes between failure and retry.
  await hostTick();
  assert.deepEqual(launched(), ['T-FIRST', 'T-FILE', 'T-HEAD', 'T-AGE', 'T-RECOVERED']);
  assert.equal(calls().length, 12);

  writeFileSync(external, JSON.stringify([row('T-FRESH')]));
  const fresh = await p.run(['schedule', '--check', '--json']);
  assert.equal(fresh.code, 0, fresh.out);
  assert.deepEqual(JSON.parse(fresh.out).launch.map(x => x.id), ['T-FRESH']);
  assert.equal(calls().length, 14, 'the one-shot command always reads fresh');
});


test('the run command owns one backlog cache across five ticks', async (t) => {
  const p = customProject(t);
  await p.run(['grant', 'project-lead', '--only', 'T-LEAF']);
  // Exercise the real command loop in a child, with a fixture terminal and a bounded lifetime.
  const script = `
    import { main } from ${JSON.stringify(new URL('../ops/morse.mjs', import.meta.url).href)};
    let ticks = 0;
    const code = await main(['run', '--stage', 'coordinate', '--interval', '0.1', '--json'], process.env, {
      tty: true,
      write: text => {
        process.stdout.write(text);
        if (++ticks === 5) process.kill(process.pid, 'SIGTERM');
      },
    });
    process.exitCode = code;
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: p.main, env: p.env, encoding: 'utf8', timeout: 20_000,
  });
  const ticks = out.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(ticks.length, 5);
  assert.deepEqual(p.dispatched().trim().split('\n').map(line => line.split(' ')[1]), ['T-LEAF']);
  assert.deepEqual(readFileSync(join(p.base, 'backlog-calls.log'), 'utf8').trim().split('\n'), ['list --json', 'blockers --json']);
});
