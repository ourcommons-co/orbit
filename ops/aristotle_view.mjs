// Read-only Ops snapshot; the builder caches previewText's pure projection outside the project.
// node ops/aristotle_view.mjs preview --main <checkout> [--width N]
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { loadProject } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { parseAreas } from './aristotle_brief.mjs';
import { wrap } from './markdown_view.mjs';
import { paint } from './style.mjs';

const NOTE = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/;
const clean = value => stripVTControlCharacters(String(value)).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
const missing = (read, fallback) => {
  try { return read(); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
};

/** Only profile text and note names are needed: no host state, note bodies, git or writes. */
export function readAristotleSnapshot(ideas) {
  const dir = containedPath(ideas, 'aristotle');
  const profile = missing(() => readFileSync(containedPath(dir, 'PROFILE.md'), 'utf8'), null);
  const notes = [dir, containedPath(dir, 'notes')].flatMap(folder =>
    missing(() => readdirSync(folder, { withFileTypes: true }), [])
      .filter(entry => entry.isFile() && NOTE.test(entry.name)).map(entry => entry.name));
  return { profile, notes };
}

// Count top-level list entries, not wrapped text, nested evidence, fences or an explicit empty marker.
function countItems(profile, heading) {
  let active = false, fence = '', count = 0, indent = null;
  for (const line of profile.split('\n')) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]; // safety-allow: regular-expression match
    if (marker) { if (!fence) fence = marker; else if (marker[0] === fence[0] && marker.length >= fence.length) fence = ''; continue; }
    if (fence) continue;
    const title = /^##\s+(.+?)\s*#*\s*$/.exec(line)?.[1]; // safety-allow: regular-expression match
    if (title) { active = title === heading; continue; }
    if (!active) continue;
    const item = /^( *)(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s*)?(.*\S)\s*$/.exec(line); // safety-allow: regular-expression match
    if (!item) continue;
    const depth = item[1].length;
    if (indent === null || depth < indent) { indent = depth; count = 0; }
    if (depth === indent && !/^(?:none(?: yet)?|no (?:items|entries)(?: yet)?|n\/a|—|-)\.?$/i.test(item[2])) count++;
  }
  return count;
}

/** Pure projection of the persisted record. Live staleness is checked by the launcher, not this view. */
export function buildAristotleView({ profile = null, notes = [] } = {}) {
  return {
    baseline: profile !== null,
    areas: profile === null ? [] : parseAreas(profile),
    newest: notes.filter(name => NOTE.test(name)).sort().at(-1)?.slice(0, 10) ?? null,
    counts: Object.fromEntries(['Unrecorded decisions', 'Taught since last quiz', 'Stale'].map(name =>
      [name, profile === null ? 0 : countItems(profile, name)])),
  };
}

export function previewText(view, { width = 80 } = {}) {
  width = Math.max(20, Number.isFinite(width) ? Math.floor(width) : 80);
  const out = [paint('1', 'ARISTOTLE'), ''];
  const add = text => out.push(...wrap(clean(text), width));
  if (!view.baseline) {
    add('No baseline exists yet. The first session is the baseline quiz.');
  } else {
    out.push(paint('1', 'Areas'));
    if (!view.areas.length) add('No valid areas recorded yet.');
    for (const area of view.areas) add(`${area.area} · ${area.level} · checked ${area.checked}`);
    out.push('');
    add(`Unrecorded decisions: ${view.counts['Unrecorded decisions']}`);
    add(`Taught since last quiz: ${view.counts['Taught since last quiz']}`);
    add(`Stale areas: ${view.counts.Stale}`);
    add('Counts are from the saved profile; the session checks for newly stale areas.');
  }
  out.push('');
  add(`Newest session note: ${view.newest ?? 'none yet'}`);
  out.push('');
  add('Enter to choose Claude or Codex and open a teaching session in a new tab.');
  return out.join('\n');
}

export function main(argv, env = process.env) {
  if (argv.shift() !== 'preview') throw new Error('usage: aristotle_view.mjs preview --main <checkout> [--width N]');
  let main, width = 80;
  while (argv.length) {
    const arg = argv.shift();
    if (arg === '--main' && argv[0]) main = resolve(argv.shift());
    else if (arg === '--width' && /^\d+$/.test(argv[0])) width = Number(argv.shift());
    else throw new Error(`unknown or incomplete option: ${arg}`);
  }
  if (!main) throw new Error('--main is required');
  const ideas = env.ORBIT_IDEAS || loadProject(main).ideas;
  console.log(previewText(buildAristotleView(readAristotleSnapshot(ideas)), { width }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (e) { console.error(`aristotle preview: ${e.message}`); process.exitCode = 2; }
}
