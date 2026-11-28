// C1 (format) and C2 (local resolution). No filesystem or study assignment reads here.
import { CODE_PATTERN } from '../ops/design_map.mjs';
import { DOMAINS } from '../plugin/lib/design-map-domains.mjs';

const PREFIX = '<!-- orbit-design-map:';
export function consultationMarker({ arm, required_domains }) {
  return `${PREFIX} ${JSON.stringify({ arm, required_domains })} -->`;
}

// Preserve line numbers, but a fenced example or commented heading cannot satisfy the record. A fenced line keeps
// what it hid as `fenced`, with the line its fence opened on, so a record pasted inside the brief's example fence
// (T-MW2ALAIIIM2N) is named as fenced rather than as absent.
function visibleLines(body) {
  let fence = null, fenceLine = 0, comment = false;
  return String(body ?? '').split(/\r?\n/).map((raw, i) => {
    // Four columns of indentation are a Markdown code block, even for a heading-shaped line.
    if (/^(?: {4}| {0,3}\t)/.test(raw) && !fence && !comment) return { text: '', line: i + 1 };
    let text = raw.trim();
    const mark = text.match(/^(`{3,}|~{3,})/);
    if (fence) {
      if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && text === mark[1]) fence = null;
      return { text: '', line: i + 1, fenced: text, fenceLine };
    }
    if (mark && !comment) { fence = mark[1]; fenceLine = i + 1; return { text: '', line: i + 1, fenced: '', fenceLine }; }
    if (!comment && text.startsWith(PREFIX)) return { text, line: i + 1 };
    // HTML comments elsewhere carry no visible record content.
    let out = '';
    while (text) {
      if (comment) {
        const end = text.indexOf('-->');
        if (end < 0) break;
        comment = false; text = text.slice(end + 3);
      } else {
        const start = text.indexOf('<!--');
        if (start < 0) { out += text; break; }
        out += text.slice(0, start); text = text.slice(start + 4); comment = true;
      }
    }
    return { text: out.trim(), line: i + 1 };
  });
}

// The record runs from its heading to the next heading of any level, a thematic break, or the body's closing
// lines: the `Lesson:` line and the generated-with footer that follow a record that is the last section (shape E).
const HEADING = /^## Design map(?:[ \t]+#+)?[ \t]*$/;
const SECTION_END = /^(?:#{1,6}(?:\s|$)|(?:-\s*){3,}$|(?:\*\s*){3,}$|(?:_\s*){3,}$|Lesson:|[^\p{L}\p{N}]*Generated with\b)/u;
const LIST_MARKER = /^(?:[-*+]|[0-9]+[.)])\s+/;
// A query in a `Queries` list: an optional label, then one or more quoted queries, straight or curly quotes.
const QUERY_LINE = /^(?:[^:"\u201c\u201d\u2018\u2019']+:\s*)?["\u201c\u2018'].*["\u201d\u2019']$/;

export function lintDesignMapRecord(body, { arm, requiredDomains = [] } = {}) {
  const errors = [], entries = [], lines = visibleLines(body);
  const markers = lines.filter(l => l.text.startsWith(PREFIX));
  if (markers.length > 1) errors.push('duplicate orbit-design-map comments');
  if (markers.length) {
    try {
      const match = markers[0].text.match(/^<!-- orbit-design-map: (.+) -->$/);
      const data = JSON.parse(match?.[1] ?? '');
      if (!data || !['A', 'B', 'excluded'].includes(data.arm) || !Array.isArray(data.required_domains) ||
          data.required_domains.some(d => !DOMAINS.includes(d)) ||
          Object.keys(data).some(k => !['arm', 'required_domains'].includes(k))) throw new Error();
      arm = data.arm; requiredDomains = data.required_domains;
    } catch { errors.push('malformed orbit-design-map comment: expected arm and canonical required_domains'); }
  }
  const required = arm === 'B' && requiredDomains.length > 0;
  const headings = lines.flatMap((l, i) => HEADING.test(l.text) ? [i] : []);
  if (headings.length > 1) errors.push('duplicate ## Design map sections');
  const fenced = line => errors.push(`line ${line}: a code fence hides the ## Design map record from the lint; remove the fence lines (the brief's example is fenced only to show it) and leave the record as plain Markdown`);
  if (!headings.length) {
    // The brief's example as it stands: the heading inside the fence, so no section is visible at all.
    const hidden = lines.find(l => l.fenced !== undefined && HEADING.test(l.fenced));
    if (hidden) fenced(hidden.fenceLine);
    else if (required) errors.push('missing required ## Design map section');
    return { ok: !errors.length, errors, entries, requiredDomains, required };
  }
  let verdicts = 0, queriesOpen = false, fenceAt = 0;
  for (const { text, line, fenceLine } of lines.slice(headings[0] + 1)) {
    if (fenceLine) { fenceAt ||= fenceLine; continue; }
    if (SECTION_END.test(text)) break;
    if (!text || text.startsWith(PREFIX)) continue;
    if (/^Domains:\s*\S/.test(text)) continue;
    // `Queries:` may carry its queries on the line or open a list of them, closed by the first verdict (shape A).
    if (/^Queries\b[^:]*:/.test(text)) { queriesOpen = true; continue; }
    const value = text.replace(LIST_MARKER, '');
    const fault = message => errors.push(`line ${line}: ${message}`);
    if (/^not applicable(?::\s*\S.*)?$/.test(value)) {
      // Optional consultation may say `not applicable`, with or without a reason (shape C).
      if (required) fault('a bare not applicable cannot satisfy a required record; give each routed domain a verdict or none found (<domain>)');
      else verdicts++;
      queriesOpen = false; continue;
    }
    if (/^none found\b/.test(value)) {
      if (/^none found \([^()]*\S[^()]*\)(?::\s*\S.*)?$/.test(value)) verdicts++;
      else fault('none found names where nothing fitted, in parentheses: none found (<map or domain>), optionally followed by : "<query>"');
      queriesOpen = false; continue;
    }
    if (queriesOpen && QUERY_LINE.test(value)) continue;
    // A verdict head is the code, with an optional source tag such as `(project)` after it (shape F).
    const head = value.match(/^(\S+?)(?:\s+\([^()]*\))?:\s*(.*)$/);
    if (head && CODE_PATTERN.test(head[1])) {
      const verdict = head[2].match(/^(applied|not applicable):\s*(.*)$/);
      if (!verdict) fault(`invalid verdict for ${head[1]}; a verdict is applied or not applicable`);
      else if (!verdict[2].trim()) fault(`${head[1]} needs an explanation after ${verdict[1]}:`);
      else { entries.push({ code: head[1], verdict: verdict[1], reason: verdict[2].trim(), line }); verdicts++; }
      queriesOpen = false; continue;
    }
    if (head && /^(applied|not applicable):/.test(head[2])) {
      const context = DOMAINS.includes(head[1]) ? head[1] : '<domain>';
      fault(`"${head[1]}" is not an entry code; a verdict is <CODE>: applied: <where> or <CODE>: not applicable: <why>, and a domain with nothing fitting is none found (${context}): "<query>"`);
      queriesOpen = false; continue;
    }
    if (QUERY_LINE.test(value)) fault('a query line belongs in the Queries list, between the Queries label and the first verdict');
    else if (queriesOpen && head) fault('a query in the Queries list is quoted: - <domain>: "<query>"');
    else fault('not a verdict; notes and remarks go under another heading, since the record holds only Domains, Queries, verdicts and none found lines');
  }
  if (fenceAt) fenced(fenceAt);
  else if (!verdicts) errors.push('## Design map has no verdict entries');
  return { ok: !errors.length, errors, entries, requiredDomains, required };
}

export function resolveDesignMapRecord(record, maps, requiredDomains = record.requiredDomains) {
  const errors = [...record.errors];
  const entries = record.entries.map(entry => {
    const matches = maps.flatMap(map => map.entries.filter(e => e.code === entry.code).map(e => ({ map: map.label, domain: e.domain })));
    if (!matches.length) errors.push(`line ${entry.line}: unknown code ${entry.code}`);
    else if (matches.length > 1) errors.push(`line ${entry.line}: ambiguous code ${entry.code} in multiple maps`);
    // Project-history searches are unfiltered; routed domains constrain design guidance only.
    else if (entry.verdict === 'applied' && matches[0].map !== 'project' && !requiredDomains.includes(matches[0].domain)) {
      errors.push(`line ${entry.line}: applied code ${entry.code} is outside required domains (${matches[0].domain})`);
    }
    return { ...entry, ...(matches.length === 1 ? matches[0] : {}) };
  });
  return { ...record, ok: !errors.length, errors, entries };
}
