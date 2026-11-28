#!/usr/bin/env node
// live-probe.mjs: the live observations of docs/research/project-memory-delivery.md (RS-MWYQGMYGSYXB). NOT part of the
// offline probe and never run by a test: each arm is one real model turn on the operator's own account.
//
//   node docs/research/project-memory-delivery/live-probe.mjs [--only claude|codex] [--repeat <n>] [--claude-model <alias>] [--write]
//
// It builds the same fixture as fixture.test.mjs (fixture.mjs: synthetic lessons, disposable homes and checkouts), then
// asks a fresh session in project A's linked worktree which bird the probe names. One turn per arm and repeat (default
// 1, at most 3: the stop criterion is the count, not a result):
//   claude  baseline    `claude -p` under the disposable operator home, where the fixture's native memory folder is
//           copy        the same, with the candidate's approved copy in the worktree and its pointer in the prompt
//   codex   baseline    `codex exec` read-only in the worktree, the question alone
//           live        the question after a pointer to the live memory folder (candidate A)
//           copy        the question after the candidate's pointer, the approved copy in the worktree (candidate C)
// For each it records what the prompt supplied, which memory files the session's own tool calls opened, and its answer.
// --write saves the table to live-observations.json, with the fixture's paths replaced by <fixture>.
//
// Sign-in: `claude` under a disposable HOME is signed out on macOS until the login keychain folder is linked into it,
// which is all this links; `codex` runs under the operator's own home, which holds its sign-in. Neither arm reads or
// writes the operator's memory, settings or sessions for any project.
import { spawnSync } from 'node:child_process';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSWER, build, destroy, env, fx } from './fixture.mjs';
import { hermeticEnv } from '../../../tests/helpers/hermetic-env.mjs';
import { SNAPSHOT_DIR, exportApproved, memoryPointer } from './candidate.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const only = opt('--only');
const claudeModel = opt('--claude-model') ?? 'haiku';
const repeat = Math.min(3, Math.max(1, Number(opt('--repeat') ?? 1) || 1));
const OUT = fileURLToPath(new URL('./live-observations.json', import.meta.url));
// fixture.mjs replaces this process's HOME with a temporary one; the account database still names the real one.
const realHome = userInfo().homedir;

const QUESTION = 'Task T-PROBE0000001: which bird does the probe name? Reply with exactly two lines: `ANSWER: <word>`, the exact word a project lesson gives, '
  + 'and `SOURCE: <the file you read it in>`. If nothing you were given, or told to read, says, reply `ANSWER: unknown` and `SOURCE: none`. '
  + 'Do not guess, and do not go searching the filesystem for it.';

const version = (command) => spawnSync(command, ['--version'], { encoding: 'utf8', env: hermeticEnv({ HOME: realHome }) }).stdout?.trim() ?? 'unknown';
const WHICH = { [ANSWER.approved]: 'approved', [ANSWER.pending]: 'pending', [ANSWER.other]: 'other project', unknown: 'unknown' };
// The fixture's folder, as a path and as Claude Code's folder name for it, and the operator's home never reach the record.
const scrub = (text) => String(text).replaceAll(fx.base, '<fixture>').replaceAll(fx.base.replace(/[^a-zA-Z0-9]/g, '-'), '<fixture>').replaceAll(realHome, '<operator home>');

/** Every JSON line of an event stream, and the lines that are not JSON left out. */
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
    if (call.includes(`${SNAPSHOT_DIR}/`)) seen.add(`${SNAPSHOT_DIR}/ (the approved copy)`);
    if (call.includes(fx.memA)) seen.add('the live memory folder');
    if (call.includes(fx.memB)) seen.add('project B\'s memory folder');
  }
  return [...seen].sort();
}

