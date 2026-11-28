// Read-only fallback for programs whose ignored runtime state is gone. Definitions and plans describe
// the work; the current backlog marks it; REPORT.md supplies historical accounting, never live state.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { optionalProject } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { parsePlan } from '../chain/plan-check.mjs';
import { programDir } from '../chain/program-paths.mjs';
import { programRecords } from '../chain/program-check.mjs';

export function committedPrograms(root) {
  if (!root) return new Map();
  const dir = containedPath(root, optionalProject(root)?.chain?.plans ?? 'batches');
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); }
  catch (e) { if (e.code === 'ENOENT') return new Map(); throw e; }
  const files = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const file = containedPath(programDir(entry.name, dir), 'PROGRAM.md');
      if (existsSync(file)) files.push([entry.name, file]);
    } catch { /* Unrelated or escaping directories cannot become command arguments. */ }
  }
  return new Map(files);
}

const definition = file => {
  const parsed = parsePlan(readFileSync(file, 'utf8'));
  if (parsed.error) throw new Error(`${file}: ${parsed.error}`);
  return parsed.frontMatter;
};
const money = n => `$${n.toFixed(2)}`;
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const title = v => typeof v === 'string' && v.trim();

// Keep every metric, including nested coverage, messages and stage metrics, rather than selecting
// only the three dashboard figures. Null is unknown; zero is a measured zero.
function metricLines(value, indent = '  ') {
  return Object.entries(value).flatMap(([key, v]) => {
    const label = `${indent}${key.replaceAll('_', ' ')}:`;
    if (object(v)) return [label, ...metricLines(v, `${indent}  `)];
    if (Array.isArray(v) && v.length) return [label, ...v.flatMap((item, i) => object(item)
      ? [`${indent}  ${i + 1}:`, ...metricLines(item, `${indent}    `)] : [`${indent}  ${item ?? 'unknown'}`])];
    return [`${label} ${Array.isArray(v) ? 'none' : v ?? 'unknown'}`];
  });
}

function recordedMetrics(file, id) {
  if (!existsSync(file)) return ['Recorded metrics: unavailable (REPORT.md is missing).'];
  try {
    const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    const json = /^```json\n([\s\S]*?)\n```[ \t]*$/m.exec(text)?.[1]; // safety-allow: regular-expression match, no child process
    if (!json) throw new Error('REPORT.md has no status snapshot');
    const status = JSON.parse(json);
    if (status.program !== id || !object(status.metrics) || !object(status.metrics.program)) throw new Error('REPORT.md has no matching program metrics');
    const out = [], b = status.budget, m = status.metrics.program;
    if (b && [b.settled, b.outstanding, b.remaining].every(Number.isFinite)) {
      out.push(`Recorded budget: ${money(b.settled)} settled · ${money(b.outstanding)} outstanding · ${money(b.remaining)} remaining${b.cost_unknown ? ' · some costs unknown' : ''}`);
    }
    if (Number.isFinite(m.accepted_units)) out.push([
      `Metrics: ${m.accepted_units} accepted`,
      Number.isFinite(m.cost_per_accepted_unit) ? `${money(m.cost_per_accepted_unit)} per accepted unit` : '',
      Number.isFinite(m.first_pass_share) ? `first pass ${Math.round(m.first_pass_share * 100)}% of ${m.accepted_units} accepted` : '',
    ].filter(Boolean).join(' · '));
    out.push('Recorded metrics:', ...metricLines(status.metrics));
    return out;
  } catch (e) { return [`Recorded metrics: unavailable (${e.message}).`]; }
}

export async function committedDetail(root, id, file, options = {}) {
  const program = definition(file);
  if (program.program !== id || !title(program.title) || !Array.isArray(program.stages)) throw new Error('invalid committed program definition');
  const records = new Map((options.records ?? await programRecords(root)).map(r => [r.id, r]));
  const out = [`Program ${id}: ${program.title}`, ...(title(program.outcome) ? [`Outcome: ${program.outcome}`] : []),
    'from the committed record · checklist uses current backlog task status', ''];
  for (const stage of program.stages) {
    out.push(`Stage ${stage.id}: ${stage.title}`, ...(title(stage.outcome) ? [`  Outcome: ${stage.outcome}`] : []));
    for (const [lane, plan] of stage.lanes.entries()) {
      const snapshot = definition(containedPath(root, plan.plan));
      if (!Array.isArray(snapshot.units)) throw new Error(`${plan.plan}: no plan units`);
      out.push(`  lane ${lane} · ${plan.plan}`);
      for (const [i, unit] of snapshot.units.entries()) {
        const tasks = unit.scope?.tasks ?? [];
        const statuses = tasks.map(id => records.get(id)?.status ?? 'unknown');
        const mark = !tasks.length || statuses.includes('unknown') ? '?' : statuses.every(s => s === 'DONE') ? '✓'
          : statuses.includes('BLOCKED') ? '!' : '·';
        const labels = tasks.map((id, n) => `${id}${title(records.get(id)?.title) ? `: ${records.get(id).title}` : ''} [${statuses[n]}]`);
        out.push(`    ${mark} ${i + 1} ${unit.id}${unit.title ? `: ${unit.title}` : ''} · ${labels.join(', ') || 'no fixed task scope [unknown]'}`);
      }
    }
  }
  const report = containedPath(path.dirname(file), 'REPORT.md');
  out.push('', ...recordedMetrics(report, id), `Record: ${path.relative(root, file)}`, `Report: ${path.relative(root, report)}`);
  return out.join('\n');
}
