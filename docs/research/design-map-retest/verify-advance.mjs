// Recount the resumed experiment without publishing questions, sources or answers.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const r = read(join(root, 'advance.json')), prior = read(join(root, r.previous_record));
const verdicts = ['correct', 'partly', 'wrong', 'unsupported'];
const tally = values => Object.fromEntries(verdicts.map(v => [v, values.filter(x => x === v).length]));
assert.equal(r.seed, 'design-map-retest-20261028');
assert.deepEqual(r.model_plan, prior.model_plan);
assert.equal(r.stage0.status, 'passed');
assert.ok(r.stage0.operator_named && r.stage0.config_keys_present);
assert.equal(r.stage0.config_check_exit, 0);
assert.ok(r.stage0.procedure.procedure_rendered);
assert.equal(r.stage0.procedure.missing_kind, 0);
for (const headroom of Object.values(r.stage0.provider_headroom)) assert.equal(headroom.block_count, 0);
for (const [half, h] of Object.entries(r.maps)) {
  assert.equal(h.map.hash, h.map.metadata_hash);
  assert.equal(h.map.hash, h.map.split_hash);
  assert.equal(h.map.fault_count, 0);
  assert.ok(h.map.split_reproduced && h.map.all_codes_exist);
  assert.equal(h.map.held_out, Math.floor(h.map.entries * h.map.held_out_pct / 100));
  assert.equal(h.drift, h.map.hash !== prior.halves[half].map.hash);
  assert.equal(h.drift, false);
  assert.equal(h.map.held_out_sha256, prior.halves[half].map.held_out_sha256);
  assert.equal(h.search.exit, 0);
  assert.ok(h.search.rows > 0 && h.search.query_log_rows > 0);
  assert.equal(h.search.rows, h.search.applies_when);
  assert.equal(h.search.reranker, 'cross-encoder');
}
const d = r.design, p = r.project;
assert.equal(d.questions.count, 40);
assert.equal(d.questions.exclusions, 0);
assert.equal(d.sources.passages_located, d.questions.count);
assert.equal(d.sources.supplied, d.sources.converted);
assert.equal(d.sources.supplied, prior.source_access.converted);
assert.equal(d.pilot.length, 10);
assert.deepEqual(d.counts, tally(d.pilot.map(x => x.judge?.verdict)));
assert.ok(d.counts.correct >= 7, 'this checkpoint stops the design half at the registered ceiling');
assert.equal(d.operator_reviews, 0);
assert.equal(d.stage2.answers, 0);
assert.equal(d.stage2.eligible, false);
assert.deepEqual(p.stage1, prior.halves.project.stage1);
assert.ok(p.stage1.eligible_for_stage2);
assert.equal(p.question_sha256, prior.halves.project.questions.frozen_sha256);
assert.equal(p.paired.length, 30);
assert.equal(p.operator_reviews, 0);
if (p.snapshots) for (const [half, s] of Object.entries(p.snapshots.halves)) {
  assert.equal(s.live_hash, r.maps[half].map.hash);
  assert.equal(s.held_out_sha256, r.maps[half].map.held_out_sha256);
  assert.ok(s.split_reproduced);
  assert.equal(s.drift, false);
  assert.equal(s.entries + s.excluded, r.maps[half].map.entries);
  assert.equal(s.excluded, r.maps[half].map.held_out);
  assert.equal(s.vector_count, s.entries);
}
for (const [i, q] of p.paired.entries()) {
  if (q.order.length) assert.deepEqual(q.order, i % 2 ? ['retrieval', 'closed'] : ['closed', 'retrieval']);
  assert.equal(q.own_entry_returned, q.queries.some(s => s.returned.some(x => x.code_sha256 === q.source_code_sha256)));
  assert.equal(q.own_entry_returned, false, 'held-out leakage');
  assert.equal(q.source_read, q.reads.some(x => x.source === 'project' && !x.error &&
    [q.source_code_sha256, ...q.sibling_code_sha256].includes(x.code_sha256)));
  for (const answer of [q.closed, q.retrieval].filter(Boolean)) {
    assert.equal(answer.model, r.model_plan.answer.model);
    assert.equal(answer.effort, r.model_plan.answer.effort);
    assert.ok(answer.attempts >= 1 && answer.attempts <= 2);
  }
}
for (const q of [...d.pilot, ...p.paired.flatMap(q => Object.values(q.judgments).filter(Boolean).map(judge => ({ judge })))]) {
  if (!q.judge) continue;
  assert.ok(verdicts.includes(q.judge.verdict));
  assert.equal(q.judge.model, r.model_plan.judge.model);
  assert.equal(q.judge.effort, r.model_plan.judge.effort);
}
for (const arm of ['closed', 'retrieval']) assert.deepEqual(p.counts[arm], tally(p.paired.map(q => q.judgments[arm]?.verdict)));
const complete = p.paired.every(q => q.closed && q.retrieval && q.judgments.closed && q.judgments.retrieval);
assert.equal(p.net_correct, complete ? p.counts.retrieval.correct - p.counts.closed.correct : null);
assert.equal(p.additional_wrong, complete ? p.counts.retrieval.wrong - p.counts.closed.wrong : null);
assert.equal(p.machine_rule_pass, complete ? p.net_correct >= 6 && p.additional_wrong <= 2 : null);
const answerCount = p.paired.reduce((n, q) => n + Number(!!q.closed) + Number(!!q.retrieval), 0);
const judgeCount = p.paired.reduce((n, q) => n + Object.values(q.judgments).filter(Boolean).length, 0);
const queryCount = p.paired.reduce((n, q) => n + q.queries.length, 0), readCount = p.paired.reduce((n, q) => n + q.reads.length, 0);
// A working recovery probe cannot retroactively make the exposed treatment conforming.
assert.equal(r.protocol.status, 'nonconforming; stopped');
assert.equal(r.protocol.affected_pairs, p.paired.filter(q => q.retrieval).length);
assert.equal(r.protocol.affected_pairs, 4);
assert.equal(answerCount, 8);
assert.equal(judgeCount, 0);
assert.equal(p.machine_rule_pass, null);
for (const q of p.paired.filter(q => q.retrieval)) {
  assert.ok(q.queries.length > 0);
  assert.ok(q.queries.every(s => Object.values(s.rerankers).every(v => v === null)));
  assert.ok(q.protocol_faults.includes('reranker differs'));
}
assert.equal(r.protocol.recovery.exit, 0);
assert.equal(r.protocol.recovery.model_calls, 0);
assert.deepEqual(r.protocol.recovery.rerankers, [{ project: 'cross-encoder' }, { design: 'cross-encoder' }]);
assert.equal(r.execution.calls, r.execution.author_calls + r.execution.answer_calls + r.execution.judge_calls);
assert.equal(r.execution.calls, r.execution.attempts.length);
assert.equal(r.execution.reported_cost_usd, r.execution.attempts.reduce((sum, a) => sum + (a.cost_usd ?? 0), 0));
assert.equal(r.execution.unknown_cost_calls, r.execution.attempts.filter(a => a.cost_usd === null).length);
assert.equal(r.execution.retries, r.execution.attempts.filter(a => a.attempt === 2).length);
assert.ok(r.execution.attempts.every(a => a.ok && a.exit === 0));
assert.ok(r.execution.previous_reported_cost_usd + r.execution.reported_cost_usd < r.execution.reported_cost_cap_usd);
assert.equal(sha(readFileSync(join(root, 'advance-model-digests.json'))), r.private_artifacts.find(a => a.file === 'model-digests.json').sha256);
const lines = [
  `Seed: \`${r.seed}\`. Fresh Stage 0: **passed**. Map drift: **none**.`, '',
  '| Half | Frozen questions | Question SHA-256 |', '|---|---:|---|',
  `| project | 40 | \`${p.question_sha256}\` |`, `| design | ${d.questions.count} | \`${d.questions.sha256}\` |`, '',
  '| Pilot | Correct | Partly | Wrong | Unsupported | Independent reviews |', '|---|---:|---:|---:|---:|---:|',
  `| project (machine, preserved) | ${verdicts.map(v => prior.operator_review.machine_counts[v]).join(' | ')} | 10 / 10 |`,
  `| design (machine) | ${verdicts.map(v => d.counts[v]).join(' | ')} | ${d.operator_reviews} / 10 |`, '',
  `Design sources: ${d.sources.supplied} supplied; ${d.sources.converted} converted; ${d.sources.passages_located} passages located. Design paired answers: 0 / 60 (machine ceiling stop).`, '',
  `Project paired answers: ${answerCount} / 60; judgments: ${judgeCount} / 60; independent reviews: ${p.operator_reviews} / 10.`, '',
  '| Project paired arm | Correct | Partly | Wrong | Unsupported | Ungraded answers | Missing answers |', '|---|---:|---:|---:|---:|---:|---:|',
  ...['closed', 'retrieval'].map(arm => `| ${arm} | ${verdicts.map(v => p.counts[arm][v]).join(' | ')} | ${p.paired.filter(q => q[arm] && !q.judgments[arm]).length} | ${p.paired.filter(q => !q[arm]).length} |`), '',
  `Net correct: ${p.net_correct ?? 'unmeasured'}; additional wrong: ${p.additional_wrong ?? 'unmeasured'}; machine six-net-correct rule: ${p.machine_rule_pass === null ? 'unmeasured' : p.machine_rule_pass ? 'passed' : 'not met'}.`, '',
  `Treatment queries: ${queryCount}; reads: ${readCount}; questions with a source-segment sibling read: ${p.paired.filter(q => q.source_read).length} / 30; questions with protocol faults: ${p.paired.filter(q => q.protocol_faults.length).length}.`, '',
  `Protocol: **${r.protocol.status}**; ${r.protocol.affected_pairs} exposed pairs used BM25 without reranking. Recovery probe: both cross-encoders; zero model calls.`, '',
  '| Half | Live hash | Snapshot entries / excluded |', '|---|---|---:|',
  ...Object.entries(r.maps).map(([half, h]) => `| ${half} | \`${h.map.hash}\` | ${p.snapshots?.halves[half] ? `${p.snapshots.halves[half].entries} / ${p.snapshots.halves[half].excluded}` : 'not prepared'} |`), '',
  `New calls: ${r.execution.author_calls} author, ${r.execution.answer_calls} answer, ${r.execution.judge_calls} judge; retries: ${r.execution.retries}.`, '',
  `New reported cost: USD ${r.execution.reported_cost_usd.toFixed(6)}; prior reported cost: USD ${r.execution.previous_reported_cost_usd.toFixed(6)}. Unknown dollar cost: ${r.execution.unknown_cost_calls} new calls and ${r.execution.previous_unknown_cost_calls} prior calls.`, '',
  `Private artifacts sealed: ${r.private_artifacts.length}.`,
];
const markdown = lines.join('\n');
if (!process.argv.includes('--markdown')) assert.ok(readFileSync(join(root, 'advance-report.md'), 'utf8').includes(markdown), 'report differs from resumed evidence');
console.log(markdown);
console.log('\nPASS: fresh gates, freezes, pilot, paired records, missing results and costs agree.');

