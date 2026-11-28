import './helpers/no-chain-env.mjs';
import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters as plain } from 'node:util';
import { buildAristotleView, previewText, readAristotleSnapshot } from '../ops/aristotle_view.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const OPS = join(import.meta.dirname, '..', 'ops');
const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status !== 0;
const PROFILE = `# Learner
## Areas
| Area | Scope paths | Level | Date checked | Evidence |
| --- | --- | --- | --- | --- |
| Cache | ops/cache.mjs | L3 | 2026-10-20 | Explained choices |
| Queue | ops/queue.mjs | L2 | 2026-10-25 | Followed a run |
## Quiz history
| Date | Area | Level |
| --- | --- | --- |
| 2026-10-20 | Cache | L3 |
## Unrecorded decisions
- Cache lifetime
  - Evidence under the same decision
- Queue ordering
## Taught since last quiz
1. Cache invalidation
2. Queue ordering
3. Retry limits
## Stale
- Cache
## Open questions
- This must not count as stale
`;

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ops-aristotle-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, "project's checkout"), ideas = join(root, 'ideas'), dir = join(ideas, 'aristotle');
  const home = join(root, 'home');
  mkdirSync(main); mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, ORBIT_MAIN: main, OPS_DIR: OPS,
    GIT_CONFIG_GLOBAL: join(home, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const init = spawnExited('git', ['init', '-q', main], { env, encoding: 'utf8' }); hermeticGit(main, { env });
  assert.equal(init.status, 0, init.stderr);
  adoptFixture(main, { backlog: false, adapter: false, chain: false, extra: { paths: { ideas } } });
  const cli = (...args) => spawnExited(process.execPath, [join(OPS, 'aristotle_view.mjs'), 'preview', '--main', main, ...args], { env, encoding: 'utf8' });
  return { root, main, ideas, dir, env, cli };
}

function digest(root) {
  const hash = createHash('sha256');
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, entry.name);
      hash.update(path);
      if (entry.isDirectory()) walk(path); else hash.update(readFileSync(path));
    }
  }
  walk(root); return hash.digest('hex');
}

test('missing profile and missing ideas folder show the baseline; preview writes nothing', t => {
  const f = fixture(t), before = digest(f.root);
  const snapshot = readAristotleSnapshot(f.ideas);
  const text = plain(previewText(buildAristotleView(snapshot)));
  assert.match(text, /No baseline exists yet\. The first session is the baseline quiz\./);
  assert.match(text, /Newest session note: none yet/);
  const r = f.cli(); assert.equal(r.status, 0, r.stderr);
  assert.equal(plain(r.stdout).trimEnd(), text);
  assert.equal(digest(f.root), before);
});

test('saved profile preview shows each level, checked date, newest note and record counts without writes', t => {
  const f = fixture(t);
  mkdirSync(join(f.dir, 'notes'), { recursive: true });
  mkdirSync(join(f.dir, 'archive'));
  writeFileSync(join(f.dir, 'PROFILE.md'), PROFILE);
  for (const name of ['2026-10-29-lesson.md', '2026-10-28-lesson.md', '2026-10-30-lesson.socrates-codex.md', 'undated.md']) {
    writeFileSync(join(f.dir, 'notes', name), 'Session or critique content is not needed by the preview.');
  }
  writeFileSync(join(f.dir, '2026-10-27-baseline.md'), 'Legacy note');
  writeFileSync(join(f.dir, 'archive', '2026-10-31-archived.md'), 'Archived note');
  const before = digest(f.root), snapshot = readAristotleSnapshot(f.ideas), saved = structuredClone(snapshot);
  const view = buildAristotleView(snapshot);
  assert.deepEqual(view.counts, { 'Unrecorded decisions': 2, 'Taught since last quiz': 3, Stale: 1 });
  assert.equal(view.newest, '2026-10-29');
  for (const width of [40, 60, 80]) {
    const r = f.cli('--width', String(width)); assert.equal(r.status, 0, r.stderr);
    const text = plain(previewText(view, { width }));
    assert.equal(plain(r.stdout).trimEnd(), text);
    for (const expected of ['Cache · L3 · checked 2026-10-20', 'Queue · L2 · checked 2026-10-25',
      'Unrecorded decisions: 2', 'Taught since last quiz: 3', 'Stale areas: 1', 'Newest session note: 2026-10-29']) assert.ok(text.includes(expected), expected);
    assert.ok(text.split('\n').every(line => textCols(line) <= width));
  }
  assert.deepEqual(snapshot, saved, 'projection does not mutate its inputs');
  assert.equal(digest(f.root), before);
});

