#!/usr/bin/env node
// Keep a project map current (docs/DESIGN-MAP.md, "Keeping the project map current"). `orbit design-map refresh
// --class project` snapshots the repository's history at HEAD, diffs it against the map's built source set by
// stable identity (task ID, PR number, research or memory path), distils only the new and changed sources,
// drops the units of superseded ones, republishes the map, re-embeds the entries without a vector and then
// promotes the staged source set: an interrupted refresh leaves the served map and its catalog as they were.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devCopyStep } from '../lib/adopt.mjs';
import { DEFAULT_DESIGN_MAP_EMBED, expandHome, mainCheckout } from '../plugin/lib/config.mjs';
import { acquireStateLock, withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { embeddingPrefixes, mapHash, readMap } from './design_map.mjs';
import { COMMON, buildOptions, numeric, parseBuildArgs } from './design_map_build.mjs';
import { completedRaw, execute, jsonRead, jsonWrite, readSpent, runDistillPasses } from './design_map_distill.mjs';
import { executionBudget, executionPolicy, quotaReason } from './design_map_execution.mjs';
import { commandHash, embedTexts, embeddingText, validateVectors } from './design_map_embeddings.mjs';
import { runMerge } from './design_map_merge.mjs';
import { outsideRepository, projectConfig, readProjectSources, segmentCatalog, snapshotProject, stableSourceKey } from './design_map_project.mjs';
import { MAX_CHARS, safePath } from './design_map_segment.mjs';
import { writeEmbeddings } from './design_map_vectors.mjs';
import { ORBIT, installSchedule, readScheduleState } from './einstein_schedule.mjs';

const clean = value => String(value).replace(/[\r\n\t]+/g, ' ');
const sha256 = value => createHash('sha256').update(value).digest('hex');
/** The per-project refresh state folder: the schedule's cadence and the program-end and drain-end logs live here. */
export const refreshStateDir = (main, env = process.env) => join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'project-map');
const scheduleFile = (main, env) => join(refreshStateDir(main, env), 'schedule.json');
const SCHEDULE_WHAT = 'project-map refresh schedule';

// One reading, no wait: a scheduled refresh skips and the next tick tries again, where the intake would sleep.
async function headroomReason(options, deps) {
  const read = deps.headroom ?? (async () => {
    const timeout = options.budget ? Math.max(1, Math.min(120000, options.budget.deadline - Date.now())) : 120000;
    const r = await execute(options.orbit ?? 'orbit', ['chain', 'headroom', '--json', '--provider', options.provider ?? 'claude'], { timeout, processGroup: Boolean(options.budget) });
    let reading; try { reading = JSON.parse(r.stdout); } catch { throw new Error(`headroom unreadable: ${r.stderr || `exit ${r.code}`}`); }
    const reason = quotaReason(reading, options);
    if (r.code !== 0 && !reason) throw new Error(`headroom unreadable: ${r.stderr || `exit ${r.code}`}`);
    return reading;
  });
  return quotaReason(await read(), options);
}

// Swap a fully validated generation under the map lock. A journal lets the next
// invocation roll back a process interruption during the multi-file promotion.
const GENERATION = ['entries', 'trade-offs', 'index.json', 'index-terms.json', 'index-validation.json', 'map.json', 'index-embeddings.json', 'index-vectors.f32', 'sources', 'segments.json', 'merged', 'merge-refused.json'];
function recoverPublication(mapDir, work) {
  const journal = join(work, 'publication.json');
  if (!existsSync(journal)) return;
  const { names, existed } = jsonRead(journal), backup = join(work, 'publication-prev');
  for (const name of names) {
    if (!GENERATION.includes(name)) throw new Error('invalid publication journal');
    const saved = join(backup, name), live = join(mapDir, name);
    if (existsSync(saved)) { rmSync(live, { recursive: true, force: true }); renameSync(saved, live); }
    else if (!existed.includes(name)) rmSync(live, { recursive: true, force: true });
  }
  rmSync(journal); rmSync(backup, { recursive: true, force: true });
}
function promoteGeneration(mapDir, work, staged) {
  withLock(join(mapDir, '.design-map.lock'), () => {
    const backup = join(work, 'publication-prev'), journal = join(work, 'publication.json');
    rmSync(backup, { recursive: true, force: true }); mkdirSync(backup);
    const names = GENERATION.filter(name => existsSync(join(staged, name)));
    jsonWrite(journal, { names, existed: names.filter(name => existsSync(join(mapDir, name))) });
    try {
      for (const name of names) {
        if (existsSync(join(mapDir, name))) renameSync(join(mapDir, name), join(backup, name));
        renameSync(join(staged, name), join(mapDir, name));
      }
      rmSync(journal);
    } catch (error) { recoverPublication(mapDir, work); throw error; }
    rmSync(backup, { recursive: true, force: true });
  });
}

