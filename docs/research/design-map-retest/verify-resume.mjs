// Recompute the resumed report from public aggregates; optionally recount sealed private records.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routeDomains } from '../../../lib/design-map-routing.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const r = read(join(root, 'resume.json')), old = read(join(root, r.previous_record));
const p = r.stage0.procedure, project = r.halves.project, design = r.halves.design;
assert.equal(r.seed, 'design-map-retest-20261028');
assert.equal(r.stage0.status, 'passed');
assert.ok(r.stage0.operator_named && r.stage0.config_keys_present);
assert.equal(r.stage0.config_check_exit, 0);
assert.equal(p.render_exit, 0);
assert.equal(p.procedure_rendered, true);
assert.equal(p.missing_kind, 0);
assert.equal(Object.values(p.kind_counts).reduce((a, b) => a + b, 0), p.task_count);
assert.equal(p.without_required_route, p.kind_counts.docs);
assert.ok(p.selected_required_domains > 0);
for (const [half, h] of Object.entries(r.halves)) {
  assert.equal(h.map.hash, h.map.split_hash);
  assert.equal(h.map.hash, h.map.metadata_hash);
  assert.equal(h.map.fault_count, 0);
  assert.ok(h.map.split_reproduced && h.map.all_codes_exist);
  assert.equal(h.map.held_out, Math.floor(h.map.entries * h.map.held_out_pct / 100));
  assert.equal(h.map.hash, old.halves[half].map.hash);
  assert.equal(h.stage1.hash, h.map.hash);
  assert.equal(h.stage1.held_out_sha256, h.map.held_out_sha256);
  assert.equal(h.stage1.drift, false);
  assert.ok(h.stage1.split_reproduced);
  assert.equal(h.search.exit, 0);
  assert.ok(h.search.rows > 0 && h.search.query_log_rows > 0);
  assert.equal(h.search.applies_when, h.search.rows);
  assert.equal(h.search.reranker, 'cross-encoder');
  assert.equal(h.stage1.answers, h.stage1.pilot.length);
  assert.equal(h.stage1.judgments, h.stage1.pilot.length);
  assert.equal(h.stage1.operator_rejudgments, 0);
  // No unreviewed pilot can silently become eligibility for the paired stage.
  assert.equal(h.stage2.status, 'not run');
  assert.equal(h.stage2.map_hash, null);
  for (const key of ['closed_answers', 'retrieval_answers', 'judgments', 'retrieval_records']) assert.equal(h.stage2[key], 0);
}
assert.equal(project.questions.frozen_count, 40);
assert.equal(project.questions.exclusions, 0);
assert.equal(project.stage1.answers, 10);
assert.equal(project.stage1.correct, project.stage1.pilot.filter(q => q.verdict === 'correct').length);
assert.equal(project.stage1.operator_sample, 10);
assert.equal(project.verdict, 'pending operator adjudication');
assert.equal(new Set(project.stage1.pilot.map(q => q.id)).size, 10);
for (const q of project.stage1.pilot) {
  assert.ok(['correct', 'partly', 'wrong', 'unsupported'].includes(q.verdict));
  for (const key of ['question_sha256', 'key_sha256', 'answer_sha256', 'judge_reason_sha256']) assert.match(q[key], /^[a-f0-9]{64}$/);
  for (const key of ['answer_attempts', 'judge_attempts']) assert.ok(q[key] >= 1 && q[key] <= 2);
}
assert.equal(design.questions.frozen_count, 0);
assert.equal(design.questions.frozen_sha256, null);
assert.equal(design.questions.exclusions_reviewed, false);
assert.equal(design.stage1.correct, null);
assert.equal(design.source_access.located_files, 0);
assert.equal(design.verdict, 'blocked before question authoring');
assert.equal(r.model_plan.answer.model, 'gpt-6.1-sol');
assert.equal(r.model_plan.answer.effort, 'high');
assert.equal(r.model_plan.judge.model, 'claude-sonnet-5-5');
assert.notEqual(r.model_plan.answer.provider, r.model_plan.judge.provider);
assert.equal(r.execution.answer_calls, project.stage1.answers);
assert.equal(r.execution.judge_calls, project.stage1.judgments);
assert.equal(r.execution.retries, 0);
assert.equal(r.execution.headroom_blocks, 0);
assert.ok(r.execution.reported_cost_usd < r.execution.additional_reported_cost_cap_usd);
assert.equal(sha(readFileSync(join(root, 'resume-model-digests.json'))), r.private_artifacts.find(a => a.file === 'model-digests.json').sha256);

