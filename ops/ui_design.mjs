#!/usr/bin/env node
// ui_design.mjs: `orbit ui-design`, the command line over lib/ui-design.mjs (docs/UI-DESIGN.md).
//
//   orbit ui-design preflight [--provider claude|codex] [--task-json J | --topic T] [--json]
//       each tool's state for a UI-scoped session: refero-skill, refero-mcp, claude-design. With --task-json or
//       --topic the scope is judged first and a session that is not UI-scoped probes nothing (exit 0). Exit 0 when
//       every tool is usable, 1 when one is not (auth-required, unavailable, error).
//   orbit ui-design scope (--task-json J | --topic T) [--json]      exit 0 when UI-scoped, 1 when not
//   orbit ui-design handoff init --task <id> [--title T] [--input kind:ref]... [--dir D] [--worktree W]
//   orbit ui-design handoff select --task <id> --artifact A --revision R --export <file> [--dir D] [--worktree W]
//   orbit ui-design handoff check --task <id> [--dir D] [--worktree W] [--json]
//       exit 0 for selected or pending, 1 for drift or missing
//   orbit ui-design brief --flow task|brainstorm [--provider p] [--task-json J] [--topic T]   the brief section
//   orbit ui-design smoke [--check <file>]      the operator smoke protocol, or a record checked (exit 1 on problems)
//
// The worktree defaults to the current folder; the handoff folder to the project's uiDesign.handoffs (design/handoffs).
// Usage errors exit 2. Nothing here reads or prints a token.
import { isMain } from '../lib/is-main.mjs';
import { readFileSync } from 'node:fs';
import { optionalProject } from '../plugin/lib/config.mjs';
import { checkHandoff, initHandoff, preflight, redact, renderPreflight, selectArtifact, smokeProtocol, uiDesignBrief, uiScope, validateSmoke } from '../lib/ui-design.mjs';

const USAGE = `usage: orbit ui-design preflight [--provider claude|codex] [--task-json J | --topic T] [--json]
       orbit ui-design scope (--task-json J | --topic T) [--json]
       orbit ui-design handoff init|select|check --task <id> [--dir D] [--worktree W] [--json] ...
       orbit ui-design brief --flow task|brainstorm [--provider p] [--task-json J] [--topic T]
       orbit ui-design smoke [--check <file>]`;

function parse(argv) {
  const opts = { inputs: [] }, pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json' || a === '--ui') { opts[a.slice(2)] = true; continue; }
    if (a.startsWith('--')) {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      if (a === '--input') opts.inputs.push(v); else opts[a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
      continue;
    }
    pos.push(a);
  }
  return { opts, pos };
}

function taskOf(opts) {
  if (!opts.taskJson) return null;
  const t = JSON.parse(opts.taskJson);
  if (!t || typeof t !== 'object') throw new Error('--task-json must be a task object');
  return t;
}

const project = (from) => { try { return optionalProject(from); } catch { return null; } };

