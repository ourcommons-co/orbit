// Kept apart from ops-tooling.test.mjs (section 6, the CLEAN UP view) to keep that suite smaller: the pure tests of ops/agent_holds.mjs, which finds every worktree a live agent holds. A
// path a command names (cd, pushd, git -C) resolves to its worktree; a Claude transcript and a Codex rollout
// count only the agent's own calls, never tool output; and collect() groups sub-agents, child processes and a
// chain's units under the agent that owns them. The clean-up view that renders these records, and wt clean
// that acts on them, stay pinned in ops-tooling.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claudeTouches, claudeTranscriptScan, codexTouches, collect, commandPaths, format, liveChains, liveProcs, processLayer, roots, worktreeResolver } from '../ops/agent_holds.mjs';
import { guard, inFlightTag, parseLive } from '../ops/backlog_view.mjs';
import { render } from '../ops/clean_view.mjs';
import { launch } from '../ops/brainstorm.mjs';
import { writeSeedlingHeader } from '../ops/seedling.mjs';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

function seedlingHoldFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'codex-seedling-holds-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), wt = join(base, 'trees'), ideas = join(base, 'idea notes');
  const space = join(wt, 'brainstorm'), tree = join(wt, 'seedling'), procs = join(base, 'procs.json');
  for (const d of [main, ideas, wt]) mkdirSync(d, { recursive: true });
  const git = (...args) => {
    const r = spawnExited('git', ['-C', main, ...args], { encoding: 'utf8', env: hermeticEnv({ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
    }) });
    assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  git('init', '-q'); hermeticGit(main); git('commit', '--allow-empty', '-qm', 'fixture');
  adoptFixture(main, { backlog: false, extra: { paths: { worktrees: wt, ideas } } });
  git('worktree', 'add', '-q', '--detach', '--lock', '--reason', 'ops brainstorm space', space);
  git('worktree', 'add', '-qb', 'chore/mint-brainstorm-saved-idea', tree);
  git('worktree', 'lock', '--reason', 'orbit:brainstorm=saved-idea', tree);
  const launchOptions = { agent: 'codex', topic: 'Saved idea', dir: space, main, wt, ideas, sha: 'abc',
    backlog: { branch: 'chore/mint-brainstorm-saved-idea', worktree: tree, dir: join(tree, 'docs/backlog') },
    env: { CODEX_HOME: join(base, 'codex') }, yolo: false };
  const started = launch(launchOptions);
  writeSeedlingHeader({ note: started.note, ideas, main, topic: 'Saved idea', provider: 'codex',
    session: started.session, launch: started.launch, backlogWt: tree });
  // The process command line comes from the real launcher, including its prompt and configuration.
  const words = spawnExited('sh', ['-c', 'eval "set -- $1"; printf "%s\\0" "$@"', 'sh', started.command], { encoding: 'utf8' });
  assert.equal(words.status, 0, words.stderr);
  const argv = words.stdout.split('\0');
  const args = argv.slice(argv.indexOf('codex')).filter(Boolean).join(' ');
  const rollout = join(base, 'rollout-root.jsonl');
  const thread = '22222222-2222-4222-8222-222222222222';
  writeFileSync(rollout, [
    { type: 'session_meta', payload: { id: thread, cwd: space, source: 'cli' } },
    { type: 'event_msg', payload: { type: 'task_started' } },
    { type: 'event_msg', payload: { type: 'task_complete' } },
  ].map(r => JSON.stringify(r)).join('\n') + '\n');
  const proc = { pid: 301, ppid: 1, cwd: space, args, started: 1000, files: [rollout] };
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(base, 'claude'), OPS_CLAUDE_PROJECTS: join(base, 'projects') };
  const probe = (rows = [proc]) => {
    writeFileSync(procs, JSON.stringify(rows));
    return collect({ main, worktrees: [main, space, tree], env });
  };
  return { base, main, ideas, space, tree, note: started.note, text: readFileSync(started.note, 'utf8'), proc, probe, git, thread, env, launchOptions };
}

test('BF-MVKLF9YBPIA4: collector identifies a launched Codex seedling before its pending session notification, including between turns', t => {
  const fx = seedlingHoldFixture(t);
  assert.match(fx.text, /^Session: pending$/m);
  const facts = fx.probe(), agent = facts.agents.get('codex:301');
  assert.equal(agent.status, 'done', 'the real root rollout reports a completed turn');
  assert.equal(agent.name, 'brainstorm: Saved idea');
  assert.match(format(facts), /\tbrainstorm: Saved idea\t/);
  writeFileSync(fx.note, fx.text.replace('Session: pending', `Session: ${fx.thread}`));
  assert.equal(fx.probe().agents.get('codex:301').name, 'brainstorm: Saved idea', 'recording the real session preserves identity');
  assert.equal(fx.probe([{ ...fx.proc, files: [] }]).agents.get('codex:301').name, 'brainstorm: Saved idea', 'a daemon-backed TUI needs no guessed rollout');
  fx.git('branch', '-m', 'chore/mint-brainstorm-saved-idea', 'chore/mint-brainstorm-saved-idea-12');
  assert.equal(fx.probe().agents.get('codex:301').name, 'brainstorm: Saved idea', 'numbered collision branches retain their topic identity');
  assert.equal(fx.probe([]).agents.size, 0, 'a saved note without its live process is not an owner');
});

test('BF-MVKLF9YBPIA4: reopening a note cannot revoke the original live Codex launch identity', t => {
  const fx = seedlingHoldFixture(t);
  const second = launch(fx.launchOptions);
  assert.equal(second.note, fx.note);
  writeSeedlingHeader({ note: second.note, ideas: fx.ideas, main: fx.main, topic: 'Saved idea', provider: 'codex',
    launch: second.launch, backlogWt: fx.tree });
  assert.equal(fx.probe().agents.get('codex:301').name, 'brainstorm: Saved idea', 'the older process still owns its tree after the newer one exits');
});

test('BF-MVKLF9YBPIA4: notes cannot manufacture, redirect or revoke a live Codex launch identity', t => {
  const fx = seedlingHoldFixture(t);
  const unchanged = why => {
    assert.equal(fx.probe().agents.get('codex:301').name, 'brainstorm: Saved idea', why);
    assert.equal(fx.probe([{ ...fx.proc, args: 'codex' }]).agents.get('codex:301').name, '', `ordinary Codex: ${why}`);
  };
  for (const [why, text] of [
    ['malformed text', 'not a seedling'],
    ['missing project', fx.text.replace(/^Project: .*\n/m, '')],
    ['another project', fx.text.replace(`Project: ${fx.main}`, `Project: ${fx.space}`)],
    ['wrong provider', fx.text.replace('Provider: codex', 'Provider: claude')],
    ['stale launch', fx.text.replace(/^Launch: .*/m, `Launch: ${fx.thread}`)],
    ['malformed session', fx.text.replace('Session: pending', 'Session: ----------')],
    ['duplicate metadata', fx.text.replace('Provider: codex', 'Provider: codex\nProvider: codex')],
    ['different topic', fx.text.replace('# Saved idea', '# Another topic')],
    ['arbitrary folder', fx.text.replace(`Backlog worktree: ${fx.tree}`, `Backlog worktree: ${fx.base}`)],
    ['shared space', fx.text.replace(`Backlog worktree: ${fx.tree}`, `Backlog worktree: ${fx.space}`)],
  ]) { writeFileSync(fx.note, text); unchanged(why); }
  rmSync(fx.note); unchanged('missing file');
  const outside = join(fx.base, 'outside.md'); writeFileSync(outside, fx.text); symlinkSync(outside, fx.note);
  unchanged('note symlink escapes ideas');
  rmSync(fx.note); writeFileSync(fx.note, fx.text);
});