// The map's current vectors by code, when the saved pair is intact; anything else means a full embed.
function previousVectors(dir) {
  const manifest = join(dir, 'index-embeddings.json'), binary = join(dir, 'index-vectors.f32');
  try {
    for (const file of [manifest, binary]) { const stat = lstatSync(file); if (!stat.isFile() || stat.isSymbolicLink()) return null; }
    const saved = JSON.parse(readFileSync(manifest, 'utf8'));
    if (saved?.version !== 2 || !Array.isArray(saved.codes) || !Number.isSafeInteger(saved.dimension) || saved.dimension < 1) return null;
    const bytes = readFileSync(binary);
    if (bytes.length !== saved.codes.length * saved.dimension * 4 || sha256(bytes) !== saved.checksum) return null;
    const vectors = new Map();
    saved.codes.forEach((code, i) => {
      const row = new Float32Array(saved.dimension);
      for (let j = 0; j < row.length; j++) row[j] = bytes.readFloatLE((i * row.length + j) * 4);
      vectors.set(code, row);
    });
    return { ...saved, vectors };
  } catch (error) { if (error.code === 'ENOENT' || error instanceof SyntaxError) return null; throw error; }
}
function embedSettings(config, main, mapDir) {
  const embed = { ...DEFAULT_DESIGN_MAP_EMBED, ...config.designMap?.embed }, prefixes = embeddingPrefixes(embed.model);
  return { model: embed.model, command: embed.command, queryPrefix: embed.queryPrefix ?? prefixes.queryPrefix, passagePrefix: embed.passagePrefix ?? prefixes.passagePrefix, cwd: main, mapDir };
}
/** Vectors for the published map: entries whose code already has one under the same model, command and prefixes keep it. */
export function embedIncrementally(dir, settings, previous) {
  const map = readMap(dir);
  if (map.faults.length) throw new Error(map.faults[0]);
  const hash = mapHash(map.files);
  const reusable = previous && previous.model === settings.model && previous.command_hash === commandHash(settings.command)
    && (previous.query_prefix ?? '') === settings.queryPrefix && (previous.passage_prefix ?? '') === settings.passagePrefix ? previous.vectors : null;
  const rows = map.entries.map(e => reusable?.get(e.code) ?? null), missing = [];
  rows.forEach((row, i) => { if (!row) missing.push(i); });
  if (missing.length) {
    const fresh = embedTexts(missing.map(i => settings.passagePrefix + embeddingText(map.entries[i])), settings);
    missing.forEach((i, n) => { rows[i] = fresh[n]; });
  }
  const dimension = validateVectors(rows, map.entries.length);
  withLock(join(dir, '.design-map.lock'), () => {
    const current = readMap(dir, { record: false });
    if (current.faults.length || mapHash(current.files) !== hash) throw new Error('map changed during embedding; run embed again');
    writeEmbeddings(dir, { version: 1, hash, model: settings.model, command_hash: commandHash(settings.command), query_prefix: settings.queryPrefix,
      passage_prefix: settings.passagePrefix, dimension, codes: map.entries.map(e => e.code), vectors: rows });
  });
  return { embedded: missing.length, reused: map.entries.length - missing.length, model: settings.model, dimension };
}

/**
 * One refresh of the project map built in `options.dir` (else `projectMap.dir`) from `repo`'s HEAD. Returns the
 * ledger row it appended to `<map>/refresh-log.jsonl`: `outcome` refreshed, skipped (with `reason`) or incomplete.
 */
