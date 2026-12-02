#!/usr/bin/env node
// inventory.mjs: derives and checks the audit record of docs/research/skills-and-roles.md (RS-MX5W0IM196U1).
//
//   node inventory.mjs                        the surfaces the globs match and the hook groups, with counts (JSON)
//   node inventory.mjs --verify <record>      exit 0 when the record matches the tree and the registered sets
//   node inventory.mjs --summary <record>     the totals the note quotes (JSON)
//   node inventory.mjs --self-test <record>   the refusals the task asks for, each on a changed copy held in memory
//   node inventory.mjs --sizes                the byte counts the note quotes, measured from the tree (JSON)
//   ... --root <dir>                          read another checkout instead of the one this file sits in
//
// The record is a dated judgement on a tree that moves: --verify re-derives the file list and the line counts, so it
// passes on the commit the record names and refuses once a matched file is added, removed or changes length. The
// verdicts and reasons are the audit's; this file only holds them to the sets registered before the audit was read.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The surfaces: every file that carries procedure, identity or rules to a session. One `*` per path segment. */
export const GLOBS = Object.freeze([
  // Registered in the task before the audit.
  'plugin/skills/*/SKILL.md',
  'plugin/agents/*.md',
  'plugin/commands/*.md',
  'chain/briefs/*.md',
  'ops/*_brief.mjs',
  'packs/*.md',
  'templates/kinds/*.md',
  'templates/socrates/default/practices.md',
  'templates/aristotle/practices.md',
  // Added by the audit: procedure that reaches a session some other way (the note's "The inventory" says why).
  'plugin/lib/operations.mjs',
  'plugin/lib/autonomy.mjs',
  'lib/codex-agents.mjs',
  'lib/inbox.mjs',
  'lib/router/children.mjs',
  'lib/seedling-intake.mjs',
  'lib/state-record.mjs',
  'lib/ui-design.mjs',
  'ops/pm_mint.mjs',
  'ops/refresh_propose.mjs',
  'ops/socrates.mjs',
  'ops/stranded_resume.mjs',
  'batches/DRAIN-NOTE.md',
  'docs/AGENT-REFERENCE.md',
  'docs/research/einstein-method.md',
]);
/** Guards, counted as two groups: already code, so not classified file by file. */
export const HOOK_GROUPS = Object.freeze(['plugin/hooks', 'codex/hooks']);

export const DELIVERIES = Object.freeze(['pushed', 'pulled', 'inlined']);
export const HARNESSES = Object.freeze(['claude', 'codex', 'mirror', 'antigravity']);
export const SURFACE_VERDICTS = Object.freeze(['keep-pushed', 'skill', 'skill-inlined', 'code']);
export const ROLE_VERDICTS = Object.freeze(['justified', 'persona']);
export const SEPARATE_BECAUSE = Object.freeze(['tools', 'permissions', 'sandbox', 'model', 'provider', 'context', 'schedule']);
/** The roles the task names; each must have an entry. */
export const REQUIRED_ROLES = Object.freeze([
  'pm', 'seedling', 'einstein', 'aristotle', 'socrates', 'mint', 'worker', 'batch-unit-agent', 'batch-supervisor',
  'router-read-only-child',
]);
/** Roles the audit added: other sessions Orbit opens with a brief of their own. */
export const ADDED_ROLES = Object.freeze(['mint-worker', 'unblock', 'refresh-drafter']);
export const ROLES = Object.freeze([...REQUIRED_ROLES, ...ADDED_ROLES]);
export const ANSWERS = Object.freeze({
  personas_instead_of_skills: ['yes', 'partly', 'no'],
  skill_heavy_today: ['yes', 'no'],
  recommendation: ['transform', 'pilot', 'stay'],
});
const CANDIDATE_FIELDS = Object.freeze(['becomes_skill', 'stays_pushed', 'harness_limits', 'measure']);

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..', '..', '..');

