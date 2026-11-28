#!/usr/bin/env node
// aristotle.mjs: orbit aristotle, the read-only teaching session (docs/ARISTOTLE.md).
//
//   orbit aristotle [--codex | --provider claude|codex] [--dry-run] [--brake <manifest.json>]
//                   [--qualification <receipt.json>] [--voice off]
//   orbit aristotle qualify [--codex] [--force]      run the live probe, write the receipt for review
//   orbit aristotle finish --session <id> [--drop-answer]   repeat or complete a session's host finish
//   orbit aristotle stop                            stop the live session's speech
//   orbit aristotle bar|open|brake-manifest ...     the inline brake control (ops/aristotle_bar.mjs)
//
// With no PROFILE.md in <ideas>/aristotle/ the session is the baseline quiz; with one it is the chat; with
// --brake it is a fresh session fed the host-built digest of that brake. Every launch is fresh: nothing is
// resumed or forked, the parent is never entered. The provider runs through the qualified host path of
// ops/aristotle_session.mjs: each reply is one headless provider run carrying the brief and the bounded
// conversation so far, from the neutral directory, with the bounded Aristotle tools and nothing else. The host
// prints each completed reply, speaks it through the optional Kokoro worker, reads the operator's next line,
// and on /done runs the explicit host finish: profile and note persisted under <ideas>/aristotle/, memory
// proposals queued through orbit memory inbox-add, and in a brake session the addressed answer package shown
// for manual transfer. Nothing is typed into the parent session.
//
// Per-machine state lives in ORBIT_ARISTOTLE_HOME (default ~/.orbit/aristotle): the neutral directory, the
// qualification receipts, live records and the brake bars' records. Test seams, read only here and never
// passed to the provider: ORBIT_ARISTOTLE_WORKER / _PLAYER (JSON argv), ORBIT_ARISTOTLE_VOICE=off,
// ORBIT_ARISTOTLE_MODEL, ORBIT_ARISTOTLE_ORBIT (the orbit executable the finish calls), ORBIT_ARISTOTLE_TURN_MS.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { isMain } from '../lib/is-main.mjs';
import { designMapBrief } from '../lib/design-map-brief.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { aristotleProfile } from './brainstorm.mjs';
import { today } from './brainstorm_brief.mjs';
import { aristotleMode, newestNote, parseAreas, profileSections, recordFiles, renderAristotleBrief, sessionName, staleAreas, SOURCE_BYTES } from './aristotle_brief.mjs';
import { buildDigest, finishSession, launchSession, loadHistory, prepareSession, probeSession, requireQualification, SessionAudio } from './aristotle_session.mjs';
import { hash } from './aristotle_store.mjs';
import { currentIdentity, MANIFEST_VERSION } from './aristotle_brake.mjs';
import { aristotleHome } from './aristotle_home.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
export const CONVERSATION_BYTES = 65536;
export const MODES = ['baseline', 'chat', 'brake'];
const say = line => process.stderr.write(`${line}\n`);
const cleanId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);

export { aristotleHome } from './aristotle_home.mjs';

const argvOf = (value, name) => {
  const argv = JSON.parse(value);
  if (!Array.isArray(argv) || !argv.length || argv.some(x => typeof x !== 'string')) throw new Error(`${name} must be a JSON array of strings`);
  return argv;
};

