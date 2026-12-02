// Proposed contract only. Each call stands for one serialized host transition.
// Returned opens are descriptions of effects. Nothing here can execute one.
import { createHash } from 'node:crypto';

export function review(draft) {
  const children = draft.children;
  const complete = c => ['id', 'name', 'scope', 'exclude', 'output'].every(key =>
    typeof c?.[key] === 'string' && c[key].trim()) && ['claude', 'codex'].includes(c.provider);
  if (!Array.isArray(children) || !children.length || !children.every(complete) ||
      new Set(children.map(c => c.id)).size !== children.length ||
      children.length !== draft.concurrency) throw new Error('incomplete roster');
  const snapshot = structuredClone(draft);
  return {
    snapshot, digest: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
    state: 'pending', receipt: null, rows: [], suggestions: [], questions: [],
  };
}

export function confirm(wave, digest, channel) {
  if (wave.state !== 'pending' || channel !== 'operator-host' || digest !== wave.digest) return;
  wave.receipt = digest;
  wave.state = 'approved';
}

export function decline(wave, reason) {
  wave.state = reason;
  wave.receipt = null;
  for (const row of wave.rows) {
    if (row.state === 'reserved') row.state = 'withdrawn';
  }
}

export function amend(previous, draft) {
  const old = previous.snapshot;
  if (draft.project !== old.project || draft.parent !== old.parent ||
      draft.proposal !== old.proposal || draft.revision <= old.revision) throw new Error('wrong revision');
  const next = review(draft);
  decline(previous, 'superseded');
  return next;
}

// Capacity readings exclude these durable claims, so an uncertain open is counted
// exactly once. An exited row releases its reservation even if its result is absent.
export function reserve(wave, capacity, otherWaves = []) {
  if (!wave.receipt || !['approved', 'held'].includes(wave.state)) return;
  const { children, concurrency } = wave.snapshot;
  const occupied = otherWaves.flatMap(other => other.rows)
    .filter(row => ['reserved', 'starting', 'running', 'unknown'].includes(row.state));
  const demand = new Map();
  for (const { provider } of [...children, ...occupied]) demand.set(provider, (demand.get(provider) ?? 0) + 1);
  const room = Math.min(capacity.limit, capacity.machine) - occupied.length;
  const providersFit = [...demand].every(([provider, count]) => count <= capacity.slots[provider]);
  if (!(concurrency <= room) || !providersFit) {
    wave.state = 'held';
    return;
  }
  wave.rows = children.map(child => ({
    id: child.id, provider: child.provider, alias: child.name, state: 'reserved', result: null,
    binding: { launch: [wave.digest, child.id, 'attempt-1'].join('/'), session: null },
  }));
  wave.state = 'reserved';
}

export function claim(row) {
  if (row.state !== 'reserved') return [];
  row.state = 'starting';
  return [row.binding.launch];
}

export function recover(row, observed) {
  if (!['starting', 'unknown'].includes(row.state)) return;
  if (observed?.launch === row.binding.launch && observed.live) {
    row.state = 'running';
    row.binding.session = observed.session;
  } else {
    row.state = 'unknown';
  }
}

export function finish(row, outcome, result = null) {
  if (!['starting', 'running', 'unknown'].includes(row.state)) return;
  if (outcome === 'exited' && result?.launch === row.binding.launch && result.evidence) {
    row.result = structuredClone(result);
    row.state = 'reported';
  } else {
    row.state = outcome === 'exited' ? 'missing' : outcome;
  }
}

// Fixture inputs carry the parent's reviewed issue/evidence keys. This models replay
// and attribution after that review, not automatic semantic matching or qualification.
export function reconcile(rows) {
  const findings = {}, unknown = [];
  for (const row of rows) {
    if (!row.result) {
      unknown.push({ id: row.id, state: row.state });
      continue;
    }
    const { issue, evidence } = row.result;
    const group = findings[issue] ??= new Map();
    const sources = group.get(evidence) ?? new Set();
    sources.add(row.id);
    group.set(evidence, sources);
  }
  return { findings, unknown };
}

export function request(wave, childId, kind, summary) {
  if (!wave.rows.some(row => row.id === childId && row.state === 'running')) return;
  if (kind === 'subdivision') {
    wave.suggestions.push({ childId, summary, parent: wave.snapshot.parent });
  } else {
    let entry = wave.questions.find(q => q.summary === summary && q.answer === null);
    if (!entry) {
      entry = { summary, children: [], answer: null };
      wave.questions.push(entry);
    }
    if (!entry.children.includes(childId)) entry.children.push(childId);
  }
}

export const nextQuestion = wave => wave.questions.find(q => q.answer === null);
