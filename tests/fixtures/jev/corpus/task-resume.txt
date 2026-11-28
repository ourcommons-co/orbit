---
id: RS-MUW7DP91NJDN
title: Verify print-mode resume and fork of a finished chain agent session
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/research/resume-finished-session.md records the spike: the exact commands run on the installed Claude
      Code (its version from `claude --version`), on a scratch repository and a scratch session id, with a budget
      cap of a dollar or two per call; what the resumed and the forked call answered about the first session's
      work; whether the first session's transcript file changed (its size and hash before and after) with and
      without `--fork-session`; the `usage` fields of each call's JSON output (input, cache creation, cache read,
      output, `total_cost_usd`) immediately after the first session and again after more than five minutes; and
      whether a SessionStart hook (the cozempic guard chain/launch-agent.sh stops) started for the resumed session.
      It ends with a "## Verdict" section answering: can the program question an ended agent's session, must it
      fork, what does one question cost, and what breaks. Every flag it names is in `claude --help`.
    check: { command: "test -f docs/research/resume-finished-session.md && grep -q '^## Verdict' docs/research/resume-finished-session.md", expected_exit: 0 }
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included (the note names no person, project or home folder).
    check: { command: npm test, expected_exit: 0 }
---

The program layer's cheapest way to ask an implementation agent a question after its unit is to resume its session:
agents run as `claude -p --session-id <id>` (chain/launch-agent.sh), so the whole context survives in the
transcript. The Claude Code docs (code.claude.com/docs/en/sessions and .../headless) say `claude -p --resume <id>`
continues a session that has ended and sees its full transcript, that `--fork-session` continues it under a new
session id without appending to the original, and that the JSON output format reports `cache_read_input_tokens`,
`cache_creation_input_tokens` and `total_cost_usd`. None of that has been tried on the installed copy with a
session that ran as a chain agent, and the message protocol (NF-MUW7E3BY1O7Q, `orbit chain program ask`) rests
on it.

What to settle: that it works at all on the installed version; that forking leaves the agent's transcript untouched
(the shared-state rule: never two writers on one session, and never resume a session whose process is alive); the
cost of a question with the cache warm and cold (Anthropic's prompt cache lives five minutes by default, so a
question asked minutes after the agent ended may still hit it, and one asked an hour later will not); and whether
the project's SessionStart hooks (the guard the launcher stops) run again on resume, which the `ask` command would
then have to handle as the launcher does.

Keep the note general: scratch paths, no real task ids, no operator detail. This is an experiment, not a design:
record what happened and the verdict, and leave the protocol to NF-MUW7E3BY1O7Q. RS-MUW7E0VR154Q (transports)
waits on this verdict.