function main(argv) {
  const [cmd, ...rest] = argv;
  const { opts, pos } = parse(rest);
  const cwd = process.cwd();
  const p = project(cwd);
  const config = p?.uiDesign;
  const provider = opts.provider ?? 'claude';
  if (!['claude', 'codex'].includes(provider)) { console.error(`orbit ui-design: --provider must be claude or codex, not ${provider}`); return 2; }

  if (cmd === 'preflight') {
    const explicit = opts.taskJson !== undefined || opts.topic !== undefined;
    const scope = uiScope({ task: taskOf(opts), topic: opts.topic ?? null, flag: !explicit || opts.ui === true, config });
    if (!scope.ui) {
      const out = { ui: false, by: null, provider, tools: {}, pending: [], ready: true, skipped: 'not UI-scoped: no tool was probed' };
      process.stdout.write(opts.json ? `${JSON.stringify(out)}\n` : `UI design preflight (${provider}): not UI-scoped, nothing probed\n`);
      return 0;
    }
    const report = { ...preflight({ provider }), by: scope.by };
    process.stdout.write(opts.json ? `${JSON.stringify(report)}\n` : renderPreflight(report));
    return report.ready ? 0 : 1;
  }
  if (cmd === 'scope') {
    if (opts.taskJson === undefined && opts.topic === undefined) { console.error(USAGE); return 2; }
    const scope = uiScope({ task: taskOf(opts), topic: opts.topic ?? null, config });
    process.stdout.write(opts.json ? `${JSON.stringify(scope)}\n` : `${scope.ui ? `UI-scoped (${scope.by})` : 'not UI-scoped'}\n`);
    return scope.ui ? 0 : 1;
  }
  if (cmd === 'handoff') {
    const [verb] = pos;
    if (!['init', 'select', 'check'].includes(verb) || !opts.task) { console.error(USAGE); return 2; }
    const where = { worktree: opts.worktree ?? cwd, dir: opts.dir ?? config?.handoffs, id: opts.task };
    if (where.dir === undefined) delete where.dir;
    if (verb === 'init') {
      const inputs = opts.inputs.map((s) => { const i = s.indexOf(':'); return i > 0 ? { kind: s.slice(0, i), ref: s.slice(i + 1) } : { kind: 'ref', ref: s }; });
      const r = initHandoff({ ...where, title: opts.title ?? '', inputs });
      process.stdout.write(`${r.file}\n`);
      return 0;
    }
    if (verb === 'select') {
      if (!opts.artifact || !opts.revision || !opts.export) { console.error(USAGE); return 2; }
      const r = selectArtifact({ ...where, artifact: opts.artifact, revision: opts.revision, export: opts.export });
      process.stdout.write(opts.json ? `${JSON.stringify(r)}\n` : `selected ${r.selected.export} (${r.selected.sha256.slice(0, 12)}…) as ${r.selected.artifact} ${r.selected.revision} in ${r.file}\n`);
      return 0;
    }
    const r = checkHandoff(where);
    process.stdout.write(opts.json ? `${JSON.stringify(r)}\n` : `${r.state}: ${r.file}${r.selected ? ` (${r.selected.artifact} ${r.selected.revision}, ${r.selected.export})` : ''}${r.drift ? `\n${r.drift}` : ''}\n`);
    return r.state === 'selected' || r.state === 'pending' ? 0 : 1;
  }
  if (cmd === 'brief') {
    const flow = opts.flow ?? 'task';
    if (!['task', 'brainstorm'].includes(flow)) { console.error(USAGE); return 2; }
    const task = taskOf(opts);
    const scope = uiScope({ task, topic: opts.topic ?? null, flag: opts.ui === true || (!task && opts.topic === undefined), config });
    process.stdout.write(scope.ui ? `${uiDesignBrief({ flow, provider, task, topic: opts.topic ?? null, handoffs: config?.handoffs, by: scope.by })}\n` : '');
    return 0;
  }
  if (cmd === 'smoke') {
    if (!opts.check) { process.stdout.write(`${smokeProtocol()}\n`); return 0; }
    let record;
    try { record = JSON.parse(readFileSync(opts.check, 'utf8')); } catch (e) { console.error(`orbit ui-design smoke: cannot read ${opts.check}: ${redact(e.message)}`); return 1; }
    const v = validateSmoke(record);
    const counts = Object.entries(v.summary).map(([k, n]) => `${k}: ${n}`).join(', ') || 'no results';
    process.stdout.write(`${v.ok ? 'ok' : 'problems'}: ${counts}\n${v.problems.map((p) => `- ${p}`).join('\n')}${v.problems.length ? '\n' : ''}`);
    return v.ok ? 0 : 1;
  }
  console.error(USAGE);
  return 2;
}

if (isMain(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { console.error(`orbit ui-design: ${redact(e.message)}`); process.exitCode = 1; }
}
