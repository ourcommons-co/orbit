// docs/voyager/DESIGN.md is the proposed design of Voyager, the document-authoring and review plugin (DO-MUXJEOBM19FY).
// It is a docs deliverable: each claim it makes about this repository is paired here with the code or file it
// describes, so the design and the baseline it is written over cannot drift apart; its two JSON artifacts are
// checked for the shape the design says they have.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { lint, parseTask, readTasks, taskPath } from '../ops/backlog_cli.mjs';
import { chainConfig, checkPlan, parsePlan } from '../chain/plan-check.mjs';
import { makeProject } from './helpers/project.mjs';
import { stringify } from 'yaml';
import { YOLO_POINTER, ASK_TAGS } from '../plugin/lib/autonomy.mjs';
import { KINDS } from '../ops/templates.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const design = read('docs/voyager/DESIGN.md');
const schema = JSON.parse(read('docs/voyager/contracts.schema.json'));
const examples = JSON.parse(read('docs/voyager/examples.json'));
const SECTIONS = ['Baseline', 'Decisions', 'Architecture', 'Authoring', 'Templates', 'Contracts', 'Debate', 'Reader', 'Permissions', 'Verification', 'Delivery'];
const CATEGORIES = ['research-report', 'spec', 'implementation-plan', 'minted-task', 'decision-record', 'rollout-plan', 'review-report', 'program-plan'];
const CONTRACTS = ['Document', 'OperatorQuestion', 'ReviewSession', 'DebateRequest', 'DebateResult'];
const section = (from, to) => design.split(`\n## ${from}\n`)[1]?.split(to ? `\n## ${to}\n` : '\u0000')[0] ?? '';

