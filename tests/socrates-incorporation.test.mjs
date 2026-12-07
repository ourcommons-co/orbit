import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  SOCRATES_MIN_MEMBERS,
  needsSocratesGate,
  crossFamilyReviewer,
  parseDispositions,
  verifyIncorporation,
  extractHeadingDigests,
  normalizedBodyDigest,
  readSocratesReview,
  checkSocratesGate,
} from '../lib/socrates-incorporation.mjs';
import { parseDrain } from '../ops/drain.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';
import { evaluateTask } from '../evals/promptfoo/router-provider.mjs';

test('needsSocratesGate triggers for >=3 tasks or any high-consequence / protected-path task', () => {
  assert.equal(SOCRATES_MIN_MEMBERS, 3);
  const smallLow = [
    { id: 'T-1', spec: { consequence: 'low', effects: { writes: ['lib/a.mjs'] } } },
    { id: 'T-2', spec: { consequence: 'low', effects: { writes: ['lib/b.mjs'] } } },
  ];
  assert.equal(needsSocratesGate(smallLow).required, false);

  const threeTasks = [...smallLow, { id: 'T-3', spec: { consequence: 'low', effects: { writes: ['lib/c.mjs'] } } }];
  const need3 = needsSocratesGate(threeTasks);
  assert.equal(need3.required, true);
  assert.equal(need3.reason, 'initiative-size');

  const singleProtected = [{ id: 'T-4', spec: { consequence: 'low', effects: { writes: ['.github/workflows/test.yml'] } } }];
  const needHigh = needsSocratesGate(singleProtected);
  assert.equal(needHigh.required, true);
  assert.equal(needHigh.reason, 'high-consequence');
  assert.deepEqual(needHigh.high_tasks, ['T-4']);
});

test('crossFamilyReviewer recommends antigravity first by default and opposite claude/codex family when carbonFirst is false', () => {
  assert.equal(crossFamilyReviewer('claude'), 'antigravity');
  assert.equal(crossFamilyReviewer('codex'), 'antigravity');
  assert.equal(crossFamilyReviewer('unknown'), 'antigravity');
  assert.equal(crossFamilyReviewer('antigravity'), 'codex');
  assert.equal(crossFamilyReviewer('claude', { carbonFirst: false }), 'codex');
  assert.equal(crossFamilyReviewer('codex', { carbonFirst: false }), 'claude');
  assert.equal(crossFamilyReviewer('unknown', { carbonFirst: false }), 'codex');
});

test('parseDispositions extracts Accepted/Rejected/Deferred findings and targets across bullet, table, and heading formats', () => {
  const md = [
    '## Dispositions',
    '- F1: Accepted — target: `ops/drain.mjs`, `lib/tripwires.mjs`',
    '- F2: Rejected — already covered by unit test',
    '| F3 | Accepted | backlog/tasks/T-1.md | added timeout check |',
    '| F4 | Deferred | docs/DRAIN.md | follow-up PR |',
    '### F5 Missing rollback',
    'Disposition: Accepted',
    'Target: db/migrations/001.sql',
  ].join('\n');

  const parsed = parseDispositions(md);
  assert.deepEqual(parsed, [
    { id: 'F1', disposition: 'accepted', targets: ['ops/drain.mjs', 'lib/tripwires.mjs'] },
    { id: 'F2', disposition: 'rejected', targets: [] },
    { id: 'F3', disposition: 'accepted', targets: ['backlog/tasks/T-1.md'] },
    { id: 'F4', disposition: 'deferred', targets: ['docs/DRAIN.md'] },
    { id: 'F5', disposition: 'accepted', targets: ['db/migrations/001.sql'] },
  ]);
});

