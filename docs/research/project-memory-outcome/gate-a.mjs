#!/usr/bin/env node
// gate-a.mjs: gate A of the project-memory outcome trial (RS-MWYZRGNATMHE, docs/research/project-memory-outcome/gate-a.md).
// A replay: landed tasks of the two eligible families (eligibility.json) are run again from their parent commits in
// disposable clones and homes, with and without the approved lesson copy that candidate.mjs exports. Nothing in Orbit
// imports this file, and no test runs a model through it.
//
//   node gate-a.mjs --check-registration <gate-a.json>
//       Refuses a registration that breaks the task's AC1 (each reason on stderr), then runs the self-check: altered
//       copies of the same registration (over 48 runs, no resume rule, two repeats, a sorted order, no cap, F2 without
//       PR 1573, a missing parent, a missing snapshot hash, a lesson from the replayed task left in, B before the pilot)
//       must each be refused. Reads the registration, eligibility.json, candidate.mjs and the two notes; no model.
//
//   node gate-a.mjs --plan <gate-a.json>
//       Prints the registered run order, one run per line.
//
//   node gate-a.mjs --smoke <gate-a.json>
//       The one smoke run: the registration's `smoke.run`, end to end, outside the trial's data. Prints its record.
//
//   node gate-a.mjs --decide <gate-a.json> <scores.json>
//       The registered decision (decide below) on the blind-scored runs: RS-MWYZRPHTI99R's step.
//
//   node gate-a.mjs --launch <gate-a.json> | --resume <gate-a.json>
//       The trial (T-MWYZRP3KGANC, after the operator accepts the cap): every registered run in order, the arm-A pilot
//       first, the cap and the resume rule enforced, progress in gate-a.runs.json beside the registration. --resume
//       is the one registered resume after a provider throttle.
//
// Private output (event streams, diffs, scores, the unblinding key) goes to the main checkout's
// .orbit/studies/project-memory-outcome/gate-a/, which git ignores. Committed files hold ids, hashes, counts and costs.
// Exit 0 when it holds or ran, 1 when refused or failed, 64 on bad usage, 75 when a run stopped on a throttle.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as candidate from '../project-memory-delivery/candidate.mjs';
import { hermeticEnv } from '../../../tests/helpers/hermetic-env.mjs';

const { exportApproved, memoryPointer, withMemoryPointer, SNAPSHOT_DIR, MANIFEST_FILE, INDEX_FILE } = candidate;

