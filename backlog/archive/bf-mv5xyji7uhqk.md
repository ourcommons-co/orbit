---
id: BF-MV5XYJI7UHQK
title: program check reports a stage plan's surfaces grammar errors only once the plan is on the base branch
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "On a fixture program whose lane plan exists only in the working tree, with `scope.paths` entries `app/x/*.ts` and `**/**`: `orbit chain program check <file>` reports both `not a canonical surface` errors as well as the `not landed on <base>` error, and `program check --local <file>` reports only the two grammar errors; `orbit chain plan-check <plan>` on the same plan reports the same two grammar errors. Named tests 'check reads an unlanded plan from the working tree' in tests/program-check.test.mjs and 'scope.paths follow the surface grammar' in tests/plan-check.test.mjs, each run once against the parent commit to show it fails there."
    check:
      command: node --test tests/program-check.test.mjs tests/plan-check.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/PROGRAM.md's command table (section 13) names `--local` on `program check` and says what the default checks against the landed copy and what it checks from the working tree; chain/briefs/PROGRAM.md's landing step tells the planner to run `program check --local` before the pull request. tests/program-brief.test.mjs's length pin still holds."
    check:
      command: grep -q -- '--local' docs/PROGRAM.md && grep -q -- '--local' chain/briefs/PROGRAM.md
      expected_exit: 0
actuals: { run: 2026-10-15-1-accept-widen-0-1, unit: 2, model: gpt-6.1-sol, pr: 377, cycle_minutes: 40, ci_attempts: 1, first_pass: true }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
A stage plan whose `scope.paths` carried a `[param]` segment, and another with a `**/**` entry, passed
`orbit chain plan-check` and the planner's pull request, and only failed `program check` once the plan was on
the base branch: one extra pull-request cycle for each.

The code as it is. `checkProgramFile` (chain/program-check.mjs:221-225) reads the program file from the working
tree, and the lane `surfaces` grammar and the overlap test (:174-175) run from that text before anything lands.
Each lane's plan, though, is read through `readPlan`, whose default (:107) is `landedText` (:98-104): `git show
origin/<base>:<file>`, failing with `<file>: not landed on <base>` or `<file>: differs from <base>` when the
working tree copy differs. That failure is caught at :198 and recorded as the plan's one error, and everything
that needs the plan text is skipped: `checkPlanObject`, the `scope.paths` grammar and containment check
(:187-191), the task locations (:192-196), and so the dependency checks (:204-213) never see its tasks. The CLI
(:226-228) takes only `<file>` and `--json`; there is no `--local`. Only the dry run reads local plans
(chain/program.mjs:370, 399; docs/PROGRAM.md:1651-1653). Separately, chain/plan-check.mjs:230 requires each
`scope.paths` entry only to be a non-empty string (:363-364), so `orbit chain plan-check` accepts `[param]`,
`*`, `?` and `**/**`; only `program check` applies `surface()` (chain/program-check.mjs:47-53) to them, and only
once the plan is landed.

The brief and the docs ask for the opposite order: chain/briefs/PROGRAM.md:56-57 and docs/PROGRAM.md:988-990
say to land the program and its plans through one pull request "with `program check` and `plan-check` green",
which the default `readPlan` cannot give a plan that is new in that pull request. tests/program-check.test.mjs
injects `readPlan` (:24, :30), so the landed path is never exercised there, and no test covers an unlanded plan.

Expected: `program check` reports every grammar error before the plan lands. It reads a plan it cannot find on
the base branch from the working tree and still runs the grammar, containment, task and dependency checks on
it, reporting the `not landed` error beside them; `--local` reads every plan from the working tree and drops
the landed-ness error, for the pre-landing check the brief asks for. `plan-check` applies the same surface
grammar to `scope.paths`, so the planner's own check refuses what `program check` would. `init` and `rebase`
keep their landed readers (chain/program.mjs:143, 220).

Note for the test: EN-MV5XYKLJ9AE8 may make a bracketed segment legal, so plant the errors with `app/x/*.ts`
(a `*` not at the end) and `**/**`, which both tasks refuse.

Root-cause hypothesis (2026-10-16): the default reader's exception in
`chain/program-check.mjs` prevents all checks of an unlanded lane plan, while
`chain/plan-check.mjs` validates scope paths only as text. The new named regressions
must expose the missing grammar diagnostics and skipped containment/dependency checks
on parent 41abf12 before changing either checker.

Confirmed: `node --test --test-name-pattern='check reads an unlanded plan from the working tree|scope.paths follow the surface grammar|unlanded plans still get' tests/program-check.test.mjs tests/plan-check.test.mjs`
failed all three cases on 41abf12 with only the new tests present: the program reported
only `not landed`, and plan-check returned valid for both malformed paths. The same
command passes all three after the fix. The default reader now collects the landing
error and validates local text when no base copy is readable. Existing base copies
remain authoritative, with differences reported. The shared grammar validates each
scope path in plan-check, so both invalid entries are diagnosed together. Sibling
callers in `init` and `rebase` already supply strict readers; their tests retain that
behaviour. No further sibling defect was found.

Review also reproduced a missing working-tree copy hiding grammar errors in an
available landed plan. Its named regression failed with only ENOENT before the
reader caught that diagnostic and continued validating the landed copy; it now
passes. The independent review has no unresolved findings.

Agent decision (2026-10-16, yolo): move the shared surface parser into plan-check and re-export it from program-check. Why: plan validation needs the same grammar without a circular import or a new runtime module, and existing callers keep their imports. Alternatives: duplicate the grammar (rejected: the two validators could drift); introduce a separate runtime module (rejected: unnecessary module and inventory churn for this small shared parser).

Agent decision (2026-10-13, yolo): keep the landed copy as the default authority and add `--local`, rather than switching `check` to the working tree. Why: `init` and `rebase` snapshot what is landed, and a check that silently read an unlanded edit would let a planner init from text the base branch does not hold; `--local` is the brief's pre-landing step and easy to remove. Alternatives: working tree by default (rejected: `check` would pass a plan `init` then refuses); leave `check` as it is and fix only `plan-check` (rejected: containment in lane surfaces and task locations would still surface only after landing).