test('BF-MVKLF9YBPIA4: invalid launch facts cannot name a Codex owner or grant arbitrary path ownership', t => {
  const fx = seedlingHoldFixture(t);
  const unnamed = (why, rows) => assert.equal(fx.probe(rows).agents.get('codex:301').name, '', why);
  unnamed('ordinary unnamed Codex', [{ ...fx.proc, args: 'codex' }]);
  unnamed('invalid marker payload', [{ ...fx.proc, args: 'codex [orbit-seedling:bm90LWpzb24]' }]);
  unnamed('a seedling command outside the shared space', [{ ...fx.proc, cwd: fx.main }]);
  unnamed('ambiguous markers', [{ ...fx.proc, args: `${fx.proc.args} ${fx.proc.args}` }]);
  const marker = fx.proc.args.match(/\[orbit-seedling:([A-Za-z0-9_-]+)\]/);
  const identity = JSON.parse(Buffer.from(marker[1], 'base64url').toString('utf8'));
  for (const [why, change] of [
    ['foreign project', { main: fx.space }], ['arbitrary folder', { backlogWt: fx.base }],
    ['shared space', { backlogWt: fx.space }], ['another topic', { topic: 'Another topic' }],
    ['malformed token', { launch: '-'.repeat(36) }], ['record injection', { topic: 'Saved idea\nAGENT\tx' }],
  ]) {
    const bad = `[orbit-seedling:${Buffer.from(JSON.stringify({ ...identity, ...change })).toString('base64url')}]`;
    unnamed(why, [{ ...fx.proc, args: fx.proc.args.replace(marker[0], bad) }]);
  }
  fx.git('worktree', 'unlock', fx.tree);
  unnamed('missing lock');
  fx.git('worktree', 'lock', '--reason', 'orbit:brainstorm=other-topic', fx.tree);
  unnamed('registered tree with a different topic lock');
  fx.git('worktree', 'unlock', fx.tree);
  fx.git('worktree', 'lock', '--reason', 'orbit:brainstorm=saved-idea', fx.tree);
  fx.git('branch', '-m', 'chore/mint-brainstorm-saved-idea', 'chore/unrelated');
  unnamed('registered tree on an unrelated branch');
});

test('BF-MVKLF9YBPIA4: ps and lsof collection retains the launch marker in a multiline Codex argv', t => {
  const fx = seedlingHoldFixture(t), bin = join(fx.base, 'bin');
  mkdirSync(bin);
  const ps = join(bin, 'ps'), lsof = join(bin, 'lsof');
  writeFileSync(ps, `#!${process.execPath}\nif (!process.argv.includes('-ww')) process.exit(1);\n` +
    `process.stdout.write(${JSON.stringify(`301 1 ?? Mon Oct 26 10:00:00 2026 ${fx.proc.args}\n`)});\n`);
  writeFileSync(lsof, `#!${process.execPath}\nprocess.stdout.write(${JSON.stringify(`p301\nfcwd\nn${fx.space}\nf10\nn${fx.proc.files[0]}\n`)});\n`);
  chmodSync(ps, 0o755); chmodSync(lsof, 0o755);
  const env = { ...fx.env, OPS_PROCS: undefined, PATH: `${bin}:${process.env.PATH}` }; // path-allow: git inspects the scratch worktrees while ps and lsof return fixture records
  const facts = collect({ main: fx.main, worktrees: [fx.main, fx.space, fx.tree], env });
  assert.equal(facts.agents.get('codex:301').name, 'brainstorm: Saved idea');
  assert.equal(facts.agents.get('codex:301').status, 'done');
});

test('commandPaths finds cd, pushd and git -C targets in mixed commands and skips relative paths', () => {
  assert.deepEqual(commandPaths(`cd /a/b && git status; pushd ~/x; cd ../rel; git -C '/c/d' log; git -C rel log`), ['/a/b', '~/x', '/c/d']);
  assert.deepEqual(commandPaths('cd \\"/e/f\\" && ls'), ['/e/f'], 'the escaped quotes of a Codex cmd string');
});

// BF-MVFY8EG09GCY: inspection from another folder must not claim the inspected worktree.
const READ_ONLY_GIT = [
  'status', 'status --short --branch', 'log', 'log --oneline -5', 'show HEAD',
  'diff', 'diff --cached --name-only', 'rev-parse --show-toplevel', 'branch --list',
  'branch', 'branch --show-current', 'stash list',
];
const HOLDING_GIT = [
  'commit -m change', 'add .', 'switch topic', 'checkout topic', 'reset --hard',
  'stash', 'stash pop', 'merge topic', 'rebase main', 'push', 'worktree remove /w/other',
  'unknown-subcommand', 'constructor', '__proto__', 'toString', 'branch topic', 'branch -D topic', 'branch --list -d topic',
  'branch -- new-topic --list', 'branch --list --edit-description', 'branch --list --del topic', 'stash list --output=out', 'diff --output=/w/target/out',
  'log --output /w/target/out', 'show --output=/w/target/out', 'status --future-option',
  'diff --ext-diff', 'log --ext-diff', 'show --textconv',
];
for (const provider of ['Claude', 'Codex']) {
  const touches = (command) => {
    const timestamp = '2026-10-23T00:00:00.000Z';
    return provider === 'Claude'
      ? claudeTouches(JSON.stringify({ timestamp, cwd: '/w/own', message: { content: [
        { type: 'tool_use', name: 'Bash', input: { command } },
      ] } }))
      : codexTouches(JSON.stringify({ timestamp, type: 'response_item', payload: {
        type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: command, workdir: '/w/own' }),
      } }));
  };
  test(`BF-MVFY8EG09GCY: ${provider} read-only git -C inspections do not touch another worktree`, () => {
    for (const args of READ_ONLY_GIT) {
      const got = touches(`git -C '/w/target' ${args}`);
      assert.deepEqual(got.map(({ path }) => path), ['/w/own'], args);
    }
    assert.deepEqual(touches('git --no-pager -C "/w/target" log --oneline').map(({ path }) => path), ['/w/own']);
    assert.deepEqual(touches('git -C /w/a status && git -C /w/b log').map(({ path }) => path), ['/w/own']);
  });
  test(`BF-MVFY8EG09GCY: ${provider} git writes, unknown forms and cd still touch the worktree`, () => {
    for (const args of HOLDING_GIT) {
      assert.ok(touches(`git -C /w/target ${args}`).some(({ path, how }) => path === '/w/target' && how === 'cd'), args);
    }
    for (const command of [
      'cd /w/target && git status', 'pushd /w/target; git log',
      'git -C /w/target status; git -C /w/target add .',
      'git() { command git -C \"$2\" add .; }; git -C /w/target status',
      'export GIT_EXTERNAL_DIFF=writer; git -C /w/target diff',
      'git config --global diff.external writer; git -C /w/target diff',
      'git -C /w/target diff > /w/target/out', 'git -c alias.status=add -C /w/target status',
      'git -C /w/target -c diff.external=writer diff',
      'git -C /w/target status | writer',
      'env OPTION=value git -C /w/target status', 'git -C /w/target status "$DYNAMIC"',
      'git -C /w/target status $(writer)', 'git -C /w/target status`writer`',
      'git -C /w/target status "unterminated',
    ]) assert.ok(touches(command).some(({ path }) => path === '/w/target'), command);
  });
}

test('only wholly read-only git command lists are exempt, and cd always holds', () => {
  assert.deepEqual(commandPaths('git -C /w/read status; git -C /w/write add .'), ['/w/read', '/w/write']);
  assert.deepEqual(commandPaths('cd /w/read && git status'), ['/w/read']);
  assert.deepEqual(commandPaths('git -C /w/first -C /w/second status'), ['/w/first', '/w/second'], 'multiple -C targets are not proven read-only');
});

test('Codex direct exec names decode quoted commands while unknown wrappers retain conservative holds', () => {
  const call = (name, args) => JSON.stringify({ timestamp: '2026-10-23T00:00:00Z', payload: {
    type: 'function_call', name, arguments: JSON.stringify(args),
  } });
  assert.deepEqual(codexTouches(call('functions.exec_command', { cmd: 'git -C \"/w/target\" status' })), []);
  assert.deepEqual(codexTouches(call('unknown_wrapper', { cmd: 'git -C /w/target status' })).map(({ path }) => path), ['/w/target']);
});

test('a path resolves to the deepest worktree that contains it, never to a sibling sharing its prefix or the main checkout', () => {
  const r = worktreeResolver(['/m', '/w/codex', '/w/codex-unit7', '/m/.claude/worktrees/x'], '/m');
  assert.equal(r('/w/codex-unit7/apps/web'), '/w/codex-unit7');
  assert.equal(r('/w/codex/'), '/w/codex');
  assert.equal(r('/w/codex-unit70'), null);
  assert.equal(r('/m/.claude/worktrees/x/src/a.ts'), '/m/.claude/worktrees/x');
  assert.equal(r('/m/apps/web'), null, 'the main checkout is never held');
});

