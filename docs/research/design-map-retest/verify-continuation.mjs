// Recount the supplied adjudication and the provider stop without publishing private study content.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routeDomains } from '../../../lib/design-map-routing.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const r = read(join(root, 'continuation.json')), previous = read(join(root, r.previous_record));
const review = r.operator_review, project = r.halves.project, design = r.halves.design;
const verdicts = ['correct', 'partly', 'wrong', 'unsupported'];
const tally = field => Object.fromEntries(verdicts.map(v => [v, review.items.filter(i => i[field] === v).length]));
assert.equal(r.seed, previous.seed);
assert.equal(r.stage0.status, 'passed');
assert.ok(r.stage0.operator_named && r.stage0.config_keys_present);
assert.equal(r.stage0.config_check_exit, 0);
assert.equal(r.stage0.procedure.render_exit, 0);
assert.ok(r.stage0.procedure.procedure_rendered);
assert.equal(r.stage0.procedure.missing_kind, 0);
assert.equal(Object.values(r.stage0.procedure.kind_counts).reduce((a, b) => a + b, 0), r.stage0.procedure.task_count);
assert.deepEqual(r.model_plan, previous.model_plan, 'pinned provider/model/effort changed');
assert.deepEqual(r.stage0.retrieval, previous.stage0.retrieval);
for (const [half, h] of Object.entries(r.halves)) {
  assert.equal(h.map.hash, h.map.split_hash);
  assert.equal(h.map.hash, h.map.metadata_hash);
  assert.equal(h.map.fault_count, 0);
  assert.ok(h.map.split_reproduced && h.map.all_codes_exist);
  assert.equal(h.map.held_out, Math.floor(h.map.entries * h.map.held_out_pct / 100));
  assert.equal(h.drift, h.map.hash !== previous.halves[half].map.hash);
  assert.equal(h.drift, false);
  assert.equal(h.map.held_out_sha256, previous.halves[half].map.held_out_sha256);
  assert.deepEqual(h.questions, previous.halves[half].questions, 'question freeze changed');
  assert.deepEqual(h.stage1.pilot, previous.halves[half].stage1.pilot, 'pilot outcomes changed');
  assert.equal(h.search.exit, 0);
  assert.ok(h.search.rows > 0 && h.search.query_log_rows > 0);
  assert.equal(h.search.rows, h.search.applies_when);
  assert.equal(h.search.reranker, 'cross-encoder');
  assert.equal(h.stage2.status, 'not run');
  assert.equal(h.stage2.map_hash, null);
  for (const key of ['closed_answers', 'retrieval_answers', 'judgments', 'retrieval_records']) assert.equal(h.stage2[key], 0);
}
assert.equal(review.items.length, 10);
assert.equal(review.completed, review.items.length);
assert.equal(review.sample, 10);
assert.equal(new Set(review.items.map(i => i.id)).size, 10);
assert.deepEqual([...review.items].sort((a, b) => a.rank.localeCompare(b.rank)), review.items);
for (const item of review.items) {
  const prior = previous.halves.project.stage1.pilot.find(q => q.id === item.id);
  assert.ok(prior);
  assert.equal(item.rank, sha(JSON.stringify([r.seed, 'operator-stage1', item.id])));
  assert.equal(item.machine_verdict, prior.verdict);
  assert.equal(item.answer_sha256, prior.answer_sha256);
  assert.ok(verdicts.includes(item.operator_verdict));
  assert.equal(item.disagrees, item.machine_verdict !== item.operator_verdict);
  assert.match(item.note_sha256, /^[a-f0-9]{64}$/);
}
assert.equal(review.disagreements, review.items.filter(i => i.disagrees).length);
assert.deepEqual(review.machine_counts, tally('machine_verdict'));
assert.deepEqual(review.operator_counts, tally('operator_verdict'));
assert.equal(review.adjudication, review.disagreements > 2 ? 'inconclusive' : 'passed');
const eligible = review.adjudication === 'passed' && review.machine_counts.correct < 7;
assert.equal(project.stage1.eligible_for_stage2, eligible);
assert.equal(project.stage1.status, eligible ? 'passed' : review.disagreements > 2 ? 'inconclusive' : 'no headroom');
assert.equal(project.stage1.correct, review.machine_counts.correct);
assert.equal(project.stage1.operator_correct, review.operator_counts.correct);
assert.equal(project.stage1.operator_rejudgments, review.completed);
assert.equal(project.stage1.disagreements, review.disagreements);
assert.equal(design.questions.frozen_count, 0);
assert.equal(design.stage1.correct, null);
assert.equal(design.stage1.answers, 0);
assert.equal(design.stage1.operator_rejudgments, 0);
assert.equal(design.stage1.status, 'not run: provider headroom block');
const access = r.source_access;
assert.equal(access.source_files.length, access.converted);
assert.equal(access.needed, access.supplied);
assert.equal(access.supplied, access.converted);
assert.equal(access.passages_located, 0);
assert.equal(new Set(access.source_files.map(f => f.id)).size, access.converted);
for (const f of access.source_files) {
  for (const field of ['input_sha256', 'text_sha256']) assert.match(f[field], /^[a-f0-9]{64}$/);
  for (const field of ['lines', 'input_bytes', 'text_bytes']) assert.ok(f[field] > 0);
}
const execution = r.execution, block = r.stage0.provider_headroom.codex;
for (const key of ['new_author_calls', 'new_answer_calls', 'new_judge_calls', 'retries', 'reported_cost_usd']) assert.equal(execution[key], 0);
assert.equal(execution.headroom_blocks, block.block_count);
assert.equal(block.block_count, block.blocks.length);
assert.ok(block.blocks.some(b => b.code === 'headroom-quota' && b.provider === 'codex'));
assert.ok(block.windows.some(w => w.label === execution.stop.window && w.pct === execution.stop.pct && w.resets_at === execution.stop.resets_at));
assert.equal(execution.stop.exit, 1);
assert.equal(execution.previous_reported_cost_usd, previous.execution.reported_cost_usd);
assert.equal(execution.previous_unknown_cost_calls, previous.execution.unknown_cost_calls);
assert.equal(execution.reported_cost_cap_usd, previous.execution.additional_reported_cost_cap_usd);
assert.ok(execution.previous_reported_cost_usd < execution.reported_cost_cap_usd);
assert.equal(sha(readFileSync(join(root, 'continuation-model-digests.json'))), r.private_artifacts.find(a => a.file === 'model-digests.json').sha256);

