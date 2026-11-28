---
id: BF-MWSO8QNFBKG2
title: Refuse an activation that outlives a paid bound it copies, and warn when G1 or the TypeSafe bound lapses first
type: BF
status: DONE
owner: operator
stream: needs_operator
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
    text: "With DeepSeek's bound expiring one day after `now` and `--days 20`, `activationPreview` is not ready, and the same holds for Reflection's bound on its own. The blocker names the provider, the bound's `expires_at`, the activation's `expires_at`, and the two ways out: renew that bound in the settings file, or activate with the longest `--days` that fits (rounded down, so using it passes). A bound expiring at or after the activation is no blocker. The case 'an activation that outlives a paid bound is refused with the days that fit' in tests/router-practical.test.mjs holds all of it, feeds the named `--days` back through the preview and gets ready, and fails on the code before the fix, which answers ready with no blockers."
    check:
      command: "grep -q 'an activation that outlives a paid bound is refused with the days that fit' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "A TypeSafe bound or a harness's G1 record that is current now and expires before the activation is a warning and not a blocker: the preview stays ready and lists it (which one, its `expires_at`, the activation's, and what happens then: Jev advice stops, or that harness's launches run the fixed configuration until G1 is recorded again). `orbit router activate --check` prints the warnings in its JSON, and `orbit router activate` prints each on stderr before it records. A TypeSafe bound or G1 already expired now stays the blocker it is today. The case 'a TypeSafe bound or G1 that lapses first is a warning' in tests/router-practical.test.mjs holds it and fails on the code before the fix, where the preview has no such field."
    check:
      command: "grep -q 'a TypeSafe bound or G1 that lapses first is a warning' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    text: "docs/ROUTER.md's practical-routing section says that an activation may not outlive a DeepSeek or Reflection bound, what the refusal names, and which lapses only warn; changelog.d/bf-mwso8qnfbkg2.md has one bullet saying that after the next `orbit update` an activation longer than a paid bound is refused, and that a shorter `--days` or a renewed bound is the way through."
    check:
      command: "grep -q 'outlive' docs/ROUTER.md && test -f changelog.d/bf-mwso8qnfbkg2.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "lib/router/activation.mjs" }
    - { kind: path, ref: "lib/router/budget.mjs" }
    - { kind: path, ref: "lib/router/advice.mjs" }
    - { kind: path, ref: "ops/router.mjs" }
    - { kind: path, ref: "tests/helpers/practical-router.mjs" }
    - { kind: doc, ref: "docs/ROUTER.md" }
  outputs:
    - { kind: interface, ref: "activationPreview: a paid bound shorter than the activation is a blocker; preview.warnings lists a TypeSafe bound or G1 that lapses first", ac: [AC1, AC2] }
    - { kind: interface, ref: "orbit router activate [--check]: the blocker with the days that fit, and the warnings", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/ROUTER.md, practical unattended routing; the changelog fragment", ac: [AC3] }
  effects:
    writes: ["lib/router/activation.mjs", "ops/router.mjs", "tests/router-practical.test.mjs", "docs/ROUTER.md", "changelog.d/bf-mwso8qnfbkg2.md", "backlog/bf-mwso8qnfbkg2.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a206e8-df1d-72e2-ad9a-55d03b4b9309, usage: { input: 90864, cache_read: 1226240, output: 8551 }, context_pct: 37.2 }
route: { class: ops, detail: "Implementation closure is conditional on final-head ci-ok and merge. Operator follow-through: install an eligible tagged version containing this fix before 2026-11-30T20:46Z; batches/DRAIN-GRANT.md forbids this worker from running orbit update or changing the installed copy. T-MW8JQAKLWJ1P renewal remains independent and must not wait." }
---

`orbit router activate` accepts evidence that expires before the activation does, and nothing says so until a paid
launch fails. Found while renewing the activation on 2026-11-21 (T-MW8JQAKLWJ1P, "Renewal"), where the operator picked
`--days` by hand so that it ended before Reflection's free beta.

**Land and install this before 2026-11-30T20:46Z.** The current activation ends at 2026-11-30T20:46:31Z, and the next
renewal (around 2026-11-30, for up to 30 days) is the one this protects. `orbit update` moves a machine to a tagged
version, so leave time for a version after the merge. T-MW8JQAKLWJ1P does not depend on it: the renewal must not be
held up by this task.

## What is wrong

Verified on origin/main 520756af.

- `activationPreview` (lib/router/activation.mjs) computes the record's `expires_at` from `--days` (line 60) and tests
  each provider's bound only with `Date.parse(b.expires_at) > now` (line 88), and G1 only with
  `gateGaps(recorded, { now, ... })` (line 77). Neither is compared with the record's own expiry.
- Run while minting, in a scratch project with the fixture of tests/helpers/practical-router.mjs: every bound and every
  G1 expiring in one day, `days: 20`. The preview answered `ready: true`, no blockers, and a record expiring 19 days
  after its bounds.
- What happens then differs by which record lapses, and that is what decides blocker or warning:
  - **DeepSeek and Reflection bounds** are copied into the activation record (`bounds`, `record.bounds`), so renewing
    the settings file later does not help until the next activation. `profileReadiness` only asks that a bound exists,
    so selection still picks the paid profile, and `admitPaidLaunch` (lib/router/unattended.mjs:61) throws
    `router budget: paid-exposure-unbounded` (`reservePaid`, lib/router/budget.mjs). The launch fails outright.
  - **The TypeSafe bound** is copied too, but a lapsed one only makes the same reservation answer held, so
    `routingAdvice` returns no classification and the capable default is kept. Work goes on without Jev advice.
  - **G1** is read live at each launch (`activationGates`, "G1 is always read live"), so it can be recorded again during
    the activation. Lapsed, the launch runs the fixed configuration with `automatic-unavailable`.

## Two operator facts the message has to fit

- The built-in TypeSafe bound ends 2026-12-09T00:00:00Z (lib/router/advice.mjs), inside a 30-day activation made on
  2026-11-30. An operator TypeSafe bound may run at most 30 days from midnight UTC on the day it was checked, so a
  30-day activation made later that same day outlives even a bound renewed that day. A hard TypeSafe blocker would make
  `--days 30` impossible.
- `--days` takes a fraction (8.4 was used on 2026-11-22), so the longest fitting value can be named exactly.

## Root-cause hypothesis

The preview was written to prove that evidence is current at activation time, when an activation lasted seven days by
default; `--days` up to 30 came later and nothing compares the two expiries. Confirming evidence: the probe above.
It is refuted if some later step (writeActivation, or the launch) shortens the record to its bounds: none does.

## How

Follow templates/kinds/bugfix.md. Keep `activationPreview` pure over its inputs, and add a `warnings` list beside
`blockers`. Name the days that fit from the earliest paid-bound expiry, rounded down.

## Edge cases

- Two bounds too short: one blocker each, and the named `--days` fits both.
- A bound with under a few minutes left: the message says to renew it, not `--days 0`.
- `provider-free-allowance` (Reflection's beta) is a paid bound here: it is copied and refused the same way.
- fixtureActivation uses 2099 expiries, so no existing case changes.

## Tests that prove it

Both named cases in tests/router-practical.test.mjs, beside 'activation preview writes nothing and cannot invent G1 or
provider caps', using that file's own `gates`, `bounds`, `builds` and `settings` shapes with a temporary HOME.

## Agent decisions

Agent decision (2026-11-23, yolo): a DeepSeek or Reflection bound shorter than the activation is a blocker; a TypeSafe bound or G1 shorter than it is a warning. Why: a lapsed paid bound is frozen in the record and fails paid launches outright, while a lapsed TypeSafe bound only drops advice and G1 is read live and can be recorded again, and a hard TypeSafe blocker would forbid the 30-day renewal planned for 2026-11-30. Alternatives: block on all four (rejected: TypeSafe evidence can never cover 30 days from the moment of activation); warn on all four (rejected: a warning printed once does not stop the launches that then fail days later).

Related: T-MW8JQAKLWJ1P (the activation itself, best done after this), BF-MWQ40OX17C2N (done: the operator TypeSafe bound).

## Reproduction and localisation

Parent commit: 062ea757. Before changing runtime code,
`node --test --test-name-pattern 'an activation that outlives|a TypeSafe bound or G1' tests/router-practical.test.mjs`
failed both named cases: the one-day DeepSeek bound with `days: 20` returned `ready: true`, and `warnings` was undefined.
The hypothesis is confirmed at `lib/router/activation.mjs:60,77,88`: expiry is calculated independently, while G1
and bounds are checked only against `now`. `writeActivation` writes the record unchanged; `reservePaid`
(`lib/router/budget.mjs:43`) refuses a subsequently expired bound rather than shortening the activation.
A downstream clamp would refute the hypothesis; neither write nor launch supplies one.

## Fix and validation

The preview now compares current evidence with the requested activation expiry. Each short DeepSeek or Reflection
bound blocks, including free allowances. The shared suggested duration uses the earliest paid expiry; TypeSafe
and each harness's G1 instead produce warnings describing their fallback. The CLI emits warnings before writing.
No inputs are mutated and no preview writes were added. Regression and CLI tests use a temporary HOME, fixed
`now`, fixture gate/bound/build/settings shapes, and executable build stubs.

Agent decision (2026-11-23, yolo): round fitting days down to six decimal places and suppress the shorter-duration suggestion when less than five minutes remain. Why: the value fits both copied paid bounds, preserves useful fractional durations, and avoids a nearly immediate renewal. Alternatives: whole days (rejected: discards usable fractional lifetimes); always suggest the exact remaining fraction (rejected: a near-expired bound needs renewal rather than a fleeting activation).

Sibling search: inspected activation callers, paid admission, advice, gate evaluation, fallbacks and managed-child
registration/launch. Managed children inherit the activation expiry; launch-time checks intentionally require
current evidence. No additional sibling defect found. Lesson: none (the violated invariant is captured by tests).

Installation remains the operator's step after a tagged version includes this change, before
2026-11-30T20:46Z. The drain grant explicitly forbids `orbit update` and installed-copy changes. The existing
renewal T-MW8JQAKLWJ1P must not wait for this task or its release. Code closure is conditional on final-head CI.
