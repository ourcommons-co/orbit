// Sorts each main push run of test.yml into the five classes of docs/research/ci-push-retest.md.
// Usage: node analyze.mjs <cache dir> <repository checkout> <out.json>. Reads collect.mjs's cache; fetches (and caches)
// the jobs and scope log of each push run and of each matched pull_request run, read-only.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [D, REPO, OUT] = process.argv.slice(2);
const sh = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 << 20, ...o }); if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}: ${r.stderr}`); return r.stdout; };
const cached = (file, fn) => { const p = `${D}/${file}`; if (existsSync(p)) return readFileSync(p, 'utf8'); const v = fn(); writeFileSync(p, v); return v; };
const jsonl = f => readFileSync(`${D}/${f}`, 'utf8').trim().split('\n').map(JSON.parse);
const jobs = id => JSON.parse(cached(`jobs/${id}.json`, () => JSON.stringify(JSON.parse(`[${sh('gh', ['api', '--paginate', `${R}/runs/${id}/jobs?filter=all&per_page=100`, '-q', '.jobs[]']).trim().split('\n').join(',')}]`))));
const log = jobId => { try { return cached(`logs/${jobId}.txt`, () => sh('gh', ['api', '--allow-escape-sequences', `${R}/jobs/${jobId}/logs`])); } catch { return null; } };
const R = `repos/${sh('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']).trim()}/actions`;
const git = (...a) => sh('git', ['-C', REPO, ...a]).trim();
const SHARDS = [1, 2, 3].map(n => `test (ubuntu-latest, ${n})`);
const dur = j => j.started_at && j.completed_at ? Math.max(0, Date.parse(j.completed_at) - Date.parse(j.started_at)) : 0;
const linux = j => !(j.labels ?? []).some(l => /macos/i.test(l));
const ran = j => j.conclusion && j.conclusion !== 'skipped' && dur(j) > 0;
const billed = js => js.filter(linux).reduce((s, j) => s + (ran(j) ? Math.ceil(dur(j) / 60000) : 0), 0);
const exact = js => js.filter(linux).reduce((s, j) => s + dur(j), 0) / 60000;
const latestScope = js => js.filter(j => j.name === 'scope').sort((a, b) => b.run_attempt - a.run_attempt)[0];
const scopeLine = text => {
  if (!text) return null;
  const lines = text.split('\n').map(l => l.replace(/^\S+Z /, ''));
  const i = lines.findIndex(l => /^backlog-only: (true|false); proven: /.test(l));
  if (i < 0) return null;
  const m = lines[i].match(/^backlog-only: (\w+); proven: (\w+) via (\S+); ci\.reuse: (\S+)/);
  let reason = null; try { reason = JSON.parse(lines[i + 1]).reason ?? null; } catch {}
  return { line: lines[i].trim(), backlog_only: m[1] === 'true', proven: m[2] === 'true', via: m[3], reuse: m[4], reason };
};
const push = jsonl('push.jsonl'), pr = jsonl('pr.jsonl');
const arts = JSON.parse(readFileSync(`${D}/artifacts.json`, 'utf8'));
const greenPr = pr.filter(r => r.conclusion === 'success');
const record = new Map(), noRecord = [];
for (const r of greenPr) {
  const a = arts.filter(a => a.run === r.id).map(a => existsSync(`${D}/art/${a.id}.json`) ? JSON.parse(readFileSync(`${D}/art/${a.id}.json`, 'utf8')) : null).filter(Boolean);
  if (a.length) record.set(r.id, a.at(-1)); else noRecord.push(r);
}
const byTree = new Map();
for (const [id, a] of record) { if (!byTree.has(a.tested_tree)) byTree.set(a.tested_tree, []); byTree.get(a.tested_tree).push(greenPr.find(r => r.id === id)); }
const prDetail = r => {
  const js = jobs(r.id), shards = SHARDS.map(n => js.filter(j => j.name === n).sort((a, b) => b.run_attempt - a.run_attempt)[0]);
  const matrix = shards.every(j => j && j.conclusion === 'success');
  const pre = js.filter(j => j.name === 'prescreen').sort((a, b) => b.run_attempt - a.run_attempt)[0];
  const sc = latestScope(js), text = sc && log(sc.id);
  const t = text?.split('\n').map(l => l.replace(/^\S+Z /, '')).find(l => /^tests=\[/.test(l));
  return { id: r.id, head_sha: r.head_sha, path: matrix ? 'matrix' : pre?.conclusion === 'success' ? 'prescreen' : 'other',
    prescreen_files: t ? JSON.parse(t.slice(6)).length : null, fall_open: /fall_open=true/.test(text ?? '') };
};
const runs = [];
for (const p of push) {
  const js = jobs(p.id), sc = latestScope(js), s = sc ? scopeLine(log(sc.id)) : null;
  const tree = git('rev-parse', `${p.head_sha}^{tree}`);
  let second = null; try { second = git('rev-parse', '--verify', '-q', `${p.head_sha}^2`); } catch {}
  const matrixRan = js.some(j => SHARDS.includes(j.name) && ran(j));
  const row = { id: p.id, sha: p.head_sha, tree, second_parent: second, created_at: p.created_at, conclusion: p.conclusion, run_attempt: p.run_attempt,
    scope: s?.line ?? null, proof_reason: s?.reason ?? null, matrix_ran: matrixRan, linux_minutes: billed(js), linux_minutes_exact: +exact(js).toFixed(2) };
  const matches = (byTree.get(tree) ?? []).map(prDetail);
  row.green_pr_runs_on_tree = matches;
  const secondGreenNoRecord = second && noRecord.filter(r => r.head_sha === second).map(r => r.id);
  if (p.conclusion === 'cancelled' || !s) { row.class = 5; row.why = p.conclusion === 'cancelled' ? 'cancelled run' : 'scope log missing or unreadable'; }
  else if (!matrixRan && (s.backlog_only || s.proven)) { row.class = 1; row.why = s.backlog_only ? 'backlog-only' : `reuse verified via ${s.via}`; }
  else if (!matrixRan) { row.class = 5; row.why = 'no matrix and no reuse in scope line'; }
  else if (matches.some(m => m.path === 'matrix')) { row.class = 3; row.why = `green PR run ${matches.filter(m => m.path === 'matrix').map(m => m.id).join(',')} ran the Ubuntu matrix on this tree; proof refused: ${s.reason}`; }
  else if (matches.some(m => m.path === 'prescreen')) { const m = matches.find(m => m.path === 'prescreen'); row.class = 4; row.why = `only green PR run(s) on this tree passed on the pre-screen (${m.prescreen_files} files selected); proof refused: ${s.reason}`; }
  else if (secondGreenNoRecord?.length) { row.class = 5; row.why = `green PR run(s) ${secondGreenNoRecord.join(',')} on the merged head have no readable tested-tree record`; }
  else { row.class = 2; row.why = `no green pull_request run recorded tree ${tree}; proof refused: ${s.reason}`; }
  if (row.class === 2 && second) {
    // The newest green PR run on the merged head: what it tested instead, and whether main moved under it.
    const g = greenPr.filter(r => r.head_sha === second).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const a = g && record.get(g.id), first = git('rev-parse', `${p.head_sha}^1`);
    row.head_pr = g ? { ...prDetail(g), tested_tree: a?.tested_tree ?? null, base_sha: a?.base_sha ?? null, main_moved: a ? a.base_sha !== first : null } : null;
  }
  if (row.class === 4 || row.class === 3) row.suite_files = sh('git', ['-C', REPO, 'ls-tree', '--name-only', `${p.head_sha}:tests`]).split('\n').filter(f => /\.test\.mjs$/.test(f)).length;
  runs.push(row);
}
const total = runs.reduce((s, r) => s + r.linux_minutes, 0), classes = {};
for (const c of [1, 2, 3, 4, 5]) {
  const rs = runs.filter(r => r.class === c), m = rs.reduce((s, r) => s + r.linux_minutes, 0);
  classes[c] = { runs: rs.length, share_of_runs: +(rs.length / runs.length).toFixed(3), linux_minutes: m, share_of_minutes: +(m / total).toFixed(3) };
  console.log(c, rs.length, (100 * rs.length / runs.length).toFixed(1), m, (100 * m / total).toFixed(1));
}
writeFileSync(OUT, JSON.stringify({ schema: 'ci-push-retest/1', window: { utc_dates: process.env.WINDOW ?? null, first_run: push.at(-1).created_at, last_run: push[0].created_at },
  minutes: 'billed Linux minutes: each executed non-macOS job, every attempt, rounded up to a whole minute', push_runs: runs.length,
  linux_minutes: total, classes, green_pr_runs: greenPr.length, green_pr_without_record: noRecord.map(r => r.id), runs }, null, 1) + '\n');
console.log('total', runs.length, total, 'green PR', greenPr.length, 'without record', noRecord.length);