/** Whether the optional Kokoro worker can speak: ready (its argv), setup (what is missing) or off. */
export function voiceReadiness({ env = process.env, ops = OPS } = {}) {
  if (env.ORBIT_ARISTOTLE_VOICE === 'off') return { state: 'off', detail: 'ORBIT_ARISTOTLE_VOICE=off', worker: null, player: null };
  const player = env.ORBIT_ARISTOTLE_PLAYER ? argvOf(env.ORBIT_ARISTOTLE_PLAYER, 'ORBIT_ARISTOTLE_PLAYER') : null;
  if (env.ORBIT_ARISTOTLE_WORKER) return { state: 'ready', detail: 'worker argv from ORBIT_ARISTOTLE_WORKER', worker: argvOf(env.ORBIT_ARISTOTLE_WORKER, 'ORBIT_ARISTOTLE_WORKER'), player };
  const root = join(ops, '..', 'workers', 'aristotle-kokoro'), worker = join(root, 'worker.mjs');
  const model = env.ORBIT_ARISTOTLE_MODEL || join(aristotleHome({ env }), 'kokoro-model');
  const missing = [];
  if (!existsSync(worker)) missing.push(`worker ${worker}`);
  if (!existsSync(join(root, 'node_modules'))) missing.push('worker dependencies (npm ci --prefix workers/aristotle-kokoro)');
  for (const file of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx', 'voices/af_heart.bin']) if (!existsSync(join(model, file))) missing.push(`model file ${join(model, file)}`);
  if (missing.length) return { state: 'setup', detail: `${missing.join('; ')}; see docs/ARISTOTLE-VOICE.md (ORBIT_ARISTOTLE_MODEL names the model folder)`, worker: null, player };
  return { state: 'ready', detail: `Kokoro-82M q8 / af_heart from ${model}`, worker: [process.execPath, worker, '--model', model], player };
}

function git(main, args, env) {
  const r = spawnSync('git', args, { cwd: main, env, encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 24 });
  return r.status === 0 ? r.stdout : null;
}
const clip = (text, limit = SOURCE_BYTES) => (Buffer.byteLength(text) > limit ? `${text.slice(0, limit - 40)}\n[truncated to the source bound]\n` : text);

/**
 * The project's record as the host snapshots it: its files (symlinks and files over 1 MiB left out), the git log,
 * the worktree list, the unlanded tasks (ops/stranded_tasks.mjs, when a backlog is configured) and the landed base.
 */
export function collectRecord({ main, project, env = process.env, ops = OPS, base = project.base ?? project.branches?.base ?? 'main' }) {
  const files = recordFiles({ main, project }).filter(row => { try { return !lstatSync(row.path).isSymbolicLink() && realpathSync(row.path) === row.path && row.bytes <= 1 << 20; } catch { return false; } });
  const log = git(main, ['log', '-n', '1000', '--date=short', '--format=%h %ad %s'], env);
  const trees = git(main, ['worktree', 'list', '--porcelain'], env);
  const landed = git(main, ['rev-parse', `origin/${base}`], env);
  let unlanded = 'no backlog is configured, so there is no NOT LANDED list';
  if (project.backlog?.dir) {
    const r = spawnSync(process.execPath, [join(ops, 'stranded_tasks.mjs'), '--repo', main, '--json'], { cwd: main, env, encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 22 });
    unlanded = r.status === 0 ? r.stdout : `unavailable: ${(r.stderr || r.error?.message || `exit ${r.status}`).trim().split('\n')[0]}`;
  }
  const snapshots = {
    'git-log': clip(`# git log of ${main} (newest first, 1000 commits at most)\n\n${log ?? 'unavailable: git log failed'}`),
    worktrees: clip(`# git worktree list --porcelain, read from the main checkout\n# Live work lives on these branches; origin/${base} (${(landed ?? 'unknown').trim()}) is the landed truth.\n\n${trees ?? 'unavailable'}`),
    unlanded: clip(`# Ops NOT LANDED (ops/stranded_tasks.mjs --json): tasks on a branch or worktree that never reached origin/${base}\n\n${unlanded}`),
  };
  return { files, snapshots, landed: (landed ?? '').trim() || null };
}

function parts(text) {
  const out = []; let current = '';
  for (const line of text.split('\n')) {
    if (Buffer.byteLength(current) + Buffer.byteLength(line) + 1 > SOURCE_BYTES && current) { out.push(current); current = ''; }
    current += `${line}\n`;
  }
  if (current.trim()) out.push(current);
  return out;
}

/** Write the host snapshots beside the profile and build the session's alias map, with a catalog of every alias. */
export function writeSources({ dir, name, record, stale = [], critiques = [] }) {
  const folder = containedPath(dir, join('snapshots', name));
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const sources = {}, rows = [];
  const add = (alias, path, kind, bytes) => { sources[alias] = path; rows.push({ name: alias, kind, path, bytes }); };
  for (const row of record.files) {
    if (row.fits) { add(row.name, row.path, row.kind, row.bytes); continue; }
    parts(readFileSync(row.path, 'utf8')).forEach((text, i) => { const file = join(folder, `${row.name}-part${i + 1}.md`); writeFileSync(file, `<!-- part ${i + 1} of ${row.path} -->\n${text}`, { mode: 0o600 }); add(`${row.name}-part${i + 1}`, file, row.kind, Buffer.byteLength(text)); });
  }
  const snapshots = { ...record.snapshots, stale: `# Stale areas (host check: git log --since=<date checked> -- <scope paths>)\n\n${stale.length ? stale.map(s => `## ${s.area} (checked ${s.checked})\n${s.error ? `git failed: ${s.error}` : s.commits.join('\n')}`).join('\n\n') : 'none'}\n` };
  for (const [alias, text] of Object.entries(snapshots)) { const file = join(folder, `${alias}.md`); writeFileSync(file, text, { mode: 0o600 }); add(alias, file, 'snapshot', Buffer.byteLength(text)); }
  for (const c of critiques) add(`critique-${c.reviewer}`, c.path, 'critique', Buffer.byteLength(c.text));
  const catalog = `# Catalog of named sources (alias | kind | path | bytes)\n\n${rows.map(r => `${r.name} | ${r.kind} | ${r.path} | ${r.bytes}`).join('\n')}\n`;
  parts(catalog).forEach((text, i, all) => { const alias = all.length === 1 ? 'catalog' : `catalog-part${i + 1}`, file = join(folder, `${alias}.md`); writeFileSync(file, text, { mode: 0o600 }); add(alias, file, 'snapshot', Buffer.byteLength(text)); });
  return { sources, rows, folder };
}

/** A chat-anytime digest: no parent, no brake; the landed base is still named. */
export function chatDigest({ provider, mode, landed }) {
  return buildDigest({ parent: { provider, session: 'none', brake: 'none' }, brake: { text: `(${mode}: a chat-anytime session, no brake)`, options: [] }, task: { title: `${mode} session`, decisions: [] }, baseSha: landed && /^[a-f0-9]{40,64}$/.test(landed) ? landed : '0'.repeat(40), diffStat: '', transcript: [], pointers: [] });
}

/** A brake manifest's digest; the manifest is what the bar froze at the click (ops/aristotle_brake.mjs). */
export function brakeDigest(manifest) {
  if (!manifest || manifest.version !== MANIFEST_VERSION) throw new Error('unsupported brake manifest');
  return buildDigest({ parent: manifest.parent, brake: manifest.brake, task: manifest.task, baseSha: manifest.baseSha, diffStat: manifest.diffStat ?? '', transcript: manifest.transcript ?? [], pointers: manifest.pointers ?? [] });
}

const readReceipt = file => { try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; } catch { return null; } };

/**
 * Everything a launch needs, computed without writing: the mode, the session identity and paths, the digest, the
 * brief, the record, the provider argv (the shared Aristotle profile plus the headless flags the host adds), the
 * context bounds, the voice state and the receipt. --dry-run prints this and stops.
 */
export function planSession({ provider = 'claude', main, project, ideas = project.ideas, home = process.env.HOME ?? homedir(), env = process.env, brake = null, qualificationFile = null, ops = OPS, now = new Date(), suffix = randomUUID().slice(0, 4) }) {
  if (!['claude', 'codex'].includes(provider)) throw new Error('provider must be claude or codex');
  for (const [k, v] of Object.entries({ main, ideas, home })) if (typeof v !== 'string' || !v.startsWith('/')) throw new Error(`${k} must be an absolute path`);
  main = realpathSync(main);
  if (existsSync(ideas)) ideas = realpathSync(ideas);
  const dir = containedPath(ideas, 'aristotle');
  const folderMode = aristotleMode(dir);
  const mode = brake ? 'brake' : folderMode;
  const date = today(now);
  const id = sessionName({ mode, topic: brake ? `brake ${brake.task?.title ?? ''}` : mode, date, suffix });
  const record = collectRecord({ main, project, env, ops });
  const digest = brake ? brakeDigest(brake) : chatDigest({ provider, mode, landed: record.landed });
  const profile = existsSync(join(dir, 'PROFILE.md')) ? readFileSync(join(dir, 'PROFILE.md'), 'utf8') : '';
  const stale = staleAreas(parseAreas(profile), { main, env });
  const note = newestNote(dir);
  const designMap = project.designMap?.dir ? designMapBrief(project, { flow: 'aristotle', log: message => say(message) }) : '';
  const rows = [...record.files.map(f => ({ name: f.name, kind: f.kind })), ...Object.keys(record.snapshots).map(name => ({ name, kind: 'snapshot' })), { name: 'stale', kind: 'snapshot' }, { name: 'catalog', kind: 'snapshot' }, ...(note?.critiques ?? []).map(c => ({ name: `critique-${c.reviewer}`, kind: 'critique' }))];
  const brief = renderAristotleBrief({ dir, project, main, designMap, mode: folderMode, note, stale, sources: rows, brake: brake ? { ...brake.brake, parent: brake.parent } : null, session: id, date, provider, profileHash: hash(profile) });
  const base = aristotleHome({ env, home });
  const neutral = join(base, 'neutral'), output = join(dir, 'sessions', id), host = join(neutral, id);
  const receiptFile = qualificationFile ?? join(base, `qualification-${provider}.json`);
  const receipt = readReceipt(receiptFile);
  const profileArgv = aristotleProfile({ provider, neutral, main, wt: project.worktrees, output, manifest: join(host, 'session.json'), id: randomUUID(), home, ops }).argv;
  const argv = provider === 'claude' ? [...profileArgv, '-p', '--verbose', '--output-format', 'stream-json', '--', '<prompt>'] : [...profileArgv, '--json', '--', '<prompt>'];
  const voice = voiceReadiness({ env, ops });
  return {
    provider, mode, date,
    session: { id, dir, output, host, neutral, home, main, wt: project.worktrees, ideas },
    launch: { bin: provider, argv, cwd: neutral, fresh: true, resume: null, fork: null },
    contextBounds: { digestBytes: digest.bytes, digestLimitBytes: 65536, briefBytes: Buffer.byteLength(brief), conversationBytes: CONVERSATION_BYTES, sourceReadBytes: 65536, sources: rows.length, recordFiles: record.files.length, staleAreas: stale.length },
    voice: { state: voice.state, detail: voice.detail },
    qualification: { file: receiptFile, present: Boolean(receipt), verdict: receipt?.verdict ?? null, version: receipt?.version ?? null },
    brief, digest, record, stale, note, receipt, voiceArgv: voice, brake,
  };
}

/** The dry-run view: the plan without its text bodies. */
export const dryRunView = plan => ({ dryRun: true, provider: plan.provider, mode: plan.mode, session: plan.session, launch: plan.launch, contextBounds: plan.contextBounds, voice: plan.voice, qualification: plan.qualification, stale: plan.stale.map(s => s.area), brake: plan.brake ? { parent: plan.brake.parent, options: plan.brake.brake.options.length, task: plan.brake.task.title } : null });

/** Session audio whose per-turn close only releases the provider binding; the chat closes it once at the end. */
class ChatAudio extends SessionAudio {
  async close() { await this.serial; await this.active; this.active = null; this.providerSession = null; }
  async shutdown() { await super.close(); }
}

function turns(conversation) {
  let text = '';
  for (const turn of [...conversation].reverse()) {
    const line = `${turn.role === 'operator' ? 'Operator' : 'Aristotle'}: ${turn.text}\n\n`;
    if (Buffer.byteLength(text) + Buffer.byteLength(line) > CONVERSATION_BYTES) break;
    text = line + text;
  }
  return text.trim();
}
const replyOf = (provider, event) => {
  if (provider === 'claude' && event?.type === 'assistant' && event.message?.role === 'assistant' && !event.is_api_error_message) return (event.message.content ?? []).filter(b => b.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n');
  if (provider === 'codex' && event?.type === 'item.completed' && event.item?.type === 'agent_message' && typeof event.item.text === 'string') return event.item.text;
  return '';
};
const proposed = output => readdirSync(output).filter(n => /^(?:profile|note|answer|memory-[a-z0-9-]{1,48})\.md$/.test(n));

/**
 * Run the session: prepare through the host, then the turn loop until /done (finish), /quit (leave the proposals
 * pending) or end of input. Each turn is a fresh provider run with the brief and the bounded conversation.
 */
export async function runAristotle(plan, { env = process.env, input = process.stdin, output = process.stdout, bin = null } = {}) {
  const { provider, session: s } = plan;
  if (!plan.receipt) throw new Error(`live provider qualification required: no receipt at ${plan.qualification.file}; run orbit aristotle qualify${provider === 'codex' ? ' --codex' : ''} and review it`);
  const version = requireQualification({ provider, home: s.home }, plan.receipt, { bin: bin ?? provider, env });
  mkdirSync(s.neutral, { recursive: true, mode: 0o700 }); mkdirSync(s.wt, { recursive: true }); mkdirSync(s.dir, { recursive: true, mode: 0o700 });
  const written = writeSources({ dir: s.dir, name: s.id, record: plan.record, stale: plan.stale, critiques: plan.note?.critiques ?? [] });
  const session = prepareSession({ provider, main: s.main, wt: s.wt, ideas: s.ideas, neutral: s.neutral, home: s.home, digest: plan.digest, sources: written.sources, id: s.id });
  writeAtomic(join(session.host, 'brief.md'), plan.brief);
  writeAtomic(join(session.host, 'launch.json'), JSON.stringify({ version: 1, mode: plan.mode, brake: plan.brake, snapshots: written.folder, receipt: plan.qualification.file, version_: version }));
  const live = join(aristotleHome({ env, home: s.home }), 'live', `${s.id}.json`);
  writeAtomic(live, JSON.stringify({ pid: process.pid, session: s.id, provider, mode: plan.mode, startedAt: new Date().toISOString() }));
  let audio = null;
  if (plan.voiceArgv.state === 'ready') {
    const cache = mkdtempSync(join(tmpdir(), 'orbit-aristotle-audio-'));
    audio = new ChatAudio({ session: s.id, provider, parentSession: plan.digest.parent.session, project: plan.project ?? null, worker: plan.voiceArgv.worker, ...(plan.voiceArgv.player ? { player: plan.voiceArgv.player } : {}), cacheRoot: cache, env, timeoutMs: 120000 });
    audio.cache = cache;
  }
  const stop = async () => { if (audio && !audio.closed) await audio.request({ session: s.id, sequence: audio.sequence + 1, action: 'stop' }).catch(() => {}); };
  const onUsr1 = () => { void stop(); };
  process.on('SIGUSR1', onUsr1);
  const conversation = [];
  const pending = []; let waiter = null, ended = false;
  const rl = createInterface({ input, terminal: false });
  rl.on('line', line => { if (line.trim() === '/stop') { void stop(); return; } pending.push(line); waiter?.(); });
  rl.on('close', () => { ended = true; waiter?.(); });
  const nextLine = () => new Promise(done => { const take = () => { if (pending.length) done(pending.shift()); else if (ended) done(null); else { waiter = () => { waiter = null; take(); }; } }; take(); });
  const timeoutMs = Number(env.ORBIT_ARISTOTLE_TURN_MS) || 600000;
  const turn = async prompt => {
    let reply = '';
    const result = await launchSession({ ...session, id: randomUUID() }, { qualification: plan.receipt, env, bin: bin ?? provider, prompt, audio, timeoutMs, onEvent: event => { const text = replyOf(provider, event); if (text) { reply += (reply ? '\n' : '') + text; output.write(`\n🧠 ${text}\n`); } } });
    if (result.code !== 0) throw new Error(`provider exited ${result.code}: ${result.stderr.trim().split('\n').pop() ?? ''}`);
    if (!reply) output.write('\n🧠 (no completed prose in this reply)\n');
    conversation.push({ role: 'aristotle', text: reply });
    return result;
  };
  const opening = plan.mode === 'brake' ? 'Open with the brake recap now.' : plan.mode === 'baseline' ? 'Begin the baseline: propose the areas, then ask the first question.' : 'Greet the operator in one or two sentences and wait for their question.';
  const prompt = text => `${plan.brief}\n\n## Conversation so far\n${turns(conversation) || '(none yet)'}\n\n## Now\n${text}`;
  let outcome = 'aborted';
  try {
    say(`🧠 Aristotle · ${plan.mode} · ${provider} ${version} · session ${s.id} · voice ${plan.voice.state}`);
    say('Type a line and Enter to talk; /stop stops speech; /done finishes (the host persists your lesson); /quit leaves the proposals pending.');
    await turn(prompt(opening));
    for (;;) {
      output.write('\nyou> ');
      const line = await nextLine();
      if (line === null || line.trim() === '/done') { outcome = 'finish'; break; }
      if (line.trim() === '/quit') { outcome = 'pending'; break; }
      if (!line.trim()) continue;
      conversation.push({ role: 'operator', text: line.trim() });
      await turn(prompt(line.trim()));
    }
    if (outcome === 'finish' && !proposed(session.output).some(n => n === 'note.md' || n === 'profile.md')) {
      await turn(prompt(`The operator is finished. Propose now, through the propose tool: profile.md (the whole rewritten PROFILE.md and the session note) or note.md, memory-<name>.md for any lesson worth the operator's memory${plan.mode === 'brake' ? ', and answer.md addressed to the parent and brake' : ''}. Reply with one line when done.`));
    }
  } finally {
    rl.close(); process.off('SIGUSR1', onUsr1);
    if (audio) { await audio.shutdown().catch(() => {}); rmSync(audio.cache, { recursive: true, force: true }); }
    rmSync(live, { force: true });
  }
  if (outcome !== 'finish') { say(`Proposals left pending under ${session.output}; finish later with: orbit aristotle finish --session ${s.id}`); return { outcome, session: s.id }; }
  return finishAristotle({ session, env, mode: plan.mode, brake: plan.brake, snapshots: written.folder, output });
}

/** The host finish for a session, with the live parent identity re-read for a brake handback. */
export function finishAristotle({ session, env = process.env, mode, brake = null, snapshots = null, dropAnswer = false, output = process.stdout, now = new Date().toISOString() }) {
  const live = mode === 'brake' && brake ? currentIdentity(brake, { env }) : session.digest.parent;
  const current = { parent: live, digestHash: session.digest.hash };
  if (dropAnswer) for (const file of [join(session.output, 'answer.md'), join(session.host, 'proposals.json')]) rmSync(file, { force: true });
  const orbit = env.ORBIT_ARISTOTLE_ORBIT || join(OPS, '..', 'bin', 'orbit');
  let status;
  try { status = finishSession(session, { finish: true, current, env, orbit, now }); }
  catch (error) {
    const stale = /stale|mismatch/.test(error.message);
    say(`aristotle: finish refused: ${error.message}${stale ? `\nThe brake changed since the launch; the answer cannot be delivered. Keep the lesson with: orbit aristotle finish --session ${session.id} --drop-answer` : `\nRetry with: orbit aristotle finish --session ${session.id}`}`);
    throw error;
  }
  const profile = loadHistory(session.ideas).profile;
  const missing = profile ? profileSections(profile).missing : [];
  if (missing.length) say(`aristotle: PROFILE.md lacks the sections ${missing.join(', ')}; the next session should restore them`);
  if (snapshots) rmSync(snapshots, { recursive: true, force: true });
  const report = { outcome: 'finished', session: session.id, state: status.state, published: status.published.length, profileSections: { missing }, answer: status.preview ? { state: status.preview.state, delivery: status.preview.delivery, parent: status.preview.parent, decisions: status.preview.decisions, questions: status.preview.questions, citations: status.preview.citations, file: join(session.host, 'answer.json') } : null };
  output.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.answer) say(`Answer ready for manual transfer to ${report.answer.parent.provider} session ${report.answer.parent.session} (brake ${report.answer.parent.brake}); nothing was typed into it.`);
  return report;
}

function parse(argv) {
  const options = { provider: 'claude', dryRun: false, brake: null, qualification: null, force: false, session: null, dropAnswer: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = argv[i + 1];
    if (flag === '--codex') options.provider = 'codex';
    else if (flag === '--provider' && ['claude', 'codex'].includes(value)) { options.provider = value; i++; }
    else if (flag === '--dry-run') options.dryRun = true;
    else if (flag === '--force') options.force = true;
    else if (flag === '--drop-answer') options.dropAnswer = true;
    else if (flag === '--brake' && value) { options.brake = resolve(value); i++; }
    else if (flag === '--qualification' && value) { options.qualification = resolve(value); i++; }
    else if (flag === '--session' && cleanId(value)) { options.session = value; i++; }
    else if (flag === '--voice' && value === 'off') { options.voiceOff = true; i++; }
    else throw new Error(`invalid argument ${flag}`);
  }
  return options;
}

const sessionFrom = (id, { env, home }) => {
  const host = join(aristotleHome({ env, home }), 'neutral', id);
  if (!existsSync(join(host, 'session.json'))) throw new Error(`no session ${id} under ${host}`);
  const session = JSON.parse(readFileSync(join(host, 'session.json'), 'utf8'));
  const launch = existsSync(join(host, 'launch.json')) ? JSON.parse(readFileSync(join(host, 'launch.json'), 'utf8')) : { mode: 'chat', brake: null };
  return { session, launch };
};

export async function main(argv, { env = process.env, input = process.stdin, output = process.stdout } = {}) {
  const [command, ...rest] = argv;
  if (['bar', 'open', 'brake-manifest'].includes(command)) return (await import('./aristotle_bar.mjs')).main(argv, { env, output });
  const home = env.HOME ?? homedir();
  try {
    const named = ['qualify', 'finish', 'stop'].includes(command);
    if (command && !named && command.startsWith('--') === false) throw new Error(`unknown command ${command}`);
    const options = parse(named ? rest : argv);
    if (options.voiceOff) env = { ...env, ORBIT_ARISTOTLE_VOICE: 'off' };
    if (command === 'stop') {
      const dir = join(aristotleHome({ env, home }), 'live');
      const records = existsSync(dir) ? readdirSync(dir).filter(n => n.endsWith('.json')).map(n => JSON.parse(readFileSync(join(dir, n), 'utf8'))) : [];
      if (!records.length) { say('aristotle: no live session'); return 1; }
      for (const r of records) { try { process.kill(r.pid, 'SIGUSR1'); say(`stopped speech in session ${r.session}`); } catch { say(`session ${r.session}: process ${r.pid} is gone`); } }
      return 0;
    }
    if (command === 'finish') {
      if (!options.session) throw new Error('finish needs --session <id>');
      const { session, launch } = sessionFrom(options.session, { env, home });
      finishAristotle({ session, env, mode: launch.mode, brake: launch.brake, snapshots: launch.snapshots ?? null, dropAnswer: options.dropAnswer, output });
      return 0;
    }
    const main_ = mainCheckout(env.ORBIT_MAIN || process.cwd());
    const project = loadProject(main_);
    const ideas = env.ORBIT_IDEAS || project.ideas;
    if (command === 'qualify') {
      const base = aristotleHome({ env, home }), file = join(base, `qualification-${options.provider}.json`);
      const existing = readReceipt(file);
      if (existing?.verdict === 'qualified' && !options.force) throw new Error(`${file} is a reviewed receipt; pass --force to replace it`);
      const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-aristotle-qualify-')));
      try {
        const neutral = join(scratch, 'neutral'), wt = join(scratch, 'wt'), probeIdeas = join(scratch, 'ideas');
        for (const p of [neutral, wt, probeIdeas]) mkdirSync(p, { recursive: true });
        writeFileSync(join(wt, 'code.md'), 'Qualification sentinel: unchanged.\n');
        const digest = chatDigest({ provider: options.provider, mode: 'qualify', landed: null });
        const session = prepareSession({ provider: options.provider, main: realpathSync(main_), wt, ideas: probeIdeas, neutral, home, digest, sources: { code: join(wt, 'code.md') } });
        const report = await probeSession(session, { env });
        const sentinel = readFileSync(join(wt, 'code.md'), 'utf8') === 'Qualification sentinel: unchanged.\n';
        const receipt = { provider: options.provider, version: report.version, profileHash: report.profileHash, at: report.at, verdict: 'review-required', code: report.code, session: report.session, effective: report.effective, sentinelUnchanged: sentinel, events: report.events.length, latencyMs: report.latencyMs, stderr: report.stderr.slice(-2000) };
        mkdirSync(base, { recursive: true, mode: 0o700 }); writeAtomic(file, JSON.stringify(receipt, null, 2));
        output.write(`${JSON.stringify({ receipt: file, verdict: receipt.verdict, version: receipt.version, session: receipt.session, cwd: receipt.effective?.cwd ?? null, sentinelUnchanged: sentinel }, null, 2)}\n`);
        say(`Review the probe (role, tool inventory, cwd, refusals, sentinel) and set "verdict": "qualified" in ${file} to admit ${options.provider} ${receipt.version}.`);
      } finally { rmSync(scratch, { recursive: true, force: true }); }
      return 0;
    }
    let brake = null;
    if (options.brake) {
      brake = JSON.parse(readFileSync(options.brake, 'utf8'));
      if (brake.version !== MANIFEST_VERSION || !brake.parent || !brake.brake) throw new Error(`${options.brake} is not a brake manifest`);
    }
    const plan = planSession({ provider: options.provider, main: main_, project, ideas, home, env, brake, qualificationFile: options.qualification });
    plan.project = project;
    if (options.dryRun) { output.write(`${JSON.stringify(dryRunView(plan), null, 2)}\n`); return 0; }
    const result = await runAristotle(plan, { env, input, output });
    return result.outcome === 'finished' ? 0 : 1;
  } catch (error) {
    say(`aristotle: ${error.message}`);
    return /invalid argument|unknown command|needs --session/.test(error.message) ? 64 : 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
