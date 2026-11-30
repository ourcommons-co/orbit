// A deterministic listening copy. The caller retains the original visible Markdown.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pronounce, pronunciationEntries } from '../plugin/lib/pronunciation.mjs';
const defaults = pronunciationEntries(new URL('../templates/aristotle/pronunciation.json', import.meta.url));
const taskPattern = /\b[A-Z]{1,4}-[A-Z0-9]{12}\b/g;

/** Resolve a bounded set through the adopted project's CLI, never through a hard-coded backlog. */
export function taskTitles(text, project, { env = process.env } = {}) {
  const titles = {};
  if (!project.backlog?.cli) return titles;
  for (const id of [...new Set(text.match(taskPattern) ?? [])].slice(0, 32)) {
    const result = spawnSync(join(project.main, project.backlog.cli), ['show', id, '--json'], {
      // The response includes the whole task body, not just its short spoken title.
      cwd: project.main, env, encoding: 'utf8', timeout: 2000, maxBuffer: 1 << 24,
    });
    if (result.status !== 0) continue;
    try {
      const row = JSON.parse(result.stdout);
      if (row.ok && row.data?.id === id && typeof row.data.title === 'string' && row.data.title.length <= 512) titles[id] = row.data.title;
    } catch { /* Unavailable titles remain explicit in the listening copy. */ }
  }
  return titles;
}
function cells(line) {
  let row = line.trim().replace(/^\|/, '').replace(/\|$/, ''), cell = '', out = [], code = false;
  for (let i = 0; i < row.length; i++) {
    if (row[i] === '\\' && row[i + 1] === '|') { cell += '|'; i++; }
    else if (row[i] === '`') { code = !code; cell += row[i]; }
    else if (row[i] === '|' && !code) { out.push(cell.trim()); cell = ''; }
    else cell += row[i];
  }
  out.push(cell.trim());
  return out;
}
// Balanced delimiters keep a URL's parentheses out of the spoken label.
function closing(text, start, open, close) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') { i++; continue; }
    if (text[i] === open) depth++;
    if (text[i] === close && --depth === 0) return i;
  }
  return -1;
}
function linkLabels(text, references) {
  let out = '';
  for (let i = 0; i < text.length;) {
    const start = text[i] === '!' && text[i + 1] === '[' ? i + 1 : i;
    if (text[start] === '[') {
      const end = closing(text, start, '[', ']');
      if (end !== -1) {
        const label = text.slice(start + 1, end);
        if (text[end + 1] === '(') {
          const destinationEnd = closing(text, end + 1, '(', ')');
          if (destinationEnd !== -1) { out += label; i = destinationEnd + 1; continue; }
        } else if (text[end + 1] === '[') {
          const refEnd = closing(text, end + 1, '[', ']');
          const ref = text.slice(end + 2, refEnd).trim().toLowerCase() || label.toLowerCase();
          if (refEnd !== -1 && references.has(ref)) { out += label; i = refEnd + 1; continue; }
        } else if (references.has(label.trim().toLowerCase())) { out += label; i = end + 1; continue; }
      }
    }
    out += text[i++];
  }
  return out;
}
function inline(text, { titles, paths, pronunciation, references }) {
  text = linkLabels(text, references).replace(/<https?:\/\/[^>]+>/g, '')
    .replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => a ?? b)
    .replace(/\*([^*\n]+)\*/g, '$1').replace(/(?<![\p{L}\p{N}])_([^_\n]+)_(?![\p{L}\p{N}])/gu, '$1').replace(/~~([^~]+)~~/g, '$1');
  text = text.replace(taskPattern, id => titles[id] ?? 'unresolved task identifier');
  text = pronounce(text, Object.entries(paths).map(([term, say]) => ({ term, say })));
  text = text.replace(/\b[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\b/g, 'long identifier omitted');
  text = text.replace(/(?:\.?\.?\/)?(?:[\w.-]+\/)+[\w.-]+/g, path => {
    const punctuation = path.endsWith('.') ? '.' : '';
    const name = punctuation ? path.slice(0, -1) : path;
    if (/^\d+(?:\/\d+)+$/.test(name)) return path;
    return (paths[name] ?? name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[\/_.-]+/g, ' ').trim()) + punctuation;
  });
  // Protect meaningful numbers first; omissions always have a marker so negation cannot change its object.
  text = text.replace(/\b(?:v?\d+(?:\.\d+)+|\d{4}-\d{2}-\d{2}|\d+(?:\.\d+)?\s*(?:%|bytes?\b|[KMGT]i?B\b|seconds?\b|minutes?\b|hours?\b|requests?\b|euros?\b|dollars?\b|pounds?\b|USD\b|EUR\b|AUD\b|°[CF]\b|records?\b|items?\b|rows?\b|users?\b|ms\b|kg\b|km\b)|[a-fA-F0-9]{12,}|\d{7,})(?![\p{L}\p{N}_])/gu,
    (value, offset, source) => /^(?:\d{7,}|[a-fA-F0-9]{12,})$/.test(value) && !/[\p{Sc}]/u.test(source[offset - 1] ?? '') ? 'long identifier omitted' : value);
  return pronounce(text, pronunciation).trim();
}
export function listeningText(markdown, { titles = {}, paths = {}, pronunciation = [] } = {}) {
  if (typeof markdown !== 'string' || Buffer.byteLength(markdown, 'utf8') > 65536) throw new Error('listening text exceeds 64 KiB bound');
  const merged = new Map([...defaults, ...pronunciation].map(e => [e.term, e]));
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n'), out = [];
  const references = new Set(lines.flatMap(line => { const ref = line.match(/^ {0,3}\[([^\]]+)\]:\s*\S+/); return ref ? [ref[1].trim().toLowerCase()] : []; }));
  const options = { titles, paths, pronunciation: [...merged.values()], references };
  let parents = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (/^ {0,3}\[[^\]]+\]:\s*\S+/.test(line)) continue;
    const indent = line.match(/^\s*/)[0].replaceAll('\t', '    ').length;
    const fence = line.match(parents.length ? /^\s*(`{3,}|~{3,})/ : /^\s{0,3}(`{3,}|~{3,})/);
    if (fence) {
      let count = 0;
      while (++i < lines.length && !new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`).test(lines[i])) count++;
      out.push(`code block, ${count} lines, skipped`); continue;
    }
    const item = line.match(/^(\s*)(?:(\d+)[.)]|([-+*]))\s+(.*)$/);
    const codeIndent = (parents.at(-1)?.contentColumn ?? 0) + 4;
    if (indent >= codeIndent && !item) {
      let count = 1;
      while (i + 1 < lines.length && lines[i + 1].trim() && lines[i + 1].match(/^\s*/)[0].replaceAll('\t', '    ').length >= codeIndent) { count++; i++; }
      out.push(`code block, ${count} lines, skipped`); continue;
    }
    if (line.includes('|') && i + 1 < lines.length && cells(lines[i + 1]).every(c => /^:?-{3,}:?$/.test(c))) {
      const header = cells(line), rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      i--;
      const labelled = header.every(Boolean) && new Set(header).size === header.length && rows.every(r => r.length === header.length && r[0]);
      if (!labelled) out.push(header.map(c => inline(c, options) || 'empty').join('. ') + '.');
      for (const row of rows) out.push(labelled
        ? row.map((c, n) => `${inline(header[n], options)}: ${inline(c, options) || 'empty'}.`).join(' ')
        : row.map(c => inline(c, options) || 'empty').join('. ') + '.');
      continue;
    }
    if (item) {
      const depth = item[1].length, body = inline(item[4], options);
      parents = parents.filter(p => p.depth < depth);
      out.push((parents.length ? `${parents.at(-1).body}: ` : '') + (item[2] ? `Option ${item[2]}: ` : '') + body);
      parents.push({ depth, body, contentColumn: line.length - item[4].length });
    } else {
      parents = parents.filter(p => indent >= p.contentColumn);
      if (/^\s*(?:---+|===+)\s*$/.test(line)) continue;
      out.push((parents.length ? `${parents.at(-1).body}: ` : '') + inline(line.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/\s+#+\s*$/, '').replace(/^\s*>\s?/, ''), options));
    }
  }
  return out.filter(Boolean).join('\n');
}
