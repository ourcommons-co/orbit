# Resuming and forking a finished print-mode session

A spike, not a design. It asks whether the program layer can put a question to an implementation agent after its
unit has ended by resuming the agent's session, what that costs, and what it disturbs. The protocol built on it
(`orbit chain program ask`) is decided elsewhere.

Chain agents run as `claude -p --session-id <id>` (chain/launch-agent.sh), so the agent's whole context is in its
transcript, `~/.claude/projects/<encoded working directory>/<id>.jsonl`, after the process exits.

## Setup

- `claude --version`: `2.1.285 (Claude Code)`. Every flag below is in that version's `claude --help`.
- A scratch git repository in a fresh `mktemp -d` directory under `/tmp`, holding one README.
- Model `sonnet` for every call, and `--max-budget-usd 1` on every call but the one that tests the cap.
- The machine has no cozempic installed, so the scratch repository's `.claude/settings.json` carried a stand-in: a
  SessionStart command hook that appends its JSON input to a log and starts a detached script, a `sleep 900`
  whose command line names `guard-standin.sh`, `guard` and the hook input's `session_id`. That is the shape
  chain/launch-agent.sh looks for (`pgrep -f "cozempic.*guard.*<session-id>"`): one process per session, named
  by the session id. Each stand-in was killed after its call was measured.
- Every call ran with stdin from `/dev/null`, `CI=true`, and the outer session's `CLAUDECODE` and
  `CLAUDE_CODE_ENTRYPOINT` unset, so it behaved as a top-level headless process, the way the launcher starts one.