test('Codex packaging research carries evidence and its exact amendments are in the design', () => {
  const note = read('docs/voyager/research/codex-packaging.md');
  for (const heading of ['Questions', 'Findings', 'Shared layout', 'Limitations', 'Changes to the design'])
    assert.ok(note.includes(`\n## ${heading}\n`), heading);
  assert.match(note, /2026-10-07/);
  assert.match(note, /codex-cli 0\.160\.1/);
  const findings = note.split('\n## Findings\n')[1].split('\n## Shared layout\n')[0];
  for (let n = 1; n <= 6; n++) {
    const part = findings.split(`\n### ${n}. `)[1]?.split('\n### ')[0];
    assert.ok(part, `finding ${n}`);
    assert.match(part, /\*\*Verified/);
    assert.match(part, /\*\*Inferred/);
    assert.match(part, /https:\/\/(?:developers\.openai\.com|learn\.chatgpt\.com|code\.claude\.com)\//);
  }
  const amendments = note.split('\n## Changes to the design\n')[1];
  const blocks = [...amendments.matchAll(/```markdown\n([\s\S]*?)\n```/g)];
  assert.equal(blocks.length, 7, 'all changed paragraphs and rows are recorded verbatim');
  for (const [, block] of blocks) assert.ok(design.includes(block), `amendment drift: ${block.slice(0, 80)}`);
  assert.doesNotMatch(design, /was not read for this design/);
  assert.match(section('Delivery'), /\| F1 \|[^\n]+RS-MUXMYWHKJUSG[^\n]+codex-packaging\.md/);
  for (const path of ['.codex-plugin/plugin.json', '.agents/plugins/marketplace.json', 'bin/voyager']) {
    assert.ok(section('Architecture', 'Authoring').includes(path), path);
    assert.ok(note.includes(path), path);
  }
  // These are the operator's unresolved choices, not packaging research decisions.
  for (const n of [20, 21, 22]) assert.match(section('Decisions', 'Architecture'), new RegExp(`^\\| ${n} \\|[^\\n]+\\*\\*operator decision\\*\\*`, 'm'));
});

test('the design has its sections, is proposed, and every category has an outline and a fixture example', () => {
  assert.match(design.split('\n')[2], /^\*\*Status: a proposed design, not a shipped feature\.\*\*/);
  for (const s of SECTIONS) assert.match(design, new RegExp(`^## ${s}$`, 'm'));
  const templates = section('Templates', 'Contracts');
  for (const c of CATEGORIES) {
    const part = templates.split(`\n### ${c}\n`)[1]?.split('\n### ')[0];
    assert.ok(part, `Templates has a subsection for ${c}`);
    assert.match(part, /^Outline: /m, `${c} has an outline`);
    assert.match(part, /^Fixture example: /m, `${c} has a fixture example`);
  }
  assert.deepEqual(schema.$defs.Category.enum, CATEGORIES, 'the schema allowlist is the eight categories');
  // settled requirements are mapped to sections; no decision row is left without a status
  const rows = section('Decisions', 'Architecture').split('\n').filter(l => /^\| \d+ \|/.test(l));
  assert.ok(rows.length >= 20);
  for (const row of rows) assert.match(row, /\| (settled|recommended|\*\*recommended\*\*|\*\*operator decision\*\*)/, row);
});

test('the schema and the examples have the shape the Contracts and Verification sections describe', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  for (const c of CONTRACTS) {
    const def = schema.$defs[c];
    assert.ok(def, `$defs.${c}`);
    assert.equal(def.additionalProperties, false, `${c} refuses unknown fields`);
    assert.ok(def.required.includes('schema'), `${c} names its contract version`);
    assert.match(design, new RegExp(`\\| ${c} \\| \`${def.properties.schema.const}\` \\|`), `the design names ${c}'s version string`);
  }
  for (const c of ['Document', 'OperatorQuestion']) {
    for (const local of ['path', 'session_id', 'window_id', 'port', 'token']) assert.ok(!(local in schema.$defs[c].properties), `${c} carries no ${local}`);
  }
  assert.ok(Array.isArray(examples.valid) && examples.valid.length && Array.isArray(examples.invalid) && examples.invalid.length && Array.isArray(examples.transitions) && examples.transitions.length);
  const names = new Set();
  for (const e of [...examples.valid, ...examples.invalid]) {
    assert.ok(e.name && !names.has(e.name), `unique name: ${e.name}`); names.add(e.name);
    assert.ok(CONTRACTS.includes(e.contract), `${e.name}: contract`);
    assert.ok(['valid', 'invalid'].includes(e.expect) && typeof e.rule === 'string' && e.rule.length && e.data && typeof e.data === 'object', `${e.name}: expect, rule, data`);
    if (e.expect === 'invalid') assert.ok(['schema', 'semantic'].includes(e.layer), `${e.name}: layer`);
  }
  for (const c of CONTRACTS) assert.ok(examples.valid.some(e => e.contract === c) && examples.invalid.some(e => e.contract === c), `${c} has a valid and an invalid example`);
  for (const outcome of schema.$defs.DebateResult.properties.outcome.enum) assert.ok(examples.valid.some(e => e.contract === 'DebateResult' && e.data.outcome === outcome), `a valid DebateResult for ${outcome}`);
  for (const state of schema.$defs.OperatorQuestion.properties.state.enum) assert.ok(examples.valid.some(e => e.contract === 'OperatorQuestion' && e.data.state === state), `a valid OperatorQuestion in state ${state}`);
  for (const t of examples.transitions) assert.ok(t.name && t.contract && t.from && t.event && t.to && ['allowed', 'refused'].includes(t.expect) && t.rule, t.name);
  // the semantic rules the design names each have an example
  for (const name of ['question-single-two-choices', 'question-unknown-choice', 'question-multiple-over-max', 'question-text-over-length', 'question-text-empty-answer', 'question-other-text-not-allowed',
    'document-local-path', 'document-session-id', 'session-comment-as-answer', 'debate-result-raises-limits', 'debate-request-nested', 'debate-request-no-research', 'debate-result-dropped-silently', 'debate-result-resolved-no-reconciliation'])
    assert.ok(design.includes(`\`${name}\``) && examples.invalid.some(e => e.name === name), `${name} is named in the design and in the examples`);
  for (const name of ['session-save-opens-nothing', 'session-checkbox-is-not-answer']) assert.ok(design.includes(`\`${name}\``) && examples.transitions.some(t => t.name === name), name);
  assert.ok(examples.transitions.some(t => t.name === 'session-close-is-not-submit' && t.expect === 'refused'));
});

