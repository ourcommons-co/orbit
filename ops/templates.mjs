// templates.mjs: the task-kind templates (docs/TEMPLATES.md). One Markdown file per kind of task under
// templates/kinds/<kind>.md: YAML front matter gives `kind` and `required`, the criteria every task of that kind must
// carry ({ tag, text, check_hint }), and the body has two sections, "Acceptance criteria" (good and bad examples)
// and "Tests that prove it" (the test shapes that work for the kind here, naming real test files).
//
// The built-in backlog's lint enforces them (backlog_cli.mjs): a task with criteria names a known `kind`, and for
// each required tag some criterion with a check carries `covers: <tag>`. The mint brief points the minting session
// at its kind's template, and the dispatch brief gives the agent its "Tests that prove it". A template changes only
// through an ordinary pull request; a suggestion about one goes to memory.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

export const TEMPLATE_DIR = fileURLToPath(new URL('../templates/kinds', import.meta.url));
export const SECTIONS = ['Acceptance criteria', 'Tests that prove it'];
const FRONT = /^---\n([\s\S]*?)\n---(?:\n|$)/;
const nonEmpty = (s) => typeof s === 'string' && s.trim() !== '';

/** One template file: { kind, required, sections: { <title>: text } }. Throws "<name>: <what is wrong>". */
export function parseTemplate(text, name) {
  const fail = (m) => { throw new Error(`${name}: ${m}`); };
  const m = FRONT.exec(String(text)); // safety-allow: regular-expression match, no child process
  if (!m) fail('no front matter');
  const fm = parseYaml(m[1]);
  if (!fm || typeof fm !== 'object' || Array.isArray(fm)) fail('front matter is not a mapping');
  const kind = name.replace(/\.md$/, '');
  if (fm.kind !== kind) fail(`kind ${fm.kind} does not match the file name`);
  if (!Array.isArray(fm.required) || !fm.required.length) fail('required: at least one { tag, text, check_hint }');
  fm.required.forEach((r, i) => {
    if (!r || !nonEmpty(r.tag) || !nonEmpty(r.text) || !nonEmpty(r.check_hint)) fail(`required[${i}]: { tag, text, check_hint }`);
  });
  const tags = fm.required.map((r) => r.tag);
  if (new Set(tags).size !== tags.length) fail('required: a tag is listed twice');
  const sections = {};
  for (const part of String(text).slice(m[0].length).split(/^## /m).slice(1)) {
    const nl = part.indexOf('\n');
    sections[(nl < 0 ? part : part.slice(0, nl)).trim()] = nl < 0 ? '' : part.slice(nl + 1).trim();
  }
  for (const s of SECTIONS) if (!nonEmpty(sections[s])) fail(`a "## ${s}" section`);
  return { kind, required: fm.required.map(({ tag, text: t, check_hint }) => ({ tag, text: t, check_hint })), sections };
}

/** Every template in dir, by kind. */
export function loadTemplates(dir = TEMPLATE_DIR) {
  const out = {};
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) out[name.replace(/\.md$/, '')] = parseTemplate(readFileSync(join(dir, name), 'utf8'), name);
  return out;
}

export const TEMPLATES = loadTemplates();
export const KINDS = Object.keys(TEMPLATES);
/** Canonical guidance for criteria- and test-writing briefs on the built-in backlog. */
export const TEMPLATE_POINTER = `Kind templates: ${TEMPLATE_DIR} (kinds: ${KINDS.join(', ')}): read the task's kind template as its rule (choose a kind when minting) and cover its required tags with checks, write criteria from its "Acceptance criteria" and tests from its "Tests that prove it"; never edit a template unless the task is about templates, and send observations to memory (the idea note in a read-only brainstorm).`;
/** A kind's body section by title, or null. */
export const section = (kind, title) => TEMPLATES[kind]?.sections[title] ?? null;
/** Where a kind's template file is. */
export const templatePath = (kind) => join(TEMPLATE_DIR, `${kind}.md`);
