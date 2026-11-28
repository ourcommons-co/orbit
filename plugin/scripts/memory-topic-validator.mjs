// Capture-time topic checks. Existing topics are only read for advisory similarity warnings;
// index lint and consolidation keep their existing row rules.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { installedCopies } from '../lib/installed.mjs';
import { containedPath } from '../lib/paths.mjs';

let parser;
export function parseFrontMatter(text) {
  if (!parser) {
    try { parser = createRequire(import.meta.url)('yaml').parse; }
    catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') throw e;
      // Claude's marketplace caches plugin/ alone. install.sh provisions dependencies
      // in the recorded Orbit checkout, so resolve from there when outside the checkout.
      for (const copy of installedCopies()) {
        try { parser = createRequire(join(copy, 'package.json'))('yaml').parse; break; }
        catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; }
      }
      if (!parser) throw new Error('YAML parser unavailable in the Orbit checkout');
    }
  }
  return parser(text, { maxAliasCount: 100, logLevel: 'error' });
}

function readTopic(dir, file) {
  const text = readFileSync(containedPath(dir, file), 'utf8');
  return parseTopic(text);
}

function parseTopic(text) {
  const front = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!front) throw new Error('topic requires YAML front matter');
  const data = parseFrontMatter(front[1]);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('topic front matter must be a mapping');
  return data;
}

const nonblank = value => typeof value === 'string' && value.trim().length > 0;
const normalise = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Levenshtein distance, allowing at most 20% of the longer normalised field.
// Strip the shared prefix/suffix first and stop when a row already exceeds the bound.
export function matchesClosely(left, right) {
  if (!nonblank(left) || !nonblank(right)) return false;
  let a = Array.from(normalise(left));
  let b = Array.from(normalise(right));
  if (!a.length || !b.length) return false;
  const max = Math.floor(Math.max(a.length, b.length) / 5);
  if (Math.abs(a.length - b.length) > max) return false;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  a = a.slice(start); b = b.slice(start);
  while (a.length && b.length && a.at(-1) === b.at(-1)) { a.pop(); b.pop(); }
  if (!a.length || !b.length) return Math.max(a.length, b.length) <= max;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, current[j]);
    }
    if (best > max) return false;
    previous = current;
  }
  return previous[b.length] <= max;
}

export function validateTopic({ dir, file, text }) {
  let topic;
  try { topic = text === undefined ? readTopic(dir, file) : parseTopic(text); }
  catch (e) { return { ok: false, errors: [`${file}: invalid front matter: ${e.message}`], warnings: [] }; }
  const errors = [];
  for (const [key, value] of [['name', topic.name], ['description', topic.description], ['metadata.type', topic.metadata?.type]]) {
    if (!nonblank(value)) errors.push(`${file}: ${key} must be a nonblank string in front matter`);
  }
  if (typeof topic.description === 'string' && Buffer.byteLength(topic.description, 'utf8') > 200) {
    errors.push(`${file}: description exceeds 200 bytes (UTF-8)`);
  }
  if (errors.length) return { ok: false, errors, warnings: [] };

  const warnings = [];
  for (const other of readdirSync(dir).sort()) {
    if (other === file || !other.endsWith('.md') || /^MEMORY(?:\.|$)/i.test(other)) continue;
    let existing;
    try {
      if (!statSync(containedPath(dir, other)).isFile()) continue;
      existing = readTopic(dir, other);
    } catch { continue; } // Legacy or unreadable topics must not block an otherwise valid capture.
    const fields = ['name', 'description'].filter(key => matchesClosely(topic[key], existing[key]));
    if (fields.length) warnings.push(`${file}: similar ${fields.join(' and ')} in existing topic ${other}; consider updating that topic`);
  }
  return { ok: true, errors: [], warnings };
}
