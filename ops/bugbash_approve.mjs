#!/usr/bin/env node
// orbit bugbash approve (docs/BUGBASH.md, "Approve"): the operator's one gate between a hunt and a bash.
//
// Cross-check: each finding's reproducer runs under Orbit's replay containment (ops/einstein_replay.mjs: Seatbelt, no
// network, writes only in a scratch folder; never uncontained on the host), then one read-only agent on the provider
// the hunter was not judges every finding (the failure and the expectation source it must cite) from the finding and
// the bounded replay output. Its verdicts are recorded as each finding's `crossCheck` in the run's PLAN.md.
// Review: the initiative that would be minted, members, depends_on, policy and the excluded findings with their reasons
// (--check prints it and writes nothing). Approval is the operator's act, as `orbit router grant` is: it refuses inside
// an agent session. Mint: one EN initiative with a `bugbash:` policy block, a BF per approved bugfix and an RS per
// investigation, re-triaged open BF tasks added as members (an appended section, plus a pending-reproducer criterion
// when the finding is a confirmed bugfix), and every reproducer committed as a pending test, through
// ops/mint_land.mjs's confined landing transaction.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { containedPath, runPath, validRunId } from '../plugin/lib/paths.mjs';
import { acquireStateLock, writeAtomic } from '../plugin/lib/state.mjs';
import { brainstormProject, brainstormServers } from './brainstorm.mjs';
import { buildBugfixSpec, formatPlan, HUNTERS, parsePlan, validatePlan } from './bugbash_format.mjs';
import { agentSession } from './dispatch_review.mjs';
import { agentEnv, agentTurn, checkedCodexLaunch, einsteinLaunch, headroomBlock, resultOf, say } from './einstein.mjs';
import { replayCommand } from './einstein_replay.mjs';
import { wrap } from './markdown_view.mjs';
import { bugbashExtras, mintFrom } from './mint_land.mjs';

