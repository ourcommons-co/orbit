// docs/PROGRAM.md is the program layer's design specification (DO-MUW8WRA5FLE3). It is a docs deliverable: every
// Orbit path, command, event name, field, code and threshold it cites must exist on the base branch as written, or
// be named in a design task it cites, so the spec and the code it is built over cannot drift apart. Each claim here
// is a grep of the spec paired with a grep of the code or ledger it describes.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { EVENTS } from '../chain/run.mjs';
import { ORBIT_STOP_CODES } from '../chain/plan-check.mjs';
import { DEFAULT_THRESHOLDS } from '../chain/headroom.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const messageTask = ['backlog/nf-muw7e3by1o7q.md', 'backlog/archive/nf-muw7e3by1o7q.md'].find(p => existsSync(new URL(`../${p}`, import.meta.url)));
const briefTask = ['backlog/nf-muw7e2q7rx8y.md', 'backlog/archive/nf-muw7e2q7rx8y.md'].find(p => existsSync(new URL(`../${p}`, import.meta.url)));
const dryTask = ['backlog/ch-muw7e55c9gj5.md', 'backlog/archive/ch-muw7e55c9gj5.md'].find(p => existsSync(new URL(`../${p}`, import.meta.url)));
const spec = read('docs/PROGRAM.md');
const section = (from, to) => spec.split(`\n## ${from}`)[1]?.split(`\n## ${to}`)[0] ?? '';

test('boundary runtime documents settled open planning tabs, exclusive leases and bounded worktree waits', () => {
  for (const text of [section('Runtime available in this change', '1. What a project supplies'), section('8. The program brief', '9. Authorisation')]) {
    for (const field of ['planning_settled', 'program-<id>-boundary', 'worktree_wait', 'boundary-ended']) assert.ok(text.includes(field), field);
    assert.match(text, /eight/); assert.match(text, /program wake/);
  }
  assert.match(spec, /does not have to close the planning tab/);
  assert.match(spec, /Exit 3 records no release/);
});

