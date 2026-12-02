import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { groupRows, parseRows, rowId } from '../ops/menu_sections.mjs';
import { helpPreview, keyEntries } from '../ops/help_view.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { zshFixture } from './helpers/backlog-zsh-fixture.mjs';

const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status !== 0;
const read = path => readFileSync(path, 'utf8');
const plain = text => text.replace(/\x1b\[[0-9;]*m/g, '');

test('WORK groups Seedling with dispatch and help, even with an old MINT row in its input', () => {
  const rows = groupRows(['__mint__\tMINT', '__brainstorm__\tSEEDLING', '__unblock__\tUNBLOCK', '__backlog__\tBACKLOG']);
  assert.deepEqual(rows.filter(r => !rowId(r).startsWith('__sep_')).map(rowId), ['__backlog__', '__brainstorm__', '__unblock__']);
  assert.ok(keyEntries().some(row => row.term === 'SEEDLING' && row.action.includes('WORK')));
  assert.ok(!keyEntries().some(row => row.term === 'MINT'));
  assert.match(plain(helpPreview('SEEDLING', 100)), /Qualify a clear fix/);
  assert.match(plain(helpPreview('MINT', 100)), /wt mint/);
  const menu = read(new URL('../ops/ops_menu.zsh', import.meta.url));
  assert.match(menu, /__brainstorm__\) _ops_run 'SEEDLING \(brainstorm\)' _wt_brainstorm/);
  assert.doesNotMatch(menu, /__mint__/);
});

function project(t, mode) {
  const fx = zshFixture(t);
  const path = join(fx.main, '.orbit/config.json');
  const config = JSON.parse(read(path));
  config.paths = { worktrees: fx.env.ORBIT_WT, ideas: join(fx.base, 'ideas') };
  if (mode === 'builtin') {
    config.backlog.cli = 'scripts/backlog_cli.mjs';
    writeFileSync(join(fx.main, config.backlog.cli), '// fixture\n');
  }
  if (mode === 'no-backlog') delete config.backlog;
  if (mode === 'partial') delete config.commands.mintBrief;
  writeFileSync(path, JSON.stringify(config));
  writeFileSync(join(fx.main, 'docs/backlog/.keep'), '');
  const git = (...args) => execFileSync('git', args, { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  git('add', '.');
  git('commit', '-qm', 'Configure fixture intake');
  git('fetch', '-q', 'origin', 'staging');
  const cache = join(fx.base, 'menu');
  mkdirSync(cache);
  const run = (body, env) => {
    const r = fx.run(body, { CACHE: cache, ...env });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    return plain(r.stdout);
  };
  return { ...fx, git, run };
}

// The picker selects a row from the real frame. Only prepare a synchronous cache and intercept
// the final tab so the test can inspect the generated launch without starting a provider.
const enter = `
  _ops_cache_start() {
    _OPS_CACHE=$CACHE
    _ops_capabilities > "$CACHE/unavailable"
    : > "$CACHE/header"
    sh "$OPS_DIR/ops_view.sh" rows 0 0 off 0 '' '' '' '' '' "$CACHE" > "$CACHE/menu.on"
  }
  _ops_cache_stop() { :; }
  _ops_run() { shift; "$@"; }
  ops_fzf() {
    case "$*" in
      *'--title Ops '*) awk -F '\\t' '$1 == "__brainstorm__"' ;;
      *'recent seedlings'*) cat >/dev/null; print -r -- $'__new__\\tNew seedling' ;;
      *'brainstorm an idea'*) [[ -z $CANCEL ]] || return 130; print 'Fix a typo' ;;
      *'who thinks it through'*) cat >/dev/null; print claude ;;
      *) return 1 ;;
    esac
  }
  _agent_tab() { print -r -- "$4" > "$CACHE/launch"; }
  _ops_menu_step
`;

test('WORK has no MINT row and SEEDLING opens the staged flow', { skip: NO_ZSH }, t => {
  const fx = project(t, 'builtin');
  const scan = () => fx.git('status', '--porcelain', '--untracked-files=all') + fx.git('worktree', 'list', '--porcelain');
  const before = scan();
  const preview = fx.run('_ops_preview __brainstorm__; _bs_engine_preview claude');
  assert.match(preview, /Ready tasks go in the assigned backlog worktree/);
  fx.run(enter, { CANCEL: '1' });
  assert.equal(scan(), before, 'preview and cancellation leave the checkout and worktree list intact');
  assert.ok(!existsSync(join(fx.base, 'menu/launch')));
  assert.ok(!existsSync(join(fx.base, 'ideas')));
  const rows = parseRows(read(join(fx.base, 'menu/menu.on')));
  assert.deepEqual(rows.filter(r => ['__mint__', '__backlog__', '__brainstorm__'].includes(rowId(r))).map(rowId),
    ['__backlog__', '__brainstorm__']);
  fx.run(enter);
  const command = read(join(fx.base, 'menu/launch'));
  assert.match(command, /Topic: Fix a typo/);
  assert.match(command, /### 1\. Freestyle capture[\s\S]+### 6\. Qualification \/ mint[\s\S]+### 7\. Host handoff/);
  assert.match(command, /chore\/mint-brainstorm-fix-a-typo/);
  assert.match(command, /Parked and rejected retain their own reasons/);
});

test('custom-backlog and no-backlog projects get a supported path, and legacy MINT work resumes', { skip: NO_ZSH }, async t => {
  for (const mode of ['custom', 'partial', 'no-backlog']) await t.test(mode, t => {
    const fx = project(t, mode);
    const preview = fx.run('_ops_preview __brainstorm__; _bs_engine_preview claude');
    fx.run(enter);
    const command = read(join(fx.base, 'menu/launch'));
    assert.match(command, /add a "Draft task" section/);
    assert.match(preview, /stays in the note as a draft/);
    assert.doesNotMatch(preview, /assigned backlog worktree/);
    for (const text of [preview, command]) {
      if (mode === 'custom') assert.match(text, /wt mint/);
      else assert.doesNotMatch(text, /wt mint/);
    }
    assert.deepEqual(readdirSync(fx.env.ORBIT_WT), ['brainstorm']);
    assert.doesNotMatch(command, /AGENT_LANDING_WORKTREE=/);
  });
  await t.test('resume a dirty mint worktree through its stranded task', t => {
    const fx = project(t, 'builtin');
    const dir = join(fx.env.ORBIT_WT, 'legacy');
    const id = 'T-RESUME000001';
    fx.git('worktree', 'add', '-qb', 'chore/mint-legacy', dir, 'origin/staging');
    const path = join(dir, 'docs/backlog/t-resume000001.md');
    const task = `---\nid: ${id}\ntitle: Old interview\nstatus: TODO\n---\nSaved criteria\n`;
    writeFileSync(path, task);
    fx.git('-C', dir, 'add', path);
    fx.git('-C', dir, 'commit', '-qm', 'Save interview');
    writeFileSync(path, task + 'Latest refinement\n');
    assert.match(fx.run('wt stranded --plain'), /T-RESUME000001/);
    const resumed = fx.run(`
      ops_fzf() { cat >/dev/null; print claude; }
      _agent_tab() { print -r -- "$2"; print -r -- "\${(Q)4}"; }
      _wt_resume T-RESUME000001
    `);
    assert.ok(resumed.includes(dir));
    assert.match(resumed, /Latest refinement/);
    assert.equal(read(path), task + 'Latest refinement\n');
  });
});