test('program-plan has format guidance and examples for both subjects without changing the category', () => {
  const part = section('Templates', 'Contracts').split('\n### program-plan\n')[1];
  for (const [subject, doc, command] of [
    ['batch-plan', 'docs/BATCH.md', 'orbit chain plan-check'],
    ['program', 'docs/PROGRAM.md', 'orbit chain program check'],
  ]) {
    const guidance = part.split(`**Subject: \`${subject}\`.**`)[1]?.split('\n**Subject:')[0];
    assert.ok(guidance, `guidance for ${subject}`);
    assert.ok(guidance.includes(`${doc} section 3`), `${subject} uses the authoritative format`);
    for (const claim of ['Outline:', 'Sufficient context:', 'Self-check:', command]) assert.ok(guidance.includes(claim), claim);
  }
  assert.match(part, /chain\.programGrant/);
  assert.doesNotMatch(part, /front matter `batch`,/);
  const labels = examples.valid.filter(e => e.contract === 'Document' && e.data.category === 'program-plan');
  assert.deepEqual(labels.map(e => e.data.subject.kind).sort(), ['batch-plan', 'program']);
  for (const e of labels) {
    assert.equal(e.data.template.name, 'program-plan');
    assert.ok(e.data.subject.ref.length);
    assert.ok(schema.$defs.Document.properties.subject.properties.kind.enum.includes(e.data.subject.kind));
  }
  const missing = examples.invalid.find(e => e.name === 'program-plan-no-subject');
  assert.ok(missing, 'missing-subject semantic example');
  assert.equal(missing.contract, 'Document');
  assert.equal(missing.layer, 'semantic');
  assert.equal(missing.data.category, 'program-plan');
  assert.ok(!('subject' in missing.data));
  assert.ok(!schema.$defs.Document.required.includes('subject'), 'the new requirement is semantic, not a schema change');
  assert.match(section('Contracts', 'Debate'), /`program-plan` needs `subject\.kind`[^\n]+`batch-plan`[^\n]+`program`/);
  assert.match(section('Contracts', 'Debate'), /`minted-task` needs `subject\.kind: backlog-task`/);
  assert.ok(design.includes('`program-plan-no-subject`'));
});

