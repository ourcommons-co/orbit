import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { resolveConfig, validate } from '../plugin/lib/config.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const orbit = resolve('bin/orbit');
const scheduleModule = resolve('ops/einstein_schedule.mjs');
function fixture(t, maxOpenProposals) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'einstein-schedule-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, "repo with 'quotes% &"), home = join(root, 'home'), bin = join(root, 'bin'), ideas = join(root, 'ideas');
  for (const dir of [main, home, bin]) mkdirSync(dir);
  spawnSync('git', ['init', '-q', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, chain: false, adapter: false, extra: { paths: { ideas, worktrees: join(root, 'wt') }, einstein: { ...(maxOpenProposals === undefined ? {} : { maxOpenProposals }) } } });
  const state = join(main, '.orbit', 'einstein');
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, CALLS: join(root, 'calls'), CRONTAB: join(root, 'crontab') }; // path-allow: git, bash and node run the scratch orbit command with stubbed schedulers
  for (const key of Object.keys(env)) if (key.startsWith('CHAIN_')) delete env[key];
  const script = (name, body) => writeFileSync(join(bin, name), `#!${process.execPath}\n${body}`, { mode: 0o755 });
  script('orbit', `console.log(JSON.stringify({block:process.env.BLOCK ? [{detail:'quota exhausted'}] : []})); process.exit(process.env.BLOCK ? 1 : 0);`);
  script('claude', `const fs=require('fs'), brief=process.argv.at(-1), dir=brief.match(/^Run folder: (.+)$/m)[1], id=brief.match(/^Run: (.+)$/m)[1]; fs.appendFileSync(process.env.CALLS,'agent\\n'); fs.writeFileSync(dir+'/PROPOSALS.md','---\\nrun: '+id+'\\nlenses: [hotspots]\\n---\\n## Scan\\nChecked.\\n## Problems\\nNo recommendations\\n## Refutations\\nNone.\\n## Socrates\\nReviewed.\\n'); console.log(JSON.stringify({subtype:'success',total_cost_usd:0.1}));`);
  script('launchctl', `const fs=require('fs'), a=process.argv.slice(2); fs.appendFileSync(process.env.CALLS,JSON.stringify(a)+'\\n'); if(process.env.SCHEDULER_FAIL) process.exit(7); if(a[0]==='print') process.exit(fs.existsSync(process.env.CALLS+'.loaded') ? 0 : 1); if(a[0]==='bootstrap') fs.writeFileSync(process.env.CALLS+'.loaded','1'); if(a[0]==='bootout') fs.rmSync(process.env.CALLS+'.loaded',{force:true});`);
  // clock-allow: CRON_DELAY holds crontab -l so two schedulers' read-modify-write windows overlap; the lock serialises them
  script('crontab', `const fs=require('fs'), a=process.argv.slice(2); fs.appendFileSync(process.env.CALLS,JSON.stringify(a)+'\\n'); if(process.env.SCHEDULER_FAIL) { console.error('permission denied'); process.exit(7); } if(a[0]==='-l') { if(!fs.existsSync(process.env.CRONTAB)) { console.error('no crontab for fixture'); process.exit(1); } const value=fs.readFileSync(process.env.CRONTAB); if(process.env.CRON_DELAY) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500); process.stdout.write(value); } else fs.writeFileSync(process.env.CRONTAB,fs.readFileSync(0));`);
  // Make this executing copy the installed copy in the fixture, without any override.
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${resolve('.')}"\n# <<< orbit <<<\n`);
  const run = (args = [], extra = {}) => spawnExited(orbit, ['einstein', 'run', ...args], { cwd: main, env: { ...env, ...extra }, encoding: 'utf8', timeout: 10000 });
  const schedule = (platform, args, extra = {}) => spawnExited(process.execPath, ['--input-type=module', '-e', `const {scheduleMain}=await import(${JSON.stringify(scheduleModule)}); process.exitCode=await scheduleMain(JSON.parse(process.env.SCHEDULE_ARGS), {platform:process.env.SCHEDULE_PLATFORM});`], { cwd: main, env: { ...env, SCHEDULE_ARGS: JSON.stringify(args), SCHEDULE_PLATFORM: platform, ...extra }, encoding: 'utf8', timeout: 10000 });
  const save = (name, value) => { mkdirSync(state, { recursive: true }); writeFileSync(join(state, name), typeof value === 'string' ? value : JSON.stringify(value)); };
  const cadence = value => save('schedule.json', { cadence: value });
  const rows = () => readFileSync(join(state, 'runs.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  return { root, main, home, env, state, ideas, run, schedule, save, cadence, rows };
}

for (const platform of ['darwin', 'linux']) test(`${platform}: preview, daily, weekly, repeat and off preserve other jobs`, t => {
  const f = fixture(t); writeFileSync(f.env.CRONTAB, 'MAILTO=fixture\n0 1 * * * echo keep\n');
  const before = readdirSync(f.root, { recursive: true });
  let r = f.schedule(platform, ['daily', '--check']); assert.equal(r.status, 0, r.stderr);
  const preview = JSON.parse(r.stdout); assert.match(preview.content, /einstein/); assert.match(preview.content, /--scheduled/);
  assert.deepEqual(readdirSync(f.root, { recursive: true }), before); assert.ok(!existsSync(f.env.CALLS));
  r = f.schedule(platform, ['daily']); assert.equal(r.status, 0, r.stderr);
  let result = JSON.parse(r.stdout); assert.equal(JSON.parse(readFileSync(join(f.state, 'schedule.json'))).cadence, 'daily');
  if (platform === 'darwin') {
    const plist = readFileSync(result.file, 'utf8'); assert.match(plist, /<integer>86400<\/integer>/); assert.match(plist, /ProgramArguments/); assert.match(plist, /&amp;/);
    assert.ok(existsSync(f.env.CALLS+'.loaded'));
  } else { assert.match(readFileSync(f.env.CRONTAB, 'utf8'), /echo keep/); assert.match(readFileSync(f.env.CRONTAB, 'utf8'), /\\%/); }
  r = f.schedule(platform, ['weekly']); assert.equal(r.status, 0, r.stderr);
  r = f.schedule(platform, ['weekly']); assert.equal(r.status, 0, r.stderr);
  result = JSON.parse(r.stdout);
  if (platform === 'darwin') assert.match(readFileSync(result.file, 'utf8'), /<integer>604800<\/integer>/);
  else assert.equal(readFileSync(f.env.CRONTAB, 'utf8').split('\n').filter(l => l.includes('# orbit-einstein:')).length, 1);
  r = f.schedule(platform, ['off', '--check']); assert.equal(r.status, 0, r.stderr); assert.ok(existsSync(join(f.state, 'schedule.json')));
  r = f.schedule(platform, ['off']); assert.equal(r.status, 0, r.stderr);
  assert.ok(!existsSync(join(f.state, 'schedule.json')));
  if (platform === 'darwin') { assert.ok(!existsSync(result.file)); assert.ok(!existsSync(f.env.CALLS+'.loaded')); }
  else assert.equal(readFileSync(f.env.CRONTAB, 'utf8'), 'MAILTO=fixture\n0 1 * * * echo keep\n');
  assert.equal(f.schedule(platform, ['off']).status, 0);
});

test('real CLI dispatches schedule and refuses a dev copy before any writes', t => {
  const f = fixture(t);
  const r = spawnExited(orbit, ['einstein', 'schedule', 'daily', '--check'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  writeFileSync(join(f.home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${f.main}"\n# <<< orbit <<<\n`);
  const before = readdirSync(f.root, { recursive: true });
  const refused = f.schedule('linux', ['daily']); assert.equal(refused.status, 1); assert.match(refused.stderr, /not the Orbit|dev copy/);
  assert.deepEqual(readdirSync(f.root, { recursive: true }), before);
  assert.equal(f.schedule('linux', ['daily', '--check']).status, 0);
});

for (const platform of ['darwin', 'linux']) test(`${platform}: scheduler errors fail without recording a successful cadence`, t => {
  const f = fixture(t); const r = f.schedule(platform, ['daily'], { SCHEDULER_FAIL: '1' });
  assert.equal(r.status, 1); assert.ok(!existsSync(join(f.state, 'schedule.json')));
});

function proposals(f, run, count) {
  const dir = join(f.ideas, 'einstein', run); mkdirSync(dir, { recursive: true });
  const records = Array.from({ length: count }, (_, i) => `- id: P${i+1}\n  title: Problem\n  lens: hotspots\n  family: testing\n  statement: Evidence\n  hypothesis: Cause\n  test_result: Confirmed\n  impact: Small\n  confidence: High\n  rank: ${i+1}\n  solutions: []\n  verdict: "solution unknown: investigate"`).join('\n');
  writeFileSync(join(dir, 'PROPOSALS.md'), `---\nrun: ${run}\nlenses: [hotspots]\n---\n## Scan\nChecked.\n## Problems\n\x60\x60\x60yaml\n${records}\n\x60\x60\x60\n## Refutations\nNone.\n## Socrates\nReviewed.\n`);
}
for (const reason of ['headroom', 'live', 'interval', 'backpressure', 'off']) test(`scheduled run records ${reason} skip without launching`, t => {
  const f = fixture(t); f.cadence('daily'); let extra = {};
  if (reason === 'headroom') extra.BLOCK = '1';
  if (reason === 'live') mkdirSync(join(f.state, 'live.lock'));
  if (reason === 'interval') f.save('runs.jsonl', JSON.stringify({ started: new Date().toISOString(), outcome: 'none' })+'\n');
  if (reason === 'backpressure') proposals(f, 'old', 10);
  if (reason === 'off') rmSync(join(f.state, 'schedule.json'));
  const r = f.run(['--scheduled'], extra); assert.equal(r.status, 1, r.stderr);
  const row = f.rows().at(-1); assert.equal(row.outcome, 'skipped');
  assert.match(row.reason, { headroom: /quota/, live: /live/, interval: /interval/, backpressure: /unqualified/, off: /off|disabled/ }[reason]);
  assert.ok(!existsSync(f.env.CALLS));
});

test('on-demand ignores interval and backpressure; skipped attempts do not reset cadence', t => {
  const f = fixture(t); f.cadence('daily'); proposals(f, 'old', 10);
  f.save('runs.jsonl', JSON.stringify({ started: new Date().toISOString(), outcome: 'none' })+'\n');
  assert.equal(f.run().status, 0); assert.equal(f.rows().at(-1).outcome, 'none');
  rmSync(join(f.ideas, 'einstein', 'old'), { recursive: true }); rmSync(f.env.CALLS);
  f.save('runs.jsonl', [ { started: new Date(Date.now()-86400001).toISOString(), outcome: 'none' }, { started: new Date().toISOString(), outcome: 'skipped' } ].map(JSON.stringify).join('\n')+'\n');
  const r = f.run(['--scheduled']); assert.equal(r.status, 0, r.stderr); assert.equal(f.rows().at(-1).outcome, 'none');
});

test('weekly cadence, custom backpressure and qualified proposal IDs are respected', t => {
  const f = fixture(t, 2); f.cadence('weekly');
  f.save('runs.jsonl', JSON.stringify({ started: new Date(Date.now()-2*86400000).toISOString(), outcome: 'none' })+'\n');
  assert.equal(f.run(['--scheduled']).status, 1); assert.match(f.rows().at(-1).reason, /interval/);
  f.save('runs.jsonl', ''); proposals(f, 'one', 2); proposals(f, 'two', 1);
  assert.equal(f.run(['--scheduled']).status, 1); assert.match(f.rows().at(-1).reason, /3 unqualified/);
  f.save('qualified.json', [{ run: 'one', proposal: 'P1', task: 'T1' }, { run: 'one', proposal: 'P2', task: 'T2' }]);
  const r = f.run(['--scheduled']); assert.equal(r.status, 0, r.stderr);
});

test('malformed qualification state fails closed before launching', t => {
  const f = fixture(t); f.cadence('daily'); proposals(f, 'old', 1);
  f.save('qualified.json', {}); assert.equal(f.run(['--scheduled']).status, 1); assert.equal(f.rows().at(-1).outcome, 'failed');
  assert.ok(!existsSync(f.env.CALLS));
});

test('maxOpenProposals defaults to 10 and rejects nonpositive/noninteger values', () => {
  const base = { orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] } };
  assert.equal(resolveConfig(base, '/repo').einstein.maxOpenProposals, 10);
  for (const value of [0, -1, 1.5, '10', null]) assert.ok(validate({ ...base, einstein: { maxOpenProposals: value } }).some(e => e.startsWith('einstein.maxOpenProposals')));
});

test('the cron command executes with quoted paths and its captured project environment', t => {
  const f = fixture(t); const enabled = f.schedule('linux', ['daily']); assert.equal(enabled.status, 0, enabled.stderr);
  const line = readFileSync(f.env.CRONTAB, 'utf8').trim();
  // Model cron's percent unescaping before passing the command to its shell.
  const command = line.replace(/^(?:\S+\s+){5}/, '').replace(/\\%/g, '%');
  const r = spawnExited('/bin/sh', ['-c', command], { cwd: f.home, env: { HOME: f.home, PATH: '/usr/bin:/bin', CALLS: f.env.CALLS }, encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 0, r.stderr); assert.equal(f.rows().at(-1).outcome, 'none');
  assert.equal(f.rows().length, 1);
});

for (const platform of ['darwin', 'linux']) test(`${platform}: unwritable cadence does not leave a scheduler installed`, t => {
  const f = fixture(t); mkdirSync(join(f.state, 'schedule.json'), { recursive: true });
  const r = f.schedule(platform, ['daily']); assert.equal(r.status, 1);
  if (platform === 'linux') assert.ok(!existsSync(f.env.CRONTAB));
  else {
    assert.ok(!existsSync(f.env.CALLS+'.loaded'));
    const agents = join(f.home, 'Library', 'LaunchAgents');
    assert.ok(!existsSync(agents) || readdirSync(agents).length === 0);
  }
});

test('concurrent Linux projects preserve both entries in the shared user crontab', async t => {
  const a = fixture(t), b = fixture(t); writeFileSync(a.env.CRONTAB, '0 1 * * * echo keep\n');
  const start = f => new Promise(resolveTurn => {
    const code = `const {scheduleMain}=await import(${JSON.stringify(scheduleModule)}); process.exitCode=await scheduleMain(['daily'],{platform:'linux'});`;
    const child = spawn(process.execPath, ['--input-type=module','-e',code], { cwd: f.main, env: { ...f.env, HOME:a.home, CRONTAB:a.env.CRONTAB, CALLS:a.env.CALLS, CRON_DELAY:'1' }, stdio:['ignore','pipe','pipe'] });
    let stderr=''; child.stderr.on('data',d=>stderr+=d); child.on('close',status=>resolveTurn({status,stderr}));
  });
  const results = await Promise.all([start(a),start(b)]);
  for (const r of results) assert.equal(r.status,0,r.stderr);
  const lines = readFileSync(a.env.CRONTAB,'utf8').split('\n').filter(l=>l.includes('# orbit-einstein:'));
  assert.equal(lines.length,2); assert.notEqual(lines[0],lines[1]);
  assert.match(readFileSync(a.env.CRONTAB,'utf8'),/echo keep/);
});

test('repeating an unchanged loaded macOS schedule does not restart its job', t => {
  const f = fixture(t); assert.equal(f.schedule('darwin', ['daily']).status, 0);
  writeFileSync(f.env.CALLS, ''); const r = f.schedule('darwin', ['daily']); assert.equal(r.status, 0, r.stderr);
  const calls = readFileSync(f.env.CALLS, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(!calls.some(a => ['bootout','bootstrap'].includes(a[0])));
});


for (const limit of [2, 3]) test(`due mixed-pool schedule counts invalid runs as items at threshold ${limit}`, t => {
  const f = fixture(t, limit); f.cadence('daily');
  proposals(f, 'healthy', 4); proposals(f, 'broken', 1);
  const badNote = join(f.ideas, 'einstein', 'broken', 'PROPOSALS.md');
  writeFileSync(badNote, 'malformed');
  f.save('qualified.json', [{ run: 'healthy', proposal: 'P1', task: 'T1' }]);
  f.save('verdicts.json', [{ run: 'healthy', proposal: 'P2', verdict: 'parked', reason: 'later' }, { run: 'healthy', proposal: 'P3', verdict: 'rejected', reason: 'duplicate' }]);
  const result = f.run(['--scheduled']);
  assert.equal(result.status, limit === 2 ? 1 : 0, result.stderr);
  const row = f.rows().at(-1);
  assert.equal(row.outcome, limit === 2 ? 'skipped' : 'none');
  if (limit === 2) {
    assert.match(row.reason, /2 backpressure items/);
    assert.match(row.reason, /1 unqualified proposal.*1 invalid run/);
    assert.match(row.reason, /limit 2/);
    assert.ok(!existsSync(f.env.CALLS));
  } else assert.equal(readFileSync(f.env.CALLS, 'utf8'), 'agent\n');
  assert.equal(readFileSync(badNote, 'utf8'), 'malformed');
});