export async function refreshProject(repo, options = {}, deps = {}) {
  const started = Date.now(), env = options.env ?? process.env;
  repo = resolve(repo);
  const { config, main } = projectConfig(repo);
  const mapDir = options.dir ? resolve(expandHome(options.dir)) : config.projectMap?.dir ? resolve(main, expandHome(config.projectMap.dir)) : null;
  if (!mapDir) throw new Error('project refresh needs --dir or projectMap.dir');
  outsideRepository(repo, mapDir);
  const live = join(mapDir, 'sources'), raw = join(mapDir, 'raw');
  const policy = executionPolicy(options.provider), provider = policy.provider, model = options.model ?? policy.model;
  if (policy.bounded && (options.cap !== undefined || options.mergeCap !== undefined)) throw new Error('Codex does not report dollars: use --max-turns, --timeout-ms and --budget-ms instead of dollar caps');
  if (policy.bounded && ((options.parallel ?? 1) !== 1 || (options.max7d ?? 80) > 80)) throw new Error('Codex refresh requires --parallel 1 and --max-7d at most 80');
  const budget = policy.bounded ? executionBudget(options) : null;
  options = { ...options, provider, model, budget };
  const trigger = options.trigger ?? (options.scheduled ? 'scheduled' : 'manual');
  const finish = row => {
    const result = { at: new Date().toISOString(), trigger, provider, model, ...(budget ? { cost_usd: null, turns: budget.turns, limits: { max_turns: budget.maxTurns, timeout_ms: budget.timeout, budget_ms: budget.budgetMs } } : {}), ...row, seconds: Math.round((Date.now() - started) / 100) / 10 };
    appendFileSync(join(mapDir, 'refresh-log.jsonl'), JSON.stringify(result) + '\n');
    return result;
  };
  if (options.scheduled && !readScheduleState(scheduleFile(main, env), SCHEDULE_WHAT)) return finish({ outcome: 'skipped', reason: `${SCHEDULE_WHAT} is off` });
  const release = acquireStateLock(join(mapDir, '.project-refresh.lock'), { retries: 0 });
  const work = join(mapDir, 'refresh'), scratch = join(work, 'snapshot'), staging = join(work, 'sources-next'), manifestFile = join(work, 'segments-next.json');
  try {
    withLock(join(mapDir, '.design-map.lock'), () => recoverPublication(mapDir, work));
    if (!existsSync(join(live, 'project-sources.json')) || !existsSync(raw)) throw new Error('no built project map to refresh: run segment, distill and merge first');
    const old = readProjectSources(live);
    if (!old.repository_id) throw new Error('the project map catalog records no repository provenance; replace sources/ with a snapshot that does (segment --class project into a new folder at the same commit)');
    rmSync(scratch, { recursive: true, force: true });
    const fresh = snapshotProject(repo, scratch, { prs: options.prs, memory: options.memory });
    if (fresh.repository_id !== old.repository_id) throw new Error('the project map was built for another repository identity');
    // The diff by stable identity: an unchanged source keeps its first record, so its units and citations stand.
    const oldByKey = new Map(old.records.map(r => [stableSourceKey(r), r])), seen = new Set();
    const retained = [], added = [], changed = [], superseded = [];
    for (const r of fresh.records) {
      const key = stableSourceKey(r), previous = oldByKey.get(key);
      seen.add(key);
      if (!previous) added.push(r); else if (previous.sha256 === r.sha256) retained.push(previous); else { changed.push(r); superseded.push(previous); }
    }
    const removed = old.records.filter(r => !seen.has(stableSourceKey(r)));
    superseded.push(...removed);
    const counts = { commit: fresh.commit, previous_commit: old.commit, added: added.length, changed: changed.length, removed: removed.length };
    const incoming = [...added, ...changed];
    if (!incoming.length && !removed.length) { rmSync(scratch, { recursive: true, force: true }); return finish({ outcome: 'skipped', reason: 'no change since the last build', ...counts }); }
    if (incoming.length) {
      const reason = await headroomReason(options, deps);
      if (reason) { rmSync(scratch, { recursive: true, force: true }); return finish({ outcome: 'skipped', reason, ...counts }); }
    }
    // The staged source set: retained records with their first snapshot bytes, plus the new records at HEAD.
    rmSync(staging, { recursive: true, force: true }); mkdirSync(staging, { recursive: true });
    const stage = (from, r) => { const to = safePath(staging, r.file); mkdirSync(dirname(to), { recursive: true }); copyFileSync(safePath(from, r.file), to); };
    for (const r of retained) stage(live, r);
    for (const r of incoming) stage(scratch, r);
    copyFileSync(join(scratch, 'pull-requests.json'), join(staging, 'pull-requests.json'));
    const catalog = { ...fresh, records: [...retained, ...incoming] };
    writeAtomic(join(staging, 'project-sources.json'), JSON.stringify(catalog, null, 2) + '\n');
    readProjectSources(staging);
    const books = segmentCatalog(catalog, staging), manifest = { class: 'project', sources: staging, commit: fresh.commit, max_chars: MAX_CHARS, books };
    jsonWrite(manifestFile, manifest);
    const incomingIds = new Set(incoming.map(r => r.source_id));
    const data = { ...manifest, books: books.map(b => ({ ...b, segments: b.segments.filter(s => incomingIds.has(s.source_id)) })).filter(b => b.segments.length) };
    const segments = data.books.flatMap(b => b.segments), log = join(raw, 'log.jsonl'), spentBefore = readSpent(log, { provider });
    const cost = () => policy.metering === 'tokens' ? null : readSpent(log, { provider }) === null || spentBefore === null ? null : readSpent(log, { provider }) - spentBefore;
    const common = { provider, budget, resumeProvenance: true, parallel: options.parallel ?? (policy.bounded ? 1 : 3), max7d: options.max7d, claude: options.claude, codex: options.codex, orbit: options.orbit };
    if (segments.length) {
      const distill = await runDistillPasses(data, { ...common, raw, out: mapDir, model, cap: options.cap ?? 10 }, { report: line => console.error(line), ...deps });
      if (distill.missing.length || budget?.stop) return finish({ outcome: 'incomplete', reason: budget?.stop ?? distill.stop ?? `${distill.missing.length} segment(s) not distilled`, ...counts, segments: segments.length, missing: distill.missing.length, cost_usd: cost() });
    }
    const units = segments.reduce((n, s) => n + (jsonRead(safePath(raw, s.book, s.prefix + '.json')).units?.length ?? 0), 0);
    // Merge an exact, complete catalog, not every record left by previous attempts.
    // Retained sources keep their original provider; incoming records must match this run.
    const selectedRaw = join(work, 'raw-next'), published = join(work, 'publish-next');
    for (const path of [selectedRaw, published]) { rmSync(path, { recursive: true, force: true }); mkdirSync(path, { recursive: true }); }
    for (const segment of books.flatMap(b => b.segments)) {
      const file = safePath(raw, segment.book, segment.prefix + '.json');
      if (!completedRaw(file, incomingIds.has(segment.source_id) ? { ...common, model } : {})) throw new Error(`incomplete source catalog: ${segment.prefix}`);
      const dest = safePath(selectedRaw, segment.book, segment.prefix + '.json');
      mkdirSync(dirname(dest), { recursive: true }); copyFileSync(file, dest);
    }
    const supersededSegments = superseded.length ? segmentCatalog(old, live, superseded).flatMap(b => b.segments) : [];
    const previous = options.noEmbed ? null : previousVectors(mapDir);
    const merge = await runMerge({ ...common, raw: selectedRaw, out: published, model, mixedModels: true, strict: true, sources: staging, segments: manifestFile, cap: options.mergeCap ?? 1 }, { report: () => {}, ...deps });
    const embedded = options.noEmbed ? null : embedIncrementally(published, embedSettings(config, main, mapDir), previous);
    cpSync(staging, join(published, 'sources'), { recursive: true });
    jsonWrite(join(published, 'segments.json'), { ...manifest, sources: live });
    // Saved diagnostics refer to the durable locations after promotion.
    const refused = jsonRead(join(published, 'merge-refused.json'));
    jsonWrite(join(published, 'merge-refused.json'), { ...refused, raw, sources: live, segments: join(mapDir, 'segments.json') });
    promoteGeneration(mapDir, work, published);
    // Superseded records are removed only after the complete generation is installed.
    for (const s of supersededSegments) rmSync(safePath(raw, s.book, s.prefix + '.json'), { force: true });
    for (const path of [staging, scratch, selectedRaw, published]) rmSync(path, { recursive: true, force: true });
    rmSync(manifestFile, { force: true });
    return finish({ outcome: 'refreshed', ...counts, segments: segments.length, units, entries: merge.entries, refused: merge.refused, hash: merge.hash,
      cost_usd: cost(), embedded: embedded?.embedded ?? null, reused: embedded?.reused ?? null });
  } catch (error) { finish({ outcome: 'failed', reason: clean(error.message) }); throw error; }
  finally { release(); }
}

