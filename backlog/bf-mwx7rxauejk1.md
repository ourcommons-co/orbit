---
id: BF-MWX7RXAUEJK1
title: "Router: strip control characters and bound every task string the route input carries, and name the refused field"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported, at the characterization: `characterizeWork` (lib/router/characterization.mjs) returns a `work` that `plainData` (lib/durable-plan.mjs) accepts for each of these task shapes, where today every one is refused with `text contains control sequences or exceeds 4096 characters`: a tab in the summary; a tab in a criterion's check command; a criterion text of 599 characters followed by an emoji (a slice at 600 leaves a lone surrogate); a summary of 4095 characters followed by an emoji (the same at 4096); and a spec.effects.writes entry of 4200 characters. Control characters other than newline become a space (or are removed), slices never split a surrogate pair, and each scope entry and the scope list are bounded. A named test in tests/router-practical.test.mjs, 'characterizeWork bounds every string it passes to the route input', holds the five shapes."
    check:
      command: "node --input-type=module -e \"import { characterizeWork } from './lib/router/characterization.mjs'; import { plainData } from './lib/durable-plan.mjs'; const ac = (text, command) => [{ id: 'AC1', text, check: { command, expected_exit: 0 } }]; const base = { summary: 'ok', acceptance_criteria: ac('x', 'true'), spec: { effects: { writes: ['lib/a.mjs'] } } }; const shapes = [{ ...base, summary: 'a' + String.fromCharCode(9) + 'b' }, { ...base, acceptance_criteria: ac('x', 'printf a' + String.fromCharCode(9) + 'b') }, { ...base, acceptance_criteria: ac('a'.repeat(599) + String.fromCodePoint(0x1F600), 'true') }, { ...base, summary: 'a'.repeat(4095) + String.fromCodePoint(0x1F600) }, { ...base, spec: { effects: { writes: ['p/'.repeat(2100)] } } }]; let bad = 0; for (const task of shapes) { try { plainData({ work: characterizeWork({ task, requires: { permissions: ['workspace-write'] }, context: { gitWorktree: true } }) }); } catch (e) { bad++; console.error(e.message); } } process.exit(bad ? 1 : 0);\" && grep -q 'characterizeWork bounds every string it passes to the route input' tests/router-practical.test.mjs && node --test --test-name-pattern='bounds every string it passes' tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "End to end, with a task shaped like BF-MWLPSYELY0DZ (an 8287-character summary, nine criteria of up to 841 characters, one criterion text carrying a literal tab as that task's AC1 did before bfad2aa5, an emoji straddling the 4096 boundary, and a spec with effects.writes), `orbit router request <id> --dispatch ... --boundary headless --tool shell --permission workspace-write` under router.policy writes its input file and exits 0, and `orbit plan route` on that input returns a decision (outcome selected). The named test 'router request: a task shaped like BF-MWLPSYELY0DZ still yields a decision' sits beside 'a task summary over 4096 characters still yields a decision' in tests/router-request.test.mjs, using the same practicalFixture and stub backlog."
    check:
      command: "grep -q 'a task shaped like BF-MWLPSYELY0DZ still yields a decision' tests/router-request.test.mjs && node --test --test-name-pattern='shaped like BF-MWLPSYELY0DZ' tests/router-request.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "When `plainData` still refuses a string, its error names where: the JSON path of the offending value (for example `request.work.scope.value[0]`) and which limit it broke (control character or length), so a launch record's `no-decision` detail says which field was too long instead of only `text contains control sequences or exceeds 4096 characters`. Free text the request gathers outside the task (each `sources.<name>.detail` error message, `sources.ledger.skipped`, and `request.advice` reason strings in ops/router.mjs and lib/router/practical.mjs) is bounded with the same rule before `plainData(file)` runs."
    check:
      command: "node --input-type=module -e \"import { plainData } from './lib/durable-plan.mjs'; try { plainData({ request: { work: { scope: { value: ['a' + String.fromCharCode(9) + 'b'] } } } }); process.exit(1); } catch (e) { process.exit(/request\\.work\\.scope\\.value\\[0\\]/.test(e.message) ? 0 : 1); }\" && grep -q 'a refused route input string names its field' tests/router-request.test.mjs && node --test --test-name-pattern='names its field' tests/router-request.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/characterization.mjs }
    - { kind: path, ref: lib/durable-plan.mjs }
    - { kind: path, ref: ops/router.mjs }
    - { kind: path, ref: lib/router/practical.mjs }
    - { kind: path, ref: tests/router-request.test.mjs }
    - { kind: path, ref: tests/router-practical.test.mjs }
  outputs:
    - { kind: interface, ref: "characterizeWork: every string in work is plainData-safe", ac: [AC1] }
    - { kind: interface, ref: "orbit router request: a large task with a tab and an emoji yields a decision", ac: [AC2] }
    - { kind: interface, ref: "plainData: a refusal names the JSON path and the limit", ac: [AC3] }
  effects:
    writes: [lib/router/characterization.mjs, lib/durable-plan.mjs, ops/router.mjs, lib/router/practical.mjs, tests/router-request.test.mjs, tests/router-practical.test.mjs, tests/router-dispatch-choice.test.mjs, tests/fixtures/review-coverage-extra/router.json, changelog.d/bf-mwx7rxauejk1.md, backlog/bf-mwx7rxauejk1.md, backlog/bf-mwx8kgjicqju.md]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a216c3-924e-7760-8801-3948e2b544d1, usage: { input: 101880, cache_read: 1667840, output: 11531 }, context_pct: 42.6 }