const lines = [
  `Seed: \`${r.seed}\`. Resumed Stage 0: **${r.stage0.status}**.`, '',
  `Backlog rows: ${p.task_count}; missing kind: ${p.missing_kind}; without a required route: ${p.without_required_route} (docs).`, '',
  '| Half | Entries / held out / eligible | Search rows / with applies_when | Frozen questions | Pilot answers / missing | Machine correct | Paired answers / unrun slots | Verdict |',
  '|---|---:|---:|---:|---:|---:|---:|---|',
];
for (const [half, h] of Object.entries(r.halves)) lines.push(`| ${half} | ${h.map.entries} / ${h.map.held_out} / ${h.map.eligible} | ${h.search.rows} / ${h.search.applies_when} | ${h.questions.frozen_count} | ${h.stage1.answers} / ${10 - h.stage1.answers} | ${h.stage1.correct ?? 'not scored'} | 0 / 60 | ${h.verdict} |`);
lines.push('', '| Half | Stage 0 and Stage 1 entry hash | Frozen question file SHA-256 |', '|---|---|---|');
for (const [half, h] of Object.entries(r.halves)) lines.push(`| ${half} | \`${h.map.hash}\` | ${h.questions.frozen_sha256 ? `\`${h.questions.frozen_sha256}\`` : 'unset'} |`);
const counts = Object.fromEntries(['correct', 'partly', 'wrong', 'unsupported'].map(v => [v, project.stage1.pilot.filter(q => q.verdict === v).length]));
lines.push('', `Project machine judgments: ${Object.entries(counts).map(([v, n]) => `${n} ${v}`).join('; ')}. Operator reviews: 0 / 10.`, '',
  `Retrieval: ${r.stage0.retrieval.embed_model}; ${r.stage0.retrieval.model}; window ${r.stage0.retrieval.k}; Jev enabled: ${r.stage0.retrieval.jev_enabled}.`, '',
  `Model calls: ${r.execution.author_calls} author, ${r.execution.answer_calls} answer, ${r.execution.judge_calls} judge; retries: ${r.execution.retries}; provider blocks: ${r.execution.headroom_blocks}.`, '',
  `Reported model cost: USD ${r.execution.reported_cost_usd.toFixed(6)}; ${r.execution.unknown_cost_calls} calls have unknown dollar cost. Private artifacts sealed: ${r.private_artifacts.length}.`);
const markdown = lines.join('\n');
if (!process.argv.includes('--markdown')) assert.ok(readFileSync(join(root, 'resume-report.md'), 'utf8').includes(markdown), 'resumed report differs from committed evidence');
console.log(markdown);
console.log('\nPASS: resumed counts, hashes, machine judgments and pending gates agree.');

const index = process.argv.indexOf('--private');
if (index !== -1) {
  const dir = join(process.argv[index + 1], r.private_subdir);
  // The operator filled the review in place. Its unfilled predecessor was reconstructed
  // byte-for-byte and checked against the original committed digest before preservation.
  const historical = file => file === 'operator-stage1-review.json' ? 'operator-stage1-review.before-review.json' : file;
  const local = file => read(join(dir, historical(file)));
  for (const a of r.private_artifacts) {
    const bytes = readFileSync(join(dir, historical(a.file)));
    assert.equal(bytes.length, a.bytes, `${a.file}: bytes`);
    assert.equal(sha(bytes), a.sha256, `${a.file}: hash`);
  }
  const manifest = local('manifest.json'), tasks = local('backlog-list.json').data;
  assert.ok(manifest.operator_named);
  for (const [a, b] of [['designMap', 'dir'], ['designMap', 'log'], ['projectMap', 'dir']]) assert.ok(manifest.config[a]?.[b]);
  assert.equal(tasks.length, p.task_count);
  assert.equal(tasks.filter(t => !t.kind).length, p.missing_kind);
  assert.equal(tasks.filter(t => !routeDomains(t, manifest.config.designMap.routing).required.length).length, p.without_required_route);
  const brief = readFileSync(join(dir, 'brief.stdout'), 'utf8');
  for (const text of ['## Design map (a bugfix)', '1. **Consult the design map', '2. **Project map first:', '3. **Read only fitting results:', '4. **Stop:']) assert.ok(brief.includes(text));
  for (const [half, key] of [['project', 'projectMap'], ['design', 'designMap']]) {
    const h = r.halves[half], meta = local(`${key}-map.json`), eligible = local(`${half}-eligible.json`), selected = local(`${half}-selected.json`);
    assert.equal(meta.hash, h.map.hash);
    assert.equal(meta.held_out.length, h.map.held_out);
    assert.equal(sha(JSON.stringify([...meta.held_out].sort())), h.map.held_out_sha256);
    assert.equal(eligible.length, h.map.eligible);
    for (const e of eligible) {
      assert.ok(meta.held_out.includes(e.code));
      assert.equal(e.rank, sha(JSON.stringify([r.seed, e.code])));
    }
    assert.deepEqual([...eligible].sort((a, b) => a.rank.localeCompare(b.rank)), eligible);
    assert.deepEqual(selected.map(e => e.entry.code), eligible.slice(0, 40).map(e => e.code));
    const rows = local(`${half}-search.stdout`), logs = local('query-log.json').filter(l => Object.hasOwn(l.reranker, half));
    assert.equal(rows.length, h.search.rows);
    assert.equal(rows.filter(row => row.applies_when).length, h.search.applies_when);
    assert.equal(logs.length, h.search.query_log_rows);
    for (const log of logs) assert.equal(log.reranker[half], h.search.reranker);
  }
  const frozen = local('project-questions.json'), order = local('judge-order.json');
  assert.equal(frozen.questions.length, project.questions.frozen_count);
  assert.equal(sha(readFileSync(join(dir, 'project-questions.json'))), project.questions.frozen_sha256);
  const sourcePackets = local('project-sources.json'), eligible = local('project-eligible.json');
  for (const [i, q] of frozen.questions.entries()) {
    assert.equal(q.code, eligible[i].code);
    assert.equal(q.selection_rank, eligible[i].rank);
    assert.equal(q.source_sha256, sourcePackets[i].source_sha256);
    assert.ok(q.applicable && !q.exclusion_reason);
    assert.ok(q.source_lines[0] >= Math.max(1, q.citation.lines[0] - 3));
    assert.ok(q.source_lines[1] <= q.citation.lines[1] + 3);
  }
  const plan = readFileSync(join(dir, 'answer-plan.md'), 'utf8');
  assert.match(plan, /provider: codex/);
  assert.match(plan, /model: "gpt-6\.1-sol"/);
  assert.match(plan, /reasoning_effort: high/);
  const sessions = new Set();
  for (const q of project.stage1.pilot) {
    const source = frozen.questions.find(s => s.id === q.id), answer = local(`pilot-${q.id}.result.json`), judge = local(`${order.find(o => o.id === q.id).label}.result.json`);
    assert.equal(sha(source.question), q.question_sha256);
    assert.equal(sha(source.answer_key), q.key_sha256);
    assert.equal(sha(answer.value.answer), q.answer_sha256);
    assert.equal(sha(judge.value.reason), q.judge_reason_sha256);
    assert.equal(judge.value.verdict, q.verdict);
    assert.equal(answer.model, r.model_plan.answer.model);
    assert.equal(answer.effort, r.model_plan.answer.effort);
    assert.equal(judge.model, r.model_plan.judge.model);
    const launch = local(`pilot-${q.id}.launch-1.json`);
    assert.ok(Date.parse(launch.at) >= Date.parse(project.questions.frozen_at));
    for (const flag of ['--ignore-user-config', '--ignore-rules', '--ephemeral', 'project_doc_max_bytes=0', 'features.shell_tool=false', 'features.unified_exec=false']) assert.ok(launch.args.includes(flag));
    const events = readFileSync(join(dir, `pilot-${q.id}.stdout-1`), 'utf8').trim().split('\n').map(JSON.parse);
    sessions.add(events.find(e => e.type === 'thread.started').thread_id);
    for (const event of events.filter(e => e.item)) assert.equal(event.item.type, 'agent_message', 'closed-book session used a tool');
  }
  assert.equal(sessions.size, 10, 'answer sessions were reused');
  const sample = local('operator-stage1-review.json').items;
  assert.equal(sample.length, 10);
  assert.ok(sample.every(q => q.operator_verdict === null));
  const expectedSample = frozen.questions.slice(0, 10).map(q => ({ q,
    rank: sha(JSON.stringify([r.seed, 'operator-stage1', q.id])),
  })).sort((a, b) => a.rank.localeCompare(b.rank));
  for (const [i, { q, rank }] of expectedSample.entries()) {
    assert.equal(sample[i].rank, rank);
    assert.equal(sample[i].question, q.question);
    assert.equal(sample[i].key, q.answer_key);
    assert.equal(sha(sample[i].answer), project.stage1.pilot.find(a => a.id === q.id).answer_sha256);
  }
  const attempts = r.private_artifacts.filter(a => a.file.endsWith('.attempts.json')).flatMap(a => local(a.file));
  assert.equal(attempts.length, r.execution.author_calls + r.execution.answer_calls + r.execution.judge_calls + r.execution.retries);
  assert.equal(attempts.reduce((n, a) => n + (a.cost_usd ?? 0), 0), r.execution.reported_cost_usd);
  console.log('PASS: resumed private bytes, selection, freeze-before-answer, isolated sessions, judgments and operator packet agree.');
}
