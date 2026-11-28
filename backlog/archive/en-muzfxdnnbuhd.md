---
id: EN-MUZFXDNNBUHD
title: Count questions and answers by via and outcome in program status
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit chain program status <id> --json` (chain/program-model.mjs metrics) reports questions and answers across the program's member runs: questions asked, answered and timed out, and answers by `via` (for example live supervisor or resume) and by outcome. A test over a fixture program with a question answered live, one answered by resume and one timed out pins the counts, and a program with none reports zeros."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md section 11's metrics list names the new counts."
    check:
      command: "grep -q 'answers by via' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1, unit 3 (run 2026-10-08-1-research-0-3): "no question or answer event logged by any
run yet; candidate: count answers by via and outcome in program status". The section 7 message protocol is in
place but nothing shows whether it is used. Counting it in status makes the first use visible and gives the
calibration work a measure.

Agent decision (2026-10-08, yolo): minted by program 2026-10-08-2's planning session after the operator asked that found follow-ups no longer be skipped for the mint cap; program 2026-10-08-1 had reached its three slots and would have held this discovery. Criteria written by that session. Alternatives: leave it held for a brainstorm or /unblock.

Agent decision (2026-10-09, yolo): a late answer counts in `answers_by_*` but leaves its question `timed_out`, and a timed-out question stays counted as timed out after a `decision` resolves it. Why: matches section 7, where a late answer closes nothing, and the count measures what happened rather than what is still outstanding. Alternatives: count only resolved-by-decision, or leave late answers out.