test('a Claude transcript counts only the agent\'s own tool calls, never tool output', () => {
  const ts = '2026-09-30T07:00:00.000Z';
  const text = [
    JSON.stringify({ type: 'assistant', timestamp: ts, cwd: '/m', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'cd /w/a && git status' } }] } }),
    JSON.stringify({ type: 'assistant', timestamp: ts, cwd: '/m', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: '/w/b/src/x.ts' } }] } }),
    JSON.stringify({ type: 'assistant', timestamp: ts, cwd: '/m', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/w/r/a.ts' } }] } }),
    JSON.stringify({ type: 'user', timestamp: ts, cwd: '/m', message: { content: [{ type: 'tool_result', tool_use_id: 'x', content: 'worktree /w/c "tool_use" cd /w/c' }] } }),
  ].join('\n');
  const got = claudeTouches(text, 'rev').map(({ path, how, via }) => `${how} ${path} ${via}`);
  assert.deepEqual(got, ['cwd /m rev', 'cd /w/a rev', 'cwd /m rev', 'edit /w/b/src/x.ts rev', 'cwd /m rev']);
  assert.equal(claudeTouches(text)[0].at, Date.parse(ts) / 1000);
});

// BF-MVEX7TIP7717: a call a hook or the isolation guard refused never ran, so it touched nothing. A Bash call
// that ran and failed reports "Exit code <n>", and still counts.
test('a Claude tool call that never ran is no touch; a Bash call that ran and failed still is', () => {
  const ts = '2026-10-19T07:00:00.000Z';
  const use = (id, name, input) => JSON.stringify({ type: 'assistant', timestamp: ts, message: { content: [{ type: 'tool_use', id, name, input }] } });
  const result = (id, content, is_error = true) => JSON.stringify({ type: 'user', timestamp: ts, message: { content: [{ type: 'tool_result', tool_use_id: id, is_error, content }] } });
  const text = [
    use('u1', 'Bash', { command: 'git -C /w/refused status --short' }),
    result('u1', 'This session is isolated in the worktree /w/own, but this command names git. Refusing to run it.'),
    use('u2', 'Bash', { command: 'cd /w/ran && false' }),
    result('u2', [{ type: 'text', text: 'Exit code 1\n' }]),
    use('u3', 'Edit', { file_path: '/w/blocked/x.ts' }),
    result('u3', 'PreToolUse:Edit hook error: ["guard"]: BLOCKED: not here'),
    use('u4', 'Bash', { command: 'cd /w/ok && ls' }),
    result('u4', 'a.ts', false),
    use('u5', 'Bash', { command: 'cd /w/rewritten && ls' }),
    result('u5', '[pruned: Bash cd /w/rewritten && ls — 1 lines]'),   // an error that does not say it never ran: it ran
    use('u6', 'Edit', { file_path: '/w/badinput/y.ts' }),
    result('u6', '<tool_use_error>String to replace not found in file.</tool_use_error>'),
    use('u7', 'Bash', { command: 'cd /w/denied' }),
    result('u7', "The user doesn't want to proceed with this tool use."),
  ].join('\n');
  assert.deepEqual(claudeTouches(text).map(({ path, how }) => `${how} ${path}`), ['cd /w/ran', 'cd /w/ok', 'cd /w/rewritten']);
  // a row whose every call was refused records no cwd either
  const cwdRow = JSON.stringify({ type: 'assistant', timestamp: ts, cwd: '/w/where', message: { content: [{ type: 'tool_use', id: 'c1', name: 'Bash', input: { command: 'ls' } }] } });
  assert.deepEqual(claudeTouches([cwdRow, result('c1', 'PreToolUse:Bash hook error: BLOCKED')].join('\n')), []);
});

test('a Claude session holds a worktree a process it started runs in, as child', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-holds-claude-child-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const own = join(base, 'wt', 'own'), task = join(base, 'wt', 'task');
  for (const d of [own, task, join(base, 'sessions'), join(base, 'projects')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(base, 'sessions', '70.json'), JSON.stringify({ sessionId: 's-70', kind: 'interactive', status: 'idle', cwd: own }));
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 70, ppid: 1, args: 'claude', cwd: own, started: 1000 },
    { pid: 71, ppid: 70, args: '/bin/zsh -c cd task && npm run dev', cwd: task, started: 1000 },
    { pid: 72, ppid: 71, args: 'node server.js', cwd: task, started: 1000 },
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(base, 'sessions'), OPS_CLAUDE_PROJECTS: join(base, 'projects'), OPS_CODEX_SESSIONS: join(base, 'codex') };
  const rows = format(collect({ worktrees: [own, task], main: '', env })).split('\n').map((l) => l.split('\t'));
  assert.deepEqual(rows.filter((r) => r[0] === 'HOLD').map((r) => `${r[1]} ${r[2]} ${r[3]}`).sort(), [`${own} claude:70 folder`, `${task} claude:70 child`]);
});

test('a Codex rollout counts workdir, patched files and cd targets of calls, never call output', () => {
  const ts = '2026-09-30T07:00:00.000Z';
  const call = (payload) => JSON.stringify({ timestamp: ts, type: 'response_item', payload });
  const text = [
    call({ type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'cd /w/u9 && ls', workdir: '/w/u7' }) }),
    call({ type: 'custom_tool_call', name: 'apply_patch', input: '*** Begin Patch\n*** Update File: /w/u8/a.ts\n@@\n-x\n+y\n*** End Patch' }),
    call({ type: 'function_call_output', call_id: 'c', output: JSON.stringify({ workdir: '/w/zz', cmd: 'cd /w/zz' }) }),
  ].join('\n');
  const got = codexTouches(text, 'Kant').map(({ path, how, at, via }) => `${how} ${path} ${at} ${via}`).sort();
  const at = Date.parse(ts) / 1000;
  assert.deepEqual(got, [`cd /w/u9 ${at} Kant`, `edit /w/u8/a.ts ${at} Kant`, `workdir /w/u7 ${at} Kant`]);
});

function chainScanFixture(t) {
  const main = realpathSync(mkdtempSync(join(tmpdir(), 'ops-chain-scan-')));
  t.after(() => rmSync(main, { recursive: true, force: true }));
  mkdirSync(join(main, '.orbit'));
  return { main, dir: join(main, '.orbit', 'chain') };
}

test('liveChains: an unreadable runs dir is reported, not read as no runs', t => {
  const { main, dir } = chainScanFixture(t);
  // ENOTDIR is deterministic even when the tests run as root.
  writeFileSync(dir, 'not a directory');
  const result = liveChains(main);
  assert.deepEqual(Object.keys(result.errors ?? {}), [dir]);
  assert.match(result.errors[dir], /runs root unreadable:.*ENOTDIR/);
  assert.deepEqual(result.runs, []);
  const procs = join(main, 'procs.json');
  writeFileSync(procs, '[]');
  const facts = collect({ worktrees: [], main, env: {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(main, 'sessions'), OPS_CLAUDE_PROJECTS: join(main, 'projects'),
  } });
  assert.deepEqual(facts.chainErrors, result.errors);
  assert.match(render({ text: format(facts), width: 300 }), /chain scan:.*runs root unreadable:.*ENOTDIR/);
});

test('liveChains: a missing runs dir or run log still means no runs', t => {
  const { main, dir } = chainScanFixture(t);
  assert.deepEqual(liveChains(main), { runs: [], errors: {} });
  mkdirSync(join(dir, 'starting'), { recursive: true });
  writeFileSync(join(dir, 'launch.lock'), 'a non-run entry');
  assert.deepEqual(liveChains(main), { runs: [], errors: {} });
});

test('liveChains: an unreadable run log is reported, not skipped', t => {
  const { main, dir } = chainScanFixture(t);
  // Reading a directory as a file fails on both CI platforms, without permission assumptions.
  mkdirSync(join(dir, 'a-broken', 'log.jsonl'), { recursive: true });
  mkdirSync(join(dir, 'z-live'));
  writeFileSync(join(dir, 'z-live', 'log.jsonl'), [
    { event: 'supervisor-start', session_id: 'supervisor' },
    { event: 'agent-launched', pid: 40, unit: 7 },
  ].map(JSON.stringify).join('\n') + '\n');
  const result = liveChains(main);
  assert.deepEqual(Object.keys(result.errors ?? {}), ['a-broken']);
  assert.match(result.errors['a-broken'], /run log unreadable:.*EISDIR/);
  assert.deepEqual(result.runs, [{ run: 'z-live', supervisor: 'supervisor', launched: [{ pid: 40, unit: 7 }] }]);

  const worktrees = [join(main, 'healthy-unit'), join(main, 'unreadable-unit')];
  const procs = join(main, 'procs.json');
  writeFileSync(procs, JSON.stringify(worktrees.map((cwd, i) => ({ pid: 40 + i, ppid: 1, args: 'claude', cwd }))));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(main, 'sessions'), OPS_CLAUDE_PROJECTS: join(main, 'projects') };
  const facts = collect({ worktrees, main, env });
  assert.deepEqual(facts.chainErrors, result.errors);
  assert.equal(facts.agents.get('claude:40').parent, 'chain:z-live');
  assert.equal(facts.agents.get('claude:41').parent, '', 'an agent without readable nesting is still listed');
  assert.deepEqual([...facts.holds.values()].map(h => [h.wt, h.how]), worktrees.map(wt => [wt, 'folder']));
  const cli = spawnExited(process.execPath, ['ops/agent_holds.mjs', main], {
    input: worktrees.join('\n'), encoding: 'utf8', env: hermeticEnv({ ...env }),
  });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /^CHAIN_ERROR\ta-broken\trun log unreadable:.*EISDIR/m);
  const text = [cli.stdout, ...worktrees.map((wt, i) => [
    'WT', wt, `fix/${wt.split('/').at(-1)}`, '0', '', '', '', '', '', `agent\x1fclaude (pid ${40 + i})`,
  ].join('\t'))].join('\n');
  const view = render({ text, width: 300, git: () => '' }).replace(/\x1b\[[0-9;]*m/g, '');
  assert.match(view, /chain scan.*a-broken.*EISDIR/);
  assert.match(view, /claude 40/);
  assert.match(view, /claude 41/);
});