test('empty sections and malformed area rows are not invented; terminal controls are stripped', () => {
  const profile = PROFILE.replace('Cache | ops/cache.mjs | L3', '\x1b[31mCache\x1b[0m | ops/cache.mjs | L3')
    .replace('Queue | ops/queue.mjs | L2', 'Queue | ops/queue.mjs | unknown')
    .replace(/## Unrecorded decisions[\s\S]*/, '## Unrecorded decisions\n- None yet.\n## Taught since last quiz\nNone\n## Stale\n```md\n- example only\n```\n');
  const view = buildAristotleView({ profile });
  assert.deepEqual(view.counts, { 'Unrecorded decisions': 0, 'Taught since last quiz': 0, Stale: 0 });
  assert.equal(view.areas.length, 1);
  assert.doesNotMatch(previewText(view), /\x1b\[31m/);
  assert.match(plain(previewText(buildAristotleView({ profile: '' }))), /No valid areas recorded yet/);
});

test('preview refuses a profile symlink escaping its record folder', t => {
  const f = fixture(t); mkdirSync(f.dir, { recursive: true });
  const outside = join(f.root, 'outside.md'); writeFileSync(outside, PROFILE);
  symlinkSync(outside, join(f.dir, 'PROFILE.md'));
  assert.throws(() => readAristotleSnapshot(f.ideas), /escapes/);
});

test('ARISTOTLE source wiring: unnumbered after EINSTEIN, cached pane, provider picker and seedling tab opener', () => {
  const menu = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');
  const shell = readFileSync(join(OPS, 'ops_view.sh'), 'utf8');
  assert.match(shell, /printf '%s\\t  🧠  ARISTOTLE: open a teaching session\\n' __aristotle__/);
  assert.match(shell, /__aristotle__\) echo ARISTOTLE/);
  assert.match(menu, /__aristotle__\)\s+node "\$OPS_DIR\/aristotle_view\.mjs" preview --main "\$main"/);
  assert.match(menu, /_ops_cache_build\(\)[\s\S]*_ops_aristotle_put "\$c"/);
  const put = menu.match(/^_ops_aristotle_put\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.match(put, /zsystem flock -f pane_lock/);
  assert.match(put, /_ops_state_request "\$c" aristotle/);
  assert.match(put, /always \{ zsystem flock -u/);
  assert.match(menu, /__aristotle__\) _ops_aristotle ;;/);
  const body = menu.match(/^_ops_aristotle\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(body);
  assert.match(body, /claude 'Open teaching session with Claude' codex 'Open teaching session with Codex'/);
  assert.match(body, /ops_fzf --title Aristotle/);
  assert.match(body, /cmd="\$\{\(q\)ORBIT_HOME\}\/bin\/orbit aristotle"/);
  assert.match(body, /\[\[ \$agent == codex \]\] && cmd\+=' --codex'/);
  assert.match(body, /_agent_tab "\$agent" "\$ORBIT_MAIN" "\$title" "\$cmd" \|\| return 1/);
  const r = spawnExited('sh', [join(OPS, 'ops_view.sh'), 'rows', '0', '0', 'off', '0'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const ids = plain(r.stdout).trim().split('\n').map(line => line.split('\t')[0]);
  assert.equal(ids.indexOf('__aristotle__'), ids.indexOf('__einstein__') + 1);
  assert.ok(ids.indexOf('__aristotle__') < ids.indexOf('__sep_maintain__'));
});

test('real zsh picker opens each provider in a new tab, cancels cleanly and reports launch failure', { skip: NO_ZSH }, t => {
  const f = fixture(t), orbitHome = join(f.root, "orbit's tools"), calls = join(f.root, 'calls');
  mkdirSync(join(orbitHome, 'bin'), { recursive: true });
  const orbit = join(orbitHome, 'bin', 'orbit');
  writeFileSync(orbit, '#!/bin/sh\nprintf "%s\\n" "$PWD" "$@" > "$CALLS"\n'); chmodSync(orbit, 0o755);
  for (const choice of ['claude', 'codex', '', 'bad', 'fail']) {
    rmSync(calls, { force: true });
    const r = spawnExited('zsh', ['-f', '-c', `
source "$OPS_DIR/ops_menu.zsh"
ops_fzf() { cat > "$OPTIONS"; [[ -n $CHOICE ]] || return 130; print -r -- "$PICK"; }
ops_result() { print -r -- "RESULT:$*"; }
_agent_tab() {
  print -r -- "TAB:$1|$2|$3"
  [[ $CHOICE != fail ]] || return 1
  (cd "$2" && eval "$4")
}
_ops_aristotle`], { env: { ...f.env, ORBIT_HOME: orbitHome, CALLS: calls, OPTIONS: join(f.root, 'options'), CHOICE: choice, PICK: choice === 'fail' ? 'claude' : choice }, encoding: 'utf8' });
    assert.equal(r.status, choice === 'fail' ? 1 : 0, r.stderr);
    assert.match(readFileSync(join(f.root, 'options'), 'utf8'), /^claude\tOpen teaching session with Claude\ncodex\tOpen teaching session with Codex\n$/);
    if (['claude', 'codex'].includes(choice)) {
      assert.ok(r.stdout.includes(`TAB:${choice}|${f.main}|🧠 Aristotle`));
      assert.equal(readFileSync(calls, 'utf8'), `${f.main}\naristotle\n${choice === 'codex' ? '--codex\n' : ''}`);
      assert.match(r.stdout, /RESULT:Aristotle opened/);
    } else {
      assert.doesNotMatch(r.stdout, /RESULT:Aristotle opened/);
      if (choice !== 'fail') { assert.doesNotMatch(r.stdout, /TAB:/); assert.match(r.stdout, /RESULT:cancelled/); }
    }
  }
});

test('real zsh builds the cached preview once; focusing reads it without node or project writes', { skip: NO_ZSH }, t => {
  const f = fixture(t), cache = join(f.root, 'cache'); mkdirSync(cache);
  mkdirSync(f.dir, { recursive: true }); writeFileSync(join(f.dir, 'PROFILE.md'), PROFILE);
  const bin = join(f.root, 'fail-bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'node'), '#!/bin/sh\necho "unexpected node on focus" >&2\nexit 99\n');
  chmodSync(join(bin, 'node'), 0o755);
  const before = [digest(f.main), digest(f.ideas)];
  const r = spawnExited('zsh', ['-f', '-c', `
source "$OPS_DIR/ops_menu.zsh"
_ops_capabilities() { return 0; }
_ops_aristotle_put "$CACHE"
export PATH="$FAIL_BIN:$PATH" # path-allow: sh and cat render the cached pane with node replaced by a refusal stub
sh "$OPS_DIR/ops_view.sh" pane "$CACHE" __aristotle__`], { env: { ...f.env, CACHE: cache, FAIL_BIN: bin }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(plain(r.stdout), plain(readFileSync(join(cache, 'pane.__aristotle__'), 'utf8')));
  assert.match(plain(r.stdout), /Cache · L3 · checked 2026-10-20/);
  assert.match(plain(r.stdout), /Unrecorded decisions: 2/);
  assert.deepEqual([digest(f.main), digest(f.ideas)], before);
});
