// Recompute the authorized recovery while retaining the original nonconforming checkpoint.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const r = read(join(root, 'recovery.json')), prior = read(join(root, r.previous_record));
const p = r.project, d = r.design, values = ['correct', 'partly', 'wrong', 'unsupported'];
const tally = rows => Object.fromEntries(values.map(v => [v, rows.filter(x => x === v).length]));
assert.equal(r.seed, prior.seed);
assert.deepEqual(r.model_plan, prior.model_plan);
assert.equal(r.stage0.status, 'passed');
assert.ok(r.stage0.operator_named && r.stage0.config_keys_present);
assert.equal(r.stage0.config_check_exit, 0);
assert.ok(r.stage0.procedure.procedure_rendered);
assert.equal(r.stage0.procedure.missing_kind, 0);
assert.equal(r.stage0.procedure.render_exit, 0);
assert.deepEqual(r.stage0.retrieval, prior.stage0.retrieval);
for (const h of Object.values(r.stage0.provider_headroom)) assert.equal(h.block_count, 0);
for (const [half, h] of Object.entries(r.maps)) {
  assert.equal(h.map.hash, prior.maps[half].map.hash);
  assert.equal(h.map.hash, h.map.metadata_hash);
  assert.equal(h.map.hash, h.map.split_hash);
  assert.equal(h.map.fault_count, 0);
  assert.ok(h.map.split_reproduced && h.map.all_codes_exist);
  assert.equal(h.map.held_out_sha256, prior.maps[half].map.held_out_sha256);
  assert.equal(h.drift, false);
  assert.equal(h.search.exit, 0);
  assert.ok(h.search.rows > 0 && h.search.query_log_rows > 0);
  assert.equal(h.search.rows, h.search.applies_when);
  assert.equal(h.search.reranker, 'cross-encoder');
  const snapshot = p.snapshots.halves[half];
  for (const key of ['live_hash', 'snapshot_hash', 'held_out_sha256', 'entries', 'excluded', 'vector_count'])
    assert.equal(snapshot[key], prior.project.snapshots.halves[half][key]);
}
assert.deepEqual(d.pilot, prior.design.pilot);
assert.deepEqual(d.questions, prior.design.questions);
assert.equal(d.operator_reviews, 10);
assert.equal(d.review.items.length, 10);
for (const x of d.review.items) {
  const q = d.pilot.find(q => q.id === x.id);
  assert.equal(x.rank, sha(JSON.stringify([r.seed, 'operator-stage1', x.id])));
  assert.equal(x.answer_sha256, q.answer.sha256);
  assert.equal(x.machine_verdict, q.judge.verdict);
  assert.ok(values.includes(x.operator_verdict));
  assert.equal(x.disagrees, x.machine_verdict !== x.operator_verdict);
}
assert.deepEqual(d.review.counts, tally(d.review.items.map(x => x.operator_verdict)));
assert.equal(d.review.disagreements, d.review.items.filter(x => x.disagrees).length);
assert.equal(d.review.adjudication, d.review.disagreements > 2 ? 'inconclusive' : 'passed');
assert.ok(d.counts.correct >= 7 && d.review.counts.correct >= 7);
assert.equal(d.review.adjudication, 'passed');
assert.equal(d.verdict, 'null, no headroom');
assert.equal(d.stage2.answers, 0);
assert.equal(d.stage2.eligible, false);
assert.deepEqual(p.stage1, prior.project.stage1);
assert.equal(p.question_sha256, prior.project.question_sha256);
assert.equal(p.paired.length, 30);
for (const [i, q] of p.paired.entries()) {
  const old = prior.project.paired[i];
  for (const key of ['id', 'question_sha256', 'key_sha256', 'source_code_sha256', 'sibling_code_sha256', 'kind', 'domains', 'order'])
    assert.deepEqual(q[key], old[key]);
  if (i < 4) assert.deepEqual(q.closed, old.closed, 'retained closed answer changed');
  assert.equal(q.own_entry_returned, q.queries.some(x => x.returned.some(y => y.code_sha256 === q.source_code_sha256)));
  assert.equal(q.own_entry_returned, false);
  assert.equal(q.source_read, q.reads.some(x => x.source === 'project' && !x.error &&
    [q.source_code_sha256, ...q.sibling_code_sha256].includes(x.code_sha256)));
  for (const a of [q.closed, q.retrieval].filter(Boolean)) {
    assert.equal(a.model, r.model_plan.answer.model);
    assert.equal(a.effort, r.model_plan.answer.effort);
    assert.ok(a.attempts >= 1 && a.attempts <= 2);
  }
  for (const j of Object.values(q.judgments).filter(Boolean)) {
    assert.ok(values.includes(j.verdict));
    assert.equal(j.model, r.model_plan.judge.model);
    assert.equal(j.effort, r.model_plan.judge.effort);
  }
  if (q.retrieval) {
    assert.ok(q.queries.length > 0);
    for (const query of q.queries) {
      assert.ok(Object.keys(query.rerankers).length > 0);
      assert.ok(query.vector_ranked_rows > 0 && query.vector_ranked_rows <= query.logged_rows);
      assert.equal(query.reranked_rows, query.logged_rows);
      assert.ok(Object.values(query.rerankers).every(v => v === 'cross-encoder'));
    }
  }
}
for (const arm of ['closed', 'retrieval']) assert.deepEqual(p.counts[arm], tally(p.paired.map(q => q.judgments[arm]?.verdict)));
const complete = p.paired.every(q => q.closed && q.retrieval && q.judgments.closed && q.judgments.retrieval);
assert.equal(p.net_correct, complete ? p.counts.retrieval.correct - p.counts.closed.correct : null);
assert.equal(p.additional_wrong, complete ? p.counts.retrieval.wrong - p.counts.closed.wrong : null);
assert.equal(p.machine_rule_pass, complete ? p.net_correct >= 6 && p.additional_wrong <= 2 : null);
assert.equal(p.operator_reviews, 10);
const sample = p.paired.flatMap(q => ['closed', 'retrieval'].map(arm => ({ question_id: q.id, arm,
  rank: sha(JSON.stringify([r.seed, 'operator-stage2', q.id, arm])) }))).sort((a, b) => a.rank.localeCompare(b.rank)).slice(0, 10);