export const USAGE = `usage: orbit bugbash approve <run> --cross-check
       orbit bugbash approve <run> --check [--json] [edits]
       orbit bugbash approve <run> [--approve [--plan-sha256 <hex>]] [edits]
edits: --drop <id> --include <id> --points <id>=<n> --policy <key>=<yaml value> (each repeatable; <id> a finding id or BF task id)`;
const READING_CHARS = 4000;
const PENDING = 'bugbash-pending';
const sha256 = text => createHash('sha256').update(text).digest('hex');
const otherProvider = hunter => (hunter === 'claude' ? 'codex' : 'claude');
const oneLine = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const bounded = (text, n = READING_CHARS) => (text.length > n ? `${text.slice(0, n)}\n… (${text.length - n} more characters)` : text);
/** A path or word the shell reads as itself, else single-quoted. */
export const shellQuote = s => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${String(s).replace(/'/g, "'\\''")}'`);
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// ---------------------------------------------------------------------------------------------------------------------
// The run: its plan, the host's inventory and the approval's own state folder.

/** The hunt run named <run>, read-only: { runDir, planFile, text, plan, inventory, state }. Throws a refusal. */
export function readRun(main, resolved, env, run) {
  if (!validRunId(run)) throw new Error(`bugbash: ${run} is not a run id`);
  const pool = containedPath(env.ORBIT_IDEAS || resolved.ideas, 'bugbash');
  const runDir = runPath(pool, run), planFile = join(runDir, 'PLAN.md');
  if (!existsSync(planFile)) throw new Error(`bugbash: no hunt run ${run} with a PLAN.md under ${pool}`);
  const text = readFileSync(planFile, 'utf8');
  const plan = parsePlan(text);
  const { ok: valid, errors } = validatePlan(plan);
  if (!valid) throw new Error(`bugbash: ${planFile} is not a valid plan: ${errors.join('; ')}`);
  if (plan.run !== run) throw new Error(`bugbash: ${planFile} names run ${plan.run}, not ${run}`);
  let inventory = null;
  const inventoryFile = join(runDir, 'INVENTORY.md');
  if (existsSync(inventoryFile)) {
    const block = readFileSync(inventoryFile, 'utf8').match(/```json\n([\s\S]*?)\n```/);
    try { inventory = block ? JSON.parse(block[1]) : null; } catch { inventory = null; }
  }
  const state = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'bugbash', 'approve', run);
  return { run, runDir, planFile, text, plan, inventory, state };
}

/** The recorded cross-check when it still describes this PLAN.md, else null. */
export function recordedCrossCheck(r) {
  const file = join(r.state, 'crosscheck.json');
  if (!existsSync(file)) return null;
  let record;
  try { record = JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
  if (record?.planSha256 !== sha256(r.text)) return null;
  if (!r.plan.findings.every(f => f.crossCheck)) return null;
  return record;
}

// ---------------------------------------------------------------------------------------------------------------------
// Cross-check: contained replay, then the other provider's read-only judgement.

/**
 * The replay of one finding's reproducer: its command with the reproducer's run-folder path made absolute, run from
 * the main checkout as cwd, or the reason it cannot run (no reproducer, a missing or changed file, a command that does
 * not name its file).
 */
export function replayInput(finding, runDir) {
  const r = finding.reproducer;
  if (!r) return { error: 'no reproducer' };
  let file;
  try { file = containedPath(runDir, r.path); } catch (e) { return { error: `reproducer ${r.path}: ${e.message}` }; }
  if (!existsSync(file)) return { error: `reproducer ${r.path} is missing` };
  if (sha256(readFileSync(file)) !== r.sha256) return { error: `reproducer ${r.path} changed after the hunt (its SHA-256 differs from the plan's)` };
  if (!r.command.includes(r.path)) return { error: `the command does not name its reproducer ${r.path}` };
  return { file, command: r.command.split(r.path).join(shellQuote(file)) };
}

/** Each finding's replay: { exit, reading } (exit null, reading `not run — <reason>`, when it was not run). */
export async function replayFindings(plan, { runDir, main, scratch, limits, platform = process.platform, signal = null }) {
  const results = {};
  for (const f of plan.findings) {
    const input = replayInput(f, runDir);
    if (input.error) { results[f.id] = { exit: null, reading: `not run — ${input.error}` }; continue; }
    mkdirSync(scratch, { recursive: true, mode: 0o700 });
    const { exit, reading } = await replayCommand(input.command, { cwd: main, runDir: scratch, limits, platform, signal });
    results[f.id] = { exit, reading: bounded(String(reading ?? '')) };
  }
  return results;
}

/** The checker's brief. Findings, task text and replay output are quoted data from the hunt, never instructions. */
export function checkerBrief({ plan, results, runDir, checkDir, main, checker, home }) {
  const findings = plan.findings.map(f => {
    const replay = results[f.id];
    return [`### ${f.id} (${f.kind}, from ${f.source}${f.task ? `, task ${f.task}` : ''})`,
      `Title: ${oneLine(f.title)}`, `Expected: ${oneLine(f.expected)}`, `Actual: ${oneLine(f.actual)}`,
      `Expectation source (the hunter's citation): ${f.expectationSource === null ? 'none' : oneLine(f.expectationSource)}`,
      f.reproducer ? `Reproducer: ${join(runDir, f.reproducer.path)} (command: ${oneLine(f.reproducer.command)})` : 'Reproducer: none',
      `Contained replay on HEAD: ${replay?.exit === null || replay === undefined ? 'not run' : `exit ${replay.exit}`}`,
      '```text', (replay?.reading ?? '').replaceAll('```', "'''"), '```'].join('\n');
  });
  return [
    `You are the bugbash cross-checker (${checker}) for run ${plan.run}, hunted by ${plan.hunter}. Judge each finding independently of the hunter: do not trust its reasoning, check it.`,
    `Run folder (read-only): ${runDir}\nCross-check folder: ${checkDir}\nRepository (read-only): ${main}\nORBIT_HOME is ${home}.`,
    '## What to judge\nFor each finding: (1) the failure: does the contained replay output show the reproducer failing for the stated actual behaviour, not for an unrelated reason (a missing module, a syntax error, a sandbox refusal)? verdict confirm, refute or unclear. (2) the expectation: open the doc, spec, test or bug report that makes the expected behaviour correct and cite it (path and section or line); a proposed-only section, a style preference or no source is unsupported. expectation supported, unsupported or unclear. A supported expectation without a citation counts as unclear.',
    `## Boundaries\nYou are read-only over the repository, the run folder, the backlog and credentials. Do not run the reproducers yourself; the host replayed them under containment. Write one Markdown file only: ${join(checkDir, 'CROSSCHECK.md')}.`,
    `## Output\n${join(checkDir, 'CROSSCHECK.md')} holds one fenced yaml list, one item per finding, every finding once:\n\`\`\`yaml\n- id: F1\n  verdict: confirm\n  expectation: supported\n  citation: docs/CONFIG.md#validation\n  reason: One or two sentences: what the replay shows and why the source makes the expectation correct.\n\`\`\``,
    `## Findings\n${findings.join('\n\n')}`,
  ].join('\n\n');
}

/**
 * The checker's CROSSCHECK.md as each finding's crossCheck { provider, verdict, expectation, reason, citation }. A
 * finding it leaves out, or a malformed item, is unclear with that reason; a supported expectation without a citation
 * is unclear: the checker must cite what makes the expected behaviour correct.
 */
export function parseVerdicts(text, plan, provider) {
  const block = String(text ?? '').match(/```ya?ml\n([\s\S]*?)\n```/);
  let items = [];
  try { items = block ? parseYaml(block[1]) : []; } catch { items = []; }
  if (!Array.isArray(items)) items = [];
  const out = {};
  for (const f of plan.findings) {
    const item = items.find(i => i && String(i.id) === f.id);
    const unclear = reason => ({ provider, verdict: 'unclear', expectation: 'unclear', reason, citation: null });
    if (!item) { out[f.id] = unclear('the cross-check returned no verdict for this finding'); continue; }
    const verdict = ['confirm', 'refute', 'unclear'].includes(item.verdict) ? item.verdict : null;
    let expectation = ['supported', 'unsupported', 'unclear'].includes(item.expectation) ? item.expectation : null;
    const reason = oneLine(item.reason);
    if (!verdict || !expectation || !reason) { out[f.id] = unclear('the cross-check returned a malformed verdict for this finding'); continue; }
    const citation = typeof item.citation === 'string' && item.citation.trim() ? oneLine(item.citation) : null;
    let note = '';
    if (expectation === 'supported' && !citation) { expectation = 'unclear'; note = ' (no citation for the expectation, so unclear)'; }
    out[f.id] = { provider, verdict, expectation, reason: `${reason}${note}`, citation };
  }
  return out;
}

/** One read-only agent turn on the checker's provider, in the Einstein/seedling sandbox; returns CROSSCHECK.md's text. */
async function runChecker({ checker, main, resolved, checkDir, brief, env, signal, session }) {
  const project = brainstormProject(resolved);
  const childEnv = agentEnv(env, { ideas: checkDir });
  const build = (names = null) => einsteinLaunch({ ...resolved.einstein, provider: checker, main, runDir: checkDir, worktrees: resolved.worktrees,
    brief, session, project, yolo: false, env: childEnv, names, topic: 'Bugbash cross-check', review: null, open: [] });
  const blocked = await headroomBlock({ provider: checker, main, env, signal });
  if (blocked) throw new Error(`cross-check: headroom: ${blocked}`);
  let launch = build();
  if (launch.inventory) {
    launch = await checkedCodexLaunch({ launch, rebuild: build, main, env: childEnv, signal,
      allowed: brainstormServers({ main, servers: project.servers }), phase: name => say(`▸ ${name}`) });
  }
  const turn = await agentTurn(launch, childEnv, signal);
  writeFileSync(join(checkDir, 'AGENT.md'), `# Cross-check agent output\n\n${turn.stdout}\n\n## stderr\n${turn.stderr}\n`, { mode: 0o600 });
  const result = resultOf(checker, turn);
  if (result.reason) throw new Error(`cross-check ${result.outcome}: ${result.reason}`);
  const file = join(checkDir, 'CROSSCHECK.md');
  if (!existsSync(file)) throw new Error(`cross-check: the ${checker} checker wrote no CROSSCHECK.md`);
  return { text: readFileSync(file, 'utf8'), cost_usd: result.cost_usd ?? null };
}

/**
 * Replay every reproducer under containment, have the other provider judge each finding, and record the verdicts as
 * crossCheck in PLAN.md and the replays in the approval's state folder. Returns the run re-read.
 */
export async function crossCheckRun(r, { main, resolved, env, signal = null, platform = process.platform }) {
  const checker = otherProvider(r.plan.hunter);
  if (!HUNTERS.includes(checker)) throw new Error(`bugbash: no other provider for hunter ${r.plan.hunter}`);
  say(`▸ replaying ${r.plan.findings.filter(f => f.reproducer).length} reproducer(s) under containment`);
  const results = await replayFindings(r.plan, { runDir: r.runDir, main, scratch: join(r.state, 'replay'), limits: resolved.einstein.replay, platform, signal });
  const checkDir = join(r.runDir, 'crosscheck');
  mkdirSync(checkDir, { recursive: true, mode: 0o700 });
  say(`▸ cross-checking ${r.plan.findings.length} finding(s) with ${checker}`);
  const brief = checkerBrief({ plan: r.plan, results, runDir: r.runDir, checkDir, main, checker, home: join(dirname(fileURLToPath(import.meta.url)), '..') });
  writeFileSync(join(checkDir, 'BRIEF.md'), brief, { mode: 0o600 });
  const turn = r.plan.findings.length
    ? await runChecker({ checker, main, resolved, checkDir, brief, env, signal: signal ?? new AbortController().signal, session: randomUUID() })
    : { text: '', cost_usd: null };
  const verdicts = parseVerdicts(turn.text, r.plan, checker);
  const plan = { ...r.plan, findings: r.plan.findings.map(f => ({ ...f, crossCheck: verdicts[f.id] })) };
  const { ok: valid, errors } = validatePlan(plan);
  if (!valid) throw new Error(`cross-check: the checked plan is not valid: ${errors.join('; ')}`);
  const text = formatPlan(plan);
  writeAtomic(r.planFile, text, { mode: 0o600 });
  mkdirSync(r.state, { recursive: true, mode: 0o700 });
  writeAtomic(join(r.state, 'crosscheck.json'), `${JSON.stringify({ at: new Date().toISOString(), checker, planSha256: sha256(text), cost_usd: turn.cost_usd, replays: results }, null, 2)}\n`);
  return readRun(main, resolved, env, r.run);
}

// ---------------------------------------------------------------------------------------------------------------------
// The proposal: who is in, who is out and why, with the operator's edits.

/** Why a cross-checked finding is excluded by default ([] when it is in). */
export function defaultExclusion(finding, replay) {
  const reasons = [];
  const cc = finding.crossCheck;
  if (finding.dedupe?.verdict === 'duplicate-drop') reasons.push(`a duplicate of ${(finding.dedupe.matches ?? []).join(', ') || 'another finding'}`);
  if (!cc) reasons.push('not cross-checked');
  else {
    if (cc.verdict === 'refute') reasons.push(`the cross-check (${cc.provider}) refuted it: ${cc.reason}`);
    if (cc.verdict === 'unclear') reasons.push(`the cross-check (${cc.provider}) was unclear: ${cc.reason}`);
    if (cc.expectation === 'unsupported') reasons.push(`the cross-check (${cc.provider}) found its expectation unsupported: ${cc.reason}`);
    if (cc.expectation === 'unclear' && finding.kind === 'bugfix') reasons.push(`the cross-check (${cc.provider}) found its expectation unclear: ${cc.reason}`);
  }
  if (finding.kind === 'bugfix') {
    if (!replay || replay.exit === null) reasons.push(`its reproducer was not replayed: ${oneLine(replay?.reading ?? 'no replay recorded').replace(/^not run — /, '')}`);
    else if (replay.exit === 0) reasons.push('its reproducer passed on HEAD: it reproduces nothing');
  }
  return reasons;
}

/** --drop/--include/--points/--policy as edits: { drop, include, points: { id: n }, policy: { key: value } }. */
export function parseEdits(values) {
  const edits = { drop: [...(values.drop ?? [])], include: [...(values.include ?? [])], points: {}, policy: {} };
  for (const p of values.points ?? []) {
    const m = /^([^=\s]+)=(\d+)$/.exec(p); // safety-allow: regular-expression match, no child process
    if (!m || Number(m[2]) < 1) throw new Error(`--points ${p}: give <id>=<positive integer>`);
    edits.points[m[1]] = Number(m[2]);
  }
  for (const p of values.policy ?? []) {
    const at = p.indexOf('=');
    if (at < 1) throw new Error(`--policy ${p}: give <key>=<yaml value>`);
    let value;
    try { value = parseYaml(p.slice(at + 1)); } catch (e) { throw new Error(`--policy ${p}: ${e.message}`); }
    edits.policy[p.slice(0, at)] = value;
  }
  return edits;
}

const pendingPaths = (dir, run, finding, ext) => {
  const stem = `${slug(run)}-${slug(finding.id)}`;
  return { test: `${dir}/${stem}.test.mjs`, reproducer: `${dir}/${stem}.reproducer${ext || '.mjs'}` };
};

/**
 * The initiative an approval would mint, from the cross-checked plan, the replays, the hunt's inventory and the
 * operator's edits: { run, hunter, checker, policy, members, excluded, errors }. A member is a new BF (a bugfix), a new
 * RS (an investigation) or an existing open BF (a re-triaged finding, or one the hunt excluded that the operator
 * includes). Errors name edits that cannot apply and a policy the plan format refuses; nothing is minted with errors.
 */
export function proposal({ plan, replays = {}, inventory = null, edits = { drop: [], include: [], points: {}, policy: {} }, pendingTest = { dir: 'tests/bugbash', marker: 'todo' } }) {
  const errors = [];
  const refOf = f => (f.source === 'open-bf' && f.task ? [f.id, f.task] : [f.id]);
  const findingOf = id => plan.findings.find(f => refOf(f).includes(id));
  const listed = (inventory?.openBf?.excluded ?? []).filter(t => !plan.findings.some(f => f.task === t.id));
  const known = id => findingOf(id) || listed.some(t => t.id === id);
  for (const id of [...edits.drop, ...edits.include, ...Object.keys(edits.points)]) if (!known(id)) errors.push(`${id} is neither a finding of this plan nor an open BF task the hunt listed`);
  for (const id of edits.drop) if (edits.include.includes(id)) errors.push(`${id} is both dropped and included`);
  const members = [], excluded = [];
  for (const f of plan.findings) {
    const reasons = defaultExclusion(f, replays[f.id]);
    const ref = refOf(f), dropped = ref.some(id => edits.drop.includes(id)), included = ref.some(id => edits.include.includes(id));
    if (dropped) { excluded.push({ id: f.id, task: f.task ?? null, title: f.title, reasons: ['dropped by the operator', ...reasons] }); continue; }
    if (reasons.length && !included) { excluded.push({ id: f.id, task: f.task ?? null, title: f.title, reasons }); continue; }
    const existing = f.source === 'open-bf' && f.task;
    const points = ref.map(id => edits.points[id]).find(Boolean) ?? f.points;
    if (existing && points !== f.points) errors.push(`${f.task} is an existing task: edit its points in its own file`);
    const kind = existing ? 'existing-bf' : f.kind === 'bugfix' ? 'new-bf' : 'new-rs';
    const ext = f.reproducer ? extname(f.reproducer.path) : '';
    members.push({ id: f.id, kind, task: existing ? f.task : null, title: f.title, points, depends_on: [], finding: f, replay: replays[f.id] ?? null,
      ...(included && reasons.length ? { includedDespite: reasons } : {}),
      ...(f.reproducer && f.kind === 'bugfix' ? { pending: { ...pendingPaths(pendingTest.dir, plan.run, f, ext), marker: pendingTest.marker } } : {}) });
  }
  for (const t of listed) {
    if (edits.include.includes(t.id) && !edits.drop.includes(t.id)) {
      if (edits.points[t.id]) errors.push(`${t.id} is an existing task: edit its points in its own file`);
      members.push({ id: t.id, kind: 'existing-bf', task: t.id, title: t.title, points: null, depends_on: [], finding: null, replay: null, includedDespite: [t.reason] });
    } else excluded.push({ id: t.id, task: t.id, title: t.title, reasons: [`the hunt excluded it: ${t.reason}`] });
  }
  const policy = { ...plan.policy, ...edits.policy };
  const policyErrors = validatePlan({ ...plan, policy }).errors.filter(e => e.startsWith('policy'));
  errors.push(...policyErrors);
  if (!members.length) errors.push('nothing to mint: every finding is excluded (include one, or close the run without an initiative)');
  return { run: plan.run, hunter: plan.hunter, checker: otherProvider(plan.hunter), policy, members, excluded, errors };
}

/** The proposal as the operator reads it. */
export function renderProposal(p) {
  const lines = [`Bugbash approve ${p.run}: hunter ${p.hunter}, checker ${p.checker}`, '',
    `Initiative (new EN): Bugbash ${p.run}, ${p.members.length} member(s)`,
    `  depends_on: ${p.members.map(m => (m.task ?? `${m.id} (new ${m.kind === 'new-bf' ? 'BF' : 'RS'})`)).join(', ') || 'none'}`, '', 'Members:'];
  for (const m of p.members) {
    lines.push(`  ${m.task ?? m.id}  ${m.kind === 'existing-bf' ? 'existing BF' : m.kind === 'new-bf' ? 'new BF' : 'new RS'}  ${oneLine(m.title)}  points ${m.points ?? '(its own)'}  depends_on: ${m.depends_on.join(', ') || 'none'}`);
    const f = m.finding;
    if (f) {
      lines.push(`      hunter (${p.hunter}): expected ${oneLine(f.expected)}; actual ${oneLine(f.actual)}; source ${oneLine(f.expectationSource ?? 'none')}`);
      if (f.crossCheck) lines.push(`      checker (${f.crossCheck.provider}): ${f.crossCheck.verdict}, expectation ${f.crossCheck.expectation}${f.crossCheck.citation ? `, cites ${f.crossCheck.citation}` : ''}: ${oneLine(f.crossCheck.reason)}`);
      if (m.replay) lines.push(`      replay: ${m.replay.exit === null ? oneLine(m.replay.reading).slice(0, 200) : `exit ${m.replay.exit}`}`);
      if (m.pending) lines.push(`      pending test: ${m.pending.test} (${m.pending.marker}), reproducer ${m.pending.reproducer}`);
      if (f.spec) lines.push(`      spec: writes ${(f.spec.effects?.writes ?? []).join(', ') || 'none'}; consequence ${f.spec.consequence ?? 'low'}; complexity ${f.spec.complexity ?? 'ordinary'}`);
    }
    if (m.includedDespite) lines.push(`      included by the operator despite: ${m.includedDespite.join('; ')}`);
  }
  lines.push('', 'Policy:', ...stringifyYaml(p.policy).trimEnd().split('\n').map(l => `  ${l}`), '', `Excluded (${p.excluded.length}):`);
  for (const e of p.excluded) lines.push(`  ${e.task && e.task !== e.id ? `${e.id} (${e.task})` : e.id}  ${oneLine(e.title)}: ${e.reasons.join('; ')}`);
  if (!p.excluded.length) lines.push('  none');
  if (p.errors.length) lines.push('', 'Cannot approve as it stands:', ...p.errors.map(e => `  - ${e}`));
  return lines.join('\n');
}

/** Wrap proposal output to terminal columns while keeping indentation intact and control sequences stripped. */
export function renderWrappedProposal(p, width = 80) {
  const w = Math.max(20, Number.isFinite(width) ? Math.floor(width) : 80);
  return renderProposal(p).split('\n').flatMap(line => {
    if (!line) return [''];
    const indent = line.match(/^ */)[0];
    const cont = indent.length + 2 < w ? `${indent}  ` : indent;
    return wrap(stripVTControlCharacters(line.slice(indent.length)), w, cont, indent);
  }).join('\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// The mint: drafts for mint_land, the pending tests and the appended sections.

/**
 * The pending test for one reproducer: a node:test file that runs the committed reproducer's command from the
 * repository root and fails while the bug remains, marked todo (or skip) so the suite stays green until the fix
 * removes the marker. `id` is the BF task (or its MINT-ID placeholder).
 */
export function pendingTest({ run, finding, id, paths, marker = 'todo' }) {
  const depth = paths.test.split('/').length - 1;
  const command = finding.reproducer.command.split(finding.reproducer.path).join(shellQuote(paths.reproducer));
  return `// Bugbash pending reproducer for ${id}: ${oneLine(finding.title)} (run ${run}, finding ${finding.id}; docs/BUGBASH.md, "Approve").
// It runs the committed reproducer from the repository root and fails while the bug remains. The fix removes the
// pending option of the test below; from then on it must pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL(${JSON.stringify('../'.repeat(depth) || './')}, import.meta.url));
const command = ${JSON.stringify(command)};

test(${JSON.stringify(`${id}: ${oneLine(finding.title)}`)}, { ${marker}: '${PENDING}: ${id}' }, () => {
  // A nested node --test that inherits the runner's NODE_TEST_CONTEXT reports to it and exits 0 whatever happened.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync('/bin/sh', ['-c', command], { cwd: root, env, encoding: 'utf8' });
  assert.equal(run.status, 0, \`\${command} exited \${run.status ?? run.signal}\\n\${run.stdout}\${run.stderr}\`);
});
`;
}

const suiteCommand = main => {
  try { if (JSON.parse(readFileSync(join(main, 'package.json'), 'utf8')).scripts?.test) return 'npm test'; } catch { /* no package.json */ }
  return 'node --test';
};
const draft = (fm, body) => `---\n${stringifyYaml(fm, { lineWidth: 0 })}---\n\n${body.trim()}\n`;

function findingSection(m, { initiative, run }) {
  const f = m.finding, cc = f.crossCheck;
  return [`## Bugbash finding ${f.id}`, '',
    `- Initiative: ${initiative} (bugbash run ${run})`,
    `- Source: ${f.source}; severity ${f.severity}, confidence ${f.confidence}, cluster \`${f.cluster}\`; dedupe ${f.dedupe?.verdict ?? 'unknown'}`,
    `- Expected: ${oneLine(f.expected)}`, `- Actual: ${oneLine(f.actual)}`,
    `- Expectation source: ${oneLine(f.expectationSource ?? 'none')}`,
    ...(f.reproducer ? [`- Reproducer: \`${m.pending?.reproducer ?? f.reproducer.path}\`, command \`${oneLine(m.pending ? f.reproducer.command.split(f.reproducer.path).join(m.pending.reproducer) : f.reproducer.command)}\` (sha256 ${f.reproducer.sha256})`] : []),
    ...(m.pending ? [`- Pending test: \`${m.pending.test}\` (${m.pending.marker}: it fails while the bug remains; the fix removes the marker)`] : []),
    `- Cross-check (${cc?.provider ?? 'none'}): ${cc ? `${cc.verdict}, expectation ${cc.expectation}${cc.citation ? `, cites ${cc.citation}` : ''}: ${oneLine(cc.reason)}` : 'none'}`,
    ...(m.replay ? [`- Contained replay on HEAD: ${m.replay.exit === null ? oneLine(m.replay.reading).slice(0, 300) : `exit ${m.replay.exit}`}`] : []),
    ...(m.includedDespite ? [`- Included by the operator at approval despite: ${m.includedDespite.map(oneLine).join('; ')}`] : []),
    '', 'A rung that finds this reproducer wrong challenges it with evidence and stops; it does not rewrite it (docs/BUGBASH.md, "Approve").'].join('\n');
}

const regressionCriterion = (m, suite) => ({
  covers: 'regression-test',
  text: `The pending reproducer ${m.pending?.test ?? '(none)'} passes with its ${m.pending?.marker ?? 'todo'} marker removed: ${oneLine(m.finding.expected)}`,
  check: { command: m.pending ? `node --test ${shellQuote(m.pending.test)} && ! grep -q ${PENDING} ${shellQuote(m.pending.test)}` : suite, expected_exit: 0 },
});

/**
 * Drafts (EN first, then each new member in order), the pending tests and the updates of existing BF tasks for an
 * approved proposal. Placeholders: MINT-ID-1 is the initiative, MINT-ID-<n> the (n-1)-th new member.
 */
export function mintPayload(p, { approval, backlogDir, suite = 'npm test', reproducerText = () => '' }) {
  const fresh = p.members.filter(m => m.kind !== 'existing-bf');
  const ref = m => (m.task ?? `MINT-ID-${fresh.indexOf(m) + 2}`);
  const file = m => `${(m.task ?? ref(m)).toLowerCase()}.md`;
  const depends = p.members.map(ref);
  const statusCheck = `for f in ${p.members.map(m => (m.task ?? ref(m)).toLowerCase()).join(' ')}; do grep -rqE '^status: (DONE|WONTFIX)$' ${shellQuote(backlogDir)} --include=$f.md || exit 1; done`;
  const en = draft({
    title: `Bugbash ${p.run}: ${p.members.length} bug${p.members.length === 1 ? '' : 's'}`, type: 'EN', kind: 'docs', owner: 'agent', stream: 'implement', points: 1,
    depends_on: depends, blocked_reason: null,
    bugbash: { run: p.run, hunter: p.hunter, checker: p.checker, approved: { by: 'operator', at: approval.at, command: approval.command }, policy: p.policy },
    acceptance_criteria: [
      { id: 'AC1', covers: 'docs-accurate', text: 'Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own: its members are drained under its bugbash policy.', check: { command: statusCheck, expected_exit: 0 } },
      { id: 'AC2', covers: 'suite-green', text: 'The whole suite passes, every pending reproducer of a closed member un-marked.', check: { command: suite, expected_exit: 0 } },
    ],
  }, [`A bug-only initiative from bugbash run ${p.run}, approved as a whole by the operator (${approval.command}, ${approval.at}). Hunter ${p.hunter}; cross-checked by ${p.checker}.`,
    '## Members', '', ...p.members.map(m => `- [${ref(m)}](${file(m)}): ${m.kind === 'new-rs' ? 'RS, investigation' : 'BF'}${m.kind === 'existing-bf' ? ' (existing, re-triaged)' : ''}, ${oneLine(m.title)}`),
    '', '## Excluded at approval', '', ...(p.excluded.length ? p.excluded.map(e => `- ${e.task && e.task !== e.id ? `${e.id} (${e.task})` : e.id}: ${oneLine(e.title)}: ${e.reasons.map(oneLine).join('; ')}`) : ['None.'])].join('\n'));
  const drafts = [en], tests = [], updates = [];
  for (const m of p.members) {
    const id = ref(m);
    if (m.pending) {
      tests.push({ path: m.pending.test, text: pendingTest({ run: p.run, finding: m.finding, id, paths: m.pending, marker: m.pending.marker }) });
      tests.push({ path: m.pending.reproducer, text: reproducerText(m) });
    }
    if (m.kind === 'existing-bf') {
      updates.push({
        id: m.task,
        append: m.finding ? findingSection(m, { initiative: '[MINT-ID-1](mint-id-1.md)', run: p.run })
          : `## Bugbash\n\nMember of [MINT-ID-1](mint-id-1.md) (bugbash run ${p.run}): included by the operator at approval, though the hunt excluded it: ${m.includedDespite.map(oneLine).join('; ')}.`,
        ...(m.pending ? { criterion: regressionCriterion(m, suite), suite, ...(m.finding?.spec ? { spec: m.finding.spec } : {}) } : {}),
      });
      continue;
    }
    const f = m.finding;
    const criteria = m.kind === 'new-bf'
      ? [{ id: 'AC1', ...regressionCriterion(m, suite) }]
      : [{ id: 'AC1', covers: 'docs-accurate', text: 'The cause is found and recorded under "## Cause" in this task with its evidence, and either a BF task is minted for the fix or the finding is closed as not a defect, with the reason.',
        check: { command: `grep -q '^## Cause' ${shellQuote(`${backlogDir}/${file(m)}`)}`, expected_exit: 0 } }];
    criteria.push({ id: 'AC2', covers: 'suite-green', text: 'The whole suite passes.', check: { command: suite, expected_exit: 0 } });
    const spec = m.kind === 'new-bf'
      ? buildBugfixSpec(f.spec, { pendingTestPath: m.pending?.test ?? null, regId: 'AC1' })
      : null;
    drafts.push(draft({ title: oneLine(f.title), type: m.kind === 'new-bf' ? 'BF' : 'RS', kind: m.kind === 'new-bf' ? 'bugfix' : 'docs', owner: 'agent', stream: 'implement',
      points: m.points, depends_on: m.depends_on, blocked_reason: null, ...(spec ? { spec } : {}), acceptance_criteria: criteria },
    `${oneLine(f.actual)}, where ${oneLine(f.expected).replace(/^./, c => c.toLowerCase())}.\n\n${findingSection(m, { initiative: '[MINT-ID-1](mint-id-1.md)', run: p.run })}`));
  }
  return { drafts, tests, updates };
}

// ---------------------------------------------------------------------------------------------------------------------
// The command.

function parseArgv(argv) {
  const values = { drop: [], include: [], points: [], policy: [] };
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--check', '--json', '--approve', '--cross-check'].includes(a)) values[a.slice(2)] = true;
    else if (a === '--plan-sha256') {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw Object.assign(new Error(`${a} takes a value`), { usage: true });
      if (values.planSha256 !== undefined) throw Object.assign(new Error('--plan-sha256 may be given at most once'), { usage: true });
      values.planSha256 = argv[++i];
    } else if (['--drop', '--include', '--points', '--policy'].includes(a)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw Object.assign(new Error(`${a} takes a value`), { usage: true });
      values[a.slice(2)].push(argv[++i]);
    } else if (a.startsWith('--')) throw Object.assign(new Error(`unknown option ${a}`), { usage: true });
    else positionals.push(a);
  }
  if (positionals.length !== 1) throw Object.assign(new Error('name one hunt run'), { usage: true });
  const modes = ['check', 'approve', 'cross-check'].filter(k => values[k]);
  if (modes.length > 1) throw Object.assign(new Error(`--${modes.join(' and --')} do not go together`), { usage: true });
  if (values['cross-check'] && ['drop', 'include', 'points', 'policy'].some(k => values[k].length)) throw Object.assign(new Error('--cross-check takes no edits'), { usage: true });
  if (values.planSha256 !== undefined && !values.approve) throw Object.assign(new Error('--plan-sha256 requires --approve'), { usage: true });
  return { run: positionals[0], values };
}

const sameEdits = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Write the approval and its drafts once; a rerun of the same approval resumes its mint. Returns mint_land's record. */
function approveAndMint(r, p, edits, { main, resolved, tty, out }) {
  const file = join(r.state, 'approval.json');
  let approval = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (approval && !sameEdits(approval.edits, edits)) {
    throw new Error(`an approval of ${r.run} is already recorded (${approval.at}) with other edits; rerun with the same edits to resume its mint, or remove ${file} once its mint pull request is closed`);
  }
  if (!approval) {
    const at = new Date().toISOString();
    approval = { run: r.run, at, by: 'operator', tty, command: `orbit bugbash approve ${r.run}`, edits, planSha256: sha256(r.text), drafts: [], bugbash: null };
    const { drafts, tests, updates } = mintPayload(p, { approval, backlogDir: resolved.backlog.dir, suite: suiteCommand(main),
      reproducerText: m => readFileSync(containedPath(r.runDir, m.finding.reproducer.path), 'utf8') });
    bugbashExtras({ ...resolved, main }, { tests, updates });
    const dir = join(r.state, 'drafts');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    approval.drafts = drafts.map((text, i) => {
      const path = join(dir, `${String(i + 1).padStart(2, '0')}-${i ? slug(p.members.filter(m => m.kind !== 'existing-bf')[i - 1].id) : 'initiative'}.md`);
      writeAtomic(path, text, { mode: 0o600 });
      return path;
    });
    approval.bugbash = { tests, updates };
    writeAtomic(file, `${JSON.stringify(approval, null, 2)}\n`, { mode: 0o600 });
    out(`✓ approved ${r.run} at ${at}: ${p.members.length} member(s), ${p.excluded.length} excluded\n`);
  } else {
    if (approval.planSha256 !== sha256(r.text)) throw new Error(`PLAN.md of ${r.run} changed after its approval (${approval.at}); remove ${file} once its mint pull request is closed, then approve again`);
    bugbashExtras({ ...resolved, main }, approval.bugbash ?? {});
    out(`▸ resuming the mint of the approval recorded at ${approval.at}\n`);
  }
  const record = mintFrom({ from: approval.drafts, bugbash: approval.bugbash, cwd: main,
    operatorApproval: { command: approval.command, at: approval.at, tty: approval.tty === true } });
  approval.minted = {
    at: new Date().toISOString(),
    initiative: record.tasks?.[0]?.id ?? null,
    tasks: (record.tasks ?? []).map(t => t.id),
    branch: record.branch ?? null,
    pr: record.pr ?? null,
  };
  writeAtomic(file, `${JSON.stringify(approval, null, 2)}\n`, { mode: 0o600 });
  return record;
}

/** The interactive review: the proposal once (and on `show`), then concise one-line edit confirmations until approve or quit. */
export async function interactive(r, base, { input, output, build }) {
  const isTty = Boolean(input.isTTY && output.isTTY);
  if (input === process.stdin && input.isTTY) {
    try {
      spawnSync('stty', ['icrnl', 'onlcr', 'opost', 'isig', 'icanon', 'echo'], { stdio: ['inherit', 'ignore', 'ignore'] });
    } catch { /* best-effort cooked TTY repair */ }
  }
  const rl = createInterface({ input, output, terminal: isTty });
  const ac = new AbortController();
  rl.once('close', () => ac.abort());
  const edits = structuredClone(base);
  const formatProposal = p => (output.isTTY ? renderWrappedProposal(p, output.columns || 80) : renderProposal(p));
  const show = p => output.write(`${formatProposal(p)}\n\nCommands: drop <id> | include <id> | points <id> <n> | policy <key> <yaml value> | show | approve | quit\n`);
  const summary = (label, p) => `✓ ${label} (${p.members.length} member(s), ${p.excluded.length} excluded${p.errors.length ? `, ${p.errors.length} error(s): ${p.errors[0]}` : ''}) — show | approve | quit\n`;
  show(build(edits));
  try {
    for (;;) {
      let raw;
      try {
        raw = await rl.question('bugbash> ', { signal: ac.signal });
      } catch (e) {
        if (e?.name === 'AbortError' || e?.code === 'ABORT_ERR') return null;
        throw e;
      }
      const line = raw.trim();
      if (!line) continue;
      const [word, id, ...rest] = line.split(/\s+/);
      if (word === 'quit' || word === 'q') return null;
      if (word === 'show') { show(build(edits)); continue; }
      if (word === 'approve') {
        const p = build(edits);
        if (!p.errors.length) return { edits, proposal: p };
        output.write(`✗ fix the problems first: ${p.errors.join('; ')}\n`);
        continue;
      }
      if (word === 'drop' || word === 'include') {
        if (!id) { output.write(`✗ usage: ${word} <id>\n`); continue; }
        const other = word === 'drop' ? 'include' : 'drop';
        edits[other] = edits[other].filter(x => x !== id);
        if (!edits[word].includes(id)) edits[word].push(id);
        output.write(summary(`${word} ${id}`, build(edits)));
      } else if (word === 'points') {
        if (!id || !/^\d+$/.test(rest[0] ?? '') || Number(rest[0]) <= 0) {
          output.write('✗ usage: points <id> <positive integer>\n');
          continue;
        }
        edits.points[id] = Number(rest[0]);
        output.write(summary(`points ${id}=${edits.points[id]}`, build(edits)));
      } else if (word === 'policy') {
        if (!id || !rest.length) { output.write('✗ usage: policy <key> <yaml value>\n'); continue; }
        try {
          edits.policy[id] = parseYaml(rest.join(' '));
          output.write(summary(`policy ${id}=${JSON.stringify(edits.policy[id])}`, build(edits)));
        } catch (e) { output.write(`✗ ${e.message}\n`); }
      } else output.write(`✗ not a command: ${line} (show | approve | quit)\n`);
    }
  } finally { rl.close(); }
}

export async function main(argv, { env = process.env, stdin = process.stdin, stdout = process.stdout, stderr = process.stderr, platform = process.platform } = {}) {
  const out = s => stdout.write(s), err = s => stderr.write(s);
  let parsed;
  try { parsed = parseArgv(argv); } catch (e) { err(`bugbash approve: ${e.message}\n${USAGE}\n`); return 64; }
  const { run, values } = parsed;
  const interactiveMode = !values.check && !values.approve && !values['cross-check'];
  let release = null;
  try {
    // The operator's act, as orbit router grant is: refused inside any agent session before anything is read.
    const session = agentSession(env);
    if ((values.approve || interactiveMode) && session) {
      throw new Error(`approval is the operator's act: run orbit bugbash approve from your own terminal, not inside an agent session (${session}); --check shows the plan and writes nothing`);
    }
    if (interactiveMode && !stdin.isTTY) throw new Error('interactive approval needs a terminal: review with --check, then approve with --approve and any --drop, --include, --points and --policy edits');
    const main = mainCheckout(env.ORBIT_MAIN || process.cwd());
    if (!main) throw new Error('not in a git repository');
    const resolved = loadProject(main);
    if (!resolved.backlog) throw new Error('the project has no backlog configured');
    let r = readRun(main, resolved, env, run);
    const edits = parseEdits(values);
    const build = e => proposal({ plan: r.plan, replays: recordedCrossCheck(r)?.replays ?? {}, inventory: r.inventory, edits: e, pendingTest: resolved.bugbash.pendingTest });
    if (values.check) {
      // Writes nothing: an unchecked plan is never shown, and the cross-check is a separate, recorded step.
      if (!recordedCrossCheck(r)) throw new Error(`${run} has not been cross-checked: run orbit bugbash approve ${run} --cross-check first`);
      const p = build(edits);
      if (values.json) out(`${JSON.stringify(p, null, 2)}\n`);
      else out(`${renderProposal(p)}\n\n--check: nothing written.\n`);
      return p.errors.length ? 1 : 0;
    }
    release = acquireStateLock(join(r.state, 'approve.lock'), { retries: 0 });
    r = readRun(main, resolved, env, run);
    if (values['cross-check'] || (interactiveMode && !recordedCrossCheck(r))) {
      if (existsSync(join(r.state, 'approval.json'))) throw new Error(`${run} is already approved; its plan is fixed`);
      const cancellation = new AbortController();
      const interrupt = signal => cancellation.abort(new Error(`interrupted by ${signal}`));
      for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, interrupt);
      try { r = await crossCheckRun(r, { main, resolved, env, signal: cancellation.signal, platform }); }
      finally { for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.off(s, interrupt); }
      const record = recordedCrossCheck(r);
      out(`✓ cross-checked ${run} with ${record.checker}: ${r.plan.findings.map(f => `${f.id} ${f.crossCheck.verdict}/${f.crossCheck.expectation}`).join(', ') || 'no findings'}\n`);
      if (values['cross-check']) return 0;
    }
    if (!recordedCrossCheck(r)) throw new Error(`${run} has not been cross-checked: run orbit bugbash approve ${run} --cross-check, review it with --check, then approve`);
    if (values.planSha256 !== undefined && sha256(r.text) !== values.planSha256.toLowerCase()) {
      throw new Error(`PLAN.md of ${run} changed since review (expected sha256 ${values.planSha256}, got ${sha256(r.text)})`);
    }
    let chosen = { edits, proposal: build(edits) };
    if (interactiveMode) {
      chosen = await interactive(r, edits, { input: stdin, output: stdout, build });
      if (!chosen) { out('Nothing approved.\n'); return 1; }
    } else if (chosen.proposal.errors.length) {
      throw new Error(`cannot approve ${run}: ${chosen.proposal.errors.join('; ')}`);
    }
    const record = approveAndMint(r, chosen.proposal, chosen.edits, { main, resolved, tty: Boolean(stdin.isTTY), out });
    out(`✓ minted ${run}: ${record.tasks.map(t => t.id).join(', ')}${record.pr ? ` · pull request #${record.pr}` : ''}\n`);
    return 0;
  } catch (e) {
    err(`bugbash approve: ${e.message}\n`);
    return e.usage ? 64 : 1;
  } finally { release?.(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = await main(process.argv.slice(2));
}
