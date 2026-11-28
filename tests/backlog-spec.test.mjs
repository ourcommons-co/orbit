import { nativeEfforts } from '../lib/router/profiles.mjs';
// The typed spec block (ops/task-spec.mjs; docs/TEMPLATES.md, "The typed spec block"): lint's form rules, readiness's
// codes, the capability catalogue pinned to the harness registry, and the block through the real CLI, brief and mint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { create } from '../ops/backlog_cli.mjs';
import { mintBrief } from '../ops/backlog_mint_brief.mjs';
import { draftTag, readiness } from '../ops/readiness.mjs';
import { CATALOGUE, parseCatalogue, specErrors, specVerdict } from '../ops/task-spec.mjs';
import { engineMetering, HARNESSES, MODELS } from '../chain/harnesses.mjs';
import { project } from './helpers/backlog-fixture.mjs';

const OPS = fileURLToPath(new URL('../ops', import.meta.url));
const DEP = 'T-AAAAAAAAAAAA';
const ac = (id, covers, command = 'node --test tests/backlog-spec.test.mjs') => ({ id, text: id, covers, check: { command } });
const criteria = () => [ac('AC1', 'behaviour-test'), ac('AC2', 'docs-updated'), ac('AC3', 'suite-green', 'npm test')];
const spec = () => ({
  inputs: [{ kind: 'path', ref: 'ops/drain.mjs' }, { kind: 'interface', ref: 'orbit plan validate', from: DEP }],
  outputs: [{ kind: 'path', ref: 'ops/x.mjs', ac: ['AC1'], contract: 'docs/X.md#check' }, { kind: 'doc', ref: 'docs/X.md', ac: ['AC2'] }],
  effects: { writes: ['ops/x*.mjs', 'docs/X.md'], changes: ['cli-surface'] },
  capabilities: { required: ['node-tests', 'gh-api'], tier_hint: 'standard' },
  consequence: 'high',
});
const task = (change = () => {}) => {
  const fm = { kind: 'feature', depends_on: [DEP], acceptance_criteria: criteria(), spec: spec() };
  change(fm);
  return fm;
};

test('a full block, and no block at all, are well formed', () => {
  assert.deepEqual(specErrors(task()), []);
  for (const complexity of ['small', 'ordinary', 'complex', 'consequential']) assert.deepEqual(specErrors(task(fm => { fm.spec.complexity = complexity; })), []);
  assert.deepEqual(specErrors(task(fm => delete fm.spec)), []);
  assert.deepEqual(specErrors(task(fm => { fm.spec = null; })), []);
});

