import test from 'node:test';
import assert from 'node:assert/strict';
import { renderEinsteinBrief } from '../ops/einstein_brief.mjs';
import { parseProposals } from '../ops/einstein_pool.mjs';
import { readFileSync } from 'node:fs';

const note = `---
run: run-one
lenses: [verification-gaps]
why: Strong signal and little recent coverage
---
# Einstein proposals
## Scan
Inspected checks and history.
## Problems
\`\`\`yaml
- id: P1
  title: An unproved assertion
  lens: verification-gaps
  family: verification
  statement: A check omits the stated behaviour (tests/check.mjs:12).
  hypothesis: The fixture never exercises failure.
  test_result: A read-only trace confirms the missing input.
  impact: One affected check; wider coverage unknown.
  confidence: high, direct trace
  rank: 1
  solutions:
    - option: Add a discriminating fixture
      recommended: true
      executable_by_ai: yes — a bounded fixture with an independent check
    - option: Replace the check
      recommended: false
      executable_by_ai: partly — operator selects the assertion
    - option: Do nothing
      recommended: false
      executable_by_ai: no — operator accepts the consequence
  verdict: proposed, awaiting operator qualification
\`\`\`
## Refutations
The competing cause was refuted.
## Socrates
Each finding has a disposition.
`;

test('the scientific brief includes coverage, repeats, evidence, alternatives and one cross-provider critique', () => {
  const brief = renderEinsteinBrief({ provider: 'codex', main: '/repo', run: 'run-one', runDir: '/ideas/einstein/run-one', pool: '/ideas/einstein', ops: '/orbit/ops', project: { name: 'fixture', backlog: { cli: 'ops/backlog_cli.mjs', dir: 'backlog' } }, recent: [{ id: 'old', lenses: ['hotspots'], outcome: 'none' }], socratesProfile: 'precise', lens: 'verification-gaps' });
  for (const phrase of ['docs/research/einstein-method.md', 'signal scan', 'recent coverage', 'hotspots', 'old', 'forced', 'list --json', 'archive', 'ledger(backlogOf()).all', 'rejected', 'refuted', 'observe', 'define', 'hypothesise', 'test', 'measure', 'rank', 'pairwise', 'at least two', 'doing nothing', 'solution unknown: investigate', 'Executable by AI', 'yes, partly or no', 'evidence for every claim', 'PROPOSALS.md', 'No recommendations', 'finding', 'disposition', 'Markdown', 'never mint']) assert.ok(brief.includes(phrase), phrase);
  assert.match(brief, /once/);
});

// T-MW1GMTFSD3XN: the investigator's sandbox cannot run socrates.mjs with the other provider's login (run
// 2026-11-04-signal-scan-8cde3701 failed at start-up), so the brief names the host-side review tool instead.
test('the Einstein brief names the review tool and not the socrates script', () => {
  for (const [provider, other, tool] of [['claude', 'Codex', 'mcp__socrates__review'], ['codex', 'Claude', 'review']]) {
    for (const socratesProfile of [null, 'precise']) {
      const brief = renderEinsteinBrief({ provider, main: '/repo', run: 'r', runDir: '/ideas/einstein/r', pool: '/ideas/einstein', ops: '/orbit/ops', socratesProfile });
      const section = brief.split('## Socrates\n')[1].split('\n\n## ')[0];
      assert.ok(section.includes(tool), `${provider}: names ${tool}`);
      assert.match(section, /`socrates` MCP server/);
      assert.ok(section.includes('file set to /ideas/einstein/r/SHORTLIST.md'), `${provider}: the tool's one argument`);
      assert.ok(section.includes(other), `${provider}: the other provider reviews`);
      assert.doesNotMatch(section, /node .*socrates\.mjs|--reviewer|--file|--context/, `${provider}: no shell command`);
      assert.match(section, /do not run socrates\.mjs from the shell/i);
      assert.match(section, /once/); assert.match(section, /disposition/);
      assert.match(section, /refuses or the review fails.*record the failure and the reason/s);
      assert.match(section, socratesProfile ? /profile precise/ : /default profile/);
    }
  }
});

