// Cross-encoder scores only reorder a fused prefix; the original scores remain inspectable.
import { reason } from '../lib/child-reason.mjs';
import { spawnSync } from 'node:child_process';
import { embeddingText } from './design_map_embeddings.mjs';
import { createResidentEmbedder } from './design_map_resident.mjs';
import { preparedProvider } from './design_map_provider.mjs';

export function validateScores(scores,count) {
  if(!Array.isArray(scores)||scores.length!==count||!scores.every(Number.isFinite))throw new Error('rerank scores must be one finite number per candidate');
  return scores;
}
export function rerankCandidates(hits,scores) {
  if(!Array.isArray(scores)||scores.length>hits.length)throw new Error('rerank scores exceed candidates');
  validateScores(scores,scores.length);
  return hits.slice(0,scores.length).map((entry,i)=>({...entry,rerank_score:scores[i]}))
    .sort((a,b)=>b.rerank_score-a.rerank_score).concat(hits.slice(scores.length));
}
export function rerankRequest(query,hits,{model,k=50}) {
  if(!Number.isSafeInteger(k)||k<1)throw new Error('rerank k must be a positive integer');
  return {model,query,texts:hits.slice(0,k).map(embeddingText)};
}
export function scoreCandidates(request,options) {
  const {command,cwd,env,model,timeout=60_000}=preparedProvider({...options,model:request.model},{kind:'rerank',mapDir:options.mapDir});
  if(typeof command!=='string'||!command.trim()||command.includes('\0'))throw new Error('rerank command required');
  const result=spawnSync(command,{shell:true,cwd,env,input:JSON.stringify({...request,model})+'\n',encoding:'utf8',timeout,maxBuffer:1024*1024}); // safety-allow: operator-configured scorer; query and entry text travel only through stdin.
  if(result.error||result.status!==0)throw new Error(`rerank command failed: ${reason({ ...result, stdout: '' })}`);
  let scores;
  try {scores=JSON.parse(result.stdout).scores;}catch {throw new Error('rerank command must emit a JSON object with scores');}
  return validateScores(scores,request.texts.length);
}
export function createReranker(options) {
  let failed=false;
  return {rank(query,hits) {
    if(failed||!hits.length)return hits;
    try {
      const request=rerankRequest(query,hits,options);
      return rerankCandidates(hits,scoreCandidates(request,options));
    }catch(error) {
      failed=true;(options.warn??console.error)(`design-map: ${String(error.message).replace(/[\r\n\t]+/g,' ')}; using fused order`);
      return hits;
    }
  }};
}
// Uses the same caller-owned child lifecycle and JSON-lines transport as embeddings.
export function createResidentReranker(options) {
  options=preparedProvider(options,{kind:'rerank',mapDir:options.mapDir});
  const worker=createResidentEmbedder({...options,encodeRequest:request=>request,
    decodeResponse:(row,request)=>validateScores(row.scores,request.texts.length)});
  return {
    async rank(query,hits) {
      if(!hits.length)return hits;
      return rerankCandidates(hits,await worker.embed(rerankRequest(query,hits,options)));
    },
    close:()=>worker.close(),
  };
}