const refused = [
  ['an output naming a missing criterion', fm => fm.spec.outputs[0].ac.push('AC9'), /spec\.outputs\[0\]\.ac: AC9 is not a criterion/],
  ['a capability not in the catalogue', fm => fm.spec.capabilities.required.push('quantum'), /spec\.capabilities\.required: quantum is not in templates\/capabilities\.yaml/],
  ['a surface not in the catalogue', fm => fm.spec.effects.changes.push('moon'), /spec\.effects\.changes: moon is not a surface/],
  ['a spec that is not a mapping', fm => { fm.spec = 'free text'; }, /^spec: \{ inputs/],
  ['a field the block does not have', fm => { fm.spec.capabilites = {}; }, /spec\.capabilites: not a spec field/],
  ['an unknown ref kind', fm => { fm.spec.inputs[0].kind = 'vibe'; }, /spec\.inputs\[0\]\.kind: one of path/],
  ['an input with no ref', fm => { delete fm.spec.inputs[0].ref; }, /spec\.inputs\[0\]\.ref/],
  ['from outside depends_on', fm => { fm.depends_on = []; }, /spec\.inputs\[1\]\.from: T-A+ is not in depends_on/],
  ['an output whose ac is not a list', fm => { fm.spec.outputs[0].ac = 'AC1'; }, /spec\.outputs\[0\]\.ac: a list/],
  ['inputs that are not a list', fm => { fm.spec.inputs = {}; }, /spec\.inputs: a list/],
  ['an unknown tier hint', fm => { fm.spec.capabilities.tier_hint = 'huge'; }, /tier_hint: one of cheap, standard, frontier/],
  ['a consequence off the router scale', fm => { fm.spec.consequence = 'medium'; }, /spec\.consequence: one of low, high/],
  ['a complexity off the router scale', fm => { fm.spec.complexity = 'trivial'; }, /spec\.complexity: one of small, ordinary, complex, consequential/],
  ['extraction claimed by a task', fm => { fm.spec.complexity = 'extraction'; }, /spec\.complexity: one of small, ordinary/],
  ["a starter's unfilled consequence", fm => { fm.spec.consequence = 'unfilled'; }, /spec\.consequence: the starter is unfilled: one of low, high/],
  ["a starter's unfilled complexity", fm => { fm.spec.complexity = 'unfilled'; }, /spec\.complexity: the starter is unfilled: one of small/],
  ['a feature block with no writes', fm => { fm.spec.effects.writes = []; }, /spec\.effects\.writes: required for kind feature/],
];
for (const [name, change, pattern] of refused) test(`lint refuses ${name}`, () => {
  const errors = specErrors(task(change));
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(errors[0], pattern);
});

test('lint lets a docs task write nothing, and an output with no criteria yet is a draft', () => {
  assert.deepEqual(specErrors(task(fm => { fm.kind = 'docs'; delete fm.spec.effects.writes; })), []);
  assert.deepEqual(specErrors(task(fm => { fm.spec.outputs[0].ac = []; })), []);
});

test('a closed task keeps its capabilities when the catalogue moves on, but not a broken criterion', () => {
  const retired = task(fm => { fm.spec.capabilities.required = ['retired']; fm.spec.effects.changes = ['retired']; });
  assert.equal(specErrors(retired, { open: false }).length, 0);
  assert.equal(specErrors(retired, { open: true }).length, 2);
  assert.match(specErrors(task(fm => fm.spec.outputs[0].ac.push('AC9')), { open: false })[0], /AC9/);
});

const held = [
  ['an output with no criteria', fm => { fm.spec.outputs[0].ac = []; fm.spec.outputs[1].ac = ['AC1', 'AC2']; }, ['output_unmapped'], undefined],
  ['an output naming a missing criterion', fm => fm.spec.outputs[0].ac.push('AC9'), ['output_unmapped'], undefined],
  ['a criterion no output names', fm => fm.spec.outputs.pop(), ['output_unmapped'], 'AC2'],
  ['a capability not in the catalogue', fm => fm.spec.capabilities.required.push('quantum'), ['capability_unknown'], undefined],
];
for (const [name, change, codes, criterion] of held) test(`ready holds back ${name}`, () => {
  const verdict = readiness(task(change));
  assert.equal(verdict.ready, false);
  assert.deepEqual(verdict.reasons.map(r => r.code), codes);
  assert.equal(verdict.reasons[0].criterion, criterion);
  assert.ok(verdict.reasons.every(r => r.detail));
});

test('ready passes a sound block with no warning: suite-green needs no output, and a list of tags still counts', () => {
  assert.deepEqual(readiness(task()), { ready: true, unknown: false, reasons: [], warnings: [] });
  const tagged = task(fm => { fm.acceptance_criteria[2].covers = ['suite-green', 'docs-updated']; });
  assert.equal(readiness(tagged).ready, true);
});

test('spec_missing warns only: the verdict and the Ready lens stay as they were', () => {
  const row = task(fm => { delete fm.spec; });
  const verdict = readiness(row);
  assert.equal(verdict.ready, true);
  assert.deepEqual(verdict.reasons, []);
  assert.deepEqual(verdict.warnings.map(w => w.code), ['spec_missing']);
  assert.equal(draftTag(row), '', 'BACKLOG does not tag it draft');
});

test('spec_missing warns by default on the four spec kinds, and no other', () => {
  const codes = kind => specVerdict({ kind, spec: null }).warnings.map(w => w.code);
  for (const kind of ['feature', 'bugfix', 'refactor', 'hook']) assert.deepEqual(codes(kind), ['spec_missing'], kind);
  for (const kind of ['docs', 'ops-view', null]) assert.deepEqual(codes(kind), [], String(kind));
});

for (const kind of ['feature', 'bugfix', 'refactor', 'hook']) {
  test(`requireSpec holds an open ${kind} without a block`, () => {
    for (const status of ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DEFERRED']) {
      const row = { kind, status, spec: null };
      const verdict = specVerdict(row, { requireSpec: true });
      assert.deepEqual(verdict.reasons.map(r => r.code), ['spec_missing']);
      assert.deepEqual(verdict.warnings, []);
      assert.match(verdict.reasons[0].detail, /backlog.requireSpec/);
      assert.deepEqual(specVerdict(row, { requireSpec: false }).warnings.map(w => w.code), ['spec_missing']);
    }
  });
}

test('requireSpec leaves closed tasks and other kinds alone', () => {
  for (const row of [{ kind: 'feature', status: 'DONE' }, { kind: 'bugfix', status: 'WONTFIX' }, { kind: 'docs', status: 'TODO' }, { kind: 'ops-view', status: 'TODO' }]) {
    assert.deepEqual(specVerdict(row, { requireSpec: true }), { reasons: [], warnings: [] });
  }
});

test('required missing specs change readiness and the Ready lens; a sound block passes', () => {
  const row = task(fm => { delete fm.spec; });
  assert.equal(readiness(row, { requireSpec: true }).ready, false);
  assert.equal(draftTag(row, { requireSpec: true }), 'draft (spec_missing)');
  assert.equal(readiness(task(), { requireSpec: true }).ready, true);
});

test('a custom backlog row is not judged: free-text spec, and a row with no criteria', () => {
  assert.deepEqual(specVerdict({ kind: 'feature', spec: 'see the design doc', acceptance_criteria: criteria() }), { reasons: [], warnings: [] });
  assert.deepEqual(readiness({ id: DEP }).warnings, []);
});

test('lint and ready agree on an output and a capability: one judge', () => {
  for (const change of [fm => fm.spec.outputs[0].ac.push('AC9'), fm => fm.spec.capabilities.required.push('quantum')]) {
    const fm = task(change);
    assert.equal(specErrors(fm).length, 1);
    assert.equal(specVerdict(fm).reasons.length, 1);
  }
});

test('the catalogue names the capabilities section 9 lists, and every route row of the harness registry', () => {
  for (const id of ['node-tests', 'gh-api', 'shell-zsh', 'macos-only', 'design-map', 'browser']) assert.ok(Object.hasOwn(CATALOGUE.capabilities, id), id);
  assert.deepEqual(CATALOGUE.routes.map(r => [r.harness, r.model]), MODELS.map(m => [m.harness, m.id]));
  for (const r of CATALOGUE.routes) {
    const h = HARNESSES[r.harness], row = MODELS.find(m => m.harness === r.harness && m.id === r.model), at = `${r.harness}/${r.model}`;
    assert.deepEqual(r.efforts, r.harness === 'codex' ? (nativeEfforts(r.harness, r.model) ?? [...h.effort_values]) : [...h.effort_values], `${at} efforts`);
    assert.equal(r.hooks, h.guards === 'plugin-hooks', `${at} hooks`);
    assert.equal(r.tools.includes('plugin-hooks'), r.hooks, `${at} tools name its hooks`);
    assert.equal(r.resume, h.resume, `${at} resume`);
    assert.equal(r.tools.includes('session-resume'), r.resume, `${at} tools name its resume`);
    // `openai` is Codex's reserved default provider, the one a plan does not name.
    const named = row.provider === 'openai' ? null : row.provider;
    assert.equal(r.metering, engineMetering({ provider: r.harness, model_provider: named }), `${at} metering`);
    assert.equal(r.max_context, r.model.startsWith('deepseek-') ? 1_048_576 : r.model.endsWith('[1m]') ? 1_000_000 : null, `${at} max_context`);
  }
});

test('a malformed catalogue is refused by name', () => {
  const route = { harness: 'claude', model: 'm', efforts: [], hooks: true, metering: 'dollars', resume: true, max_context: null };
  const parsed = (over) => () => parseCatalogue(JSON.stringify({ capabilities: { b: { provided_by: 'route', text: 't' }, m: { provided_by: 'machine', text: 't' } }, surfaces: { s: 't' }, routes: [{ ...route, tools: [] }], ...over }));
  assert.doesNotThrow(parsed({}));
  assert.throws(() => parseCatalogue('routes: []'), /capabilities\.yaml: \{ capabilities, surfaces, routes \}/);
  assert.throws(parsed({ capabilities: { b: { provided_by: 'space', text: 't' } } }), /capabilities\.b/);
  assert.throws(parsed({ surfaces: { s: '' } }), /surfaces\.s/);
  assert.throws(parsed({ routes: [{ harness: 'claude' }] }), /routes\[0\]/);
  assert.throws(parsed({ routes: [{ ...route, tools: ['nope'] }] }), /routes\[0\]\.tools: nope/);
  assert.throws(parsed({ routes: [{ ...route, tools: ['m'] }] }), /routes\[0\]\.tools: m/, 'a machine capability is no route tool');
  assert.throws(parsed({ routes: [{ ...route, tools: [], max_context: 0 }] }), /routes\[0\]\.max_context/);
});

// One task file in a scratch project, written as a person would: the block in YAML under the fields.
function fixture(t, specYaml, { kind = 'feature', status } = {}) {
  const p = project(t), made = create(p.b, { title: 'Spec fixture' }), file = join(p.main, made.file);
  const lines = [
    `kind: ${kind}`, ...(specYaml ? ['spec:', ...specYaml.map(l => `  ${l}`)] : []), 'acceptance_criteria:',
    '  - { id: AC1, covers: behaviour-test, text: It works., check: { command: node --test tests/x.test.mjs } }',
    '  - { id: AC2, covers: docs-updated, text: It is documented., check: { command: grep -q x docs/X.md } }',
    '  - { id: AC3, covers: suite-green, text: The suite passes., check: { command: npm test } }',
  ];
  let text = readFileSync(file, 'utf8').replace('acceptance_criteria: []', lines.join('\n'));
  if (status) text = text.replace('status: TODO', `status: ${status}`);
  writeFileSync(file, text);
  return { ...p, id: made.id, file };
}
const SOUND = [
  'outputs:', '  - { kind: path, ref: ops/x.mjs, ac: [AC1] }', '  - { kind: doc, ref: docs/X.md, ac: [AC2] }',
  'effects: { writes: [ops/x.mjs, docs/X.md], changes: [cli-surface] }',
  'capabilities: { required: [node-tests], tier_hint: cheap }', 'consequence: low',
];

test('the CLI: lint and ready pass a sound block, and list --json carries it to the brief', (t) => {
  const p = fixture(t, SOUND);
  const lint = p.cli(['lint']);
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
  const ready = p.cli(['ready', p.id, '--json']);
  assert.equal(ready.status, 0, ready.stdout);
  assert.deepEqual(JSON.parse(ready.stdout).data, { ready: true, unknown: false, reasons: [], warnings: [] });
  const rows = p.cli(['list', '--json']);
  const brief = spawnExited(process.execPath, [join(OPS, 'task_brief.mjs'), p.id, 'claude', '/repo'], { input: rows.stdout, encoding: 'utf8', env: p.env });
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /Spec: \n```yaml\noutputs:\n[\s\S]*ref: ops\/x\.mjs[\s\S]*consequence: low\n```/);
  assert.doesNotMatch(brief.stdout, /\[object Object\]/);
});

