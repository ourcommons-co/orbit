#!/usr/bin/env node
// Read-only help: reviewed copy plus the menu's shipped section metadata. No collection or cache writes.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sections, isSeparator, fitRow } from './menu_sections.mjs';
import { textCols, wrap, renderMarkdown } from './markdown_view.mjs';
import { roles, reset, paint, secondary } from './style.mjs';

export const glossary = JSON.parse(readFileSync(new URL('../docs/GLOSSARY.json', import.meta.url), 'utf8'));
const actionTerms = {
  __home__: 'HOME',
  __pull__: 'PULL', __worktrees__: 'WORKTREES', __brainstorm__: 'SEEDLING', __mint__: 'MINT',
  __backlog__: 'BACKLOG', __refresh__: 'REFRESH', __terminal__: 'TERMINAL', __batch__: 'PROGRAMS',
  __mq__: 'MERGE QUEUE', __memory__: 'MEMORY', __tokens__: 'TOKENS', __load__: 'LOAD', __keep_awake__: 'KEEP AWAKE',
  __unblock__: 'UNBLOCK', __einstein__: 'EINSTEIN', __stranded__: 'NOT LANDED', __yolo__: 'YOLO', __update__: 'UPDATE', __rollback__: 'UPDATE',
  __aristotle__: 'ARISTOTLE', __morse__: 'MORSE', __drain__: 'DRAIN', __diagrams__: 'DIAGRAMS',
  __for_you_mq__: 'MERGE QUEUE', __for_you_memory__: 'MEMORY', __for_you_drain__: 'DRAIN',
};

/** Semantic owner, never a dynamic agent ID or a divider masquerading as a glossary term. */
export function termForAction(id = '') {
  if (isSeparator(id)) return null;
  if (id.startsWith('__for_you_morse_')) return 'MORSE';
  if (id.startsWith('__for_you_agent_')) return 'Agent Deck';
  return actionTerms[id] ?? (glossary.terms.some(t => t.term === id) ? id : null);
}

// Footer and KEYS use the same short labels; the binding contract is tested against the real pickers.
export const backlogKeys = [
  ['enter', 'open', 'BACKLOG'], ['ctrl-o', 'resume stranded', 'NOT LANDED'], ['ctrl-f', 'fresh', 'NOT LANDED'],
  ['ctrl-u', 'unblock', 'UNBLOCK'], ['tab', 'next lens', 'BACKLOG'], ['shift-tab', 'previous lens', 'BACKLOG'],
  ['ctrl-r', 'rescan', 'BACKLOG'], ['ctrl-y', 'copy', 'BACKLOG'], ['?', 'keys & glossary', 'BACKLOG'], ['esc', 'cancel', 'BACKLOG'],
];
export const backlogKeyHints = () => backlogKeys.map(([key, action]) => `${key} ${action}`).join(',');

export function keyEntries() {
  const entries = sections.flatMap(([, label, ids]) => ids.map(id => ({
    group: 'ops', key: 'enter on row', term: termForAction(id),
    action: `${termForAction(id)} · ${label}${['__stranded__', '__update__', '__rollback__'].includes(id) ? ' when available' : ''}`,
  })));
  entries.push(...sections.map(([, label], index) => ({ group: 'ops', key: String(index + 1), term: 'Agent Deck',
    action: `Move to ${label}` })));
  entries.push(...[
    ['↑↓ / home / end', 'Move between actions', 'Agent Deck'],
    ['enter', 'HOME stays in Ops; actions run; FOR YOU agents jump to their terminal', 'Agent Deck'],
    ['u', 'Show or hide unavailable actions', 'Agent Deck'], ['a', 'Recent activity', 'Agent Deck'],
    ['y', 'Copy a FOR YOU Morse question\'s text, or the row\'s command', 'MORSE'],
    ['p', 'Pretype the row\'s command at the prompt (nothing runs)', 'Agent Deck'],
    ['?', 'keys & glossary', 'Agent Deck'], ['esc', 'Return to the Ops shell', 'TERMINAL'],
  ].map(([key, action, term]) => ({ group: 'ops', key, action, term })));
  entries.push(...[
    ['shift-up', 'Scroll preview up'], ['shift-down', 'Scroll preview down'],
    ['shift-page-up', 'Previous preview page'], ['shift-page-down', 'Next preview page'],
    ['ctrl-home', 'Preview top'], ['ctrl-end', 'Follow preview bottom'], ['mouse wheel', 'Scroll preview'],
  ].map(([key, action]) => ({ group: 'ops', key, action, term: 'PROGRAMS' })));
  entries.push(...backlogKeys.map(([key, action, term]) => ({ group: 'task', key, action, term })),
    ...[['d (full view)', 'Dispatch or continue the open task'], ['o (full view)', 'Open task file'],
      ['esc / ← (full)', 'Back to the task list']].map(([key, action]) => ({ group: 'task', key, action, term: 'BACKLOG' })));
  return entries;
}