---

A task still silently gets no Router decision when any string the route input carries breaks `plainData`'s text rule
(lib/durable-plan.mjs:34: at most 4096 characters, and no C0/C1 control character other than newline, no bidi
override, no lone surrogate). T-MWKFJK3FB731 bounded the summary's length only. The characterization still passes
tabs and other control characters through, can cut a surrogate pair in half when it slices, and does not bound
spec.effects.writes entries; free text from the request's own sources is not bounded either; and the refusal names no
field, so a launch record cannot say what was wrong. Make every string the request passes to plainData safe, and make
a refusal name its field.

## Evidence and scope

Found work from drain EN-MWSZHBCBGL0T (`.orbit/drain/en-mwszhbcbgl0t/REPORT.md`, "Found work"). The headless launch of
BF-MWLPSYELY0DZ on 2026-11-24 (run bf-mwlpsyely0dz-20261124T021139Z-f364) is recorded in the dev copy's
`.orbit/router/launches.jsonl` (line 409) as `outcome: kept-default`, `reasons: [no-decision]`, detail
`router request: orbit router: text contains control sequences or exceeds 4096 characters`; it ran on the fixed
codex default. It is the only such record after tag 2026.11.21-1 (fix 0b168dcd); fifteen earlier ones (2026-11-17 to
2026-11-21) predate that fix.

Verified on origin/main (5f6dccb1):

- lib/router/characterization.mjs:25 slices the summary to 4096 UTF-16 units; :26-27 slice criterion id to 80, text to
  600 and check command to 500. None removes control characters, and each slice can leave a lone surrogate. `scope`
  (:15, from spec.effects.writes or context.scope) passes each string through unbounded.
