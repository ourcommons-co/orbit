---
id: RS-MWK1WJ70SVTX
title: "Record what codex app-server on the installed client does for user input, interrupt, resume and injected turns"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/morse-codex-app-server.md records, for the installed Codex version and from a real `codex app-server` session, the request and accepted response shapes for a user-input request, what `turn/interrupt` produces and whether the turn ends, whether a thread resumes after the child exits, how a model and reasoning effort are set at thread start, and whether a second turn can be started on a completed thread. Each has the raw messages observed. Substance is reviewed in the pull request."
    check:
      command: "test -f docs/research/morse-codex-app-server.md && grep -q 'turn/interrupt' docs/research/morse-codex-app-server.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The note ends with a verdict for each of capture, answer, pause, notice and wake (provable, provable with a change, not provable), and the launch-mode and messaging tasks that depend on this one are amended in the same pull request where a verdict changes their design."
    check:
      command: "grep -q '^## Verdict' docs/research/morse-codex-app-server.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1e7ed-70e6-7d83-848c-714471f4ea32, usage: { input: 90843, cache_read: 2154240, output: 21079 }, context_pct: 25 }
---

lib/morse/codex.mjs and lib/morse/codex-client.mjs were written from documentation that does not give the user-input response shape (docs/MORSE.md, 'Codex'), and nothing has run them against a real server. The launch mode, messaging, transfer and probe tasks all build on that protocol, so this spike runs first: it is the cheap place to learn the protocol differs. It writes a note only; no production code.

Agent decision (2026-11-17, yolo): require a thread-scoped Default-mode input feature and CLI fallback in the proposed launch, and retain or resume the persisted thread for messaging. Why: the installed client rejects the input tool in unmodified Default mode, while interrupt and turn completion leave the process and thread lifetimes distinct. Alternatives: run execution workers in Plan mode (rejected: changes their execution behavior); enable the feature globally (rejected: changes unrelated sessions and exceeds this docs-only spike).

Local closure is proposed conditional on the final PR head's ci-ok; AC3 remains unset locally. The note and raw exchanges contain the stable findings; Lesson: none.
