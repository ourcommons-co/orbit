---
id: EN-MUW22U59ZHC1
title: Retrofit an existing task to its kind template
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      `backlog_cli.mjs kind <id> <kind>` sets `kind:` on an open task and, for each tag the kind requires that no
      criterion covers yet, appends a criterion `{ id: AC<n>, covers: <tag>, text, check: { command: <check_hint>,
      expected_exit: 0 } }` taken from templates/kinds/<kind>.md, numbering on from the task's last AC. A criterion
      already covering a tag is left as it is; an unknown kind or a closed task is refused with a non-zero exit and
      the file unchanged. Tests over a fixture backlog prove each case, including that the task lints clean after.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC2
    covers: behaviour-test
    text: >-
      `backlog_cli.mjs kind --untagged [--json]` lists every open task that fails the kind lint (no kind, or a
      required tag uncovered), with what it misses, and exits 0 whether or not any are listed; a test proves it over a
      fixture with one tagged and two untagged tasks.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC3
    covers: behaviour-test
    text: >-
      Lint's two kind refusals ("kind: required ..." and "no criterion with a check covers ...") end by naming the
      command that fixes them (`backlog_cli.mjs kind <id> <kind>`); a test matches the hint in lint's output.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC4
    covers: docs-updated
    text: >-
      backlog/README.md's command block and docs/TEMPLATES.md ("How it is enforced") describe `kind <id> <kind>` and
      `kind --untagged`, and say an appended criterion's text and check are the template's defaults, to be sharpened
      by hand.
    check: { command: "grep -q 'kind --untagged' docs/TEMPLATES.md && grep -q 'kind <id>' backlog/README.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Found by the backlog-review batch run (unit 4, 2026-10-06). Since #30, lint refuses an open task with criteria that
names no `kind`, or whose criteria leave one of the kind's required tags uncovered. Any task written before that:
one minted by an installed copy that has not run `orbit update` yet, one on a mint branch that has not landed, or one
in a project's own backlog, fails lint, and `npm test` with it, until someone tags it by hand. Unit 4 did that by hand
for Orbit's own five open tasks.

Give the backlog CLI the step instead: set the kind and append the template's required criteria that are missing,
so the task lints clean at once and a person or agent only sharpens the appended text. The task needs no change to
lint's rules. EN-MUW22U84KBL5 uses `kind --untagged` to warn projects on `orbit update`.
