// Hand-built API facts: execution 1 succeeds on Ubuntu, execution 2 repairs macOS.
export const SHA = 'a'.repeat(40), TREE = 'b'.repeat(40), BASE = 'c'.repeat(40), BLOB = 'd'.repeat(40);
export const required = [
  'test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test (ubuntu-latest, 3)',
  'test (ubuntu-latest, 4)', 'test (ubuntu-latest, 5)', 'test (ubuntu-latest, 6)',
  'test-macos',
];
export function proofFacts() {
  const run = { id: 42, event: 'pull_request', path: '.github/workflows/test.yml', head_sha: SHA,
    status: 'completed', conclusion: 'success', run_attempt: 2, created_at: '2026-10-15T08:00:00Z', updated_at: '2026-10-15T08:40:00Z' };
  const attempts = [1, 2].map(k => ({ ...run, run_attempt: k, run_started_at: `2026-10-15T08:${k === 1 ? '00' : '30'}:00Z`, updated_at: `2026-10-15T08:${k === 1 ? '20' : '40'}:00Z` }));
  const job = (name, id, k, conclusion = 'success') => ({ id, name, run_id: 42, head_sha: SHA, run_attempt: k,
    status: 'completed', conclusion, started_at: `2026-10-15T08:${k === 1 ? '01' : '31'}:00Z`, completed_at: `2026-10-15T08:${k === 1 ? '10' : '39'}:00Z` });
  const core = ['test (ubuntu-latest, 1)', 'test (ubuntu-latest, 2)', 'test-macos'];
  const first = [job('scope', 1, 1), ...core.map((n, i) => job(n, i + 2, 1, i === 2 ? 'failure' : 'success'))];
  const second = [...first.slice(0, 3).map(j => ({ ...j, id: j.id + 10, run_attempt: 2 })), job('test-macos', 14, 2)];
  // Append shards 3..6 carried listings so existing negative fixtures keep targeting the same execution indices.
  const extras = [3, 4, 5, 6].flatMap((n, i) => {
    const base = job(`test (ubuntu-latest, ${n})`, 5 + i, 1);
    return [base, { ...base, id: 15 + i, run_attempt: 2 }];
  });
  const jobs = [...first, ...second, ...extras];
  return { reuse: { enabled: true, state: 'enabled' }, target: { sha: 'e'.repeat(40), tree: TREE, head: SHA },
    runs: [run], attempts, jobPages: [{ total_count: jobs.length, jobs }], runAfter: structuredClone(run),
    artifacts: [{ id: 99, name: 'tested-tree', expired: false }],
    record: { schema: 'tested-tree/1', run_id: 42, writer_attempt: 1, head_sha: SHA, base_sha: BASE, merge_sha: 'f'.repeat(40), tested_tree: TREE, workflow_blob: BLOB },
    reconstruction: { tree: TREE, workflowBlob: BLOB } };
}
export const ambiguous = {
  'missing started_at': f => { delete f.jobPages[0].jobs[1].started_at; },
  'missing completed_at': f => { delete f.jobPages[0].jobs[1].completed_at; },
  'unparsable started_at': f => { f.jobPages[0].jobs[1].started_at = 'yesterday'; },
  'unparsable completed_at': f => { f.jobPages[0].jobs[1].completed_at = 'yesterday'; },
  'identical timestamps with conflicting conclusion': f => { f.jobPages[0].jobs[5].conclusion = 'failure'; },
  'overlapping executions': f => { f.jobPages[0].jobs[5].completed_at = '2026-10-15T08:11:00Z'; },
  'execution predates every attempt': f => { f.jobPages[0].jobs[1].started_at = '2026-10-15T07:59:00Z'; },
  'execution in gap between attempts': f => { f.jobPages[0].jobs[7].started_at = '2026-10-15T08:25:00Z'; },
  'execution straddles attempt boundary': f => { f.jobPages[0].jobs[1].completed_at = '2026-10-15T08:32:00Z'; },
  'missing attempt start': f => { delete f.attempts[0].run_started_at; },
  'unparsable attempt start': f => { f.attempts[0].run_started_at = 'invalid'; },
  'unordered attempts': f => { f.attempts.reverse(); },
  'equal attempt starts': f => { f.attempts[1].run_started_at = f.attempts[0].run_started_at; },
  'fewer attempts than run_attempt': f => { f.attempts.pop(); },
  'writer_attempt exceeds run_attempt': f => { f.record.writer_attempt = 3; },
};
