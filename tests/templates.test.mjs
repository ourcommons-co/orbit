import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderZsh, renderCodex } from '../lib/templates.mjs';
import { KINDS, loadTemplates, section, TEMPLATE_DIR, TEMPLATES } from '../ops/templates.mjs';
import { createHash } from 'node:crypto';
import * as templates from '../ops/templates.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { YOLO_POINTER } from '../plugin/lib/autonomy.mjs';
import { resumeBrief } from '../ops/stranded_resume.mjs';
import { readLog, renderHandover } from '../chain/run.mjs';
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { projectDir } from '../plugin/lib/claude-paths.mjs';
import { spawnExited } from './helpers/child-status.mjs';
test('R11: generated paths round trip as literal shell and TOML data', () => {
  const root = '/tmp/space " quote $HOME $(exit 7) `exit 8` \\ end &';
  const script = renderZsh('export ORBIT_HOME="__ORBIT__"\nprintf %s "$ORBIT_HOME"', root);
  const r = spawnExited('sh', ['-c', script], { encoding: 'utf8' });
  assert.equal(r.status, 0); assert.equal(r.stdout, root);
  assert.deepEqual(JSON.parse(renderCodex('["__HOME__/notify.sh"]', root)), [root + '/notify.sh']);
  assert.throws(() => renderZsh('__ORBIT__', '/tmp/a\nb'));
});

// ── Task-kind templates (templates/kinds/, ops/templates.mjs; docs/TEMPLATES.md) ──

const KIND_ROOT = join(import.meta.dirname, '..');

test('kind templates: every file parses, each kind requires tags with text and a check hint, and both body sections exist', () => {
  const files = readdirSync(TEMPLATE_DIR).filter((f) => f.endsWith('.md')).sort();
  assert.deepEqual(files.map((f) => f.replace(/\.md$/, '')), [...KINDS].sort(), 'one kind per file');
  for (const k of ['feature', 'bugfix', 'refactor', 'docs', 'hook', 'ops-view']) assert.ok(KINDS.includes(k), k);
  for (const kind of KINDS) {
    const t = TEMPLATES[kind];
    assert.equal(t.kind, kind);
    assert.ok(t.required.length >= 1, `${kind}: at least one required tag`);
    for (const r of t.required) for (const f of ['tag', 'text', 'check_hint']) assert.ok(typeof r[f] === 'string' && r[f].trim(), `${kind}: ${r.tag} has ${f}`);
    assert.ok(t.required.some((r) => r.tag === 'suite-green'), `${kind} requires suite-green`);
    for (const s of ['Acceptance criteria', 'Tests that prove it']) assert.ok(section(kind, s)?.trim(), `${kind}: a "${s}" section`);
    // the models it names are real test files
    const models = [...section(kind, 'Tests that prove it').matchAll(/tests\/[\w./-]+\.test\.mjs/g)].map((m) => m[0]);
    assert.ok(models.length, `${kind} names a real test file as a model`);
    for (const m of models) assert.ok(existsSync(join(KIND_ROOT, m)), `${kind}: ${m} exists`);
  }
  assert.ok(TEMPLATES.bugfix.required.some((r) => r.tag === 'regression-test'), 'a bugfix requires a regression test');
});

test('docs template: current claims are checked and proposed interfaces must be marked', () => {
  const criteria = section('docs', 'Acceptance criteria').replace(/\s+/g, ' ');
  assert.match(criteria, /A doc that names a proposed interface marks it \*\*proposed\*\*/);
  assert.match(criteria, /docs-accurate criterion checks current claims, and checks that each proposed one is marked so/);
  assert.deepEqual(TEMPLATES.docs.required.map(r => r.tag), ['docs-accurate', 'suite-green']);
});

