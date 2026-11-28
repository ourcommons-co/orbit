// The scratch collector behind gate-reachability.json, kept beside the study (RS-MVEMUCQO4FEG, 2026-10-20). Per run
// and attempt: each test job's functional and whole-job seconds, its CI_TIMING per-file rows (count, serial sum, the
// five longest) and printed parallelism, and run created to ci-ok. Reads the Actions API through gh.
//   usage: node docs/research/gate-reachability.collect.mjs <out.json> <run id>...   [GITHUB_REPOSITORY=owner/name]
// The repository comes from GITHUB_REPOSITORY or `gh repo view`. CH-MVFXPHQSKJDS turns this into a tested helper.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const gh = (args) => { const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 256 << 20 }); if (r.status) throw new Error(`gh ${args.join(' ')}: ${r.stderr}`); return r.stdout; };
const repo = process.env.GITHUB_REPOSITORY || gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
const api = (path) => gh(['api', path]);
const secs = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 1000);
const [out, ...ids] = process.argv.slice(2);
if (!out || !ids.length) { console.error('usage: node gate-reachability.collect.mjs <out.json> <run id>...'); process.exit(2); }
const runs = [];
for (const id of ids) {
  const run = JSON.parse(api(`repos/${repo}/actions/runs/${id}`));
  const attempts = [];
  for (let n = 1; n <= run.run_attempt; n++) {
    const jobs = JSON.parse(api(`repos/${repo}/actions/runs/${id}/attempts/${n}/jobs?per_page=100`)).jobs;
    attempts.push({ attempt: n, jobs: jobs.map((j) => {
      const fn = j.steps?.find((s) => /functional/i.test(s.name));
      const rec = { name: j.name, id: j.id, conclusion: j.conclusion, started_at: j.started_at, completed_at: j.completed_at,
        whole_s: j.started_at && j.completed_at ? secs(j.started_at, j.completed_at) : null,
        functional_s: fn?.started_at && fn?.completed_at ? secs(fn.started_at, fn.completed_at) : null };
      if (/^test/.test(j.name) && j.conclusion !== 'skipped') {
        const log = spawnSync('gh', ['api', `repos/${repo}/actions/jobs/${j.id}/logs`], { encoding: 'utf8', maxBuffer: 256 << 20 }).stdout ?? '';
        const rows = [];
        for (const line of log.split('\n')) { const at = line.indexOf('CI_TIMING {'); if (at >= 0) { try { rows.push(JSON.parse(line.slice(at + 10))); } catch { /* partial */ } } }
        rec.files = rows.length;
        rec.serial_s = Math.round(rows.reduce((a, r) => a + r.duration_ms, 0) / 1000);
        rec.longest = rows.sort((a, b) => b.duration_ms - a.duration_ms).slice(0, 5).map((r) => [r.file.replace('tests/', ''), Math.round(r.duration_ms / 100) / 10]);
        const par = log.match(/"parallelism":(\d+)/); if (par) rec.parallelism = Number(par[1]);
      }
      return rec;
    }) });
  }
  const last = attempts.at(-1).jobs.find((j) => j.name === 'ci-ok');
  runs.push({ id: Number(id), pr: run.pull_requests?.[0]?.number ?? null, head: run.head_sha, event: run.event, created_at: run.created_at,
    attempts: run.run_attempt, run_to_ci_ok_s: last?.completed_at ? secs(run.created_at, last.completed_at) : null, detail: attempts });
}
writeFileSync(out, JSON.stringify(runs, null, 1));
for (const r of runs) {
  console.log(`run ${r.id} PR #${r.pr} attempts ${r.attempts} run->ci-ok ${r.run_to_ci_ok_s}s`);
  for (const a of r.detail) for (const j of a.jobs.filter((j) => /^test/.test(j.name) && j.conclusion !== 'skipped'))
    console.log(`  a${a.attempt} ${j.name}: ${j.conclusion} functional ${j.functional_s}s whole ${j.whole_s}s serial ${j.serial_s}s files ${j.files} par ${j.parallelism ?? '?'} | ${j.longest.map(([f, s]) => `${f} ${s}`).join(', ')}`);
}
