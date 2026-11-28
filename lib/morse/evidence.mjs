// A replayable, idempotent projection read by Router. The journal remains authoritative until export succeeds.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withHeldLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { load, transact } from './store.mjs';

export function readEvidence(dir) {
  try {
    const value = JSON.parse(readFileSync(join(dir, 'evidence.json'), 'utf8'));
    if (value.version !== 1 || !value.events || typeof value.events !== 'object') throw new Error('Unsupported Morse evidence projection');
    return value;
  } catch (e) { if (e.code === 'ENOENT') return { version: 1, events: {} }; throw e; }
}

export function exportEvidence(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return withHeldLock(join(dir, 'evidence.lock'), () => {
    const pending = load(dir).state.evidence;
    const ids = Object.keys(pending);
    if (!ids.length) return 0;
    const projection = readEvidence(dir);
    Object.assign(projection.events, pending);
    writeAtomic(join(dir, 'evidence.json'), JSON.stringify(projection) + '\n');
    // A crash between publication and acknowledgment repeats these stable event IDs.
    transact(dir, (_state, emit) => emit('evidence.exported', { ids }));
    return ids.length;
  });
}
