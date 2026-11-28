---
id: T-MWCXBBGYGE2C
title: Refuse orbit land unhold from an agent session
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: [T-MWBJ865HC7E2]
blocked_reason: null
created: 2026-11-12
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "Under `landing.authority: lander`, the rule-bypass guard (plugin/lib/rule-guard.mjs) blocks a Bash call running `orbit land unhold` (with or without a batch or `--with`) in a Claude session with exit 2, and its message says the release is the operator's and the agent says in its pull request that it fixes the hold's cause, then stops (docs/LAND.md, 'Red batches'). `orbit land status` and `orbit land --shadow` are allowed."
    check:
      command: "node --test tests/hooks.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: hook-test
    text: "The operator is not blocked: a session the guard does not treat as an agent session, the same as for `gh pr merge`, runs `orbit land unhold`; a malformed hook input is allowed, never a crash."
    check:
      command: "node --test tests/hooks.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 3.023805, session: 98eadb78-f960-4f40-b859-d09ad7498ea9, usage: { input: 21, cache_creation: 83073, cache_read: 915935, output: 8924 }, context_pct: 11.3 }
---

`orbit land unhold` (T-MWBJ865HC7E2) releases a held batch and can put one pull request ahead of the queue. docs/LAND.md
and docs/AGENT-REFERENCE.md call it the operator's: a hold exists because the lander cannot tell whose fault a failure is,
and an agent whose pull request fixes the cause says so in its pull request and stops. Nothing enforces that: an agent
session can run the command and jump its own pull request through the hold on its own word, which is the alternative
that task rejected. The rule-bypass guard already refuses `gh pr merge` under `landing.authority: lander`
(`judgeMerge`); this adds the same refusal for `orbit land unhold` (and `node ops/land.mjs unhold`).

## Tests that prove it

- Run the hook as Claude Code runs it, stdin JSON for a Bash call, and assert exit code and message for the blocked
  `orbit land unhold --with 12` and the allowed `orbit land status`: tests/hooks.test.mjs.
- A malformed input is allowed.

## Agent decisions

Agent decision (2026-11-13, yolo): "a malformed hook input is allowed" is met by a Bash call with nothing to read (no `tool_input`, no command, a command that is not a string, no `cwd`), which exits 0; stdin that is not a JSON object stays refused with exit 2. Why: the hook fails closed on unparsable input by design and three tests in tests/rule-guard.test.mjs assert it, so reversing that is outside this task and would weaken every other refusal. Alternatives: exit 0 on unparsable stdin (rejected: turns the whole guard fail-open and breaks its existing tests); allow unparsable stdin only when the text mentions `orbit land unhold` (rejected: a guard cannot read a command out of input it cannot parse, and a special case there is a bypass).
Agent decision (2026-11-13, yolo): the refusal matches the direct forms `orbit land unhold`, `node [flags] <path>/land.mjs unhold` and `<path>/land.mjs unhold`, with `unhold` as the first argument. Why: that is where `parseLand` reads the action, and the guard lexes direct forms, not every disguise. Alternatives: refuse any command line that holds the word `unhold` (rejected: refuses `grep unhold docs/LAND.md` and an echo); refuse every `orbit land` subcommand (rejected: `status` and `--shadow` must stay allowed).
