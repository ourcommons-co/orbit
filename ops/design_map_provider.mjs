// The default CLI providers can reuse an operator-prepared runtime without changing
// their logical cache identity. Custom configured commands retain their existing behavior.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DESIGN_MAP_EMBED, DEFAULT_DESIGN_MAP_RERANK } from '../plugin/lib/config.mjs';
import { readRuntimePolicy, runtimeManifestPath, selectConfinedModel, selectConfinedReranker } from './design_map_confined.mjs';

export const commandHash = command => createHash('sha256').update(
  command===DEFAULT_DESIGN_MAP_EMBED.command?'orbit:sentence-transformers-v1':command).digest('hex');
const quote=s=>`'${s.replaceAll("'","'\\''")}'`;
export function preparedProvider(options,{kind='embed',mapDir}={}) {
  const defaults=kind==='embed'?DEFAULT_DESIGN_MAP_EMBED:DEFAULT_DESIGN_MAP_RERANK;
  if(options.command!==defaults.command||options.launch)return options;
  const env=options.env??process.env,explicit=env.ORBIT_DESIGN_MAP_RUNTIME;
  const manifest=runtimeManifestPath(env);
  if(!explicit&&!existsSync(manifest))return options;
  const policy=readRuntimePolicy({...env,ORBIT_DESIGN_MAP_RUNTIME:manifest},mapDir);
  // A prepared e5 runtime does not retire older CLI indexes or alternative
  // rerank models. Those continue through their original configured provider.
  if(kind==='embed'&&!Object.hasOwn(policy.models??{},options.model)||kind==='rerank'&&policy.rerank?.model!==options.model)return options;
  const selected=kind==='embed'?selectConfinedModel({model:options.model,command_hash:commandHash(options.command),
    query_prefix:options.queryPrefix??'',passage_prefix:options.passagePrefix??''},policy):selectConfinedReranker(policy);
  const adapter=fileURLToPath(new URL(kind==='embed'?'./design_map_embed.py':'./design_map_rerank.py',import.meta.url));
  return {...options,command:`${quote(policy.python)} -I -B ${quote(adapter)}`,model:selected.model};
}