test('D5 monitored Claude units retain chain nesting', t => {
  const { main, dir } = chainScanFixture(t);
  const home = join(main, 'home'), sessions = join(home, '.claude', 'sessions');
  const projects = join(home, '.claude', 'projects'), unit = join(main, 'unit');
  for (const d of [sessions, projects, unit, join(dir, 'run1')]) mkdirSync(d, { recursive: true });
  const env = { HOME: home, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects };
  const record = (pid, sessionId, startedAt = 3000000) => writeFileSync(join(sessions, `${pid}.json`),
    JSON.stringify({ pid, sessionId, startedAt, status: 'working' }));
  record(20, 'supervisor'); record(41, 'unit-session'); record(42, 'unrelated');
  const supervisor = { pid: 20, ppid: 1, args: 'claude', cwd: main, started: 2000 };
  const monitor = { pid: 40, ppid: 1, args: 'node --import /orbit/lib/activation-entry.mjs /orbit/chain/claude-agent.mjs run1 7 unit-session -p --session-id unit-session', cwd: main, started: 3000 };
  const child = { pid: 41, ppid: 40, args: 'claude -p --session-id unit-session', cwd: unit, started: 3000 };
  const unrelated = { pid: 42, ppid: 40, args: 'claude -p --session-id unrelated', cwd: unit, started: 3000 };
  const log = rows => writeFileSync(join(dir, 'run1', 'log.jsonl'), rows.map(JSON.stringify).join('\n') + '\n');
  const events = [
    { event: 'supervisor-start', session_id: 'supervisor' },
    { event: 'agent-launched', pid: 40, unit: 7, session_id: 'unit-session' },
  ];
  log(events);
  const probe = processes => collect({ main, worktrees: [main, unit], env, processes });
  for (const liveSupervisor of [true, false]) {
    const facts = probe([...(liveSupervisor ? [supervisor] : []), monitor, child, unrelated]);
    const agent = facts.agents.get('claude:41');
    assert.equal(agent.name, 'unit 7');
    assert.equal(agent.parent, liveSupervisor ? 'claude:20' : 'chain:run1');
    assert.ok(facts.agents.has(agent.parent), 'every parent is present in the view');
    assert.equal(facts.agents.get('claude:42').parent, '', 'unrelated sibling inherits nothing');
    assert.equal(facts.holds.get(`${unit}\tclaude:41`).how, 'folder');
  }
  log([events[0], { event: 'recovery-launched', pid: 40, unit: 7,
    session_id: 'supervisor', agent_session_id: 'unit-session' }]);
  assert.equal(probe([supervisor, monitor, child]).agents.get('claude:41').parent, 'claude:20', 'recovery uses the agent session');
  log(events);
  record(42, 'unit-session');
  assert.equal(probe([monitor, child, unrelated]).agents.get('claude:41').parent, '', 'ambiguous children prove no ownership');
  record(42, 'unrelated');
  log([events[0], { ...events[1], pid: 41 }]);
  assert.equal(probe([supervisor, child]).agents.get('claude:41').parent, 'claude:20', 'legacy direct launch');
  record(41, 'other-session');
  assert.equal(probe([supervisor, child]).agents.get('claude:41').parent, '', 'reused direct Claude PID');
  record(41, 'unit-session');
  log(events);
  for (const badMonitor of [
    { ...monitor, args: 'node unrelated.mjs' },
    { ...monitor, args: monitor.args.replace('run1 7', 'other-run 7') },
    { ...monitor, args: monitor.args.replace('run1 7', 'run1 8') },
  ]) assert.equal(probe([badMonitor, child]).agents.get('claude:41').parent, '', 'reused monitor PID');
  record(41, 'other-session');
  assert.equal(probe([monitor, child]).agents.get('claude:41').parent, '', 'session identity must match');
  record(41, 'unit-session', 2999000);
  assert.equal(probe([monitor, child]).agents.get('claude:41').parent, '', 'stale session record after child PID reuse');
  rmSync(join(sessions, '41.json'));
  assert.equal(probe([monitor, child]).agents.get('claude:41').parent, '', 'missing session record proves no ownership');
  record(41, 'unit-session');
  assert.equal(probe([child]).agents.get('claude:41').parent, '', 'missing monitor proves no ownership');
  log([...events, { event: 'supervisor-stop' }]);
  assert.equal(probe([supervisor, monitor, child]).agents.get('claude:41').parent, '', 'stopped runs do not nest');
});

