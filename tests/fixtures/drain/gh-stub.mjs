#!/usr/bin/env node
// The drain tests' stand-in for `gh`: `gh pr list` over the pull requests the agent stub and the tests wrote to
// <base>/prs/<number>.json, filtered by --state (open, merged, all) and --head. <base>/gh-fail makes every call fail,
// as a logged-out gh does. pr create records the submitted body; pr edit updates it; gh-create-fail fails only publication.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.DRAIN_STUB, argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
if (existsSync(join(base, 'gh-fail'))) { console.error('gh: not logged in'); process.exit(1); }
if (argv[0] === 'pr' && argv[1] === 'create') {
  const body = readFileSync(opt('--body-file') === '-' ? 0 : opt('--body-file'), 'utf8');
  appendFileSync(join(base, 'pr-create.jsonl'), `${JSON.stringify({ args: argv, body, cwd: process.cwd() })}\n`);
  if (existsSync(join(base, 'gh-create-fail'))) { console.error('gh: publication refused'); process.exit(1); }
  const pr = { number: 900, url: 'https://example.invalid/project/pull/900', state: 'OPEN',
    headRefName: opt('--head'), baseRefName: opt('--base'), title: opt('--title'), body };
  mkdirSync(join(base, 'prs'), { recursive: true });
  writeFileSync(join(base, 'prs', '900.json'), JSON.stringify(pr));
  console.log(pr.url);
  process.exit(0);
}
if (argv[0] === 'pr' && argv[1] === 'edit') {
  const file = join(base, 'prs', `${argv[2]}.json`);
  const pr = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...pr, body: readFileSync(0, 'utf8') }));
  process.exit(0);
}
if (argv[0] === 'pr' && argv[1] === 'merge' && argv.includes('--disable-auto')) {
  const num = Number(String(argv[2] ?? '').replace(/^#/, ''));
  appendFileSync(join(base, 'calls.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), cmd: 'gh-disable-auto', pr: num, args: argv })}\n`);
  if (existsSync(join(base, 'gh-disable-auto-fail'))) { console.error('gh: disable-auto refused'); process.exit(1); }
  const file = join(base, 'prs', `${num}.json`);
  try {
    const pr = JSON.parse(readFileSync(file, 'utf8'));
    writeFileSync(file, JSON.stringify({ ...pr, autoMergeRequest: null }));
  } catch (e) {
    if (e?.code !== 'ENOENT') throw e;
  }
  process.exit(0);
}
if (argv[0] === 'pr' && argv[1] === 'view') {
  const dir = join(base, 'prs');
  const target = argv[2] && !argv[2].startsWith('-') ? String(argv[2]).replace(/^#/, '') : null;
  const all = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))) : [];
  const found = target ? all.find((p) => String(p.number) === target || p.headRefName === target) : all[0];
  if (!found) { console.error(`gh: pull request not found (${target ?? 'current'})`); process.exit(1); }
  console.log(JSON.stringify(found));
  process.exit(0);
}
if (argv[0] !== 'pr' || argv[1] !== 'list') { console.error(`gh stub: unsupported: ${argv.join(' ')}`); process.exit(1); }
const dir = join(base, 'prs'), state = (opt('--state') ?? 'open').toUpperCase(), head = opt('--head');
const all = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))) : [];
console.log(JSON.stringify(all.filter((p) => (state === 'ALL' || p.state === state) && (!head || p.headRefName === head))));
