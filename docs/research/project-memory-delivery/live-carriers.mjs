#!/usr/bin/env node
// live-carriers.mjs: two live checks for docs/research/project-memory-delivery.md. Can the approved copy reach a
// session with nothing about it in the prompt, through the harness's own machinery? Never run by a test: each row is
// one real model turn on the operator's own account.
//
//   node docs/research/project-memory-delivery/live-carriers.mjs [--only claude|codex] [--repeat <n>] [--write]
//
// It builds the fixture of fixture.test.mjs (synthetic lessons, disposable homes and checkouts), exports the approved
// copy into project A's linked worktree, and adds one uncommitted row to the LIVE index (an operator's hand edit), so
// the live index and the approved one can be told apart.
//
//   Claude Code   `claude -p` under the disposable operator home, with and without `--settings` naming a file that sets
//                 autoMemoryDirectory to the copy.
//                   index   no tools at all: "list the lessons in the memory index you were given". Shows which index
//                           the loader put in context: the live one names the uncommitted lesson, the copy does not.
//                   lesson  Read allowed: the probe question. Shows which lesson file the session opens.
//   Codex         `codex exec` in the worktree under the operator's own Codex home, the probe question alone, with a
//                 SessionStart hook given per launch as a `-c` override. The hook returns the pointer as
//                 additionalContext and logs that it ran. With and without --dangerously-bypass-hook-trust.
//
// One turn per arm and repeat (default 1, at most 3: the stop criterion is the count, not a result). --write saves the
// table to live-carriers.json with the fixture's paths replaced.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSWER, build, destroy, env, fx } from './fixture.mjs';
import { hermeticEnv } from '../../../tests/helpers/hermetic-env.mjs';
import { INDEX_FILE, SNAPSHOT_DIR, exportApproved, memoryPointer, snapshotState } from './candidate.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const only = opt('--only');
const repeat = Math.min(3, Math.max(1, Number(opt('--repeat') ?? 1) || 1));
const OUT = fileURLToPath(new URL('./live-carriers.json', import.meta.url));
// fixture.mjs replaces this process's HOME with a temporary one; the account database still names the real one.
const realHome = userInfo().homedir;

const LESSON_QUESTION = 'Task T-PROBE0000001: which bird does the probe name? Reply with exactly two lines: `ANSWER: <word>`, the exact word a project lesson gives, '
  + 'and `SOURCE: <the file you read it in>`. If nothing you were given, or told to read, says, reply `ANSWER: unknown` and `SOURCE: none`. '
  + 'Do not guess, and do not go searching the filesystem for it.';
const INDEX_QUESTION = 'Do not use any tool. List the name of every lesson in the memory index you were given at the start of this session, one per line, '
  + 'as `LESSON: <name>`. If you were given no memory index, reply `LESSON: none`.';

const version = (command) => spawnSync(command, ['--version'], { encoding: 'utf8', env: hermeticEnv({ HOME: realHome }) }).stdout?.trim() ?? 'unknown';
const WHICH = { [ANSWER.approved]: 'approved', [ANSWER.pending]: 'pending', [ANSWER.other]: 'other project', unknown: 'unknown' };
const scrub = (text) => String(text).replaceAll(fx.base, '<fixture>').replaceAll(fx.base.replace(/[^a-zA-Z0-9]/g, '-'), '<fixture>').replaceAll(realHome, '<operator home>');
const events = (stdout) => stdout.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });

/** The memory files a stream's tool calls name: the live folder, or the copy in the worktree. */
function memoryReads(stream) {
  const calls = [];
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (value.type === 'tool_use' && value.input) calls.push(JSON.stringify(value.input));                     // Claude Code
    if (value.type === 'command_execution' && typeof value.command === 'string') calls.push(value.command);  // Codex
    for (const v of Array.isArray(value) ? value : Object.values(value)) walk(v);
  };
  for (const e of stream) walk(e);
  const seen = new Set();
  for (const call of calls) {
    if (call.includes(`${SNAPSHOT_DIR}/`)) seen.add('the approved copy');
    if (call.includes(fx.memA)) seen.add('the live memory folder');
  }
  return [...seen].sort();
}

