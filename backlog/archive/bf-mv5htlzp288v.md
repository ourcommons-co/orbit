---
id: BF-MV5HTLZP288V
title: Make phase-progress cancellation fixtures deterministic under CI load
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-12
origin:
  {
    by: agent,
    program: 2026-10-11-3,
    run: 2026-10-11-3-program-yolo-0-1,
    unit: 4
  }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The phase-progress cancellation fixture uses a deterministic
      readiness/cancellation handshake: with controlled parent scheduling
      delayed beyond the former one-second command window, Bash and zsh
      SIGINT/SIGTERM cases still send cancellation before mutation can complete,
      and prove no marker, continued caller, animator or progress-buffer
      remains. A regression reproduces the former timing failure before the
      fix."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
---

Found in unit 4 CI: the macOS /bin/bash SIGINT cancellation subtest reports cancelled command continued mutating; its focused rerun passes all four shell/signal cases. The fixture touches READY, sleeps only one second, then touches MARKER, while the parent may poll readiness for up to two seconds. A loaded parent may first observe READY after the child already wrote MARKER. This is a root-cause hypothesis to prove, not a production cancellation diagnosis. Replace that elapsed-time race with a deterministic handshake after reproducing it with controlled parent delay. Preserve cancellation and animator cleanup assertions.

Evidence: PR #232, CI run 38279770879, macOS job 114913999916; /bin/bash SIGINT failed with cancelled command continued mutating at tests/ops-ui.test.mjs:1131. The focused phase-progress cancellation run passes all five parent/subtests. Earlier cancellation flakiness is mentioned in BF-MV5ALKJGR946 and archived BF-MV3K4HKXAPYN, but neither task owns its fix. Program mint slot 18; preserve slots 16/17.

Agent decision (2026-10-13, yolo): mint the repeated cancellation fixture flake separately and keep unit 4 focused on decision enforcement. Why: both full local runs and a focused rerun pass cancellation, while CI exposes an existing timing window unrelated to the decision parser. Alternatives: change cancellation behavior in unit 4 (rejected: the production cause is unproved and outside scope); drop the repeated CI failure (rejected: leaves its timing evidence untracked).

Closed by the coordinating session (2026-10-14): the fixture work landed in PR #299 (merge 5a434d5), a Codex unit dispatched by the operator with the instruction to leave backlog files untouched; its body reports 1,800 of 1,800 locally, forty consecutive watcher rounds, and controlled regressions that fail without the synchronisation. Scope limitation it records: the production menu-publication race itself remains; the fixtures now drain startup publishers and take one baseline before mutating.
