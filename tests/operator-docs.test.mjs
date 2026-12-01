// Structural contract checks for top-level operator documentation and CLI entrypoints.
// Research notes (docs/research/**) and historical plans (docs/superpowers/**) are intentionally
// unpinned from CI prose assertions so documentation remains lightweight for a single operator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { taskPath, TASK_FILE } from '../ops/backlog_cli.mjs';
import { localMarkdownErrors } from './helpers/task-links.mjs';

const ROOT = resolve(import.meta.dirname, '..');

/** README plus top-level operator guides in docs/*.md (excluding docs/research/** & docs/superpowers/**). */
function topLevelDocs() {
  const docs = readdirSync(join(ROOT, 'docs'), { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .map(e => `docs/${e.name}`)
    .sort();
  return ['README.md', ...docs];
}

test('top-level operator docs have valid local Markdown links and anchors', () => {
  const errors = topLevelDocs().flatMap(file => localMarkdownErrors(file, ROOT));
  assert.deepEqual(errors, []);
});

test('task files have valid local Markdown targets and anchors', () => {
  const files = ['backlog', 'backlog/archive'].flatMap(dir =>
    readdirSync(join(ROOT, dir)).filter(name => TASK_FILE.test(name))
      .map(name => join(dir, name)));
  for (const file of files) assert.ok(taskPath(basename(file, '.md'), ROOT), `cannot find task ${file}`);
  const errors = files.flatMap(file => localMarkdownErrors(file, ROOT));
  assert.deepEqual(errors, []);
});

test('bin/orbit subcommand dispatch targets exist on disk', () => {
  const cli = readFileSync(join(ROOT, 'bin/orbit'), 'utf8');
  const targets = [...cli.matchAll(/\$ORBIT_HOME\/([a-zA-Z0-9_./-]+\.(?:mjs|js|sh|zsh))/g)].map(m => m[1]);
  assert.ok(targets.length >= 10, `expected >= 10 bin/orbit dispatch targets, found ${targets.length}`);
  for (const rel of new Set(targets)) {
    assert.ok(existsSync(join(ROOT, rel)), `bin/orbit dispatches to missing file: ${rel}`);
  }
});

test('docs/README.md indexes every top-level docs/*.md guide', () => {
  const index = readFileSync(join(ROOT, 'docs/README.md'), 'utf8');
  const guides = readdirSync(join(ROOT, 'docs'), { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md') && e.name !== 'README.md')
    .map(e => e.name)
    .sort();
  assert.ok(guides.length >= 5, 'expected top-level guides in docs/');
  for (const name of guides) {
    assert.ok(index.includes(`](${name})`), `docs/README.md missing link to ${name}`);
  }
});

test('core .orbit/config.json top-level sections are documented in top-level guides', () => {
  const config = JSON.parse(readFileSync(join(ROOT, '.orbit/config.json'), 'utf8'));
  const corpus = topLevelDocs().map(f => readFileSync(join(ROOT, f), 'utf8')).join('\n');
  for (const key of Object.keys(config)) {
    if (key === 'orbit' || key === 'name' || key === 'description') continue;
    assert.ok(corpus.includes(`\`${key}\``) || corpus.includes(`"${key}"`) || corpus.includes(`## ${key}`),
      `top-level docs do not document config key: ${key}`);
  }
});

test('core architecture hub and operator docs exist', () => {
  for (const required of ['README.md', 'AGENTS.md', 'docs/README.md', 'docs/AGENT-REFERENCE.md', 'docs/CONFIG.md', 'docs/OPS-MENU.md']) {
    assert.ok(existsSync(join(ROOT, required)), `missing core doc: ${required}`);
  }
});

test('Ops testing guidance matches CI zsh installation and preserves portable source checks', () => {
  const workflow = readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8');
  assert.match(workflow, /apt-get install [^\n]*\bzsh\b/);
  const template = readFileSync(join(ROOT, 'templates/kinds/ops-view.md'), 'utf8').replace(/\s+/g, ' ');
  const guide = readFileSync(join(ROOT, 'docs/OPS-MENU.md'), 'utf8').replace(/\s+/g, ' ');
  for (const text of [template, guide]) {
    assert.doesNotMatch(text, /runner has no zsh/);
    assert.match(text, /Ubuntu shards.*install zsh/);
    assert.match(text, /pre-screen may not run that test file/);
    assert.match(text, /source-level (?:assertions|checks).*beside the real/);
  }
  assert.match(template, /\{ skip: NO_ZSH \}.*machines without zsh/);
});


test('the clean-up paragraph names what runs it automatically and the opt-out', () => {
  const text = readFileSync(join(ROOT, 'docs/OPS-MENU.md'), 'utf8');
  const section = text.split('**What runs the clean-up automatically.**')[1]?.split("Orbit's TypeScript")[0];
  assert.ok(section, 'the automatic clean-up section exists');
  for (const pattern of [/Each launch/, /interactive task, headless dispatch, mint and brainstorm/,
    /after reserving its worktree/, /first gather/, /final report/, /STOP and SIGINT\/SIGTERM/,
    /10 minutes/, /drain ends ignore/, /worktrees\.autoClean: false/, /Manual `c`/, /`wt clean`/,
    /only clean-up runs that end idle sessions/, /BATCH supervisor/, /end of a run/]) assert.match(section, pattern);
  assert.match(readFileSync(join(ROOT, 'docs/DRAIN.md'), 'utf8'), /wt clean --unattended/);
  assert.match(readFileSync(join(ROOT, 'ops/task_brief.mjs'), 'utf8'), /leave its worktree in place/);
});

test('mint guidance preserves draft ownership, retry and publication contracts', () => {
  const read = file => readFileSync(join(ROOT, file), 'utf8').replace(/\s+/g, ' ');
  const docs = read('docs/OPS-MENU.md');
  const skill = read('plugin/skills/orbit-mint/SKILL.md');
  const cli = read('ops/mint_land.mjs');
  const landing = read('lib/backlog-land.mjs');
  for (const text of [docs, skill]) {
    for (const claim of [/orbit mint --from <draft>/, /cite (?:its )?evidence/,
      /operator decision/, /Operator decision/, /headless session cannot ask/,
      /own worktree or a scratch folder/, /never in the (?:command's )?mint worktree/,
      /git -C/, /ops\/agent_holds\.mjs/, /same draft path/,
      /origin\/<base>/, /authorisation\.mint/, /retired.*path is not restored/,
      /\*\*proposed\*\* replacement once EN-MW1GTTDN5FST lands/]) assert.match(text, claim);
  }
  assert.match(docs, /research\/lean-mint-path\.md/);
  assert.match(read('docs/MORSE.md'), /# Morse \(retired\)/);
  assert.doesNotMatch(read('bin/orbit'), /\n  morse\)/);
  assert.match(read('AGENTS.md'), /An operator-requested mint through `orbit mint --from <draft>` includes its push and pull request; merge still waits for yolo or the operator\./);
  // Pair the operational claims with the actual command: allocation, retries, publication and yolo gate.
  assert.match(cli, /draft = realpathSync\(resolve\(cwd, from\)\)/);
  assert.match(cli, /mintPaths\(p.main, draft\)/);
  assert.match(cli, /stampDraft\(text, record.stamps\)/);
  assert.match(cli, /'push', '--set-upstream', 'origin', record.branch/);
  assert.match(cli, /publishPullRequest\(/);
  assert.match(cli, /yolo: autonomy\(p.main\).yolo/);
  assert.match(landing, /if \(!yolo\)/);
  assert.match(read('ops/backlog_mint_brief.mjs'), /orbit-mint/);
});
