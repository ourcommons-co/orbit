---
id: BF-MWK1WKDY0LW4
title: "Morse: the ask guard points an interactive enrolled session to orbit morse ask"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When the ask guard refuses a question in an enrolled interactive Claude session, its message names `orbit morse ask`, finding the enrollment from the session's kept credential when ORBIT_MORSE_TOKEN is not in the hook's environment; an unenrolled session gets the message unchanged. The test 'the ask guard names orbit morse ask for an enrolled interactive session' in tests/yolo-hooks.test.mjs fails before the fix."
    check:
      command: "grep -q 'the ask guard names orbit morse ask for an enrolled interactive session' tests/yolo-hooks.test.mjs && node --test tests/yolo-hooks.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/ask-guard.mjs }
    - { kind: path, ref: lib/morse/session.mjs }
  outputs:
    - { kind: path, ref: "plugin/hooks/ask-guard.mjs", ac: [AC1] }
  effects:
    writes: ["plugin/hooks/ask-guard.mjs", "tests/yolo-hooks.test.mjs"]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: high
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.057981, session: 20aa6cfb-03ab-418c-95e9-d8394c596b68, usage: { input: 58, cache_creation: 67543, cache_read: 1752126, output: 8349 }, context_pct: 8.1 }
---

plugin/hooks/ask-guard.mjs:31 adds the hint only when ORBIT_MORSE_TOKEN is in the hook's environment. A dispatched run has it; an interactive session gets the token through CLAUDE_ENV_FILE, which hooks do not see, so a yolo session whose question is refused is never told it can ask Morse. The credential is kept under the session's id (lib/morse/session.mjs:27).

## Cause

Hypothesis (stated before the fix): plugin/hooks/ask-guard.mjs:31 decides enrollment from `process.env.ORBIT_MORSE_TOKEN` alone and never reads the credential the plugin keeps under the session id (`keptCredential`, lib/morse/session.mjs:37). It would be refuted if the hook's environment did carry the token in an interactive session, or if the guard already read the kept file.

Evidence: the new test 'the ask guard names orbit morse ask for an enrolled interactive session' keeps a credential for S1 with `keepCredential` under a temporary HOME and runs the hook with no ORBIT_MORSE_TOKEN. On the parent commit, `node --test --test-name-pattern="enrolled interactive" tests/yolo-hooks.test.mjs` fails: stderr is the bare "Yolo: do not ask..." denial, without `orbit morse ask`. lib/morse/claude.mjs:62 writes the token only to CLAUDE_ENV_FILE, which reaches the session's shells and not its hooks, confirming the hypothesis.

Fix: when ORBIT_MORSE_TOKEN is absent, the guard asks `keptCredential(session_id)`, the lookup the plugin's own Morse hooks use (lib/morse/claude.mjs:143). It is imported dynamically in a try, so a missing or failing lib drops only the hint, never the denial. An unenrolled or unreadable credential leaves the message unchanged.

Siblings: none in hooks. The other ORBIT_MORSE_TOKEN checks (ops/morse.mjs, lib/morse/transfer.mjs) run in the session's shell, where the CLAUDE_ENV_FILE exports apply.

Agent decision (2026-11-18, yolo): load keptCredential with a dynamic import inside a try. Why: matches plugin/hooks/rule-bypass-guard.mjs and operations-list.mjs, which load ../../lib the same way, and a lookup failure cannot turn a refusal into a crash. Alternatives: a static import (rejected: an import failure would crash the guard before it denies); reading ~/.config/orbit/morse/sessions/<id>.json inline (rejected: duplicates the credential file format and its validation).