test('the CLI: a free-text spec on a row still reaches the brief as written', () => {
  const row = { id: DEP, title: 'Custom row', spec: 'see the design doc', acceptance_criteria: [] };
  const brief = spawnExited(process.execPath, [join(OPS, 'task_brief.mjs'), DEP, 'claude', '/repo'], { input: JSON.stringify({ data: [row] }), encoding: 'utf8' });
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /Spec: see the design doc/);
});

test('the CLI: lint fails a broken block, naming the file, and ready refuses it', (t) => {
  const p = fixture(t, ['outputs:', '  - { kind: path, ref: ops/x.mjs, ac: [AC1, AC9] }', 'effects: { writes: [ops/x.mjs] }', 'capabilities: { required: [quantum] }']);
  const lint = p.cli(['lint']);
  assert.equal(lint.status, 1, lint.stdout);
  const out = lint.stdout + lint.stderr;
  assert.match(out, /backlog\/t-[a-z0-9]+\.md: spec\.outputs\[0\]\.ac: AC9 is not a criterion/);
  assert.match(out, /spec\.capabilities\.required: quantum is not in templates\/capabilities\.yaml/);
  const ready = p.cli(['ready', p.id, '--json']);
  assert.equal(ready.status, 1);
  const codes = JSON.parse(ready.stdout).data.reasons.map(r => r.code);
  assert.ok(codes.includes('output_unmapped') && codes.includes('capability_unknown'), codes.join());
  assert.match(p.cli(['ready', p.id]).stdout, /not ready to dispatch: .*capability_unknown: quantum/);
});

