#!/usr/bin/env node
// Strict program format and lexical surface/dependency checks (docs/PROGRAM.md section 3).
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePlan, checkPlanObject, chainConfig, CHAIN, REPO_ROOT, standingGrantLimitProblems, surface, containsSurface, surfacesOverlap } from './plan-check.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { optionalProject } from '../plugin/lib/config.mjs';
import { projectAdapter } from './ready.mjs';
import { ledger } from '../ops/backlog_cli.mjs';

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const LIMITS = Object.freeze({ lanes: [1, 8, true], budget_usd: [0, Infinity], supervisor_usd: [0, Infinity], boundary_usd: [0, Infinity], wall_clock_hours: [0, 240], replan_cycles_per_stage: [0, 10, true], replan_cooldown_units: [0, 50, true], unattended_mints: [0, 50, true], ask_usd_per_question: [0, Infinity] });
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
/** The shared grant's mint ceiling is the default for new programs; no grant means an explicit limit. */
export function unattendedMintDefault(grant) {
  const terms = grant?.terms;
  const value = terms?.exactly?.['limits.unattended_mints'] ?? terms?.atMost?.['limits.unattended_mints'];
  return Number.isInteger(value) && value >= 0 && value <= LIMITS.unattended_mints[1] ? value : null;
}


/** Pure grant check over a validated program, including every lane's normalised plan snapshot.
 * Run authorisation remains start's concern; only the standing grant's numeric limits apply here.
 */
export function programGrantProblems(program, { programGrant = null, standingGrant = null } = CHAIN) {
  if (!programGrant) return ['the project has no program grant (chain.programGrant)'];
  const at = key => key.split('.').reduce((o, k) => o?.[k], program);
  const terms = programGrant.terms, problems = [];
  for (const [key, want] of Object.entries(terms.exactly ?? {})) if (at(key) !== want) problems.push(`${key} is ${at(key)}, not ${want}`);
  for (const [op, compare, word] of [['atMost', (a, b) => a <= b, 'above'], ['atLeast', (a, b) => a >= b, 'below']]) {
    for (const [key, bound] of Object.entries(terms[op] ?? {})) {
      if (!Number.isFinite(at(key)) || !compare(at(key), bound)) problems.push(`${key} ${at(key)} is ${word} ${bound}`);
    }
  }
  if (!standingGrant) problems.push('the project has no standing grant (chain.standingGrant) for stage plan limits');
  else for (const stage of program.stages) for (const lane of stage.lanes) {
    problems.push(...standingGrantLimitProblems(lane.plan_snapshot, standingGrant.terms).map(p => `${lane.plan}: ${p}`));
  }
  return problems;
}

export { surface, containsSurface, surfacesOverlap };

/** A temporary copy of `<base>:<dir>` (the backlog as landed, which every worktree's .git shares; no fetch), or
 * null when the ref cannot be read. BF-MV4BRR5Z6BIB: the main checkout's working tree moves only on a launch, so
 * a task a boundary closes after a stage's last unit stayed open to `next` and the stage could not end. */
export function landedBacklogDir(root, dir, base) {
  const git = (args, extra = {}) => spawnSync('git', ['-C', root, ...args], { maxBuffer: 256 * 1024 * 1024, ...extra });
  const ls = git(['ls-tree', '-r', '-z', '--name-only', base, '--', dir], { encoding: 'utf8' });
  if (ls.status !== 0) return null;
  const names = ls.stdout.split('\0').filter(n => n.endsWith('.md'));
  const cat = git(['cat-file', '--batch'], { input: names.map(n => `${base}:${n}\n`).join('') });
  if (cat.status !== 0) return null;
  const tmp = mkdtempSync(path.join(tmpdir(), 'orbit-landed-backlog-'));
  let buf = cat.stdout, offset = 0;
  for (const name of names) {
    const eol = buf.indexOf(0x0a, offset);
    const header = /^\S+ blob (\d+)$/.exec(buf.subarray(offset, eol).toString()); // safety-allow: regular-expression match, no child process
    if (!header) { rmSync(tmp, { recursive: true, force: true }); return null; }
    const start = eol + 1, size = Number(header[1]);
    const file = path.join(tmp, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, buf.subarray(start, start + size));
    offset = start + size + 1;
  }
  return tmp;
}

