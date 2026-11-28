---
id: BF-MV8SEEILENRK
title: "Closing a task never breaks a docs link to it: the docs link check follows backlog/<id>.md into backlog/archive/"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/operator-docs.test.mjs's link check follows a link to backlog/<id>.md into backlog/archive/<id>.md when the task has been closed, so archiving a task does not break documents that cite it; a link to a task that exists in neither place still fails. The check failed on the parent against main's docs (docs/research/design-map-faithfulness.md cites two tasks #345 archived) and passes here without editing that report, whose baseline section RS-MV85NF5KKJWY pins by hash."
    check:
      command: node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

Found on 2026-10-15. A backlog-only pull request (#345) archived BF-MV83LRVTYSFQ and T-MV8A7KLIXIKK while docs/research/design-map-faithfulness.md linked to them at backlog/<id>.md. Backlog-only CI runs the backlog lint and the generality scan (#341), not tests/operator-docs.test.mjs, so it merged green and main's docs link check failed, turning the next unrelated full-CI pull request red until the links were repointed at backlog/archive/. Closing a task is the commonest backlog-only change, so this will recur.

Root cause: the backlog-only path skips every check that reads documents, though closing a task changes paths documents link to.

Agent decision (2026-10-15, yolo): make the link check follow a closed task into the archive. Why: closing a task is the commonest backlog-only change and should never break a citation; rewriting the citing document is not always allowed (the faithfulness report's baseline section is pinned by hash). Alternatives: run the link check on the backlog-only path (rejected: it would turn a task close red without saying how to fix it, and editing a pinned report is not a fix); have `backlog_cli done` rewrite links (rejected: the CLI would edit documents it does not own).