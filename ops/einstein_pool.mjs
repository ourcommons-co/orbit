// The qualification pool is Markdown, never the backlog. Reject incomplete records rather than silently
// turning malformed research into a successful no-recommendations run.
import { parse } from 'yaml';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { containedPath } from '../plugin/lib/paths.mjs';

const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const fields = ['id', 'title', 'lens', 'family', 'statement', 'hypothesis', 'test_result', 'impact', 'confidence', 'rank', 'solutions', 'verdict'];

/** PROPOSALS.md: YAML provenance, then a Problems section with a YAML list or explicit No recommendations. */
export function parseProposals(markdown) {
  const front = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!front) throw new Error('PROPOSALS.md requires YAML run metadata');
  const meta = parse(front[1]);
  if (!object(meta) || !text(meta.run) || !Array.isArray(meta.lenses) || !meta.lenses.length || !meta.lenses.every(text)) throw new Error('PROPOSALS.md requires run and lenses');
  for (const name of ['Scan', 'Problems', 'Refutations', 'Socrates']) {
    if ([...markdown.matchAll(new RegExp(`^## ${name}[ \\t]*\\r?$`, 'gm'))].length !== 1) throw new Error(`PROPOSALS.md requires one ${name} section`);
  }
  const section = markdown.match(/^## Problems\s*\r?\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1];
  if (section === undefined) throw new Error('PROPOSALS.md requires a Problems section');
  let problems;
  const blocks = [...section.matchAll(/^```(?:yaml|yml)[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm)];
  if (blocks.length === 1 && !section.replace(blocks[0][0], '').trim()) problems = parse(blocks[0][1]);
  else if (!blocks.length && /^No recommendations\.?\s*$/i.test(section.trim())) problems = [];
  else throw new Error('Problems must contain a YAML list or No recommendations');
  if (!Array.isArray(problems)) throw new Error('Problems must be a list');
  const ids = new Set();
  problems = problems.map(p => {
    if (!object(p) || fields.filter(f => !['rank', 'solutions'].includes(f)).some(f => !text(p[f])) ||
      !(text(p.rank) || (Number.isFinite(p.rank) && p.rank > 0)) || !Array.isArray(p.solutions)) throw new Error('incomplete problem record');
    if ('falsifier' in p && !(
      (text(p.falsifier) && /^none — \S[\s\S]*$/.test(p.falsifier)) ||
      (object(p.falsifier) && Object.keys(p.falsifier).length === 3 && ['command', 'baseline', 'window'].every(k => text(p.falsifier[k])))
    )) throw new Error(`invalid falsifier for ${p.id}`);
    if (ids.has(p.id)) throw new Error(`duplicate problem id: ${p.id}`);
    ids.add(p.id);
    for (const s of p.solutions) {
      if (!object(s) || !text(s.option) || typeof s.recommended !== 'boolean' || !text(s.executable_by_ai) ||
        !/^(yes|partly|no)\s*(?:—|–|-|:|\.|,)\s*\S.*$/is.test(s.executable_by_ai)) throw new Error(`invalid solution for ${p.id}: Executable by AI needs yes, partly or no and why`);
    }
    if (!p.solutions.length && !/solution unknown:\s*investigate|^(graduated|parked|rejected):\s*\S/i.test(p.verdict)) throw new Error(`${p.id} has no solutions or investigation verdict`);
    return { ...Object.fromEntries(fields.map(f => [f, p[f]])), ...('falsifier' in p ? { falsifier: p.falsifier } : {}), ...(text(p.qualification) ? { qualification: p.qualification } : {}) };
  });
  return { run: meta.run, lenses: meta.lenses, why: text(meta.why) ? meta.why : '', problems };
}

/** Host-owned qualifications and operator verdicts. Markdown alone grants neither. */
export function readQualifications(state) {
  const read = name => existsSync(join(state, name)) ? JSON.parse(readFileSync(join(state, name), 'utf8')) : [];
  const qualified = read('qualified.json'), verdicts = read('verdicts.json');
  if (!Array.isArray(qualified) || qualified.some(q => !object(q) || !text(q.run) || !text(q.proposal) || !text(q.task))) throw new Error('invalid Einstein qualification state');
  if (!Array.isArray(verdicts) || verdicts.some(q => !object(q) || !text(q.run) || !text(q.proposal) || !['parked', 'rejected'].includes(q.verdict) || !text(q.reason))) throw new Error('invalid Einstein verdict state');
  return { qualified, verdicts };
}

export const proposalKey = (run, proposal) => JSON.stringify([run, proposal]);
export function qualifiedKeys({ qualified, verdicts }) {
  return new Set([...qualified, ...verdicts].map(q => proposalKey(q.run, q.proposal)));
}

/** Isolate note content errors; containment and filesystem failures remain fatal. */
export function readProposalPool(root) {
  const pool = [], invalidRuns = [];
  if (!existsSync(root)) return { pool, invalidRuns };
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const note = containedPath(root, join(dir.name, 'PROPOSALS.md'));
    if (!existsSync(note)) continue; // interrupted research may have only a brief
    const markdown = readFileSync(note, 'utf8');
    let parsed;
    try {
      parsed = parseProposals(markdown);
      if (parsed.run !== dir.name) throw new Error('PROPOSALS.md names another pool run');
    } catch (e) {
      invalidRuns.push({ run: dir.name, note, reason: e.message });
      continue;
    }
    pool.push({ ...parsed, note });
  }
  return { pool, invalidRuns };
}

/** Invalid runs contribute one policy item each, never an estimate of their proposal count. */
export function proposalBackpressure(root, state) {
  const keys = qualifiedKeys(readQualifications(state));
  const { pool, invalidRuns } = readProposalPool(root);
  const open = pool.reduce((count, run) => count + run.problems.filter(p => !keys.has(proposalKey(run.run, p.id))).length, 0);
  return { open, invalid: invalidRuns.length, items: open + invalidRuns.length };
}

export function countOpenProposals(pool, state) {
  return proposalBackpressure(pool, state).items;
}