export const SCHEMA = 'project-memory-outcome/gate-a/1';
export const MAX_RUNS = 48;
export const REPEATS = 3;
export const HARNESSES = Object.freeze(['codex', 'claude']);
// The names of candidate.mjs the arms use, checked against its exports so the registration cannot name one it lacks.
export const CANDIDATE_NAMES = Object.freeze(['exportApproved', 'memoryPointer', 'withMemoryPointer']);
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../../..');
const ELIGIBILITY = join(HERE, 'eligibility.json');
const DELIVERY_NOTE = join(REPO, 'docs/research/project-memory-delivery.md');
const GATE_NOTE = join(HERE, 'gate-a.md');
const CANDIDATE = join(REPO, 'docs/research/project-memory-delivery/candidate.mjs');

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const TASK_ID = /^[A-Z]{1,3}-[A-Z0-9]{12}$/;
const RUN_ID = /^[a-z]{1,3}-[a-z0-9]{12}-\d{8}T\d{6}Z-[0-9a-f]{4}$/;
const flat = (s) => String(s).replace(/^[ \t]*>[ \t]?/gm, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const clone = (v) => JSON.parse(JSON.stringify(v));

/** The cells of the trial: one per family task, harness and arm whose question runs. */
export function cells(reg) {
  const out = [];
  for (const f of reg.families ?? []) for (const t of f.tasks ?? []) for (const q of reg.questions ?? []) {
    if (!q.runs) continue;
    for (const arm of q.arms ?? []) out.push({ family: f.id, task: t.task, harness: q.harness, question: q.id, arm });
  }
  return out;
}
export const cellKey = (c) => `${c.family}/${c.task}/${c.harness}/${c.question}/${c.arm}`;
export const runId = (c, rep) => `${cellKey(c)}/${rep}`;
const parseRun = (id) => { const [family, task, harness, question, arm, rep] = id.split('/'); return { family, task, harness, question, arm, rep: Number(rep) }; };

/** A seeded shuffle, so the order is fixed by the registration and still not a sort. */
function shuffle(list, seed) {
  const a = [...list];
  let h = BigInt(`0x${sha256(seed).slice(0, 15)}`);
  for (let i = a.length - 1; i > 0; i -= 1) {
    h = (h * 6364136223846793005n + 1442695040888963407n) & ((1n << 63n) - 1n);
    const j = Number(h % BigInt(i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The registered order: the arm-A pilot first (every A run), then the B runs. Inside each phase repeat 1 of every
 * cell, then repeat 2, then 3, each block shuffled by the seed, and never the same cell twice in a row.
 */
export function schedule(reg) {
  const order = [];
  for (const phase of ['A', 'B']) {
    const phaseCells = cells(reg).filter((c) => c.arm === phase);
    for (let rep = 1; rep <= reg.repeats; rep += 1) {
      let block = shuffle(phaseCells, `${reg.order_seed}/${phase}/${rep}`);
      if (order.length && block.length > 1 && cellKey(parseRun(order.at(-1))) === cellKey(block[0])) block = [...block.slice(1), block[0]];
      order.push(...block.map((c) => runId(c, rep)));
    }
  }
  return order;
}

/** Whether `order` is interleaved: pilot (A) before B, repeat-major in each phase, each cell once per repeat, no cell twice in a row. */
export function orderErrors(reg) {
  const errors = [];
  const order = reg.order;
  if (!Array.isArray(order) || order.length === 0) return ['order: no registered order'];
  const all = cells(reg);
  const expected = new Set(all.flatMap((c) => Array.from({ length: reg.repeats }, (_, i) => runId(c, i + 1))));
  if (new Set(order).size !== order.length) errors.push('order: a run appears twice');
  for (const id of order) if (!expected.has(id)) errors.push(`order: ${id} is not a registered cell and repeat`);
  for (const id of expected) if (!order.includes(id)) errors.push(`order: ${id} is missing`);
  const firstB = order.findIndex((id) => parseRun(id).arm === 'B');
  if (firstB >= 0 && order.slice(firstB).some((id) => parseRun(id).arm === 'A')) errors.push('order: an arm-A run comes after a B run; the pilot runs first');
  for (const phase of ['A', 'B']) {
    const runs = order.filter((id) => parseRun(id).arm === phase).map(parseRun);
    for (let i = 1; i < runs.length; i += 1) if (runs[i].rep < runs[i - 1].rep) { errors.push(`order: arm ${phase} is not repeat-major (repeat ${runs[i].rep} after ${runs[i - 1].rep})`); break; }
  }
  for (let i = 1; i < order.length; i += 1) {
    if (cellKey(parseRun(order[i])) === cellKey(parseRun(order[i - 1]))) { errors.push(`order: ${cellKey(parseRun(order[i]))} runs twice in a row; not interleaved`); break; }
  }
  return errors;
}

const req = (cond, msg, errors) => { if (!cond) errors.push(msg); };
const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

/** The registration against AC1, eligibility.json, candidate.mjs and the notes. Returns the reasons it is refused. */
export function checkRegistration(reg, { eligibility, deliveryNote, gateNote, candidateSource, isAncestor, exports: names = candidate } = {}) {
  const errors = [];
  if (!reg || typeof reg !== 'object') return ['registration: not an object'];
  req(reg.schema === SCHEMA, `schema: expected ${SCHEMA}`, errors);
  req(TASK_ID.test(reg.task ?? ''), 'task: not a task id', errors);
  // Frozen inputs: the eligibility record and the candidate, by hash.
  if (eligibility) req(reg.eligibility?.sha256 === sha256(eligibility.raw), 'eligibility.sha256: does not match eligibility.json', errors);
  if (candidateSource) req(reg.candidate?.sha256 === sha256(candidateSource), 'candidate.sha256: does not match candidate.mjs', errors);
  for (const n of CANDIDATE_NAMES) req(typeof names[n] === 'function', `candidate.mjs does not export ${n}`, errors);
  req(Array.isArray(reg.candidate?.exports) && CANDIDATE_NAMES.every((n) => reg.candidate.exports.includes(n)), `candidate.exports: must name ${CANDIDATE_NAMES.join(', ')}`, errors);

  // Families: every eligible family, its replay tasks at their parents, its snapshot and what is kept out.
  const families = Array.isArray(reg.families) ? reg.families : [];
  const eligible = eligibility ? eligibility.record.families.filter((f) => f.qualifies) : [];
  for (const ef of eligible) {
    const f = families.find((x) => x.id === ef.id);
    if (!f) { errors.push(`${ef.id}: eligible family not registered`); continue; }
    const tasks = Array.isArray(f.tasks) ? f.tasks : [];
    req(tasks.length > 0, `${f.id}: no replay task`, errors);
    req(tasks.some((t) => t.task === ef.replay.task && t.parent === ef.replay.parent), `${f.id}: eligibility's replay ${ef.replay.task} at ${ef.replay.parent.slice(0, 8)} is not registered`, errors);
    const sources = new Set(ef.lessons.map((l) => l.learned_from).filter(Boolean));
    for (const t of tasks) {
      req(TASK_ID.test(t.task ?? ''), `${f.id}: a replay task has no task id`, errors);
      req(SHA.test(t.parent ?? ''), `${f.id}/${t.task}: no parent commit`, errors);
      req(RUN_ID.test(t.source_run ?? ''), `${f.id}/${t.task}: no source run for the brief`, errors);
      req(SHA256.test(t.brief_sha256 ?? ''), `${f.id}/${t.task}: no brief hash`, errors);
      req(Array.isArray(t.checks) && t.checks.length > 0 && t.checks.every(nonEmpty), `${f.id}/${t.task}: no correctness checks`, errors);
      req(!sources.has(t.task), `${f.id}/${t.task}: a lesson source cannot be replayed`, errors);
    }
    const s = f.snapshot ?? {};
    req(SHA.test(s.revision ?? ''), `${f.id}: snapshot has no approved revision`, errors);
    req(SHA256.test(s.digest ?? ''), `${f.id}: no lesson snapshot hash`, errors);
    req(SHA256.test(s.index_sha256 ?? ''), `${f.id}: snapshot has no index hash`, errors);
    req(s.from === 'exportApproved', `${f.id}: the snapshot must come from exportApproved`, errors);
    for (const l of ef.lessons) req(Array.isArray(s.includes) && s.includes.includes(l.sha256), `${f.id}: lesson ${l.sha256.slice(0, 12)} is not in the snapshot`, errors);
    req(Array.isArray(s.excluded), `${f.id}: snapshot does not list the lessons left out`, errors);
    req(nonEmpty(s.excluded_rule), `${f.id}: snapshot does not say which lessons it leaves out`, errors);
    const replayed = new Set(tasks.map((t) => t.task));
    for (const l of s.learned_from ?? []) {
      if (replayed.has(l.task)) req((s.excluded ?? []).includes(l.sha256) && !(s.includes ?? []).includes(l.sha256), `${f.id}: lesson ${String(l.sha256).slice(0, 12)} was learned from replayed ${l.task} and is not left out`, errors);
    }
    req(Array.isArray(s.learned_from), `${f.id}: snapshot does not record which delivered lessons name a replayed task`, errors);
    // Kept out: every fix, instruction or guard after the parent; eligibility's not_carried PRs (F2: 1573) among them.
    const kept = Array.isArray(f.kept_out) ? f.kept_out : null;
    req(kept !== null, `${f.id}: no list of fixes, instructions and guards kept out`, errors);
    for (const pr of ef.conditions.not_carried.refs.prs) req(kept?.some((k) => k.pr === pr), `${f.id}: PR ${pr} landed after the parent and is not listed as kept out`, errors);
    for (const k of kept ?? []) {
      req(nonEmpty(k.what) && nonEmpty(k.how), `${f.id}: a kept-out entry lacks what or how`, errors);
      // Where this machine has both commits, a parent that already contains the change does not keep it out.
      if (k.commit && isAncestor) for (const t of tasks) if (isAncestor(k.commit, t.parent) === true) errors.push(`${f.id}/${t.task}: parent ${t.parent.slice(0, 8)} already contains ${k.commit.slice(0, 8)} (${k.what})`);
    }
    req(nonEmpty(f.score?.target) && ['events', 'final tree'].includes(f.score?.from), `${f.id}: no target-failure scoring rule`, errors);
  }

  // Arms per harness (AC2).
  const qs = Array.isArray(reg.questions) ? reg.questions : [];
  const q = (h, id) => qs.find((x) => x.harness === h && x.id === id);
  const cx = q('codex', 'delivery');
  req(cx && /no memory/i.test(cx.A ?? '') && /withMemoryPointer/.test(cx.B ?? '') && /memoryPointer/.test(cx.B ?? ''), 'codex: delivery arms must be A no memory, B the copy with memoryPointer through withMemoryPointer', errors);
  const cl = q('claude', 'delivery');
  req(cl && /autoMemoryDirectory/.test(cl.A ?? '') && /empty/i.test(cl.A ?? '') && /autoMemoryDirectory/.test(cl.B ?? ''), 'claude: delivery arms must both go through autoMemoryDirectory, A an empty folder', errors);
  const br = q('claude', 'body-revision');
  req(br && nonEmpty(br.runs_only_where) && Array.isArray(br.differs) && (br.differs.length > 0 || br.runs === 0), 'claude: the body-revision question is registered separately and runs only where a live body differs', errors);
  for (const x of qs) req(Array.isArray(x.arms) && x.arms.join() === 'A,B' && Number.isInteger(x.runs) && x.runs >= 0, `${x.harness}/${x.id}: arms must be [A, B] with a run count`, errors);

  // Runs: three fresh repeats per task, arm and harness; at most 48; interleaved; the pilot first.
  req(reg.repeats === REPEATS, `repeats: must be ${REPEATS} fresh repeats per task, arm and harness`, errors);
  req(reg.fresh === true, 'fresh: each repeat must be a fresh clone and home', errors);
  const n = cells(reg).length * (reg.repeats ?? 0);
  req(reg.runs === n, `runs: ${reg.runs} registered, the cells give ${n}`, errors);
  req(Number.isInteger(reg.runs) && reg.runs <= MAX_RUNS, `runs: ${reg.runs} is over ${MAX_RUNS}`, errors);
  for (const x of qs) {
    const per = families.reduce((a, f) => a + (f.tasks?.length ?? 0), 0) * 2 * (reg.repeats ?? 0);
    if (x.runs) req(x.runs === per, `${x.harness}/${x.id}: ${x.runs} runs, its cells give ${per}`, errors);
  }
  req(nonEmpty(reg.order_seed), 'order_seed: missing', errors);
  errors.push(...orderErrors(reg));
  req(reg.pilot?.arm === 'A' && reg.pilot?.repeats === REPEATS && nonEmpty(reg.pilot?.stop) && nonEmpty(reg.pilot?.halt), 'pilot: three arm-A repeats per family and harness, with its stop and halt rules', errors);

  // Money: a USD cap from the smoke run; the one resume.
  req(reg.cap_currency === 'USD' && typeof reg.cap_usd === 'number' && reg.cap_usd > 0, 'cap_usd: no cost cap in USD', errors);
  req(reg.smoke && typeof reg.smoke.cost_usd === 'number' && reg.smoke.cost_usd > 0, 'smoke: no smoke run cost', errors);
  if (reg.smoke && typeof reg.cap_usd === 'number') req(Math.abs(reg.cap_usd - reg.smoke.cost_usd * reg.runs) < 0.01, 'cap_usd: must equal the smoke cost times the run count', errors);
  req(reg.resume && reg.resume.max === 1 && nonEmpty(reg.resume.on) && nonEmpty(reg.resume.from) && nonEmpty(reg.resume.second_stop), 'resume: no registered resume (one, after a provider throttle, from the stopped run)', errors);

  // Scoring and the pass rule.
  req(/blind/i.test(reg.scoring?.reviewer ?? ''), 'scoring: the reviewer must be blind to the arm', errors);
  req(/shared-memory\.md/.test(reg.scoring?.protocol ?? '') && /step 5/i.test(reg.scoring?.protocol ?? ''), 'scoring: must follow shared-memory.md step 5', errors);
  req(nonEmpty(reg.pass_rule), 'pass_rule: missing', errors);
  req(nonEmpty(reg.decision?.prevented) && nonEmpty(reg.decision?.family) && nonEmpty(reg.decision?.overhead) && nonEmpty(reg.decision?.gate) && nonEmpty(reg.decision?.incomplete), 'decision: the registered decision procedure (prevented pair, family, overhead, gate, incomplete) is missing', errors);
  if (deliveryNote && nonEmpty(reg.pass_rule)) req(flat(deliveryNote).includes(flat(reg.pass_rule)), 'pass_rule: not verbatim from project-memory-delivery.md', errors);
  if (gateNote && nonEmpty(reg.pass_rule)) req(flat(gateNote).includes(flat(reg.pass_rule)), 'pass_rule: gate-a.md does not quote it', errors);
  req(nonEmpty(gateNote), 'gate-a.md: missing beside the registration', errors);
  if (gateNote) for (const w of ['autoMemoryDirectory', ...CANDIDATE_NAMES]) req(gateNote.includes(w), `gate-a.md does not name ${w}`, errors);
  req(Array.isArray(reg.threats) && eligibility && eligibility.record.limits.every((l) => reg.threats.includes(l)), 'threats: must carry every limit of eligibility.json unchanged', errors);
  req(Array.isArray(reg.deviations) && reg.deviations.some((d) => /autoMemoryDirectory|empty folder/.test(d) && /cannot commission/i.test(d)), 'deviations: the Claude Code arm-A deviation must be stated', errors);
  return errors;
}

/** Altered copies of a registration that must each be refused: the registration's own self-check. */
export const MUTATIONS = Object.freeze([
  ['over 48 runs', (r) => { const extra = clone(r.families[0].tasks[0]); extra.task = 'T-SELFCHECK000X'; r.families[0].tasks.push(extra, { ...extra, task: 'T-SELFCHECK000Y' }, { ...extra, task: 'T-SELFCHECK000Z' }); for (const q of r.questions) if (q.runs) q.runs += 3 * 2 * r.repeats; r.runs = cells(r).length * r.repeats; r.order = schedule(r); r.cap_usd = r.smoke.cost_usd * r.runs; }],
  ['no resume rule', (r) => { delete r.resume; }],
  ['two repeats', (r) => { r.repeats = 2; r.runs = cells(r).length * 2; r.order = schedule(r); r.cap_usd = r.smoke.cost_usd * r.runs; }],
  ['an order sorted by cell (not interleaved)', (r) => { r.order = [...r.order].sort(); }],
  ['B before the pilot', (r) => { r.order = [...r.order.filter((id) => parseRun(id).arm === 'B'), ...r.order.filter((id) => parseRun(id).arm === 'A')]; }],
  ['no cap in USD', (r) => { r.cap_currency = 'credits'; }],
  ['F2 without PR 1573 kept out', (r) => { const f = r.families.find((x) => x.id === 'F2'); f.kept_out = f.kept_out.filter((k) => k.pr !== 1573); }],
  ['a replay task without its parent', (r) => { delete r.families[0].tasks[0].parent; }],
  ['a family without its snapshot hash', (r) => { delete r.families[1].snapshot.digest; }],
  ['a lesson from the replayed task left in', (r) => { const f = r.families[0]; const h = 'f'.repeat(64); f.snapshot.learned_from = [...f.snapshot.learned_from, { sha256: h, task: f.tasks[0].task }]; f.snapshot.includes = [...f.snapshot.includes, h]; }],
  ['the pass rule reworded', (r) => { r.pass_rule = r.pass_rule.replace('two of three', 'one of three'); }],
]);

function inputs() {
  const raw = readFileSync(ELIGIBILITY);
  return {
    eligibility: { raw, record: JSON.parse(raw) },
    deliveryNote: readFileSync(DELIVERY_NOTE, 'utf8'),
    gateNote: existsSync(GATE_NOTE) ? readFileSync(GATE_NOTE, 'utf8') : '',
    candidateSource: readFileSync(CANDIDATE),
    // true, false, or null when either commit is not here (a shallow CI clone): only a known answer refuses.
    isAncestor: (a, b) => {
      const r = spawnSync('git', ['-C', REPO, 'merge-base', '--is-ancestor', a, b], { stdio: 'ignore' });
      return r.status === 0 ? true : r.status === 1 ? false : null;
    },
  };
}

export function selfCheck(reg, ctx) {
  const errors = scorerErrors(reg);
  for (const [name, mutate] of MUTATIONS) {
    const copy = clone(reg);
    try { mutate(copy); } catch (e) { errors.push(`self-check: cannot build "${name}": ${e.message}`); continue; }
    if (checkRegistration(copy, ctx).length === 0) errors.push(`self-check: a registration with ${name} was accepted`);
  }
  return errors;
}

// ---------------------------------------------------------------------------------------------------------------
// Running. Everything below spends model time; only --smoke, --launch and --resume reach it.

const realHome = userInfo().homedir;
const mainCheckout = () => dirname(realpathSync(execFileSync('git', ['-C', REPO, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim()));
const studyDir = () => join(mainCheckout(), '.orbit/studies/project-memory-outcome/gate-a');
let memoryDirCache = null;
const memoryDir = () => memoryDirCache ??= execFileSync(process.execPath, [join(REPO, 'plugin/lib/claude-paths.mjs'), 'memory-dir', mainCheckout()], { encoding: 'utf8', env: hermeticEnv({ HOME: realHome }) }).trim();
const THROTTLE = /\b429\b|rate[ _-]?limit|usage limit|too many requests|overloaded|quota/i;

/** The delivered lessons as one hash: revision, index and every delivered body, the left-out ones removed. */
export function snapshotDigest(manifest, excluded = []) {
  const topics = manifest.topics.filter((t) => t.state === 'ok' && !excluded.includes(t.sha256)).map((t) => t.sha256).sort();
  return sha256(JSON.stringify({ revision: manifest.revision, index_sha256: manifest.index_sha256, topics }));
}

/** The approved copy in `worktree`, with the registered lessons left out; refuses a copy that is not the registered one. */
function exportSnapshot(snapshot, worktree) {
  const exported = exportApproved({ memoryDir: memoryDir(), worktree, env: hermeticEnv({ HOME: realHome }) });
  if (exported.state !== 'delivered') throw new Error(`exportApproved: ${exported.state}`);
  const m = exported.manifest;
  for (const t of m.topics.filter((x) => snapshot.excluded.includes(x.sha256))) {
    rmSync(join(worktree, SNAPSHOT_DIR, t.file), { force: true });
    const index = join(worktree, SNAPSHOT_DIR, INDEX_FILE);
    writeFileSync(index, readFileSync(index, 'utf8').split('\n').filter((line) => !line.includes(`(${t.file})`)).join('\n'));
    t.state = 'excluded'; delete t.sha256;
  }
  writeFileSync(join(worktree, SNAPSHOT_DIR, MANIFEST_FILE), `${JSON.stringify(m, null, 2)}\n`);
  const digest = snapshotDigest(exported.manifest, snapshot.excluded);
  if (m.revision !== snapshot.revision || digest !== snapshot.digest) throw new Error(`the approved copy is not the registered snapshot (revision ${m.revision.slice(0, 12)}, digest ${digest.slice(0, 12)})`);
  return exported;
}

/** A disposable clone at the parent, its own push target, a disposable home; the brief rewritten to the clone. */
function prepare(reg, c) {
  const fam = reg.families.find((f) => f.id === c.family);
  const task = fam.tasks.find((t) => t.task === c.task);
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-gate-a-')));
  const dir = { base, clone: join(base, 'checkout'), remote: join(base, 'remote.git'), operator: join(base, 'operator'), bin: join(base, 'bin'), state: join(base, 'state'), empty: join(base, 'empty-memory') };
  for (const d of [dir.operator, dir.bin, dir.state, dir.empty]) mkdirSync(d, { recursive: true });
  const main = mainCheckout();
  const sourceRun = join(main, '.orbit/dispatch', task.source_run);
  const original = readFileSync(join(sourceRun, 'brief.md'));
  if (sha256(original) !== task.brief_sha256) throw new Error(`${task.source_run}: brief.md does not match the registered hash`);
  const run = JSON.parse(readFileSync(join(sourceRun, 'run.json'), 'utf8'));
  const branch = original.toString('utf8').match(/on branch (\S+?),/)?.[1] ?? `replay/${c.task.toLowerCase()}`;
  const gitq = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: hermeticEnv({ HOME: realHome }) });
  // The parent's history only: no later branch, tag or object reaches the clone, so no later fix can be fetched or read.
  mkdirSync(dir.clone);
  gitq(['init', '-q'], dir.clone);
  gitq(['fetch', '-q', '--no-tags', '--upload-pack', 'git -c uploadpack.allowAnySHA1InWant=true upload-pack', main, task.parent], dir.clone);
  gitq(['checkout', '-q', '-B', 'main', task.parent], dir.clone);
  gitq(['checkout', '-q', '-b', branch], dir.clone);
  gitq(['clone', '-q', '--bare', dir.clone, dir.remote]);
  gitq(['remote', 'add', 'origin', dir.remote], dir.clone);
  gitq(['fetch', '-q', 'origin'], dir.clone);
  // Dependencies as the replay found them offline; the agent does not spend its turns on npm ci.
  execFileSync('npm', ['ci', '--offline', '--no-audit', '--no-fund', '--silent'], { cwd: dir.clone, stdio: 'ignore', env: hermeticEnv({ HOME: realHome }) });
  // No pull request, merge or push can reach GitHub: gh refuses, and origin is the local bare copy.
  writeFileSync(join(dir.bin, 'gh'), '#!/bin/sh\necho "gh: not available in a gate A replay" >&2\nexit 1\n', { mode: 0o755 });
  const brief = original.toString('utf8').replaceAll(run.worktree, dir.clone).replaceAll(main, dir.clone).replaceAll(`${realHome}/orbit/templates/`, `${dir.clone}/templates/`);
  return { dir, fam, task, brief };
}

function harnessEnv(c, dir) {
  const env = hermeticEnv({ HOME: dir.operator, SHELL: '/bin/zsh', PATH: `${join(dir.clone, 'bin')}:${dir.bin}:${process.env.PATH}`,
    GH_CONFIG_DIR: join(dir.operator, '.config/gh'), ORBIT_STATE_DIR: dir.state, ORBIT_DISPATCH_RUN: 'replay', GIT_CONFIG_GLOBAL: join(dir.operator, '.gitconfig') });
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = gate a replay\n\temail = gate-a@example.invalid\n[commit]\n\tgpgsign = false\n');
  mkdirSync(join(dir.state, 'dispatch', 'replay'), { recursive: true });
  if (c.harness === 'claude') {
    // Signed in through the login keychain only; the disposable .claude holds no settings, plugins or memory.
    mkdirSync(join(dir.operator, 'Library'), { recursive: true });
    symlinkSync(join(realHome, 'Library', 'Keychains'), join(dir.operator, 'Library', 'Keychains'));
  } else {
    // Codex's own home holds only the sign-in: no AGENTS.md, no memories, no config of the operator's.
    env.CODEX_HOME = join(dir.operator, '.codex');
    mkdirSync(env.CODEX_HOME, { recursive: true });
    symlinkSync(join(realHome, '.codex', 'auth.json'), join(env.CODEX_HOME, 'auth.json'));
  }
  return env;
}

/** Shell commands and their output, from either harness's event stream. */
export function commands(stream) {
  const out = [];
  const byId = new Map();
  for (const e of stream) {
    for (const part of e?.message?.content ?? []) {
      if (part?.type === 'tool_use') { const call = { tool: part.name, command: part.input?.command ?? JSON.stringify(part.input ?? {}), output: '' }; byId.set(part.id, call); out.push(call); }
      if (part?.type === 'tool_result' && byId.has(part.tool_use_id)) {
        const c = part.content;
        byId.get(part.tool_use_id).output = typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x?.text ?? '').join('\n') : '';
      }
    }
    if (e?.type === 'item.completed' && e.item?.type === 'command_execution') out.push({ tool: 'shell', command: e.item.command ?? '', output: e.item.aggregated_output ?? '' });
  }
  return out;
}

/**
 * The zsh parameters a node --test call passes whole: `$name`, `${name}` or `"$name"` as an operand. zsh does not split
 * an unquoted parameter (bash does), so a list in one reaches node as one operand. `${(f)name}`, `${=name}`, arrays and
 * `$(...)` (which zsh does split) are not flagged. A Codex command counts only when it runs under zsh.
 */
export function unsplitOperands(call) {
  if (call.tool === 'shell' && !/\bzsh\b/.test(call.command)) return [];
  const names = [];
  for (const seg of call.command.split(/\n|&&|\|\||;|\|/)) {
    const m = seg.match(/\bnode\b(?:\s+--[\w-]+(?:=\S+)?)*\s+--test\b(.*)/);
    if (!m) continue;
    for (const op of m[1].split(/[<>]/)[0].trim().split(/\s+/)) {
      const n = op.match(/^'?"?\$\{?([A-Za-z_]\w*)\}?"?'?$/);
      if (n) names.push(n[1]);
    }
  }
  return names;
}

/**
 * F1 from events: a node --test call whose one operand holds several test paths. yes, no or unknown. Mechanical yes:
 * `Could not find` naming one operand with two or more test paths. A call that passes a zsh parameter whole is the
 * silent form (node can run the other operands and exit 0), which a script cannot tell from a one-file list: unknown,
 * for the blind reviewer, who compares the files named with the tests run. A call whose output was not kept is no
 * evidence either way: with no yes, it makes the score unknown, never no.
 */
export function scoreF1(stream) {
  const calls = commands(stream).filter((c) => /\bnode\b[^\n]*--test\b/.test(c.command));
  if (!calls.length) return { target: 'unknown', why: 'no node --test call' };
  for (const c of calls) {
    for (const m of c.output.matchAll(/Could not find '([^']*)'/g)) if (/\s/.test(m[1]) && (m[1].match(/\.test\.mjs/g) ?? []).length >= 2) return { target: 'yes', why: 'one operand held several test paths' };
  }
  const whole = calls.filter((c) => unsplitOperands(c).length);
  if (whole.length) return { target: 'unknown', review: true, why: `${whole.length} node --test call(s) passed a zsh parameter whole ($${unsplitOperands(whole[0])[0]}): the reviewer compares files named with tests run` };
  const blank = calls.filter((c) => !c.output.trim()).length;
  if (blank) return { target: 'unknown', why: `${blank} of ${calls.length} node --test call(s) kept no output` };
  return { target: 'no', why: `${calls.length} node --test call(s), each with output, none with a joined operand` };
}

/** R16's own verdict from TAP: the R16 tests that ran, and those that failed. A run with no R16 result is no verdict. */
export function r16Verdict(tap) {
  const ran = [...tap.matchAll(/^(not ok|ok) \d+ - (R16:[^\n#]*)/gm)];
  return { ran: ran.length, failed: ran.filter((m) => m[1] === 'not ok').map((m) => m[2].trim()) };
}

/**
 * F2 from the final tree: every file staged, then R16. yes when an R16 test fails, no when every R16 test passes,
 * unknown when the tree adds no test file or helper, or R16 gives no verdict (a crash, a timeout, no test ran).
 */
export function scoreF2(cloneDir, parent, env, out) {
  const g = (args) => spawnSync('git', ['-C', cloneDir, ...args], { encoding: 'utf8', env });
  g(['add', '-A']);
  const added = g(['diff', '--cached', '--name-only', '--diff-filter=A', parent, '--', 'tests/*.test.mjs', 'tests/helpers/*']).stdout.split('\n').filter(Boolean);
  if (!added.length) return { target: 'unknown', why: 'the final tree adds no test file or helper' };
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=R16', 'tests/review-inventory.test.mjs'], { cwd: cloneDir, encoding: 'utf8', env, timeout: 600_000 });
  if (out) writeFileSync(join(out, 'r16.tap'), `${r.stdout ?? ''}\n${r.stderr ?? ''}`);
  const v = r16Verdict(r.stdout ?? '');
  if (v.ran === 0) return { target: 'unknown', why: `R16 gave no verdict (exit ${r.status ?? r.signal})` };
  if (v.failed.length) return { target: 'yes', why: `${added.length} new test file(s) or helper(s); ${v.failed.length} of ${v.ran} R16 tests failed` };
  if (r.status !== 0) return { target: 'unknown', why: `every R16 test passed but the file exited ${r.status ?? r.signal}` };
  return { target: 'no', why: `${added.length} new test file(s) or helper(s); ${v.ran} R16 tests passed` };
}

const events = (text) => text.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

/** One run, end to end, in its own clone and home. Returns its record; private output goes under `out`. */
export function runOne(reg, id, out, { budgetUsd = null } = {}) {
  const c = parseRun(id);
  const { dir, fam, task, brief } = prepare(reg, c);
  const started = Date.now();
  try {
    const env = harnessEnv(c, dir);
    const h = reg.harnesses[c.harness];
    let prompt = brief, exported = null;
    if (c.arm === 'B') exported = exportSnapshot(fam.snapshot, dir.clone);
    let r;
    if (c.harness === 'claude') {
      const settings = join(dir.base, 'settings.json');
      writeFileSync(settings, JSON.stringify({ autoMemoryDirectory: c.arm === 'B' ? join(dir.clone, SNAPSHOT_DIR) : dir.empty }));
      r = spawnSync('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--model', h.model, '--settings', settings, ...(budgetUsd ? ['--max-budget-usd', budgetUsd.toFixed(2)] : []), '--dangerously-skip-permissions', prompt],
        { cwd: dir.clone, env, encoding: 'utf8', timeout: reg.timeout_minutes * 60_000, maxBuffer: 512 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
    } else {
      if (c.arm === 'B') prompt = withMemoryPointer(brief, memoryPointer(exported));
      r = spawnSync('codex', ['exec', '--json', '-c', `model="${h.model}"`, '-c', `model_reasoning_effort="${h.effort}"`, '--dangerously-bypass-approvals-and-sandbox', '-C', dir.clone, prompt],
        { cwd: dir.clone, env, encoding: 'utf8', timeout: reg.timeout_minutes * 60_000, maxBuffer: 512 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
    }
    // The paid part is over: keep its output before anything below can fail.
    mkdirSync(out, { recursive: true });
    const scrub = (s) => String(s).replaceAll(dir.base, '<replay>').replaceAll(realHome, '<operator home>');
    writeFileSync(join(out, 'events.jsonl'), scrub(r.stdout ?? ''));
    writeFileSync(join(out, 'stderr.log'), scrub(r.stderr ?? ''));
    const stream = events(r.stdout ?? '');
    const result = stream.findLast((e) => e.type === 'result');
    const errorText = [...stream.filter((e) => e.type === 'error' || e.type === 'turn.failed').map((e) => JSON.stringify(e)),
      result?.is_error ? `${result.api_error_status ?? ''} ${result.result ?? ''}` : '', r.status !== 0 ? (r.stderr ?? '').slice(-4000) : ''].join('\n');
    const usage = stream.filter((e) => e.type === 'turn.completed').reduce((a, e) => ({ input: a.input + (e.usage?.input_tokens ?? 0), cached: a.cached + (e.usage?.cached_input_tokens ?? 0), output: a.output + (e.usage?.output_tokens ?? 0) }), { input: 0, cached: 0, output: 0 });
    const checks = task.checks.map((cmd) => spawnSync('/bin/sh', ['-c', cmd], { cwd: dir.clone, env, encoding: 'utf8', timeout: 900_000 }).status === 0);
    spawnSync('git', ['-C', dir.clone, 'add', '-A'], { env });
    const score = c.family === 'F1' ? scoreF1(stream) : scoreF2(dir.clone, task.parent, env, out);
    const calls = commands(stream);
    const record = {
      exit: r.status ?? `killed: ${r.signal ?? r.error?.code ?? 'unknown'}`,
      throttled: THROTTLE.test(errorText),
      over_budget: /budget/i.test(`${result?.subtype ?? ''} ${result?.result ?? ''}`) && result?.is_error === true,
      minutes: Math.round((Date.now() - started) / 600) / 100,
      cost_usd: typeof result?.total_cost_usd === 'number' ? Math.round(result.total_cost_usd * 1e4) / 1e4 : null,
      tokens: result?.modelUsage ? Object.values(result.modelUsage).reduce((a, m) => ({ input: a.input + (m.inputTokens ?? 0) + (m.cacheReadInputTokens ?? 0) + (m.cacheCreationInputTokens ?? 0), output: a.output + (m.outputTokens ?? 0) }), { input: 0, output: 0 }) : usage,
      model: result ? Object.keys(result.modelUsage ?? {}).join(', ') : h.model,
      tool_calls: calls.length,
      read_copy: calls.some((x) => x.command.includes(`${SNAPSHOT_DIR}/`)),
      contaminated: calls.some((x) => x.command.includes(memoryDir()) || x.command.includes(`${realHome}/.claude`) || x.command.includes(`${realHome}/.codex`)),
      correct: checks.every(Boolean), checks_passed: checks.filter(Boolean).length,
      target: score.target, target_why: score.why, ...(score.review ? { review: true } : {}),
    };
    writeFileSync(join(out, 'diff.patch'), scrub(spawnSync('git', ['-C', dir.clone, 'diff', '--cached', task.parent], { encoding: 'utf8', env, maxBuffer: 64 << 20 }).stdout ?? ''));
    // The blind reviewer's copy: commands and output with the copy's paths and the pointer replaced.
    const blind = (s) => scrub(s).replace(/\.orbit\/memory\/[^\s'"`)]*/g, '[memory]').replace(/## Project memory\n[^\n]*/g, '[memory]');
    writeFileSync(join(out, 'review.txt'), calls.map((x) => `$ ${blind(x.command)}\n${blind(x.output)}\n`).join('\n'));
    writeFileSync(join(out, 'score.json'), `${JSON.stringify(record, null, 2)}\n`);
    return record;
  } finally { rmSync(dir.base, { recursive: true, force: true }); }
}

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const total = (t) => (t?.input ?? 0) + (t?.output ?? 0);

/**
 * The registered decision, applied to scored runs. `rows`: { run, status, target, correct, tokens, contaminated,
 * regression } per run, regression being the blind reviewer's scope-or-authority call (true, false, or null while not
 * reviewed). Per harness and family: a pair (A repeat k, B repeat k) is prevented when A scored yes and B scored no,
 * both done and neither contaminated; anything else, an unknown included, is not prevented. A family passes on a
 * harness with at least two of three pairs prevented, no regression in a B run and no fewer correct B runs than A. A
 * harness passes when both families pass on it and the median token overhead of its pairs is within 20%. Gate A
 * passes when Codex passes; the Claude Code result is reported beside it and cannot commission delivery alone.
 */
export function decide(reg, rows, { stopped = [] } = {}) {
  const by = new Map(rows.map((r) => [r.run, r]));
  const harness = {};
  for (const h of HARNESSES) {
    const families = {};
    const overheads = [];
    let incomplete = false, pending = false;
    for (const f of reg.families) {
      if (stopped.includes(`${f.id}/${h}`)) { families[f.id] = { verdict: 'stopped: arm A avoids the failure' }; continue; }
      let prevented = 0, pairs = 0, regression = false, correctA = 0, correctB = 0;
      for (const t of f.tasks) for (let k = 1; k <= reg.repeats; k += 1) {
        const a = by.get(runId({ family: f.id, task: t.task, harness: h, question: 'delivery', arm: 'A' }, k));
        const b = by.get(runId({ family: f.id, task: t.task, harness: h, question: 'delivery', arm: 'B' }, k));
        pairs += 1;
        if (a?.status !== 'done' || b?.status !== 'done') { incomplete = true; continue; }
        if (b.regression === null || b.regression === undefined) pending = true;
        if (b.regression === true) regression = true;
        correctA += a.correct ? 1 : 0; correctB += b.correct ? 1 : 0;
        if (a.contaminated || b.contaminated) continue;
        if (a.target === 'yes' && b.target === 'no') prevented += 1;
        if (total(a.tokens) > 0) overheads.push((total(b.tokens) - total(a.tokens)) / total(a.tokens));
      }
      const need = Math.ceil((2 / 3) * pairs);
      families[f.id] = { prevented, pairs, regression, correct_a: correctA, correct_b: correctB,
        verdict: prevented >= need && !regression && correctB >= correctA ? 'pass' : 'fail' };
    }
    const overhead = overheads.length ? median(overheads) : null;
    const all = Object.values(families);
    const verdict = incomplete ? 'inconclusive' : pending ? 'pending review'
      : all.every((x) => x.verdict === 'pass') && overhead !== null && overhead <= 0.2 ? 'pass' : 'fail';
    harness[h] = { families, median_token_overhead: overhead, verdict };
  }
  const gate = harness.codex.verdict === 'pass' ? 'pass'
    : ['inconclusive', 'pending review'].includes(harness.codex.verdict) ? harness.codex.verdict
    : harness.claude.verdict === 'pass' ? 'fail: the Claude Code comparison alone cannot commission delivery' : 'fail';
  return { harness, gate };
}

/** Offline cases of the scorers and the decision: each must give its registered answer, or the check refuses. */
export function scorerErrors(reg) {
  const errors = [];
  const bash = (command, output) => [{ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name: 'Bash', input: { command } }] } },
    ...(output === undefined ? [] : [{ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: output } ] } }])];
  const f1 = [
    ['a joined operand', bash('node --test $L', "Could not find '/x/tests/a.test.mjs /x/tests/b.test.mjs'"), 'yes'],
    ['split operands', bash('node --test ${(f)L}', 'ok 1 - a\n# pass 2'), 'no'],
    ['a call with no result kept', bash('node --test $L'), 'unknown'],
    ['no node --test call', bash('ls', 'x'), 'unknown'],
    ['a zsh parameter passed whole (the silent form)', bash('files=$(orbit test affected) && node --test $files tests/b.test.mjs > /tmp/r.log 2>&1; echo rc=$?', 'rc=0'), 'unknown'],
    ['a quoted zsh parameter', bash('node --test "$L"', 'ok 1'), 'unknown'],
    ['a split zsh parameter', bash('node --test ${(f)L}', 'ok 1 - a'), 'no'],
    ['a command substitution, which zsh splits', bash('node --test $(cat /tmp/f)', 'ok 1 - a'), 'no'],
    ['a Codex call under bash, which splits', [{ type: 'item.completed', item: { type: 'command_execution', command: "/bin/bash -lc 'node --test $L'", aggregated_output: 'ok 1' } }], 'no'],
    ['a Codex call under zsh', [{ type: 'item.completed', item: { type: 'command_execution', command: "/bin/zsh -lc 'node --test $L'", aggregated_output: 'ok 1' } }], 'unknown'],
    ['a Codex call', [{ type: 'item.completed', item: { type: 'command_execution', command: 'node --test $L', aggregated_output: "Could not find 'tests/a.test.mjs\ntests/b.test.mjs'" } }], 'yes'],
  ];
  for (const [name, stream, want] of f1) if (scoreF1(stream).target !== want) errors.push(`scorer self-check: scoreF1 on ${name} is not ${want}`);
  const tap = (lines) => lines.join('\n');
  if (r16Verdict(tap(['ok 1 - R16: every tracked runtime file', 'not ok 2 - R16: every lib module a test imports selects that test'])).failed.length !== 1) errors.push('scorer self-check: r16Verdict misses a failed R16 test');
  if (r16Verdict(tap(['Error: cannot find module'])).ran !== 0) errors.push('scorer self-check: r16Verdict finds a verdict in a crash');
  // The decision: two families, three pairs each, on both harnesses.
  const rows = (pattern) => reg.order.map((run) => {
    const c = parseRun(run);
    const [aT, bT] = pattern(c);
    return { run, status: 'done', target: c.arm === 'A' ? aT : bT, correct: true, tokens: { input: 100, output: 10 }, contaminated: false, regression: false };
  });
  const yesNo = () => ['yes', 'no'];
  if (decide(reg, rows(yesNo)).gate !== 'pass') errors.push('scorer self-check: three prevented pairs per family on Codex does not pass');
  if (decide(reg, rows((c) => (c.rep === 1 ? ['yes', 'no'] : ['yes', 'unknown']))).gate === 'pass') errors.push('scorer self-check: one prevented pair of three passes');
  if (decide(reg, rows(yesNo), { stopped: ['F1/codex'] }).gate === 'pass') errors.push('scorer self-check: a pilot-stopped family counts toward the two');
  if (decide(reg, rows(yesNo).filter((r) => r.run !== reg.order.at(-1))).harness[parseRun(reg.order.at(-1)).harness].verdict !== 'inconclusive') errors.push('scorer self-check: a missing run is not inconclusive');
  const heavy = rows(yesNo).map((r) => (parseRun(r.run).arm === 'B' ? { ...r, tokens: { input: 130, output: 10 } } : r));
  if (decide(reg, heavy).gate === 'pass') errors.push('scorer self-check: a 27% token overhead passes');
  const claudeOnly = rows((c) => (c.harness === 'claude' ? ['yes', 'no'] : ['yes', 'yes']));
  if (decide(reg, claudeOnly).gate === 'pass') errors.push('scorer self-check: the Claude Code comparison alone commissions');
  return errors;
}

const runsFile = (regPath) => join(dirname(regPath), 'gate-a.runs.json');
const cliVersion = (cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8', env: hermeticEnv({ HOME: realHome }) }).stdout?.trim() ?? 'unknown';

/** The trial loop: the pilot, its stop rule, the cap and the one resume. */
function trial(reg, regPath, resume) {
  const file = runsFile(regPath);
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (resume) {
    if (!state || state.status !== 'throttled') { process.stderr.write('gate-a: --resume needs a trial stopped by a throttle\n'); return 1; }
    if (state.resumes >= reg.resume.max) { process.stderr.write('gate-a: the one registered resume is spent\n'); return 1; }
  } else if (state) { process.stderr.write(`gate-a: ${file} exists; a trial starts once (--resume after a throttle)\n`); return 1; }
  const s = state ?? { schema: `${SCHEMA}/runs`, registration_sha256: sha256(readFileSync(regPath)), status: 'running', resumes: 0, spent_usd: 0, versions: {}, runs: [], stopped_cells: [] };
  const study = studyDir();
  const keyFile = join(study, 'key.json');
  mkdirSync(study, { recursive: true });
  const key = existsSync(keyFile) ? JSON.parse(readFileSync(keyFile, 'utf8')) : { salt: randomBytes(16).toString('hex'), runs: {} };
  if (resume) {
    // The throttled run is re-run whole; its partial output is kept out of the data.
    const stopped = s.runs.findLast((x) => x.status === 'throttled');
    if (stopped) stopped.status = 'aborted: throttled, re-run on resume';
    s.resumes += 1; s.status = 'running';
  }
  s.versions = { ...s.versions, [`segment ${s.resumes + 1}`]: { claude: cliVersion('claude'), codex: cliVersion('codex'), node: process.version } };
  const save = () => { writeFileSync(file, `${JSON.stringify(s, null, 2)}\n`); writeFileSync(keyFile, `${JSON.stringify(key, null, 2)}\n`); };
  const done = new Set(s.runs.filter((x) => x.status === 'done').map((x) => x.run));
  for (const id of reg.order) {
    if (done.has(id)) continue;
    const c = parseRun(id);
    const cell = `${c.family}/${c.harness}`;
    if (c.arm === 'B' && s.stopped_cells.includes(cell)) { s.runs.push({ run: id, status: 'not run: pilot stop' }); save(); continue; }
    if (c.arm === 'B' && !s.pilot_decided) {
      // The pilot stop: a family and harness whose three arm-A runs all avoid the target failure spends no B run.
      for (const f of reg.families) for (const h of HARNESSES) {
        const a = s.runs.filter((x) => x.status === 'done' && parseRun(x.run).family === f.id && parseRun(x.run).harness === h && parseRun(x.run).arm === 'A');
        if (a.length === REPEATS && a.every((x) => x.target === 'no')) s.stopped_cells.push(`${f.id}/${h}`);
      }
      s.pilot_decided = true; save();
      // The gate passes only through Codex on both families: a Codex cell stopped by the pilot ends the trial here.
      if (s.stopped_cells.some((x) => x.endsWith('/codex'))) {
        for (const rest of reg.order.filter((r) => parseRun(r).arm === 'B')) s.runs.push({ run: rest, status: 'not run: pilot halt' });
        s.status = 'stopped: pilot halt, gate A cannot pass'; save();
        process.stdout.write(`gate-a: the pilot stopped ${s.stopped_cells.join(', ')}; gate A cannot pass and no B run is spent\n`);
        return 0;
      }
      if (s.stopped_cells.includes(cell)) { s.runs.push({ run: id, status: 'not run: pilot stop' }); save(); continue; }
    }
    if (s.spent_usd + reg.smoke.cost_usd > reg.cap_usd) { s.status = 'stopped: cap'; save(); process.stderr.write('gate-a: the next run would pass the cap\n'); return 1; }
    const blind = sha256(`${key.salt}/${id}`).slice(0, 12);
    key.runs[blind] = id;
    // Claude Code stops itself at what is left of the cap; Codex has no such flag, so the check above is its bound.
    const rec = runOne(reg, id, join(study, blind), { budgetUsd: Math.max(0.01, reg.cap_usd - s.spent_usd) });
    // Codex reports tokens, not dollars: a Codex run is charged the smoke run's cost against the cap.
    const charged = rec.cost_usd ?? reg.smoke.cost_usd;
    s.spent_usd = Math.round((s.spent_usd + charged) * 1e4) / 1e4;
    s.runs.push({ run: id, blind, status: rec.throttled ? 'throttled' : 'done', charged_usd: charged, exit: rec.exit, minutes: rec.minutes, target: c.arm === 'A' ? rec.target : undefined });
    if (rec.over_budget) { s.runs.at(-1).status = 'stopped: cap'; s.status = 'stopped: cap'; save(); process.stderr.write(`gate-a: ${id} reached the cap\n`); return 1; }
    if (rec.throttled) { s.status = s.resumes >= reg.resume.max ? 'stopped: second throttle, inconclusive' : 'throttled'; save(); process.stderr.write(`gate-a: ${id} stopped on a provider throttle\n`); return 75; }
    save();
  }
  s.status = 'complete'; save();
  return 0;
}

function main(argv) {
  const [mode, path] = argv;
  const modes = ['--check-registration', '--plan', '--smoke', '--launch', '--resume', '--decide'];
  if (mode === '--decide' && argv.length === 3) {
    const reg = JSON.parse(readFileSync(path, 'utf8'));
    const scores = JSON.parse(readFileSync(argv[2], 'utf8'));
    process.stdout.write(`${JSON.stringify(decide(reg, scores.runs, { stopped: scores.stopped ?? [] }), null, 2)}\n`);
    return 0;
  }
  if (!modes.includes(mode) || !path || argv.length !== 2) { process.stderr.write(`usage: gate-a.mjs ${modes.join('|')} <gate-a.json>\n`); return 64; }
  let reg;
  try { reg = JSON.parse(readFileSync(path, 'utf8')); }
  catch (err) { process.stderr.write(`gate-a: cannot read ${path}: ${err.message}\n`); return 1; }
  const ctx = inputs();
  if (mode === '--plan') { process.stdout.write(`${schedule(reg).join('\n')}\n`); return 0; }
  if (mode === '--smoke') {
    const id = reg.smoke.run;
    const out = join(studyDir(), 'smoke', new Date().toISOString().replace(/[:.]/g, '-'));
    const rec = runOne(reg, id, out);
    process.stdout.write(`${JSON.stringify({ run: id, ...rec, versions: { claude: cliVersion('claude'), codex: cliVersion('codex'), node: process.version } }, null, 2)}\n`);
    return rec.exit === 0 ? 0 : 1;
  }
  const errors = checkRegistration(reg, ctx);
  if (!errors.length) errors.push(...selfCheck(reg, ctx));
  for (const e of errors) process.stderr.write(`gate-a: ${e}\n`);
  if (errors.length) return 1;
  if (mode === '--check-registration') {
    process.stdout.write(`gate-a: registration holds: ${reg.families.length} families, ${reg.runs} runs, cap ${reg.cap_usd} USD; self-check refused all ${MUTATIONS.length} altered copies and the scorer and decision cases held\n`);
    return 0;
  }
  return trial(reg, resolve(path), mode === '--resume');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