test('collect: agents hold their folder, their sub-agents\' and child processes\' worktrees, and a chain nests its units', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-holds-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const W = Object.fromEntries(['orch', 'u7', 'u8', 'u9', 'mint', 'refresh', 'sub', 'unit', 'idle'].map((k) => [k, join(base, 'wt', k)]));
  const main = join(base, 'main');
  const dirs = { sessions: join(base, 'claude', 'sessions'), projects: join(base, 'claude', 'projects', '-enc'), codex: join(base, 'codex'), chain: join(main, '.orbit', 'chain', 'run1') };
  for (const d of [...Object.values(W), ...Object.values(dirs), join(dirs.projects, 's-20', 'subagents')]) mkdirSync(d, { recursive: true });
  const ts = '2026-09-30T07:00:00.000Z';
  const jsonl = (f, rows) => writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const use = (cwd, name, input) => ({ type: 'assistant', timestamp: ts, cwd, message: { content: [{ type: 'tool_use', name, input }] } });
  writeFileSync(join(dirs.sessions, '20.json'), JSON.stringify({ sessionId: 's-20', kind: 'interactive', status: 'busy', name: 'mint session', cwd: W.mint }));
  writeFileSync(join(dirs.sessions, '31.json'), JSON.stringify({ spare: true, kind: 'bg' }));
  writeFileSync(join(dirs.sessions, '40.json'), JSON.stringify({ sessionId: 's-40', kind: 'interactive', status: 'busy', cwd: W.unit }));
  jsonl(join(dirs.projects, 's-20.jsonl'), [
    use(W.mint, 'Bash', { command: `cd ${W.refresh} && git status` }),
    { type: 'user', timestamp: ts, cwd: W.mint, message: { content: [{ type: 'tool_result', content: `cd ${W.idle}` }] } },
  ]);
  jsonl(join(dirs.projects, 's-20', 'subagents', 'agent-1.jsonl'), [use(W.sub, 'Read', { file_path: join(W.sub, 'a.ts') })]);
  writeFileSync(join(dirs.projects, 's-20', 'subagents', 'agent-1.meta.json'), JSON.stringify({ description: 'Review the diff' }));
  const root = join(dirs.codex, 'rollout-root.jsonl'), sub = join(dirs.codex, 'rollout-sub.jsonl');
  const turn = (type) => ({ timestamp: ts, type: 'event_msg', payload: { type } });
  jsonl(root, [
    { timestamp: ts, type: 'session_meta', payload: { id: 'r', cwd: W.orch } },
    turn('task_started'),
    { timestamp: ts, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'ls', workdir: W.u7 }) } },
    turn('task_complete'),
  ]);
  const subRows = [
    { timestamp: ts, type: 'session_meta', payload: { id: 's1', parent_thread_id: 'r', agent_nickname: 'Kant', cwd: W.orch, source: { subagent: { thread_spawn: { parent_thread_id: 'r' } } } } },
    turn('task_started'),
    { timestamp: ts, type: 'response_item', payload: { type: 'custom_tool_call', name: 'apply_patch', input: `*** Begin Patch\n*** Update File: ${W.u8}/x.ts\n*** End Patch` } },
  ];
  jsonl(sub, subRows);
  jsonl(join(dirs.chain, 'log.jsonl'), [
    { event: 'supervisor-start', session_id: 's-20', run_id: 'run1' },
    { event: 'agent-launched', unit: 7, session_id: 's-40', pid: 40 },
  ]);
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 10, ppid: 1, args: 'codex --yolo', cwd: W.orch, started: 1000, files: [root, sub] },
    { pid: 11, ppid: 10, args: 'node server.js', cwd: join(W.u9, 'apps'), started: 1000 },
    { pid: 20, ppid: 1, args: 'claude', cwd: W.mint, started: 2000 },
    { pid: 30, ppid: 1, args: 'claude bg-pty-host --bg-pty-host /tmp/x.sock', cwd: '/tmp', started: 0 },
    { pid: 31, ppid: 30, args: 'claude bg-spare --bg-spare /tmp/x.claim', cwd: '/tmp', started: 0 },
    { pid: 40, ppid: 1, args: 'claude -p unit', cwd: W.unit, started: 3000 },
    { pid: 50, ppid: 1, args: 'claude mcp serve', cwd: W.idle, started: 0 },
    { pid: 60, ppid: 1, args: '/opt/claude-code/2.1.0/claude --chrome-native-host', cwd: W.idle, started: 0 },
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: dirs.sessions, OPS_CLAUDE_PROJECTS: join(base, 'claude', 'projects'), OPS_CODEX_SESSIONS: dirs.codex };
  const lines = format(collect({ worktrees: [main, ...Object.values(W)], main, env })).split('\n').map((l) => l.split('\t'));
  const agents = Object.fromEntries(lines.filter((l) => l[0] === 'AGENT').map((l) => [l[1], l]));
  assert.deepEqual(Object.keys(agents).sort(), ['claude:20', 'claude:40', 'codex:10'], 'daemon plumbing, spares, `claude mcp` and the Chrome bridge are not agents');
  assert.equal(agents['claude:40'][4], 'claude:20', 'the chain unit agent nests under its supervisor');
  assert.equal(agents['claude:40'][9], 'unit 7');
  assert.equal(agents['codex:10'][10], 'Kant', 'the orchestrator lists its live sub-agents');
  assert.equal(agents['codex:10'][6], 'working', 'the root turn is done but a sub-agent is mid-turn: the session is working');
  const holds = lines.filter((l) => l[0] === 'HOLD').map(([, wt, key, how, , via]) => `${wt.slice(base.length + 4)} ${key} ${how} ${via}`).sort();
  assert.deepEqual(holds, [
    'mint claude:20 folder ',
    'orch codex:10 folder ',
    'refresh claude:20 cd ',
    'sub claude:20 cwd Review the diff',
    'u7 codex:10 workdir ',
    'u8 codex:10 edit Kant',
    'u9 codex:10 child ',
    'unit claude:40 folder ',
  ], 'idle is only named in tool output, so nobody holds it');
  jsonl(sub, [...subRows, turn('task_complete')]);
  const after = format(collect({ worktrees: [main, ...Object.values(W)], main, env })).split('\n').map((l) => l.split('\t'));
  assert.equal(after.find((l) => l[1] === 'codex:10')[6], 'done', 'every thread done: the session is done');
});

// BF-MVEWBSCR3A6B: ps lists a Codex agent's short-lived descendant, which has exited (a zombie awaiting
// its parent) by the time lsof reads folders, so it has no cwd row yet still answers kill(pid, 0).
// ps and lsof are stubbed on PATH; both pids are real sleeps, so kill(pid, 0) succeeds for each.
function probeFixture(t, { childStat, lsofRows = true, lsofExit = 0 }) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-holds-probe-')));
  const sleeps = [spawn('sleep', ['30'], { detached: true }), spawn('sleep', ['30'], { detached: true })];
  const track = ownedProcesses(t, base);
  for (const s of sleeps) track(s.pid);
  const [agent, child] = sleeps.map((s) => s.pid);
  const bin = join(base, 'bin'), wt = join(base, 'wt');
  for (const d of [bin, wt, join(base, 'sessions'), join(base, 'projects'), join(base, 'codex')]) mkdirSync(d, { recursive: true });
  const script = (name, lines) => { writeFileSync(join(bin, name), ['#!/bin/sh', ...lines, ''].join('\n')); chmodSync(join(bin, name), 0o755); };
  script('ps', [
    'case "$*" in',
    `  *args=*) echo '${agent} 1 ?? Mon Oct 26 10:00:00 2026 codex exec'; echo '${child} ${agent} ?? Mon Oct 26 10:00:09 2026 node --test' ;;`,
    `  *stat=*) echo '${child} ${childStat}' ;;`,
    '  *) exit 2 ;;',
    'esac',
  ]);
  script('lsof', lsofRows ? [`echo 'p${agent}'; echo 'fcwd'; echo 'n${wt}'`, `exit ${lsofExit}`] : ['exit 1']);
  const env = { PATH: `${bin}:/usr/bin:/bin`, OPS_CLAUDE_SESSIONS: join(base, 'sessions'), OPS_CLAUDE_PROJECTS: join(base, 'projects'), OPS_CODEX_SESSIONS: join(base, 'codex') };
  const exit = () => Promise.all(sleeps.map((s) => new Promise((r) => { s.once('exit', r); s.kill(); })));
  return { env, wt, child, agent, exit };
}

test('every listed agent process gone before lsof runs (no rows at all) holds nothing and is not a refusal', async (t) => {
  const { env, wt, exit } = probeFixture(t, { childStat: 'S', lsofRows: false });
  await exit();
  assert.doesNotMatch(format(collect({ worktrees: [wt], main: '', env })), /^HOLD/m);
});

test('lsof printing no rows for a live agent still refuses the probe', (t) => {
  const { env, wt } = probeFixture(t, { childStat: 'S', lsofRows: false });
  assert.throws(() => collect({ worktrees: [wt], main: '', env }), /cleanup refused/);
});

test('a descendant that is a zombie when lsof runs holds no folder and does not refuse the probe', (t) => {
  const { env, wt } = probeFixture(t, { childStat: 'Z' });
  assert.match(format(collect({ worktrees: [wt], main: '', env })), /^AGENT\tcodex:\d+\tcodex/m);
});

test('BF-MVTFKAUISYN0: silent lsof exit 1 with surviving rows keeps their holds and checks missing pids', t => {
  for (const childStat of ['Z', 'S']) {
    const { env, wt, agent } = probeFixture(t, { childStat, lsofExit: 1 });
    if (childStat === 'S') assert.throws(() => collect({ worktrees: [wt], main: '', env }), /cleanup refused/);
    else assert.ok([...collect({ worktrees: [wt], main: '', env }).holds.values()].some(h => h.wt === wt && h.key === `codex:${agent}`));
  }
});

test('a live, non-zombie descendant whose folder lsof cannot read still refuses the probe', (t) => {
  for (const childStat of ['S', 'Zl']) {   // Zl: Linux, a zombie group leader whose other threads still run there
    const { env, wt, child } = probeFixture(t, { childStat });
    assert.throws(() => collect({ worktrees: [wt], main: '', env }), new RegExp(`cannot inspect process ${child} folder; cleanup refused`), childStat);
  }
});

test('R8: unavailable process inspection is an error, not an empty set of agents', () => {
  assert.throws(() => collect({ worktrees: [], main: '', env: { PATH: '/nonexistent' } }), /cannot inspect processes/);
});

