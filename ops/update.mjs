#!/usr/bin/env node
// Acquire before importing lifecycle code: a second updater must load the activated version.
import { acquireActivation, updateState, readUpdateState, unfinishedUpdate } from '../lib/update-gate.mjs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
const args = process.argv.slice(2), check = args.includes('--check'), began = Date.now();
let release;
try {
  let to;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--to' && args[i + 1] && !args[i + 1].startsWith('--') && to === undefined) to = args[++i];
    else if (!['--check', '--no-hygiene', '--no-tools', '--all-brew', '--rollback', '--automatic'].includes(args[i])) throw new Error('usage: orbit update [--check] [--rollback | --to <version>] [--no-hygiene] [--no-tools] [--all-brew] [--automatic]');
  }
  if (to !== undefined && args.includes('--rollback')) throw new Error('--rollback and --to cannot be combined');
  if (args.includes('--automatic') && args.includes('--rollback')) throw new Error('--rollback is an explicit recovery command; omit --automatic');
  if (!check) release = acquireActivation({ mode: 'update' });
  if (args.includes('--rollback')) {
    const { rollbackUpdate } = await import('../lib/update-transaction.mjs');
    const steps = await rollbackUpdate({ orbit: resolve(import.meta.dirname, '..'), env: process.env, home: homedir(), check });
    console.log(steps.map(s => `  ${s.status.padEnd(6)}  ${s.step.padEnd(12)}  ${s.detail}`).join('\n'));
    process.exitCode = steps.some(s => s.status === 'FAIL') ? 1 : check ? 2 : 0;
  } else {
    if (!check) {
      const journal = readUpdateState(join(updateState(), 'journal.json'));
      if (unfinishedUpdate(journal)) throw new Error(`interrupted update at ${journal.phase}; run orbit update --rollback`);
    }
    const m = await import('../lib/adopt.mjs');
    const refused = check ? null : m.devCopyStep();
    const steps = refused ? [refused] : m.update({ check, to, automatic: args.includes('--automatic'), rollback: args.includes('--rollback'), hygiene: !args.includes('--no-hygiene'), tools: !args.includes('--no-tools'), allBrew: args.includes('--all-brew') });
    const result = m.report(steps);
    console.log(result.text); process.exitCode = result.code;
    // The tick needs this activation's outcome even if another update starts as soon as we release the gate.
    if (process.send && args.includes('--automatic')) {
      const transaction = steps.some(s => s.step === 'health' || s.step === 'rollback');
      let journal = null;
      try {
        if (transaction) journal = readUpdateState(join(updateState(), 'journal.json'));
        process.send({ steps, journal }, () => {});
      } catch { /* notification reporting is best effort */ }
    }
  }
} catch (e) { console.error(`orbit update: ${e.message}`); process.exitCode = 1; }
finally { release?.(); }