test('Claude uses the other critic and the default Socrates profile when no override is given', () => {
  const brief = renderEinsteinBrief({ provider: 'claude', main: '/repo', run: 'r', runDir: '/ideas/einstein/r', pool: '/ideas/einstein', ops: '/orbit/ops' });
  assert.match(brief, /asks Codex for one critique turn/);
  assert.match(brief, /Socrates' default profile/);
  assert.doesNotMatch(brief, /--profile/);
});

test('parseProposals keeps all problem and option fields', () => {
  const p = parseProposals(note);
  assert.equal(p.run, 'run-one'); assert.deepEqual(p.lenses, ['verification-gaps']);
  const problem = p.problems[0];
  assert.deepEqual(Object.keys(problem), ['id', 'title', 'lens', 'family', 'statement', 'hypothesis', 'test_result', 'impact', 'confidence', 'rank', 'solutions', 'verdict']);
  assert.equal(problem.rank, 1); assert.equal(problem.solutions.length, 3);
  assert.equal(problem.solutions[0].recommended, true);
  assert.match(problem.solutions[2].executable_by_ai, /^no/);
});

test('a confirmed problem without a known solution remains in the pool', () => {
  const unknown = note.replace(/  solutions:[\s\S]*?  verdict:/, '  solutions: []\n  verdict:').replace('proposed, awaiting operator qualification', '"confirmed; solution unknown: investigate"');
  const p = parseProposals(unknown);
  assert.equal(p.problems.length, 1); assert.deepEqual(p.problems[0].solutions, []);
  assert.match(p.problems[0].verdict, /solution unknown/);
});

test('no recommendations is explicit; malformed or incomplete notes fail rather than appearing empty', () => {
  const empty = note.replace(/## Problems[\s\S]*?## Refutations/, '## Problems\nNo recommendations\n## Refutations');
  assert.deepEqual(parseProposals(empty).problems, []);
  for (const bad of ['', note.replace('run: run-one', 'run: []'), note.replace('lenses: [verification-gaps]', 'lenses: none'), note.replace('  hypothesis: The fixture never exercises failure.\n', ''), note.replace('recommended: true', 'recommended: perhaps'), note.replace('yes — a bounded', 'maybe — a bounded'), note.replace('- id: P1', '- id: P1\n  id: P2'), note.replace('## Problems', '## Something else')]) assert.throws(() => parseProposals(bad));
  assert.equal(parseProposals(note.replace('An unproved assertion', 'No recommendations would be premature')).problems.length, 1);
});

test('an Executable by AI label may follow its word with a full stop or comma, as a real run wrote it', () => {
  // A 2026-10-15 run wrote "yes. A bounded reader…" and "yes, with uncertainty: …"; rejecting the whole run over
  // that punctuation discarded every proposal. The word and a reason are still required.
  for (const label of ['yes. A bounded reader plus fixture transcripts', 'yes, with uncertainty: whether the hook exposes origin',
    'partly. AI builds the command; only the operator logs minutes', 'no. No implementation action'])
    assert.equal(parseProposals(note.replace('yes — a bounded fixture with an independent check', JSON.stringify(label))).problems.length, 1, label);
  for (const bad of ['yes.', 'yes,', 'yesterday — a bounded fixture', 'yes a bounded fixture'])
    assert.throws(() => parseProposals(note.replace('yes — a bounded fixture with an independent check', JSON.stringify(bad))), undefined, bad);
});

test('multiple proposal lists, contradictory outcomes and missing fixed sections are rejected', () => {
  const block = note.match(/```yaml[\s\S]*?```/)[0];
  for (const malformed of [note.replace('## Refutations', block.replace('id: P1', 'id: P2')+'\n## Refutations'), note.replace('## Refutations', 'No recommendations\n## Refutations'), note.replace('## Scan', '## Extra'), note.replace('## Socrates', '## Extra'), note.replace('## Refutations', '## Extra'), note.replace('lenses: [verification-gaps]', 'lenses: []')]) assert.throws(() => parseProposals(malformed));
});

// The brief is the producer and parseProposals the consumer of PROPOSALS.md. These cases build notes only from what
// renderEinsteinBrief renders, found by the purpose the brief gives each example, so an instruction or example the
// parser would reject cannot pass CI on hand-written fixtures alone (BF-MV8R40LVBSF8).
const renderFor = provider => renderEinsteinBrief({ provider, main: '/repo', run: 'run-one', runDir: '/ideas/einstein/run-one', pool: '/ideas/einstein', ops: '/orbit/ops', project: { name: 'fixture', backlog: { cli: 'ops/backlog_cli.mjs', dir: 'backlog' } }, lens: 'verification-gaps' });

test('Authority gives investigators both retained program history and drain run evidence', () => {
  for (const provider of ['claude', 'codex']) {
    const authority = renderFor(provider).split('## Authority\n')[1].split('\n\n## Method')[0];
    for (const path of ['<state>/chain/<run>/log.jsonl', '<state>/programs/<id>/log.jsonl',
      '<state>/programs/<id>/program.json', '<state>/drain/<id>/report.json',
      '<state>/drain/<id>/attempts.jsonl', '<state>/dispatch/<run>/evidence.json']) {
      assert.ok(authority.includes(path), `${provider}: ${path}`);
    }
    assert.match(authority, /program records stay as history after retirement/);
    assert.match(authority, /follow each attempt's run_dir/);
    assert.match(authority, /Missing records or null\/missing costs mean unknown coverage, never zero spend/);
  }
});

function renderedContract(brief) {
  const find = (re, what) => { const m = brief.match(re); assert.ok(m, `the rendered brief supplies ${what}`); return m[1]; };
  const example = purpose => find(new RegExp(`${purpose}[^\\n]*:\\n\`\`\`yaml\\n([\\s\\S]*?)\`\`\``), `an example ${purpose.toLowerCase()}`);
  return {
    front: find(/YAML front matter:\n(---\n[\s\S]*?\n---\n# Einstein proposals)\n/, 'its provenance front matter'),
    sections: find(/Use these fixed sections: (## [^.]+)\./, 'its fixed sections').split(', '),
    record: example('A proposal record'),
    unknown: example('An unknown-solution record'),
    none: find(/exact line '([^']+)' under Problems/, 'its No recommendations line'),
  };
}
const fence = yaml => `\`\`\`yaml\n${yaml}\`\`\``;
function noteFrom(c, problems) {
  return `${c.front}\n${c.sections.map(s => `${s}\n${s === '## Problems' ? problems : 'Evidence for this section.'}`).join('\n')}\n`;
}

for (const provider of ['claude', 'codex']) {
  test(`BF-MV8R40LVBSF8 (${provider}): the rendered unknown-solution example parses as a retained problem with no solutions`, () => {
    const brief = renderFor(provider);
    assert.ok(brief.includes('solutions: []'), 'the brief names solutions: []');
    assert.ok(brief.includes('verdict: "solution unknown: investigate"'), 'the brief names the quoted investigation verdict');
    const c = renderedContract(brief);
    const p = parseProposals(noteFrom(c, fence(c.unknown)));
    assert.equal(p.problems.length, 1);
    assert.deepEqual(p.problems[0].solutions, []);
    assert.equal(p.problems[0].verdict, 'solution unknown: investigate');
  });

  test(`BF-MV8R40LVBSF8 (${provider}): the rendered proposal and No recommendations examples parse, and colon-space values survive`, () => {
    const brief = renderFor(provider);
    assert.match(brief, /nothing else under Problems: no prose before, between or after the list/);
    assert.match(brief, /contains ": ".*quote it.*or write it as a block scalar/);
    const c = renderedContract(brief);
    assert.deepEqual(c.sections, ['## Scan', '## Problems', '## Refutations', '## Socrates']);
    const p = parseProposals(noteFrom(c, fence(c.record)));
    assert.equal(p.run, 'run-one'); assert.deepEqual(p.lenses, ['verification-gaps']);
    assert.equal(p.problems.length, 1);
    const [problem] = p.problems;
    for (const field of ['id', 'title', 'lens', 'family', 'statement', 'hypothesis', 'test_result', 'impact', 'confidence', 'rank', 'verdict']) assert.ok(problem[field], field);
    assert.deepEqual(problem.solutions.map(s => [s.recommended, s.executable_by_ai.match(/^\w+/)[0]]), [[true, 'yes'], [false, 'partly'], [false, 'no']]);
    // Both documented forms of a value containing ": ": the block scalar in the record, the quotes in the unknown one.
    assert.match(c.record, /test_result: \|-?\n/); assert.match(problem.test_result, /: /);
    assert.match(c.unknown, /verdict: "solution unknown: investigate"/);
    assert.deepEqual(parseProposals(noteFrom(c, c.none)).problems, []);
  });

  test(`BF-MV8R40LVBSF8 (${provider}): notes that stray from the rendered contract are rejected`, () => {
    const c = renderedContract(renderFor(provider));
    const proposed = c.unknown.replace('verdict: "solution unknown: investigate"', 'verdict: proposed, awaiting operator qualification');
    assert.notEqual(proposed, c.unknown);
    const cases = {
      'empty solutions with a proposed verdict, the phrase only in another field': fence(proposed.replace(/^(\s*statement: ).*$/m, '$1"Confirmed; solution unknown: investigate"')),
      'an unquoted colon-space value': fence(c.unknown.replace('"solution unknown: investigate"', 'solution unknown: investigate')),
      'prose before the list': `Ranked by impact.\n${fence(c.record)}`,
      'prose after the list': `${fence(c.record)}\nSee Refutations.`,
      'a missing required field': fence(c.record.replace(/^\s*hypothesis: .*\n/m, '')),
      'two lists': `${fence(c.record)}\n${fence(c.unknown)}`,
      'a list and No recommendations': `${fence(c.record)}\n${c.none}`,
    };
    for (const [name, problems] of Object.entries(cases)) assert.throws(() => parseProposals(noteFrom(c, problems)), undefined, name);
  });
}

test('BF-MV8R40LVBSF8: the brief agrees with the PROPOSALS.md format in docs/EINSTEIN.md', () => {
  const doc = readFileSync(new URL('../docs/EINSTEIN.md', import.meta.url), 'utf8');
  const brief = renderFor('claude');
  for (const phrase of ['solutions: []', 'verdict: "solution unknown: investigate"', 'No recommendations', 'block scalar']) {
    assert.ok(doc.includes(phrase), `docs: ${phrase}`); assert.ok(brief.includes(phrase), `brief: ${phrase}`);
  }
  for (const s of renderedContract(brief).sections) assert.ok(doc.includes(`**${s.slice(3)}:**`), s);
});


test('chain evidence links version counts to local unit traces with --units', () => {
  const brief = renderEinsteinBrief({ provider: 'codex', main: '/repo', run: 'one', runDir: '/ideas/one', pool: '/ideas', ops: '/repo/ops' });
  assert.match(brief, /orbit chain briefs-report --units/);
  assert.match(brief, /brief version.s counts.*handover, agent log and PR/);
  assert.match(brief, /paths are this machine.s/);
});

test('parseProposals carries a falsifier mapping or a none reason and refuses any other shape', () => {
  const withField = value => note.replace('  rank: 1', `  falsifier: ${JSON.stringify(value)}\n  rank: 1`);
  for (const value of [{ command: 'git log -1', baseline: 'abc123', window: 'HEAD abc on 2026-11-01' }, 'none — needs field observation'])
    assert.deepEqual(parseProposals(withField(value)).problems[0].falsifier, value);
  for (const value of [3, null, [], {}, { command: 'git log -1', baseline: 'abc' }, { command: 'git log -1', baseline: 'abc', window: '' }, { command: 'git log -1', baseline: 'abc', window: 'HEAD', extra: true }, 'none — ', 'unmeasurable'])
    assert.throws(() => parseProposals(withField(value)), /invalid falsifier/);
  assert.equal('falsifier' in parseProposals(note).problems[0], false);
  const c = renderedContract(renderFor('codex'));
  assert.equal(typeof parseProposals(noteFrom(c, fence(c.record))).problems[0].falsifier.command, 'string');
  assert.match(parseProposals(noteFrom(c, fence(c.unknown))).problems[0].falsifier, /^none — /);
});

test('the brief names OUTCOMES.md and asks for the raw files', () => {
  const brief = renderFor('codex');
  assert.ok(brief.indexOf('/ideas/einstein/*/OUTCOMES.md') < brief.indexOf('## Repeat check'));
  for (const phrase of ["operator's verdicts with reasons", "graduated task's landing state", 'raw files and the traces themselves rather than a summary', 'write your own reading of them in SHORTLIST.md']) assert.ok(brief.includes(phrase), phrase);
});

for (const provider of ['claude', 'codex']) {
  test(`${provider}: cross-run skill candidates require shared procedures in at least three runs`, () => {
    const brief = renderFor(provider);
    const mining = brief.split('## Cross-run skill candidates\n')[1]?.split('\n\n## ')[0];
    assert.ok(mining, 'the rendered brief gives Einstein the mining rule');
    for (const phrase of ['portable SKILL.md skill candidate', 'only when 3 or more distinct runs',
      'same multi-step discovery or repair sequence', 'deterministic code, hooks, or launch-selected packs',
      'Cite each run id', 'why each automation alternative is insufficient', 'PROPOSALS.md']) {
      assert.ok(mining.includes(phrase), phrase);
    }
  });

  test(`${provider}: insufficient or missing cross-run traces cannot justify a skill candidate or implementation`, () => {
    const brief = renderFor(provider);
    const mining = brief.split('## Cross-run skill candidates\n')[1]?.split('\n\n## ')[0];
    assert.ok(mining);
    assert.match(mining, /Fewer than 3 runs or missing traces.*do not propose a skill candidate/);
    assert.match(mining, /Missing evidence is unknown coverage/);
    assert.match(mining, /never author or install a skill or edit plugin\/skills\//);
    assert.match(brief, /Write any Markdown you want only in the Run folder/);
  });
}
