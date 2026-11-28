// The dispatch chooser previews selection without creating a plan or spending on advice.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { isMain } from '../lib/is-main.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { settingsProblem, workerHomeProblem } from '../lib/antigravity-adapter.mjs';
import { launchContext } from '../lib/router/launch-log.mjs';
import { readActivation, activationGates } from '../lib/router/activation.mjs';
import { providerKey } from '../lib/router/provider-key.mjs';
import { gateGaps } from '../lib/router/modes.mjs';
import { route } from '../lib/router/controller.mjs';
import { profileById, PROFILES } from '../lib/router/profiles.mjs';
import { GEMINI_PROFILES, pinnedProfileReady } from './dispatch_headless.mjs';
import { dispatchPreviewInput } from './router.mjs';

const harnessLabels = { codex: 'Codex', claude: 'Claude', mirror: 'Beam (Mirror)', antigravity: 'Gemini (via Antigravity)' };
const singleLine = text => stripVTControlCharacters(text).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');

function gateReason(gate, record, harness, now) {
  if (!record) return `${gate} missing`;
  if (record.surface && record.surface !== harness) return `${gate} recorded for ${record.surface} (${record.verdict})`;
  if (!(Date.parse(record.expires_at) > now)) return `${gate} expired ${record.expires_at} (${record.verdict})`;
  return `${gate} ${record.verdict}`;
}

export function routingAvailable(dir, { env = process.env, now = Date.now() } = {}) {
  const context = launchContext(dir);
  if (context.mode !== 'automatic' || !context.config.router?.policy) throw new Error('automatic routing is not enabled');
  const activation = readActivation(context.main, { env, now });
  if (!activation) throw new Error('routing activation is missing or expired');
  return { context, activation };
}

export function recommendation(dir, task, { env = process.env, now = Date.now() } = {}) {
  const { context, activation } = routingAvailable(dir, { env, now });
  const input = dispatchPreviewInput(task, { cwd: dir, env, now,
    permission: autonomy(dir, { env }).yolo ? 'unrestricted-write' : 'workspace-write' });
  const decision = route(input.request, { ...input.ctx, rows: new Map(Object.entries(input.ctx.rows)) });
  if (!decision.choice) throw new Error(decision.reasons[0]?.detail ?? 'recommendation unavailable');
  const { harness, model, effort } = decision.choice;
  const gates = activationGates(context.main, harness, activation, { now });
  const gaps = gateGaps(gates, { surface: harness, now });
  if (gaps.length) {
    const label = harnessLabels[harness] ?? harness;
    const reasons = [], details = [];
    for (const gate of gaps) {
      const record = gates[gate], reason = gateReason(gate, record, harness, now);
      reasons.push(reason);
      details.push(record?.evidence ? `${reason}. ${record.evidence}` : reason);
    }
    const error = new Error(`Automatic recommendation unavailable for ${label} / ${model} (${effort ?? 'default'}) — ${details.join(' | ')}`);
    error.chooserLabel = `unavailable: ${label} ${reasons.join(', ')}`;
    throw error;
  }
  return [model, effort].filter(Boolean).join(' · ');
}

export function deepseekPreview() {
  const p = profileById('pro-high');
  return `DeepSeek (via Codex), headless
Launches profile ${p.id}: ${p.model} · ${p.effort} inside Codex's dedicated DeepSeek worker home.
Never touches the operator's ~/.codex. Bypasses Router selection, keeps activation, build, gates and paid-budget checks.
Needs current automatic activation, qualified Codex, a DeepSeek worker home/catalogue, DEEPSEEK_API_KEY and a provider-enforced allowance.
Setup: orbit router provider-home --provider deepseek; orbit router activate --policy orbit-best-guess-v1 --settings <file>.
Alternative: orbit dispatch <id> --headless --provider codex --profile flash-low.
Inspect with orbit dispatch status, orbit router report and TOKENS.`;
}

const GEMINI_CHOOSER_ORDER = ['neon-sub-xhigh', 'neon-xhigh', 'neon-sub-high', 'neon-high', 'carbon-sub-medium', 'carbon-medium'];