test('the spec is a specification, not a skeleton, and is written from every input', () => {
  assert.match(spec, /^\*\*Status: the specification/m);
  assert.doesNotMatch(spec, /\[fill:/, 'no marker left');
  assert.match(spec, /^## Baseline$/m);
  assert.match(spec, /^## Decisions$/m);
  for (const input of ['program-brainstorm.md', 'program-report-team-practices.md', 'program-report-resource-limits.md',
    'program-pm-practice.md', 'program-transports.md', 'program-caching.md', 'resume-finished-session.md']) {
    assert.ok(spec.includes(`docs/research/${input}`), `cites ${input} by path`);
    assert.ok(existsSync(new URL(`../docs/research/${input}`, import.meta.url)), `${input} exists`);
  }
  const baseline = section('Baseline', '1. What a project supplies');
  for (const pr of [54, 55, 56, 58, 59, 60, 62, 63, 67, 69, 71, 73]) assert.ok(baseline.includes(`#${pr} `), `Baseline lists #${pr}`);
  // Every row of Decisions has a status; each departure from a task body names the task whose file was corrected.
  const rows = section('Decisions', '\u0000').split('\n').filter(l => /^\| /.test(l)).slice(2);
  assert.ok(rows.length >= 30);
  for (const row of rows) assert.match(row, /\| (settled|open for the operator)/, row);
  for (const row of rows.filter(r => r.includes('**departs from**'))) {
    const task = /\*\*departs from\*\* ([A-Z]{2}-[A-Z0-9]{12})/.exec(row)?.[1];
    assert.ok(task, row);
    assert.ok(['backlog', 'backlog/archive'].some(dir => existsSync(new URL(`../${dir}/${task.toLowerCase()}.md`, import.meta.url))), `${task} has its design record, open or archived`);
  }
});

test('the run-log names the spec relies on are the ones chain/run.mjs enforces', () => {
  const state = section('4. Program state and the event contract', '5. The decisions');
  for (const field of ['usage', 'cost_usd', 'throttled', 'routed', 'found', 'minted', 'pr']) {
    assert.ok(state.includes(`\`unit-end.${field}\``), `cites unit-end.${field}`);
    assert.ok(field in EVENTS['unit-end'].required || field in EVENTS['unit-end'].optional, `unit-end has ${field}`);
  }
  for (const field of ['cost_usd', 'usage', 'units_done', 'stop_reason']) {
    assert.ok(state.includes(`\`summary.${field}\``));
    assert.ok(field in EVENTS.summary.required || field in EVENTS.summary.optional, `summary has ${field}`);
  }
  assert.ok(state.includes('`task-minted`') && EVENTS['task-minted']);
  for (const name of ['question', 'answer', 'freeze', 'decision']) {
    assert.ok(state.includes(`\`${name}\``));
    assert.ok(EVENTS[name], `${name} is enforced by the run writer`);
  }
  assert.match(read(messageTask), /`agent_session_id`, `fork_session_id` and `cost_usd`/);
  assert.match(read('chain/run.mjs'), /export function usageTotals/);
  assert.match(read('chain/run.mjs'), /export function runIsLive/);
  assert.match(read('chain/usage-limit.mjs'), /HOLD/);
  assert.match(read('docs/BATCH.md'), /`HOLD` \| `run\.mjs next`/);
});

test('the playbook table has a row for every pre-flight code and stop code as they stand', () => {
  const playbook = section('10. Health playbook', '11. Cost, budget, metrics and caching');
  const readyCodes = [...new Set([...read('chain/ready.mjs').matchAll(/\b[BW]\("([a-z-]+)"/g)].map(m => m[1]))];
  const headroomCodes = [...new Set([...read('chain/headroom.mjs').matchAll(/\b[BW]\("([a-z-]+)"/g)].map(m => m[1]))];
  assert.ok(readyCodes.length >= 14 && headroomCodes.length >= 7, 'the code lists were read');
  const startCodes = [...new Set([...read('chain/start.mjs').matchAll(/\bleft\("([a-z-]+)"|stop\("([a-z-]+)"/g)].map(m => m[1] || m[2]))];
  assert.ok(startCodes.includes('main-diverged') && startCodes.includes('yolo-limits'), 'start.mjs codes were read');
  for (const code of [...readyCodes, ...headroomCodes, ...startCodes.filter(c => !['block', 'drops-declined', 'init-failed'].includes(c)), 'in-plan-dependency', 'playbook-unknown', '<kind>-lock'])
    assert.ok(playbook.includes(`\`${code}\``), `playbook row for ${code}`);
  assert.match(read('chain/ready.mjs'), /W\(`\$\{l\.kind\}-lock`/);
  for (const code of ORBIT_STOP_CODES) assert.ok(playbook.includes(`\`${code}\``), `playbook row for stop code ${code}`);
  assert.match(read('chain/ready.mjs'), /code: "in-plan-dependency"/);
  assert.match(read('chain/start.mjs'), /stop\("yolo-limits"/);
  // The task that builds the table names the same code sets.
  const task = read(['backlog/nf-muw7e4jrxvqt.md', 'backlog/archive/nf-muw7e4jrxvqt.md'].find(p => existsSync(new URL(`../${p}`, import.meta.url))));
  for (const code of ['plan-invalid', 'plan-not-landed', 'open-prs-incomplete', 'in-plan-dependency', 'headroom-*', 'yolo-limits', 'main-diverged', '<kind>-lock'])
    assert.ok(task.includes(code), `NF-MUW7E4JRXVQT names ${code}`);
  assert.match(task, /the playbook itself removes nothing/);
});

test('admission cites the headroom thresholds and codes the sensor actually has', () => {
  const admission = section('6. Admission and lanes', '7. The message protocol');
  assert.match(admission, /under 80 percent/); assert.equal(DEFAULT_THRESHOLDS.claudeWarnPct, 80);
  assert.match(admission, /CPU idle over 10 percent/); assert.equal(DEFAULT_THRESHOLDS.cpuIdleWarnPct, 10);
  assert.match(admission, /GitHub pool\s+over 20 percent/); assert.equal(DEFAULT_THRESHOLDS.githubWarnPct, 20);
  assert.match(admission, /queued-plus-running\s+CI under 4/); assert.equal(DEFAULT_THRESHOLDS.ciWarnRuns, 4);
  assert.match(admission, /`judgeHeadroom\(readings, thresholdsFrom\(chain\.headroom\)\)`/);
  const headroom = read('chain/headroom.mjs');
  assert.match(headroom, /export function judgeHeadroom/); assert.match(headroom, /export const thresholdsFrom/);
  assert.match(headroom, /W\("headroom-unknown"/);
  assert.match(read('docs/CONFIG.md'), /`chain\.headroom`/);
});

test('the protocol and brief sections cite landed commands, flags and classes as written', () => {
  const protocol = section('7. The message protocol', '8. The program brief');
  assert.match(protocol, /`pidAlive` in chain\/run\.mjs/); assert.match(read('chain/run.mjs'), /export function pidAlive/);
  assert.match(protocol, /--fork-session --session-id <fork id>/);
  assert.match(read('docs/research/resume-finished-session.md'), /`--session-id` with `--fork-session` lets the caller choose the fork's id/);
  assert.match(protocol, /`withLock`/); assert.match(read('plugin/lib/state.mjs'), /export function withLock/);
  const brief = section('8. The program brief', '9. Authorisation');
  assert.match(brief, /orbit chain start <plan> <run-id> --yes-drops\s+--first-unit N --program <id>/);
  assert.doesNotMatch(spec, /start --budget-usd/, 'the budget is not clamped: the minimum launch allowance gates the start instead');
  assert.match(spec, /`limits\.supervisor_usd`/); assert.match(spec, /`limits\.boundary_usd`/);
  assert.match(read('backlog/archive/ar-muw7e24g3oeg.md'), /`supervisor_usd` above 0, `boundary_usd`/);
  const grantTask = ['backlog/en-muw7e3y4r4d2.md', 'backlog/archive/en-muw7e3y4r4d2.md'].find(p => existsSync(new URL(`../${p}`, import.meta.url)));
  assert.match(read(grantTask), /exactly, atMost, atLeast/);
  assert.match(read('plugin/lib/config.mjs'), /\["exactly", "atMost"\]/, 'the standing grant keeps two operators');
  assert.match(read('plugin/lib/config.mjs'), /\["exactly", "atMost", "atLeast"\]/, 'the program grant includes atLeast');
  assert.match(read(briefTask), /program settle/);
  assert.match(read(messageTask), /`outcome`/);
  assert.match(read('chain/start.mjs'), /return \{ fired: true, runId: target, smoke: useSmoke, tab \}/, 'start returns fired whether or not the tab opened, as the Baseline says');
  assert.match(spec, /forty tries of twenty-five\s+milliseconds/); assert.match(read('plugin/lib/state.mjs'), /retries = 40, delayMs = 25/);
  assert.match(spec, /its one-second sleep comes after the release/); assert.match(read('chain/launch-agent.sh'), /seq 1 300\); do \[ -e "\$0" \] \|\| exec/);
  assert.match(spec, /_main_sync/); assert.match(read('ops/agents.zsh'), /^_main_sync\(\) \{/m);
  assert.match(spec, /`decide`[\s\S]{0,400}returns `end` with a logged `stop`'s reason and unit, nothing else/);
  assert.match(read('chain/run.mjs'), /if \(terminal\?\.event === "stop"\) return \{ action: "end", reason: terminal\.reason, unit: terminal\.unit \};/);
  assert.match(read('chain/start.mjs'), /\[--first-unit N\] \[--yes-drops\]/);
  assert.match(brief, /backlog_cli\.mjs route <id> product --detail "<why>"/);
  const cli = read('ops/backlog_cli.mjs');
  assert.match(cli, /route <id> <class> --detail <why>/);
  for (const cls of ['product', 'ops', 'irreversible']) assert.ok(brief.includes(cls) && cli.includes(cls));
  assert.match(brief, /`kind --untagged`/); assert.match(cli, /kind --untagged/);
  assert.match(brief, /`map --json`/); assert.match(cli, /map \[--json\|--mermaid\]/);
  for (const name of ['chain/briefs/PROGRAM.md', 'chain/program_brief.mjs', 'chain/dry-program.mjs'])
    assert.match(read(briefTask), new RegExp(name.replace(/[./]/g, '\\$&')), `${name} is named in NF-MUW7E2Q7RX8Y`);
  assert.match(read('backlog/archive/ar-muw7e24g3oeg.md'), /section 3 holds the worked example/);
  assert.match(read('backlog/archive/ar-muw7e24g3oeg.md'), /`ask_usd_per_question` above 0/);
  assert.match(read(dryTask), /CHAIN_DRY_PROGRAM_FAULT/);
  assert.match(read(dryTask), /CHAIN_DRY_PROGRAM_READINGS/);
});

test('the worked example uses the fixture project as it stands', () => {
  const example = section('3. The program file', '4. Program state');
  const fixture = JSON.parse(read('tests/fixtures/project/.orbit/config.json'));
  assert.equal(fixture.chain.plans, 'plans');
  assert.match(example, /plan: plans\/two-unit\/PLAN\.md/);
  assert.ok(existsSync(new URL('../tests/fixtures/project/plans/two-unit/PLAN.md', import.meta.url)));
  assert.match(read('tests/fixtures/project/plans/two-unit/PLAN.md'), /batch: dry-run-fixture/);
  assert.match(example, /`gh pr diff <pr> --name-only`/);
});
