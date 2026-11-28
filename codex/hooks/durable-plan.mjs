#!/usr/bin/env node
// Project hook entry point; bounded input, fail open for the client, visibly withheld on adapter errors.
import { handleHook } from '../../lib/durable-plan-codex.mjs';
try {
  const chunks = []; let size = 0;
  for await (const c of process.stdin) {
    size += c.length; if (size > 256 * 1024) { process.stderr.write('Orbit plan: oversized hook payload ignored\n'); process.exit(0); }
    chunks.push(c);
  }
  const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  const out = await handleHook(payload);
  if (out) process.stdout.write(JSON.stringify(out) + '\n');
} catch { process.stderr.write('Orbit plan: unreadable hook payload ignored\n'); }