export function selectGeminiProfile(dir, { env = process.env, now = Date.now() } = {}) {
  for (const id of GEMINI_CHOOSER_ORDER) {
    try {
      pinnedProfileReady({ dir, provider: 'antigravity', profile: id, env, now });
      return { profile: profileById(id), reason: null };
    } catch { /* try next */ }
  }
  const fallback = profileById('carbon-medium');
  try {
    pinnedProfileReady({ dir, provider: 'antigravity', profile: fallback.id, env, now });
    return { profile: fallback, reason: null };
  } catch (e) {
    return { profile: fallback, reason: e.message };
  }
}

export function geminiPreview(reason, p = profileById('carbon-medium')) {
  const modeNote = p.provider === 'google-sub' ? 'in the dedicated Google subscription worker home' : 'in the dedicated Google worker home';
  return `Gemini (via Antigravity), headless
Pinned profile ${p.id}: ${p.model} · ${p.effort}
${reason ? `Unavailable: ${singleLine(reason)}` : `Ready to run one unattended turn ${modeNote}.`}`;
}

function findGeminiRun(main, selector, { env = process.env, dispatchDir = null } = {}) {
  if (selector && typeof selector === 'object') return selector;
  const root = dispatchDir ?? join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'dispatch');
  if (!existsSync(root)) return null;
  if (typeof selector === 'string' && selector.endsWith('.json') && existsSync(selector)) {
    try { return JSON.parse(readFileSync(selector, 'utf8')); } catch { return null; }
  }
  const direct = selector ? join(root, String(selector), 'run.json') : null;
  if (direct && existsSync(direct)) {
    try { return JSON.parse(readFileSync(direct, 'utf8')); } catch { return null; }
  }
  const runs = [];
  for (const name of readdirSync(root)) {
    const file = join(root, name, 'run.json');
    if (!existsSync(file)) continue;
    try {
      const r = JSON.parse(readFileSync(file, 'utf8'));
      if ((r.provider === 'antigravity' || r.launched?.harness === 'antigravity')
        && (!selector || r.id === selector || r.task === selector || (r.worktree && existsSync(r.worktree) && existsSync(selector) && realpathSync(r.worktree) === realpathSync(selector)))) {
        runs.push(r);
      }
    } catch { /* ignore unreadable run.json */ }
  }
  return runs.sort((a, b) => String(b.started ?? '').localeCompare(String(a.started ?? '')))[0] ?? null;
}

/**
 * Pure, read-only resume plan for a recorded Gemini headless run (T-MWXIVW7VC0S2).
 * Uses the run's dedicated Google worker HOME (`google-sub` or `google`), never the operator's own HOME,
 * and omits `--dangerously-skip-permissions` for interactive resume.
 */
export function geminiResumePlan(dir, runOrId, { env = process.env, now = Date.now(), dispatchDir = null } = {}) {
  const ctx = launchContext(dir);
  const run = findGeminiRun(ctx.main, runOrId, { env, dispatchDir });
  if (!run || (run.provider !== 'antigravity' && run.launched?.harness !== 'antigravity')) {
    return { ok: false, code: 'no_run', session: null, worktree: null, workerHome: null, provider: null, authMode: null, identity: null, reason: 'no recorded Gemini run found to resume' };
  }
  const provider = run.launched?.model_provider ?? (run.route?.authMode === 'subscription' ? 'google-sub' : 'google');
  const authMode = provider === 'google-sub' ? 'subscription' : 'api-key';
  const identity = authMode === 'subscription' ? 'Google subscription worker home (google-sub)' : 'Google API-key worker home (google)';
  const activation = readActivation(ctx.main, { env, now });
  const workerHome = run.route?.workerHome ?? activation?.homes?.[provider] ?? null;
  const session = typeof run.session === 'string' && HARNESSES.antigravity.session_id.test(run.session) ? run.session : null;
  const worktree = typeof run.worktree === 'string' && run.worktree ? run.worktree : null;
  const base = { session, worktree, workerHome, provider, authMode, identity };
  if (!session) return { ...base, ok: false, code: 'missing_session', reason: 'recorded Gemini run has no conversation id to resume' };
  if (!worktree || !existsSync(worktree) || !statSync(worktree).isDirectory()) {
    return { ...base, ok: false, code: 'missing_worktree', reason: `recorded worktree ${worktree ?? 'none'} does not exist` };
  }
  const homeProblem = workerHomeProblem(workerHome, env.HOME);
  if (homeProblem) return { ...base, ok: false, code: 'unavailable_home', reason: homeProblem };
  const cfgProblem = settingsProblem(workerHome, authMode);
  if (cfgProblem) return { ...base, ok: false, code: 'unavailable_identity', reason: cfgProblem };
  if (authMode === 'api-key' && !providerKey('google', { env, main: ctx.main, presenceOnly: true })) {
    return { ...base, ok: false, code: 'unavailable_identity', reason: 'GEMINI_API_KEY missing for the Google worker home' };
  }
  return { ...base, ok: true, code: null, reason: null, command: ['agy', '--resume', session] };
}

