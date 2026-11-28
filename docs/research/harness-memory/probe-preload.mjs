// Probe-only preload for docs/research/harness-memory.md. On SIGUSR2 it runs the command named in $PROBE_DIR/cmd
// (mem, or gc with --expose-gc) and appends process.memoryUsage() to $PROBE_DIR/out.jsonl. It changes nothing else.
import { appendFileSync, readFileSync } from 'node:fs';

const dir = process.env.PROBE_DIR;
process.on('SIGUSR2', () => {
  let cmd = 'mem';
  try { cmd = readFileSync(`${dir}/cmd`, 'utf8').trim(); } catch { /* default */ }
  if (cmd === 'gc') { globalThis.gc?.(); globalThis.gc?.(); }
  appendFileSync(`${dir}/out.jsonl`, `${JSON.stringify({ cmd, at: new Date().toISOString(), mem: process.memoryUsage() })}\n`);
});
