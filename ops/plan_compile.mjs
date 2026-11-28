// plan_compile.mjs: compile a drain's ready subgraph into propositional actions and search them for an order (T-MW4MLL84RR5K;
// docs/DRAIN.md, "The compiled order"; docs/plans/target-architecture.md section 9). No model plans: the task specs
// (ops/task-spec.mjs) and the capability catalogue (templates/capabilities.yaml) compile to facts, and a breadth-first
// search finds the shortest valid order, certifies NOPLAN with the missing fact, or reports LIMIT.
//
// One action per task, its dispatch through its landing as one step:
//   pre  Success(dep) for each depends_on not DONE, Available(input) for each spec input, Capability(required), and
//        Clear(live) for each live run whose declared write set overlaps the task's
//   add  Available(output) for each spec output, Success(task), and for a live run Clear(run)
// A live run has started, so its action has no preconditions. Facts are only ever added.
//
// Shadow only: `orbit drain <id> --check` prints the result beside the launch order, and no launch reads it. Pure, past
// writePlanText; the caller answers done(id) and exists(ref) from the base.
import { join } from 'node:path';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { CATALOGUE } from './task-spec.mjs';

export const EXPANSION_BUDGET = 2048;

const isMap = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const listOf = (v) => (Array.isArray(v) ? v : []);
// A string spec is a custom backlog's free text (specVerdict): it names no facts, so it compiles as no spec.
const specOf = (row) => (isMap(row?.spec) ? row.spec : null);

const success = (id) => `Success(${id})`;
const capability = (id) => `Capability(${id})`;
const clear = (id) => `Clear(${id})`;
const fileRef = (ref) => String(ref).replace(/^\.\//, '').replace(/#.*$/, '');
// A fixture and a doc are files as a path is, so one task's doc output meets another's path input.
const available = ({ kind, ref }) => (kind === 'interface' ? `Available(interface:${ref})` : `Available(path:${fileRef(ref)})`);

// A glob as tokens: a character, ? and * (anything but a slash), or ** (anything). `**/` may match nothing, so it reads
// as ** alone: slightly wider than a shell's, which only ever reports an overlap that may not be there.
const STAR = 'star', GLOBSTAR = 'globstar', ONE = 'one';
function globTokens(glob) {
  const text = fileRef(glob).replace(/\/$/, '/**'), out = [];
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('**/', i)) { out.push(GLOBSTAR); i += 2; }
    else if (text.startsWith('**', i)) { out.push(GLOBSTAR); i += 1; }
    else if (text[i] === '*') out.push(STAR);
    else if (text[i] === '?') out.push(ONE);
    else out.push({ char: text[i] });
  }
  return out;
}

const isClass = (token) => token === STAR || token === GLOBSTAR || token === ONE;
// Whether one character exists that both tokens can consume. Two classes share any ordinary character.
function sharesChar(a, b) {
  if (!isClass(a) && !isClass(b)) return a.char === b.char;
  const [char, other] = isClass(a) ? [b, a] : [a, b];
  return isClass(char) ? true : other === GLOBSTAR || char.char !== '/';
}