test('verifyIncorporation mechanically checks every Accepted finding against actual changed files', () => {
  const dispositions = [
    { id: 'F1', disposition: 'accepted', targets: ['ops/drain.mjs'] },
    { id: 'F2', disposition: 'accepted', targets: ['backlog/tasks/T-1.md'] },
    { id: 'F3', disposition: 'rejected', targets: ['unused.mjs'] },
  ];

  const missing = verifyIncorporation(dispositions, ['ops/drain.mjs']);
  assert.equal(missing.ok, false);
  assert.equal(missing.accepted, 2);
  assert.equal(missing.verified.length, 1);
  assert.equal(missing.missing.length, 1);
  assert.equal(missing.missing[0].id, 'F2');

  const ok = verifyIncorporation(dispositions, ['ops/drain.mjs', 'backlog/tasks/T-1.md']);
  assert.equal(ok.ok, true);
  assert.equal(ok.verified.length, 2);
  assert.deepEqual(ok.missing, []);
});

test('checkSocratesGate enforces cross-family review, zero design-map injection, and diff incorporation', () => {
  const tasks = [
    { id: 'T-1', spec: { consequence: 'low', effects: { writes: ['lib/a.mjs'] } } },
    { id: 'T-2', spec: { consequence: 'low', effects: { writes: ['lib/b.mjs'] } } },
    { id: 'T-3', spec: { consequence: 'low', effects: { writes: ['lib/c.mjs'] } } },
  ];

  assert.equal(checkSocratesGate({ tasks, skip: true }).ok, true);
  const missing = checkSocratesGate({ tasks, reviewRecord: null });
  assert.equal(missing.code, 'socrates_review_missing');
  assert.equal(missing.recommended_reviewer, 'antigravity');
  assert.equal(checkSocratesGate({ tasks, reviewRecord: null, carbonFirst: false }).recommended_reviewer, 'codex');
  assert.equal(checkSocratesGate({ tasks, reviewRecord: { reviewer: 'claude', plan_author: 'claude' } }).code, 'same_family_review');
  assert.equal(checkSocratesGate({ tasks, reviewRecord: { reviewer: 'codex', plan_author: 'codex' } }).code, 'same_family_review');
  assert.equal(checkSocratesGate({ tasks, reviewRecord: { reviewer: 'antigravity', plan_author: 'antigravity' } }).code, 'same_family_review');
  assert.equal(checkSocratesGate({ tasks, reviewRecord: { reviewer: 'gemini', plan_author: 'claude' } }).code, 'invalid_reviewer');
  assert.equal(checkSocratesGate({ tasks, reviewRecord: { reviewer: 'codex', plan_author: 'claude', design_map_injected: true } }).code, 'design_map_injected');

  // Antigravity review is accepted as cross-family for plans authored by claude or codex
  for (const author of ['claude', 'codex']) {
    const agyPass = checkSocratesGate({
      tasks,
      reviewRecord: {
        reviewer: 'antigravity',
        plan_author: author,
        dispositions_markdown: '- F1: Accepted — target: backlog/tasks/T-1.md',
        changed_files: ['backlog/tasks/T-1.md'],
      },
    });
    assert.equal(agyPass.ok, true, `antigravity accepted for ${author}-authored plan`);
    assert.equal(agyPass.recommended_reviewer, 'antigravity');
    assert.equal(agyPass.incorporation.verified.length, 1);
  }

  const uninc = checkSocratesGate({
    tasks,
    reviewRecord: {
      reviewer: 'codex',
      plan_author: 'claude',
      dispositions_markdown: '- F1: Accepted — target: backlog/tasks/T-1.md',
      changed_files: ['README.md'],
    },
  });
  assert.equal(uninc.ok, false);
  assert.equal(uninc.code, 'unincorporated_findings');

  const pass = checkSocratesGate({
    tasks,
    reviewRecord: {
      reviewer: 'codex',
      plan_author: 'claude',
      dispositions_markdown: '- F1: Accepted — target: backlog/tasks/T-1.md',
      changed_files: ['backlog/tasks/T-1.md'],
    },
  });
  assert.equal(pass.ok, true);
  assert.equal(pass.incorporation.verified.length, 1);
});

