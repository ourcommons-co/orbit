#!/usr/bin/env node
// Probe for docs/research/harness-memory.md: every process whose command matches a pattern, with top's MEM and CMPRS
// columns (which count compressed pages; ps RSS does not), its age and its subtree's total. Read-only, macOS only.
//   node docs/research/harness-memory/process-tree.mjs '<regular expression over the command line>'
import { execFileSync } from 'node:child_process';

const pattern = new RegExp(process.argv[2] ?? 'orbit');
const megabytes = text => { const m = (text ?? '').match(/^([\d.]+)([BKMG])/); return m ? Number(m[1]) * { B: 1 / 1048576, K: 1 / 1024, M: 1, G: 1024 }[m[2]] : 0; };
const top = new Map(execFileSync('top', ['-l', '1', '-o', 'mem', '-n', '5000', '-stats', 'pid,mem,cmprs,ppid'], { encoding: 'utf8', maxBuffer: 1 << 26 })
  .split('\n').map(l => l.trim().split(/\s+/)).filter(p => /^\d+$/.test(p[0])).map(p => [p[0], { mem: megabytes(p[1]), compressed: megabytes(p[2]) }]));
const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,etime=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n')
  .map(l => l.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean).map(m => ({ pid: m[1], ppid: m[2], age: m[3], command: m[4] }));
const subtree = pid => [pid, ...rows.filter(r => r.ppid === pid).flatMap(r => subtree(r.pid))];
let total = 0;
for (const row of rows.filter(r => pattern.test(r.command) && r.pid !== String(process.pid)).sort((a, b) => (top.get(b.pid)?.mem ?? 0) - (top.get(a.pid)?.mem ?? 0))) {
  const own = top.get(row.pid) ?? { mem: 0, compressed: 0 }, tree = subtree(row.pid);
  total += own.mem;
  console.log(`${own.mem.toFixed(0).padStart(6)} MB  cmprs ${own.compressed.toFixed(0).padStart(5)} MB  subtree ${tree.reduce((n, pid) => n + (top.get(pid)?.mem ?? 0), 0).toFixed(0).padStart(6)} MB/${tree.length}  ${row.age.padStart(12)}  ${row.pid}  ${row.command.replace(process.env.HOME ?? '\0', '~').slice(0, 120)}`);
}
console.log(`${total.toFixed(0).padStart(6)} MB  in the matching processes themselves`);
