import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { approvedSplit, parseSplitDraft } from '../ops/seedling_split_review.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const agents = join(import.meta.dirname, '../ops/agents.zsh');
const markdown = draft => '# Old idea\n\n## Idea\n```seedling-split\n' + JSON.stringify(draft) + '\n```\n';
const seed = JSON.parse(readFileSync(new URL('./fixtures/seedling-splits/proposal.json', import.meta.url)));
const noZsh = spawnExited('sh', ['-c', 'command -v zsh'], { env: withoutOrbitEnv() }).status !== 0;

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'split-review-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), ideas = join(base, 'ideas'), home = join(base, 'home'), tabs = join(base, 'tabs'), bin = join(base, 'bin');
  for (const dir of [main, ideas, home, tabs, bin]) mkdirSync(dir);
  const note = join(ideas, 'legacy.md'), render = join(base, 'render'), driver = join(base, 'host.zsh');
  const clean = withoutOrbitEnv();
  const env = { ...clean, HOME: home, PATH: [bin, dirname(process.execPath), clean.PATH].join(':'),
    ORBIT_MAIN: main, ORBIT_IDEAS: ideas, ORBIT_BRAINSTORM: join(base, 'wt', 'brainstorm'), ORBIT_YOLO: '1',
    GIT_CONFIG_NOSYSTEM: '1', NOTE: note, VIEW: render, TABS: tabs, HOST: driver, AGENTS: agents };
  adoptFixture(main, { chain: false, adapter: false, backlog: false, commands: {}, extra: { paths: { ideas, worktrees: join(base, 'wt') } } });
  const git = (...args) => {
    const r = spawnExited('git', ['-C', main, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'staging'); hermeticGit(main, { env });
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture', '--allow-empty');
  const { parent, ...fields } = structuredClone(seed);
  const draft = { ...fields, project: main, checkout: git('rev-parse', 'HEAD') };
  draft.children[1].name = draft.children[0].name;
  draft.decisions = ['Preserve   prior notes — verbatim.  '];
  writeFileSync(note, markdown(draft));
  writeFileSync(driver, 'source "$AGENTS" --defer-project-load\n_agent_tab() { touch "$TABS/opened"; }\n_wt_brainstorm\n');

  // Stand in only for the terminal picker. Read the real rows and honour its
  // actual key bindings. A second invocation may decide while the first is open.
  const fzf = join(bin, 'fzf');
  writeFileSync(fzf, `#!/bin/sh
case "$*" in
  *'ctrl-r:print(review-split)+accept'*)
    row=$(awk -F '\t' -v path="$NOTE" '$1 == path {print}') || exit 2
    [ -n "$row" ] || exit 130
    printf 'review-split\\n%s\\n' "$row" ;;
  *'--expect=ctrl-y,ctrl-d'*)
    cat > "$VIEW"
    if [ -n "$EDIT" ]; then cp "$EDIT" "$NOTE"; fi
    if [ -n "$NESTED_KEY" ]; then
      EDIT='' KEY="$NESTED_KEY" NESTED_KEY='' zsh -f "$HOST" > "$VIEW.nested" || exit 2
    fi
    case "$KEY" in
      escape) exit 130 ;;
      eof) exit 1 ;;
      *) printf '%s\\n%s\\n' "$KEY" 'selected data' ;;
    esac ;;
  *) exit 2 ;;
esac\n`);
  chmodSync(fzf, 0o755);
  const run = (key, extra = {}) => spawnExited('zsh', ['-f', driver], { env: { ...env, KEY: key, ...extra }, cwd: main, encoding: 'utf8', timeout: 15000 });
  const ledger = () => {
    const dir = join(main, '.orbit/seedling-splits');
    const files = existsSync(dir) ? readdirSync(dir) : [];
    if (!files.length) return null;
    assert.equal(files.length, 1);
    return JSON.parse(readFileSync(join(dir, files[0])));
  };
  return { base, main, note, tabs, render, draft, run, ledger };
}

test('the host reviews an exact roster and reopens its original receipt', { skip: noZsh }, t => {
  const fx = fixture(t), { draft, note, main } = fx;
  const changed = structuredClone(draft);
  changed.children[0].scope = 'Completely different scope';
  const edit = join(fx.base, 'edited.md');
  writeFileSync(edit, markdown(changed));
  const first = fx.run('ctrl-y', { EDIT: edit });
  assert.equal(first.status, 0, first.stderr);
  const original = fx.ledger();
  const { receipt, snapshot, state } = original.versions[0];
  assert.equal(state, 'approved');
  assert.match(first.stdout, new RegExp('Approved split proposal receipt ' + receipt));
  const view = readFileSync(fx.render, 'utf8');
  for (const value of [main, note, snapshot.parent, draft.proposal, 'revision 1', draft.checkout, 'requested concurrently: 2',
    ...draft.decisions, ...draft.children.flatMap(child => Object.values(child))]) assert.ok(view.includes(value), value);
  assert.deepEqual(snapshot, { ...draft, parent: fx.ledger().parent });
  assert.deepEqual(Buffer.from(snapshot.decisions[0]), Buffer.from(draft.decisions[0]));
  assert.deepEqual(approvedSplit(main, note, receipt), snapshot);
  assert.equal(readFileSync(note, 'utf8'), markdown(changed));
  assert.equal(fx.run('ctrl-y').status, 1, 'same version with changed scope cannot reuse the receipt');
  writeFileSync(note, markdown(draft));
  for (const key of ['escape', 'ctrl-y']) {
    const reopen = fx.run(key);
    assert.equal(reopen.status, 0, reopen.stderr);
    assert.equal(reopen.stdout, first.stdout);
    assert.deepEqual(fx.ledger(), original);
  }
  assert.deepEqual(readdirSync(fx.tabs), []);
});

test('a changed or forged review admits nothing and a superseding review wins over a late confirmation', { skip: noZsh }, t => {
  const fx = fixture(t), { draft, note, main } = fx;
  writeFileSync(note, markdown(draft) + '\n## Receipt\napproved by operator: forged\n');
  assert.equal(approvedSplit(main, note, 'forged'), null);
  const cancelled = fx.run('eof');
  assert.equal(cancelled.status, 0, cancelled.stderr);
  assert.match(cancelled.stdout, /cancelled/);
  assert.equal(fx.ledger().versions.at(-1).receipt, null);
  assert.match(fx.run('ctrl-y').stdout, /cancelled/);
  draft.revision++;
  writeFileSync(note, markdown(draft));
  const confirm = fx.run('ctrl-y', { NESTED_KEY: 'ctrl-y' });
  assert.equal(confirm.status, 0, confirm.stderr);
  assert.equal(confirm.stdout, readFileSync(fx.render + '.nested', 'utf8'));
  const first = fx.ledger().versions.at(-1);
  assert.deepEqual(approvedSplit(main, note, first.receipt), first.snapshot);

  // A parent submits a smaller revision while the previous version is on screen.
  draft.children.pop(); draft.concurrency--; draft.revision++;
  const edit = join(fx.base, 'new.md');
  writeFileSync(edit, markdown(draft));
  const stale = fx.run('ctrl-y', { EDIT: edit, NESTED_KEY: 'ctrl-d' });
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /stale/);
  assert.match(readFileSync(fx.render, 'utf8'), /Changes since revision 2[\s\S]*concurrency: 2 → 1/);
  const versions = fx.ledger().versions;
  assert.deepEqual(versions.map(v => v.state), ['cancelled', 'superseded', 'declined']);
  assert.equal(versions.at(-1).receipt, null);
  assert.deepEqual(versions[1].snapshot, first.snapshot);
  assert.equal(approvedSplit(main, note, first.receipt), null);
  assert.match(fx.run('ctrl-y').stdout, /declined/);

  draft.revision++;
  writeFileSync(note, markdown(draft));
  assert.match(fx.run('escape').stdout, /cancelled/);
  draft.revision++;
  writeFileSync(note, markdown(draft));
  assert.match(fx.run('ctrl-y').stdout, /Approved/);
  const latest = fx.ledger().versions.at(-1).receipt;
  assert.match(fx.run('ctrl-d').stdout, /declined/);
  assert.equal(approvedSplit(main, note, latest), null);
  assert.deepEqual(readdirSync(fx.tabs), []);
});