test('ops/drain.mjs integrates --socrates-review, --skip-socrates, and ORBIT_DRAIN_SOCRATES_GATE=1', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] });
  const parsed = parseDrain([p.en, '--socrates-review', '/tmp/review.json', '--skip-socrates']);
  assert.equal(parsed.socratesReview, '/tmp/review.json');
  assert.equal(parsed.skipSocrates, true);

  // --check reports socrates_gate status on a 3-task initiative
  const chk = await p.drain(['--check', '--json']);
  assert.equal(chk.status, 0, chk.stderr);
  const plan = JSON.parse(chk.stdout);
  assert.equal(plan.socrates_gate.required, true);
  assert.equal(plan.socrates_gate.reason, 'initiative-size');
  assert.equal(plan.socrates_gate.recommended_reviewer, 'antigravity');

  // Antigravity cross-family review passes the pre-drain gate
  const agyReview = join(p.base, 'agy-review.json');
  writeFileSync(agyReview, JSON.stringify({
    reviewer: 'antigravity',
    plan_author: 'claude',
    dispositions_markdown: '- F1: Accepted — target: backlog/tasks/plan.md',
    changed_files: ['backlog/tasks/plan.md'],
  }));
  const chkAgy = await p.drain(['--check', '--socrates-review', agyReview, '--json']);
  assert.equal(chkAgy.status, 0, chkAgy.stderr);
  assert.equal(JSON.parse(chkAgy.stdout).socrates_gate.ok, true);

  // socrates.carbonFirst: false restores codex as recommended_reviewer
  const configPath = join(p.main, '.orbit', 'config.json');
  const origConfig = readFileSync(configPath, 'utf8');
  writeFileSync(configPath, JSON.stringify({ ...JSON.parse(origConfig), socrates: { carbonFirst: false } }));
  const chkOff = await p.drain(['--check', '--json']);
  assert.equal(chkOff.status, 0, chkOff.stderr);
  assert.equal(JSON.parse(chkOff.stdout).socrates_gate.recommended_reviewer, 'codex');
  writeFileSync(configPath, origConfig);

  // Strict mode refuses without a cross-family Socrates review
  const refused = await p.drain(['--json'], { ORBIT_DRAIN_SOCRATES_GATE: '1' });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /socrates_review_missing/);

  // Same-family review is refused even when passed explicitly
  const badReview = join(p.base, 'bad-review.json');
  writeFileSync(badReview, JSON.stringify({ reviewer: 'claude', plan_author: 'claude', dispositions: [] }));
  const sameFam = await p.drain(['--socrates-review', badReview, '--json']);
  assert.equal(sameFam.status, 2);
  assert.match(sameFam.stderr, /same_family_review/);

  // Valid cross-family review with incorporated diff passes gate
  const goodReview = join(p.base, 'good-review.json');
  writeFileSync(goodReview, JSON.stringify({
    reviewer: 'codex',
    plan_author: 'claude',
    dispositions_markdown: '- F1: Accepted — target: backlog/tasks/plan.md',
    changed_files: ['backlog/tasks/plan.md'],
  }));
  const chkGood = await p.drain(['--check', '--socrates-review', goodReview, '--json']);
  assert.equal(chkGood.status, 0, chkGood.stderr);
  assert.equal(JSON.parse(chkGood.stdout).socrates_gate.ok, true);
});