const lines = [
  `Seed: \`${r.seed}\`. Continuation Stage 0: **${r.stage0.status}**. Map drift: **none**.`, '',
  `Backlog rows: ${r.stage0.procedure.task_count}; missing kind: ${r.stage0.procedure.missing_kind}; optional docs routes: ${r.stage0.procedure.without_required_route}.`, '',
  '| Project pilot judge | Correct | Partly | Wrong | Unsupported |', '|---|---:|---:|---:|---:|',
  ...[['Machine', review.machine_counts], ['Operator', review.operator_counts]].map(([label, counts]) => `| ${label} | ${verdicts.map(v => counts[v]).join(' | ')} |`), '',
  `Operator reviews: ${review.completed} / ${review.sample}; disagreements: ${review.disagreements}. Adjudication: **${review.adjudication}** (more than two is inconclusive).`, '',
  '| Half | Frozen questions | Pilot answers / missing | Paired answers / unrun slots | Verdict |', '|---|---:|---:|---:|---|',
  ...Object.entries(r.halves).map(([half, h]) => `| ${half} | ${h.questions.frozen_count} | ${h.stage1.answers} / ${10 - h.stage1.answers} | ${h.stage2.closed_answers + h.stage2.retrieval_answers} / ${60 - h.stage2.closed_answers - h.stage2.retrieval_answers} | ${h.verdict} |`), '',
  '| Half | Current live entry hash | Frozen question file SHA-256 |', '|---|---|---|',
  ...Object.entries(r.halves).map(([half, h]) => `| ${half} | \`${h.map.hash}\` | ${h.questions.frozen_sha256 ? `\`${h.questions.frozen_sha256}\`` : 'unset'} |`), '',
  `Sources: ${access.supplied} supplied; ${access.converted} privately converted; ${access.passages_located} passages located before the stop.`, '',
  `New calls: ${execution.new_author_calls} author, ${execution.new_answer_calls} answer, ${execution.new_judge_calls} judge; retries: ${execution.retries}. Provider blocks: ${execution.headroom_blocks}.`, '',
  `Codex ${execution.stop.window} usage: ${execution.stop.pct}%; reported reset: ${execution.stop.resets_at}.`, '',
  `Previous reported model cost: USD ${execution.previous_reported_cost_usd.toFixed(6)}; ${execution.previous_unknown_cost_calls} calls still have unknown dollar cost. New reported model cost: USD ${execution.reported_cost_usd.toFixed(6)}.`, '',
  `Continuation private artifacts sealed: ${r.private_artifacts.length}.`,
];
const markdown = lines.join('\n');
if (!process.argv.includes('--markdown')) assert.ok(readFileSync(join(root, 'continuation-report.md'), 'utf8').includes(markdown), 'current report differs from continuation evidence');
console.log(markdown);
console.log('\nPASS: supplied review, disagreement gate, source counts, hashes and provider stop agree.');

const index = process.argv.indexOf('--private');
if (index !== -1) {
  const dir = join(process.argv[index + 1], r.private_subdir), local = file => read(join(dir, file));
  for (const a of r.private_artifacts) {
    const bytes = readFileSync(join(dir, a.file));
    assert.equal(bytes.length, a.bytes, `${a.file}: bytes`);
    assert.equal(sha(bytes), a.sha256, `${a.file}: hash`);
  }
  const manifest = local('manifest.json'), tasks = local('backlog-list.json').data, commands = local('commands.json');
  assert.ok(manifest.operator_named);
  for (const [a, b] of [['designMap', 'dir'], ['designMap', 'log'], ['projectMap', 'dir']]) assert.ok(manifest.config[a]?.[b]);
  assert.equal(tasks.length, r.stage0.procedure.task_count);
  assert.equal(tasks.filter(t => !t.kind).length, r.stage0.procedure.missing_kind);
  assert.equal(tasks.filter(t => !routeDomains(t, manifest.config.designMap.routing).required.length).length, r.stage0.procedure.without_required_route);
  const brief = readFileSync(join(dir, 'brief.stdout'), 'utf8');
  for (const text of ['1. **Consult the design map', '2. **Project map first:', '3. **Read only fitting results:', '4. **Stop:']) assert.ok(brief.includes(text));
  for (const label of ['config-check', 'backlog-list', 'brief', 'project-search', 'design-search']) {
    assert.equal(commands.find(c => c.label === label).exit, 0);
    assert.equal(commands.find(c => c.label === label).cwd, manifest.product_root);
  }
  for (const [half, key] of [['project', 'projectMap'], ['design', 'designMap']]) {
    const meta = local(`${key}-map.json`), h = r.halves[half], rows = local(`${half}-search.stdout`);
    assert.deepEqual(local(`${half}-map-summary.json`), h.map);
    assert.equal(meta.hash, h.map.hash);
    assert.equal(meta.held_out.length, h.map.held_out);
    assert.equal(sha(JSON.stringify([...meta.held_out].sort())), h.map.held_out_sha256);
    assert.equal(rows.length, h.search.rows);
    assert.equal(rows.filter(row => row.applies_when).length, h.search.applies_when);
    const logs = local('query-log.json').filter(l => Object.hasOwn(l.reranker, half));
    assert.equal(logs.length, h.search.query_log_rows);
    for (const log of logs) { assert.equal(log.session_id, r.session); assert.equal(log.reranker[half], h.search.reranker); }
  }
  const packet = local('operator-stage1-review.json').items;
  assert.equal(packet.length, review.completed);
  assert.equal(sha(readFileSync(join(dir, 'operator-stage1-review.json'))), review.review_sha256);
  assert.equal(sha(readFileSync(join(dir, 'operator-stage1-review.operator-raw-20261030.txt'))), review.raw_save_sha256);
  for (const item of review.items) {
    const original = packet.find(i => i.id === item.review_id), pilot = project.stage1.pilot.find(q => q.id === item.id);
    assert.equal(original.rank, item.rank);
    assert.equal(original.operator_verdict, item.operator_verdict);
    assert.equal(sha(original.operator_note), item.note_sha256);
    assert.equal(sha(original.question), pilot.question_sha256);
    assert.equal(sha(original.key), pilot.key_sha256);
    assert.equal(sha(original.answer), pilot.answer_sha256);
  }
  const converted = local('conversion-manifest.json');
  assert.equal(converted.length, access.converted);
  const required = new Set(local('design-selected.json').map(c => c.entry.citations[0].file));
  assert.equal(required.size, access.needed);
  assert.deepEqual([...required].sort(), converted.map(c => c.citation_file).sort());
  for (const source of converted) {
    const published = access.source_files.find(f => f.id === source.id), folder = join(dir, 'conversions', source.id);
    const input = readFileSync(join(folder, readdirSync(folder).find(f => f.startsWith('input.')))), bytes = readFileSync(join(folder, 'converted.txt'));
    assert.equal(sha(input), published.input_sha256);
    assert.equal(input.length, published.input_bytes);
    assert.equal(sha(bytes), published.text_sha256);
    assert.equal(bytes.length, published.text_bytes);
    const sourceLines = bytes.toString().split(/\r\n|[\r\n\f\v\x1c-\x1e\x85\u2028\u2029]/);
    if (sourceLines.at(-1) === '') sourceLines.pop(); // Match the converter's splitlines count.
    assert.equal(sourceLines.length, published.lines);
  }
  const headroom = local('codex-headroom.stdout');
  assert.deepEqual(headroom.block, block.blocks);
  assert.deepEqual(headroom.readings.codex.windows, block.windows);
  assert.equal(commands.find(c => c.label === 'codex-headroom').exit, execution.stop.exit);
  assert.equal(r.private_artifacts.filter(a => /\.(launch-\d+\.json|attempts\.json)$/.test(a.file)).length, 0);
  console.log('PASS: private continuation commands, review provenance, source digests and headroom stop agree.');
}
