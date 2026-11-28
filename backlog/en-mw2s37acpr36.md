---
id: EN-MW2S37ACPR36
title: "Router S10: operator grants write the qualification, admission, fallback and boundary records"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router grant qualification|incumbent|exception|bound|fallback|boundary` each write a validated record to its store under the main checkout's `.orbit/router/`, and `orbit router request` then reports that source as `read` and makes the granted configuration eligible only inside the record's roles, consequence, tools and permissions (T05, T24, T45). `orbit router grant show` lists the current records and `orbit router grant withdraw` removes one; every write is appended to a private history that is never rewritten."
    check: { command: "node --test tests/router-grants.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A grant is refused, and nothing is written, when it is recorded from an agent session, when a field is missing or malformed, or when an `operator-exception` qualification names `high` consequence for a configuration that is not an incumbent (T48). A store holding a malformed record is reported `unknown` by `orbit router request`, never read as empty."
    check: { command: "node --test tests/router-grants.test.mjs tests/router-request.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A qualification granted without trial evidence carries `operator-exception` and its reference into the decision, into `inspect()` and into the stored assignment record, and is never labelled `gate` or `incumbent` (T48)."
    check: { command: "node --test tests/router-grants.test.mjs tests/router-modes.test.mjs tests/router-assignments.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md documents `orbit router grant` (each record kind, its fields, who may record, withdraw and history) and no longer says that no command writes the stores; CHANGELOG.md says what the next `orbit update` adds."
    check: { command: "grep -q 'orbit router grant' docs/ROUTER.md && grep -q 'orbit router grant' CHANGELOG.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.544387, session: 35526c62-a47d-489e-a968-2c1a5ba8a1be, usage: { input: 62, cache_creation: 268580, cache_read: 7173197, output: 98043 }, context_pct: 29.9 }
---

Slice S10 of the [Router delivery plan](../docs/plans/model-routing.md#s10). Requirements R03, R06, R12, R15, R22; tests T05, T24, T45, T48 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

Nothing writes the records eligibility decides from. `STORES` in lib/router/request.mjs names
`qualifications.json`, `exceptions.json`, `incumbents.json` and `approved-bounds.json`; `readStore` in ops/router.mjs
reads them; only test fixtures write them. With no qualification record every configuration is excluded as
`unqualified-role`, so nothing is eligible and the Router can never choose. Fallback records (lib/router/fallback.mjs,
`validFallback`) and child-boundary qualification records (`boundaryCheck` in lib/router/eligibility.mjs reads
`ctx.boundaryQualifications`) have no store at all. Records are checked only as "a list of objects".

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

The amendment's item 3 makes the operator the writer: each record is a grant recorded from the operator's own terminal.

Scope:

- A `grant` subcommand of `orbit router` (ops/router.mjs) with `show` and `withdraw`. It refuses inside an agent
  session exactly as `gate record` does (`agentSession`, ops/dispatch_review.mjs). Follow lib/router/gates.mjs for the
  private folder and file modes and for the append-only history.
- The four existing stores keep the shape their readers take. Add `STORES` entries for fallback records and for
  child-boundary qualification records, and pass them into `ctx` from `routeInput`. Two fallback shapes exist today
  (lib/router/fallback.mjs and the hand-written `fallbacks` of `orbit plan route`): store one and say which; do not add
  a third.
- Validate every record on write and on read, field by field, against what `eligibility`, `admission`, `validFallback`,
  `boundaryCheck` and `driftCheck` read. A child-boundary record names its harness, mechanism, pinned build and its
  evidence reference in docs/research/model-routing-probes.md.
- Each qualification carries `authority` (`evidence` or `operator-exception`), a reference and an expiry. Carry the
  admission label and that authority into `inspect()` (lib/router/modes.mjs) and `assignmentRecord`
  (lib/router/assignments.mjs), which drop them today.
- lib/router/eligibility.mjs ranks consequence `low`/`high` and lib/router/fallback.mjs ranks `low`/`medium`/`high`:
  make them one scale.

Boundaries this task keeps: it records no gate and no gate exception (S11), attaches no predictor (S12), changes no
mode and grants nothing itself: a test fixture is the only record it writes. The Ops pane tasks (T-MW1QPL9D683J,
T-MW1QPLDL0KH9) read these stores; a model the operator granted must show apart from one proven by a trial.

Tests that prove it: tests/router-grants.test.mjs runs `orbit router grant` as a child process over a scratch project
and temporary HOME (tests/helpers/ops-fixture.mjs, `withoutOrbitEnv`), then `orbit router request` over the same
project, asserting the written files, the printed sources and the exit codes; one named test per refusal above.

Gate: G1 for the commands; a grant is the operator's act, not this task's. Rollback: revert; with no records the
Router refuses as it does today.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Agent decisions

- Agent decision (2026-11-05, yolo): the fallback store keeps `validFallback`'s shape, with `authority: operator:<reference>`; `orbit plan route`'s `fallbacks` stay a dispatch's own per-step field, unstored. Why: it is the shape that carries the roles, consequence and expiry the guard validates. Alternatives: store the plan-route shape (rejected: keyed to one step, with no role, consequence or expiry to validate); a merged shape (rejected: the task forbids a third).
- Agent decision (2026-11-05, yolo): only qualifications and fallbacks expire; incumbents, exceptions, bounds and boundaries stand until withdrawn. Why: the amendment asks for an expiry "where the record expires", `admission` reads none, and every route also needs a qualification, which expires. Alternatives: a required expiry on every kind with a new admission check (rejected: changes readers the task keeps, and a bound's store is a list of strings); an expiry on exceptions only (rejected: adds an `exception-expired` path no test or requirement names).
- Agent decision (2026-11-05, yolo): the `operator-exception` high-consequence rule is enforced at the grant and again in `eligibility`. Why: the incumbent can be withdrawn after the grant, and a store can be written by hand. Alternatives: at the grant only (rejected: a withdrawn incumbent would keep high coverage); refuse withdrawing an incumbent with such a qualification (rejected: blocks the operator's rollback).
- Agent decision (2026-11-05, yolo): the consequence scale is `low`/`high`, and `validFallback` takes the required consequence from `characterize` and counts only unexpired qualifications as in force. Why: granted records make both real, and eligibility already reads work this way. Alternatives: add `medium` to the declared values (rejected: nothing declares it, and it would change what coverage work needs); keep reading only `declared.consequence` (rejected: a low fallback would cover ambiguous or undeclared-field work that eligibility refuses).
- Agent decision (2026-11-05, yolo): a boundary record's `reference` must be one of the two v2 and v2.1 sections of the probes; its build is not matched against their text. Why: the amendment names those two, and a test holds the anchors to the document. Alternatives: any reference string (rejected: not evidence); search the section for the build (rejected: brittle prose matching, and the operator states the pin).
- Agent decision (2026-11-05, yolo): a record's id is `<kind>-<n>`, never reused, and a bound's id is its harness. Why: short to type at `withdraw`, and one history line names one record for good. Alternatives: ids from the configuration (rejected: several qualifications may share one, and model ids need shell quoting); a required `--id` flag (rejected: a chore that can collide).
