// Program fire-time pre-flight. Later stages get structural/dependency checks, never hand-out drops.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProgramFile, landedText } from './program-check.mjs';
import { resolveProgramGrant, superviseProgramDryRun } from './program.mjs';
import { gather, judge, formatVerdict, mainCheckout, yoloVerdict } from './ready.mjs';
import { chainConfig } from './plan-check.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';

export async function readyProgram(file, { root = mainCheckout(), gatherPlan = gather, dryRun = superviseProgramDryRun,
  grantResolver = resolveProgramGrant, yoloOf = m => autonomy(m), ...options } = {}) {
  const verdict = { block: [], drop: [], warn: [] }, facts = { plans: [] };
  const block = (code, detail) => verdict.block.push({ code, detail });
  try { facts.program = await checkProgramFile(file, { root, ...options }); }
  catch (e) { facts.program = { ok: false, errors: [e.message] }; }
  if (!facts.program.ok) {
    block('program-invalid', facts.program.errors.join('; '));
    return { ...verdict, facts };
  }
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  try { landedText(root, rel, options.base); }
  catch (e) { block('program-not-landed', e.message); }
  const program = facts.program.program, config = chainConfig(root), yolo = yoloOf(root);
  // checkProgramFile already plan-checks every lane and verifies the complete dependency ordering.
  // Only the first stage is handed out now. Later consumers are still blocked on earlier stages.
  for (const [lane, plan] of program.stages[0].lanes.entries()) {
    const f = await gatherPlan({ main: root, planPath: plan.plan, runId: `${program.program}-${program.stages[0].id}-${lane}-1`,
      standing: config.standingGrant ? path.join(root, config.standingGrant.file) : null, ...options });
    facts.plans.push(f);
    const v = yoloVerdict(judge(f), f, yolo);
    if (v.limit) v.block.push({ ...v.limit, detail: `the plan exceeds the project's limits: ${v.limit.detail}` });
    for (const kind of ['block', 'drop', 'warn']) verdict[kind].push(...v[kind].map(item => ({ ...item, plan: plan.plan })));
  }
  try { const grant = grantResolver(rel, { root, base: options.base, program }); facts.grant = { file: grant.file, sha256: grant.sha256, source: grant.source }; }
  catch (e) { block('authorisation-missing', e.message); }
  try {
    const result = await dryRun(rel, { root });
    facts.dryRun = { ran: true, ok: result.code === 0, detail: [result.reason, result.detail].filter(Boolean).join(': ') };
  } catch (e) { facts.dryRun = { ran: true, ok: false, detail: e.message }; }
  if (!facts.dryRun.ok) block('dry-run-failed', facts.dryRun.detail);
  return { ...verdict, facts };
}

export async function main(args, { out = process.stdout, err = process.stderr, ...options } = {}) {
  const [file, ...flags] = args;
  if (!file || file.startsWith('--') || flags.some(f => f !== '--json') || flags.length > 1) {
    err.write('usage: orbit chain program ready <program file> [--json]\n'); return 2;
  }
  try {
    const verdict = await readyProgram(file, options);
    out.write(flags.includes('--json') ? `${JSON.stringify(verdict)}\n` : `${formatVerdict(verdict, { planPath: file, runId: 'program' })}\n`);
    return verdict.block.length ? 1 : 0;
  } catch (e) { err.write(`${e.message}\n`); return 1; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