assert.equal(p.review_sample.length, complete ? 10 : 0);
for (const [i, x] of p.review_sample.entries()) {
  for (const key of ['question_id', 'arm', 'rank']) assert.equal(x[key], sample[i][key]);
  const q = p.paired.find(q => q.id === x.question_id), other = x.arm === 'closed' ? 'retrieval' : 'closed';
  assert.equal(x.target_answer_sha256, q[x.arm].sha256);
  assert.equal(x.comparison_answer_sha256, q[other].sha256);
  assert.equal(x.machine_verdict, q.judgments[x.arm].verdict);
  assert.ok(values.includes(x.operator_verdict));
  assert.equal(x.disagrees, x.machine_verdict !== x.operator_verdict);
  assert.match(x.note_sha256, /^[a-f0-9]{64}$/);
}
assert.equal(p.operator_reviews, p.review_sample.length);
assert.deepEqual(p.review.machine_counts, tally(p.review_sample.map(x => x.machine_verdict)));
assert.deepEqual(p.review.counts, tally(p.review_sample.map(x => x.operator_verdict)));
assert.equal(p.review.disagreements, p.review_sample.filter(x => x.disagrees).length);
assert.equal(p.review.adjudication, p.review.disagreements > 2 ? 'inconclusive' : 'passed');
assert.equal(p.verdict, p.review.adjudication === 'inconclusive' ? 'inconclusive' :
  p.machine_rule_pass ? 'passed, eligible for stage 3' : 'null, content or retrieval');
assert.equal(p.stage3_eligible, complete && p.review.adjudication === 'passed' && p.machine_rule_pass);
for (const [file, hash] of [['operator-project-stage2-review.json', p.review_sha256],
  ['operator-project-stage2-review.before-review.json', p.review_before_sha256]])
  assert.equal(r.private_artifacts.find(a => a.file === file).sha256, hash);
assert.deepEqual(r.protocol.nonconforming, prior.project.paired.filter(q => q.retrieval));
assert.ok(r.protocol.nonconforming.every(q => !q.judgments.closed && !q.judgments.retrieval));
assert.equal(r.protocol.operator_disposition.prior_judgments, 0);
assert.equal(r.protocol.recovery.exit, 0);
assert.equal(r.protocol.recovery.model_calls, 0);
assert.deepEqual(r.protocol.recovery.rerankers, [{ project: 'cross-encoder' }, { design: 'cross-encoder' }]);
if (r.protocol.first_treatment) {
  assert.ok(r.protocol.first_treatment.passed);
  assert.equal(r.protocol.first_treatment.queries, p.paired[0].queries.length);
  assert.deepEqual(r.protocol.first_treatment.rerankers, p.paired[0].queries.map(q => q.rerankers));
}
assert.equal(r.sensitivity.nonconforming_answers, 4);
assert.equal(r.sensitivity.judged, 0);
assert.equal(r.sensitivity.primary_includes_nonconforming, false);
const rest = tally(p.paired.slice(4).map(q => q.judgments.retrieval?.verdict));
for (const [field, v] of [['net_correct_range', 'correct'], ['additional_wrong_range', 'wrong']])
  assert.deepEqual(r.sensitivity[field], complete ? [rest[v] - p.counts.closed[v], rest[v] + 4 - p.counts.closed[v]] : null);
