// docs/MORSE.md against the code it describes: the stage table (lib/morse/host.mjs STAGES, lib/status.mjs STAGE_NEEDS),
// the observe stage's cost line (lib/morse/grant.mjs DEFAULT_LIMITS, the host's interval, the turn's timeout, the
// default model), the capability table (chain/harnesses.mjs MORSE_CAPABILITIES, lib/morse/capabilities.mjs
// probeCommand) and the Mirror and enrollment lines. Reads files and modules only; no model call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MORSE_CAPABILITIES } from '../chain/harnesses.mjs';
import { CAPABILITIES, probeCommand } from '../lib/morse/capabilities.mjs';
import { DEFAULT_LIMITS } from '../lib/morse/grant.mjs';
import { DEFAULT_INTERVAL, STAGES } from '../lib/morse/host.mjs';
import { TURN_TIMEOUT_MS } from '../lib/morse/reasoning.mjs';
import { DEFAULTS } from '../lib/morse/session.mjs';
import { ACTION_CLASSES } from '../lib/morse/contracts.mjs';
import { STAGE_NEEDS } from '../lib/status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const doc = readFileSync(join(ROOT, 'docs', 'MORSE.md'), 'utf8');
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const section = (heading) => {
  const start = doc.indexOf(`\n${heading}\n`);
  assert.ok(start >= 0, `docs/MORSE.md has ${heading}`);
  const next = doc.slice(start + heading.length + 2).search(/\n#{2,3} /);
  return next < 0 ? doc.slice(start) : doc.slice(start, start + heading.length + 2 + next);
};

test('morse doc: the capability table is the registry, row for row', () => {
  const body = section('## Harness capabilities');
  const table = body.split('\n').filter((l) => l.startsWith('| '));
  assert.deepEqual(cells(table[0]), ['Harness, mode', ...CAPABILITIES], 'the columns are the capabilities, in order');
  const want = Object.entries(MORSE_CAPABILITIES).flatMap(([harness, modes]) => Object.entries(modes).map(([mode, row]) => [`${harness} ${mode}`,
    ...CAPABILITIES.map((c) => !row[c] ? '' : row[c].status === 'qualified' ? 'qualified' : probeCommand(harness, mode, c) ? 'probe' : 'qualify')]));
  const rows = table.slice(2).map(line => cells(line).map(cell => cell.replace(/^\[([^\]]+)\]\(#[\w-]+\)$/, '$1')));
  assert.deepEqual(rows, want);
  for (const [harness, modes] of Object.entries(MORSE_CAPABILITIES)) for (const [mode, row] of Object.entries(modes)) for (const c of CAPABILITIES) {
    const command = row[c] && probeCommand(harness, mode, c);
    if (command) assert.ok(doc.includes(`orbit morse probe ${harness} `), `docs/MORSE.md names the probe for ${harness}: ${command}`);
  }
});

test('morse doc: the stage table names each stage, its probes and its grant actions', () => {
  const rows = section('### Stages').split('\n').filter((l) => /^\| `/.test(l)).map(cells);
  assert.deepEqual(rows.map((r) => r[0].match(/`(\w+)`/)[1]), [...STAGES]);
  const needs = Object.fromEntries(rows.map((r) => [r[0].match(/`(\w+)`/)[1], r[2]]));
  assert.match(needs.observe, /No probe/);
  for (const stage of STAGES) {
    const added = STAGE_NEEDS[stage].filter((c) => !STAGE_NEEDS[STAGES[STAGES.indexOf(stage) - 1]]?.includes(c));
    for (const c of added) {
      assert.match(needs[stage], new RegExp(`\`${c}\` probed`), `${stage} says ${c} must be probed`);
      for (const harness of ['claude', 'codex']) assert.ok(needs[stage].includes(`orbit morse probe ${harness} ${c}`), `${stage} names the ${harness} ${c} probe`);
    }
  }
  for (const action of ['answer-clarification', 'answer-decision', 'launch']) {
    assert.ok(ACTION_CLASSES.includes(action));
    assert.ok(Object.values(needs).some((n) => n.includes(`\`${action}\``)), `a stage names the grant's ${action}`);
  }
  assert.match(needs.transfer, /--transfer/);
  assert.match(needs.transfer, /orbit morse probe transfer/);
});

test('morse doc: the observe stage states its paid reasoning turn and the default limits', () => {
  const body = section('### Stages');
  const cost = body.slice(body.indexOf('The observe stage is not free.'));
  assert.match(cost, /paid reasoning turn/);
  assert.ok(cost.includes(`\`${DEFAULTS.model}\``), 'the default model');
  assert.ok(cost.includes(`${TURN_TIMEOUT_MS / 60000} minutes`), 'the turn timeout');
  assert.ok(cost.includes(`every ${DEFAULT_INTERVAL} seconds`), 'the host interval');
  assert.ok(cost.includes(`${DEFAULT_LIMITS.reasoning_attempts} attempts per question`), 'the attempts limit');
  assert.ok(cost.includes(`${DEFAULT_LIMITS.reasoning_turns_per_hour} reasoning turns an hour`), 'the hourly limit');
  assert.ok(cost.includes(`$${DEFAULT_LIMITS.usd_per_day} a day`), 'the daily dollar limit');
  assert.ok(doc.includes(`${DEFAULT_LIMITS.reasoning_turns_per_hour} shared reasoning\nturns/hour, with a $${DEFAULT_LIMITS.usd_per_day}/day`), 'Turning it on states the same defaults');
});

test('morse doc: no shipped path is called prospective, and enrollment is the operator\'s command', () => {
  assert.doesNotMatch(doc, /prospective/i);
  const mirror = section('### Mirror');
  assert.match(mirror, /does not\nenroll it|does not enroll it/);
  assert.match(mirror, /brief omits the Morse section/);
  assert.match(MORSE_CAPABILITIES.mirror.exec.discover.evidence, /record\.json/);
  assert.match(mirror, /orbit morse qualify/);
  const cli = readFileSync(join(ROOT, 'ops', 'morse.mjs'), 'utf8');
  const header = cli.slice(0, cli.indexOf('\nimport '));
  assert.ok(header.indexOf('orbit morse enroll') > header.indexOf("The operator's commands"), 'enroll is listed among the operator\'s commands');
  assert.doesNotMatch(header, /a launcher does this/);
  assert.match(cli, /const operatorVerbs = \[[^\]]*'enroll'/);
});
