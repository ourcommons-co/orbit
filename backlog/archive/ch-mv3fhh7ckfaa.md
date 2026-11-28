---
id: CH-MV3FHH7CKFAA
title: Point DO-MUXJEOBM19FY's archived checks at docs/voyager
type: CH
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every check command in backlog/archive/do-muxjeobm19fy.md names docs/voyager/, not docs/folio/, and each of its checks exits as its expected_exit says when run from the repository root on main."
    check:
      command: "! grep -q 'docs/folio' backlog/archive/do-muxjeobm19fy.md && grep -q 'docs/voyager/DESIGN.md' backlog/archive/do-muxjeobm19fy.md && test -f docs/voyager/DESIGN.md && test -f docs/voyager/contracts.schema.json && test -f docs/voyager/examples.json"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included, and `ops/backlog_cli.mjs lint` accepts the edited archive file."
    check:
      command: "npm test"
      expected_exit: 0
---

DO-MUXJEOBM19FY (DONE, archived) wrote the Voyager design under docs/folio/. The folder was later renamed to
docs/voyager/ (tests/voyager-design.test.mjs reads it there), but the archived task's check commands still grep
docs/folio/DESIGN.md, docs/folio/contracts.schema.json and docs/folio/examples.json, so every one of them now fails.
Rewrite the paths, run each check once, and change nothing else in the file (its done marks and text stay).

Agent decision (2026-10-11, yolo): took the route's option (a) and rewrote docs/folio to docs/voyager in the
prose of the archive file too (lines 18, 40, 41), keeping AC1 as written; its done marks and every other word stay.
Why: those prose paths are as stale as the check commands, and AC1's whole-file grep needs them gone.
Alternatives: (b) narrow AC1 to the check commands and keep the stale prose.

Source: found work 2 of the 2026-10-10 triage brainstorm (originally batches/research-reports/CURSOR.md:18).
Verified still true on main at 3a997f8: `ls docs/folio` fails, and the archive file names it on lines 18-89.
