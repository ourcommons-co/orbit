import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { lintDesignMapRecord, resolveDesignMapRecord, consultationMarker } from '../lib/design-map-pr.mjs';
import { treatmentBrief } from '../ops/design_map_study.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo = join(import.meta.dirname, '..');
const requiredDomains = ['architecture-and-boundaries'];
const context = { arm: 'B', requiredDomains };
const section = lines => `## Design map\nDomains: architecture-and-boundaries\nQueries: "check boundaries"\n${lines}\n`;
const valid = section('- GEN-5-ONE_JUDGE: applied: the parser boundary\n- none found (project map): "earlier checks"');
const lint = body => lintDesignMapRecord(body, context);

test('format accepts the brief record with known verdicts and none found', () => {
  const result = lint(valid + '## Tests\nPassed.');
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.deepEqual(result.entries, [{ code: 'GEN-5-ONE_JUDGE', verdict: 'applied', reason: 'the parser boundary', line: 4 }]);
  assert.equal(lint(section('GEN-5-ONE_JUDGE: not applicable: unrelated boundary')).ok, true);
});
test('required arm B rejects a missing section', () => {
  assert.match(lint('## Summary\nchange').errors.join('\n'), /missing.*## Design map/);
});
test('arm A and classes without required domains do not require a section', () => {
  for (const c of [{ arm: 'A', requiredDomains }, { arm: 'B', requiredDomains: [] }, {}]) {
    assert.equal(lintDesignMapRecord('## Summary\nchange', c).ok, true);
  }
  assert.equal(lintDesignMapRecord(section('not applicable'), { arm: 'B', requiredDomains: [] }).ok, true);
  assert.equal(lint(section('not applicable')).ok, false);
});
test('required record must have a verdict or none found beyond metadata', () => {
  assert.equal(lint(section('')).ok, false);
  assert.equal(lint(section('none found (design map: no fitting results)')).ok, true);
});
test('bad verdict is rejected even on an optional record', () => {
  assert.match(lintDesignMapRecord(section('GEN-5-ONE_JUDGE: considered: maybe')).errors.join('\n'), /verdict/);
});
test('code syntax uses CODE_PATTERN including RFC and lint codes', () => {
  assert.equal(lint(section('bad-code: applied: elsewhere')).ok, false);
  for (const code of ['RFC9110-9.3-GET', 'LINT-ESLINT-NO_CONSOLE']) assert.equal(lint(section(`${code}: applied: here`)).ok, true);
});
test('verdict explanations and none-found context cannot be blank', () => {
  for (const line of ['GEN-5-ONE_JUDGE: applied:', 'none found', 'none found ()', 'none found (map):']) assert.equal(lint(section(line)).ok, false, line);
});
test('duplicate sections and fenced examples cannot satisfy a required record', () => {
  assert.equal(lint(valid + valid).ok, false);
  assert.equal(lint('```md\n' + valid + '```').ok, false);
  assert.equal(lint(section('```\nGEN-5-ONE_JUDGE: applied: here\n```')).ok, false);
});
test('study comment transports frozen domains and malformed or duplicate comments fail closed', () => {
  const marker = consultationMarker({ arm: 'B', required_domains: requiredDomains });
  assert.equal(lintDesignMapRecord(marker + '\n' + valid).ok, true);
  assert.equal(lintDesignMapRecord(marker + '\n## Summary').ok, false);
  for (const bad of [marker + '\n' + marker, '<!-- orbit-design-map: {} -->', '<!-- orbit-design-map: bad -->', '<!-- orbit-design-map:']) {
    assert.equal(lintDesignMapRecord(bad + '\n' + valid).ok, false);
  }
});
test('consultation study brief supplies the CI marker from its frozen required domains', () => {
  const result = treatmentBrief({ manifest: { exposure: 'consultation' }, training: '/fixture/map', project: null }, requiredDomains,
    { kinds: ['feature'], required_domains: requiredDomains });
  assert.ok(result.brief.includes(consultationMarker({ arm: 'B', required_domains: requiredDomains })));
});
const maps = [{ label: 'design', entries: [
  { code: 'GEN-5-ONE_JUDGE', domain: requiredDomains[0] },
  { code: 'GEN-9-OUTSIDE', domain: 'process-and-delivery' },
] }, { label: 'project', entries: [{ code: 'PH1-S1-HISTORY', domain: 'process-and-delivery' }] }];
test('local resolution returns the map and domain of a recorded code', () => {
  const r = resolveDesignMapRecord(lint(valid), maps, requiredDomains);
  assert.equal(r.ok, true);
  assert.equal(r.entries[0].map, 'design');
  assert.equal(r.entries[0].domain, requiredDomains[0]);
});
test('unknown code is reported for either verdict', () => {
  for (const code of ['GEN-9-MISSING', 'PH9-S1-MISSING']) {
    for (const verdict of ['applied', 'not applicable']) {
      const r = resolveDesignMapRecord(lint(section(`${code}: ${verdict}: here`)), maps, requiredDomains);
      assert.equal(r.ok, false);
      assert.ok(r.errors.some(error => error.includes(`unknown code ${code}`)));
    }
  }
});
test('project history outside routed domains resolves when applied', () => {
  const r = resolveDesignMapRecord(lint(section('PH1-S1-HISTORY: applied: here')), maps, requiredDomains);
  assert.equal(r.ok, true, r.errors.join('\n'));
  assert.equal(r.entries[0].map, 'project');
  assert.equal(r.entries[0].domain, 'process-and-delivery');
});
test('applied design guidance outside required domains fails', () => {
  const r = resolveDesignMapRecord(lint(section('GEN-9-OUTSIDE: applied: here')), maps, requiredDomains);
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /outside required domains/);
});
test('not-applicable project entries outside required domains resolve', () => {
  const optional = resolveDesignMapRecord(lint(section('PH1-S1-HISTORY: not applicable: operational history')), maps, requiredDomains);
  assert.equal(optional.ok, true);
  assert.equal(optional.entries[0].map, 'project');
});
test('empty required domains allow project history but reject applied design guidance', () => {
  for (const [code, ok] of [['PH1-S1-HISTORY', true], ['GEN-5-ONE_JUDGE', false]]) {
    const record = lintDesignMapRecord(section(`${code}: applied: here`));
    const r = resolveDesignMapRecord(record, maps);
    assert.equal(r.ok, ok, r.errors.join('\n'));
  }
});
test('frozen study domains still constrain design guidance without filtering project history', () => {
  const frozen = ['testing-and-verification'];
  const marker = consultationMarker({ arm: 'B', required_domains: frozen });
  for (const [code, ok] of [['PH1-S1-HISTORY', true], ['GEN-5-ONE_JUDGE', false]]) {
    const r = resolveDesignMapRecord(lint(marker + '\n' + section(`${code}: applied: here`)), maps);
    assert.equal(r.ok, ok, r.errors.join('\n'));
    assert.deepEqual(r.requiredDomains, frozen);
  }
});
test('ambiguous codes across maps are reported rather than selecting a domain arbitrarily', () => {
  for (const code of ['GEN-5-ONE_JUDGE', 'PH1-S1-HISTORY']) {
    const duplicateMaps = maps.map(map => ({ ...map,
      entries: map.entries.some(entry => entry.code === code) ? map.entries : [...map.entries, { code, domain: requiredDomains[0] }],
    }));
    for (const verdict of ['applied', 'not applicable']) {
      const r = resolveDesignMapRecord(lint(section(`${code}: ${verdict}: here`)), duplicateMaps, requiredDomains);
      assert.equal(r.ok, false);
      assert.match(r.errors.join('\n'), /ambiguous code/);
    }
  }
});

