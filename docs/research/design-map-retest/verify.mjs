// Recount both the preserved Stage 0 stop and the resumed study; --private verifies sealed local evidence.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routeDomains } from '../../../lib/design-map-routing.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const result = read(join(root, 'stage0.json'));
const models = read(join(root, 'model-digests.json'));
const s = result.stage0, p = s.procedure;
assert.equal(result.seed, 'design-map-retest-20261028');
assert.equal(s.status, 'blocked');
assert.ok(s.operator_named && s.config_keys_present);
assert.equal(s.config_check_exit, 0);
assert.equal(p.render_exit, 0);
assert.equal(p.pointer_rendered, true);
assert.equal(p.procedure_rendered, false);
assert.equal(p.missing_kind, p.task_count);
assert.equal(p.without_required_route, p.task_count);
assert.equal(p.selected_required_domains, 0);
assert.equal(s.retrieval.jev_enabled, false);
for (const r of Object.values(s.provider_headroom)) assert.equal(r.block_count, 0);
for (const h of Object.values(result.halves)) {
  const m = h.map;
  assert.match(m.hash, /^[a-f0-9]{64}$/);
  assert.equal(m.hash, m.metadata_hash);
  assert.equal(m.hash, m.split_hash);
  assert.equal(m.fault_count, 0);
  assert.equal(m.held_out, Math.floor(m.entries * m.held_out_pct / 100));
  assert.ok(m.all_codes_exist && m.split_reproduced);
  assert.ok(m.eligible >= 40 && m.eligible <= m.held_out);
  assert.equal(h.search.exit, 0);
  assert.ok(h.search.rows > 0);
  assert.equal(h.search.rows, h.search.applies_when);
  assert.equal(h.search.reranker, 'cross-encoder');
  assert.equal(h.questions.frozen_count, 0);
  assert.equal(h.questions.frozen_sha256, null);
  for (const field of ['answer_model', 'answer_effort', 'judge_model']) assert.equal(h[field], null);
  for (const field of ['answers', 'judgments', 'operator_rejudgments']) assert.equal(h.stage1[field], 0);
  assert.equal(h.stage1.correct, null);
  for (const field of ['closed_answers', 'retrieval_answers', 'judgments', 'retrieval_records']) assert.equal(h.stage2[field], 0);
  for (const stage of ['stage1', 'stage2']) {
    assert.equal(h[stage].status, 'not run');
    assert.equal(h[stage].map_hash, null);
  }
  assert.equal(h.verdict, 'blocked at Stage 0');
}
// This digest checks the committed model evidence; individual weights remain local.
assert.equal(sha(readFileSync(join(root, 'model-digests.json'))),
  result.private_artifacts.find(a => a.file === 'model-digests.json').sha256);
for (const m of models) {
  assert.match(m.revision, /^[a-f0-9]{40}$/);
  assert.ok(m.files.length);
  for (const f of m.files) assert.match(f.sha256, /^[a-f0-9]{64}$/);
}

const lines = [
  `Seed: \`${result.seed}\`. Stage 0: **${s.status}**.`,
  '',
  `Backlog rows: ${p.task_count}; missing kind: ${p.missing_kind}; without a required route: ${p.without_required_route}.`,
  '',
  '| Half | Entries | Held out | Eligible | Search rows / with applies_when | Frozen questions | Pilot answers / missing | Paired answers / unrun slots | Verdict |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---|',
];
for (const [half, h] of Object.entries(result.halves)) {
  const paired = h.stage2.closed_answers + h.stage2.retrieval_answers;
  lines.push(`| ${half} | ${h.map.entries} | ${h.map.held_out} | ${h.map.eligible} | ${h.search.rows} / ${h.search.applies_when} | ${h.questions.frozen_count} | ${h.stage1.answers} / ${10 - h.stage1.answers} | ${paired} / ${60 - paired} | ${h.verdict} |`);
}
lines.push('', '| Half | Stage 0 entry hash | Held-out list SHA-256 |', '|---|---|---|');
for (const [half, h] of Object.entries(result.halves)) lines.push(`| ${half} | \`${h.map.hash}\` | \`${h.map.held_out_sha256}\` |`);
lines.push('', `Retrieval: ${s.retrieval.embed_model}; ${s.retrieval.model}; window ${s.retrieval.k}; Jev enabled: ${s.retrieval.jev_enabled}.`, '',
  `Private artifacts sealed: ${result.private_artifacts.length}. No retries; no answering or judging calls.`, '',
  '| Local model | Cached revision | Hashed files |', '|---|---|---:|');
for (const m of models) lines.push(`| ${m.model} | \`${m.revision}\` | ${m.files.length} |`);
const markdown = lines.join('\n');
if (process.argv.includes('--markdown')) console.log(markdown);
else {
  assert.ok(readFileSync(join(root, 'stage0-report.md'), 'utf8').includes(markdown), 'report figures differ from committed evidence');
  console.log(markdown);
  console.log('\nPASS: committed aggregate counts, hashes and report agree.');
}

const privateIndex = process.argv.indexOf('--private');
if (privateIndex !== -1) {
  const dir = process.argv[privateIndex + 1];
  assert.ok(dir && !dir.startsWith('--'), '--private needs the local study folder');
  for (const a of result.private_artifacts) {
    const bytes = readFileSync(join(dir, a.file));
    assert.equal(bytes.length, a.bytes, `${a.file}: byte count`);
    assert.equal(sha(bytes), a.sha256, `${a.file}: digest`);
  }
  const manifest = read(join(dir, 'manifest.json'));
  assert.ok(manifest.operator_named);
  for (const [a, b] of [['designMap', 'dir'], ['designMap', 'log'], ['projectMap', 'dir']]) assert.ok(manifest.config[a]?.[b]);
  const tasks = read(join(dir, 'backlog-list.json')).data;
  assert.equal(tasks.length, p.task_count);
  assert.equal(tasks.filter(t => !t.kind).length, p.missing_kind);
  assert.equal(tasks.filter(t => !routeDomains(t, manifest.config.designMap.routing).required.length).length, p.without_required_route);
  const brief = readFileSync(join(dir, 'brief.txt'), 'utf8');
  assert.ok(brief.startsWith('Design map:'));
  assert.ok(!brief.includes('1. **Consult the design map'));
  const logs = read(join(dir, 'query-log.json'));
  for (const [half, key] of [['design', 'designMap'], ['project', 'projectMap']]) {
    const h = result.halves[half], meta = read(join(dir, `${key}-map.json`));
    assert.equal(meta.hash, h.map.hash);
    assert.equal(meta.held_out.length, h.map.held_out);
    assert.equal(sha(JSON.stringify([...meta.held_out].sort())), h.map.held_out_sha256);
    const rows = read(join(dir, `${half}-search.stdout.json`));
    assert.equal(rows.length, h.search.rows);
    assert.equal(rows.filter(r => r.applies_when).length, h.search.applies_when);
    const logRows = logs.filter(r => Object.hasOwn(r.reranker, half));
    assert.equal(logRows.length, h.search.query_log_rows);
    for (const r of logRows) assert.equal(r.reranker[half], h.search.reranker);
  }
  console.log('PASS: private artifact bytes, backlog counts, search counts, rerankers and held-out digests agree.');
}

// The resumed record is separate so the earlier stop and its evidence remain reproducible.
await import('./verify-resume.mjs');
await import('./verify-continuation.mjs');
await import('./verify-advance.mjs');

await import('./verify-recovery.mjs');