/** Start the scheduled refresh in the background when the refresh schedule is on. True when it started. */
function startScheduledRefresh(main, { trigger, logName, ended, env }, { spawn: start = spawn } = {}) {
  const state = refreshStateDir(main, env);
  let schedule = null;
  try { schedule = readScheduleState(join(state, 'schedule.json'), SCHEDULE_WHAT); } catch { return false; }
  if (!schedule) return false;
  mkdirSync(state, { recursive: true });
  const log = openSync(join(state, logName), 'a');
  try {
    appendFileSync(log, `${new Date().toISOString()} ${ended}: starting the scheduled project-map refresh\n`);
    const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('CHAIN_')));
    const child = start(process.execPath, [fileURLToPath(new URL('./design_map_maps.mjs', import.meta.url)), 'refresh', '--class', 'project', '--scheduled', '--trigger', trigger],
      { cwd: main, env: childEnv, detached: true, stdio: ['ignore', log, log] });
    child.on?.('error', () => {});
    child.unref?.();
  } finally { closeSync(log); }
  return true;
}

/** At a program's end, start the scheduled refresh when its schedule is on. */
export function refreshAfterProgram(main, { program, reason, env = process.env } = {}, deps) {
  return startScheduledRefresh(main, { trigger: 'program-end', logName: 'program-end.log', ended: `program ${program} ended (${reason})`, env }, deps);
}

