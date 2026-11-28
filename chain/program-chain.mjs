// Durable chaining (docs/PROGRAM.md 8.2): `program chain <file>` queues a program; one idempotent step, run by the
// terminal path of a non-STOP ending and by `program chain --tick` from a ticker, initialises the head through the
// same path as `program init` and arms its first boundary; `program queue resume` is the only lift of a suspension.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { withUpdatePublicationLock as withLock } from '../lib/run-update-freeze.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { dryNow } from './dry-clock.mjs';
import { repoRoot, runsDir, pidAlive } from './run.mjs';
import { checkProgramFile, landedText } from './program-check.mjs';
import { scopeTasks } from './program-intake-model.mjs';
import { programsDir, programDir, loadProgram, saveState, prepareProgramInit, initProgram, superviseProgramDryRun } from './program.mjs';
import { installWaiter } from './program-runtime.mjs';
import { readQueue, withQueue, appendQueueEvent, RESUME_COMMAND } from './program-queue.mjs';

const iso = at => new Date(at).toISOString();
const relative = (root, file) => path.relative(root, path.resolve(root, file)).split(path.sep).join('/');

/** The non-terminal program's id (or an unfinished state dir's name), else null. The same reading `init` refuses on. */
export function activeProgram(programsRoot) {
  if (!existsSync(programsRoot)) return null;
  for (const entry of readdirSync(programsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'lock') continue;
    const file = path.join(containedPath(programsRoot, entry.name), 'program.json');
    if (!existsSync(file) || !JSON.parse(readFileSync(file, 'utf8')).terminal) return entry.name;
  }
  return null;
}

/** `program chain <file>`: validate as `program check` does, then queue once per file. The grant waits for init. */
export async function queueProgram(file, { root = repoRoot(), programsRoot = programsDir(root), base, readText = landedText, at = dryNow(), ...checkOptions } = {}) {
  const rel = relative(root, file);
  const checked = await checkProgramFile(rel, { root, readPlan: f => readText(root, f, base), ...checkOptions });
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  const program = checked.program.program;
  const surfaces = [...new Set(checked.program.stages.flatMap(s => s.lanes.flatMap(l => l.surfaces ?? [])))];
  const entry = { file: rel, program, tasks: scopeTasks(checked.program), surfaces, queued_at: iso(at) };
  const { queued, queue } = withQueue(programsRoot, queue => {
    if (queue.programs.some(p => p.file === rel)) return { queued: false, queue };
    queue.programs.push(entry);
    return { queued: true, queue };
  });
  if (queued) appendQueueEvent(programsRoot, 'queue-added', { file: rel, program }, iso(at));
  return { action: queued ? 'queued' : 'already-queued', file: rel, program, position: queue.programs.findIndex(p => p.file === rel) + 1, queued: queue.programs.length,
    suspended: queue.suspended, ...(queue.suspended ? { resume: RESUME_COMMAND } : {}) };
}

/**
 * The idempotent step (`program chain --tick`, and the terminal path of a `program-complete`, `budget` or
 * `wall-clock` ending): with no active program, a non-empty queue and no suspension, initialise the head as
 * `program init` does (pre-check, the dry run, `initProgram` under the grant and the one-active-program rule) and
 * install its waiter at once, so its first boundary runs without a session. A refused head stays queued with its
 * error recorded and logged. Everything else starts nothing.
 */
export async function chainTick({ root = repoRoot(), programsRoot = programsDir(root), runRoot = runsDir(), at = dryNow(), env = process.env, superviseDryRun = superviseProgramDryRun, ...options } = {}) {
  const queue = readQueue(programsRoot);
  if (queue.suspended) return { action: 'suspended', suspended: queue.suspended, queued: queue.programs.length, resume: RESUME_COMMAND };
  if (!queue.programs.length) return { action: 'idle', queued: 0 };
  const active = activeProgram(programsRoot);
  if (active) return { action: 'active', program: active, queued: queue.programs.length };
  const head = queue.programs[0];
  try {
    await prepareProgramInit(head.file, { root, ...options });
    const dry = await superviseDryRun(head.file, { root, env });
    if (dry.code) throw new Error(`dry-run-failed: ${dry.reason}${dry.detail ? `: ${dry.detail}` : ''}`);
    const state = await initProgram(head.file, { root, programsRoot, ...options });
    withQueue(programsRoot, q => { q.programs = q.programs.filter(p => p.file !== head.file); });
    appendQueueEvent(programsRoot, 'queue-init', { file: head.file, program: state.program }, iso(at));
    const dir = programDir(state.program, programsRoot);
    const waiter = withLock(path.join(dir, 'lock'), () => {
      const ctx = loadProgram(state.program, { dir, runRoot, at });
      const installed = installWaiter(ctx, iso(at), { isAlive: pidAlive, root, runRoot, ...options });
      saveState(ctx);
      return installed;
    });
    return { action: 'init', file: head.file, program: state.program, created_at: state.created_at, waiter, queued: queue.programs.length - 1 };
  } catch (e) {
    const error = e?.message ?? String(e);
    withQueue(programsRoot, q => { const entry = q.programs.find(p => p.file === head.file); if (entry) entry.refused = { at: iso(at), error }; });
    appendQueueEvent(programsRoot, 'queue-refused', { file: head.file, program: head.program, error }, iso(at));
    console.error(`program chain: ${head.file} refused, kept queued: ${error}`);
    return { action: 'refused', file: head.file, program: head.program, error, queued: queue.programs.length };
  }
}

/** `program queue resume`: the operator's one lift of a STOP suspension, logged with the recommendation it replaces, then the tick. */
export async function resumeQueue({ root = repoRoot(), programsRoot = programsDir(root), at = dryNow(), ...options } = {}) {
  const replaced = withQueue(programsRoot, queue => { const s = queue.suspended; queue.suspended = null; return s; });
  if (!replaced) return { action: 'not-suspended', queued: readQueue(programsRoot).programs.length };
  appendQueueEvent(programsRoot, 'queue-resumed', { program: replaced.program, reason: replaced.reason, suspended_at: replaced.at, recommendation: replaced.recommendation }, iso(at));
  return { action: 'resumed', replaced, tick: await chainTick({ root, programsRoot, at, ...options }) };
}