/** The project's backlog records: as landed on the base for the default reader (an adapter reads what it reads).
 * `local` reads the working tree instead, for the forms that read plans from it (`check --local`, the dry run):
 * BF-MVGL13KIYLQA, a draft that mints a member in its own pull request could never pass the local check. */
export async function programRecords(root, { base = `origin/${chainConfig(root).base}`, local = false } = {}) {
  const adapter = await projectAdapter(root);
  const config = optionalProject(root), dir = config?.backlog?.dir;
  if (config?.adapter || !dir) return adapter.loadBacklogRecords(root, dir ?? '');
  const landed = local ? null : landedBacklogDir(root, dir, base);
  const at = landed ?? root;
  try {
    const records = await adapter.loadBacklogRecords(at, dir);
    // The default reader supplies dependency facts; rowOf supplies route/outcome facts as well.
    const rows = new Map(ledger({ root: at, dir: containedPath(at, dir), cli: config.backlog.cli }).all.map(r => [r.id, r]));
    return records.map(r => ({ ...r, ...rows.get(r.id) }));
  } finally { if (landed) rmSync(landed, { recursive: true, force: true }); }
}

function baseText(root, file, base) {
  const r = spawnSync('git', ['-C', root, 'show', `${base}:${file}`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${file}: not landed on ${base}`);
  return r.stdout;
}

/** No fetch: a landed file must match the local remote-tracking base. Tests inject the base. */
export function landedText(root, file, base = `origin/${chainConfig(root).base}`) {
  const landed = baseText(root, file, base);
  const text = readFileSync(containedPath(root, file), 'utf8');
  if (landed !== text) throw new Error(`${file}: differs from ${base}`);
  return text;
}

/** Pure checker: plan texts and ledger rows may be supplied by the caller. */
export function checkProgram(text, { root = REPO_ROOT, programPath = null, readPlan, local = false, records = [], files = true, trackedPaths = null } = {}) {
  const parsed = parsePlan(text), errors = [];
  if (parsed.error) return { ok: false, errors: [parsed.error], program: null };
  readPlan ??= file => {
    const working = () => readFileSync(containedPath(root, file), 'utf8');
    if (local) return working();
    const base = `origin/${chainConfig(root).base}`;
    let landed;
    try { landed = baseText(root, file, base); }
    catch (e) { errors.push(e.message); return working(); }
    try { if (landed !== working()) errors.push(`${file}: differs from ${base}`); }
    catch (e) { errors.push(`${file}: ${e.message}`); }
    return landed;
  };
  const p = parsed.frontMatter;
  if (object(p.limits) && !Object.hasOwn(p.limits, 'unattended_mints')) {
    const value = unattendedMintDefault(chainConfig(root).programGrant);
    if (value !== null) p.limits.unattended_mints = value;
  }
  // Known directory prefixes use git's spelling, including on case-insensitive filesystems.
  // Unknown future paths still compare lexically; no tree walk decides surface overlap.
  const tracked = trackedPaths ?? spawnSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8' }).stdout?.split('\0').filter(Boolean) ?? [];
  const spellings = new Map();
  for (const file of tracked) {
    const parts = file.split('/');
    for (let n = 1; n <= parts.length; n++) {
      const prefix = parts.slice(0, n).join('/'), key = prefix.toLowerCase();
      if (!spellings.has(key)) spellings.set(key, new Set());
      spellings.get(key).add(prefix);
    }
  }
  const canonical = value => {
    const s = surface(value, root), parts = s.name.split('/');
    for (let n = 1; n <= parts.length; n++) {
      const prefix = parts.slice(0, n).join('/'), known = spellings.get(prefix.toLowerCase());
      if (known && !known.has(prefix)) throw new Error(`not canonical git path casing: ${value}`);
    }
    return s;
  };
  const keys = (v, allowed, where) => {
    if (!object(v)) { errors.push(`${where}: must be a mapping`); return false; }
    for (const k of Object.keys(v)) if (!allowed.includes(k)) errors.push(`${where}.${k}: unknown key`);
    return true;
  };
  const list = (v, where) => { if (!Array.isArray(v) || !v.length) { errors.push(`${where}: must be a non-empty list`); return []; } return v; };
  const slug = (v, where) => { if (typeof v !== 'string' || !SLUG.test(v)) errors.push(`${where}: must be a lowercase slug`); };
  const title = (v, where) => { if (typeof v !== 'string' || !v.trim()) errors.push(`${where}: must be non-empty`); };
  keys(p, ['program_version', 'program', 'title', 'outcome', 'shared', 'limits', 'stages'], 'program');
  if (p.program_version !== 1) errors.push('program_version: must be 1');
  slug(p.program, 'program'); title(p.title, 'title');
  if ('outcome' in p) title(p.outcome, 'outcome');
  if (programPath) {
    try {
      const s = canonical(programPath);
      const plans = optionalProject(root)?.chain?.plans;
      if (s.module || (plans && programPath !== `${plans}/${p.program}/PROGRAM.md`)) errors.push(`program file must be ${plans}/${p.program}/PROGRAM.md`);
    } catch (e) { errors.push(e.message); }
  }
  if (keys(p.limits, Object.keys(LIMITS), 'limits')) for (const [k, [lo, hi, integer]] of Object.entries(LIMITS)) {
    const n = p.limits[k];
    if (!Number.isFinite(n) || (integer ? !Number.isInteger(n) || n < lo : n <= lo) || n > hi) errors.push(`limits.${k}: invalid limit`);
  }
  const shared = [];
  if ('shared' in p && !Array.isArray(p.shared)) errors.push('shared: must be a list');
  for (const value of Array.isArray(p.shared) ? p.shared : []) try { shared.push(canonical(value)); } catch (e) { errors.push(e.message); }
  const ids = new Set(), plans = new Set(), locations = new Map(), checked = [];
  const stages = list(p.stages, 'stages');
  stages.forEach((s, si) => {
    if (!keys(s, ['id', 'title', 'outcome', 'replaces', 'lanes'], `stages[${si}]`)) return;
    slug(s.id, 'stage.id'); title(s.title, 'stage.title');
    if ('outcome' in s) title(s.outcome, 'stage.outcome');
    if (ids.has(s.id)) errors.push(`duplicate stage id: ${s.id}`);
    if ('replaces' in s && !ids.has(s.replaces)) errors.push(`${s.id}: replaces must name an earlier stage`);
    ids.add(s.id);
    const lanes = list(s.lanes, `${s.id}.lanes`), surfaces = [];
    if (lanes.length > p.limits?.lanes) errors.push(`${s.id}: more lanes than limits.lanes`);
    lanes.forEach((l, li) => {
      if (!keys(l, ['plan', 'surfaces'], `${s.id}.lanes[${li}]`)) return;
      if (plans.has(l.plan)) errors.push(`duplicate plan: ${l.plan}`);
      plans.add(l.plan);
      const ss = [];
      for (const v of list(l.surfaces, 'surfaces')) try { ss.push(canonical(v)); } catch (e) { errors.push(e.message); }
      for (const a of ss) for (const b of shared) if (surfacesOverlap(a, b)) errors.push(`${s.id}: lane surface ${a.name} overlaps shared surface ${b.name}`);
      for (const previous of surfaces) if (ss.some(a => previous.some(b => surfacesOverlap(a, b)))) errors.push(`${s.id}: lanes have overlapping surfaces`);
      surfaces.push(ss);
      try {
        if (canonical(l.plan).module) throw new Error('plan must be a literal file path');
        const planText = readPlan(l.plan);
        const raw = parsePlan(planText);
        if (raw.error) throw new Error(raw.error);
        // Defaults belong to the checked project, not the checkout importing this module.
        const defaults = chainConfig(root).briefs;
        const result = checkPlanObject({ ...raw.frontMatter, briefs: { agent: defaults.agent, supervisor: defaults.supervisor, ...raw.frontMatter.briefs } }, raw.body, { root, planPath: l.plan, files });
        if (!result.ok) throw new Error(result.errors.join('; '));
        checked.push({ stage: si, lane: li, plan: l.plan, snapshot: result.plan, sha256: createHash('sha256').update(planText).digest('hex') });
        result.plan.units.forEach((u, ui) => {
          for (const v of u.scope.paths) {
            const candidate = canonical(v);
            if (![...ss, ...shared].some(a => containsSurface(a, candidate))) errors.push(`${l.plan}: scope.paths ${v} outside lane surfaces`);
          }
          for (const task of u.scope.tasks) {
            const loc = { stage: si, lane: li, unit: ui, plan: l.plan };
            if (!locations.has(task)) locations.set(task, []);
            locations.get(task).push(loc);
          }
        });
      } catch (e) { errors.push(`${l.plan}: ${e.message}`); }
    });
  });
  const rows = new Map(records.map(r => [r.id, r]));
  const replaced = new Set(stages.map(s => s?.replaces).filter(Boolean));
  const active = loc => !replaced.has(stages[loc.stage].id);
  for (const [task, locs] of locations) for (const loc of locs) {
    if (!rows.has(task)) { errors.push(`${task}: missing ledger record`); continue; }
    // Frozen plans are history; unfinished dependencies must precede their active replacement consumers.
    if (!active(loc)) continue;
    for (const dep of rows.get(task).depends_on ?? []) {
      if (rows.get(dep)?.status === 'DONE') continue;
      const candidates = (locations.get(dep) ?? []).filter(active);
      if (!candidates.some(d => d.stage < loc.stage || (d.plan === loc.plan && d.unit < loc.unit))) errors.push(`${task}: open dependency ${dep} is not in an earlier stage or earlier unit of its plan`);
    }
  }
  if (errors.length) return { ok: false, errors, program: null };
  return { ok: true, errors, program: { ...p, shared: p.shared ?? [], stages: stages.map((s, si) => ({ ...s, lanes: s.lanes.map((l, li) => {
    const plan = checked.find(x => x.stage === si && x.lane === li);
    return { ...l, plan_snapshot: plan.snapshot, plan_sha256: plan.sha256 };
  }) })) } };
}

export async function checkProgramFile(file, { root = REPO_ROOT, ...options } = {}) {
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  const text = readFileSync(containedPath(root, rel), 'utf8');
  return checkProgram(text, { root, programPath: rel, records: await programRecords(root, { local: options.local === true }), ...options });
}
export async function main(args) {
  const file = args.find(x => !x.startsWith('--'));
  if (!file || args.some(x => x.startsWith('--') && !['--json', '--local'].includes(x))) { console.error('usage: program check <program file> [--local] [--json]'); return 2; }
  try {
    const result = await checkProgramFile(file, { local: args.includes('--local') });
    if (result.ok) result.grantProblems = programGrantProblems(result.program, chainConfig());
    if (args.includes('--json')) console.log(JSON.stringify(result));
    else console.log(result.ok ? `program valid\nprogram grant: ${result.grantProblems.length ? `outside it (${result.grantProblems.join('; ')}): the program needs its own grant` : 'inside it'}` : result.errors.join('\n'));
    return result.ok ? 0 : 1;
  } catch (e) { console.error(e.message); return 1; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
