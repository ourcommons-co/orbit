// Optional map pointer for briefs, with directive snippets reserved for study treatment exposure.
import { lstatSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DEFAULT_DESIGN_MAP_EMBED, loadProject } from '../plugin/lib/config.mjs';
import { DOMAINS, embeddingPrefixes, mapHash, readMap, renderDirectives } from '../ops/design_map.mjs';
import { commandHash } from '../ops/design_map_embeddings.mjs';
import { routeDomains, taskDomains } from './design-map-routing.mjs';
import { MAP_UI, uiScope } from './ui-design.mjs';
export { taskDomains } from './design-map-routing.mjs';

const chars = value => Array.from(value).length;

// A freshness hint, not a search health check: never read binary vectors or start a model at dispatch.
// Search validates vector contents when the agent actually uses the pointer. `design-map swap` applies the same test.
export function currentEmbeddings(dir, map, embed) {
  try {
    const file = join(dir, 'index-embeddings.json'), stat = lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) return false;
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    const settings = { ...DEFAULT_DESIGN_MAP_EMBED, ...embed };
    // The prefixes search will apply: explicit configuration wins, else the model's own (e5 needs `query: `).
    const prefixes = embeddingPrefixes(settings.model);
    const expected = [settings.queryPrefix ?? prefixes.queryPrefix, settings.passagePrefix ?? prefixes.passagePrefix];
    if (![1, 2].includes(saved?.version) || saved.hash !== mapHash(map.files) ||
        saved.model !== settings.model || saved.command_hash !== commandHash(settings.command) ||
        !Number.isSafeInteger(saved.dimension) || saved.dimension < 1 ||
        !Array.isArray(saved.codes) || saved.codes.length !== map.entries.length ||
        saved.codes.some((code, i) => code !== map.entries[i].code) ||
        [saved.query_prefix, saved.passage_prefix].some((prefix, i) => (prefix === undefined ? '' : prefix) !== expected[i])) return false;
    if (saved.version === 2) {
      const vectors = lstatSync(join(dir, 'index-vectors.f32'));
      const length = saved.codes.length * saved.dimension * 4;
      return vectors.isFile() && !vectors.isSymbolicLink() && Number.isSafeInteger(length) &&
        length > 0 && saved.byte_length === length && vectors.size === length &&
        typeof saved.checksum === 'string' && /^[a-f0-9]{64}$/.test(saved.checksum);
    }
    return Array.isArray(saved.vectors) && saved.vectors.length === saved.codes.length;
  } catch { return false; }
}

/** Remove repeatable --domain arguments without shifting optional positional arguments. */
export function domainArgs(argv) {
  const args = [], domains = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== '--domain') { args.push(argv[i]); continue; }
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('--domain needs a value');
    domains.push(argv[++i]);
  }
  return { args, domains: [...new Set(domains)] };
}

const clean = message => String(message).replace(/[\r\n\t]+/g, ' ');
// A readable map folder: index.json as a regular file (the built map, as `hash` and `embed` leave it) and valid entries.
const readBuiltMap = dir => {
  const index = lstatSync(join(dir, 'index.json'));
  if (!index.isFile() || index.isSymbolicLink()) throw new Error('index.json must be a regular unlinked file');
  const map = readMap(dir);
  if (map.faults.length) throw new Error(map.faults[0]);
  return map;
};
/**
 * Whether dir holds a built map, judged by its index alone. A seedling's launch asks this to decide on the server:
 * reading the entries takes seconds, the brief reads them anyway, and a map that fails there reports through the tools.
 */
export function hasBuiltMap(dir) {
  try { return lstatSync(join(dir, 'index.json')).isFile(); } catch { return false; }
}
// The project map beside the design map (docs/DESIGN-MAP.md, Serving the project map). Unconfigured is silent;
// configured but unreadable logs once and leaves the pointer on the design map alone.
function projectMap(p, log) {
  const dir = p?.projectMap?.dir;
  if (!dir) return null;
  try { return { dir, map: readBuiltMap(dir) }; } catch (error) {
    log(`design-map brief: project map unavailable: ${clean(error.message)}`);
    return null;
  }
}