const styled = (role, text) => `${role}${text}${reset}`;
const cell = (text, width) => text + ' '.repeat(Math.max(0, width - textCols(text)));
const activeLens = lens => lens === 'glossary' ? 'glossary' : 'keys';

/** Hidden semantic term followed by one cell-bounded display row; fzf filters only the display. */
export function helpRows(lens = 'keys', width = 0) {
  if (activeLens(lens) === 'glossary') return glossary.terms.map(({ term, short }) =>
    `${term}\t${fitRow(styled(roles.bold, cell(term, width && width < 32 ? 0 : 21)) + ' ' + styled(secondary, short), width)}`);
  return keyEntries().map(({ group, key, action, term }) => `${term}\t${fitRow(
    width && width < 32 ? `${styled(roles.accent, key)} ${action}`
      : `${styled(roles.dim, cell(group, 6))} ${styled(roles.accent, cell(key, 17))} ${action}`, width)}`);
}

export function helpHeader(lens = 'keys', width = 0) {
  lens = activeLens(lens);
  const bar = ['keys', 'glossary'].map(l => l === lens ? paint('1;7', l.toUpperCase()) : styled(roles.dim, l.toUpperCase())).join('  ');
  const description = lens === 'keys' ? 'Keys in Ops and BACKLOG' : 'Orbit terms and where to find them';
  return [...wrap(bar, width || 80), ...wrap(description, width || 80).map(s => styled(roles.dim, s))].join('\n');
}

export function helpPreview(target, width = 80) {
  const term = termForAction(target), entry = glossary.terms.find(t => t.term === term);
  if (!entry) return '';
  width = Math.max(1, width || 80);
  return [styled(roles.bold + roles.accent, entry.term), styled(roles.dim, `where: ${entry.where}`), '',
    renderMarkdown(entry.text, { width })].flatMap(line => line.split('\n').flatMap(part => wrap(part, width))).join('\n');
}

export function initialPosition(target = 'BACKLOG', lens = 'keys') {
  const term = termForAction(target) ?? 'BACKLOG';
  return Math.max(1, helpRows(lens).findIndex(row => row.startsWith(`${term}\t`)) + 1);
}

/** Match ops_fzf's side-pane percentages and below-40 fallback, leaving frame and pointer cells. */
export function helpListWidth(columns, size = 'half') {
  if (!(columns > 0)) return 0;
  const inner = Math.max(1, columns - 4);
  const side = Math.floor(inner * ({ wide: 0.62, half: 0.5, narrow: 0.4 }[size] || 0));
  return Math.max(1, inner - (side >= 40 ? side : 0) - (size === 'none' ? 0 : 2));
}

/** Keep help while dropping optional hints. Even one available cell can still advertise ?. */
export function helpFooter(width = 0, parts = []) {
  const optional = parts.filter(part => !/^\?(?: |$)/.test(part));
  const helpAt = parts.findIndex(part => /^\?(?: |$)/.test(part));
  const joined = (items, help) => {
    const result = [...items]; result.splice(helpAt < 0 ? result.length : Math.min(helpAt, result.length), 0, help);
    return result.join(' · ');
  };
  const fits = text => !width || textCols(text) <= width;
  while (optional.length && !fits(joined(optional, '? keys & glossary'))) optional.pop();
  for (const hint of ['? keys & glossary', '? help', '?']) {
    const text = joined(optional, hint);
    if (fits(text)) return text;
  }
  return '?';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd = 'plain', arg = 'keys', value = '0', size] = process.argv.slice(2);
  let output;
  if (cmd === 'rows') output = helpRows(arg, Number(value)).join('\n');
  else if (cmd === 'header') output = helpHeader(arg, Number(value));
  else if (cmd === 'preview') output = helpPreview(arg, Number(value));
  else if (cmd === 'position') output = String(initialPosition(arg));
  else if (cmd === 'backlog-keys') output = backlogKeyHints();
  else if (cmd === 'width') output = String(helpListWidth(Number(arg), value));
  else if (cmd === 'footer') output = helpFooter(size ? helpListWidth(Number(arg), size) : Math.max(0, Number(arg) || 0), value.split(','));
  else if (cmd === 'plain') output = ['keys & glossary', '', 'KEYS', ...helpRows().map(row => row.split('\t')[1]), '', 'GLOSSARY',
    ...glossary.terms.map(({ term }) => helpPreview(term) + '\n')].join('\n');
  else throw new Error(`unknown help command: ${cmd}`);
  process.stdout.write(output + '\n');
}