assert.equal(r.execution.calls, r.execution.attempts.length);
assert.equal(r.execution.calls, r.execution.author_calls + r.execution.answer_calls + r.execution.judge_calls);
assert.equal(r.execution.author_calls, 0);
assert.equal(r.execution.reported_cost_usd, r.execution.attempts.reduce((n, a) => n + (a.cost_usd ?? 0), 0));
assert.equal(r.execution.unknown_cost_calls, r.execution.attempts.filter(a => a.cost_usd === null).length);
assert.equal(r.execution.retries, r.execution.attempts.filter(a => a.attempt === 2).length);
assert.equal(r.execution.previous_reported_cost_usd, prior.execution.previous_reported_cost_usd + prior.execution.reported_cost_usd);
assert.ok(r.execution.previous_reported_cost_usd + r.execution.reported_cost_usd < r.execution.reported_cost_cap_usd);
const answerCount = p.paired.reduce((n, q) => n + Number(!!q.closed) + Number(!!q.retrieval), 0);
const judgeCount = p.paired.reduce((n, q) => n + Object.values(q.judgments).filter(Boolean).length, 0);
const markdown = [
  `Seed: \`${r.seed}\`. Fresh Stage 0: **passed**. Map drift: **none**.`, '',
  '| Half | Frozen questions | Question SHA-256 |', '|---|---:|---|',
  `| project | 40 | \`${p.question_sha256}\` |`, `| design | 40 | \`${d.questions.sha256}\` |`, '',
  '| Design pilot | Correct | Partly | Wrong | Unsupported |', '|---|---:|---:|---:|---:|',
  `| Machine | ${values.map(v => d.counts[v]).join(' | ')} |`,
  `| Delegated review | ${values.map(v => d.review.counts[v]).join(' | ')} |`, '',
  `Design review: ${d.operator_reviews} / 10; disagreements: ${d.review.disagreements}; adjudication: **${d.review.adjudication}**; verdict: **${d.verdict}**. Design paired answers: 0 / 60.`, '',
  `Project primary answers: ${answerCount} / 60; judgments: ${judgeCount} / 60; independent reviews: ${p.operator_reviews} / 10.`, '',
  '| Project arm | Correct | Partly | Wrong | Unsupported | Ungraded | Missing |', '|---|---:|---:|---:|---:|---:|---:|',
  ...['closed', 'retrieval'].map(arm => `| ${arm} | ${values.map(v => p.counts[arm][v]).join(' | ')} | ${p.paired.filter(q => q[arm] && !q.judgments[arm]).length} | ${p.paired.filter(q => !q[arm]).length} |`), '',
  `Net correct: ${p.net_correct ?? 'unmeasured'}; additional wrong: ${p.additional_wrong ?? 'unmeasured'}; machine six-net-correct rule: **${p.machine_rule_pass === null ? 'unmeasured' : p.machine_rule_pass ? 'passed' : 'not met'}**.`, '',
  '| Project review sample | Correct | Partly | Wrong | Unsupported |', '|---|---:|---:|---:|---:|',
  `| Machine | ${values.map(v => p.review.machine_counts[v]).join(' | ')} |`,
  `| Delegated review | ${values.map(v => p.review.counts[v]).join(' | ')} |`, '',
  `Project review: ${p.operator_reviews} / 10; disagreements: ${p.review.disagreements}; adjudication: **${p.review.adjudication}**; verdict: **${p.verdict}**.`, '',
  `Treatment queries: ${p.paired.reduce((n, q) => n + q.queries.length, 0)}; reads: ${p.paired.reduce((n, q) => n + q.reads.length, 0)}; source-segment sibling reads: ${p.paired.filter(q => q.source_read).length} / 30; questions with procedure deviations: ${p.paired.filter(q => q.protocol_faults.length).length}.`, '',
  `Sensitivity: four original BM25 answers retained, excluded from primary scoring and unjudged. Substituting their unknown verdicts gives net-correct bounds ${r.sensitivity.net_correct_range?.join(' to ') ?? 'unmeasured'} and additional-wrong bounds ${r.sensitivity.additional_wrong_range?.join(' to ') ?? 'unmeasured'}; this is not a BM25 effect estimate.`, '',
  '| Half | Live hash | Snapshot entries / excluded |', '|---|---|---:|',
  ...Object.entries(r.maps).map(([half, h]) => `| ${half} | \`${h.map.hash}\` | ${p.snapshots.halves[half].entries} / ${p.snapshots.halves[half].excluded} |`), '',
  `New calls: ${r.execution.answer_calls} answer, ${r.execution.judge_calls} judge; retries: ${r.execution.retries}.`, '',
  `New reported cost: USD ${r.execution.reported_cost_usd.toFixed(6)}; prior reported cost: USD ${r.execution.previous_reported_cost_usd.toFixed(6)}. Unknown dollar cost: ${r.execution.unknown_cost_calls} new calls and ${r.execution.previous_unknown_cost_calls} prior calls.`, '',
  `Private artifacts sealed: ${r.private_artifacts.length}. Completed review SHA-256: \`${p.review_sha256}\`.`, '',
  `Pre-review packet SHA-256: \`${p.review_before_sha256}\`.`,
].join('\n');
if (!process.argv.includes('--markdown')) assert.ok(readFileSync(join(root, '../design-map-retest.md'), 'utf8').includes(markdown), 'recovery report differs from aggregates');
console.log(markdown);
console.log('\nPASS: authorized recovery, retained answers, review gate, primary counts, sensitivity and hashes agree.');

