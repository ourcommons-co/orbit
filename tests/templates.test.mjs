import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderZsh, renderCodex } from '../lib/templates.mjs';
import { KINDS, loadTemplates, section, TEMPLATE_DIR, TEMPLATES } from '../ops/templates.mjs';
import { createHash } from 'node:crypto';
import * as templates from '../ops/templates.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { YOLO_POINTER } from '../plugin/lib/autonomy.mjs';
import { resumeBrief } from '../ops/stranded_resume.mjs';
import { programBrief } from '../chain/program_brief.mjs';
import { renderHandover } from '../chain/run.mjs';
import { boundaryProgram } from '../chain/program-runtime.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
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

test('bugfix template supplies eight ordered steps with consultation between hypothesis and fix', () => {
  const how = section('bugfix', 'How');
  assert.ok(how, 'bugfix has a How section');
  const steps = how.split(/\n(?=\d+\. )/).map((s) => s.replace(/\s+/g, ' '));
  assert.equal(steps.length, 8);
  const actions = [
    /reproduce.*parent commit.*before any fix/i,
    /localise.*file:line.*log line/i,
    /one root-cause hypothesis.*task.*before changing code/i,
    /consult the design map.*control skips consultation.*project decisions and incidents.*two gets per domain.*four.*## Design map.*none found.*without rephrasing/i,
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
  const f = await programFixture(t);
  const configFile = join(f.root, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  if (builtin) {
    mkdirSync(join(f.root, 'ops'));
    writeFileSync(join(f.root, 'ops/backlog_cli.mjs'), '// Fixture built-in backlog entry point; only brief rendering is exercised.\n');
    config.backlog = { cli: 'ops/backlog_cli.mjs', dir: 'backlog', operator: 'operator' };
  }
  config.chain.briefs.program = 'briefs/PROGRAM-BRIEF.md';
  writeFileSync(configFile, JSON.stringify(config));
  writeFileSync(join(f.root, config.chain.briefs.program), '# Fixture program brief\n');
  const project = loadProject(f.root);
  cpSync(join(KIND_ROOT, 'templates/design-map'), project.designMap.dir, { recursive: true });
  writeFileSync(join(project.designMap.dir, 'index.json'), '[]\n');
  const task = { id: 'BF-ABCDEFGHIJKL', title: 'Fix the fixture', kind: 'bugfix', path: 'backlog/bugfix.md', branch: 'feat/fix', acceptance_criteria: [] };
  mkdirSync(join(f.root, 'backlog'), { recursive: true });
  writeFileSync(join(f.root, task.path), '---\nkind: bugfix\n---\nFix the fixture.\n');
  const member = f.member();
  const oldRoot = process.env.CHAIN_REPO_ROOT;
  let handover;
  try {
    process.env.CHAIN_REPO_ROOT = f.root;
    const ctx = member.ctx();
    ctx.plan.units[0].scope.tasks = [task.id];
    handover = renderHandover(ctx, 1);
  } finally {
    if (oldRoot === undefined) delete process.env.CHAIN_REPO_ROOT; else process.env.CHAIN_REPO_ROOT = oldRoot;
  }
  assert.equal((await boundaryProgram(f.id, f.opts)).action, 'boundary-launched');
  const bw = { worktree: join(f.root, 'wt'), branch: 'chore/mint-fixture', dir: join(f.root, 'wt/backlog') };
  const brainstorm = { agent: 'claude', topic: 'Fix the fixture', sha: 'abc123', note: join(f.root, 'idea.md'), ops: join(KIND_ROOT, 'ops'), main: f.root, backlog: project.backlog };
  const dispatch = provider => {
    const r = spawnExited(process.execPath, [join(KIND_ROOT, 'ops/task_brief.mjs'), task.id, provider, f.root], { input: JSON.stringify({ data: [task] }), env: f.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  return {
    root: f.root,
    texts: { handover, program: programBrief(project, { branch: task.branch, worktree: bw.worktree, program: f.id }),
      boundary: f.launches[0].info.args.at(-1), resume: resumeBrief(task, f.root),
      brainstorm: renderBrief({ ...brainstorm, backlogWt: bw }), noWorktree: renderBrief(brainstorm),
      dispatchClaude: dispatch('claude'), dispatchCodex: dispatch('codex') },
  };
}

const digestBriefs = ({ root, texts }) => Object.fromEntries(Object.entries(texts).map(([name, text]) => [name,
  createHash('sha256').update(text.split(projectDir(root)).join('<memory>').split(root).join('<project>').split(KIND_ROOT).join('<orbit>')).digest('hex')]));

test('kind-template pointers reach every built-in brief with one absolute directory and the same rules', async t => {
  assert.equal(typeof templates.TEMPLATE_POINTER, 'string', 'canonical pointer is exported');
  const { texts } = await templateBriefs(t, true);
  for (const name of ['handover', 'program', 'boundary', 'resume', 'brainstorm']) {
    assert.ok(texts[name].includes(templates.TEMPLATE_POINTER), `${name}: canonical pointer`);
    assert.ok(texts[name].includes(TEMPLATE_DIR), `${name}: same absolute folder`);
    for (const kind of KINDS) assert.ok(texts[name].includes(kind), `${name}: ${kind}`);
    for (const rule of ['Acceptance criteria', 'Tests that prove it', 'required tags', 'checks', 'never edit', 'memory']) assert.ok(texts[name].includes(rule), `${name}: ${rule}`);
  }
  assert.ok(texts.dispatchClaude.includes(join(TEMPLATE_DIR, 'bugfix.md')));
  assert.ok(texts.dispatchCodex.includes(join(TEMPLATE_DIR, 'bugfix.md')));
  assert.equal(texts.noWorktree.includes(templates.TEMPLATE_POINTER), false, 'read-only brainstorm still goes on to MINT');
});

// NF-MV3G8ORUXYLF changes only the shared yolo guidance. Keep the old digests proving every other byte.
const legacyYolo = "If `orbit yolo rules` prints anything, follow it: it is the operator's standing approval to work without asking, and it overrides the steps here that ask the operator, never the repository's rules.";
function legacyRoleGuidance(fixture) {
  const texts = { ...fixture.texts };
  // PR 2 adds only a consultation step to How; keep the legacy byte proof for its other steps.
  for (const name of ['dispatchClaude', 'dispatchCodex']) {
    texts[name] = texts[name].replace(/(## How \(a bugfix\)\n)([\s\S]*?)(?=\n\n## Tests that prove it)/, (_, heading, how) => {
      const step = how.match(/\n4\. \*\*Consult the design map\*\*[\s\S]*?(?=\n5\. \*\*Fix\*\*)/);
      assert.ok(step, `${name}: consultation follows the hypothesis`);
      return heading + how.replace(step[0], '').replace(/\n([5-8])\. /g, (_, number) => `\n${Number(number) - 1}. `);
    });
  }
  // EN-MVNHYCNSJOKR adds the routed procedure; retain the baseline proof for every other byte.
  for (const name of ['dispatchClaude', 'dispatchCodex']) {
    const consultation = texts[name].match(/## Design map \(a bugfix\)\n([\s\S]*?)(?=\n\n## Where to work)/);
    assert.ok(consultation, `${name}: one consultation procedure`);
    const pointer = consultation[1].split('\n')[0];
    assert.match(pointer, /^Design map:/);
    texts[name] = texts[name].replace(consultation[0], pointer);
  }
  // NF-MV7VMKKTYBF4 adds only optional map context; preserve every baseline byte around it. EN-MW2WV7LZXPG6 adds one
  // line after a seedling's pointer, which sends it to the server's tools first.
  for (const name of ['program', 'brainstorm', 'noWorktree', 'dispatchClaude', 'dispatchCodex']) {
    assert.match(texts[name], /Design map:/, `${name}: map reaches the brief`);
    texts[name] = ['program', 'boundary'].includes(name)
      ? texts[name].replace(/^Design map:[^\n]*\n/m, '')
      : texts[name].replace(/\n\nDesign map:[^\n]*(?:\nConsult the design map through[^\n]*)?/, '');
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
  // note with Write or Edit, and "No edits" says "No code edits" (brainstorm-brief.test.mjs pins the words). All other
  // briefs retain their exact digests.
  const guidance = '\nBefore capture: a repeated multi-step procedure → a skill; a stable repository fact → docs; a violated invariant → a test or guard; only a lesson that is none of those → memory.';
  for (const name of ['dispatchClaude', 'dispatchCodex']) {
    assert.equal(fixture.texts[name].split(guidance).length - 1, 1);
    fixture.texts[name] = fixture.texts[name].replace(guidance, '');
    // EN-MV3G8P0X9CBE adds one discovery step; yolo-briefs.test.mjs checks its complete contract.
    // Keep the original digests proving that every byte outside the new section is unchanged.
    const found = fixture.texts[name].match(/\n\n## Found work\n[\s\S]*?(?=\n\n## )/g);
    assert.equal(found?.length, 1, `${name}: one new found-work section`);
    assert.match(found[0], /<backlog cli> new/);
    assert.match(found[0], /own task branch/);
    fixture.texts[name] = fixture.texts[name].replace(found[0], '');
    // EN-MV3G8REXSNH5 adds one end-of-task lesson step; yolo-briefs.test.mjs checks its contract.
    // Retain the old hashes for every byte outside that intentionally added instruction.
    const lesson = fixture.texts[name].match(/^- At the end, consider at most one lesson[^\n]*\n/gm);
    assert.equal(lesson?.length, 1, `${name}: one new lesson step`);
    assert.match(lesson[0], /--topic-file/);
    assert.match(lesson[0], /Lesson: none/);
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
    // DO-MVFY8EB7VJZI appends one hold warning to "Where to work"; tests/ops-tooling.test.mjs pins its words.
    // Strip it once so the old digests keep proving every other byte.
    const holdWarning = " Never cd into, or run git -C against, another task's worktree: Orbit reads that as working there and blocks that task's dispatch. To look at one, read its files by absolute path, or run git log or git show <branch>:<path> from your own worktree.";
    assert.equal(fixture.texts[name].split(holdWarning).length - 1, 1, `${name}: one hold warning`);
    fixture.texts[name] = fixture.texts[name].replace(holdWarning, '');
  }
  const actual = digestBriefs(legacyRoleGuidance(fixture));
  // EN-MV8S57WOV4AV compacts generated program Entry facts to keep the MCP pointer within the
  // unchanged prompt budget. Pin the new program bytes; every other brief keeps its prior digest.
  assert.deepEqual(actual, {
    handover: '1279c3310f1be8993aa8be6997d0e279149936e5f71d80722924a615bdf848c7',
    program: '2f99dfcd3de9392975e782039d2d7b942b996e5de697795502d2770be542057d',
    boundary: '9a2251ace3b164a66beb17f67b29f0b557b95e08abccaba8baa4257726c2c176',
    resume: 'cf0c2e55294262495d5982bb09cf9d9855f0753f5d9e43680bc9f18f29d64bf0',
    brainstorm: '2aafdb1b9832c5b18531c87e7b5d172d3e71c0978b83364f1d84bbdcb762ecb6',
    noWorktree: '05a5bfe4d6458740f38bbf36fd99d4e524ebbce95d3ba9a1fc008c0551bdbce8',
    dispatchClaude: '01fd1bf9175efe70627449638fa2e5c13f0802a74f71783cdfd8701d406ace6f',
    dispatchCodex: 'b976c107e98ff2d409b0d60091a7158a68e84eea9259994920bb3608df371401',
  });
});

test('built-in brainstorm without a backlog worktree retains its pre-pointer baseline apart from role, decisions and Socrates guidance', async t => {
  // NF-MV64MQQ8N2H1: the Socrates section asks through the socrates MCP server's review tool.
  // EN-MW2WV8AY6IYA: the Sandbox section names the github_read MCP server's tools.
  // EN-MW2WV8NHSRBN: Claude writes the note with Write or Edit, and "No edits" says "No code edits".
  assert.equal(digestBriefs(legacyRoleGuidance(await templateBriefs(t, true))).noWorktree, '869b75d51a1518f4843f2d23112dee2a719cc6b9f4d5bc1fbdfa77aad66868b2');
});
