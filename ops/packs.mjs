// Knowledge packs (packs/<workflow>.md; docs/PACKS.md): parse one and lint the set. Pure over its inputs, except
// lintPackDir, which reads a checkout. Delivering a pack to a session is lib/pack-delivery.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { PINNED_MAX_BYTES, pinnedLines } from '../lib/pack-delivery.mjs';

export const PACK_DIR = 'packs';
export const PACK_MAX_BYTES = 12_000;
export const PACK_SECTIONS = Object.freeze(['Pinned', 'Guidance']);
const RULE = /^- (R-[0-9a-z]{4}) (?:\(source: ([^)\s]+)\) )?(\S.*)$/;

/** The packs a set of task kinds needs: land, and implement-<kind> for each. */
export const requiredPacks = (kinds) => ['land', ...kinds.map((kind) => `implement-${kind}`)];

/** { sections: { <name>: [{ id, source, text }] }, errors }: each section found, and each line that is not a rule. */
export function parsePack(text) {
  const sections = {};
  const errors = [];
  let rules = null;
  for (const line of text.split('\n')) {
    const heading = /^## (.*)$/.exec(line);
    if (heading) {
      const name = heading[1];
      if (!PACK_SECTIONS.includes(name)) errors.push(`unknown section "## ${name}"`);
      else if (Object.hasOwn(sections, name)) errors.push(`duplicate section "## ${name}"`);
      else sections[name] = [];
      rules = PACK_SECTIONS.includes(name) ? sections[name] : null;
      continue;
    }
    if (!rules || !line.trim()) continue;
    const rule = line.match(RULE);
    if (rule) rules.push({ id: rule[1], source: rule[2] ?? null, text: rule[3] });
    else errors.push(`not a rule bullet with an R-id: ${line.slice(0, 60)}`);
  }
  for (const name of PACK_SECTIONS) if (!Object.hasOwn(sections, name)) errors.push(`missing section "## ${name}"`);
  return { sections, errors };
}

/**
 * The lines of a source file a Pinned bullet can equal. In a module, each string literal, its escapes decoded; a
 * template literal keeps its ${...} as written. In Markdown, each front-matter `text:` value and each list item or
 * paragraph without its marker, a wrapped one counting as one line, joined with one space.
 */
export function sourceLines(path, text) {
  const lines = new Set();
  if (extname(path) === '.mjs') {
    for (const line of text.split('\n')) {
      for (const [, , literal] of line.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
        lines.add(literal.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)));
      }
    }
    return lines;
  }
  let block = null;
  const flush = () => { if (block !== null) lines.add(block); block = null; };
  for (const line of text.split('\n')) {
    const value = /^\s+text: (.+)$/.exec(line);
    if (value) lines.add(value[1]);
    const item = /^(?:- |\d+\. )(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (item) { flush(); block = item[1]; }
    else block = block === null ? line.trim() : `${block} ${line.trim()}`;
  }
  flush();
  return lines;
}

/**
 * Every problem in a set of packs, as `<pack>: <problem>`. `packs` maps a pack's name to its text; `readSource` gives
 * a named source's text, or null when it cannot be read. Ids are unique across the set, so a rule can be counted and
 * replaced by its id alone. Only Pinned is compared with its source: Guidance may be reworded.
 */
export function lintPacks(packs, readSource) {
  const errors = [];
  const seen = new Map();
  for (const [name, text] of Object.entries(packs)) {
    const bytes = Buffer.byteLength(text);
    if (bytes >= PACK_MAX_BYTES) errors.push(`${name}: ${bytes} bytes, not under ${PACK_MAX_BYTES}`);
    // Dispatch delivers the implement packs, whose Pinned a session start re-injects whole (lib/pack-delivery.mjs).
    const pinned = Buffer.byteLength(pinnedLines(text).join('\n'));
    if (name.startsWith('implement-') && pinned > PINNED_MAX_BYTES) errors.push(`${name}: Pinned is ${pinned} bytes, over the ${PINNED_MAX_BYTES} a session start injects`);
    const pack = parsePack(text);
    errors.push(...pack.errors.map((error) => `${name}: ${error}`));
    for (const rule of Object.values(pack.sections).flat()) {
      if (seen.has(rule.id)) errors.push(`${name}: duplicate id ${rule.id} (also in ${seen.get(rule.id)})`);
      else seen.set(rule.id, name);
    }
    for (const rule of pack.sections.Pinned ?? []) {
      if (!rule.source) continue;
      const source = readSource(rule.source);
      if (source === null) errors.push(`${name}: ${rule.id} names ${rule.source}, which cannot be read`);
      else if (!sourceLines(rule.source, source).has(rule.text)) errors.push(`${name}: ${rule.id} is not byte-equal to any line of ${rule.source}`);
    }
  }
  return errors;
}

/** Lint a checkout's packs/: the required set is present, and lintPacks over every pack there. */
export function lintPackDir(root, kinds) {
  const dir = join(root, PACK_DIR);
  const names = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith('.md')).map((file) => file.replace(/\.md$/, '')) : [];
  const packs = Object.fromEntries(names.sort().map((name) => [name, readFileSync(join(dir, `${name}.md`), 'utf8')]));
  const readSource = (path) => {
    try { return readFileSync(join(root, path), 'utf8'); } catch { return null; }
  };
  const missing = requiredPacks(kinds).filter((name) => !names.includes(name)).map((name) => `${name}: missing ${PACK_DIR}/${name}.md`);
  return [...missing, ...lintPacks(packs, readSource)];
}
