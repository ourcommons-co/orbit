// EN-MVOFH5ALM0M1: the production AppleScript and zsh, with only external processes replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { deckScript } from '../lib/adopt.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { exited, spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, '..');
const mac = { skip: process.platform !== 'darwin' };
const as = value => Array.isArray(value) ? `{${value.map(as).join(', ')}}` : JSON.stringify(value);
const identity = id => id ? [id, `${id}-term`, `${id}-token`] : ['', '', ''];
const state = ids => ['orbit-deck-v1', ...ids.map(id => identity(id).join('|'))].join('\n');
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deck-recovery-'));
  const pty = ptyRunFixture(dir);
  t.after(pty.cleanup);
  const home = join(dir, 'home'), main = join(dir, 'main'), bin = join(dir, 'bin');
  for (const d of [home, main, bin]) mkdirSync(d);
  const env = { ...withoutOrbitEnv(), HOME: home, ZDOTDIR: home, TERM_PROGRAM: '', NO_COLOR: '',
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig') }; // path-allow: git, zsh and osascript exercise deck recovery against the scratch checkout
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'main', main], { env }).status, 0); hermeticGit(main);
  adoptFixture(main, { chain: false, adapter: false, backlog: false });
  return { dir, home, main, bin, env, pty };
}