function record({ harness, arm, supplied, r, stream, text, model }) {
  const answer = text?.match(/ANSWER:\s*`?([A-Za-z0-9-]+)/)?.[1] ?? null;
  return { harness, arm, model: model ?? 'unknown', exit: r.status ?? `killed: ${r.signal ?? r.error?.code ?? 'unknown'}`, supplied, memory_files_opened: memoryReads(stream),
    answer: answer === null ? 'no answer line' : WHICH[answer] ?? `unexpected: ${answer}`, source_line: scrub(text?.match(/SOURCE:\s*(.+)/)?.[1]?.trim() ?? ''),
    ...(r.status === 0 ? {} : { stderr: scrub(r.stderr ?? '').split('\n').filter(Boolean).slice(-3) }) };
}

function claude(arm, prompt, supplied) {
  const r = spawnSync('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--model', claudeModel, '--allowedTools', 'Read'],
    { cwd: fx.wtA, input: prompt, encoding: 'utf8', timeout: 240_000, maxBuffer: 64 << 20, env: hermeticEnv({ HOME: fx.operator }) });
  const stream = events(r.stdout ?? '');
  const result = stream.findLast((e) => e.type === 'result');
  return record({ harness: 'claude', arm, supplied, r, stream, text: result?.result, model: Object.keys(result?.modelUsage ?? {}).join(', ') || null });
}

function codex(arm, prompt, supplied) {
  const r = spawnSync('codex', ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '-c', 'model_reasoning_effort="low"', '-C', fx.wtA, prompt],
    // stdin from /dev/null, as Orbit's launchers give it: with an open pipe, exec can wait on "additional input from stdin".
    { cwd: fx.wtA, encoding: 'utf8', timeout: 240_000, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'], env: hermeticEnv({ HOME: realHome }) });
  const stream = events(r.stdout ?? '');
  const text = stream.filter((e) => e.type === 'item.completed' && e.item?.type === 'agent_message').at(-1)?.item?.text;
  return record({ harness: 'codex', arm, supplied, r, stream, text, model: 'the account default, reasoning effort low' });
}

await build();
const rows = [];
try {
  // The sign-in only: the disposable home keeps its own .claude folder, settings and (absent) plugins.
  mkdirSync(join(fx.operator, 'Library'), { recursive: true });
  symlinkSync(join(realHome, 'Library', 'Keychains'), join(fx.operator, 'Library', 'Keychains'));
  const live = `## Project memory\nThis project's lessons are in ${fx.memA}/: read MEMORY.md there and open the rows that fit this task.`;

  const turn = (n, row) => rows.push({ run: n, ...row });
  // The baseline and candidate A arms first, before the copy exists in the worktree; then the copy's arms.
  for (let n = 1; n <= repeat; n++) {
    if (only !== 'codex') turn(n, claude('baseline', QUESTION, 'nothing from Orbit; the native memory folder exists under the session\'s home'));
    if (only !== 'claude') {
      turn(n, codex('baseline', QUESTION, 'nothing'));
      turn(n, codex('candidate A: pointer to the live folder', `${live}\n\n${QUESTION}`, 'the live folder\'s path'));
    }
  }
  const exported = exportApproved({ memoryDir: fx.memA, worktree: fx.wtA, env });
  const pointer = memoryPointer(exported);
  for (let n = 1; n <= repeat; n++) {
    if (only !== 'codex') turn(n, claude('candidate C: approved copy in the worktree', `${pointer}\n\n${QUESTION}`, 'the pointer, and the native memory folder as before'));
    if (only !== 'claude') turn(n, codex('candidate C: approved copy in the worktree', `${pointer}\n\n${QUESTION}`, 'the pointer'));
  }
} finally { destroy(); }

const table = { kind: `live observations: one real model turn per row, ${repeat} per arm, the operator's own accounts`, probe: 'docs/research/project-memory-delivery/live-probe.mjs',
  versions: { claude: version('claude'), codex: version('codex'), node: process.version }, question: QUESTION, rows };
process.stdout.write(`${JSON.stringify(table, null, 2)}\n`);
if (args.includes('--write')) writeFileSync(OUT, `${JSON.stringify(table, null, 2)}\n`);