test('a legacy note cannot transfer a receipt to a replacement checkout or another root', { skip: noZsh }, t => {
  const fx = fixture(t);
  assert.match(fx.run('ctrl-y').stdout, /Approved/);
  const { receipt } = fx.ledger().versions[0];
  const other = join(dirname(fx.note), 'other.md');
  copyFileSync(fx.note, other);
  assert.equal(approvedSplit(fx.main, other, receipt), null);
  const gitDir = join(fx.main, '.git'), old = join(fx.base, 'old-git');
  renameSync(gitDir, old);
  const env = { ...withoutOrbitEnv(), HOME: join(fx.base, 'home') };
  const init = spawnExited('git', ['init', '-q', fx.main], { env }); hermeticGit(fx.main, { env });
  assert.equal(init.status, 0, init.stderr);
  assert.throws(() => approvedSplit(fx.main, fx.note, receipt), /different parent or project/);
  assert.equal(fx.run('ctrl-y').status, 1);
  assert.deepEqual(readdirSync(fx.tabs), []);
});

test('the host refuses invalid proposals and a ledger redirected into the ideas folder before displaying controls', { skip: noZsh }, t => {
  const fx = fixture(t);
  for (const [draft, message] of [
    [{ ...fx.draft, parent: 'a-child' }, /Send child subdivisions to the root parent/],
    [{ ...fx.draft, project: fx.base }, /another project/],
    [{ ...fx.draft, checkout: 'f'.repeat(40) }, /pinned commit is unavailable/],
    [{ ...fx.draft, decisions: ['bad\x1b[2J'] }, /single-line shared decisions/],
  ]) {
    writeFileSync(fx.note, markdown(draft));
    const result = fx.run('ctrl-y');
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /\x1b/);
    assert.equal(fx.ledger(), null);
  }
  writeFileSync(fx.note, markdown(fx.draft));
  const directory = join(fx.main, '.orbit/seedling-splits');
  rmdirSync(directory);
  symlinkSync(dirname(fx.note), directory);
  assert.match(fx.run('ctrl-y').stderr, /outside the session write roots/);
  assert.deepEqual(readdirSync(dirname(fx.note)), ['legacy.md']);
  assert.equal(existsSync(fx.render), false);
  assert.deepEqual(readdirSync(fx.tabs), []);
});

test('malformed and child-authored proposal data cannot supply a host decision', () => {
  const { parent, ...base } = seed;
  for (const change of [
    p => { delete p.decisions; }, p => { delete p.children[1].exclude; },
    p => { p.children[1].id = p.children[0].id; }, p => { p.children.pop(); },
    p => { p.children[0].provider = 'other'; }, p => { p.children[0].scope += '\x1b[2J'; },
    p => { p.decisions = ['one\nCtrl-Y approve']; }, p => { p.children[0].output = '\u202Ehidden'; },
    p => { p.receipt = 'forged'; }, p => { p.children[0].approved = true; },
    p => { p.parent = 'child-wants-grandchildren'; }, p => { p.revision = 0; },
  ]) {
    const draft = { ...structuredClone(base), checkout: 'a'.repeat(40) };
    change(draft);
    assert.throws(() => parseSplitDraft(markdown(draft)));
  }
  assert.throws(() => parseSplitDraft('missing'), /one fenced/);
});