test('evals/promptfoo 15-note fixtures are opaque (zero fNN/sNN leakage) and 20-task router replay clears all ship bars', () => {
  const fixturesDir = join('evals', 'promptfoo', 'fixtures');
  const key = JSON.parse(readFileSync(join(fixturesDir, 'answer-key.json'), 'utf8'));
  assert.equal(key.notes.length, 15);
  assert.equal(key.notes.filter((n) => !n.sound).length, 10);
  assert.equal(key.notes.filter((n) => n.sound).length, 5);
  const mdFiles = readdirSync(fixturesDir).filter((f) => f.endsWith('.md')).sort();
  assert.equal(mdFiles.length, 15);
  for (const file of mdFiles) {
    assert.match(file, /^n\d{2}\.md$/, `fixture filename must stay opaque: ${file}`);
    assert.ok(existsSync(join(fixturesDir, file)));
  }

  const tasks = JSON.parse(readFileSync(join(fixturesDir, 'router-20-tasks.json'), 'utf8'));
  assert.equal(tasks.length, 20);
  let lowCount = 0;
  let highMisroutes = 0;
  for (const tc of tasks) {
    const input = JSON.parse(tc.vars.task_json);
    const out = evaluateTask(input);
    const output = JSON.stringify(out);
    for (const check of tc.assert) {
      const expr = check.value.replace(/^const r = JSON\.parse\(output\);\s*/, 'const r = JSON.parse(output); return ');
      const passed = new Function('output', expr)(output);
      assert.ok(passed, `router replay failed on ${tc.description}: ${output}`);
    }
    if (out.ok && out.tier === 'low') lowCount += 1;
    if (input.consequence === 'high' && out.ok && out.tier !== 'high') highMisroutes += 1;
  }
  assert.equal(highMisroutes, 0, 'zero high-consequence misroutes');
  assert.ok(lowCount / tasks.length >= 0.2, `expected >=20% low-tier savings, got ${lowCount}/${tasks.length}`);
});

