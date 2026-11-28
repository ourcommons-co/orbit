// The schema measurement of the memory outcome trial (RS-MWYZRQ13MSTU; docs/research/project-memory-outcome/
// schema-measurement.md). The record holds under its verifier, the verifier refuses what the task forbids (a key
// outside the schema, a long string, counts the rows do not give), the builder derives a record from study files
// without carrying lesson names, and the note's numbers are the record's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FIELDS, SCHEMA, build, countLessons, verify } from '../docs/research/project-memory-outcome/schema-measurement.mjs';

const dir = 'docs/research/project-memory-outcome';
const script = join(dir, 'schema-measurement.mjs');
const recordFile = join(dir, 'schema-measurement.json');
const record = () => JSON.parse(readFileSync(recordFile, 'utf8'));
const note = readFileSync(join(dir, 'schema-measurement.md'), 'utf8');

test('the committed record holds under its verifier, by library and by command', () => {
  assert.deepEqual(verify(record()), []);
  const out = execFileSync(process.execPath, [script, '--verify', recordFile], { encoding: 'utf8' });
  assert.match(out, /^schema-measurement: 40 lessons \(27 indexed, 13 orphans\)/);
});

test('the verifier refuses a key outside the schema, wherever it is put', () => {
  const r = record();
  r.lessons[0].name = 'a-lesson-name';
  assert.ok(verify(r).some((e) => e.includes('lessons[0].name: key outside the schema')));
  const r2 = record();
  r2.excerpt = 'text';
  assert.ok(verify(r2).some((e) => e.includes('$.excerpt: key outside the schema')));
});

test('the verifier refuses a string over 200 characters', () => {
  const r = record();
  r.limits.push('x'.repeat(201));
  assert.ok(verify(r).some((e) => /limits\[\d+\]: string of 201 characters/.test(e)));
  const r2 = record();
  r2.limits.push('y'.repeat(200));
  assert.deepEqual(verify(r2), []);
});

test('the verifier re-derives the counts, the population, the sample and the minutes from the rows', () => {
  const r = record();
  r.counts.fields.applies_paths += 1;
  assert.ok(verify(r).some((e) => e === 'counts differ from what the lesson rows give'));
  const r2 = record();
  r2.population.orphans += 1;
  assert.ok(verify(r2).some((e) => e.startsWith('population.orphans is')));
  const r3 = record();
  r3.sample.lessons[0].sha256 = 'f'.repeat(64);
  assert.ok(verify(r3).some((e) => e.includes('is not a lesson of the record')));
  const r4 = record();
  r4.sample.all_fields_agree += 1;
  assert.ok(verify(r4).some((e) => e.startsWith('sample.all_fields_agree is')));
  const r5 = record();
  r5.cost.proposal_minutes += 1;
  assert.ok(verify(r5).some((e) => e.startsWith('cost.proposal_minutes is')));
  const r6 = record();
  r6.lessons[0].status = 'retired';            // the status counts move with the rows
  assert.ok(verify(r6).some((e) => e === 'counts differ from what the lesson rows give'));
  r6.counts = countLessons(r6.lessons);
  assert.deepEqual(verify(r6), []);
});

test('a scoped lesson needs applies.paths or applies.kinds, and a value implies its flag', () => {
  const r = record();
  const scoped = r.lessons.find((l) => l.load === 'scoped');
  scoped.proposed.applies_paths = false;
  scoped.proposed.applies_kinds = false;
  r.counts = countLessons(r.lessons);
  assert.ok(verify(r).some((e) => e.includes('scoped with neither applies.paths nor applies.kinds')));
  const r2 = record();
  r2.lessons[0].proposed.load = false;
  r2.counts = countLessons(r2.lessons);
  assert.ok(verify(r2).some((e) => e.includes('load has a value but proposed.load is false')));
});

test('the record names lessons by sha256 only', () => {
  const text = readFileSync(recordFile, 'utf8');
  assert.doesNotMatch(text, /[a-z0-9]+(-[a-z0-9]+)+\.md/, 'no topic file name');
  assert.doesNotMatch(text, /"(hook|name|file|reason|paths|kinds)":/, 'no field that would carry a hook, a name or a path');
  for (const l of record().lessons) assert.match(l.sha256, /^[0-9a-f]{64}$/);
});

