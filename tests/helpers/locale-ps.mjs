// Replay native macOS ps output at the executable boundary, per locale (BF-MVTBA7Z52YA5). Under a UTF-8 locale
// ps prints a process name's own bytes; under C it prints them in meta notation (é as M-CM-), U+2028 as
// M-bM^@M-(, a raw ff byte as M^?). ASCII controls read the same in both (a tab as \011).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * A PATH entry holding a fake `ps` that answers only `ps <args>`: the utf8 rows under a UTF-8 LC_ALL, else the c
 * rows. error: ps fails with stderr and prints nothing, as it does when it cannot read the process table.
 */
export function localePs(t, { args, utf8 = '', c = '', error = false }) {
  const bin = mkdtempSync(join(tmpdir(), 'locale-ps-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, 'utf8.txt'), utf8);
  writeFileSync(join(bin, 'c.txt'), c);
  writeFileSync(join(bin, 'ps'), `#!/bin/sh
if [ ${error ? 1 : 0} = 1 ]; then echo 'ps: sysctl: Operation not permitted' >&2; exit 1; fi
[ "$*" = ${JSON.stringify(args.join(' '))} ] || { echo "ps: unexpected query: $*" >&2; exit 1; }
case "\${LC_ALL:-}" in
  *.UTF-8|*.utf8) cat ${JSON.stringify(join(bin, 'utf8.txt'))} ;;
  *) cat ${JSON.stringify(join(bin, 'c.txt'))} ;;
esac
`, { mode: 0o755 });
  return `${bin}:${process.env.PATH}`; // path-allow: cat reads the fixture process tables from scratch files
}