// The pointer and the project-map read it made, so a caller that wraps the pointer need not read the map again.
// Each map is read once per brief; the read trusts a current validation record for the generality scan.
function pointer(p, { domains = [], task, flow, log, explicitDir = false, snippet = false, first = 'design' }) {
  const dir = p?.designMap?.dir;
  if (!dir) throw new Error('no map configured');
  const map = readBuiltMap(dir);
  const selected = [...new Set([...(snippet ? [] : taskDomains({ ...task, flow }, p.designMap.routing)), ...domains])];
  if (selected.some(d => !DOMAINS.includes(d))) throw new Error('unknown domain');
  // A study snapshot is not the configured map, so its search names the folder (ops/design_map_study.mjs).
  const where = explicitDir ? ` --dir ${/^[A-Za-z0-9_@%+=:,./-]+$/.test(dir) ? dir : `'${dir.replace(/'/g, `'\\''`)}'`}` : '';
  const second = explicitDir ? null : projectMap(p, log);
  // Hybrid is advertised only when every named map can serve it, so the pointed-at command runs without a fallback warning.
  const hybrid = currentEmbeddings(dir, map, p.designMap.embed) && (!second || currentEmbeddings(second.dir, second.map, p.designMap.embed)) ? ' --hybrid --rerank' : '';
  const tool = snippet ? '' : second ? ' MCP: design-map search (source project|design|all, when registered).' : ' MCP: design-map search (when registered).';
  const maps = !second ? `Design map: ${dir}` : first === 'project' ? `Project map: ${second.dir}; design map: ${dir}` : `Design map: ${dir}; project map: ${second.dir}`;
  const session = p.designMap.log ? ` Use ORBIT_DESIGN_MAP_SESSION=${randomUUID()} for every CLI search in this session.` : '';
  let result = `${maps}; search: orbit design-map search${where}${second ? ' --map all' : ''}${hybrid} <terms>.${tool}${session}\n`;
  if (!snippet && selected.length) result = `${result.trimEnd()} Routed domains: ${selected.join(', ')}.\n`;
  if (chars(result) > 1200) throw new Error('map pointer exceeds the 1,200-character budget');
  if (snippet) for (const domain of selected) result += renderDirectives(map.entries, { domain, max: map.entries.length, budget: 1200 - chars(result) });
  return { text: result, project: second };
}

/**
 * One-line pointer; explicit study snippets share its 1,200-code-point budget, including newlines.
 * `first: 'project'` names the project map before the design map (investigating and planning briefs).
 */
export function designMapBrief(project, { log = message => console.error(message), ...options } = {}) {
  try {
    const p = typeof project === 'string' ? loadProject(project) : project;
    return pointer(p, { ...options, log }).text;
  } catch (error) {
    log(`design-map brief: ${clean(error.message)}`);
    return '';
  }
}