/** At a drain's end, start the scheduled refresh when its schedule is on. */
export function refreshAfterDrain(main, { drain, reason, env = process.env } = {}, deps) {
  return startScheduledRefresh(main, { trigger: 'drain-end', logName: 'drain-end.log', ended: `drain ${drain} ended (${reason})`, env }, deps);
}

function scheduleCommand(argv, { env, platform }) {
  const [cadence, ...flags] = argv;
  if (!['daily', 'weekly', 'off'].includes(cadence) || flags.some(f => f !== '--check') || flags.length > 1) throw new Error('usage: design-map refresh --class project schedule daily|weekly|off [--check]');
  const check = flags.includes('--check'), home = env.HOME || homedir();
  if (!check) {
    const refused = devCopyStep({ env, home, orbit: ORBIT });
    if (refused) throw new Error(refused.detail);
  }
  const main = mainCheckout(env.ORBIT_MAIN || process.cwd()), state = refreshStateDir(main, env);
  const label = `org.orbit.project-map.${sha256(main).slice(0, 16)}`;
  return installSchedule({
    cadence, check, label, marker: ` # orbit-project-map:${label}`, args: ['design-map', 'refresh', '--class', 'project', '--scheduled'], workingDirectory: main, home,
    variables: { PATH: env.PATH, ORBIT_MAIN: main, ORBIT_STATE_DIR: dirname(state) },
    stateFile: join(state, 'schedule.json'), lockFile: platform === 'linux' ? join(home, '.cache', 'orbit', 'crontab.lock') : join(state, 'schedule.lock'),
  }, { env, platform });
}

export async function refreshMain(argv, { env = process.env, platform = process.platform } = {}) {
  try {
    const at = argv.indexOf('--class');
    if (at === -1 || argv[at + 1] !== 'project') throw new Error('refresh needs --class project');
    const rest = [...argv.slice(0, at), ...argv.slice(at + 2)];
    if (rest[0] === 'schedule') { console.log(JSON.stringify(scheduleCommand(rest.slice(1), { env, platform }))); return 0; }
    const { flags, pos } = parseBuildArgs(rest, { ...COMMON, '--provider': 'value', '--codex': 'value', '--max-turns': 'value', '--timeout-ms': 'value', '--budget-ms': 'value', '--dir': 'value', '--prs': 'value', '--memory': 'value', '--trigger': 'value', '--merge-cap': 'value', '--scheduled': 'boolean', '--no-embed': 'boolean' });
    if (pos.length > 1) throw new Error('refresh --class project takes at most one <repo>');
    if (flags['--trigger'] !== undefined && !/^[a-z][a-z-]{0,39}$/.test(flags['--trigger'])) throw new Error('invalid --trigger');
    const policy = executionPolicy(flags['--provider']);
    const options = { ...buildOptions(flags), provider: policy.provider, codex: flags['--codex'],
      parallel: numeric(flags, '--parallel', policy.bounded ? 1 : 3, { integer: true, min: 1, max: 64 }),
      maxTurns: flags['--max-turns'] === undefined ? undefined : numeric(flags, '--max-turns', 24),
      timeout: flags['--timeout-ms'] === undefined ? undefined : numeric(flags, '--timeout-ms', 120000),
      budgetMs: flags['--budget-ms'] === undefined ? undefined : numeric(flags, '--budget-ms', 600000),
      cap: policy.bounded && flags['--cap-usd'] === undefined ? undefined : numeric(flags, '--cap-usd', 10),
      mergeCap: policy.bounded && flags['--merge-cap'] === undefined ? undefined : numeric(flags, '--merge-cap', 1), dir: flags['--dir'], prs: flags['--prs'], memory: flags['--memory'],
      trigger: flags['--trigger'], scheduled: Boolean(flags['--scheduled']), noEmbed: Boolean(flags['--no-embed']), env };
    const result = await refreshProject(pos[0] ?? env.ORBIT_MAIN ?? process.cwd(), options);
    console.log(JSON.stringify(result));
    return result.outcome === 'incomplete' ? 1 : 0;
  } catch (error) { console.error(`design-map refresh: ${clean(error.message)}`); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) Promise.resolve(refreshMain(process.argv.slice(2))).then(code => { process.exitCode = code; });