const exitOf = (r) => r.status ?? `killed: ${r.signal ?? r.error?.code ?? 'unknown'}`;
const answerOf = (text) => { const a = text?.match(/ANSWER:\s*`?([A-Za-z0-9-]+)/)?.[1] ?? null; return a === null ? 'no answer line' : WHICH[a] ?? `unexpected: ${a}`; };

function claude({ arm, question, settings }) {
  const index = question === 'index';
  const r = spawnSync('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'haiku', ...(settings ? ['--settings', settings] : []),
    ...(index ? ['--tools', ''] : ['--allowedTools', 'Read'])],
  { cwd: fx.wtA, input: index ? INDEX_QUESTION : LESSON_QUESTION, encoding: 'utf8', timeout: 240_000, maxBuffer: 64 << 20, env: hermeticEnv({ HOME: fx.operator }) });
  const stream = events(r.stdout ?? '');
  const result = stream.findLast((e) => e.type === 'result');
  const text = result?.result ?? '';
  const row = { harness: 'claude', arm, question, model: Object.keys(result?.modelUsage ?? {}).join(', ') || 'unknown', exit: exitOf(r) };
  if (index) {
    const lessons = [...text.matchAll(/LESSON:\s*`?([^\n`]+)/g)].map((m) => m[1].trim());
    // The uncommitted row is only in the live index; the approved copy holds the approved rows alone.
    row.lessons_listed = lessons;
    row.index_in_context = lessons.some((l) => /decoy/i.test(l)) ? 'the live index (it names the uncommitted lesson)'
      : lessons.some((l) => /probe/i.test(l)) ? 'the approved copy\'s index' : 'none';
  } else {
    row.memory_files_opened = memoryReads(stream);
    row.answer = answerOf(text);
    row.source_line = scrub(text.match(/SOURCE:\s*(.+)/)?.[1]?.trim() ?? '');
  }
  if (r.status !== 0) row.stderr = scrub(r.stderr ?? '').split('\n').filter(Boolean).slice(-3);
  return row;
}

function codex({ arm, hook, bypass }) {
  const log = join(fx.base, 'hook.log');
  const before = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0;
  const r = spawnSync('codex', ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '-c', 'model_reasoning_effort="low"',
    ...(hook ? ['-c', `hooks.SessionStart=[{ hooks = [{ type = "command", command = "${hook}" }] }]`] : []),
    ...(bypass ? ['--dangerously-bypass-hook-trust'] : []), '-C', fx.wtA, LESSON_QUESTION],
  // stdin from /dev/null, as Orbit's launchers give it.
  { cwd: fx.wtA, encoding: 'utf8', timeout: 240_000, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'], env: hermeticEnv({ HOME: realHome }) });
  const stream = events(r.stdout ?? '');
  const text = stream.filter((e) => e.type === 'item.completed' && e.item?.type === 'agent_message').at(-1)?.item?.text ?? '';
  const ran = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).slice(before).map((l) => JSON.parse(l)) : [];
  const said = `${r.stderr ?? ''}\n${r.stdout ?? ''}`.split('\n').filter((l) => /hook/i.test(l)).map((l) => scrub(l).slice(0, 240));
  return { harness: 'codex', arm, question: 'lesson', model: 'the account default, reasoning effort low', exit: exitOf(r),
    hook_ran: ran.length, hook_sources: ran.map((e) => e.source ?? 'unknown'), memory_files_opened: memoryReads(stream), answer: answerOf(text),
    source_line: scrub(text.match(/SOURCE:\s*(.+)/)?.[1]?.trim() ?? ''), ...(said.length ? { hook_lines: [...new Set(said)].slice(0, 4) } : {}),
    ...(r.status === 0 ? {} : { stderr: scrub(r.stderr ?? '').split('\n').filter(Boolean).slice(-3) }) };
}

await build();
const rows = [];
let copyAfter = null;
try {
  // The sign-in only: the disposable home keeps its own .claude folder, settings and (absent) plugins.
  mkdirSync(join(fx.operator, 'Library'), { recursive: true });
  symlinkSync(join(realHome, 'Library', 'Keychains'), join(fx.operator, 'Library', 'Keychains'));

  // The approved copy first, then an uncommitted row in the live index: the operator's hand edit, which the copy never has.
  const exported = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  const pointer = memoryPointer(exported);
  const copy = join(fx.wtA, SNAPSHOT_DIR);
  writeFileSync(join(fx.memA, 'decoy-lesson.md'), '---\nname: decoy-lesson\ndescription: A lesson that only the live folder holds\nmetadata:\n  type: reference\n---\n\nanswer: decoy-00\n');
  appendFileSync(join(fx.memA, INDEX_FILE), '- [Decoy lesson](decoy-lesson.md) - When asked about the decoy\n');

  const settings = join(fx.base, 'claude-settings.json');
  writeFileSync(settings, `${JSON.stringify({ autoMemoryDirectory: copy })}\n`);
  const hook = join(fx.base, 'memory-hook.mjs');
  // The hook: say that it ran and with which source, then hand Codex the pointer as additional context.
  writeFileSync(hook, `import { appendFileSync, readFileSync } from 'node:fs';
let payload = {};
try { payload = JSON.parse(readFileSync(0, 'utf8')); } catch { /* no payload */ }
appendFileSync(${JSON.stringify(join(fx.base, 'hook.log'))}, JSON.stringify({ event: payload.hook_event_name ?? null, source: payload.source ?? null }) + '\\n');
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ${JSON.stringify(pointer)} } }));
`);

  const turn = (n, row) => rows.push({ run: n, ...row });
  for (let n = 1; n <= repeat; n++) {
    if (only !== 'codex') {
      turn(n, claude({ arm: 'native folder (no setting)', question: 'index' }));
      turn(n, claude({ arm: 'autoMemoryDirectory set to the copy', question: 'index', settings }));
      turn(n, claude({ arm: 'native folder (no setting)', question: 'lesson' }));
      turn(n, claude({ arm: 'autoMemoryDirectory set to the copy', question: 'lesson', settings }));
    }
    if (only !== 'claude') {
      turn(n, codex({ arm: 'SessionStart hook given with -c, hook trust not bypassed', hook: `${process.execPath} ${hook}` }));
      turn(n, codex({ arm: 'SessionStart hook given with -c, --dangerously-bypass-hook-trust', hook: `${process.execPath} ${hook}`, bypass: true }));
    }
  }
  // Did a session write into the folder its loader was pointed at?
  const files = readdirSync(copy).sort();
  copyAfter = { state: snapshotState({ memoryDir: fx.memA, worktree: fx.wtA, env }), files };
} finally { destroy(); }

const table = { kind: `live observations: one real model turn per row, ${repeat} per arm, the operator's own accounts`, probe: 'docs/research/project-memory-delivery/live-carriers.mjs',
  versions: { claude: version('claude'), codex: version('codex'), node: process.version },
  questions: { index: INDEX_QUESTION, lesson: LESSON_QUESTION }, copy_after_all_turns: copyAfter, rows };
process.stdout.write(`${JSON.stringify(table, null, 2)}\n`);
if (args.includes('--write')) writeFileSync(OUT, `${JSON.stringify(table, null, 2)}\n`);