test('docs template: heading-only checks label the substance as a pull-request review item', (t) => {
  const criteria = section('docs', 'Acceptance criteria').replace(/\s+/g, ' ');
  assert.match(criteria, /When minting a criterion whose check only greps for a heading.*mark it as a review item in the criterion text/);
  assert.match(criteria, /Say explicitly that the substance is reviewed in the pull request, not proven by the check/);
  assert.match(criteria, /Good: "Review item: findings\.md has a Findings section; its substance is reviewed in the pull request, not proven by the check\."/);
  assert.match(criteria, /Bad: "findings\.md contains complete, correct findings\."/);
  assert.match(criteria, /passes even if the section is empty or wrong/);
  const checks = [...criteria.matchAll(/Check: `(grep -q '\^## Findings' findings\.md)`/g)].map(m => m[1]);
  assert.equal(checks.length, 2, 'both examples use the same heading-only check');

  // Run the documented check: an empty section passes, so content still needs review.
  const dir = mkdtempSync(join(tmpdir(), 'orbit-docs-heading-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [content, expected] of [['## Findings\n', 0], ['## Findings\nUnsupported claim.\n', 0], ['## Other\n', 1]]) {
    writeFileSync(join(dir, 'findings.md'), content);
    const r = spawnExited('sh', ['-c', checks[0]], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, expected, r.stderr);
  }
});

test('bugfix template supplies seven ordered steps from reproduction to recording the cause', () => {
  const how = section('bugfix', 'How');
  assert.ok(how, 'bugfix has a How section');
  const steps = how.split(/\n(?=\d+\. )/).map((s) => s.replace(/\s+/g, ' '));
  assert.equal(steps.length, 7);
  const actions = [
    /reproduce.*parent commit.*before any fix/i,
    /localise.*file:line.*log line/i,
    /one root-cause hypothesis.*task.*before changing code/i,
    /fix/i,
    /regression test.*fails.*before.*passes.*after/i,
    /siblings.*same pattern.*found work/i,
    /cause.*task body/i,
  ];
  steps.forEach((step, i) => {
    assert.ok(step.startsWith(`${i + 1}. `), 'steps are numbered in order');
    assert.match(step, actions[i]);
  });
  assert.deepEqual(TEMPLATES.bugfix.required.map((r) => r.tag), ['regression-test', 'suite-green']);
});

test('NF-MV7HZZWWS599 (presence-only): the bugfix template runs the whole suite once, at the end of the unit', () => {
  assert.match(section('bugfix', 'How').replace(/\s+/g, ' '), /the whole suite runs once, at the end of the unit \(the unit brief's rule\), not after each edit/);
});

test('EN-MXAA9Z5OQAJ3: bugfix template and dispatch briefs direct Claude, Codex, and Antigravity workers to systematic-debugging', () => {
  const how = section('bugfix', 'How').replace(/\s+/g, ' ');
  assert.match(how, /\$ORBIT_HOME\/plugin\/skills\/systematic-debugging\/SKILL\.md.*boundary\/multi-process.*Claude, Codex, Antigravity/);
  assert.match(how, /`systematic-debugging` mandatorily before any 2nd hypothesis attempt/);
  const bugTask = { id: 'BF-ABCDEFGHIJKL', title: 'Fix boundary bug', kind: 'bugfix', acceptance_criteria: [] };
  const featTask = { id: 'NF-ABCDEFGHIJKL', title: 'Add feature', kind: 'feature', acceptance_criteria: [] };
  const env = withoutOrbitEnv();
  for (const provider of ['claude', 'codex', 'antigravity']) {
    const r = spawnExited(process.execPath, [join(KIND_ROOT, 'ops/task_brief.mjs'), bugTask.id, provider, KIND_ROOT], {
      input: JSON.stringify({ data: [bugTask] }), env, encoding: 'utf8',
    });
    assert.equal(r.status, 0, `${provider}: ${r.stderr}`);
    assert.match(r.stdout, /\$ORBIT_HOME\/plugin\/skills\/systematic-debugging\/SKILL\.md/, `${provider}: carries skill path`);
    assert.match(r.stdout, /`systematic-debugging` mandatorily before any 2nd hypothesis attempt/, `${provider}: mandates before 2nd hypothesis`);
  }
  const feat = spawnExited(process.execPath, [join(KIND_ROOT, 'ops/task_brief.mjs'), featTask.id, 'antigravity', KIND_ROOT], {
    input: JSON.stringify({ data: [featTask] }), env, encoding: 'utf8',
  });
  assert.equal(feat.status, 0, feat.stderr);
  assert.doesNotMatch(feat.stdout, /## How \(a bugfix\)/, 'non-bugfix tasks do not inline bugfix How section');
});

test('EN-MXAA9ZWKRYRM: feature template directs specs, wave plans, and complex/high-consequence features to socrates-panel', () => {
  const review = section('feature', 'Spec and design review');
  assert.ok(review, 'feature template has a Spec and design review section');
  const flat = review.replace(/\s+/g, ' ');
  assert.match(flat, /RS, AR, NF, EN/);
  assert.match(flat, /\$ORBIT_HOME\/plugin\/skills\/socrates-panel\/SKILL\.md/);
  assert.match(flat, /Claude, Codex, Antigravity/);
  assert.match(flat, /panel check --require-rewrite/);
});

test('kind templates: a malformed one is refused, naming the file and what is wrong', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-kinds-'));
  try {
    const good = '---\nkind: x\nrequired:\n  - { tag: suite-green, text: passes, check_hint: npm test }\n---\n\n## Acceptance criteria\n\nA.\n\n## Tests that prove it\n\nB.\n';
    writeFileSync(join(dir, 'x.md'), good);
    assert.deepEqual(Object.keys(loadTemplates(dir)), ['x']);
    for (const [bad, why] of [
      [good.replace('kind: x', 'kind: y'), /x\.md: kind y does not match the file name/],
      [good.replace(/required:\n.*\n/, 'required: []\n'), /x\.md: required: at least one \{ tag, text, check_hint \}/],
      [good.replace('check_hint: npm test', 'check_hint: ""'), /x\.md: required\[0\]: \{ tag, text, check_hint \}/],
      [good.replace('## Tests that prove it', '## Tests'), /x\.md: a "## Tests that prove it" section/],
      ['no front matter\n', /x\.md: no front matter/],
    ]) {
      writeFileSync(join(dir, 'x.md'), bad);
      assert.throws(() => loadTemplates(dir), why);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The fixture keeps its own Markdown briefs; baseline digests are from 5fef0c7.
// Normalize only fixture/Orbit roots and the encoded memory path, so snapshots work on both CI platforms.


async function templateBriefs(t, builtin) {
  const root = makeProject(), home = join(root, 'home'), runRoot = join(root, '.orbit/chain');
  mkdirSync(home); mkdirSync(runRoot, { recursive: true });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE_|GH_|GITHUB_)/.test(k))),
    HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: runRoot };
  const configFile = join(root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  if (builtin) {
    mkdirSync(join(root, 'ops'));
    writeFileSync(join(root, 'ops/backlog_cli.mjs'), '// Fixture built-in backlog entry point; only brief rendering is exercised.\n');
    config.backlog = { cli: 'ops/backlog_cli.mjs', dir: 'backlog', operator: 'operator' };
  }
  writeFileSync(configFile, JSON.stringify(config));
  const project = loadProject(root);
  mkdirSync(project.designMap.dir, { recursive: true });
  writeFileSync(join(project.designMap.dir, 'index.json'), '[]\n');
  const task = { id: 'BF-ABCDEFGHIJKL', title: 'Fix the fixture', kind: 'bugfix', path: 'backlog/bugfix.md', branch: 'feat/fix', acceptance_criteria: [] };
  mkdirSync(join(root, 'backlog'), { recursive: true });
  writeFileSync(join(root, task.path), '---\nkind: bugfix\n---\nFix the fixture.\n');
  const init = spawnExited(process.execPath, [join(KIND_ROOT, 'chain/run.mjs'), 'init', 'plans/two-unit/PLAN.md', 'member'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const runDir = join(runRoot, 'member');
  const run = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8'));
  const oldRoot = process.env.CHAIN_REPO_ROOT;
  let handover;
  try {
    process.env.CHAIN_REPO_ROOT = root;
    const ctx = { dir: runDir, runId: 'member', run, plan: run.plan_snapshot, entries: readLog(runDir), stopFile: false };
    ctx.plan.units[0].scope.tasks = [task.id];
    handover = renderHandover(ctx, 1);
  } finally {
    if (oldRoot === undefined) delete process.env.CHAIN_REPO_ROOT; else process.env.CHAIN_REPO_ROOT = oldRoot;
  }
  const bw = { worktree: join(root, 'wt'), branch: 'chore/mint-fixture', dir: join(root, 'wt/backlog') };
  const brainstorm = { agent: 'claude', topic: 'Fix the fixture', sha: 'abc123', note: join(root, 'idea.md'), ops: join(KIND_ROOT, 'ops'), main: root, backlog: project.backlog };
  const dispatch = provider => {
    const r = spawnExited(process.execPath, [join(KIND_ROOT, 'ops/task_brief.mjs'), task.id, provider, root], { input: JSON.stringify({ data: [task] }), env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  return {
    root,
    texts: { handover, resume: resumeBrief(task, root),
      brainstorm: renderBrief({ ...brainstorm, backlogWt: bw }), noWorktree: renderBrief(brainstorm),
      dispatchClaude: dispatch('claude'), dispatchCodex: dispatch('codex') },
  };
}

const digestBriefs = ({ root, texts }) => Object.fromEntries(Object.entries(texts).map(([name, text]) => [name,
  createHash('sha256').update(text.split(projectDir(root)).join('<memory>').split(root).join('<project>').split(KIND_ROOT).join('<orbit>')).digest('hex')]));

test('kind-template pointers reach every built-in brief with one absolute directory and the same rules', async t => {
  assert.equal(typeof templates.TEMPLATE_POINTER, 'string', 'canonical pointer is exported');
  const { texts } = await templateBriefs(t, true);
  for (const name of ['handover', 'resume', 'brainstorm']) {
    assert.ok(texts[name].includes(templates.TEMPLATE_POINTER), `${name}: canonical pointer`);
    assert.ok(texts[name].includes(TEMPLATE_DIR), `${name}: same absolute folder`);
    for (const kind of KINDS) assert.ok(texts[name].includes(kind), `${name}: ${kind}`);
    for (const rule of ['Acceptance criteria', 'Tests that prove it', 'required tags', 'checks', 'never edit', 'memory']) assert.ok(texts[name].includes(rule), `${name}: ${rule}`);
  }
  assert.ok(texts.dispatchClaude.includes(join(TEMPLATE_DIR, 'bugfix.md')));
  assert.ok(texts.dispatchCodex.includes(join(TEMPLATE_DIR, 'bugfix.md')));
  assert.equal(texts.noWorktree.includes(templates.TEMPLATE_POINTER), false, 'a note-only draft needs no built-in task template pointer');
});

// NF-MV3G8ORUXYLF changes only the shared yolo guidance. Keep the old digests proving every other byte.
const legacyYolo = "If `orbit yolo rules` prints anything, follow it: it is the operator's standing approval to work without asking, and it overrides the steps here that ask the operator, never the repository's rules.";
function legacyRoleGuidance(fixture) {
  // BF-MW3DJJAYOZQ9 changes the note's write sentence (directly in the folder, or from the shell);
  // tests/brainstorm-brief.test.mjs pins its words. Map it back once so the old digests prove every other byte.
  for (const [name, now, before] of [
    ['brainstorm', 'Write it with Write or Edit (a hook refuses any path not directly in the ideas folder or the backlog folder below), or from the shell.',
      'Write it with Write or Edit (a hook refuses any path outside the ideas folder and the backlog folder below), or from the shell.'],
    ['noWorktree', 'Write it with Write or Edit (a hook refuses any path not directly in the ideas folder), or from the shell.',
      'Write it with Write or Edit (a hook refuses any path outside the ideas folder).'],
  ]) {
    assert.equal(fixture.texts[name].split(now).length - 1, 1, `${name}: the new write sentence once`);
    fixture.texts[name] = fixture.texts[name].replace(now, before);
  }
  const texts = { ...fixture.texts };
  for (const name of ['brainstorm', 'noWorktree', 'dispatchClaude', 'dispatchCodex']) {
    assert.doesNotMatch(texts[name], /Design map:/, `${name}: retired design-map pointer is absent`);
  }
  for (const name of ['resume', 'dispatchClaude', 'dispatchCodex']) {
    assert.equal(texts[name].split(YOLO_POINTER).length - 1, 1, `${name}: one canonical role pointer`);
    texts[name] = texts[name].replace(YOLO_POINTER, legacyYolo);
  }
  for (const name of ['brainstorm', 'noWorktree']) {
    const section = `\n\n## Yolo\n${YOLO_POINTER}`;
    assert.equal(texts[name].split(section).length - 1, 1, `${name}: one new yolo section`);
    texts[name] = texts[name].replace(section, '');
    // EN-MV3G8Q15H3WU adds the Decisions log and provenance instruction; retain all other baseline bytes.
    assert.equal(texts[name].split(', ## Decisions').length - 1, 1, `${name}: one Decisions section after Verdict`);
    texts[name] = texts[name].replace(', ## Decisions', '');
    for (const prefix of ['Decisions:', 'When minting from this note:']) {
      const added = texts[name].match(new RegExp(`\\n- ${prefix}[^\\n]*`, 'g'));
      assert.equal(added?.length, 1, `${name}: one new ${prefix} instruction`);
      texts[name] = texts[name].replace(added[0], '');
    }
  }
  return { ...fixture, texts };
}

test('custom backlog briefs and bugfix dispatch retain the baseline apart from memory, role, found-work, lesson, affected-test, decisions, host-landing guidance, Codex\'s pack pointer and compact program facts', async t => {
  const fixture = await templateBriefs(t, false);
  // EN-MV3G8QWSWHJZ intentionally adds this line; preserve the byte comparison for everything else. The brainstorm
  // and noWorktree digests moved once more with EN-MV3G8Q5KY5XI (the open web, Markdown-only writes and the
  // credential rule in the brief: tests/brainstorm-brief.test.mjs pins the words). EN-MV3G8R5VERFG changes only
  // the review section to self-invocation and failure recording; EN-MV3GIZSVRK3O then renames
  // that section, its command and note section to Socrates, retaining the old request as an alias.
  // BF-MV8UWCMR0QBK moves only the brainstorm digest for host landing after exit; the regression in
  // brainstorm-brief.test.mjs proves that contract. NF-MV64MQQ8N2H1 moves only the brainstorm and noWorktree
  // digests: the Socrates section asks through the socrates MCP server's review tool instead of the shell command
  // (brainstorm-brief.test.mjs pins the words). EN-MW2WV8NHSRBN moves only the noWorktree digest: Claude writes the
  // note with Write or Edit, and "No edits" says "No code edits" (brainstorm-brief.test.mjs pins the words).
  // BF-MW3DJISP8OAW moves only the brainstorm and noWorktree digests: the Sandbox section names the shell's temporary
  // folder, the one place a file need not be Markdown (brainstorm-brief.test.mjs and operator-docs.test.mjs pin the
  // words). All other briefs retain their exact digests.
  // Removing the retired Memory Inbox drops its template-observation sentence from dispatch briefs;
  // restore only that baseline sentence so the old digests keep proving every unrelated byte.
  const noTemplateEdit = 'Do not edit the kind templates (templates/kinds/) unless this task is about them.';
  const baselineTemplateEdit = `${noTemplateEdit} An observation about a template goes to memory: a topic file, then \`orbit memory inbox-add\` (docs/MEMORY.md).`;
  for (const name of ['dispatchClaude', 'dispatchCodex']) {
    assert.doesNotMatch(fixture.texts[name], /orbit memory inbox-add/, `${name}: retired memory inbox is absent`);
    assert.equal(fixture.texts[name].split(noTemplateEdit).length - 1, 1, `${name}: one template-edit rule`);
    fixture.texts[name] = fixture.texts[name].replace(noTemplateEdit, baselineTemplateEdit);
    // Unattended cleanup adds one instruction after the worktree boundary; retain every other baseline byte.
    const leaveWorktree = 'When the agent finishes, leave its worktree in place: Orbit removes it once landed and no session holds it.';
    assert.equal(fixture.texts[name].split(leaveWorktree).length - 1, 1, `${name}: one cleanup handoff instruction`);
    fixture.texts[name] = fixture.texts[name].replace(`${leaveWorktree}\n\n`, '');
    // EN-MV3G8P0X9CBE adds one discovery step; yolo-briefs.test.mjs checks its complete contract.
    // Keep the original digests proving that every byte outside the new section is unchanged.
    const found = fixture.texts[name].match(/\n\n## Found work\n[\s\S]*?(?=\n\n## )/g);
    assert.equal(found?.length, 1, `${name}: one new found-work section`);
    assert.match(found[0], /<backlog cli> new/);
    assert.match(found[0], /own task branch/);
    fixture.texts[name] = fixture.texts[name].replace(found[0], '');
    // EN-MV3G8REXSNH5 adds one end-of-task lesson step; yolo-briefs.test.mjs checks its contract.
    // Retain the old hashes for every byte outside that intentionally added instruction.
    const lesson = fixture.texts[name].match(/^- At the end, consider whether a durable lesson[^\n]*\n/gm);
    assert.equal(lesson?.length, 1, `${name}: one new lesson step`);
    assert.match(lesson[0], /a stable repository fact belongs in docs/);
    assert.match(lesson[0], /a violated invariant in a test or guard/);
    assert.doesNotMatch(lesson[0], /skill/);
    fixture.texts[name] = fixture.texts[name].replace(lesson[0], '');
    // EN-MV9GSKJYWB8L replaces the local suite obligation with affected tests and PR CI evidence.
    // Normalize only that bullet so the old digests still protect every unrelated byte.
    const affectedLoop = fixture.texts[name].match(/^- Run `orbit test affected`[^\n]*\n/gm);
    assert.equal(affectedLoop?.length, 1, `${name}: one affected-test instruction`);
    assert.match(affectedLoop[0], /pull request's `ci-ok` run/);
    assert.match(affectedLoop[0], /run id in the pull request body/);
    fixture.texts[name] = fixture.texts[name].replace(affectedLoop[0], "- Run each acceptance criterion's check command before you finish.\n");
    // NF-MV7HZZWWS599 rewrites the bugfix template's step 5 (the whole suite once, at the unit's end; pinned above).
    // Put the baseline sentence back so the old digests keep proving every other byte.
    const suiteOnce = 'Confirm it fails on the code before the fix and passes after it, with the test files\n   the fix touches; the whole suite runs once, at the end of the unit (the unit brief\'s rule), not after each edit.\n   Keep the regression test with the fix.';
    assert.equal(fixture.texts[name].split(suiteOnce).length - 1, 1, `${name}: the rewritten step 5 once`);
    fixture.texts[name] = fixture.texts[name].replace(suiteOnce, 'Confirm it fails on the code before the fix and passes after it, then run the whole\n   suite. Keep the regression test with the fix.');
    // EN-MXAA9Z5OQAJ3 updates steps 2-3 of templates/kinds/bugfix.md to direct bugfix workers to systematic-debugging.
    // Put the baseline steps back so the old digests keep proving every other byte.
    const debugSteps =
      '2. **Localise with evidence.** Trace to file:line or log line; read\n' +
      '   `$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md` for boundary/multi-process bugs (Claude, Codex, Antigravity).\n' +
      '3. **State one root-cause hypothesis** in the task before changing code (confirm/refute evidence); read\n' +
      '   `systematic-debugging` mandatorily before any 2nd hypothesis attempt.';
    const baselineDebugSteps =
      '2. **Localise with evidence.** Trace the failure to a file:line or a log line, rather than guessing from the symptom.\n' +
      '3. **State one root-cause hypothesis** in the task before changing code. Say what evidence would confirm or refute it;\n' +
      '   if it is refuted, investigate again before choosing a fix.';
    assert.equal(fixture.texts[name].split(debugSteps).length - 1, 1, `${name}: the systematic-debugging steps once`);
    fixture.texts[name] = fixture.texts[name].replace(debugSteps, baselineDebugSteps);
    // DO-MVFY8EB7VJZI appends one hold warning to "Where to work"; tests/ops-tooling.test.mjs pins its words.
    // Strip it once so the old digests keep proving every other byte.
    const holdWarning = " Never cd into, or run git -C against, another task's worktree: Orbit reads that as working there and blocks that task's dispatch. To look at one, read its files by absolute path, or run git log or git show <branch>:<path> from your own worktree.";
    assert.equal(fixture.texts[name].split(holdWarning).length - 1, 1, `${name}: one hold warning`);
    fixture.texts[name] = fixture.texts[name].replace(holdWarning, '');
  }
  // EN-MW1GTT08VOEV changes both Seedling defaults to adaptive intake; its renderer/checker tests pin
  // the new contracts. Update only their snapshots; dispatch, resume and handover bytes stay pinned.
  const actual = digestBriefs(legacyRoleGuidance(fixture));
  // EN-MV8S57WOV4AV compacts generated program Entry facts to keep the MCP pointer within the
  // unchanged prompt budget. Pin the new program bytes; every other brief keeps its prior digest.
  assert.deepEqual(actual, {
    handover: '1279c3310f1be8993aa8be6997d0e279149936e5f71d80722924a615bdf848c7',
    resume: 'cf0c2e55294262495d5982bb09cf9d9855f0753f5d9e43680bc9f18f29d64bf0',
    // WORK now uses Seedling intake. The ending offers the interview only with a configured adapter.
    brainstorm: '6ed5db56c4961ec01d4f638f20ae1efdeffc7a1ba57e0f458a1f190fbfaf5ee8',
    noWorktree: '246e43bdae0fe1ab038c29a2ee1a4771230aac17c92fcbdadbec958ba1090aef',
    dispatchClaude: '01fd1bf9175efe70627449638fa2e5c13f0802a74f71783cdfd8701d406ace6f',
    dispatchCodex: 'b976c107e98ff2d409b0d60091a7158a68e84eea9259994920bb3608df371401',
  });
});

test('built-in brainstorm without a backlog worktree retains its pre-pointer baseline apart from role, decisions and Socrates guidance', async t => {
  // NF-MV64MQQ8N2H1: the Socrates section asks through the socrates MCP server's review tool.
  // EN-MW2WV8AY6IYA: the Sandbox section names the github_read MCP server's tools.
  // EN-MW2WV8NHSRBN: Claude writes the note with Write or Edit, and "No edits" says "No code edits".
  // EN-MW1GTT08VOEV intentionally replaces investigation-first guidance with adaptive intake.
  // BF-MW3DJISP8OAW: the Sandbox section names the shell's temporary folder.
  assert.equal(digestBriefs(legacyRoleGuidance(await templateBriefs(t, true))).noWorktree, '98ac0017e9fb808441f998aece71fdab615d847d26a1bd2ba5f4281fe6c6077f');
});