/** Whether some path matches both globs: walks the two patterns together, as an intersection of their automata. */
export function globsOverlap(a, b) {
  const x = globTokens(a), y = globTokens(b), seen = new Set();
  const stays = (token) => token === STAR || token === GLOBSTAR;
  const walk = (i, j) => {
    const key = `${i},${j}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (i === x.length && j === y.length) return true;
    if (stays(x[i]) && walk(i + 1, j)) return true;
    if (stays(y[j]) && walk(i, j + 1)) return true;
    if (i === x.length || j === y.length || !sharesChar(x[i], y[j])) return false;
    return walk(stays(x[i]) ? i : i + 1, stays(y[j]) ? j : j + 1);
  };
  return walk(0, 0);
}

const writesOf = (row) => listOf(specOf(row)?.effects?.writes);
const overlap = (row, other) => writesOf(row).some((a) => writesOf(other).some((b) => globsOverlap(a, b)));

/**
 * The propositional problem: { tasks, actions: [{ task, live, pre, add }], init, goal, no_spec, provider }. tasks are the
 * ready subgraph's rows in priority order, which the search keeps wherever the facts leave a choice; live are the ids
 * among them with a run in flight. done(id) says a task is DONE on the base, and exists(ref) that a file is there.
 */
export function compile({ tasks, live = [], done = () => false, exists = () => false, catalogue = CATALOGUE, provider = 'claude' }) {
  const inFlight = new Set(live);
  // Live runs go last: the search lands one only where another action needs it, so a wait on it shows in the order.
  const rows = [...tasks.filter((r) => !inFlight.has(r.id)), ...tasks.filter((r) => inFlight.has(r.id))];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const init = new Set([
    ...Object.entries(catalogue.capabilities).filter(([, c]) => c.provided_by === 'machine').map(([id]) => capability(id)),
    ...catalogue.routes.filter((r) => provider === 'auto' || r.harness === provider).flatMap((r) => r.tools.map(capability)),
  ]);
  const produced = new Set(rows.flatMap((r) => listOf(specOf(r)?.outputs).map(available)));

  const preOfInput = (input) => {
    const fact = available(input), from = byId.get(input.from);
    if (from) return specOf(from) ? fact : success(from.id);   // a spec-less dependency lists no outputs: its landing stands in
    // An interface has no file to look for at the base: unless a task here produces it, it is taken as present.
    if (input.kind === 'interface' ? !produced.has(fact) : exists(fileRef(input.ref))) init.add(fact);
    return fact;
  };

  const actions = rows.map((row) => {
    const spec = specOf(row), task = row.id, flying = inFlight.has(task);
    const add = [...listOf(spec?.outputs).map(available), success(task), ...(flying ? [clear(task)] : [])];
    if (flying) return { task, live: true, pre: [], add };
    const deps = listOf(row.depends_on);
    for (const d of deps.filter(done)) init.add(success(d));
    return { task, live: false, add, pre: [...new Set([
      ...deps.map(success),
      ...listOf(spec?.inputs).map(preOfInput),
      ...listOf(spec?.capabilities?.required).map(capability),
      ...rows.filter((other) => inFlight.has(other.id) && overlap(row, other)).map((other) => clear(other.id)),
    ])] };
  });
  return { tasks: rows.map((r) => r.id), actions, init: [...init], goal: rows.map((r) => success(r.id)), no_spec: rows.filter((r) => !specOf(r)).map((r) => r.id), provider };
}

/** What stops the actions that never ran: the facts nothing here adds, or with none of those a cycle's facts. */
function missingFacts(problem, reached) {
  const produced = new Set(problem.actions.flatMap((a) => a.add));
  const unmet = problem.actions.flatMap((a) => a.pre.filter((fact) => !reached.has(fact)).map((fact) => ({ task: a.task, fact })));
  const roots = unmet.filter((m) => !produced.has(m.fact));
  return roots.length
    ? roots.map((m) => ({ ...m, why: 'it is not at the base and no task in this plan adds it' }))
    : unmet.map((m) => ({ ...m, why: 'only a task in a cycle with this one adds it' }));
}

/**
 * Breadth-first forward search: { result: 'ORDER', order, expansions } with the shortest order; { result: 'NOPLAN',
 * missing: [{ task, fact, why }], expansions } once nothing is left to expand; { result: 'LIMIT', expansions, budget }.
 */
export function search(problem, { budget = EXPANSION_BUDGET } = {}) {
  const keyOf = (facts) => [...facts].sort().join('\n');
  const goal = (facts) => problem.goal.every((f) => facts.has(f));
  const start = { facts: new Set(problem.init), parent: null, task: null };
  const pathOf = (node) => { const out = []; for (let n = node; n.parent; n = n.parent) out.unshift(n.task); return out; };
  if (goal(start.facts)) return { result: 'ORDER', order: [], expansions: 0 };
  const queue = [start], seen = new Set([keyOf(start.facts)]), reached = new Set(start.facts);
  let expansions = 0;
  for (let head = 0; head < queue.length; head++) {
    if (expansions >= budget) return { result: 'LIMIT', expansions, budget };
    expansions++;
    const node = queue[head];
    for (const action of problem.actions) {
      if (!action.pre.every((f) => node.facts.has(f)) || action.add.every((f) => node.facts.has(f))) continue;
      const facts = new Set([...node.facts, ...action.add]), key = keyOf(facts);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const f of action.add) reached.add(f);
      const next = { facts, parent: node, task: action.task };
      if (goal(facts)) return { result: 'ORDER', order: pathOf(next), expansions };
      queue.push(next);
    }
  }
  return { result: 'NOPLAN', missing: missingFacts(problem, reached), expansions };
}

/**
 * The compiled result beside the launch order: { agrees, held }. held lists the tasks launched now whose preconditions
 * do not hold yet. It agrees when the search takes those launches in the same order and holds none of them.
 */
export function beside(problem, found, launch) {
  const init = new Set(problem.init), now = new Set(launch);
  const held = problem.actions.filter((a) => now.has(a.task) && !a.pre.every((f) => init.has(f)))
    .map((a) => ({ task: a.task, facts: a.pre.filter((f) => !init.has(f)) }));
  const same = found.result === 'ORDER' && found.order.filter((id) => now.has(id)).join() === launch.join();
  return { agrees: same && !held.length, held };
}

// ── the text written for inspection ──

/** Each fact's PDDL symbol, in a stable order; two facts that slug alike are told apart by a count. */
function symbols(problem) {
  const facts = [...new Set([...problem.init, ...problem.goal, ...problem.actions.flatMap((a) => [...a.pre, ...a.add])])].sort();
  const taken = new Set(), out = new Map();
  for (const fact of facts) {
    const slug = fact.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    let symbol = slug;
    for (let n = 2; taken.has(symbol); n++) symbol = `${slug}-${n}`;
    taken.add(symbol);
    out.set(fact, symbol);
  }
  return out;
}

const pddlName = (text) => String(text).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
const conjunction = (facts, symbol) => (facts.length ? `(and ${facts.map((f) => `(${symbol.get(f)})`).join(' ')})` : '(and)');

/** domain.pddl: one zero-argument predicate per fact, each with its fact in a comment, and one action per task. */
export function renderDomain(problem, drain) {
  const symbol = symbols(problem);
  return `${[
    '; Compiled by ops/plan_compile.mjs for inspection: shadow only, no launch reads it (docs/DRAIN.md).',
    ...(problem.no_spec.length ? [`; No spec, compiled from depends_on only: ${problem.no_spec.join(', ')}`] : []),
    `(define (domain ${pddlName(drain)})`,
    '  (:requirements :strips)',
    '  (:predicates',
    ...[...symbol].map(([fact, s]) => `    (${s}) ; ${fact}`),
    '  )',
    ...problem.actions.flatMap((a) => [
      `  (:action land-${pddlName(a.task)} ; ${a.task}${a.live ? ', a live run' : ''}`,
      '    :parameters ()',
      `    :precondition ${conjunction(a.pre, symbol)}`,
      `    :effect ${conjunction(a.add, symbol)}`,
      '  )',
    ]),
    ')',
  ].join('\n')}\n`;
}

/** problem.pddl: the facts that hold at the base, and every task's Success as the goal. */
export function renderProblem(problem, drain) {
  const symbol = symbols(problem);
  return `${[
    `; Route capabilities are those of the ${problem.provider} harness; machine capabilities are taken as present.`,
    `(define (problem ${pddlName(drain)}-ready)`,
    `  (:domain ${pddlName(drain)})`,
    '  (:init',
    ...[...problem.init].sort().map((fact) => `    (${symbol.get(fact)}) ; ${fact}`),
    '  )',
    `  (:goal ${conjunction(problem.goal, symbol)})`,
    ')',
  ].join('\n')}\n`;
}

/** Write domain.pddl and problem.pddl into dir: { domain, problem }, their paths. */
export function writePlanText(dir, problem, drain) {
  const out = { domain: join(dir, 'domain.pddl'), problem: join(dir, 'problem.pddl') };
  writeAtomic(out.domain, renderDomain(problem, drain));
  writeAtomic(out.problem, renderProblem(problem, drain));
  return out;
}
