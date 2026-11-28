---
id: BF-MWJV45RZGWF0
title: Ship plugin/hooks/morse.mjs executable so its hook stops exiting 126
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Every script plugin/hooks/hooks.json runs through `${CLAUDE_PLUGIN_ROOT}/hooks/...` is stored as 100755 in git. The test 'every script hooks.json runs is committed executable' in tests/hooks.test.mjs checks the index mode of each one, and fails on the code before the fix (naming hooks/morse.mjs)."
    check:
      command: "grep -q 'every script hooks.json runs is committed executable' tests/hooks.test.mjs && node --test tests/hooks.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "plugin/hooks/morse.mjs is 100755 in the index, and run directly with a Stop payload outside an adopted project it exits 0 instead of 126."
    check:
      command: "git ls-files -s plugin/hooks/morse.mjs | grep -q '^100755 '"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/hooks.json }
  outputs:
    - { kind: path, ref: plugin/hooks/morse.mjs, ac: [AC2] }
    - { kind: path, ref: tests/hooks.test.mjs, ac: [AC1] }
  effects:
    writes: [plugin/hooks/morse.mjs, tests/hooks.test.mjs, changelog.d/bf-mwjv45rzgwf0.md]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 14.971817, session: b6c79630-b914-47a4-8abc-4ba5c7a324a3, usage: { input: 173, cache_creation: 370893, cache_read: 9028798, output: 85538 }, context_pct: 23.2 }
---

morse.mjs is stored as 100644 since 37f6dca4 ("Morse, the project coordinator"), while every other hook script is
100755. Claude runs each hooks.json command directly, so on every adopter each PostToolUse, Stop and SessionStart call
of the Morse hook fails with exit 126 ("a program it could not run"), after every tool call. Seen in an adopter session
on 2026-11-17, and earlier as an unattributed "exit 126 after every tool call" in a walk log on 2026-11-16.

Fix: `git update-index --chmod=+x plugin/hooks/morse.mjs`, plus a test that every hooks.json script is committed
executable, so the next hook added 100644 fails CI instead of every session.