const privateIndex = process.argv.indexOf('--private');
if (privateIndex !== -1) {
  const dir = join(process.argv[privateIndex + 1], r.private_subdir), old = dirname(dir);
  const local = f => read(join(dir, f));
  const resultPath = (id, arm) => join(arm === 'closed' && Number(id.split('-').at(-1)) <= 14 ? old : dir, `paired-${id}-${arm}.result.json`);
  for (const a of r.private_artifacts) {
    const bytes = readFileSync(join(dir, a.file));
    assert.equal(bytes.length, a.bytes, a.file);
    assert.equal(sha(bytes), a.sha256, a.file);
  }
  assert.equal(sha(readFileSync(join(old, 'operator-design-stage1-review.json'))), d.review_sha256);
  assert.equal(sha(readFileSync(join(root, 'recovery-model-digests.json'))), sha(readFileSync(join(dir, 'model-digests.json'))));
  assert.equal(sha(readFileSync(join(dirname(old), 'project-questions.json'))), p.question_sha256);
  const questions = read(join(dirname(old), 'project-questions.json')).questions;
  const order = existsSync(join(dir, 'paired-judge-order.json')) ? local('paired-judge-order.json') : [];
  const jsonl = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  for (const q of p.paired) {
    const question = questions.find(x => x.id === q.id);
    assert.equal(sha(question.question), q.question_sha256);
    assert.equal(sha(question.answer_key), q.key_sha256);
    for (const arm of ['closed', 'retrieval']) {
      if (q[arm]) assert.equal(sha(read(resultPath(q.id, arm)).value.answer), q[arm].sha256);
      if (q.judgments[arm]) {
        const label = order.find(x => x.id === q.id && x.arm === arm).label, j = local(label + '.result.json');
        assert.equal(j.value.verdict, q.judgments[arm].verdict);
        assert.equal(sha(j.value.reason), q.judgments[arm].reason_sha256);
        const prompt = readFileSync(join(dir, label + '.prompt.txt'), 'utf8');
        assert.ok(prompt.endsWith(`Question: ${question.question}\n\nAnswer key:\n${question.answer_key}\n\nAnswer:\n${read(resultPath(q.id, arm)).value.answer}`));
      }
    }
    if (!q.retrieval) continue;
    const logs = jsonl(`paired-${q.id}-retrieval.query-log.jsonl`).filter(x => x.tool === 'search');
    const trace = jsonl(`paired-${q.id}-retrieval.retrieval.jsonl`), searches = trace.filter(x => x.request.params.name === 'search');
    assert.equal(logs.length, q.queries.length);
    assert.equal(searches.length, q.queries.length);
    for (const [i, query] of q.queries.entries()) {
      assert.equal(sha(logs[i].query), query.query_sha256);
      assert.deepEqual(logs[i].reranker, query.rerankers);
      assert.equal(query.logged_rows, logs[i].top10.length);
      assert.equal(query.vector_ranked_rows, logs[i].top10.filter(x => x.vector_rank != null).length);
      assert.equal(query.reranked_rows, logs[i].top10.filter(x => x.rerank_score != null).length);
      assert.deepEqual(JSON.parse(searches[i].response.result.content[0].text).map(x => ({ source: x.map, code_sha256: sha(x.code) })), query.returned);
    }
    assert.deepEqual(trace.filter(x => x.request.params.name === 'get').map(x => sha(x.request.params.arguments.code)), q.reads.map(x => x.code_sha256));
  }
  const launches = r.execution.attempts.map(a => local(`${a.label}.launch-${a.attempt}.json`));
  assert.equal(new Set(launches.map(x => x.cwd)).size, launches.length, 'fresh isolated working directories');
  for (const [i, q] of p.paired.entries()) {
    if (i < 4 && q.retrieval) {
      const name = `paired-${q.id}-retrieval.prompt.txt`;
      assert.equal(readFileSync(join(dir, name), 'utf8'), readFileSync(join(old, name), 'utf8'), 'replacement prompt changed');
    }
    if (i < 4 || !q.closed || !q.retrieval) continue;
    const [first, second] = q.order.map(arm => local(`paired-${q.id}-${arm}.launch-1.json`));
    assert.ok(Date.parse(second.at) > Date.parse(first.at), 'alternating arm order');
  }
  for (const a of r.execution.attempts) {
    const launch = local(`${a.label}.launch-${a.attempt}.json`);
    assert.equal(launch.effort, 'high');
    if (a.label !== 'paired-project-11-retrieval') assert.ok(Date.parse(launch.at) >= Date.parse(r.protocol.first_treatment.at), 'first treatment proof precedes later calls');
    assert.deepEqual(local(`${a.label}.headroom-${a.attempt}.json`).block, []);
    if (launch.provider === 'codex') {
      for (const flag of ['--ephemeral', '--ignore-user-config', '--ignore-rules', 'features.shell_tool=false', 'features.unified_exec=false', 'project_doc_max_bytes=0']) assert.ok(launch.args.includes(flag));
      if (a.label.endsWith('-retrieval')) assert.ok(launch.args.some(x => x.startsWith('mcp_servers.study.env.ORBIT_DESIGN_MAP_RUNTIME=')));
    }
    if (launch.provider === 'claude') {
      for (const flag of ['--setting-sources', '--strict-mcp-config', '--no-session-persistence', '--tools']) assert.ok(launch.args.includes(flag));
    }
    assert.deepEqual({ ...local(a.label + '.attempts.json').find(x => x.attempt === a.attempt), label: a.label }, a);
  }
  if (p.review_sha256) {
    const packet = local('operator-project-stage2-review.json');
    const before = local('operator-project-stage2-review.before-review.json');
    assert.equal(sha(readFileSync(join(dir, 'operator-project-stage2-review.json'))), p.review_sha256);
    assert.equal(sha(readFileSync(join(dir, 'operator-project-stage2-review.before-review.json'))), p.review_before_sha256);
    assert.equal(sha(JSON.stringify(packet.review)), p.review.review_metadata_sha256);
    assert.equal(packet.review.at, p.review.completed_at);
    assert.match(packet.review.by, /claude \(delegated by the operator, 2026-10-30\)/);
    assert.equal(p.review.delegated_to, 'Claude');
    assert.equal(p.review.authorized_at, '2026-10-30');
    assert.equal(p.review.reviewer_model, null, 'delegated review did not record an exact model pin');
    for (const key of Object.keys(before).filter(k => !['review', 'items'].includes(k)))
      assert.deepEqual(packet[key], before[key], `review packet changed: ${key}`);
    assert.equal(packet.items.length, 10);
    assert.equal(before.items.length, 10);
    for (const [i, item] of packet.items.entries()) {
      const x = p.review_sample[i];
      for (const key of Object.keys(before.items[i]).filter(k => !['operator_verdict', 'operator_note'].includes(k)))
        assert.deepEqual(item[key], before.items[i][key], `review input changed: ${key}`);
      assert.equal(item.id, x.review_id);
      assert.equal(item.rank, x.rank);
      assert.equal(sha(item.target_answer), x.target_answer_sha256);
      assert.equal(sha(item.comparison_answer), x.comparison_answer_sha256);
      assert.equal(before.items[i].operator_verdict, null);
      assert.equal(item.operator_verdict, x.operator_verdict);
      assert.ok(item.operator_note.trim());
      assert.equal(sha(item.operator_note), x.note_sha256);
      for (const key of ['arm', 'condition', 'machine_verdict', 'question_id']) assert.ok(!Object.hasOwn(item, key));
    }
  }
  console.log('PASS: private recovery artifacts, primary answers, blind judgments, query logs and review packet agree.');
}
