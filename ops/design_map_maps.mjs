#!/usr/bin/env node
// The project map served beside the design map (docs/DESIGN-MAP.md, Serving the project map). `orbit design-map`
// enters here: `search --map project|design|all` runs one ordinary search per map and fuses the labelled rows;
// `refresh` keeps the project map current (ops/design_map_refresh.mjs); every other command goes to ops/design_map.mjs.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { expandHome, loadProject } from '../plugin/lib/config.mjs';
import { readMap, main, parseSearchArgs } from './design_map.mjs';
import { cliQueryLog, cliSearchProject, collectQuerySpool } from './design_map_log.mjs';
import { cliSearchRow, searchRowText } from '../lib/design-map-search-row.mjs';

const MAPS = ['design', 'project', 'all'];
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const clean = value => String(value).replace(/[\r\n\t]+/g, ' ');

// Rows from several maps, each labelled with its map. One reranker's scores compare across maps, so when every
// row has one from the same reranker (a list's optional `reranker`) the union sorts by score; otherwise ranks
// interleave, since BM25 and fused scores are per corpus and a Jev Noul is not a cross-encoder logit.
export function fuseMapHits(lists, max = 20) {
  const rows = lists.flatMap(({ label, hits }) => hits.map((e, i) => ({ ...e, map: label, rank: i + 1 })));
  const oneReranker = new Set(lists.map(l => l.reranker ?? null)).size <= 1;
  if (lists.length > 1) rows.sort(oneReranker && rows.every(r => typeof r.rerank_score === 'number')
    ? (a, b) => b.rerank_score - a.rerank_score || order(a.code, b.code)
    : (a, b) => a.rank - b.rank || order(a.map, b.map) || order(a.code, b.code));
  return rows.slice(0, max).map(({ rank, ...e }) => e);
}

// The maps `--map` names: the configured project map (projectMap.dir) beside the design map. A project map that is
// unconfigured or unreadable leaves `all` on the design map alone, with one diagnostic; `project` alone refuses.
export function selectMaps(label, design, projectDir, warn = message => console.error(message)) {
  if (label === 'design') return [design];
  let reason = projectDir ? null : 'no project map configured (projectMap.dir)', project = null;
  if (!reason) {
    const map = readMap(projectDir);
    if (map.faults.length) reason = `project map unreadable: ${clean(map.faults[0])}`; else project = { label: 'project', dir: projectDir, map };
  }
  if (project) return label === 'project' ? [project] : [design, project];
  if (label === 'project') throw new Error(reason);
  warn(`design-map: ${reason}; searching the design map alone`);
  return [design];
}

/** `--map <value>` and the argument list without it; null when absent. A missing value is an error. */
export function mapFlag(argv) {
  const at = argv.indexOf('--map');
  if (at === -1) return { label: null, rest: argv };
  const value = argv[at + 1];
  if (value === undefined || value.startsWith('--')) throw new Error('unknown option or missing value: --map');
  if (argv.indexOf('--map', at + 1) !== -1) throw new Error('duplicate option --map');
  return { label: value, rest: [...argv.slice(0, at), ...argv.slice(at + 2)] };
}

/** The host's step after a seedling exits: its sandboxed searches' rows reach the project's log. */
export function collectLogMain(args, { env = process.env } = {}) {
  try {
    const { values } = parseArgs({ args, options: { main: { type: 'string' }, ideas: { type: 'string' } } });
    const project = loadProject(values.main), log = project.designMap?.log;
    if (!log) return 0;
    const rows = collectQuerySpool(log, [project.designMap.dir, project.projectMap?.dir].filter(Boolean), values.ideas || env.ORBIT_IDEAS || project.ideas);
    if (rows) console.log(`design-map: collected ${rows} query row${rows === 1 ? '' : 's'}`);
    return 0;
  } catch (error) { console.error(`design-map: ${clean(error.message)}`); return 1; }
}

export async function mapsMain(argv, { env = process.env } = {}) {
  if (argv[0] === 'library-sections') return import('./design_map_library_sections.mjs').then(m => m.librarySectionsMain(argv.slice(1)));
  if (argv[0] === 'check-pr') return import('./design_map_check_pr.mjs').then(m => m.checkPrMain(argv.slice(1)));
  const started=performance.now();let record;
  let flag;
  try { flag = mapFlag(argv); } catch (error) { console.error(`design-map: ${clean(error.message)}`); return 1; }
  if (argv[0] === 'collect-log') return collectLogMain(argv.slice(1), { env });
  if (argv[0] === 'refresh') return import('./design_map_refresh.mjs').then(m => m.refreshMain(argv.slice(1), { env }));
  if (argv[0] !== 'search' || flag.label === null) return import('./design_map.mjs').then(m => m.main(argv));
  try {
    const { label, rest } = flag, args = rest.slice(1);
    if (!MAPS.includes(label)) throw new Error('--map must be design, project or all');
    const at = args.indexOf('--dir');
    if (at !== -1 && label !== 'design') throw new Error('--dir names one map; drop --dir to read the configured maps, or use --map design');
    const parameters=parseSearchArgs(rest),limit=parameters.max;
    const project = cliSearchProject(at !== -1);
    const designDir = at === -1 ? project.designMap.dir : resolve(expandHome(args[at + 1] ?? ''));
    const passthrough = at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)];
    record=cliQueryLog(project?.designMap.log,[designDir,project?.designMap.dir,project?.projectMap?.dir].filter(Boolean),
      {...parameters,map:label},{started,env,ideas:project?.ideas});
    const maps = selectMaps(label, { label: 'design', dir: designDir }, project?.projectMap?.dir);
    const lists = [],traces=[],rankings={};
    for (const m of maps) {
      let one;
      const status=await main(['search',...passthrough,'--dir',m.dir],{onSearch:result=>{one=result;}});
      if (status !== 0) { record?.([],one?.error??'search failed');return status; }
      rankings[m.label]=one.rankings?.design??null;
      lists.push({ label: m.label, hits: one.hits, reranker: rankings[m.label]?.reranker ?? null });
      traces.push({label:m.label,hits:one.top10});
    }
    record?.(fuseMapHits(traces,10),undefined,rankings);
    // Each ordinary search validated --max; fuse to the same limit they applied.
    const hits = fuseMapHits(lists, limit).map(cliSearchRow);
    console.log(args.includes('--json')
      ? JSON.stringify(hits, null, 2)
      : hits.map(searchRowText).join('\n'));
    return 0;
  } catch (error) { record?.([],error);console.error(`design-map: ${clean(error.message)}`); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) Promise.resolve(mapsMain(process.argv.slice(2))).then(code => { process.exitCode = code; });