test('the CLI: no block lints clean, and spec_missing is a warning on stderr with exit 0 and stdout unchanged', (t) => {
  const p = fixture(t, null);
  assert.equal(p.cli(['lint']).status, 0);
  const text = p.cli(['ready', p.id]);
  assert.equal(text.status, 0, text.stderr);
  assert.equal(text.stdout.trim(), `${p.id}: ready to dispatch`);
  assert.match(text.stderr, /warning: spec_missing/);
  const json = p.cli(['ready', p.id, '--json']);
  assert.equal(json.status, 0);
  assert.deepEqual(JSON.parse(json.stdout).data.warnings.map(w => w.code), ['spec_missing']);
  assert.equal(json.stderr, '', 'JSON carries the warning itself');
});

test('the mint brief asks for the block and points at the catalogue', () => {
  const brief = mintBrief({ id: DEP, branch: 'b', worktree: '/w', title: 'T' }, { ORBIT_BACKLOG_DIR: 'backlog' });
  assert.match(brief, /typed `spec:` block/);
  assert.match(brief, /templates\/capabilities\.yaml/);
  assert.match(brief, /orbit backlog ready <id>/);
});

test('the CLI: requireSpec holds missing blocks, passes a sound block, and false restores warnings', t => {
  const p = fixture(t, null);
  const configFile = join(p.main, '.orbit', 'config.json');
  p.config.backlog.requireSpec = true;
  writeFileSync(configFile, JSON.stringify(p.config));
  assert.equal(p.cli(['lint']).status, 1, 'new required specs are enforced at mint lint');
  const run = () => spawnExited(join(OPS, '..', 'bin', 'orbit'), ['backlog', 'ready', p.id, '--json'], { cwd: p.main, env: p.env, encoding: 'utf8' });
  const held = run();
  assert.equal(held.status, 1, held.stdout + held.stderr);
  assert.deepEqual(JSON.parse(held.stdout).data.reasons.map(r => r.code), ['spec_missing']);
  assert.deepEqual(JSON.parse(held.stdout).data.warnings, []);
  assert.match(p.cli(['ready', p.id]).stdout, /not ready to dispatch: spec_missing/);
  p.config.backlog.requireSpec = false;
  writeFileSync(configFile, JSON.stringify(p.config));
  const optional = run();
  assert.equal(optional.status, 0, optional.stderr);
  assert.deepEqual(JSON.parse(optional.stdout).data.warnings.map(r => r.code), ['spec_missing']);
  p.config.backlog.requireSpec = true;
  writeFileSync(configFile, JSON.stringify(p.config));
  writeFileSync(p.file, readFileSync(p.file, 'utf8').replace('kind: feature', `kind: feature\nspec:\n${SOUND.map(l => `  ${l}`).join('\n')}`));
  const sound = run();
  assert.equal(sound.status, 0, sound.stdout + sound.stderr);
  assert.equal(JSON.parse(sound.stdout).data.ready, true);
});

test('lint and specVerdict agree on spec_missing for the same post-rollout row', t => {
  const p = fixture(t, null);
  p.config.backlog.requireSpec = true;
  writeFileSync(join(p.main, '.orbit/config.json'), JSON.stringify(p.config));
  // Fix the date rather than depending on the test runner's wall clock.
  writeFileSync(p.file, readFileSync(p.file, 'utf8').replace(/created: [^\n]+/, 'created: 2026-11-27'));
  for (const kind of ['feature', 'bugfix', 'refactor', 'hook', 'docs']) {
    writeFileSync(p.file, readFileSync(p.file, 'utf8').replace(/kind: [^\n]+/, `kind: ${kind}`));
    const row = JSON.parse(p.cli(['list', '--json']).stdout).data.find(row => row.id === p.id);
    const expected = specVerdict(row, { requireSpec: true }).reasons.some(r => r.code === 'spec_missing');
    const result = p.cli(['lint']);
    assert.equal(/spec_missing/.test(result.stdout), expected, `${kind}: ${result.stdout}`);
    if (expected) assert.equal(result.status, 1, result.stdout);
  }
});
