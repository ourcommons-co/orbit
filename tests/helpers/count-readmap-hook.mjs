// Registered with `node --import`: rewrites ops/design_map.mjs as it loads so that every readMap call appends
// {dir, ms, parses} to the JSONL file named by DISPATCH_BENCH_PASSES, `parses` being the YAML `parse` calls that read
// made. In-thread hooks (module.registerHooks) share the process, so the count is exact and nothing on disk changes;
// a missing marker fails loudly. Shared by tests/helpers/dispatch-brief-benchmark.mjs, the `one project read per
// brief` test and the `entries file:` tests.
import { registerHooks } from 'node:module';

const marker = 'export function readMap(dir,{record=true}={}) {', yaml = "import { parse } from 'yaml';";
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (!url.endsWith('/ops/design_map.mjs')) return result;
    const source = String(result.source);
    if (!source.includes(marker) || !source.includes(yaml)) throw new Error('count-readmap-hook: readMap or yaml marker not found');
    return { ...result, source: source.replace(yaml, `import { parse as parseCounted } from 'yaml';
let yamlParses=0;const parse=(...args)=>{yamlParses++;return parseCounted(...args);};`).replace(marker, `export function readMap(dir,options) {
  const started=performance.now(),parses=yamlParses;
  try { return readMapCounted(dir,options); }
  finally { process.getBuiltinModule('node:fs').appendFileSync(process.env.DISPATCH_BENCH_PASSES, JSON.stringify({dir, ms: performance.now()-started, parses: yamlParses-parses})+'\\n'); }
}
function readMapCounted(dir,{record=true}={}) {`) };
  },
});
