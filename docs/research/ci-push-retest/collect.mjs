// Read-only collector for docs/research/ci-push-retest.md. Usage: node collect.mjs <cache dir> <from> <to> <pr-from> <pr-to>
// (UTC dates). Serial gh reads, paged; every response is cached in <cache dir>, so a rerun reads nothing twice.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
const [D, from, to, prFrom, prTo] = process.argv.slice(2);
const gh = args => { const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 256 << 20 }); if (r.status !== 0) throw new Error(`gh ${args.join(' ')}: ${r.stderr}`); return r.stdout; };
const R = `repos/${gh(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']).trim()}/actions`;
const cached = (file, fn) => { const p = `${D}/${file}`; if (existsSync(p)) return readFileSync(p, 'utf8'); const v = fn(); writeFileSync(p, v); return v; };
const rows = (path, field, keys) => gh(['api', '--paginate', path, '-q', `.${field}[] | {${keys}}`]);
for (const d of ['jobs', 'logs', 'art']) mkdirSync(`${D}/${d}`, { recursive: true });
const RUN = 'id,head_sha,head_branch,run_attempt,status,conclusion,created_at,event';
cached('push.jsonl', () => rows(`${R}/workflows/test.yml/runs?branch=main&event=push&created=${from}..${to}&per_page=100`, 'workflow_runs', RUN));
cached('pr.jsonl', () => rows(`${R}/workflows/test.yml/runs?event=pull_request&created=${prFrom}..${prTo}&per_page=100`, 'workflow_runs', RUN));
const jsonl = f => readFileSync(`${D}/${f}`, 'utf8').trim().split('\n').map(JSON.parse);
const arts = JSON.parse(cached('artifacts.json', () => JSON.stringify(rows(`${R}/artifacts?name=tested-tree&per_page=100`, 'artifacts', 'id,expired,created_at,run:.workflow_run.id').trim().split('\n').map(JSON.parse))));
// Each green pull_request run's tested-tree record (.github/workflows/test.yml, "record tested tree").
for (const r of jsonl('pr.jsonl').filter(r => r.conclusion === 'success')) {
  for (const a of arts.filter(a => a.run === r.id && !a.expired)) {
    if (existsSync(`${D}/art/${a.id}.json`)) continue;
    writeFileSync(`${D}/art/${a.id}.zip`, spawnSync('gh', ['api', `${R}/artifacts/${a.id}/zip`], { maxBuffer: 64 << 20 }).stdout);
    writeFileSync(`${D}/art/${a.id}.json`, spawnSync('unzip', ['-p', `${D}/art/${a.id}.zip`, 'tested-tree.json'], { encoding: 'utf8' }).stdout || 'null');
  }
}
console.log(`${jsonl('push.jsonl').length} push runs, ${jsonl('pr.jsonl').length} pull_request runs, ${arts.length} tested-tree artifacts listed`);
