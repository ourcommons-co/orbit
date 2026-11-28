// Native macOS lsof -F replay (BF-MVTFKAUISYN0): UTF-8 locales print path bytes, C prints
// é as \\xc3\\xa9, ï as \\xc3\\xaf and U+2028 as \\xe2\\x80\\xa8. ASCII is unchanged.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A PATH lsof answering only the supplied queries, including empty and failed probes. */
export function localeLsof(t, queries, path = process.env.PATH) { // path-allow: node and ps remain available to callers that replace only lsof
  const bin = mkdtempSync(join(tmpdir(), 'locale-lsof-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, 'lsof'), `#!${process.execPath}
const queries = ${JSON.stringify(queries)};
const q = queries.find(q => JSON.stringify(q.args) === JSON.stringify(process.argv.slice(2)));
if (!q) { console.error('lsof: unexpected query: ' + process.argv.slice(2).join(' ')); process.exit(1); }
const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || 'C';
process.stdout.write(/\\.utf-?8$/i.test(locale) ? (q.utf8 ?? '') : (q.c ?? q.utf8 ?? ''));
if (q.error) console.error('lsof: cannot inspect process files: Permission denied');
process.exit(q.error ? 1 : (q.status ?? 0));
`, { mode: 0o755 });
  return `${bin}:${path}`;
}

export const lsofNames = [
  ['ascii', 'ascii'], ['é', String.raw`\xc3\xa9`], ['ï', String.raw`\xc3\xaf`], ['\u2028', String.raw`\xe2\x80\xa8`],
];
