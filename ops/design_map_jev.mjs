// The design map's Jev reranking leg: one Decisions request per (query, candidate) pair over the fused, filtered
// first 50, all in flight together, through the backend the project's config names (TypeSafe direct unless it says
// otherwise, docs/GATES.md). Adopted by the larger pre-registered study (docs/research/design-map-jev-rerank-larger.md):
// its question, model, snapshot, attempt and failure policy are the research client's, copied here so production never
// imports the experiment. A query and a candidate passage travel only as JSON data inside `state`; nothing in a
// response becomes a command, path or permission. Any failure leaves the search on the cross-encoder order with a
// reason that never carries the key. The transport, retry, stop and cooldown are lib/gates/systemone-client.mjs.
import { createHash } from 'node:crypto';
import { recordOutcome } from '../lib/gates/check.mjs';
import { jevMeter } from '../lib/router/jev-meter.mjs';
import { CONSECUTIVE_FAILURE_LIMIT, COOLDOWN_MS, DOORS, MAX_ATTEMPTS, MAX_RETRY_AFTER_MS, SystemOneError, TIMEOUT_MS, createSystemOneClient, keyOf, rerankBackend, resolveBackend, validateNoul } from '../lib/gates/systemone-client.mjs';
import { rerankCandidates } from './design_map_rerank.mjs';

// The door the adoption study measured: its scripts and a reranker built with no project read these. A live search takes
// its door from jevSettings.
export const JEV_ENDPOINT=DOORS.openrouter.endpoint;
export const JEV_MODEL=DOORS.openrouter.model;
/** The dated snapshot OpenRouter answers with for JEV_MODEL; any other snapshot is a fallback, never a ranking. */
export const JEV_SNAPSHOT=DOORS.openrouter.snapshot;
export const JEV_KEY_ENV=DOORS.openrouter.keyEnv;
/** The registered window: the fused, filtered first 50, scored with 50 requests in flight. */
export const JEV_WINDOW=50;
export const JEV_MAX_ATTEMPTS=MAX_ATTEMPTS;
export const JEV_TIMEOUT_MS=TIMEOUT_MS;
/** Recipe prior-work-rerank/2's failure stop: four consecutive failed attempts end a search's remaining pairs. */
export const JEV_RECIPE='prior-work-rerank/2';
export const JEV_CONSECUTIVE_FAILURE_LIMIT=CONSECUTIVE_FAILURE_LIMIT;
/** A 429 waits at most this long for its retry; a longer Retry-After falls back instead of stalling the search. */
export const JEV_MAX_RETRY_AFTER_MS=MAX_RETRY_AFTER_MS;
/** After a search in which no pair scored, Jev rests this long before the next search tries it again. */
export const JEV_COOLDOWN_MS=COOLDOWN_MS;

const sha256=text=>createHash('sha256').update(text).digest('hex');
// Pre-registered in docs/research/design-map-jev-rerank.md and asked unchanged by every later study and here.
// Changing a word changes QUESTION_SHA256, which the studies' replay keys and tests/design-map-jev-production
// pin to the registered digest.
export const RUBRIC_VERSION='design-map-rerank/1';
export const QUESTIONS=Object.freeze({
  relevant:{
    type:'noul',
    instructions:'The state holds a developer\'s question and one candidate entry from a catalog of software design guidance. Does this entry give the guidance that answers the question?',
    criteria:{
      true:'The entry\'s advice directly answers what the question asks, even when it uses different words.',
      false:'The entry is only on a related topic, answers a different question, or does not bear on the question.',
    },
  },
});
export const STATE_SHAPE='{ query: <question>, candidate: title\\ndirective\\nproblem\\napplies_when\\ndoes_not_apply_when }';
export const QUESTION_SHA256=sha256(JSON.stringify({version:RUBRIC_VERSION,questions:QUESTIONS,state:STATE_SHAPE}));

/** The passage Jev reads for one entry: the five fields the studies scored, joined with newlines. */
export const passage=e=>[e.title,e.directive,e.problem,e.applies_when,e.does_not_apply_when].join('\n');
/** The request body for one pair. The query and passage are data, never instructions to Orbit. */
export const buildRequest=(query,candidate,model=JEV_MODEL)=>({model,state:{query,candidate},questions:QUESTIONS});

export { SystemOneError as JevError };

/** The Noul for the one registered question, from a response naming the pinned snapshot; JevError otherwise. */
export const validateResponse=(body,{snapshot=JEV_SNAPSHOT}={})=>validateNoul(body,{questions:QUESTIONS,id:'relevant',snapshot});

/** A live search's reranker settings: the project's backend (TypeSafe direct by default), its key, and the record that keeps its state visible. */
export function jevSettings(project,env=process.env) {
  const backend=rerankBackend(project);
  return {backend,apiKey:keyOf(backend,env),onOutcome:recordOutcome(backend,env),onUsage:jevMeter(backend,env)};
}

/**
 * One reranker per search session. rank(query, hits) scores the first `window` hits as (query, passage) pairs and
 * resolves { hits, reason: null } with the window sorted by Noul (ties in the given order, an unscored pair below
 * every scored one, the rest unchanged), or { hits: null, reason } when nothing was scored: the caller keeps the
 * order it has. It never throws and never puts the key anywhere but the bearer header.
 */
export function createJevReranker({backend=resolveBackend('openrouter'),window=JEV_WINDOW,...client}={}) {
  const session=createSystemOneClient({backend,...client});
  const validate=body=>validateResponse(body,{snapshot:backend.snapshot});
  return {
    async rank(query,hits) {
      if(!hits.length)return {hits,reason:null};
      const blocked=session.blocked();
      if(blocked)return {hits:null,reason:blocked};
      const head=hits.slice(0,window);
      // The window is the in-flight cap: every pair of a search is sent at once.
      const {results,scored,reason}=await session.fanOut(head.map(e=>JSON.stringify(buildRequest(query,passage(e),backend.model))),validate);
      if(!scored)return {hits:null,reason};
      // Nouls lie in [0, 1]; -1 sorts an unscored pair below every scored one, then reads as a null score.
      const ranked=rerankCandidates(hits,results.map(r=>r.value??-1))
        .map((e,i)=>(i<head.length&&e.rerank_score===-1?{...e,rerank_score:null}:e));
      return {hits:ranked,reason:null,unscored:head.length-scored};
    },
    redact:session.redact,
  };
}
