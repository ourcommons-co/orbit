// Freeze only the requested CLI reader, not the parent test or shell deadlines.
// A fresh process takes one clock snapshot, so build and render agree even if the
// fixture advances time while that process is still running. Persistent readers
// opt into continuous time so later polls observe the fixture's next clock value.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
export function readerClock(base, script, now, { continuous = false } = {}) {
  const file = join(base, 'reader-clock'), preload = join(base, 'reader-clock.cjs');
  writeFileSync(file, String(now));
  const read = `Number(require('node:fs').readFileSync(${JSON.stringify(file)}, 'utf8'))`;
  writeFileSync(preload, continuous
    ? `Date.now = () => { const now = ${read}; if (!Number.isFinite(now)) throw new Error('invalid fixture reader clock'); return now; };\n`
    : `const now = ${read};\nif (!Number.isFinite(now)) throw new Error('invalid fixture reader clock');\nDate.now = () => now;\n`);
  return {
    shell: `node() {
      if [[ $1 == ${quote(script)} ]]; then command node --require ${quote(preload)} "$@"
      else command node "$@"; fi
    }`,
    set: at => `print -r -- ${quote(at)} > ${quote(`${file}.new`)}; command mv ${quote(`${file}.new`)} ${quote(file)}`,
  };
}