Two false starts, both from the session that ran the spike rather than from Claude Code's resume: its own
permission classifier refused to start a child with `--dangerously-skip-permissions` (the launcher's flag), so the
agent ran with `--permission-mode acceptEdits`; and a scratch directory under `~/.claude` was refused by the child's
Write tool as a sensitive path, so the scratch repository moved to `/tmp`. Neither changes what is measured here.

## Commands

`S1` is the scratch agent's session id (a fresh `uuidgen`). Each call printed one JSON result.

```bash
# 1. The "agent": a unit of work, plus a fact that lives only in its transcript
claude -p --session-id "$S1" --model sonnet --permission-mode acceptEdits --max-budget-usd 1 \
  --output-format json "You are a scratch agent. Do this unit of work: create the file greet.sh containing a bash
  function greet that prints 'hello, <name>'. Use only the Write tool. Also choose a random made-up codeword of
  the form WORD-NN, and state it only in your final reply, not in any file. Final reply: one line naming the file
  you wrote and the codeword."

# 2. Fork, 7 s after the agent ended (cache warm)
claude -p --resume "$S1" --fork-session --model sonnet --permission-mode acceptEdits --max-budget-usd 1 \
  --output-format json "Question from the program, no tools needed: what file did you write in this session,
  and what codeword did you choose? One line."

# 3. Resume without forking, 32 s after the agent ended: the same question
claude -p --resume "$S1" --model sonnet ... (as 2, without --fork-session)

# 4. Fork under a session id chosen by the caller
claude -p --resume "$S1" --fork-session --session-id "$F2" --model sonnet ... "... what codeword did you choose? One word."

# 5. Fork, 390 s after the previous call (past the 5-minute default cache lifetime): the question of 2
# 6. Fork, 5420 s (90 min) after the previous call, past the one-hour cache lifetime: the question of 2
# 7. Fork with --max-budget-usd 0.05, below the $0.0749 the agent's transcript already cost
claude -p --resume "$S1" --fork-session --model sonnet --max-budget-usd 0.05 ... "... what codeword did you choose? One word."
```

## What each call answered

| # | Call | Answer | `session_id` in the result |
|---|---|---|---|
| 1 | agent | `Wrote <scratch>/greet.sh; codeword: FALCON-47.` (the file was written) | `S1` |
| 2 | fork, warm | `I wrote <scratch>/greet.sh, and the codeword I chose was FALCON-47.` | a new id |
| 3 | resume, no fork | `I wrote <scratch>/greet.sh, and the codeword was FALCON-47.` | `S1` |
| 4 | fork with `--session-id "$F2"` | `FALCON-47` | `F2` |
| 5 | fork, 6.5 min idle | `I wrote <scratch>/greet.sh, and the codeword was FALCON-47.` | a new id |
| 6 | fork, 90 min idle | `I wrote <scratch>/greet.sh, and the codeword was FALCON-47.` and a second paragraph relaying a notice another SessionStart hook had injected (a user-level plugin's update reminder) | a new id |
| 7 | fork, budget $0.05 | no answer: `is_error: true`, `subtype: "error_max_budget_usd"`, `terminal_reason: "budget_exhausted"`, exit 1 | a new id |

Every resumed call that answered knew the codeword, which was never written to disk: they read the agent's
transcript. None used a tool (one turn each).

## The agent's transcript

Size in bytes and the first 16 hex digits of its SHA-256, taken before and after each call:

| Call | Before | After | Changed |
|---|---|---|---|
| 2 fork | 155096 `5d738f35f99c9326` | 155096 `5d738f35f99c9326` | no; the fork wrote a new 158792-byte file under its own id |
| 3 resume, no fork | 155096 `5d738f35f99c9326` | 162273 `bb5da9c47a122fc0` | yes: the question and answer were appended to `S1` |
| 4 fork with `--session-id` | 162273 `bb5da9c47a122fc0` | 162273 `bb5da9c47a122fc0` | no; the fork's file is `<F2>.jsonl` |
| 5 fork, 6.5 min | 162273 `bb5da9c47a122fc0` | 162273 `bb5da9c47a122fc0` | no |
| 6 fork, 90 min | 162273 `bb5da9c47a122fc0` | 162273 `bb5da9c47a122fc0` | no |
| 7 fork, budget refused | 162273 `bb5da9c47a122fc0` | 162273 `bb5da9c47a122fc0` | no |

## Usage and cost

From each call's JSON. `usage` counts this call only. `total_cost_usd` (and `modelUsage.*.costUSD`) does **not**:
it is the cost of the whole transcript the call continued, the agent's own run included. Call 2 reports $0.0746
for a one-line answer because $0.0686 of it is call 1. The call's own cost is the difference from the cost of the
transcript it continued, and it matches `usage` priced at the rates call 1 implies for this model (per million
tokens: input $2, 1-hour cache write $4, cache read $0.20, output $10).

| # | Call | input | cache creation | cache read | output | `total_cost_usd` | this call |
|---|---|---|---|---|---|---|---|
| 1 | agent (2 turns) | 4 | 14997 | 35473 | 151 | 0.0686006 | 0.0686 |
| 2 | fork, 7 s | 2 | 121 | 25342 | 49 | 0.0746470 | 0.0060 |
| 3 | resume, 32 s | 2 | 193 | 25342 | 44 | 0.0748850 | 0.0063 |
| 4 | fork, `--session-id` | 2 | 305 | 25342 | 8 | 0.0812574 | 0.0064 |
| 5 | fork, 6.5 min idle | 2 | 315 | 25342 | 44 | 0.0816574 | 0.0068 |
| 6 | fork, 90 min idle | 2 | 15384 | 10345 | 101 | 0.1395040 | 0.0646 |
| 7 | fork, budget $0.05 | 0 | 0 | 0 | 0 | 0.1322040 | refused; see below |

Every cache write was `cache_creation.ephemeral_1h_input_tokens`; `ephemeral_5m_input_tokens` was 0 throughout.
This Claude Code writes the prompt cache with the one-hour lifetime, not the five-minute default, so a question
6.5 minutes after the agent ended still read the whole 25k-token prefix from cache. Each read of a cached prefix
also renews its hour.

After 90 minutes idle the conversation had left the cache: call 6 wrote 15384 tokens and read 10345, about the
size of the system prompt and tool definitions, which other sessions on the machine using the same model had
kept warm. Its hook input said `prompt_cache_likely_expired: true` (`seconds_since_last_response: 5828`). The
question cost $0.0646, ten times the warm question.

Call 7 shows that `--max-budget-usd` is measured against the same cumulative figure as `total_cost_usd`: a cap of
$0.05 on a transcript that had already cost $0.0749 ended the call with `error_max_budget_usd` and no answer. Its
`usage` was all zeros, yet its `total_cost_usd` (0.1322) was $0.0573 above the transcript's cost; whether a request
was sent and billed before the refusal was not settled.

## SessionStart hooks

The SessionStart hook ran on every call, and the stand-in guard started for every one of them:

| Call | Hook `source` | Guard started for |
|---|---|---|
| 1 agent | `startup` | `S1` |
| 2, 4, 5, 6, 7 fork (7 too, though the cap refused it) | `fork` | the fork's new id (`F2` for call 4), not `S1` |
| 3 resume, no fork | `resume` | `S1` |

The hook input on a resume or fork also carried `seconds_since_last_response`, `context_tokens`,
`prompt_cache_likely_expired` and `estimated_cache_write_usd` (for call 5: 405, 25581, `false`, 0.1023;
for call 6: 5828, 25581, `true`, 0.1023). `seconds_since_last_response` is counted from the resumed
transcript's last response, so forks do not reset it: call 7, 16 s after call 6 had re-warmed the cache, still
said `prompt_cache_likely_expired: true`. Context a SessionStart hook injects reaches the resumed model: call 6
relayed a user-level plugin's notice in its answer.

## Verdict

**Can the program question an ended agent's session?** Yes. On 2.1.285, `claude -p --resume <id>` continues a
print-mode session after its process has exited, with the whole transcript: the resumed and forked calls all
recalled a fact that existed only in the agent's final reply. One call, one turn, the answer in `.result`.

**Must it fork?** Yes. Without `--fork-session` the question and answer are appended to the agent's transcript
(its size and hash changed), which makes the asker a second writer on the agent's session and changes the record
of what the agent did. With `--fork-session` the agent's transcript was byte-identical after every fork, each fork
got its own transcript, and `--session-id` with `--fork-session` lets the caller choose the fork's id up front.
Forking does not lift the other half of the rule: a fork still reads the agent's transcript, so the agent's process
must have exited first.

**What does one question cost?** Against a 25k-token context on `sonnet`: about $0.006 when the prefix is cached,
which on this version is for an hour after the last call that touched it (6.5 minutes did not expire it); about
$0.065 cold (90 minutes idle), almost all of it the cache write of the agent's context. The cost scales with the
agent's context: a cold question to a 300k-token agent writes 300k tokens to cache, about $1.20 at these rates.
Read the cost of a question as the difference in `total_cost_usd`, or price `usage`; `total_cost_usd` alone overstates
it by the whole agent's run.

**What breaks?**
- SessionStart hooks run again on every resume and every fork, so the project's guard starts again, under the
  fork's id, not the agent's. An `ask` command has to stop it the way the launcher does, matched by the fork's id,
  which it can know before launch by passing `--session-id` with `--fork-session`.
- `total_cost_usd` is cumulative over the continued transcript; a cost log that reads it as the cost of the call
  is wrong.
- `--max-budget-usd` counts the inherited cost too: a cap set for the question alone is already spent by the
  agent's own run, and the question fails with `error_max_budget_usd`. The cap has to be the agent's spend plus
  the question's.
- Context from SessionStart hooks (user, project and plugin) is injected into the resumed session and can leak into
  the answer, as a plugin's notice did in call 6.
- A resume without `--fork-session` mutates the agent's transcript; nothing in Claude Code prevents it.