// BF-MVT0K4WO5EWA: the sources that find a live agent's by-path holds: the Claude projects folder, a session's
// transcript, its sub-agents folder and their transcripts, a Codex rollout and a daemon rollout's header. One that
// is missing holds no record; one of the wrong kind (ENOTDIR, EISDIR: deterministic even as root) leaves the
// scan incomplete, never a scan that found nothing there.
function holdSourcesFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-holds-sources-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const W = Object.fromEntries(['claude', 'cd', 'sub', 'codex', 'workdir', 'tui', 'daemon'].map((k) => [k, join(base, 'wt', k)]));
  const sessions = join(base, 'sessions'), projects = join(base, 'projects'), session = join(projects, '-enc', 's-70');
  const S = {
    record: join(sessions, '70.json'), projects, transcript: `${session}.jsonl`, subagents: join(session, 'subagents'), subTranscript: join(session, 'subagents', 'agent-1.jsonl'),
    rollout: join(base, 'codex', 'rollout-80.jsonl'), daemonRollout: join(base, 'codex', 'rollout-90.jsonl'),
  };
  for (const d of [...Object.values(W), sessions, S.subagents, join(base, 'codex')]) mkdirSync(d, { recursive: true });
  const ts = '2026-10-29T07:00:00.000Z';
  const jsonl = (f, rows) => writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const use = (name, input) => ({ type: 'assistant', timestamp: ts, cwd: W.claude, message: { content: [{ type: 'tool_use', name, input }] } });
  const thread = (id, cwd, workdir) => [
    { timestamp: ts, type: 'session_meta', payload: { id, cwd } },
    { timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } },
    { timestamp: ts, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'ls', workdir }) } },
  ];
  writeFileSync(S.record, JSON.stringify({ sessionId: 's-70', status: 'busy', cwd: W.claude }));
  jsonl(S.transcript, [use('Bash', { command: `cd ${W.cd} && git status` })]);
  jsonl(S.subTranscript, [use('Edit', { file_path: join(W.sub, 'a.ts') })]);
  jsonl(S.rollout, thread('r-80', W.codex, W.workdir));
  // a daemon-backed codex (91) holds no rollout: the app-server daemon (90) holds it, and its header names 91's folder
  jsonl(S.daemonRollout, thread('r-90', W.tui, W.daemon));
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 70, ppid: 1, args: 'claude', cwd: W.claude, started: 0 },
    { pid: 80, ppid: 1, args: 'codex', cwd: W.codex, started: 0, files: [S.rollout] },
    { pid: 90, ppid: 1, args: 'codex app-server', cwd: base, started: 0, files: [S.daemonRollout] },
    { pid: 91, ppid: 1, args: 'codex', cwd: W.tui, started: 0 },
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects };
  const scan = () => collect({ worktrees: Object.values(W), main: '', env });
  const holds = () => [...scan().holds.values()].map((h) => `${h.wt.slice(base.length + 4)} ${h.key} ${h.how}`).sort();
  // swap(source, kind): put a file or folder in its place (kind null: nothing there) for the length of fn
  const swap = (source, kind, fn) => {
    renameSync(source, `${source}.saved`);
    if (kind === 'file') writeFileSync(source, 'the wrong kind');
    else if (kind === 'dir') mkdirSync(source);
    try { return fn(); } finally { rmSync(source, { recursive: true, force: true }); renameSync(`${source}.saved`, source); }
  };
  return { base, W, S, env, scan, holds, swap };
}

const HEALTHY_HOLDS = ['cd claude:70 cd', 'claude claude:70 folder', 'codex codex:80 folder', 'daemon codex:91 workdir',
  'sub claude:70 edit', 'tui codex:91 folder', 'workdir codex:80 workdir'];

test('collect: unreadable transcript sources report incomplete holds', (t) => {
  const fx = holdSourcesFixture(t);
  assert.deepEqual(fx.holds(), HEALTHY_HOLDS, 'readable sources: every by-path hold, beside each agent\'s folder');
  const cases = [
    // what, source, the wrong kind, its error, the holds that go with it when it is missing (a session's
    // sub-agents sit beside its transcript, so they go with it)
    ['Claude projects', fx.S.projects, 'file', 'ENOTDIR', ['cd claude:70 cd', 'sub claude:70 edit']],
    ['Claude transcript', fx.S.transcript, 'dir', 'EISDIR', ['cd claude:70 cd', 'sub claude:70 edit']],
    ['Claude sub-agents', fx.S.subagents, 'file', 'ENOTDIR', ['sub claude:70 edit']],
    ['Claude sub-agent transcript', fx.S.subTranscript, 'dir', 'EISDIR', ['sub claude:70 edit']],
    ['Codex rollout', fx.S.rollout, 'dir', 'EISDIR', ['workdir codex:80 workdir']],
    ['Codex rollout', fx.S.daemonRollout, 'dir', 'EISDIR', ['daemon codex:91 workdir']],
  ];
  for (const [what, source, kind, code, lost] of cases) {
    fx.swap(source, kind, () => assert.throws(fx.scan, (e) => {
      assert.equal(e.message, `hold scan incomplete: cannot read ${what} ${source} (${code})`);
      return true;
    }, `a ${kind} in place of ${source} is no scan that found nothing`));
    // missing is the documented no-record case: the scan succeeds without that source's holds
    assert.deepEqual(fx.swap(source, null, fx.holds), HEALTHY_HOLDS.filter((h) => !lost.includes(h)), `${source} missing`);
  }
  // a stray file beside the project folders is no project, and no failure
  writeFileSync(join(fx.S.projects, '.DS_Store'), '');
  assert.deepEqual(fx.holds(), HEALTHY_HOLDS);
  // the CLI the guards run fails, naming the source, instead of printing the partial records
  fx.swap(fx.S.projects, 'file', () => {
    const cli = spawnExited(process.execPath, [join(import.meta.dirname, '..', 'ops', 'agent_holds.mjs'), ''], {
      input: Object.values(fx.W).join('\n'), encoding: 'utf8', env: hermeticEnv({ ...fx.env }),
    });
    assert.notEqual(cli.status, 0, cli.stdout);
    assert.equal(cli.stdout, '');
    assert.ok(cli.stderr.includes(`hold scan incomplete: cannot read Claude projects ${fx.S.projects} (ENOTDIR)`), cli.stderr);
  });
});

// T-MVT4XIEFPC1F: the session record those sources start from. Missing is no session, so only the process's own
// folder holds; a record of the wrong kind would drop the session id, and with it every hold its transcript shows.
test('collect: an unreadable Claude session record reports incomplete holds', (t) => {
  const fx = holdSourcesFixture(t);
  assert.ok(fx.holds().includes('cd claude:70 cd'), 'a readable record: the cd its transcript shows holds');
  fx.swap(fx.S.record, 'dir', () => assert.throws(fx.scan, (e) => {
    assert.equal(e.message, `hold scan incomplete: cannot read Claude session record ${fx.S.record} (EISDIR)`);
    return true;
  }, 'a folder in place of the record is no session that touched nothing'));
  const noSession = HEALTHY_HOLDS.filter((h) => !h.includes(' claude:70 ') || h === 'claude claude:70 folder');
  assert.deepEqual(fx.swap(fx.S.record, null, fx.holds), noSession, 'missing: no session, only its own folder');
  // a record caught mid-write (not JSON yet) keeps its handling: no session yet, and no failure
  assert.deepEqual(fx.swap(fx.S.record, 'file', fx.holds), noSession, 'not JSON');
});

test('collect: an unreadable Claude projects folder fails only a scan that needs it', (t) => {
  const fx = holdSourcesFixture(t);
  writeFileSync(fx.env.OPS_PROCS, JSON.stringify([{ pid: 80, ppid: 1, args: 'codex', cwd: fx.W.codex, started: 0, files: [fx.S.rollout] }]));
  assert.deepEqual(fx.swap(fx.S.projects, 'file', fx.holds), ['codex codex:80 folder', 'workdir codex:80 workdir'], 'no live Claude session reads it');
});

// The layers the wt picker, the one-agent guard and wt clean read (_agent_layers, agent_holds.mjs --roots): a
// session is an agent; Agent View, its daemon and warm spares, helper subcommands and the Codex app-server daemon
// are infra, shown apart and never counted. The operator's picker once marked the main checkout as running two
// agents that were the Agent View window and a warm spare the daemon had given a job id and folder (2026-10-27).
test('processLayer: sessions are agents; Agent View, spares, daemons and helpers are infra', () => {
  const at = (args, record) => { const r = processLayer(args, record); return r && `${r.layer} ${r.name}`; };
  assert.equal(at('claude'), 'agent claude');
  assert.equal(at('claude --resume abc'), 'agent claude');
  assert.equal(at('/opt/bin/codex --yolo'), 'agent codex');
  assert.equal(at('claude bg-spare --bg-spare /tmp/x.claim', { sessionId: 's', kind: 'bg' }), 'agent claude bg', 'a claimed spare is a session');
  assert.equal(at('claude bg-spare --bg-spare /tmp/x.claim', { sessionId: 's', jobId: 'j', spare: true, status: 'idle' }), 'infra Agent View spare', 'a warm spare with a job id is not');
  assert.equal(at('claude bg-spare --bg-spare /tmp/x.claim'), 'infra Agent View spare');
  assert.equal(at('claude bg-pty-host --bg-pty-host /tmp/x.sock 200 50'), 'infra Agent View host');
  assert.equal(at('/opt/homebrew/bin/claude daemon run --json-path x'), 'infra Claude daemon');
  assert.equal(at('claude agents'), 'infra Agent View');
  assert.equal(at('claude mcp serve'), 'infra claude mcp');
  assert.equal(at('/opt/claude-code/2.1.0/claude --chrome-native-host'), 'infra Chrome bridge');
  assert.equal(at('/x/bin/codex app-server --listen unix://'), 'infra Codex app-server');
  assert.equal(at('node server.js'), null);
});

function rootsFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-roots-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), wt = join(base, 'wt'), sessions = join(base, 'sessions'), outside = join(base, 'plain');
  for (const d of [main, sessions, outside]) mkdirSync(d, { recursive: true });
  const git = (...args) => { const r = spawnExited('git', args, { encoding: 'utf8', env: hermeticEnv({ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }) }); assert.equal(r.status, 0, r.stderr); };
  git('-C', main, 'init', '-q'); hermeticGit(main);
  git('-C', main, '-c', 'user.name=T', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'x');
  git('-C', main, 'worktree', 'add', '-q', '-b', 'feat', wt);
  mkdirSync(join(wt, 'src'));
  writeFileSync(join(sessions, '20.json'), JSON.stringify({ pid: 20, sessionId: 's-20', kind: 'bg', status: 'busy' }));
  writeFileSync(join(sessions, '21.json'), JSON.stringify({ pid: 21, sessionId: 's-21', kind: 'interactive', status: 'idle' }));
  writeFileSync(join(sessions, '30.json'), JSON.stringify({ pid: 30, sessionId: 's-30', jobId: 'j', spare: true, status: 'idle' }));
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 10, ppid: 1, args: 'claude agents', cwd: main, started: 0 },
    { pid: 20, ppid: 1, args: 'claude bg-spare --bg-spare /tmp/a.claim', cwd: join(wt, 'src'), started: 0 },
    { pid: 21, ppid: 1, args: 'claude', cwd: main, started: 0 },
    { pid: 30, ppid: 1, args: 'claude bg-spare --bg-spare /tmp/b.claim', cwd: main, started: 0 },
    { pid: 40, ppid: 1, args: 'codex', cwd: wt, started: 0 },
    { pid: 50, ppid: 1, args: 'claude bg-spare --bg-spare /tmp/c.claim', cwd: outside, started: 0 },
    { pid: 60, ppid: 1, args: 'node server.js', cwd: wt, started: 0 },
  ]));
  return { main, wt, env: hermeticEnv({ OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions }) };
}

test('roots: every claude/codex process in a repository, with its layer, label and status', (t) => {
  const { main, wt, env } = rootsFixture(t);
  const rows = roots({ env }).map((r) => `${r.layer}\t${r.root === main ? 'main' : r.root === wt ? 'wt' : r.root}\t${r.label}\t${r.status}`);
  assert.deepEqual(rows, [
    'infra\tmain\tAgent View (pid 10)\t',
    'agent\twt\tclaude bg (pid 20)\tworking',
    'agent\tmain\tclaude (pid 21)\tidle',
    'infra\tmain\tAgent View spare (pid 30)\t',
    'agent\twt\tcodex (pid 40)\t',
  ], 'a process outside every repository, and anything but claude/codex, is left out');
  const cli = spawnExited(process.execPath, [join(import.meta.dirname, '..', 'ops', 'agent_holds.mjs'), '--roots'], { encoding: 'utf8', env });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.stdout, `${roots({ env }).map((r) => [r.layer, r.root, r.label, r.status].join('\t')).join('\n')}\n`);
});

// T-MVT4XIEFPC1F: collect refuses on an unreadable session record; this reading counts it as none, since a refusal
// here would leave _agent_layers (and the one-agent guard) with no agent at all.
test('roots: an unreadable Claude session record loses its status, never the reading', (t) => {
  const { main, env } = rootsFixture(t);
  const record = join(env.OPS_CLAUDE_SESSIONS, '21.json');
  rmSync(record);
  mkdirSync(record);
  const rows = roots({ env }).map((r) => `${r.layer}\t${r.root === main ? 'main' : 'wt'}\t${r.label}\t${r.status}`);
  assert.ok(rows.includes('agent\tmain\tclaude (pid 21)\t'), rows.join('\n'));
  assert.ok(rows.includes('agent\twt\tclaude bg (pid 20)\tworking'), 'the other sessions keep theirs');
});

const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here';

test('roots: _agent_roots counts sessions only and the picker preview shows infra apart', { skip: NO_ZSH }, (t) => {
  const { main, env } = rootsFixture(t);
  const agents = join(import.meta.dirname, '..', 'ops', 'agents.zsh');
  const zsh = (body) => spawnExited('zsh', ['-fc', `source ${JSON.stringify(agents)}\n${body}`], { encoding: 'utf8', env: { ...env, ORBIT_MAIN: main, NO_COLOR: '1' } });
  const r = zsh('_agent_roots');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.split('\t')[1]).sort(), ['claude (pid 21)', 'claude bg (pid 20)', 'codex (pid 40)']);
  const p = zsh(`_wt_preview ${JSON.stringify(main)}`);
  assert.equal(p.status, 0, p.stderr);
  const plain = p.stdout.replace(/\x1b\[[0-9;]*m/g, '').split('\n');
  assert.deepEqual(plain.slice(0, 2), ['○ claude (pid 21) is idle here', 'infra: Agent View (pid 10), Agent View spare (pid 30)']);
});


test('only git -C counts as working in a worktree', () => {
  for (const command of ['make -C /w/target', 'tar -C /w/target', 'other-tool -C /w/target status'])
    assert.deepEqual(commandPaths(command), [], command);
  for (const command of ['git -C /w/target commit', 'true;git -C /w/target commit', '/usr/bin/git -C /w/target commit'])
    assert.deepEqual(commandPaths(command), ['/w/target'], command);
  assert.deepEqual(commandPaths('git status;make -C /w/target'), []);
});

