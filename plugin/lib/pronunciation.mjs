// Project-local pronunciation is data, never regex or executable configuration.
import { readFileSync, statSync } from 'node:fs';
import { containedPath } from './paths.mjs';

export function pronunciationEntries(file) {
  if (statSync(file).size > 65536) throw new Error('pronunciation file exceeds 64 KiB');
  const value = JSON.parse(readFileSync(file, 'utf8'));
  if (!value || value.version !== 1 || !Array.isArray(value.entries) || value.entries.length > 256
    || Object.keys(value).some(k => !['version', 'entries'].includes(k))) throw new Error('expected {version:1,entries:[{term,say}]} (at most 256 entries)');
  const seen = new Set();
  for (const entry of value.entries) {
    if (!entry || Object.keys(entry).some(k => !['term', 'say'].includes(k))
      || !['term', 'say'].every(k => typeof entry[k] === 'string' && entry[k].trim() && entry[k].length <= 256 && !/[\x00-\x1f]/.test(entry[k]))
      || seen.has(entry.term)) throw new Error('entries need unique nonempty literal term and say strings, at most 256 characters');
    seen.add(entry.term);
  }
  return value.entries;
}
export function projectPronunciation(root, value = '.orbit/pronunciation.json') {
  try {
    const pronunciationFile = containedPath(root, value);
    let project = [];
    try { project = pronunciationEntries(pronunciationFile); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return { pronunciationFile, entries: project };
  } catch (error) { throw new Error(`speech.pronunciationFile: ${error.message}; use a project-local JSON file with version 1 and literal term/say entries`); }
}
export function pronounce(text, entries = []) {
  const sorted = [...entries].sort((a, b) => b.term.length - a.term.length);
  const token = c => c !== undefined && /[\p{L}\p{N}_]/u.test(c);
  let out = '';
  for (let i = 0; i < text.length;) {
    const match = sorted.find(e => text.startsWith(e.term, i) && !token(text[i - 1]) && !token(text[i + e.term.length]));
    if (match) { out += match.say; i += match.term.length; }
    else { out += text[i]; i++; }
  }
  return out;
}