const isFile = (path) => { try { return statSync(path).isFile(); } catch { return false; } };
const names = (dir) => { try { return readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
/** `wc -l`: the number of newline characters. */
export const lineCount = (text) => text.split('\n').length - 1;

/** The repository-relative files a glob matches, sorted. */
export function expand(root, glob) {
  let found = [''];
  const segments = glob.split('/');
  segments.forEach((segment, i) => {
    const last = i === segments.length - 1;
    const next = [];
    for (const base of found) {
      if (!segment.includes('*')) { next.push(join(base, segment)); continue; }
      const pattern = new RegExp(`^${segment.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`);
      for (const entry of names(join(root, base))) {
        if (pattern.test(entry.name) && (last ? entry.isFile() : entry.isDirectory())) next.push(join(base, entry.name));
      }
    }
    found = next;
  });
  return found.filter((rel) => isFile(join(root, rel))).sort();
}

/** What the tree holds now: `{ surfaces: [{ path, lines }], hooks: [{ group, files }] }`. */
export function derive(root = DEFAULT_ROOT) {
  const paths = [...new Set(GLOBS.flatMap((glob) => expand(root, glob)))].sort();
  return {
    surfaces: paths.map((path) => ({ path, lines: lineCount(readFileSync(join(root, path), 'utf8')) })),
    hooks: HOOK_GROUPS.map((group) => ({ group, files: names(join(root, group)).filter((e) => e.isFile()).length })),
  };
}

const text = (value) => typeof value === 'string' && value.trim().length > 0;
const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const sectionKey = (entry) => (text(entry?.section) ? entry.section.trim() : '');

const isSkill = (entry) => ['skill', 'skill-inlined'].includes(entry?.verdict);
const keyOf = (entry) => `${entry?.path ?? entry?.surface}${sectionKey(entry) ? ` [${sectionKey(entry)}]` : ''}`;
/** The surface entries whose verdict asks for a conversion: a skill verdict without the `already` mark. */
export const toConvert = (record) => list(record.surfaces).filter((s) => isSkill(s) && s.already !== true);

/** The answer the registered rule gives to the first question, from the roles and the surface verdicts. */
export function personasAnswer(record) {
  const roles = list(record.roles);
  const personas = roles.filter((r) => r?.verdict === 'persona').length;
  if (roles.length && personas > roles.length / 2) return 'yes';
  // Skill candidates in a justified role's brief: a surface to convert, not one that reaches sessions that way already.
  return personas === 0 && !toConvert(record).length ? 'no' : 'partly';
}

/** Every reason the record is refused: `[{ code, detail }]`, empty when it holds. */
export function verify(record, root = DEFAULT_ROOT) {
  const errors = [];
  const refuse = (code, detail) => errors.push({ code, detail });
  if (!record || typeof record !== 'object' || Array.isArray(record)) return [{ code: 'bad-record', detail: 'the record is not a JSON object' }];
  const tree = derive(root);

  // Surfaces: every matched file, its current line count, and a verdict from the registered set with a reason.
  const surfaces = list(record.surfaces);
  const known = new Map(tree.surfaces.map((s) => [s.path, s.lines]));
  const byPath = new Map();
  for (const entry of surfaces) {
    const at = `surface ${entry?.path ?? '(no path)'}${sectionKey(entry) ? ` [${sectionKey(entry)}]` : ''}`;
    if (!text(entry?.path)) { refuse('bad-surface', 'a surface entry has no path'); continue; }
    if (!known.has(entry.path)) { refuse('unmatched-surface', `${at}: no glob matches that path in the tree`); continue; }
    byPath.set(entry.path, [...(byPath.get(entry.path) ?? []), entry]);
    if (entry.lines !== known.get(entry.path)) refuse('stale-lines', `${at}: records ${entry.lines} lines, the tree has ${known.get(entry.path)}`);
    const deliveries = list(entry.delivery);
    if (!deliveries.length || deliveries.some((d) => !DELIVERIES.includes(d))) refuse('bad-delivery', `${at}: delivery ${JSON.stringify(entry.delivery)} is not of ${DELIVERIES.join(', ')}`);
    const harnesses = list(entry.harnesses);
    if (!harnesses.length || harnesses.some((h) => !HARNESSES.includes(h))) refuse('bad-harness', `${at}: harnesses ${JSON.stringify(entry.harnesses)} are not of ${HARNESSES.join(', ')}`);
    if (!SURFACE_VERDICTS.includes(entry.verdict)) refuse('bad-verdict', `${at}: verdict ${JSON.stringify(entry.verdict)} is not of ${SURFACE_VERDICTS.join(', ')}`);
    if (!text(entry.reason)) refuse('empty-reason', `${at}: no reason`);
    if (entry.already !== undefined && (entry.already !== true || !isSkill(entry))) refuse('bad-surface', `${at}: already is true on a skill or skill-inlined entry, or absent`);
  }
  for (const { path } of tree.surfaces) if (!byPath.has(path)) refuse('missing-surface', `${path}: a glob matches it and the record has no entry for it`);
  for (const [path, entries] of byPath) {
    if (entries.length < 2) continue;
    // A file split by section: each entry names a distinct heading, and each heading is in the file.
    const body = readFileSync(join(root, path), 'utf8');
    const sections = entries.map(sectionKey);
    if (sections.some((s) => !s) || new Set(sections).size !== sections.length) refuse('bad-section', `${path}: ${entries.length} entries need a distinct section each`);
    for (const section of sections.filter(Boolean)) if (!body.includes(section)) refuse('bad-section', `${path}: no "${section}" in the file`);
  }

  // Hooks: two groups, by count.
  const hooks = list(record.hooks);
  for (const { group, files } of tree.hooks) {
    const entry = hooks.find((h) => h?.group === group);
    if (!entry) refuse('missing-hooks', `${group}: no hooks entry`);
    else if (entry.files !== files) refuse('stale-hooks', `${group}: records ${entry.files} files, the tree has ${files}`);
    else if (entry.verdict !== 'code') refuse('bad-verdict', `${group}: a hook group's verdict is code`);
  }

  // Roles: the registered names, each with what separates it and a verdict that agrees with that list.
  const roles = list(record.roles);
  const seen = new Set();
  for (const role of roles) {
    const at = `role ${role?.id ?? '(no id)'}`;
    if (!ROLES.includes(role?.id)) { refuse('bad-role', `${at}: not of ${ROLES.join(', ')}`); continue; }
    if (seen.has(role.id)) refuse('bad-role', `${at}: entered twice`);
    seen.add(role.id);
    const because = Array.isArray(role.separate_because) ? role.separate_because : null;
    if (!because || because.some((b) => !SEPARATE_BECAUSE.includes(b))) refuse('bad-separation', `${at}: separate_because ${JSON.stringify(role.separate_because)} is not a list of ${SEPARATE_BECAUSE.join(', ')}`);
    if (!ROLE_VERDICTS.includes(role.verdict)) refuse('bad-verdict', `${at}: verdict ${JSON.stringify(role.verdict)} is not of ${ROLE_VERDICTS.join(', ')}`);
    else if (because && (role.verdict === 'persona') !== (because.length === 0)) refuse('bad-separation', `${at}: a persona has an empty separate_because and a justified role a filled one`);
    if (!text(role.reason)) refuse('empty-reason', `${at}: no reason`);
    for (const file of list(role.files)) if (!isFile(join(root, String(file)))) refuse('missing-file', `${at}: ${file} is not in the tree`);
    if (!list(role.files).length) refuse('missing-file', `${at}: names no file`);
  }
  for (const id of REQUIRED_ROLES) if (!seen.has(id)) refuse('missing-role', `${id}: the task names this role and the record has no entry for it`);

  // The three answers, in the registered words, and the first one as the registered rule derives it.
  const verdict = record.verdict && typeof record.verdict === 'object' ? record.verdict : {};
  for (const [key, allowed] of Object.entries(ANSWERS)) {
    if (!allowed.includes(verdict[key])) refuse('bad-verdict', `verdict.${key}: ${JSON.stringify(verdict[key])} is not of ${allowed.join(', ')}`);
    if (!text(verdict.why?.[key])) refuse('empty-reason', `verdict.why.${key}: no reason`);
  }
  if (ANSWERS.personas_instead_of_skills.includes(verdict.personas_instead_of_skills) && verdict.personas_instead_of_skills !== personasAnswer(record)) {
    refuse('bad-verdict', `verdict.personas_instead_of_skills: the roles and surfaces give ${personasAnswer(record)}, the record says ${verdict.personas_instead_of_skills}`);
  }

  // Candidates: ranked, each naming a surface the record holds as a skill candidate.
  const candidates = list(record.candidates);
  if (['transform', 'pilot'].includes(verdict.recommendation) && !candidates.length) refuse('no-candidates', `recommendation ${verdict.recommendation} needs at least one candidate`);
  const named = new Set();
  candidates.forEach((candidate, i) => {
    const at = `candidate ${i + 1}`;
    if (candidate?.rank !== i + 1) refuse('bad-candidate', `${at}: rank ${JSON.stringify(candidate?.rank)} is not ${i + 1}`);
    // The surface it converts, and any other surface the same conversion takes with it.
    for (const ref of [candidate, ...list(candidate?.also)]) {
      const entry = surfaces.find((s) => s?.path === ref?.surface && sectionKey(s) === sectionKey(ref));
      if (!entry) refuse('bad-candidate', `${at}: ${keyOf(ref)} is not a surface entry of the record`);
      else if (!isSkill(entry) || entry.already === true) refuse('bad-candidate', `${at}: ${keyOf(ref)} is not an entry to convert (verdict ${entry.verdict}${entry.already ? ', already so' : ''})`);
      else named.add(keyOf(entry));
    }
    for (const field of CANDIDATE_FIELDS) if (!text(candidate?.[field])) refuse('bad-candidate', `${at}: no ${field}`);
  });
  // Unless the answer is stay, every entry to convert is ranked.
  if (['transform', 'pilot'].includes(verdict.recommendation)) {
    for (const entry of toConvert(record)) if (!named.has(keyOf(entry))) refuse('unranked-surface', `${keyOf(entry)}: its verdict is ${entry.verdict} and no candidate names it`);
  }

  // An amendment to a registered rule says which rule, what changed and why.
  for (const [i, amendment] of list(record.amendments).entries()) {
    for (const field of ['rule', 'change', 'reason']) if (!text(amendment?.[field])) refuse('bad-amendment', `amendment ${i + 1}: no ${field}`);
  }
  return errors;
}

/** The totals the note quotes. */
export function summary(record) {
  const surfaces = list(record.surfaces);
  const files = new Map(surfaces.map((s) => [s.path, s]));
  const tally = (key) => {
    const out = {};
    for (const s of surfaces) for (const value of list(s[key])) out[value] = (out[value] ?? 0) + 1;
    return out;
  };
  const linesBy = {};
  for (const s of files.values()) for (const d of list(s.delivery)) linesBy[d] = (linesBy[d] ?? 0) + s.lines;
  const roles = list(record.roles);
  return {
    files: files.size,
    entries: surfaces.length,
    lines: [...files.values()].reduce((n, s) => n + s.lines, 0),
    prose_files: [...files.keys()].filter((p) => p.endsWith('.md')).length,
    prose_lines: [...files.values()].filter((s) => s.path.endsWith('.md')).reduce((n, s) => n + s.lines, 0),
    skill_and_command_lines: [...files.values()].filter((s) => /^plugin\/(skills|commands)\//.test(s.path)).reduce((n, s) => n + s.lines, 0),
    to_convert: toConvert(record).map(keyOf),
    already_skill_shaped: surfaces.filter((s) => s.already === true).length,
    lines_by_delivery: linesBy,
    entries_by_verdict: tally('verdict'),
    entries_by_delivery: tally('delivery'),
    hooks: Object.fromEntries(list(record.hooks).map((h) => [h.group, h.files])),
    roles: roles.length,
    roles_by_verdict: Object.fromEntries(ROLE_VERDICTS.map((v) => [v, roles.filter((r) => r.verdict === v).map((r) => r.id)])),
    separate_because: Object.fromEntries(SEPARATE_BECAUSE.map((b) => [b, roles.filter((r) => list(r.separate_because).includes(b)).length])),
    candidates: list(record.candidates).map((c) => `${c.rank}. ${keyOf(c)}`),
    verdict: Object.fromEntries(Object.keys(ANSWERS).map((k) => [k, record.verdict?.[k]])),
  };
}

/** The four changed copies the task names, each of which --verify must refuse with the named code. */
export function selfTest(record, root = DEFAULT_ROOT) {
  const copy = () => JSON.parse(JSON.stringify(record));
  const cases = [
    ['one surface entry removed', 'missing-surface', (r) => { const gone = r.surfaces[0].path; r.surfaces = r.surfaces.filter((s) => s.path !== gone); }],
    ['a line count changed', 'stale-lines', (r) => { r.surfaces[0].lines += 1; }],
    ['a verdict outside the set', 'bad-verdict', (r) => { r.surfaces[0].verdict = 'agent'; }],
    ['recommendation pilot with candidates emptied', 'no-candidates', (r) => { r.verdict.recommendation = 'pilot'; r.candidates = []; }],
  ];
  return cases.map(([name, code, change]) => {
    const changed = copy();
    change(changed);
    const errors = verify(changed, root);
    return { name, expected: code, refused: errors.some((e) => e.code === code), first: errors.find((e) => e.code === code)?.detail ?? null };
  });
}

/** The byte counts the note quotes: what is pushed today, and what a session takes in when it loads the skill. */
export async function sizes(root = DEFAULT_ROOT) {
  const load = (rel) => import(pathToFileURL(join(root, rel)).href);
  const bytes = (value) => Buffer.byteLength(String(value));
  const { FOUND_WORK_STEP, yoloRules } = await load('plugin/lib/autonomy.mjs');
  const { renderOperations, REFERENCE_DOC } = await load('plugin/lib/operations.mjs');
  const skill = (name) => readFileSync(join(root, 'plugin/skills', name, 'SKILL.md'), 'utf8');
  return {
    found_work_step_bytes: bytes(FOUND_WORK_STEP),
    yolo_rules_bytes: bytes(yoloRules({ migrations: 'none', since: '2026-01-01' })),
    operations_list_bytes: bytes(renderOperations({ reference: REFERENCE_DOC })),
    orbit_mint_skill_bytes: bytes(skill('orbit-mint')),
    orbit_pm_skill_bytes: bytes(skill('orbit-pm')),
    agent_brief_bytes: bytes(readFileSync(join(root, 'chain/briefs/AGENT.md'), 'utf8')),
  };
}

async function main(argv) {
  const args = [...argv];
  const rootAt = args.indexOf('--root');
  const root = rootAt >= 0 ? resolve(args.splice(rootAt, 2)[1] ?? '') : DEFAULT_ROOT;
  const [mode, file] = args;
  if (!mode) { process.stdout.write(`${JSON.stringify(derive(root), null, 2)}\n`); return 0; }
  if (mode === '--sizes') { process.stdout.write(`${JSON.stringify(await sizes(root), null, 2)}\n`); return 0; }
  if (!['--verify', '--summary', '--self-test'].includes(mode) || !file) {
    process.stderr.write('usage: inventory.mjs [--sizes | --verify|--summary|--self-test <record>] [--root <dir>]\n');
    return 2;
  }
  let record;
  try { record = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { process.stderr.write(`inventory: ${file}: ${e.message}\n`); return 2; }
  if (mode === '--summary') { process.stdout.write(`${JSON.stringify(summary(record), null, 2)}\n`); return 0; }
  if (mode === '--self-test') {
    const results = selfTest(record, root);
    for (const r of results) process.stdout.write(`${r.refused ? 'refused' : 'NOT REFUSED'}  ${r.name}: ${r.expected}${r.first ? `: ${r.first}` : ''}\n`);
    return results.every((r) => r.refused) ? 0 : 1;
  }
  const errors = verify(record, root);
  for (const e of errors) process.stderr.write(`refused  ${e.code}: ${e.detail}\n`);
  if (!errors.length) process.stdout.write(`ok  ${list(record.surfaces).length} surface entries, ${list(record.roles).length} roles, ${list(record.candidates).length} candidates\n`);
  return errors.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