test('a by-path hold lapses once the session has moved on', async t => {
  const { TranscriptObservations } = await import('../lib/harness-observations.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'hold-age-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const now = Date.parse('2026-11-14T12:00:00Z') / 1000;
  const iso = seconds => new Date(seconds * 1000).toISOString();
  const old = iso(now - 7200), recent = iso(now), own = '/w/own', target = '/w/target';
  const lines = rows => rows.map(row => typeof row === 'string' ? row : JSON.stringify(row)).join('\n') + '\n';
  for (const provider of ['codex', 'claude']) for (const incremental of [false, true]) {
    const transcripts = incremental ? new TranscriptObservations() : null;
    const label = `${provider} ${incremental ? 'incremental' : 'direct'}`;
    const sessions = join(dir, 'sessions'), projects = join(dir, 'projects');
    mkdirSync(sessions, { recursive: true }); mkdirSync(join(projects, 'p'), { recursive: true });
    writeFileSync(join(sessions, '12.json'), JSON.stringify({ sessionId: 'root', status: 'working' }));
    const file = provider === 'codex' ? join(dir, 'rollout-root.jsonl') : join(projects, 'p', 'root.jsonl');
    const meta = provider === 'codex' ? [{ type: 'session_meta', payload: { cwd: own, source: 'cli' } }] : [];
    const start = timestamp => provider === 'codex'
      ? { timestamp, type: 'event_msg', payload: { type: 'task_started' } }
      : { timestamp, type: 'user', message: { content: 'Next task' } };
    let id = 0;
    const call = timestamp => provider === 'codex'
      ? { timestamp, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: `cd ${target}` }) } }
      : { timestamp, type: 'assistant', message: { content: [{ type: 'tool_use', id: `c${++id}`, name: 'Bash', input: { command: `cd ${target}` } }] } };
    const proc = { pid: 12, ppid: 1, args: provider, cwd: own, files: [file] };
    const probe = (extra = [], time = now) => collect({ main: dir, worktrees: [own, target], transcripts, now: time,
      processes: [proc, ...extra], env: { OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects } });
    const held = facts => facts.holds.has(`${target}\t${provider}:12`);
    for (const [name, rows, expected] of [
      ['earlier turn and older than 30 minutes', [start(old), call(old), start(recent)], false],
      ['old touch in current turn', [start(old), call(old)], true],
      ['recent touch in earlier turn', [start(old), call(iso(now - 1799)), start(recent)], true],
      ['exactly 30 minutes', [start(old), call(iso(now - 1800)), start(recent)], true],
      ['just beyond 30 minutes', [start(old), call(iso(now - 1801)), start(recent)], false],
      ['missing turn boundary', [call(old)], true],
      ['missing touch timestamp', [start(old), call(undefined), start(recent)], true],
      ['malformed touch timestamp', [start(old), call('bad'), start(recent)], true],
      ['missing boundary timestamp', [start(old), call(old), start(undefined)], true],
      ['malformed transcript', [start(old), call(old), '{broken', start(recent)], true],
      ['unknown timestamp followed by known old touch', [call(undefined), call(old), start(recent)], true],
    ]) {
      writeFileSync(file, lines([...meta, ...rows]));
      const facts = probe();
      assert.equal(held(facts), expected, `${label}: ${name}`);
      assert.equal(facts.holds.get(`${own}\t${provider}:12`).how, 'folder', `${label}: own folder always holds`);
    }
    writeFileSync(file, lines([...meta, start(old), call(old)]));
    assert.equal(held(probe()), true, `${label}: original turn`);
    appendFileSync(file, lines([start(recent)]));
    const released = probe();
    assert.equal(held(released), false, `${label}: appended turn releases`);
    const records = format(released);
    const live = parseLive(`WT\t${target}\tfeat/test\tBF-MWEN52EPWI92\n${records}`);
    assert.equal(inFlightTag('BF-MWEN52EPWI92', live).kind, 'worktree', `${label}: BACKLOG offers existing worktree`);
    assert.equal(guard('BF-MWEN52EPWI92', { blockers: [], unblockers: [], actionable: [], rows: [{ id: 'BF-MWEN52EPWI92', status: 'TODO', owner: 'agent', depends_on: [] }] }, live).action, 'dispatch', label);
    assert.doesNotMatch(records, /HOLD\t\/w\/target\t/, `${label}: clean-up receives no target hold`);
    const child = probe([{ pid: 13, ppid: 12, args: 'sleep 9999', cwd: target }]);
    assert.equal(child.holds.get(`${target}\t${provider}:12`).how, 'child', `${label}: long-running child holds`);
    appendFileSync(file, lines([call(recent)]));
    assert.equal(held(probe()), true, `${label}: another call refreshes`);
    appendFileSync(file, lines([start(iso(now + 1))]));
    assert.equal(held(probe([], now + 1801)), false, `${label}: unchanged cached transcript ages out`);

    writeFileSync(file, lines([...meta, start(old), call(recent)]));
    if (provider === 'codex') appendFileSync(file, lines([{ type: 'event_msg', payload: { type: 'task_complete' } }]));
    else writeFileSync(join(sessions, '12.json'), JSON.stringify({ sessionId: 'root', status: 'idle' }));
    const finished = parseLive(`WT\t${target}\tfeat/test\tBF-MWEN52EPWI92\n${format(probe())}`);
    assert.equal(inFlightTag('BF-MWEN52EPWI92', finished).kind, 'worktree', `${label}: finished by-path hold does not bind`);
    writeFileSync(join(sessions, '12.json'), JSON.stringify({ sessionId: 'root', status: 'working' }));

    const cwdCall = provider === 'codex'
      ? { timestamp: recent, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'pwd', workdir: target }) } }
      : { timestamp: recent, cwd: target, type: 'assistant', message: { content: [{ type: 'tool_use', id: 'cwd-call', name: 'Bash', input: { command: 'pwd' } }] } };
    writeFileSync(file, lines([...meta, start(old), call(old), start(recent), cwdCall]));
    assert.equal(held(probe()), true, `${label}: tool cwd refreshes the hold`);
    if (provider === 'claude') {
      writeFileSync(file, lines([start(old), call(old), { timestamp: recent, type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: `c${id}`, content: 'ok' }] } }]));
      assert.equal(held(probe()), true, `${label}: tool result is not a new user turn`);
    }

    // Sub-agent timing is independent of the root's current turn.
    const sub = provider === 'codex' ? join(dir, 'rollout-sub.jsonl') : join(projects, 'p', 'root', 'subagents', 'a.jsonl');
    if (provider === 'claude') mkdirSync(join(projects, 'p', 'root', 'subagents'), { recursive: true });
    else proc.files.push(sub);
    const subMeta = provider === 'codex' ? [{ type: 'session_meta', payload: { cwd: own, source: { subagent: { thread_spawn: { parent_thread_id: 'root' } } }, agent_nickname: 'Helper' } }] : [];
    writeFileSync(file, lines([...meta, start(recent)]));
    writeFileSync(sub, lines([...subMeta, start(old), call(old)]));
    assert.equal(held(probe()), true, `${label}: sub-agent current turn`);
    appendFileSync(sub, lines([start(recent)]));
    assert.equal(held(probe()), false, `${label}: sub-agent moved on`);
    rmSync(sub);
  }
});

test('liveProcs passes -n -P, uses -a -d cwd for Claude and all descendants, and full FDs only for Codex/app-server', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-holds-lsof-split-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'), log = join(base, 'lsof.log');
  mkdirSync(bin);
  const ps = join(bin, 'ps'), lsof = join(bin, 'lsof');
  writeFileSync(ps, `#!${process.execPath}
process.stdout.write([
  '100 1 ?? Mon Oct 26 10:00:00 2026 claude',
  '101 100 ?? Mon Oct 26 10:00:01 2026 node helper.mjs',
  '200 1 ?? Mon Oct 26 10:00:02 2026 codex --yolo',
  '201 200 ?? Mon Oct 26 10:00:03 2026 node child.mjs',
  '300 1 ?? Mon Oct 26 10:00:04 2026 codex app-server',
].join('\\n') + '\\n');
`);
  writeFileSync(lsof, `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
const pIdx = args.indexOf('-p');
const pids = args[pIdx + 1].split(',');
for (const pid of pids) {
  process.stdout.write('p' + pid + '\\nfcwd\\nn/w/' + pid + '\\n');
  if (!args.includes('-d')) process.stdout.write('f10\\nn/s/rollout-' + pid + '.jsonl\\n');
}
`);
  chmodSync(ps, 0o755); chmodSync(lsof, 0o755);
  const env = { PATH: `${bin}:/usr/bin:/bin` };
  const procs = liveProcs(env);
  const calls = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(calls, [
    ['-n', '-P', '-p', '200,300', '-F', 'pfn'],
    ['-n', '-P', '-a', '-d', 'cwd', '-p', '100,101,201', '-F', 'pfn'],
  ]);
  assert.deepEqual(procs.find(p => p.pid === 200).files, ['/s/rollout-200.jsonl']);
  assert.deepEqual(procs.find(p => p.pid === 300).files, ['/s/rollout-300.jsonl']);
  assert.equal(procs.find(p => p.pid === 100).cwd, '/w/100');
  assert.equal(procs.find(p => p.pid === 101).cwd, '/w/101');
  assert.equal(procs.find(p => p.pid === 201).cwd, '/w/201');
  // roots() also passes -n -P.
  writeFileSync(log, '');
  roots({ env });
  const rootCalls = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rootCalls, [['-n', '-P', '-a', '-d', 'cwd', '-p', '100,200,300', '-F', 'pn']]);
});

test('claudeTranscriptScan parses each transcript line once and matches turn timing and non-refused touches', () => {
  const t1 = '2026-10-19T07:00:00.000Z', t2 = '2026-10-19T07:05:00.000Z';
  const text = [
    JSON.stringify({ type: 'user', timestamp: t1, message: { content: 'first turn' } }),
    JSON.stringify({ type: 'assistant', timestamp: t1, cwd: '/w/own', message: { content: [
      { type: 'tool_use', id: 'u1', name: 'Bash', input: { command: 'cd /w/refused && ls' } },
      { type: 'tool_use', id: 'u2', name: 'Edit', input: { file_path: '/w/kept/a.ts' } },
    ] } }),
    JSON.stringify({ type: 'user', timestamp: t1, message: { content: [
      { type: 'tool_result', tool_use_id: 'u1', is_error: true, content: 'PreToolUse:Bash hook error: BLOCKED' },
    ] } }),
    JSON.stringify({ type: 'user', timestamp: t2, message: { content: [{ type: 'text', text: 'second turn' }] } }),
  ].join('\n');
  const origParse = JSON.parse;
  let parses = 0;
  JSON.parse = (...args) => { parses++; return origParse(...args); };
  let scanned;
  try { scanned = claudeTranscriptScan(text, 'sub'); } finally { JSON.parse = origParse; }
  assert.equal(parses, 4, 'each JSONL line is parsed exactly once');
  assert.deepEqual(scanned.timing, { turnAt: Date.parse(t2) / 1000, turnError: false });
  assert.deepEqual(scanned.touches, claudeTouches(text, 'sub'));
});
