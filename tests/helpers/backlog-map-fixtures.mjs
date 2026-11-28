// The blocker map's fixtures (tests/backlog-map.test.mjs, tests/backlog-map-render.test.mjs): list --json rows with
// real-length ids (T- and 12 characters, and type-coded ones a character longer), five shapes the renderers must
// draw, and a seeded generator of random graphs up to 200 tasks.
export const row = (id, title, f = {}) => ({ id, title, status: 'TODO', owner: 'agent', stream: 'implement', points: 3, depends_on: [], blocked_reason: null, ...f });

export const FIXTURES = {
  // four tasks in a line, each waiting on the one before
  chain: [
    row('T-MUV5SC56O328', 'Prefix task ids with their work type', { points: 2 }),
    row('T-MUV5TF88XFS5', 'Add enforced task-kind templates for minting and dispatch', { points: 5, depends_on: ['T-MUV5SC56O328'] }),
    row('T-MUV5TS985YMO', 'Let a brainstorm mint and edit backlog tasks', { depends_on: ['T-MUV5TF88XFS5'] }),
    row('NF-MUW3YPSJPFTT', "Give Orbit's built-in backlog a generic REFRESH command", { depends_on: ['T-MUV5TS985YMO'] }),
  ],
  // T-JOIN waits on T-LEFT and T-RIGHT, both waiting on T-ROOT: the edge from T-RIGHT must survive
  diamond: [
    row('T-MUV5KYG5H3L3', 'Map blockers by impact and unblock effort', { points: 2 }),
    row('T-MUV5RY7D8T3N', 'Add /unblock: a ranked Q&A that gets the operator\'s sign-off', { depends_on: ['T-MUV5KYG5H3L3'] }),
    row('T-MUW1GN5X4RIQ', 'Render the blocker map as a quadrant table and a top-down flow', { points: 8, depends_on: ['T-MUV5KYG5H3L3'] }),
    row('EN-MUW22U84KBL5', "Warn on orbit update when a project's backlog fails the kind lint", { depends_on: ['T-MUV5RY7D8T3N', 'T-MUW1GN5X4RIQ'] }),
  ],
  // three tasks in a ring, a fourth behind it and a startable task feeding it
  cycle: [
    row('T-MUV6RLPVTLJG', 'Give every backlog dispatch the same task brief', { points: 2 }),
    row('T-MUV6RLHEOLBT', 'Remove unavailable actions from the default Ops menu', { depends_on: ['T-MUV6RLPVTLJG', 'T-MUV6RLN440EX'] }),
    row('T-MUV6RLKD8PQX', 'Replace BATCH’s separate status dump with a shared run browser', { depends_on: ['T-MUV6RLHEOLBT'] }),
    row('T-MUV6RLN440EX', 'Resume stranded work from NOT LANDED', { depends_on: ['T-MUV6RLKD8PQX'] }),
    row('BF-MUW2X8XJZ6GA', 'Count Codex credits in TOKENS, so a full plan window on credits is not shown as stopped', { points: 5, depends_on: ['T-MUV6RLN440EX'] }),
  ],
  // every kind and quadrant, a waiter of two parents that share children (labels), an edge skipping a layer, an
  // external blocker in a group of its own and a blocker that itself waits
  mixed: [
    row('T-MUV5FVRFPVAZ', 'Sign off the handoff command', { owner: 'operator', stream: 'needs_operator', points: 1 }),
    row('T-MUV6AP7JOOFN', 'Decide what the review fixes first', { stream: 'resolve_intent', owner: 'operator', points: 2 }),
    row('T-MUV5GNL196VU', 'Add a TOKENS row to the Ops menu for model and GitHub budgets', { depends_on: ['T-MUV5FVRFPVAZ'] }),
    row('T-MUV69RE5XV3X', "Review Orbit's operator-facing UI and mint a task per improvement", { points: 5, depends_on: ['T-MUV5FVRFPVAZ', 'T-MUV6AP7JOOFN'] }),
    row('T-MUV6RLSMDJOE', 'Add safe contextual help to Orbit’s operator commands', { points: 2, depends_on: ['T-MUV6AP7JOOFN'] }),
    row('EN-MUW2X90TLNW4', 'Make the TOKENS preview fill its pane and read at a glance', { points: 2, depends_on: ['T-MUV5GNL196VU', 'T-MUV5FVRFPVAZ'] }),
    row('T-MUV6RM12EGSO', 'Open Agent Deck when unrelated Ghostty windows exist', { points: 1, depends_on: ['T-MUV6RLSMDJOE'] }),
    row('T-MUV6RLVEZQB6', 'Distinguish completed work from idle and refused actions', { status: 'BLOCKED', blocked_reason: 'the vendor API is not live', points: 5 }),
    row('T-MUV6RLY7JL8N', 'Browse Ops activity by project and action', { points: 2, depends_on: ['T-MUV6RLVEZQB6'] }),
    row('T-MUVZ3RZRJP6W', 'Warn everywhere Orbit runs when the installed copy is behind origin', { points: 1 }),
  ],
  // one blocker with more waiters than fit side by side (folded into a list box), and a row of four parents
  // merging into one child, wider than the width (wrapped into rows)
  wide: [
    row('T-MUV6RM3U8A0T', 'Consolidate the operator journey and recovery instructions', { points: 5, unblock: { kind: 'pick_option', effort: 'easy' } }),
    ...['T-MUW5L0AF0001', 'T-MUW5L0AF0002', 'BF-MUW5L0AF0003', 'T-MUW5L0AF0004', 'T-MUW5L0AF0005', 'NF-MUW5L0AF0006', 'T-MUW5L0AF0007']
      .map((id, i) => row(id, `Follow-up ${i + 1} to the operator journey`, { points: 1, depends_on: ['T-MUV6RM3U8A0T'] })),
    row('T-MUVYS2RONGP4', "Isolate the chain tests from a chain agent's CHAIN_REPO_ROOT", { points: 2 }),
    ...['T-MUW5P4R00001', 'T-MUW5P4R00002', 'T-MUW5P4R00003', 'T-MUW5P4R00004']
      .map((id, i) => row(id, `Chain test part ${i + 1}`, { points: 2, depends_on: ['T-MUVYS2RONGP4'] })),
    row('T-MUW5P4R0JOIN', 'Run the chain suite on both runners', { depends_on: ['T-MUW5P4R00001', 'T-MUW5P4R00002', 'T-MUW5P4R00003', 'T-MUW5P4R00004'] }),
  ],
};