/** Pure procedure text shared by ordinary task briefs and the study's frozen consultation exposure. */
export function consultationSteps({ task = {}, domains = [], required = true, ui = false,
  projectSearch = 'orbit design-map search --map project', designSearch = 'orbit design-map search',
  projectUnavailable = 'the project map is unavailable; record `none found (project map): unavailable` and continue with the design map.' } = {}) {
  const when = task.kind === 'bugfix'
    ? 'after reproducing and stating the root-cause hypothesis, before the fix'
    : 'before writing the approach';
  return [
    `1. **Consult the design map ${when}.** ${required ? 'Consultation is required for this routed class.' : 'This consultation is optional; for docs, use it only when stating design rationale. Record `not applicable` by default.'}`,
    projectSearch
      ? `2. **Project map first:** run one or two queries for decisions and incidents on the files or area touched: \`${projectSearch} "why was X chosen over Y"\` or \`"what broke when X changed"\`.`
      : `2. **Project map first:** ${projectUnavailable}`,
    `   **Design domains second:** ${domains.length ? `Routed domains: ${domains.join(', ')}.` : 'No required domains; choose a relevant domain only if consulting.'} Run one query per routed domain from the hypothesis or approach, phrased as an expected directive ("Prefer X over Y when Z"): \`${designSearch} --domain <domain> "<query>"\`.`,
    // UI knowledge sits in every domain (docs/research/design-map-ui-spec-coverage.md), so a UI-scoped task also
    // queries across them; the named entries are the research's starting points, to inspect and not to prescribe.
    ...(ui ? [`   **UI, across domains:** UI entries sit in every domain, so also run one query without --domain from the concrete problem plus topic terms: \`${designSearch} "<problem> ${MAP_UI.query}"\`. Start from ${MAP_UI.entries.map(([code, note]) => `${code} (${note})`).join('; ')}: entries to inspect, not prescriptions, and the mockup exception there is not permission to waive accessibility requirements. Narrow a second query only when the first is noisy.`] : []),
    '3. **Read only fitting results:** at most two gets per domain and four in all across both maps, only where `applies_when` fits. Use MCP `get` with the result\'s source, or read the returned entry path when MCP is unavailable; the same limits apply.',
    '4. **Stop:** if nothing fits, record `none found` with the queries and move on; do not search again with rephrased queries. An unavailable map is recorded as unavailable, never as a successful search.',
    '',
    'In the PR body, add a `## Design map` record (also for optional consultation). Paste it unfenced, as plain Markdown: the ``` lines',
    'around the example below only mark it as an example, and a record inside a fence is a code block the lint cannot read.',
    'The section holds nothing but the `Domains`, `Queries` and verdict lines; put any remark under another heading.',
    '```text',
    '## Design map',
    `Domains: ${domains.join(', ') || 'none required'}`,
    'Queries: "<project query>"; "<domain query>"',
    '- <CODE>: applied: <where, one line>',
    '- <CODE>: not applicable: <why, one line>',
    '- none found (<domain>): "<query>"',
    '- none found (project map): "<query>"',
    '```',
    'Keep only the verdict lines that describe what happened. Where a domain or the project map had nothing that fit, say so with `none found (<domain>)` or `none found (project map)`, never with the domain name or `none` in place of a code. With no query to name, write `Queries: not applicable`; `not applicable` needs no invented query or code.',
    '',
    'Check the record before the body is published, on `gh pr create` and on every later body edit (`gh pr edit`): write the whole PR body to a file, run `orbit design-map check-pr --body-file <file> --format-only`, fix what it reports in the file, and publish with `--body-file <file>` only once it passes. A body with a bad record fails CI and costs a run; the check runs offline and costs nothing.',
  ].join('\n');
}

/** No entry injection: validate the ordinary pointer once, then render the routed procedure after the tests. */
export function designMapConsultation(project, { task = {}, log = message => console.error(message) } = {}) {
  try {
    const p = typeof project === 'string' ? loadProject(project) : project;
    const { text, project: second } = pointer(p, { task, log }), head = text.trimEnd();
    if (!head) return '';
    // The pointer's own project-map read decides the project step: a configured map it could not read has
    // already been reported once, and the agent is not asked to retry it.
    const projectSearch = second ? 'orbit design-map search --map project' : null;
    const required = routeDomains(task, p.designMap.routing).required;
    if (!required.length && !task.kind) return head;
    return [`## Design map (a ${task.kind || task.type || 'task'})`, head, '',
      consultationSteps({ task, domains: taskDomains(task, p.designMap.routing), required: required.length > 0, projectSearch, ui: uiScope({ task, config: p.uiDesign }).ui })].join('\n');
  } catch (error) { log(`design-map brief: ${clean(error.message)}`); return ''; }
}