const privateIndex = process.argv.indexOf('--private');
if (privateIndex !== -1) {
  const dir = join(process.argv[privateIndex + 1], r.private_subdir);
  // The completed review is supplied later; verify this checkpoint against its sealed pre-review packet.
  const evidencePath = file => join(dir, file === 'operator-design-stage1-review.json'
    ? 'operator-design-stage1-review.before-review.json' : file);
  const local = file => read(evidencePath(file));
  for (const a of r.private_artifacts) {
    const bytes = readFileSync(evidencePath(a.file));
    assert.equal(bytes.length, a.bytes, a.file);
    assert.equal(sha(bytes), a.sha256, a.file);
  }
  const frozen = local('design-questions.json'), sources = local('design-sources.json'), selected = local('design-selected.json');
  assert.equal(sha(readFileSync(join(dir, 'design-questions.json'))), d.questions.sha256);
  assert.equal(sha(readFileSync(join(dirname(dir), 'project-questions.json'))), p.question_sha256);
  assert.equal(frozen.questions.length, 40);
  assert.deepEqual(frozen.questions.map(q => q.code), selected.map(x => x.entry.code));
  for (const [i, q] of frozen.questions.entries()) {
    assert.equal(q.selection_rank, sha(JSON.stringify([r.seed, q.code])));
    assert.equal(q.source_sha256, sources[i].source_sha256);
    assert.ok(q.source_lines[0] >= sources[i].matched_lines[0] && q.source_lines[1] <= sources[i].matched_lines[1]);
    assert.ok(q.applicable);
    const bytes = readFileSync(join(dirname(dir), 'continue-22512ab9/conversions', sources[i].source_id, 'converted.txt'));
    assert.equal(sha(bytes), q.source_sha256);
    const lines = bytes.toString().split(/\r\n|[\r\n\f\v\x1c-\x1e\x85\u2028\u2029]/);
    const [lo, hi] = sources[i].matched_lines;
    assert.equal(sources[i].passage, lines.slice(lo - 1, hi).map((line, j) => `${lo + j}: ${line}`).join('\n'));
  }
  const launches = r.private_artifacts.filter(a => /\.launch-\d+\.json$/.test(a.file)).map(a => local(a.file));
  assert.equal(new Set(launches.map(x => x.cwd)).size, launches.length, 'sessions must use distinct empty directories');
  for (const launch of launches) {
    assert.equal(launch.effort, 'high');
    if (launch.provider === 'codex') {
      for (const flag of ['--ephemeral', '--ignore-user-config', '--ignore-rules', 'features.shell_tool=false', 'features.unified_exec=false', 'project_doc_max_bytes=0']) assert.ok(launch.args.includes(flag));
    }
  }
  for (const a of r.execution.attempts) {
    const recorded = local(a.label + '.attempts.json').find(x => x.attempt === a.attempt);
    assert.deepEqual({ ...recorded, label: a.label }, a);
    assert.deepEqual(local(`${a.label}.headroom-${a.attempt}.json`).block, []);
    if (a.label.startsWith('pilot-design-')) assert.ok(Date.parse(d.questions.freeze_at) < Date.parse(local(`${a.label}.launch-${a.attempt}.json`).at));
  }
  for (const item of d.pilot) {
    const q = frozen.questions.find(q => q.id === item.id), answer = local('pilot-' + item.id + '.result.json');
    const order = local('design-judge-order.json').find(x => x.id === item.id);
    assert.equal(sha(q.question), item.question_sha256);
    assert.equal(sha(q.answer_key), item.key_sha256);
    assert.equal(sha(answer.value.answer), item.answer.sha256);
    assert.equal(local(order.label + '.result.json').value.verdict, item.judge.verdict);
  }
  const review = local('operator-design-stage1-review.json');
  assert.equal(review.items.length, 10);
  assert.deepEqual([...review.items].sort((a, b) => a.rank.localeCompare(b.rank)), review.items);
  for (const item of review.items) {
    assert.equal(item.rank, sha(JSON.stringify([r.seed, 'operator-stage1', item.question_id])));
    assert.equal(item.operator_verdict, null);
    assert.equal(sha(item.answer), d.pilot.find(q => q.id === item.question_id).answer.sha256);
  }
  const projectQuestions = read(join(dirname(dir), 'project-questions.json')).questions;
  for (const q of p.paired.filter(q => q.retrieval)) {
    const question = projectQuestions.find(x => x.id === q.id);
    assert.equal(sha(question.question), q.question_sha256);
    assert.equal(sha(question.answer_key), q.key_sha256);
    for (const arm of ['closed', 'retrieval']) assert.equal(sha(local(`paired-${q.id}-${arm}.result.json`).value.answer), q[arm].sha256);
    const logs = readFileSync(join(dir, `paired-${q.id}-retrieval.query-log.jsonl`), 'utf8').trim().split('\n').map(JSON.parse).filter(x => x.tool === 'search');
    assert.equal(logs.length, q.queries.length);
    for (const [i, log] of logs.entries()) {
      assert.equal(sha(log.query), q.queries[i].query_sha256);
      assert.deepEqual(log.reranker, q.queries[i].rerankers);
    }
    const trace = readFileSync(join(dir, `paired-${q.id}-retrieval.retrieval.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
    const queries = trace.filter(x => x.request.params.name === 'search');
    for (const [i, call] of queries.entries()) assert.deepEqual(JSON.parse(call.response.result.content[0].text).map(x => ({ source: x.map, code_sha256: sha(x.code) })), q.queries[i].returned);
    assert.deepEqual(trace.filter(x => x.request.params.name === 'get').map(x => sha(x.request.params.arguments.code)), q.reads.map(x => x.code_sha256));
  }
  if (p.snapshots) {
    const { readMap, mapHash } = await import('../../../ops/design_map.mjs');
    for (const [half, snapshot] of Object.entries(p.snapshots.halves)) {
      const map = readMap(join(dir, 'snapshots', half));
      assert.equal(map.faults.length, 0);
      assert.equal(mapHash(map.files), snapshot.snapshot_hash);
      const held = new Set(local((half === 'design' ? 'designMap' : 'projectMap') + '-map.json').held_out);
      assert.ok(map.entries.every(e => !held.has(e.code)));
      assert.equal(map.entries.length, snapshot.entries);
    }
  }
  console.log('PASS: private sealed files, question freeze, isolation, pilot judgments and excluded snapshots agree.');
}