test('the builder derives a record from the private study files and carries no lesson name', () => {
  const study = mkdtempSync(join(tmpdir(), 'schema-study-'));
  mkdirSync(study, { recursive: true });
  const a = 'a'.repeat(64), b = 'b'.repeat(64), swap = '1'.repeat(40), head = '2'.repeat(40);
  writeFileSync(join(study, 'schema-population.txt'), `indexed first-lesson.md ${swap} ${a}\norphan second-lesson.md ${head} ${b}\n`);
  writeFileSync(join(study, 'schema-proposals.json'), JSON.stringify({ lessons: [
    { file: 'first-lesson.md', when: 'before x', hook_place_or_symptom: true, applies_paths: ['tests/**'], applies_kinds: null, load: 'scoped', verified: '2026-11-20', supersedes: ['second-lesson'], status: 'active' },
    { file: 'second-lesson.md', when: 'when y', hook_place_or_symptom: false, applies_paths: null, applies_kinds: null, load: 'judged', verified: null, supersedes: [], status: 'superseded' },
  ] }));
  writeFileSync(join(study, 'schema-handcheck.json'), JSON.stringify({ rule: 'both', checked: '2026-11-27', lessons: [
    { file: 'second-lesson.md', agree: Object.fromEntries(FIELDS.map((f) => [f, f !== 'load'])) },
  ] }));
  writeFileSync(join(study, 'schema-proposal-start.txt'), '2026-11-27T10:00:00Z\n');
  writeFileSync(join(study, 'schema-proposal-end.txt'), '2026-11-27T10:03:30Z\n');
  writeFileSync(join(study, 'schema-record-meta.json'), JSON.stringify({
    task: 'RS-MWYZRQ13MSTU', inspected: '2026-11-27', repository_head: '3'.repeat(40), memory_head: head, swap,
    proposer: 'a test', amendments: [], limits: ['one'],
  }));
  const r = build(study);
  assert.equal(r.schema, SCHEMA);
  assert.deepEqual(verify(r), []);
  assert.deepEqual(r.population, { indexed: 1, orphans: 1, indexed_without_body_at_swap: 0 });
  assert.deepEqual(r.counts.fields, { when: 2, applies_paths: 1, applies_kinds: 0, load: 2, verified: 1, supersedes: 1, status: 2 });
  assert.deepEqual(r.counts.load, { always: 0, scoped: 1, judged: 1 });
  assert.equal(r.counts.retired_or_replaced, 1);
  assert.equal(r.cost.proposal_minutes, 3.5);
  assert.deepEqual(r.sample.agreement.load, 0);
  assert.equal(r.sample.all_fields_agree, 0);
  assert.doesNotMatch(JSON.stringify(r), /first-lesson|second-lesson|before x|when y/);
  // A population row without a proposal is refused, so no lesson is silently left out of the counts.
  writeFileSync(join(study, 'schema-population.txt'), `indexed first-lesson.md ${swap} ${a}\norphan second-lesson.md ${head} ${b}\norphan third.md ${head} ${'c'.repeat(64)}\n`);
  assert.throws(() => build(study), /third\.md has no proposal/);
});

test('the note reports the record: population, counts, cost, sample, and what stays unchanged', () => {
  const r = record();
  const c = r.counts;
  assert.match(note, new RegExp(`\\| Indexed \\| ${r.population.indexed} \\|`));
  assert.match(note, new RegExp(`\\| Orphan \\| ${r.population.orphans} \\|`));
  assert.match(note, new RegExp(`\`applies\\.paths\` \\| ${c.fields.applies_paths} \\|`));
  assert.match(note, new RegExp(`\`applies\\.kinds\` \\| ${c.fields.applies_kinds} \\|`));
  assert.match(note, new RegExp(`\`verified\` \\| ${c.fields.verified} \\|`));
  assert.match(note, new RegExp(`\`supersedes\` \\| ${c.fields.supersedes} \\|`));
  assert.match(note, new RegExp(`always ${c.load.always}, scoped ${c.load.scoped}, judged ${c.load.judged}`));
  assert.match(note, new RegExp(`active ${c.status.active}, superseded ${c.status.superseded}, retired ${c.status.retired}`));
  assert.match(note, new RegExp(`Retired or replaced: ${c.retired_or_replaced} of ${r.lessons.length}`));
  assert.match(note, new RegExp(`${r.cost.proposal_minutes} minutes`));
  assert.match(note, new RegExp(`\\| Lessons in the sample \\| ${r.sample.size} \\|`));
  assert.match(note, new RegExp(`\\| Lessons where all seven fields agreed \\| ${r.sample.all_fields_agree} \\|`));
  const agreed = Object.values(r.sample.agreement).reduce((s, n) => s + n, 0);
  assert.match(note, new RegExp(`\\| Fields agreed \\| ${agreed} \\|`));
  assert.match(note, /\*\*proposed\*\*/, 'the schema is marked proposed');
  assert.match(note, /EN-MW1D2UMZQP9U/, 'source stays in the body by that decision');
  assert.match(note, /\.orbit\/studies\/project-memory-outcome\//, 'where the proposals live');
  assert.match(note, /memory-topic-validator\.mjs.*unchanged/, 'the validator is unchanged');
  assert.match(readFileSync('docs/research/project-memory-delivery.md', 'utf8'), /### A schema to investigate/, 'the section the note measures');
});
