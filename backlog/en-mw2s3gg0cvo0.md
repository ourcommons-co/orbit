---
id: EN-MW2S3GG0CVO0
title: "Router S11: operator gate exceptions make automatic available, shown as excepted"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router gate except G2|G3|G4 --reference <ref> --expires <date> --surface <s>` appends an operator exception to the gate store; with G1 passing and current exceptions for G2-G4 on a surface, `gate show --surface` prints automatic as available by exception and each of those gates as `excepted`, never `pass`, and a launch on that surface applies its decision (T47). Every other surface stays unavailable."
    check: { command: "node --test tests/router-gate-exceptions.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "An exception past its expiry, or followed by a later `fail` or `inconclusive` record for the same gate, no longer counts and the launch runs fixed with `automatic-unavailable` naming the gate; an exception for G1 or G5-G7 is refused; an exception recorded from an agent session is refused; without G1 no exception makes automatic available (T36, T47)."
    check: { command: "node --test tests/router-gate-exceptions.test.mjs tests/router-modes.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A launch that ran automatic by exception says so: the launch site's result and the shadow or launch log line carry the excepted gates, and a BATCH run folder's named gate file follows the same rule."
    check: { command: "node --test tests/router-gate-exceptions.test.mjs tests/router-launch-sites.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('Using the Router', 'Operator modes', 'Gate records') documents `orbit router gate except`, what `excepted` means and how to withdraw one; CHANGELOG.md says what the next `orbit update` changes and that leaving `router.mode` at `fixed` opts out."
    check: { command: "grep -q 'gate except' docs/ROUTER.md && grep -q 'gate except' CHANGELOG.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.927198, session: 11ec1403-0014-4550-8e67-05c84f3b638b, usage: { input: 44, cache_creation: 211200, cache_read: 3766412, output: 74207 }, context_pct: 24.1 }
---

Slice S11 of the [Router delivery plan](../docs/plans/model-routing.md#s11). Requirements R13, R18, R22; tests T35, T36, T47 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

`automatic` applies a decision only when G1-G4 each have a passing, unexpired record (`AUTOMATIC_GATES` and `gateGaps`
in lib/router/modes.mjs; `gateView` in lib/router/gates.mjs). G2's trial failed and the G3 and G4 trials are not going
to run, so automatic can never become available.

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

The amendment's item 2 lets the operator stand in for G2, G3 and G4 with a scoped, expiring exception that is always
shown as `excepted`. It is the baseline's rule for admission exceptions (R12, T24) applied to gates: an exception is
never reported as a pass.

Scope:

- `orbit router gate except` (ops/router.mjs) writes to the same private, append-only gate store, under the same
  agent-session refusal as `gate record`. The latest record for a gate on a surface is the one that counts, as today.
- `gateGaps`, `gateView`, `applyMode` and `siteRoute` (lib/router/launch-site.mjs) treat a current exception for G2-G4
  as covering that gate, and report which gates were excepted. G1 keeps needing a pass.
- `gate show` prints the difference in words: available with G1-G4 current, or available by exception with the
  excepted gates named.

Boundaries this task keeps: it records no exception itself, changes no `router.mode`, and leaves G5-G7 as they are
(kept and shown, read by no launch). The Ops pane (T-MW1QPL9D683J, T-MW1QPLDL0KH9) must show `excepted` apart from
`pass`; recording an exception from the pane is not part of this task.

Tests that prove it: tests/router-gate-exceptions.test.mjs runs `orbit router gate` as a child process over a scratch
project and temporary HOME and drives a launch site against the store it wrote, as tests/router-gates.test.mjs does;
one named test per case in T47.

Gate: G1. Rollback: set `router.mode` to `fixed`, or record `fail` for the excepted gate.

No production routing, model promotion or automatic dispatch follows from completing this task.

Operator decision (2026-11-05): "Your recommendations for all." The first version kept `--surface` optional, as AC1 then wrote it; the recommendation it accepts is to require it, so AC1 now says so. An exception names its surface (the amendment, item 2; R22; T47), so one never covers a surface nobody named. Records and withdrawals keep their optional `--surface`.
Agent decision (2026-11-05, yolo): a launch by exception appends its line to the site's existing router log (`--shadow-log`), and headless records `route.excepted` in `run.json`. Why: AC3 asks for the shadow or launch log line, and the launch log is T-MW1QPL50NFJN's, not yet built. Alternatives: start `launches.jsonl` here (rejected: its schema and rotation belong to that task); stderr only (rejected: nothing durable would say it ran by exception).
Agent decision (2026-11-05, yolo): every verdict needs a readable expiry in `gateGaps`, so a named gate file's `pass` with no `expires_at` stops counting. Why: the amendment asks for a passing, unexpired G1, and a file could otherwise drop the expiry an exception must carry by saying `pass`. Alternatives: require the expiry only of `excepted` rows (rejected: leaves G1 unexpired in a named file); validate named files as store rows (rejected: larger change at every site for the same result).
