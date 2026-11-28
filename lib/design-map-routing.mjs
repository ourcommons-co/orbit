// Stage 1 routing from docs/research/design-map-consultation.md. These are search hints, not a consultation gate.
import { DOMAINS } from '../plugin/lib/design-map-domains.mjs';

const DEFAULT_ROUTING = {
  'kind:bugfix': { required: ['testing-and-verification','code-design-and-refactoring','reliability-and-operations'], onTag: ['concurrency','data-and-storage','security'] },
  'kind:refactor': { required: ['code-design-and-refactoring','architecture-and-boundaries','testing-and-verification'], onTag: ['performance'] },
  'kind:feature': { required: ['architecture-and-boundaries','interfaces-and-apis','testing-and-verification'], onTag: ['process-and-delivery','security'] },
  'kind:hook': { required: ['reliability-and-operations','security','ai-engineering-and-agents'], onTag: [] },
  'kind:ops-view': { required: ['interfaces-and-apis'], onTag: ['performance'] },
  'kind:docs': { required: [], onTag: ['process-and-delivery'] },
  'type:DB': { required: ['data-and-storage','performance','distributed-coordination'], onTag: ['concurrency'] },
  'type:RS': { required: [], onTag: DOMAINS },
  'flow:brainstorm': { required: ['architecture-and-boundaries','interfaces-and-apis','process-and-delivery'], onTag: DOMAINS },
  'flow:mint': { required: ['process-and-delivery','architecture-and-boundaries'], onTag: DOMAINS },
  'flow:program': { required: ['process-and-delivery','architecture-and-boundaries'], onTag: DOMAINS },
  'flow:einstein': { required: [], onTag: DOMAINS },
};
const unique = values => [...new Set(values)];

/** Required and optional topic/scope domains, merging all matches in kind, type, flow order.
 * Config replaces each whole key; omitted lists in an override are empty. Inputs are validated by config.mjs.
 */
export function routeDomains({ kind, type, flow } = {}, overrides = {}) {
  const keys = [kind && `kind:${kind}`, type && `type:${String(type).toUpperCase()}`, flow && `flow:${flow}`];
  const routes = keys.filter(Boolean).map(key => Object.hasOwn(overrides, key) ? overrides[key] : DEFAULT_ROUTING[key]);
  return Object.fromEntries(['required','onTag'].map(field => [field, unique(routes.flatMap(route => route?.[field] ?? []))]));
}

/** Explicit canonical tags can add scope beyond the default suggestions; never guess domains from filenames. */
export function taskDomains(task = {}, overrides = {}) {
  const tags = Array.isArray(task.tags) ? task.tags.filter(t => typeof t === 'string').map(t => t.toLowerCase()) : [];
  return unique([...routeDomains(task, overrides).required, ...tags.filter(t => DOMAINS.includes(t))]);
}
