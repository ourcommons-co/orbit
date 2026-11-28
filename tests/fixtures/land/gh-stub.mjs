#!/usr/bin/env node
// The lander tests' stand-in for `gh`: `gh pr list` over the rows in $LAND_STUB/prs.json, filtered by --label and --base
// as GitHub would. <dir>/gh-fail makes the call fail and <dir>/gh-garbage makes it print no JSON. Anything else, such as
// a comment or a label edit, is written to <dir>/gh-writes and refused: shadow mode reads GitHub and changes nothing.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.LAND_STUB, argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
if (argv[0] !== 'pr' || argv[1] !== 'list') {
  appendFileSync(join(dir, 'gh-writes'), `${argv.join(' ')}\n`);
  console.error(`gh stub: unsupported: ${argv.join(' ')}`);
  process.exit(1);
}
if (existsSync(join(dir, 'gh-fail'))) { console.error('gh: not logged in'); process.exit(1); }
if (existsSync(join(dir, 'gh-garbage'))) { console.log('<html>rate limited</html>'); process.exit(0); }
let text = '[]';
try { text = readFileSync(join(dir, 'prs.json'), 'utf8'); } catch { /* no pull requests listed yet */ }
const rows = JSON.parse(text);
console.log(JSON.stringify(rows.filter((r) => r.labels.includes(opt('--label')) && r.baseRefName === opt('--base'))));
