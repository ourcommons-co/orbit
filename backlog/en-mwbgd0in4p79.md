---
id: EN-MWBGD0IN4P79
title: Check a pull request body's design-map record before it is published
type: EN
status: DONE
owner: agent
stream: implement
kind: hook
points: 3
depends_on: [BF-MWBIW8OHJFBQ, T-MW2ALAIIIM2N]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "In a project that requires the record, the rule-bypass guard blocks `gh pr create` and `gh pr edit` whose body (`--body <text>`, `--body-file <file>` or `-F <file>`) fails the format-only design-map lint: exit 2, the linter's own errors, and the command that checks a body locally. The same commands with a passing body are allowed, and so is every one of them in a project that does not require the record. The test 'a pull request body with a failing design-map record is refused before it is published' in tests/rule-guard.test.mjs runs plugin/hooks/rule-bypass-guard.mjs as Claude Code runs it, on stdin JSON, for the blocked, the allowed and the not-required case."
    check:
      command: "grep -q 'a pull request body with a failing design-map record is refused before it is published' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: hook-test
    text: "A body the guard cannot read is allowed, never blocked: a command substitution or here-document as the body, `--fill`, `--body-file -`, a file that does not exist, a `gh pr edit` that changes no body, and malformed hook input. The test 'a pull request body the guard cannot read is allowed' in tests/rule-guard.test.mjs covers each."
    check:
      command: "grep -q 'a pull request body the guard cannot read is allowed' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    text: "The brief's record instructions (`consultationSteps` in lib/design-map-brief.mjs) tell the agent to write the body to a file, run `orbit design-map check-pr --body-file <file> --format-only` and publish with `--body-file` only once it passes, on `gh pr create` and on every later body edit. They also say that the section holds nothing but the `Domains`, `Queries` and verdict lines, with any remark under another heading, and the example shows `none found (<domain>)` beside `none found (project map)`. A case in tests/design-map-brief.test.mjs named 'the brief says to check the record before publishing the body' asserts each. This is what protects a Codex or Mirror session, which runs no plugin hook, and Codex wrote 18 of the 29 failing bodies sampled."
    check:
      command: "grep -q 'the brief says to check the record before publishing the body' tests/design-map-brief.test.mjs && node --test tests/design-map-brief.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC4
    done: true
    text: "docs/DESIGN-MAP.md says the guard checks the record before publication, how a project turns the requirement on, and that a refused body is fixed locally with no CI run; changelog.d/en-mwbgd0in4p79.md says what the next `orbit update` changes and how to opt out."
    check:
      command: "grep -qi 'before it is published' docs/DESIGN-MAP.md && test -f changelog.d/en-mwbgd0in4p79.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, the static-safety checks on the hook included; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: lib/design-map-pr.mjs }
    - { kind: path, ref: lib/design-map-brief.mjs }
    - { kind: path, ref: ops/design_map_check_pr.mjs }
  outputs:
    - { kind: interface, ref: "plugin/lib/rule-guard.mjs judge", ac: [AC1, AC2] }
    - { kind: interface, ref: "lib/design-map-brief.mjs consultationSteps", ac: [AC3] }
    - { kind: path, ref: docs/DESIGN-MAP.md, ac: [AC4] }
  effects:
    writes: [plugin/lib/rule-guard.mjs, lib/design-map-brief.mjs, tests/rule-guard.test.mjs, tests/design-map-brief.test.mjs, docs/DESIGN-MAP.md, changelog.d/en-mwbgd0in4p79.md]
    changes: [plugin-hook, chain-brief]
  capabilities:
    required: [node-tests, plugin-hooks]
    tier_hint: standard
  consequence: high
actuals: { model: claude-sonnet-5-5, harness: claude, cost_usd: 3.252796, session: 50d4aec2-2582-4e51-a4dc-55f89946b69f, usage: { input: 238, cache_creation: 193475, cache_read: 5356142, output: 28830 }, context_pct: 16 }
---

Catch a malformed `## Design map` record where it costs nothing, before the pull request body reaches GitHub, instead
of in CI where it costs a red run, a close-and-reopen or a new push, and one of the agent's two fix rounds.

## Why

docs/research/pr-pipeline-audit-2026-11.md, for pull requests opened 2026-10-26 to 2026-11-10:

- 162 of 234 failed pull-request runs ended in under three minutes; the failing job on those heads is `scope`
  (161 heads) and `design-map-pr` (37 heads), the two jobs that lint the record.
- 126 of the 482 merged by 2026-11-09 (26%) had only that kind of failure, and 128 pull requests were closed and
  reopened, which makes CI read the corrected body. In the three weeks before 2026-10-26, five were.
