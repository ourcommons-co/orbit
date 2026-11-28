// The resume spike (docs/research/resume-finished-session.md): its claims about the launcher are paired with the
// launcher itself, and every flag it names is one the Claude Code it ran on lists in `claude --help`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const note = readFileSync('docs/research/resume-finished-session.md', 'utf8');
const launcher = readFileSync('chain/launch-agent.sh', 'utf8');

// `claude --help` of the version the note records, for the flags the note names. Re-run the spike on a newer
// version before adding to this list.
const HELP_FLAGS = new Set(['--print', '--session-id', '--resume', '--fork-session', '--model', '--permission-mode',
  '--max-budget-usd', '--output-format', '--dangerously-skip-permissions', '--version', '--help', '--bare',
  '--include-hook-events', '--no-session-persistence']);

test('the note records its version and ends with a verdict', () => {
  assert.match(note, /`claude --version`[^\n]*\d+\.\d+\.\d+ \(Claude Code\)/);
  assert.deepEqual([...note.matchAll(/^## (.+)$/gm)].at(-1)[1], 'Verdict', 'the verdict is the last section');
});

test('every flag the note names was in claude --help', () => {
  const named = new Set([...note.matchAll(/(?<![\w-])--[a-z][a-z-]+/g)].map(m => m[0]));
  for (const flag of named) assert.ok(HELP_FLAGS.has(flag), `${flag} is not a verified claude --help flag`);
  for (const flag of ['--resume', '--fork-session', '--session-id', '--max-budget-usd', '--output-format']) {
    assert.ok(named.has(flag), `the note names ${flag}`);
  }
});

test("the note's account of the launcher matches chain/launch-agent.sh", () => {
  // the note: agents run under a fixed --session-id
  assert.match(note, /claude -p --session-id/);
  assert.match(launcher, /-p --session-id "\$SESSION"/);
  assert.match(readFileSync('chain/claude-agent.mjs', 'utf8'), /spawn\('claude', args,/);
  // the note: the launcher finds the guard by the session id in its command line, so a fork's guard carries the
  // fork's id, not the agent's
  assert.match(note, /cozempic\.\*guard\.\*<session-id>/);
  assert.match(launcher, /pgrep -f "cozempic\.\*guard\.\*\$SESSION"/);
});