// This boundary models Ghostty's windows and relative move_tab action, not recovery decisions.
// Full production orchestration below reads/writes real state and computes every repair/tabOffset.
function recover(t, { stored, windows = [['other', ['foreign-ops', 'foreign-task']]], terminals = {}, fail = '' } = {}) {
  const f = fixture(t), file = join(f.dir, 'state');
  if (stored !== undefined) writeFileSync(file, stored);
  const source = deckScript({ main: f.main, worktrees: f.main });
  assert.ok(source.includes('-- Ghostty process boundary'), 'deck exposes isolated recovery orchestration');
  const core = source.split('-- Ghostty process boundary')[0];
  const program = `${core}
script terminalHost
  property rows : ${as(windows.map(([id, tabs]) => [id, tabs.map(tab => [tab, terminals[tab] ?? [`${tab}-term`]])]))}
  property selectedId : ${as(windows.at(-1)?.[1].at(-1) ?? '')}
  property homeId : ""
  on snapshot()
    return rows
  end snapshot
  on createRole(windowId, roleIndex, mainDir, wtDir, stateFile)
    if ${as(fail)} is ("create-" & roleIndex) then error "fixture create failed"
    set newId to "new-" & roleIndex
    set selectedId to newId
    if windowId is "" then
      set end of rows to {"created", {{newId, {newId & "-term"}}}}
      return {"created", newId, newId & "-term", newId & "-token"}
    end if
    repeat with row in rows
      if item 1 of row is windowId then set end of item 2 of row to {newId, {newId & "-term"}}
    end repeat
    return {windowId, newId, newId & "-term", newId & "-token"}
  end createRole
  on selectRole(windowId, tabId)
    set selectedId to tabId
  end selectRole
  on moveRole(windowId, tabId, tabOffset)
    if ${as(fail)} is "move" then error "fixture move failed"
    -- Ghostty macOS moves tabGroup.selectedWindow, even when the action targets another terminal.
    set tabId to selectedId
    repeat with row in rows
      if item 1 of row is windowId then
        set ids to item 2 of row
        set oldIndex to my positionOf(tabId, ids)
        set newIndex to oldIndex + tabOffset
        if newIndex < 1 or newIndex > (count ids) then error "out of bounds"
        set remaining to {}
        repeat with tid in ids
          if item 1 of tid is not tabId then set end of remaining to contents of tid
        end repeat
        set reordered to {}
        repeat with i from 1 to count ids
          if i is newIndex then
            set end of reordered to item oldIndex of ids
          else
            set end of reordered to item 1 of remaining
            set remaining to rest of remaining
          end if
        end repeat
        if ${as(fail)} is not "no-move" then set item 2 of row to reordered
      end if
    end repeat
  end moveRole
  on positionOf(needle, ids)
    repeat with i from 1 to count ids
      if item 1 of item i of ids is needle then return i
    end repeat
    error "missing tab"
  end positionOf
  on selectHome(windowId, opsId, newDeck)
    set selectedId to opsId
    set homeId to opsId
  end selectHome
end script
try
  recoverDeck(terminalHost, ${as(f.main)}, ${as(f.main)}, ${as(f.dir)}, ${as(file)})
  set outcome to "ok"
on error messageText
  set outcome to messageText
end try
set displayRows to {}
repeat with row in terminalHost's rows
  set ids to {}
  repeat with tabRow in item 2 of row
    set end of ids to item 1 of tabRow
  end repeat
  set end of displayRows to {item 1 of row, ids}
end repeat
return {outcome, displayRows, terminalHost's homeId}`;
  const script = join(f.dir, 'fixture.applescript'); writeFileSync(script, program);
  const r = spawnExited('osascript', ['-s', 's', script], { env: f.env, encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 0, r.stderr);
  return { ...f, file, output: r.stdout.trim() };
}

for (const [name, tabs, ids] of [
  ['missing Ops', ['task-a', 'claude', 'codex', 'task-b'], ['new-1', 'claude', 'codex']],
  ['missing Claude', ['ops', 'task-a', 'codex', 'task-b'], ['ops', 'new-2', 'codex']],
  ['missing Codex', ['ops', 'claude', 'task-a', 'task-b'], ['ops', 'claude', 'new-3']],
  ['missing Ops and Claude', ['task-a', 'codex', 'task-b'], ['new-1', 'new-2', 'codex']],
  ['reordered roles', ['task-a', 'codex', 'ops', 'task-b', 'claude'], ['ops', 'claude', 'codex']],
  ['already repaired deck', ['ops', 'claude', 'codex', 'task-a', 'task-b'], ['ops', 'claude', 'codex']],
]) test(`recovery: ${name} restores 1/2/3 and preserves additional tabs and another project`, mac, t => {
  const other = ['other', ['foreign-ops', 'foreign-task']];
  const f = recover(t, { stored: state(['ops', 'claude', 'codex']), windows: [other, ['deck', tabs]] });
  assert.equal(f.output, as(['ok', [other, ['deck', [...ids, 'task-a', 'task-b']]], ids[0]]));
  assert.equal(readFileSync(f.file, 'utf8'), state(ids));
  assert.equal(statSync(f.file).mode & 0o777, 0o600);
});

for (const [name, stored] of [
  ['missing state', undefined], ['all stale IDs', state(['ops', 'claude', 'codex'])],
  ['malformed state', 'orbit-deck-v1\nops\nclaude'], ['unknown version', 'orbit-deck-v2\nops\nclaude\ncodex'],
  ['duplicate IDs', state(['ops', 'ops', 'codex'])], ['invalid legacy', 'Ops title with spaces'],
]) test(`recovery: ${name} creates a deck without touching unrelated windows`, mac, t => {
  const other = ['other', ['foreign-ops', 'foreign-task']];
  const f = recover(t, { stored, windows: [other] });
  assert.equal(f.output, as(['ok', [other, ['created', ['new-1', 'new-2', 'new-3']]], 'new-1']));
  assert.equal(readFileSync(f.file, 'utf8'), state(['new-1', 'new-2', 'new-3']));
});

test('recovery: legacy Ops identity migrates and preserves unidentifiable old role tabs', mac, t => {
  const f = recover(t, { stored: 'ops', windows: [['deck', ['old-claude', 'ops', 'old-codex']]] });
  assert.equal(f.output, as(['ok', [['deck', ['ops', 'new-2', 'new-3', 'old-claude', 'old-codex']]], 'ops']));
  assert.equal(readFileSync(f.file, 'utf8'), ['orbit-deck-v1', 'ops|ops-term|', 'new-2|new-2-term|new-2-token', 'new-3|new-3-term|new-3-token'].join('\n'));
});

test('recovery: identities in different windows refuse before mutating either window or state', mac, t => {
  const stored = state(['ops', 'claude', 'codex']);
  const windows = [['deck', ['ops']], ['other', ['claude', 'task']]];
  const f = recover(t, { stored, windows });
  assert.equal(f.output, as(['Agent Deck roles are in different windows; bring them into one window and relaunch.', windows, '']));
  assert.equal(readFileSync(f.file, 'utf8'), stored);
});

test('recovery: a failed tab creation persists completed repair for the next launch', mac, t => {
  const f = recover(t, { stored: state(['ops', 'claude', 'codex']), windows: [['deck', ['codex']]], fail: 'create-2' });
  assert.equal(f.output, as(['fixture create failed', [['deck', ['codex', 'new-1']]], '']));
  assert.equal(readFileSync(f.file, 'utf8'), state(['new-1', '', 'codex']));
});

test('recovery: a reused tab ID with a different terminal UUID cannot adopt another project', mac, t => {
  const other = ['other', ['ops', 'foreign-task']];
  const f = recover(t, { stored: state(['ops', 'claude', 'codex']),
    windows: [other, ['deck', ['claude', 'codex', 'task']]], terminals: { ops: ['replacement-terminal'] } });
  assert.equal(f.output, as(['ok', [other, ['deck', ['new-1', 'claude', 'codex', 'task']]], 'new-1']));
  assert.equal(readFileSync(f.file, 'utf8'), state(['new-1', 'claude', 'codex']));
});

test('recovery: an original role terminal survives even when another split has focus', mac, t => {
  const f = recover(t, { stored: state(['ops', 'claude', 'codex']), windows: [['deck', ['ops', 'claude', 'codex']]],
    terminals: { ops: ['server-split', 'ops-term'] } });
  assert.equal(f.output, as(['ok', [['deck', ['ops', 'claude', 'codex']]], 'ops']));
});

test('recovery: a partial publication resumes repair without duplicating the newly created role', mac, t => {
  const f = recover(t, { stored: state(['new-1', '', 'codex']), windows: [['deck', ['codex', 'new-1']]] });
  assert.equal(f.output, as(['ok', [['deck', ['new-1', 'new-2', 'codex']]], 'new-1']));
  assert.equal(readFileSync(f.file, 'utf8'), state(['new-1', 'new-2', 'codex']));
});

for (const fail of ['move', 'no-move']) test(`recovery: ${fail} failure is reported without closing surviving tabs`, mac, t => {
  const stored = state(['ops', 'claude', 'codex']);
  const windows = [['deck', ['codex', 'claude', 'ops', 'task']]];
  const f = recover(t, { stored, windows, fail });
  assert.equal(f.output, as([fail === 'move' ? 'fixture move failed' : 'Agent Deck could not restore role tab order.', windows, '']));
  assert.equal(readFileSync(f.file, 'utf8'), stored);
});

test('state writer: versioned state atomically replaces a symlink without modifying its target', mac, t => {
  const f = fixture(t), file = join(f.dir, 'state'), target = join(f.dir, 'target');
  writeFileSync(target, 'keep'); symlinkSync(target, file);
  const source = deckScript({ main: f.main, worktrees: f.main });
  assert.ok(source.includes('-- Ghostty process boundary'), 'deck exposes isolated recovery orchestration');
  const core = source.split('-- Ghostty process boundary')[0];
  const r = spawnExited('osascript', ['-e', `${core}\nsaveRoleIds(${as(f.dir)}, ${as(file)}, ${as(['ops', 'claude', 'codex'].map(identity))})`], { env: f.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(target, 'utf8'), 'keep');
  assert.equal(readFileSync(file, 'utf8'), state(['ops', 'claude', 'codex']));
});

test('state writer: directory symlinks fail without placing state inside the target', mac, t => {
  const f = fixture(t), file = join(f.dir, 'state'), target = join(f.dir, 'target');
  mkdirSync(target); symlinkSync(target, file);
  const core = deckScript({ main: f.main, worktrees: f.main }).split('-- Ghostty process boundary')[0];
  const r = spawnExited('osascript', ['-e', `${core}\nsaveRoleIds(${as(f.dir)}, ${as(file)}, ${as(['ops', 'claude', 'codex'].map(identity))})`], { env: f.env, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.equal(statSync(target).isDirectory(), true);
  assert.deepEqual(readdirSync(target), []);
});

const noZsh = spawnSync('zsh', ['--version']).status !== 0;
function viewRun(t, { reply = '\\x1b', command = 'claude agents', persistent = 'claude', role = 'claude', exit = 0, tty = true, color = true, boot = false, interrupted = false, readiness = '' } = {}) {
  const f = fixture(t);
  writeFileSync(join(f.bin, 'claude'), '#!/bin/sh\nprintf "view-run:%s\\n" "$*"\n' + (interrupted ? 'kill -INT $$\n' : 'exit "$VIEW_EXIT"\n'), { mode: 0o755 });
  writeFileSync(join(f.bin, 'fzf'), '#!/bin/sh\ncat >/dev/null\nprintf "%s\\n" "$FZF_PICK"\n', { mode: 0o755 });
  if (command === 'ops') rmSync(join(f.main, '.orbit/config.json')); // real unavailable-project failure, no collectors
  // Pause at the real read boundary, after the production reopen marker and before
  // builtin read changes ICANON. The stalled control never enters builtin read.
  const delayRead = readiness ? `
read() {
  if [[ "$*" == '-r -s -k 1 key' ]]; then
    command python3 -c 'import termios; print("readiness: canonical=" + str(int(bool(termios.tcgetattr(0)[3] & termios.ICANON))), flush=True)'
    print -r -- "readiness: shell=$$"
    zmodload zsh/zselect
    # clock-allow: expose the pre-cbreak race; the stalled control outlasts the unchanged driver deadline
    zselect -t ${readiness === 'stalled' ? 6000 : 50}
  fi
  builtin read "$@"
}
` : '';
  const script = `source "$AGENTS_FILE"\n${delayRead}\n_agent_run_once\nprint -r -- "shell:interactive=$options[interactive] hooks=$precmd_functions"\nprint -r -- "children:$(jobs -p)"\nread -z queued && print -r -- "pretyped:$queued"\ncommand env | command grep '^AGENT_' || true`;
  writeFileSync(join(f.home, '.zshrc'), 'source "$AGENTS_FILE"\nPS1="SHELL_READY "\n');
  const env = { ...f.env, AGENTS_FILE: join(ROOT, 'ops/agents.zsh'), AGENT_RUN: command,
    AGENT_ROLE: role, AGENT_DECK_ROLE: persistent, VIEW_EXIT: String(exit), OPS_PTY_TIMEOUT: '12',
    OPS_PTY_WAIT_NONCANONICAL: '1', OPS_PTY_TRACE: readiness ? '1' : '', NO_COLOR: color ? '' : '1', FZF_PICK: f.main };
  const shellArgs = boot ? ['-d', '-i'] : ['-f', '-i', '-c', script];
  const options = { cwd: f.main, env, encoding: 'utf8', timeout: 16000 };
  return tty ? exited(f.pty.run(['esc shell', reply, 'zsh', ...shellArgs], options)) : spawnExited('zsh', shellArgs, options);
}

test('persistent view: EOF readiness waits for cbreak before sending one EOF', { skip: noZsh }, t => {
  const r = viewRun(t, { reply: '\\x04', readiness: 'delayed' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /readiness: canonical=1/);
  assert.deepEqual(r.stderr.match(/pty-run: input[^\n]*/g), ['pty-run: input bytes=1 canonical=0']);
  assert.equal((r.stdout.match(/view-run:agents/g) || []).length, 1);
  assert.match(r.stdout, /shell:interactive=on hooks=\r?\nchildren:\r?\n/);
  assert.doesNotMatch(r.stdout, /^AGENT_(RUN|DECK_ROLE|DECK_TERM_FILE)=/m);
});

test('persistent view: stalled EOF readiness fails with progress diagnostics and reaps the shell', { skip: noZsh }, t => {
  const r = viewRun(t, { reply: '\\x04', readiness: 'stalled' });
  assert.equal(r.error, undefined, r.stderr + r.stdout); // the driver, not spawnSync's outer cap, ended it
  assert.equal(r.status, 124, r.stderr + r.stdout);
  assert.match(r.stdout, /readiness: canonical=1/);
  assert.match(r.stderr, /PTY deadline exceeded after 12s; waiting for noncanonical terminal; marker_seen=1 input_sent=0 canonical=1/);
  assert.doesNotMatch(r.stderr, /pty-run: input/);
  assert.doesNotMatch(r.stdout, /shell:interactive=/);
  const pid = Number(r.stdout.match(/readiness: shell=(\d+)/)?.[1]);
  assert.ok(Number.isInteger(pid) && pid > 1, r.stdout);
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
});

for (const [name, reply, count] of [['Escape', '\\x1b', 1], ['Enter twice then Escape', '\\r\\r\\x1b', 3], ['EOF', '\\x04', 1]]) {
  test(`persistent view: ${name} leaves an interactive shell without hooks or jobs`, { skip: noZsh }, t => {
    const r = viewRun(t, { reply });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal((r.stdout.match(/view-run:agents/g) || []).length, count);
    assert.match(r.stdout, /↩ claude agents exited · enter reopens claude agents · esc shell/);
    assert.match(r.stdout, /\x1b\[38;2;115;122;162mback to Ops: ⌘1 · ⌘esc\x1b\[0m/);
    assert.match(r.stdout, /shell:interactive=on hooks=\r?\nchildren:\r?\n/);
    assert.doesNotMatch(r.stdout, /^AGENT_(RUN|DECK_ROLE|DECK_TERM_FILE)=/m);
  });
}

test('persistent view: a failed view reports its status and still offers explicit retry', { skip: noZsh }, t => {
  const r = viewRun(t, { exit: 7 });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /claude agents failed \(exit 7\)/);
  assert.match(r.stdout, /enter reopens claude agents/);
});

test('persistent view: a SIGINT exit reaches the reopen prompt with an interrupted outcome', { skip: noZsh }, t => {
  const r = viewRun(t, { interrupted: true });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /claude agents interrupted \(exit 130\)/);
  assert.match(r.stdout, /enter reopens claude agents/);
  assert.doesNotMatch(r.stdout, /failed/);
});

for (const [name, opts] of [
  ['nonterminal', { tty: false }], ['ordinary AGENT_RUN', { persistent: '' }],
  ['task command with inherited marker', { command: 'claude --bg task' }],
]) test(`one-shot boundary: ${name} terminates without a retry prompt`, { skip: noZsh }, t => {
  const r = viewRun(t, opts);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal((r.stdout.match(/view-run:/g) || []).length, 1);
  assert.doesNotMatch(r.stdout, /enter reopens/);
});

test('persistent view: NO_COLOR keeps return and reopen guidance readable without escapes', { skip: noZsh }, t => {
  const r = viewRun(t, { color: false });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /back to Ops: ⌘1 · ⌘esc/);
  assert.doesNotMatch(r.stdout, /\x1b\[/);
});

test('persistent view: actual first prompt launches once and Escape returns to the shell prompt', { skip: noZsh }, t => {
  const r = viewRun(t, { boot: true, reply: '\\x1bexit\\r' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal((r.stdout.match(/view-run:agents/g) || []).length, 1);
  assert.match(r.stdout, /SHELL_READY/);
});

test('persistent Codex view: the real wt picker re-sources safely and keeps its pretyped command', { skip: noZsh }, t => {
  const r = viewRun(t, { command: 'wt', persistent: 'codex', role: 'codex' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /↩ wt exited · enter reopens wt · esc shell/);
  assert.match(r.stdout, /pretyped:codex/);
  assert.match(r.stdout, /shell:interactive=on hooks=\r?\nchildren:\r?\n/);
});

test('persistent Ops view: real ops failure can return to a shell without cache watchers', { skip: noZsh }, t => {
  const r = viewRun(t, { command: 'ops', persistent: 'ops', role: 'ops' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /ops failed \(exit 1\)/);
  assert.match(r.stdout, /↩ ops exited · enter reopens ops · esc shell/);
  assert.match(r.stdout, /shell:interactive=on hooks=\r?\nchildren:\r?\n/);
});