- ops/router.mjs:249 runs `plainData(file)` on the whole input, so any of these refuses the request. Other strings in
  that input not bounded at their source: `sources.<name>.detail` (reader error messages, router.mjs routeInput and
  readHolds' `batch runs: ...`), `sources.ledger.skipped` (router.mjs:239) and `request.advice` (practical.mjs:31).
- plainData's message (durable-plan.mjs:34) names no path.
- Reproduced with characterizeWork plus plainData: a tab in the summary, a tab in a check command, an emoji at
  character 600 of a criterion, an emoji at character 4096 of the summary, and a 4200-character effects.writes
  entry are each refused with that message (the AC1 command).

Not reproduced: the exact field that failed at 02:11Z on 2026-11-24. `orbit router request BF-MWLPSYELY0DZ --role
implement --ledger-cached --boundary headless --tool read --tool shell --tool edit --permission workspace-write
--harness codex` succeeds on origin/main today, and the task file as it was on main at the launch (939e7a85, which
the run's branch is built on) characterizes cleanly: its 8287-character summary slices to 4096 and it has no tab or
non-BMP character. The task's AC1 text carried a literal tab (a `\t` in a double-quoted YAML string, character 446)
until bfad2aa5 (PR #1507, merged 2026-11-24 00:07Z, two hours before the launch); whether the launch read a checkout
without that change, or failed on a volatile source string (a reader error, ledger skips or advice), is unverified.
AC3 makes the next refusal say which.

## How and tests that prove it

Follow the bugfix kind. Write the named tests first and run them against the parent: the five-shape table in
tests/router-practical.test.mjs (characterizeWork then plainData), the BF-MWLPSYELY0DZ-shaped child-process case in
tests/router-request.test.mjs (copy the 'summary over 4096' case's fixture: stub backlog `show` row, plan create,
dispatch file, router request, plan route), and a refusal-names-its-field case. Then add one helper in
characterization.mjs (or durable-plan.mjs, beside LIMITS) that replaces disallowed characters and slices by code
point within a limit, use it for every string `work` carries (summary, criterion id/text/command, scope entries, with
a cap on the scope list), apply it to the request's source details, skipped list and advice reasons in ops/router.mjs
and practical.mjs, and give plainData's walk a path for its error. Search other producers of strings into a route
input (the child boundary's `childRouteInput`, dispatch fields) and list any unbounded sibling as found work.

## Agent decisions

Agent decision (2026-11-26, yolo): ask for sanitizing at the request's sources and a field-naming refusal, and keep plainData's character and length rule as it is. Why: plainData is the durable-plan bound for every record, and loosening it weakens all of them, while the characterization is the one place that copies free task text into a route input. Alternatives: let plainData accept tabs (rejected: weakens the bound for every durable record, and does not cover lone surrogates or long scope entries); have backlog lint refuse task text with tabs or long writes entries (rejected: tasks may legitimately carry them, and source strings outside the task would still refuse the request).

Agent decision (2026-11-26, yolo): record the 2026-11-24 field as not reproduced rather than name one. Why: the request succeeds today and the launch-time task file characterizes cleanly; the defects that do reproduce on main are enough to state the fix and its checks. Alternatives: name the AC1 tab as the cause (rejected: the tab fix was on main two hours before the launch, so that is unproven); drop the task as not reproducible (rejected: five task shapes still lose their decision on current main).

## Reproduction and root-cause hypothesis

Before runtime changes, `node --test --test-name-pattern='bounds every string it passes|shaped like BF-MWLPSYELY0DZ|names its field' tests/router-practical.test.mjs tests/router-request.test.mjs` fails: all five characterization shapes are refused, the shaped request exits 1, and all four refusal cases lack a field path.

Hypothesis: characterization copies free text with UTF-16 slices and no character normalization (lib/router/characterization.mjs:15,25-27), while ops/router.mjs:249 validates the entire handoff under plainData's stricter unchanged text contract (lib/durable-plan.mjs:34). Source errors, ledger skips and advice reasons have the same mismatch. Replacing forbidden characters and truncating only between code points at those producers should make the regression pass; a continued rejection of those fields would refute this. The validator needs a path carried through its walk to identify remaining invalid fields. The exact field in the historical launch remains unverified.

## Fix and validation

The hypothesis is confirmed: the unchanged runtime at ba0d48fa27aae554bd199d1f66a2a4eef1f95301 failed all 12 regression assertions/subtests; after producer normalization and path-aware validation all 12 pass. The shared boundedText helper lives beside LIMITS and uses the validator's unchanged character rule. It replaces forbidden code points with spaces and stops before a code point would exceed the UTF-16-unit cap. Scope has at most 32 entries of 1024 units; skipped ledger diagnostics have at most 32 entries (run 256, why 1024). The runtime classifier still reads the original permission requirements; only its copied context text is normalized.

Additional tests cover C0/C1/bidi/lone surrogates, preserved newlines and whole emoji, criterion ID/command boundaries, scope list bounds, unread ledger errors, cached skipped-run details and advice reasons. Updated the chooser/launch refusal parity fixture to use an overlong owner, since long scope is now supported.

Agent decision (2026-11-26, yolo): cap scope at 32 entries of 1024 UTF-16 units and skipped ledger diagnostics at 32 entries, sharing the durable text helper across free-text producers. Why: this reserves room in the 256 KiB route input for grants and roster while keeping valid Unicode intact. Alternatives: use 4096 units for every scope entry (rejected: a modest list can exhaust the whole input); normalize the whole route input recursively (rejected: would silently alter authority-bearing references and identities).

## Found work

BF-MWX8KGJICQJU — Router: validate child and dispatch metadata before the durable handoff. Reproduced a child requirements_ref containing a tab and a 4200-character probe build that childRouteInput passes through but plainData refuses. Also identified dispatch reason/references and copied request identity fields as unbounded siblings. They stay exact and subject to named-field refusal in this change.

Lesson: none. The violated invariant is covered by regressions.

The affected-test run identified the two new durable-plan imports missing from the review-coverage inventory; added both Router regression files to that mapping.
