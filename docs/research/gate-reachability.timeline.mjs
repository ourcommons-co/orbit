// The scratch timeline reader behind the gate study's "What bounds ci-ok" table (RS-MVEMUCQO4FEG, 2026-10-20). Per
// run and attempt in a gate-reachability.collect.mjs JSON: each job's start and end in seconds after the run was
// created, the last test job to finish before ci-ok and its lead over the next, and ci-ok's end.
//   usage: node docs/research/gate-reachability.timeline.mjs <runs.json>
import { readFileSync } from 'node:fs';
const file = process.argv[2];
if (!file) { console.error('usage: node gate-reachability.timeline.mjs <runs.json>'); process.exit(2); }
const runs = JSON.parse(readFileSync(file, 'utf8'));
const at = (base, t) => (t ? Math.round((Date.parse(t) - Date.parse(base)) / 1000) : null);
for (const r of runs) for (const a of r.detail) {
  const base = a.attempt === 1 ? r.created_at : a.jobs.filter((j) => j.started_at).map((j) => j.started_at).sort()[0];
  const jobs = a.jobs.filter((j) => j.conclusion !== 'skipped' && j.started_at).map((j) => ({ name: j.name, start: at(base, j.started_at), end: at(base, j.completed_at), conclusion: j.conclusion }));
  const tests = jobs.filter((j) => /^test/.test(j.name)).sort((x, y) => y.end - x.end);
  const ci = jobs.find((j) => j.name === 'ci-ok');
  console.log(`run ${r.id} attempt ${a.attempt} (from ${a.attempt === 1 ? 'run created' : 'first job start'}):`,
    jobs.sort((x, y) => x.start - y.start).map((j) => `${j.name.replace('ubuntu-latest, ', 'u')} ${j.start}-${j.end}${j.conclusion === 'success' ? '' : ' ' + j.conclusion}`).join('; '),
    `| last: ${tests[0].name} by ${tests[0].end - tests[1].end}s over ${tests[1].name} | ci-ok end ${ci?.end}`);
}