- 109 of the 242 pull request bodies that record a failed CI attempt name the record's format as the cause.
- A superseded failure of this kind then kept a green pull request (#1233) out of the landing queue on 2026-11-10
  (T-MWB6SYI2NK2T).

The check that would have caught each one already exists and runs offline:
`orbit design-map check-pr --body-file <file> --format-only` (ops/design_map_check_pr.mjs; docs/DESIGN-MAP.md shows
it). Nothing tells an agent to run it: `consultationSteps` in lib/design-map-brief.mjs gives the record's shape and
stops, chain/briefs/AGENT.md step 5 publishes with an inline `--body`, and the rule-bypass guard looks at
`gh pr merge` only (`judge` in plugin/lib/rule-guard.mjs).

## What to build

- **The guard.** In `judge`, a `gh pr create` or `gh pr edit` segment whose body the guard can read is linted with the
  same `lintDesignMapRecord` CI uses (lib/design-map-pr.mjs), so the guard and CI cannot disagree. The guard runs on
  every Bash call in every repository: lint only on those two subcommands, read nothing else, and allow whatever it
  cannot read.
- **Which projects.** CI lints the record only in a repository whose workflow asks for it, so the guard needs a
  signal that the project requires it. Decide the signal and record the decision: a key beside `designMap` in
  `.orbit/config.json`, off by default and on in Orbit's own config, keeps adopters unchanged until they choose it.
- **The brief.** One section of one brief per pull request (AGENTS.md, "Making a change"): change the record
  instructions in lib/design-map-brief.mjs here. Moving chain/briefs/AGENT.md step 5 from `--body` to `--body-file`
  is a second section; mint it as found work if the record instructions alone do not carry the rule.

## What this does not do

T-MW2ALAIIIM2N keeps the CI side: a fenced record named as fenced, and a corrected body that needs no new commit.
This task stops most bad bodies from being published; that one makes the rest cheap. BF-MWBIW8OHJFBQ makes the lint
accept the harmless shapes. The three share lib/design-map-pr.mjs, lib/design-map-brief.mjs and their tests, so they
land one after another: the lint, then T-MW2ALAIIIM2N, then this.

## Tests that prove it

- tests/rule-guard.test.mjs: plugin/hooks/rule-bypass-guard.mjs as a child process with the JSON Claude Code sends on
  stdin, asserting exit code and stderr for a blocked body, an allowed body, a project that does not require the
  record, and each unreadable form in AC2.
- tests/design-map-brief.test.mjs: the rendered record instructions name the check and `--body-file`.
- Fixture bodies, from the logs of 30 failed runs read on 2026-11-11 (BF-MWBIW8OHJFBQ holds the table of shapes):
  refused: the record inside a code fence under an unfenced heading (six runs, #1100 among them), a sentence of prose
  inside the section, a domain name or `none` where a code belongs (`- none: not applicable: <why>` was written into
  the audit's own body and caught by the local check), and a record with no verdict entries. Allowed: the four shapes
  BF-MWBIW8OHJFBQ makes the lint accept, which is why that task lands first.
- A body with no `## Design map` heading is an allowed case, not a refused one: CI passes it unless the body carries
  the study's arm B comment (docs/DESIGN-MAP.md, "C1"), and the guard mirrors CI. Refusing a missing section for
  routed work would be a new rule; this task does not add it.

## Sampled failures (2026-11-11)

- Every lint failure in the sample is one of two messages, and the guard prints the same ones, so it catches every
  shape seen. After BF-MWBIW8OHJFBQ each refused line also says why.
- By harness: Claude Code wrote 11 of the 29 failing bodies and Codex 18. The guard is the smaller half of this task;
  AC3, the brief, is the larger.
- Where the brief invited a shape: its `Queries: <project queries first; then domain queries, or not applicable>`
  line reads as a heading for a list (15 runs); the template is inside a `text` fence (6 runs; T-MW2ALAIIIM2N says in
  words to leave the fence out); `- <CODE>: not applicable: <why, one line>` stands next to "Record `not applicable`
  by default" (3 runs); the only `none found` example is for the project map (1 run). The brief never names
  `orbit design-map check-pr`, and neither does chain/briefs/AGENT.md.
- How the 29 recovered: 18 by close and reopen on the same head, 4 by close and reopen and then a new head, 7 by a
  new push, none by a re-run. Ten runs in the whole set were re-run and stayed red.

## Agent decisions

Agent decision (2026-11-11, yolo): mint the check before publishing as its own task beside T-MW2ALAIIIM2N. Why: that task is the CI side (two points, three criteria, a workflow change) and this is a plugin guard and a brief section, with different files, tests and consequence. Alternatives: widen T-MW2ALAIIIM2N to cover both (rejected: it would change a workflow, a guard and a brief in one pull request, which the one-brief-section rule and review both argue against); rely on the brief wording alone (rejected: the brief already shows the record's shape and 126 of 482 pull requests still failed on it, and Codex aside, a guard is what holds).

Agent decision (2026-11-11, yolo): this task waits for BF-MWBIW8OHJFBQ and T-MW2ALAIIIM2N, and its brief criterion grows to cover prose in the section and `none found (<domain>)`. Why: the sampled logs show the guard would refuse harmless bodies until the lint accepts them, all three tasks edit the same two modules and the same brief section, and the brief is the only part that reaches the harness that wrote most failing bodies. Alternatives: run the three in parallel (rejected: they write the same files, and two changes to one brief section at once cannot be told apart by `orbit chain briefs-report`); mint the extra brief wording as a fourth task (rejected: it is the same section and the same test as AC3).
