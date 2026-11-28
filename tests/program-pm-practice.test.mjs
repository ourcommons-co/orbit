// Pin the research's implementation claims to the code and task ledger it maps.
// Live links are reviewed research evidence, not network dependencies of the suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const note = read('docs/research/program-pm-practice.md');
const mapping = note.split('## Mapping\n')[1]?.split('## Frontier practice\n')[0];

test('program research has sourced rules and definitions with explicit evidence status', () => {
  for (const heading of ['Terms', 'Mapping', 'Frontier practice', 'Rules', 'Open']) {
    assert.ok(note.includes(`\n## ${heading}\n`), heading);
  }
  const urls = new Set(note.match(/https?:\/\/[^\s)>]+/g));
  assert.ok(urls.size >= 10, 'at least ten distinct sources');
  const rules = note.split('## Rules\n')[1].split('## Open\n')[0].match(/^\d+\. .+$/gm);
  assert.ok(rules.length > 0);
  for (const [index, rule] of rules.entries()) {
    assert.ok(rule.startsWith(`${index + 1}. `), 'stable numbered rules');
    assert.match(rule, /\[[^\]]+\]\(https?:\/\/[^)]+\)/, `source missing: ${rule}`);
    assert.match(rule, /verified basis|inferred policy/, 'separate evidence from policy');
  }
});

test('research mapping matches snapshot, stop, restart, handover and grant implementation', () => {
  // Greps paired with the implementation, as required for the docs task kind.
  const claims = [
    [/`plan_snapshot` at initialization/, 'chain/run.mjs', /plan_snapshot: plan/],
    [/reads that snapshot for run limits/, 'chain/run.mjs', /const plan = run\.plan_snapshot;/],
    [/`STOP` is checked at unit boundaries/, 'chain/run.mjs', /export function boundary[\s\S]*?if \(ctx\.stopFile \|\| ctx\.entries\.some\(e => e\.event === 'freeze'\)\) \{\s+return \{ action: 'stop', unit, reason: 'stop-file'/],
    [/--first-unit N/, 'chain/start.mjs', /args\.push\("--first-unit", String\(firstUnit\)\)/],
    [/handover carries state to a successor/, 'chain/run.mjs', /if \(terminal\?\.event === "handover-ready"\) return launch\(terminal\.next_unit\)/],
    [/standing grant/, 'chain/start.mjs', /standingGrantRecord\(\{ runId: target/],
    [/unit cap limits the count executed/, 'chain/run.mjs', /if \(ended\.length >= cap && \(ctx\.run\.smoke \|\| unitEntryFor\(ctx\.plan, next\)\)\) return stop\(capReason\(ctx\)\)/],
    [/budget \*\*per agent\*\*/, 'chain/run.mjs', /ctx\.plan\.limits\.budget_usd_per_agent/],
  ];
  for (const [claim, file, implementation] of claims) {
    assert.match(mapping, claim, `missing research claim for ${file}`);
    assert.match(read(file), implementation, `research claim no longer matches ${file}`);
  }
  const config = JSON.parse(read('.orbit/config.json'));
  assert.equal(config.chain.standingGrant.file, 'batches/STANDING-GRANT.md');
  assert.match(read(config.chain.standingGrant.file), /units of the run's plan only/);
  assert.match(mapping, /still proposed/);
  assert.match(mapping, /not existing\s+commands/);
});

test('every research task reference resolves to the corresponding backlog task', () => {
  const ids = new Set(note.match(/\b[A-Z]{2}-[A-Z0-9]{12}\b/g));
  assert.ok(ids.has('AR-MUW7E24G3OEG'));
  assert.ok(ids.has('EN-MUW7E3Y4R4D2'));
  assert.ok(ids.has('EN-MUW7DON3DVAS'));
  for (const id of ids) {
    const candidates = [`backlog/${id.toLowerCase()}.md`, `backlog/archive/${id.toLowerCase()}.md`]
      .filter(file => existsSync(new URL(`../${file}`, import.meta.url)));
    assert.equal(candidates.length, 1, `${id} must exist once, active or archived`);
    assert.match(read(candidates[0]), new RegExp(`^id: ${id}$`, 'm'));
  }
});