function fixture(t) {
  const root = makeProject();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'); mkdirSync(home);
  cpSync(join(repo, 'templates/design-map'), join(root, 'map'), { recursive: true });
  adoptFixture(root, { backlog: false, chain: false, adapter: false, extra: { designMap: { dir: 'map' } } });
  const env = { ...withoutOrbitEnv(), HOME: home };
  const body = join(root, 'pr.md'); writeFileSync(body, valid);
  const task = join(root, 'task.md'); writeFileSync(task, '---\nkind: feature\ntype: EN\n---\n');
  const run = (...args) => spawnExited(join(repo, 'bin/orbit'), ['design-map', 'check-pr', ...args], { cwd: root, env, encoding: 'utf8' });
  return { root, body, task, run, env };
}
function projectFixture(t) {
  const f = fixture(t);
  const project = join(f.root, 'project-map');
  cpSync(join(f.root, 'map'), project, { recursive: true });
  // Keep the project corpus distinct while preserving a real valid entry.
  rmSync(join(project, 'entries'), { recursive: true });
  const entryPath = join('entries', 'architecture-and-boundaries', 'GEN-5-ONE_JUDGE.md');
  const source = readFileSync(join(f.root, 'map', entryPath), 'utf8')
    .replaceAll('GEN-5-ONE_JUDGE', 'PH1-S1-HISTORY').replaceAll('architecture-and-boundaries', 'process-and-delivery');
  mkdirSync(join(project, 'entries', 'process-and-delivery'), { recursive: true });
  const projectEntry = join(project, 'entries', 'process-and-delivery', 'PH1-S1-HISTORY.md');
  writeFileSync(projectEntry, source);
  adoptFixture(f.root, { backlog: false, chain: false, adapter: false, extra: { designMap: { dir: 'map' }, projectMap: { dir: 'project-map' } } });
  return { ...f, projectEntry };
}
test('project history outside routed domains: CLI resolves separate maps with an explicit task', t => {
  const f = projectFixture(t);
  const r = f.run('--body-file', f.body, '--task', f.task, '--json');
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.equal(JSON.parse(r.stdout).entries[0].map, 'design');
  writeFileSync(f.body, section('PH1-S1-HISTORY: applied: a prior decision'));
  const p = f.run('--body-file', f.body, '--task', f.task, '--json');
  assert.equal(p.status, 0, p.stderr || p.stdout);
  const result = JSON.parse(p.stdout);
  assert.equal(result.entries[0].map, 'project');
  assert.equal(result.entries[0].domain, 'process-and-delivery');
  assert.ok(!result.requiredDomains.includes(result.entries[0].domain));
});
test('CLI rejects unknown project codes, cross-map ambiguity and applied design guidance outside routed domains', t => {
  const f = projectFixture(t);
  const designDir = join(f.root, 'map', 'entries', 'process-and-delivery');
  mkdirSync(designDir, { recursive: true });
  cpSync(f.projectEntry, join(designDir, 'PH1-S1-HISTORY.md'));
  writeFileSync(join(designDir, 'GEN-9-OUTSIDE.md'), readFileSync(f.projectEntry, 'utf8').replaceAll('PH1-S1-HISTORY', 'GEN-9-OUTSIDE'));
  for (const [code, error] of [
    ['PH9-S1-MISSING', /unknown code PH9-S1-MISSING/],
    ['PH1-S1-HISTORY', /ambiguous code PH1-S1-HISTORY/],
    ['GEN-9-OUTSIDE', /outside required domains \(process-and-delivery\)/],
  ]) {
    writeFileSync(f.body, section(`${code}: applied: here`));
    const r = f.run('--body-file', f.body, '--task', f.task);
    assert.equal(r.status, 1);
    assert.match(r.stderr, error);
  }
});
test('CLI: a task\'s canonical domain tags widen the required domains, as they widen its brief', t => {
  const f = fixture(t); // valid applies GEN-5-ONE_JUDGE, an architecture-and-boundaries entry
  for (const [tags, status] of [
    ['[architecture-and-boundaries]', 0], // a docs task routes no domain; its tag supplies this one
    ['[ARCHITECTURE-AND-BOUNDARIES]', 0], // canonical tags are read case-insensitively
    [null, 1], // no tag: docs still requires nothing, so applied design guidance fails
    ['[testing-and-verification]', 1], // a tag widens only to its own domain
    ['[ui, architecture]', 1], // tags that are not canonical domains add none
  ]) {
    writeFileSync(f.task, `---\nkind: docs\ntype: DO\n${tags ? `tags: ${tags}\n` : ''}---\n`);
    const r = f.run('--body-file', f.body, '--task', f.task);
    assert.equal(r.status, status, `tags ${tags}: ${r.stderr || r.stdout}`);
    if (status) assert.match(r.stderr, /outside required domains \(architecture-and-boundaries\)/);
  }
  // A tag widens what may be applied; it does not make the record mandatory, which only a study's arm B does.
  writeFileSync(f.task, '---\nkind: docs\ntype: DO\ntags: [architecture-and-boundaries]\n---\n');
  writeFileSync(f.body, '## Change\nNo design map section.\n');
  const r = f.run('--body-file', f.body, '--task', f.task);
  assert.equal(r.status, 0, r.stderr || r.stdout);
});
test('CLI unknown code produces a diagnostic and nonzero exit', t => {
  const f = fixture(t); writeFileSync(f.body, section('GEN-9-MISSING: applied: here'));
  const r = f.run('--body-file', f.body, '--task', f.task);
  assert.equal(r.status, 1); assert.match(r.stderr, /unknown code GEN-9-MISSING/);
});
test('CLI refuses unreadable configured maps and missing body files', t => {
  const f = fixture(t); rmSync(join(f.root, 'map'), { recursive: true });
  const r = f.run('--body-file', f.body, '--task', f.task);
  assert.equal(r.status, 1); assert.match(r.stderr, /map.*unreadable/);
  assert.equal(f.run('--body-file', join(f.root, 'absent')).status, 1);
});
test('CI event input checks format and arm B without accessing the configured map', t => {
  const f = fixture(t); rmSync(join(f.root, 'map'), { recursive: true });
  const event = join(f.root, 'event.json');
  const marker = consultationMarker({ arm: 'B', required_domains: requiredDomains });
  const run = body => { writeFileSync(event, JSON.stringify({ pull_request: { body } })); return f.run('--event', event, '--format-only'); };
  assert.equal(run(marker + '\n' + section('GEN-9-UNKNOWN: applied: here')).status, 0);
  const r = run(marker + '\n## Summary\nchange');
  assert.equal(r.status, 1); assert.match(r.stderr, /missing.*## Design map/);
  assert.equal(run(section('GEN-5-ONE_JUDGE: maybe: here')).status, 1);
});
test('workflows lint the live body in required CI and the event payload on body edits, without shell interpolation', () => {
  const full = parse(readFileSync(join(repo, '.github/workflows/test.yml'), 'utf8'));
  const step = full.jobs.scope.steps.find(s => s.name === 'lint design-map PR record');
  assert.equal(step.if, "github.event_name == 'pull_request'");
  assert.equal(step.run, 'node ops/design_map_check_pr.mjs --pr "$PR_NUMBER" --format-only');
  const edit = parse(readFileSync(join(repo, '.github/workflows/design-map-pr.yml'), 'utf8'));
  assert.ok(edit.on.pull_request.types.includes('edited'));
  assert.ok(edit.jobs['design-map-pr'].steps.some(s => s.run === 'node ops/design_map_check_pr.mjs --event "$GITHUB_EVENT_PATH" --format-only'));
});

test('indented Markdown code cannot supply a heading or verdict', () => {
  for (const indent of ['    ', '\t']) {
    assert.equal(lint(valid.split('\n').map(line => indent + line).join('\n')).ok, false);
    assert.equal(lint(section(`${indent}GEN-5-ONE_JUDGE: applied: example only`)).ok, false);
  }
});
test('closing ATX hashes need whitespace after the Design map title', () => {
  assert.equal(lint(valid.replace('## Design map', '## Design map###')).ok, false);
  assert.equal(lint(valid.replace('## Design map', '## Design map ###')).ok, true);
});

// The shapes below are the ones the PR pipeline audit (docs/research/pr-pipeline-audit-2026-11.md) recovered from
// failed runs, each in the form the failing body carried (BF-MWBIW8OHJFBQ).
const footer = '\n\nLesson: none\n\n\u{1F916} Generated with [Claude Code](https://claude.com/claude-code)\n';
const harmless = {
  'A: queries as a labelled bulleted list': {
    body: '## Design map\nDomains: testing-and-verification\nQueries (project first):\n- project: "what broke when the lint changed"\n'
      + '- testing-and-verification: "Prefer one assertion per case"\n- GEN-5-ONE_JUDGE: applied: the parser\n'
      + '- none found (project map): "what broke when the lint changed"\n\n## Tests\nPassed.\n',
    entries: [{ code: 'GEN-5-ONE_JUDGE', verdict: 'applied', reason: 'the parser', line: 6 }],
  },
  'A: queries as a numbered list with curly quotes and nothing after the label': {
    body: '## Design map\nDomains: testing-and-verification\nQueries, in order:\n1. Project: “what broke when the lint changed”\n'
      + '2. Testing-and-verification: “Prefer one assertion per case”\n- GEN-5-ONE_JUDGE: applied: the parser\n\n## Tests\nPassed.\n',
    entries: [{ code: 'GEN-5-ONE_JUDGE', verdict: 'applied', reason: 'the parser', line: 6 }],
  },
  'C: a reason after bare not applicable where no record is required': {
    body: '## Design map\n- not applicable: observation-only documentation\n\n## Tests\nPassed.\n',
    entries: [],
  },
  'E: the record is the last section, followed by the Lesson line and the generated-with footer': {
    body: '## Design map\nDomains: testing-and-verification\nQueries: "check"\n- GEN-5-ONE_JUDGE: applied: the parser' + footer,
    entries: [{ code: 'GEN-5-ONE_JUDGE', verdict: 'applied', reason: 'the parser', line: 4 }],
  },
  'E: a ### heading or a --- rule after the record is not a verdict': {
    body: '## Design map\nQueries: "check"\n- GEN-5-ONE_JUDGE: applied: the parser\n\n---\n\n### Notes\nread twice\n',
    entries: [{ code: 'GEN-5-ONE_JUDGE', verdict: 'applied', reason: 'the parser', line: 3 }],
  },
  'F: a source tag after the code': {
    body: '## Design map\nDomains: testing-and-verification\nQueries: "check"\n- PH1-S1-HISTORY (project): applied: the parser\n\n## Tests\nPassed.\n',
    entries: [{ code: 'PH1-S1-HISTORY', verdict: 'applied', reason: 'the parser', line: 4 }],
  },
};
test('the lint accepts the harmless record shapes seen in failed runs', t => {
  const f = fixture(t);
  for (const [name, { body, entries }] of Object.entries(harmless)) {
    const result = lintDesignMapRecord(body, { requiredDomains: [] });
    assert.equal(result.ok, true, `${name}: ${result.errors.join('\n')}`);
    assert.deepEqual(result.entries, entries, name);
    writeFileSync(f.body, body);
    const r = f.run('--body-file', f.body, '--format-only');
    assert.equal(r.status, 0, `${name}: ${r.stderr || r.stdout}`);
  }
});
test('a rejected design-map line says what is wrong with it', t => {
  const f = fixture(t);
  const refused = {
    'G: a domain name where a code belongs': ['- interfaces-and-apis: not applicable: the results were about routing', /^line 4: .*none found \(interfaces-and-apis\)/],
    'G: none where a code belongs': ['- none: not applicable: nothing fitted', /^line 4: .*none found \(<domain>\)/],
    'D: a sentence of prose inside the section': ['Four fitting entries read:\n- GEN-5-ONE_JUDGE: applied: the parser', /^line 4: .*another heading/],
    'D: a remark after the verdicts': ['- GEN-5-ONE_JUDGE: applied: the parser\nBoth entries were read in full.', /^line 5: .*another heading/],
    'a query line outside a Queries list': ['- GEN-5-ONE_JUDGE: applied: the parser\n- project: "what broke"', /^line 5: .*Queries/],
    'an unquoted query in the Queries list': ['Queries:\n- project: what broke\n- GEN-5-ONE_JUDGE: applied: the parser', /^line 5: .*quoted/],
    'a verdict word that is not applied or not applicable': ['- GEN-5-ONE_JUDGE: considered: maybe', /^line 4: .*verdict.*applied or not applicable/],
    'a verdict with no explanation': ['- GEN-5-ONE_JUDGE: applied:', /^line 4: .*explanation/],
    'none found without its context': ['- none found', /^line 4: .*none found \(/],
  };
  for (const [name, [lines, message]] of Object.entries(refused)) {
    // A valid verdict after the refused line keeps the record from also failing as empty.
    const body = `## Design map\nDomains: testing-and-verification\nQueries: "check"\n${lines}\n- none found (design map): "check"\n\n## Tests\nPassed.\n`;
    const result = lintDesignMapRecord(body, { requiredDomains: [] });
    assert.equal(result.ok, false, name);
    assert.equal(result.errors.length, 1, `${name}: ${result.errors.join('\n')}`);
    assert.match(result.errors[0], message, name);
  }
  // A bare not applicable, with or without a reason, cannot satisfy a required record.
  const required = lintDesignMapRecord('## Design map\n- not applicable: documentation only\n', context);
  assert.equal(required.ok, false);
  assert.match(required.errors.join('\n'), /^line 2: .*required/m);
  // The Queries list rule does not let a domain-as-code line through, and the valid verdicts are still counted.
  const mixed = lintDesignMapRecord('## Design map\nQueries (project first):\n- project: "what broke"\n- interfaces-and-apis: not applicable: the results were about routing\n'
    + '- GEN-5-ONE_JUDGE: applied: the parser\n- none found (project map): "what broke"\n', { requiredDomains: [] });
  assert.equal(mixed.ok, false);
  assert.deepEqual(mixed.errors.map(e => e.slice(0, 7)), ['line 4:']);
  assert.match(mixed.errors[0], /none found \(interfaces-and-apis\)/);
  assert.equal(mixed.entries.length, 1);
  // A record with no verdict still fails as before.
  const empty = lintDesignMapRecord('## Design map\nDomains: testing-and-verification\nQueries: "check"\n\n## Tests\n', { requiredDomains: [] });
  assert.deepEqual(empty.errors, ['## Design map has no verdict entries']);
  // Through the CLI: the one bad line, its reason, exit 1.
  writeFileSync(f.body, '## Design map\n- interfaces-and-apis: not applicable: the results were about routing\n- GEN-5-ONE_JUDGE: applied: the parser\n');
  const r = f.run('--body-file', f.body, '--format-only');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /design-map check-pr: line 2: .*none found \(interfaces-and-apis\)/);
  assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
});

// T-MW2ALAIIIM2N: on #1100 and five more sampled runs the record was pasted with the fence around the brief's example,
// and the lint printed only that the record had no verdicts. A fenced record with its heading inside passed unlinted.
test('a fenced design-map record is named as fenced', t => {
  const f = fixture(t);
  const record = 'Domains: testing-and-verification\nQueries: "check"\n- GEN-5-ONE_JUDGE: applied: the parser\n';
  const fenced = {
    'the fence under an unfenced heading': ['## Summary\nx\n\n## Design map\n```text\n' + record + '```\n\n## Tests\nok\n', 5],
    'a fence that repeats the heading inside it': ['## Summary\nx\n\n## Design map\n```text\n## Design map\n' + record + '```\n\n## Tests\nok\n', 5],
    "the brief's example as it stands, heading inside the fence": ['## Summary\nx\n\n```text\n## Design map\n' + record + '```\n\n## Tests\nok\n', 4],
    'a tilde fence with the heading inside it, nothing else in the body': ['~~~\n## Design map\n' + record + '~~~\n', 1],
    'a fence after a valid verdict': ['## Design map\n- GEN-5-ONE_JUDGE: applied: the parser\n```\n- none found (project map): "check"\n```\n', 3],
  };
  for (const [name, [body, line]] of Object.entries(fenced)) {
    for (const options of [{ requiredDomains: [] }, context]) {
      const result = lintDesignMapRecord(body, options);
      assert.equal(result.ok, false, name);
      assert.equal(result.errors.length, 1, `${name}: ${result.errors.join('\n')}`);
      assert.match(result.errors[0], new RegExp(`^line ${line}: .*code fence.*remove the fence`), name);
      assert.doesNotMatch(result.errors[0], /no verdict entries|missing required/, name);
    }
    writeFileSync(f.body, body);
    const r = f.run('--body-file', f.body, '--format-only');
    assert.equal(r.status, 1, name);
    assert.match(r.stderr, new RegExp(`design-map check-pr: line ${line}: .*code fence`), name);
  }
  // A fenced example quoted under another heading does not stand in for, or hide, the real record.
  const quoted = '## Brief\n```text\n## Design map\n- <CODE>: applied: <where>\n```\n\n## Design map\n' + record + '\n## Tests\nok\n';
  const result = lintDesignMapRecord(quoted, context);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.entries.length, 1);
  // Without any record, a body with no fence still reports the absence as before.
  assert.deepEqual(lintDesignMapRecord('## Summary\nx\n', context).errors, ['missing required ## Design map section']);
});