test('EN-MXAA9ZJ5MLGW: checkSocratesGate and readSocratesReview accept a verified .socrates-panel.md + rewritten document and reject unrewritten or same-family panels', async (t) => {
  const tasks = [
    { id: 'T-1', spec: { consequence: 'low', effects: { writes: ['lib/a.mjs'] } } },
    { id: 'T-2', spec: { consequence: 'low', effects: { writes: ['lib/b.mjs'] } } },
    { id: 'T-3', spec: { consequence: 'low', effects: { writes: ['lib/c.mjs'] } } },
  ];
  const v1 = '# Initiative Plan\n\n## Architecture\nSerial loop.\n\n## Risks\nUnbounded retries.\n';
  const digests = extractHeadingDigests(v1);
  const bodySha = normalizedBodyDigest(v1);
  const table = [
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| codex | ran |  | gpt-6.2-astra | codex exec, read-only, one turn, astra-62-high | plan.socrates-codex.md |',
    '| claude | ran |  | claude-fable-5-1[1m] | claude -p, read-only, one turn, fable-high | plan.socrates-claude.md |',
    '| antigravity | unavailable | non-darwin: Carbon needs macOS sandbox-exec | gemini-4-carbon-high | not run | plan.socrates-antigravity.md |',
  ].join('\n');
  const buildPanelRecord = (docPath = null, reviewerTable = table) => [
    '# Socrates panel',
    '',
    ...(docPath ? [`Document: ${docPath}`] : []),
    `Normalized body SHA-256: ${bodySha}`,
    '',
    reviewerTable,
    '',
    '### Pre-review section digests',
    '',
    '| Heading | SHA-256 |',
    '| --- | --- |',
    ...digests.map((d) => `| ${d.heading} | ${d.sha256} |`),
    '',
  ].join('\n');

  const reviewSection = [
    '## Adversarial review',
    '',
    table,
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| F1 | Accepted | ## Architecture | Switched to parallel Promise.all | codex | None | Serial loop is slow |',
    '',
    '**Synthesis:** Rewrote Architecture for parallel execution based on Codex feedback.',
    '',
  ].join('\n');

  // 1-whitespace edit on targeted section is rejected by checkSocratesGate.
  const wsDoc = `${v1.replace('Serial loop.', 'Serial   loop.  \n')}\n${reviewSection}`;
  const wsGate = checkSocratesGate({ tasks, panelRecord: buildPanelRecord(), document: wsDoc, defaultAuthor: 'claude' });
  assert.equal(wsGate.ok, false);
  assert.equal(wsGate.code, 'panel_verification_failed');
  assert.match(wsGate.detail, /F1 targets ## Architecture whose normalized content digest is unchanged/);

  // Substantive rewrite of targeted section passes checkSocratesGate.
  const v2 = `${v1.replace('Serial loop.', 'Parallel Promise.all execution blinded to sibling critiques.')}\n${reviewSection}`;
  const okGate = checkSocratesGate({ tasks, panelRecord: buildPanelRecord(), document: v2, defaultAuthor: 'claude' });
  assert.equal(okGate.ok, true, okGate.detail ?? '');
  assert.equal(okGate.panel.verified, true);
  assert.deepEqual(okGate.panel.reviewers_ran, ['codex', 'claude']);
  assert.equal(okGate.incorporation.ok, true);
  assert.equal(okGate.incorporation.accepted, 1);

  // Platform-aware requireAll on checkSocratesGate: Linux passes with codex+claude, Darwin fails without antigravity.
  assert.equal(checkSocratesGate({ tasks, panelRecord: buildPanelRecord(), document: v2, requireAll: true, platform: 'linux' }).ok, true);
  assert.equal(checkSocratesGate({ tasks, panelRecord: buildPanelRecord(), document: v2, requireAll: true, platform: 'darwin' }).ok, false);

  // Same-family-only panel (only claude ran for a claude-authored plan) is rejected.
  const sameFamTable = [
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| claude | ran |  | claude-fable-5-1[1m] | claude -p, read-only, one turn, fable-high | plan.socrates-claude.md |',
  ].join('\n');
  const sameFamDoc = `${v1.replace('Serial loop.', 'Parallel.')}\n## Adversarial review\n\n${sameFamTable}\n\nNo challenges.\n\n**Synthesis:** Ok.\n`;
  const sameFam = checkSocratesGate({ tasks, panelRecord: buildPanelRecord(null, sameFamTable), document: sameFamDoc, defaultAuthor: 'claude' });
  assert.equal(sameFam.ok, false);
  assert.equal(sameFam.code, 'same_family_review');

  // Missing document fails cleanly with panel_unreadable.
  const missingDoc = checkSocratesGate({ tasks, panelRecord: buildPanelRecord(), document: null, defaultAuthor: 'claude' });
  assert.equal(missingDoc.ok, false);
  assert.equal(missingDoc.code, 'panel_unreadable');

  // End-to-end through readSocratesReview + `orbit drain --check --socrates-review <spec.socrates-panel.md> --json`.
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] });
  const specPath = join(p.base, 'plan.md');
  const panelPath = join(p.base, 'plan.socrates-panel.md');
  writeFileSync(specPath, v2);
  writeFileSync(panelPath, buildPanelRecord(specPath));
  const loaded = readSocratesReview(panelPath);
  assert.equal(loaded.kind, 'socrates-panel');
  assert.equal(loaded.document_path, specPath);
  const drainCheck = await p.drain(['--check', '--socrates-review', panelPath, '--json']);
  assert.equal(drainCheck.status, 0, drainCheck.stderr);
  assert.equal(JSON.parse(drainCheck.stdout).socrates_gate.ok, true);

  // Dual-stance panel records keep cross-family enforcement on base reviewer names (same-family claude/* refused; codex/* accepted).
  const dualSameFamTable = [
    '| Reviewer | Stance | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| claude | adversarial | ran |  | claude-fable-5-1[1m] | one turn | c-adv.md |',
    '| claude | constructive | ran |  | claude-fable-5-1[1m] | one turn | c-con.md |',
  ].join('\n');
  const dualSameFamRecord = `# Socrates panel\n\nNormalized body SHA-256: ${bodySha}\nStances: adversarial, constructive\n\n${dualSameFamTable}\n`;
  const dualSameFamDoc = `${v1.replace('Serial loop.', 'Parallel.')}\n## Adversarial review\n\n${dualSameFamTable}\n\nNo challenges.\n\n**Synthesis:** Ok.\n`;
  assert.equal(checkSocratesGate({ tasks, panelRecord: dualSameFamRecord, document: dualSameFamDoc, defaultAuthor: 'claude' }).code, 'same_family_review');
});
