---
id: EN-MVRUA1RRAF8T
title: BACKLOG's Ready lens tags a row ops/readiness.mjs finds not ready as draft, with its reason codes
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "In BACKLOG's Ready lens, a row that ops/readiness.mjs's readiness(row) finds not ready shows a `draft (<codes>)` tag before its title, naming each reason code once (for example `draft (no_criteria)`, `draft (uncovered, exit_invalid)`); a ready row shows no tag, and the lens's membership is unchanged. The tag is built by a pure function in an ops/ module, tested over fixture rows in tests/ops-backlog.test.mjs."
    check:
      command: "grep -q 'draft (' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's BACKLOG section says the Ready lens tags a row that is not ready `draft (<codes>)`, and its \"Behaviour the tests pin\" list names the new test."
    check:
      command: "grep -q 'draft (' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, zsh -n on any changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
---

BACKLOG's Ready lens lists rows free to hand out (ops/hand_out.mjs: TODO, every dependency DONE, owner agent or
either, nothing holding them). NF-MV3FHHK85F9K gave every dispatch path one readiness verdict (ops/readiness.mjs
`readiness(row)`: no_criteria, uncovered, check_blank, exit_invalid, template_default, kind_missing, ...), and the
BATCH judge drops rows that are not ready (chain/ready.mjs). The Ready lens never shows that verdict, so a row a
dispatch will refuse looks as ready as one it will take. NF-MV3FHHK85F9K left the lens tag out of scope.

Tag such a row `draft (<codes>)` in the Ready lens, from readiness(row), without moving it out of the lens: the
operator sees it is free to hand out but needs its criteria finished first. The view writes nothing.

Found in program 2026-10-08-1 (log line 120), from docs/research/task-dispatch-readiness.md's readiness follow-ups.

Operator decision (2026-10-28): mint as a 1-point ops-view task.

Agent decision (2026-10-29, yolo): tag Ready rows only on Orbit's built-in backlog (lib/builtin-backlog.mjs), and none for a row whose readiness is unknown (no acceptance_criteria field). Why: chain/ready.mjs drops only built-in rows on this verdict and warns readiness-unknown for the rest, so a tag elsewhere would mark rows no dispatch refuses. Alternatives: tag every backlog's rows (rejected: a project CLI's rows with criteria but no Orbit kind would all read as drafts, kind_missing); tag an unknown row with readiness_unknown (rejected: every row of a CLI that lists no criteria would read as a draft).

## Tests that prove it

- tests/ops-backlog.test.mjs: fixture rows with no criteria, an uncovered required tag and an invalid expected_exit
  each show their `draft (...)` tag in the Ready lens; a fully specified row shows none; ANSI stripped before
  matching; lens membership unchanged.
- The existing "view writes nothing" case still passes.
