---
id: BF-MWSO8S3SEJC8
title: Name an enrolled session's own shell in Morse's operator check when it carries no token
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An operator command of `orbit morse` (grant, answer, start, transfer request) run with a terminal on stdin, from the shell of a session Morse has enrolled, but without ORBIT_MORSE_TOKEN in its environment, is refused as belonging to an enrolled session. A shell with a token, a dispatched run's, and one with no terminal keep the refusals they have; a plain operator terminal with no agent above it and no kept credential of its own is still admitted, and so is the owned host that `orbit morse start` launches. The case 'an enrolled session shell without its token is still refused the operator commands' in tests/morse-credential.test.mjs holds these over a temporary HOME, and fails on the code before the fix, where `notOperator` answers null."
    check:
      command: "grep -q 'an enrolled session shell without its token is still refused the operator commands' tests/morse-credential.test.mjs && node --test tests/morse-credential.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    text: "docs/MORSE.md, where it says the operator's commands are refused inside an enrolled session, says how that is told when the token is absent, and still says it is attribution and not authentication."
    check:
      command: "grep -q 'without its token' docs/MORSE.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/morse.mjs" }
    - { kind: path, ref: "lib/morse/session.mjs" }
    - { kind: path, ref: "ops/agent_holds.mjs" }
    - { kind: path, ref: "tests/morse-credential.test.mjs" }
    - { kind: path, ref: "tests/morse-claude.test.mjs" }
    - { kind: doc, ref: "docs/MORSE.md" }
  outputs:
    - { kind: interface, ref: "orbit morse's operator commands: the refusal in an enrolled session's shell that has no token", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md, the operator commands", ac: [AC2] }
  effects:
    writes: ["ops/morse.mjs", "tests/morse-credential.test.mjs", "docs/MORSE.md", "backlog/bf-mwso8s3sejc8.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2073a-be5d-7aa3-b67c-6d105141dc73, usage: { input: 63904, cache_read: 1168512, output: 5428 }, context_pct: 16.2 }
---

Morse's operator check knows an enrolled session's shell only by its token variable. BF-MWOLXJ02K6PY (#1449) made the
session's own commands find their credential without it, and recorded this check as the one place that still does not.

**This is attribution hardening, not a hole.** Today an agent's shell tool gives its commands no terminal, and
`notOperator` refuses a command with no terminal on stdin, so an agent's plain shell is refused either way. What changes
is the reason given, and the one case left: a shell that does have a terminal (a pty an agent makes) inside an enrolled
session that carries no token. notOperator's own comment says it is "attribution, not authentication: a process of the
same user can always forge a terminal", and that stays true.

## What is wrong

Verified on origin/main 520756af. `notOperator` (ops/morse.mjs:94) tests `ORBIT_MORSE_TOKEN`, then
`ORBIT_DISPATCH_RUN`, then the terminal. Run while minting: `notOperator({ CODEX_THREAD_ID: 'x', HOME }, true)` is null.

## How

Follow templates/kinds/bugfix.md. Reuse a helper that exists; the implementer picks one and records why:

- `credential(env)` in the same file: it already finds the enrolled session a shell belongs to when the variables are
  absent (the Claude ancestor's session record, CLAUDE_SESSION_ID, CODEX_THREAD_ID, with a credential kept in HOME).
  It is exact about *enrolled* sessions, and a test's temporary HOME keeps it away from the developer's own session.
- `agentAncestors` (ops/agent_holds.mjs `--agent-ancestor`, as `_task_headless` uses): it finds any agent above the
  process, enrolled or not. It would also refuse every test that drives an operator command while an agent runs the
  suite, so it needs an injected process table, and it widens the rule from "enrolled" to "any agent".

Whichever it is, the check must not refuse the operator when no agent is above them, must not add a failure mode (a
process table or HOME that cannot be read leaves today's answer), and must stay after the owned host's own admission.

## Edge cases

- A kept credential whose session has ended: not an enrolled session any more; the shell is the operator's.
- `transfer abort` from a session with a credential keeps its session route (it is not an operator command there).
- `status` and `queue` stay open to anyone.

## Tests that prove it

The named case in tests/morse-credential.test.mjs, through `main(argv, env, { tty: true })`, beside its own fixtures;
tests/morse-claude.test.mjs:304 holds the existing refusals and must not change.

Related: BF-MWOLXJ02K6PY, BF-MWN35Z30QPNW (the headless dispatch refusal that added `--agent-ancestor`).

## Root cause and reproduction

Hypothesis: ops/morse.mjs:94-99 checks only the token, dispatch run and stdin terminal; it never resolves the kept credential used by session commands at ops/morse.mjs:103. A tokenless enrolled shell therefore passes the operator gate. Resolving its kept credential and confirming the enrollment is active should refuse it, while retired or unreadable credentials should leave the existing answer unchanged. The named regression passing before the fix would refute this hypothesis.

Before the fix, `node --test --test-name-pattern='an enrolled session shell without its token' tests/morse-credential.test.mjs` failed: the grant command returned 0 instead of 2 (tests/morse-credential.test.mjs:161). Runtime code was unchanged.

Agent decision (2026-11-23, yolo): reuse credential(env) and authenticate its kept token before attributing a tokenless shell. Why: this follows the existing enrolled-session identity path and rejects stale incarnations. Alternatives: use agentAncestors (rejected: widens refusal to unenrolled agents); trust every kept file (rejected: ended sessions must remain operator shells).

## Fix and verification

The hypothesis was confirmed: notOperator omitted credential(env), while session commands already used it. The fix resolves that same credential and authenticates its active incarnation after the existing token, dispatch and no-terminal checks. Lookup or enrollment-read failures leave the prior answer unchanged. Owned-host admission now bypasses the attribution lookup; transfer abort retains its credential route and status/queue remain open.

Sibling search: all notOperator callers are in ops/morse.mjs (operator verbs and transfer request/operator abort). Both use this shared gate. No additional sibling work found.

Design-map consultation: project query found no fitting decisions/incidents. WELC-10-TEST_VIA_PUBLIC_METHODS_FIRST applies to the regression through main; SEAG-09-CODE_IS_A_LIABILITY applies to reusing credential and authenticate. No fitting reliability-and-operations result. Full queries are recorded in the PR body.

Verification also updates the transfer test's tokenless-shell refusal wording and the review-coverage mapping for the owned-host fixture's processBirth import. These are required to keep existing affected checks consistent with the specified behavior; tests/morse-claude.test.mjs remains unchanged. AC1 and AC2 passed locally; AC3 remains pending final-head CI.