test('a Voyager label in the body is invisible to the backlog parser and lint, as Baseline says', t => {
  assert.match(design, /`parseTask` takes the YAML front matter and keeps the rest as `body`/);
  const label = `<!-- voyager:document ${JSON.stringify(examples.valid.find(e => e.name === 'document-minted-task').data)} -->`;
  const front = ['---', 'id: NF-FIXTURE000001', 'title: Add a keep-both conflict marker', 'type: NF', 'status: TODO', 'owner: agent', 'kind: feature', 'points: 2', 'depends_on: []',
    'acceptance_criteria:', '  - id: AC1', '    covers: [behaviour-test, docs-updated, suite-green]', '    text: The marker is written and the suite passes.', '    check: { command: "npm test", expected_exit: 0 }', '---'].join('\n');
  const task = `${front}\n${label}\n\nWhat and why.\n`;
  const parsed = parseTask(task);
  assert.equal(parsed.fm.id, 'NF-FIXTURE000001');
  assert.ok(parsed.body.startsWith(label), 'the label is body text');
  const dir = mkdtempSync(join(tmpdir(), 'voyager-design-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'archive'));
  writeFileSync(join(dir, 'nf-fixture000001.md'), task);
  const errs = lint({ dir, root: dir, rel: 'backlog', cli: null, operator: 'operator' });
  assert.deepEqual(errs, [], 'lint has nothing to say about the label');
});

test('Voyager lint fixture is discovered', t => {
  const label = `<!-- voyager:document ${JSON.stringify(examples.valid.find(e => e.name === 'document-minted-task').data)} -->`;
  const front = ['---', 'id: NF-FIXTURE00001', 'title: Add a keep-both conflict marker', 'type: NF', 'status: TODO', 'owner: agent', 'kind: feature', 'points: 2', 'depends_on: []',
    'acceptance_criteria:', '  - id: AC1', '    covers: [behaviour-test, docs-updated, suite-green]', '    text: The marker is written and the suite passes.', '    check: { command: "npm test", expected_exit: 0 }', '---'].join('\n');
  const task = `${front}\n${label}\n\nWhat and why.\n`;
  const parsed = parseTask(task);
  assert.equal(parsed.fm.id, 'NF-FIXTURE00001');
  assert.ok(parsed.body.startsWith(label), 'the label is body text');
  const dir = mkdtempSync(join(tmpdir(), 'voyager-design-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'archive'));
  writeFileSync(join(dir, 'nf-fixture00001.md'), task);
  const b = { dir, root: dir, rel: 'backlog', cli: null, operator: 'operator' };
  const tasks = readTasks(b);
  assert.ok(tasks.length > 0, 'the labelled fixture is discovered');
  const errs = lint(b);
  assert.deepEqual(errs, [], 'lint accepts the complete fixture');
});

test('Voyager-labelled tasks retain kind-tag validation', t => {
  const label = `<!-- voyager:document ${JSON.stringify(examples.valid.find(e => e.name === 'document-minted-task').data)} -->`;
  const frontComplete = ['---', 'id: NF-FIXTURE00001', 'title: Add a keep-both conflict marker', 'type: NF', 'status: TODO', 'owner: agent', 'kind: feature', 'points: 2', 'depends_on: []',
    'acceptance_criteria:', '  - id: AC1', '    covers: [behaviour-test, docs-updated, suite-green]', '    text: The marker is written and the suite passes.', '    check: { command: "npm test", expected_exit: 0 }', '---'].join('\n');
  const frontIncomplete = ['---', 'id: NF-FIXTURE00002', 'title: Add a keep-both conflict marker', 'type: NF', 'status: TODO', 'owner: agent', 'kind: feature', 'points: 2', 'depends_on: []',
    'acceptance_criteria:', '  - id: AC1', '    covers: [docs-updated, suite-green]', '    text: The marker is written and the suite passes.', '    check: { command: "npm test", expected_exit: 0 }', '---'].join('\n');
  const dir = mkdtempSync(join(tmpdir(), 'voyager-design-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'archive'));
  writeFileSync(join(dir, 'nf-fixture00001.md'), `${frontComplete}\n${label}\n\nWhat and why.\n`);
  writeFileSync(join(dir, 'nf-fixture00002.md'), `${frontIncomplete}\n${label}\n\nWhat and why.\n`);
  const b = { dir, root: dir, rel: 'backlog', cli: null, operator: 'operator' };
  const tasks = readTasks(b);
  assert.ok(tasks.length > 0, 'the labelled fixtures are discovered');
  const errs = lint(b);
  assert.ok(errs.some(e => e.includes('nf-fixture00002.md') && e.includes('behaviour-test')), 'missing required tag is reported');
  assert.equal(errs.filter(e => e.includes('nf-fixture00001.md')).length, 0, 'the complete fixture lints clean');
});

test('labelled fixture batch plans and programs pass the real checks and preserve validation', t => {
  const root = makeProject({ prefix: 'voyager-plan-' });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const readPlan = file => readFileSync(join(root, file), 'utf8');
  // Standalone checkPlan uses the importing checkout's default briefs; make the fixture's own paths explicit.
  const fixture = parsePlan(readPlan('plans/two-unit/PLAN.md'));
  const { agent, supervisor } = chainConfig(root).briefs;
  fixture.frontMatter.briefs = { agent, supervisor };
  writeFileSync(join(root, 'plans/two-unit/PLAN.md'), `---\n${stringify(fixture.frontMatter)}---\n${fixture.body}`);
  for (const [subject, file, check] of [
    ['batch-plan', 'plans/two-unit/PLAN.md', text => checkPlan(text, { root, planPath: 'plans/two-unit/PLAN.md' })],
  ]) {
    const example = examples.valid.find(e => e.data.category === 'program-plan' && e.data.subject?.kind === subject);
    assert.ok(example, `a valid label for ${subject}`);
    const data = { ...example.data, subject: { kind: subject, ref: file } };
    const label = `<!-- voyager:document ${JSON.stringify(data)} -->`;
    const plain = readPlan(file);
    const labelled = plain.replace(/\n---\n/, `\n---\n${label}\n`);
    const before = parsePlan(plain), after = parsePlan(labelled);
    assert.deepEqual(after.frontMatter, before.frontMatter);
    assert.equal(labelled.split('\n---\n')[0], plain.split('\n---\n')[0], 'front matter is byte-identical');
    assert.ok(after.body.startsWith(label));
    const baseline = check(plain), result = check(labelled);
    assert.equal(baseline.ok, true, baseline.errors.join('\n'));
    assert.equal(result.ok, true, result.errors.join('\n'));
    assert.deepEqual(result, baseline, `${subject}: the label changes no validation result`);
    const broken = labelled.replace(subject === 'batch-plan' ? 'plan_version: 1' : 'program_version: 1', subject === 'batch-plan' ? 'plan_version: 2' : 'program_version: 2');
    const invalid = check(broken);
    assert.equal(invalid.ok, false, 'the label cannot hide an invalid version');
    assert.match(invalid.errors.join('\n'), /version: must be 1/);
  }
});

test('every repository interface the design cites is still where it says', () => {
  for (const m of design.matchAll(/(?:^|[\s(`])((?:ops|chain|plugin|tests|templates|backlog|docs)\/[\w./-]+\.(?:mjs|md|zsh|applescript|json|sh))/gm)) {
    if (m[1].startsWith('docs/spikes/')) continue; // a Voyager-repository path the Delivery table proposes
    if (m[1] === 'ops/review_once.mjs') continue; // retired in favour of ops/socrates.mjs
    assert.ok(existsSync(new URL(`../${m[1]}`, import.meta.url)), `the design names a missing source: ${m[1]}`);
  }
  const unblock = read('plugin/commands/unblock.md');
  assert.doesNotMatch(unblock, /voyager/i, '/unblock is unchanged by the design');
  assert.match(unblock, /chore\/refresh-unblock-<YYYY-MM-DD>/);
  assert.match(design, /`\/unblock` edits task files only, on a `chore\/refresh-unblock-<date>` branch/);
  const review = read('ops/socrates.mjs');
  for (const flag of ["'exec', '--json', '--ephemeral'", "REVIEW_PROFILE = 'orbit_review'", "codexDenyProfile(REVIEW_PROFILE", "'--setting-sources', ''", "'--strict-mcp-config'", "'--no-session-persistence'", "'--tools', 'Read,Grep,Glob'"]) assert.ok(review.includes(flag), flag);
  assert.match(design, /`-p --output-format json --setting-sources '' --strict-mcp-config\s+--no-session-persistence --tools Read,Grep,Glob`/);
  assert.match(design, /`exec --json --ephemeral` under the read-only `orbit_review` permission profile/);
  assert.match(read('ops/agent-deck.applescript'), /perform action "toggle_maximize"/);
  assert.match(read('ops/agent-deck.applescript'), /on recoveryPlan\(roleIds, windowRows\)/);
  assert.match(design, /`perform action "toggle_maximize"`/);
  assert.match(read('ops/tab_status.mjs'), /--term <id>/);
  assert.match(read('ops/tab_status.mjs'), /get id of focused terminal of selected tab of front window/);
  assert.match(read('ops/agents.zsh'), /_AGENT_TERM/);
  assert.match(design, /`_AGENT_TERM`/);
  assert.ok(design.includes(YOLO_POINTER.split(':')[0]), 'the skill carries the yolo pointer');
  for (const tag of Object.keys(ASK_TAGS)) assert.ok(design.includes(`\`${tag}\``), `ASK_TAGS ${tag}`);
  assert.match(read('ops/backlog_mint_brief.mjs'), /Interview the operator until you know what is wrong or wanted, why, and what done looks like/);
  assert.match(design, /Interview the operator until you know what is wrong\s+or wanted, why, and what done looks like/);
  assert.ok(KINDS.length >= 6 && design.includes('templates/kinds/'));
  assert.match(read('docs/TEMPLATES.md'), /A template is code/);
  assert.match(read('chain/briefs/AGENT.md'), /ops\/backlog_cli\.mjs route <id> <class> --detail "<why>"/);
  assert.match(design, /still names a `tools\/plan-debate` that is absent from this checkout/);
  assert.ok(!existsSync(new URL('../tools', import.meta.url)), 'the design says tools/plan-debate is absent');
  assert.match(design, /the brainstorm brief "keeps the superpowers brainstorming skill's questions but\s+replaces its write-and-commit-a-spec ending with the idea note"/);
  // Baseline preserves the earlier brief's wording; the current interface is its idea-note ending.
  assert.match(design, /brainstorm brief's ending \(an idea note, docs\/OPS-MENU\.md\) stays/);
  assert.match(read('docs/OPS-MENU.md'), /\*\*The idea note\.\*\* One per session at `<ideas>\/<date>-<topic slug>\.md`, outside any repo/);
  assert.match(design, /No implementation, no plugin installed, no global configuration changed/);
});

test('the archived design task names the design where it lives, so its checks still run', () => {
  const file = readFileSync(taskPath('DO-MUXJEOBM19FY', join(import.meta.dirname, '..')), 'utf8');
  const archived = parseTask(file);
  assert.equal(archived.fm.id, 'DO-MUXJEOBM19FY');
  assert.doesNotMatch(file, /docs\/folio/, 'the folder was renamed to docs/voyager');
  const commands = archived.fm.acceptance_criteria.map(ac => ac.check.command).join('\n');
  const paths = [...new Set([...commands.matchAll(/docs\/voyager\/[\w.-]+/g)].map(m => m[0]))].sort();
  assert.deepEqual(paths, ['docs/voyager/DESIGN.md', 'docs/voyager/contracts.schema.json', 'docs/voyager/examples.json']);
  for (const path of paths) assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
});