/** A seeded pseudo-random source (mulberry32), so a failing graph can be rebuilt from its seed. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A random backlog of n tasks: each waits on up to `fan` others. dag: only on tasks before it (no cycle); else on
 * any task, so rings form. Ids are real length; kinds, owners, points and statuses vary.
 */
export function randomRows(seed, n, { dag = true, fan = 3 } = {}) {
  const r = rng(seed);
  const ids = Array.from({ length: n }, (_, i) => `${['T', 'BF', 'NF'][i % 3]}-R${String(seed).padStart(4, '0').slice(-4)}${String(i).padStart(7, '0')}`);
  return ids.map((id, i) => {
    const deps = new Set();
    const k = Math.floor(r() * (fan + 1));
    for (let j = 0; j < k; j++) {
      const pool = dag ? i : n;
      if (!pool) break;
      deps.add(ids[Math.floor(r() * pool)]);
    }
    if (r() < 0.05) deps.add('T-DONE00000000');   // a dependency that is no open row
    return row(id, `Random task ${i}${r() < 0.2 ? ' with a rather longer title that will need cutting' : ''}`, {
      points: r() < 0.2 ? null : 1 + Math.floor(r() * 8),
      owner: r() < 0.15 ? 'operator' : 'agent',
      status: r() < 0.1 ? 'BLOCKED' : 'TODO',
      depends_on: [...deps],
    });
  });
}