/** Pure human-readable preview for resuming a recorded Gemini run in an interactive agy tab. */
export function geminiResumePreview(plan) {
  const lines = [
    'Resume Gemini (via Antigravity), interactive tab',
    `Conversation: ${plan?.session ?? 'none'}`,
    `Worktree: ${plan?.worktree ?? 'none'}`,
    `Identity: ${plan?.identity ? `${plan.identity}${plan.workerHome ? ` (${plan.workerHome})` : ''}` : 'unavailable'}`,
  ];
  if (plan?.ok) lines.push('Ready to open an interactive agy tab (omitting --dangerously-skip-permissions).');
  else lines.push(`Unavailable: ${singleLine(plan?.reason ?? 'cannot resume Gemini run')}`);
  return lines.join('\n');
}

if (isMain(import.meta.url)) {
  const [dir, task, mode, arg] = process.argv.slice(2);
  if (mode === '--deepseek-preview') console.log(deepseekPreview());
  else if (mode === '--gemini-resume-preview') {
    console.log(geminiResumePreview(geminiResumePlan(dir, arg || task)));
  } else if (mode === '--gemini-resume-plan') {
    const plan = geminiResumePlan(dir, arg || task);
    if (!plan.ok) {
      console.error(`resume: ${singleLine(plan.reason)}`);
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify(plan));
    }
  } else if (mode === '--gemini-preview') {
    const targetId = arg || 'carbon-medium';
    const p = profileById(targetId);
    let reason = null;
    try { pinnedProfileReady({ dir, provider: 'antigravity', profile: targetId }); }
    catch (e) { reason = e.message; }
    console.log(geminiPreview(reason, p ?? { id: targetId, model: targetId, effort: 'unknown', provider: 'google' }));
  } else if (mode === '--gemini-profile') {
    const { profile } = selectGeminiProfile(dir);
    console.log(profile.id);
  } else if (mode === '--gemini-profiles') {
    const ordered = ['carbon-medium', ...GEMINI_PROFILES.filter(id => id !== 'carbon-medium')];
    for (const id of ordered) {
      const p = profileById(id);
      const auth = p.provider === 'google-sub' ? 'subscription' : 'api-key';
      console.log(`${id}\t${id}  (${p.model} · ${p.effort} · ${auth})`);
    }
  } else if (mode === '--read' || mode === '--check') {
    try {
      if (mode === '--check') routingAvailable(dir);
      else console.log(recommendation(dir, task));
    } catch (e) {
      if (e.chooserLabel) console.log(singleLine(e.chooserLabel).slice(0, 160));
      console.error(`router: ${singleLine(e.message)}`);
      process.exitCode = 1;
    }
  } else {
    // Bound the entire input read, including adopter commands and process scans.
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), dir, task, '--read'],
      { encoding: 'utf8', timeout: 5000, killSignal: 'SIGKILL', detached: true, maxBuffer: 128 * 1024 });
    if (r.error && r.pid) { try { process.kill(-r.pid, 'SIGKILL'); } catch { /* already stopped */ } }
    // A completed --read can supply a label on refusal too. Discard partial output on timeout.
    const label = r.status === null ? '' : r.stdout.trim();
    if (r.status !== 0 && r.stderr) process.stderr.write(r.stderr);
    console.log(singleLine(label || 'recommendation unavailable').slice(0, 160));
  }
}
