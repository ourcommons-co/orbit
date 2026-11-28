---
id: EN-MUW7DON3DVAS
title: Classify a routed task as product, ops or irreversible (backlog contract change)
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      A task file may carry `route: { class: product | ops | irreversible, detail: <why> }`. `backlog_cli.mjs route
      <id> <class> --detail "<why>"` sets it and, in the same locked write, sets `owner` to the operator and
      `stream` to `needs_operator`; `--undo` clears the field and leaves owner and stream as they are. Lint rejects
      a class outside the three values and an empty detail, and accepts a `needs_operator` row with no `route`
      (older tasks). `rowOf` passes `route` through (null when absent). tests/backlog-cli.test.mjs covers set, undo,
      both lint errors, the older-row case and the row shape.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      The BACKLOG view's "For me" lens groups irreversible routes first, then product routes, then every other
      needs_operator row, then ops routes, and the row's shown line carries `irreversible?`, `product?` or `ops?`
      before the title; a row with no `route` renders as it does today. tests/ops-backlog.test.mjs covers the
      grouping and the three markers over a fixture ledger.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/CONFIG.md's backlog CLI contract lists `route` as an optional row field (a CLI that gives none renders as
      before), its built-in backlog section documents the field and the `route` command, chain/briefs/AGENT.md
      section 3 step 2 routes with the command and says when a question is product (the answer changes what is
      built: a spec gap, a behaviour choice, a scope change; the yolo tags `premise` and `rule-clash`), when it is
      ops (the environment, tooling, CI, credentials, an outage; the yolo tag `access`) and when it is irreversible
      (a step that cannot be undone and is outside every grant; the yolo tag `irreversible`), so a headless yolo
      session that is refused a question routes with the matching class and the tag in `detail`; the yolo rules'
      asking rule (`yoloRules` in plugin/lib/autonomy.mjs) names the command for a project on the built-in backlog;
      backlog/README.md's command block shows the command. tests/batch-briefs.test.mjs pins the brief's wording and
      the briefs keep their yolo pointer line (tests/yolo-briefs.test.mjs).
    check: { command: "grep -q 'route' docs/CONFIG.md && grep -q 'backlog_cli.mjs route' chain/briefs/AGENT.md && grep -q 'route' backlog/README.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Schema-adjacent: this widens the backlog CLI contract in docs/CONFIG.md (one optional row field, `route`) and the
built-in backlog's task file format. Other projects' CLIs and adapters need no change: a row without the field is
treated as it is today. `unit-end.routed` in the run log stays a list of ids.

Why: the program layer (AR-MUW7E24G3OEG) escalates to the operator only product questions; everything else is
handled by the health playbook (NF-MUW7E4JRXVQT) or routed as ops work for the operator to clear when convenient.
Today a routed task is `owner: operator, stream: needs_operator` (chain/briefs/AGENT.md section 3 step 2) with no
way to tell a spec question ("which of the two behaviours?") from a tooling fault ("CI billing is off"). The class
makes the distinction data, so the BACKLOG "For me" lens, `/unblock` and the program's escalation rule can act on
it without reading prose. A route with no class is treated as product by readers (the safe side: it reaches the
operator).

Design choices to keep: one field, three values, set by one command that also does the owner and stream change so an
agent cannot half-route a task; the class is about who can answer, not about how hard it is (`unblock.kind` and
`unblock.effort` keep their meaning). The third class, irreversible, came from the planning session's research
(vendor guidance converges on gating by action class: reversibility and blast radius) and matches the yolo work
that landed on 2026-10-06: its ask guard allows a headless session no question at all and tells it to route with
the reason, and its four tags (access, irreversible, rule-clash, premise) map onto the three classes as the brief
says, so one vocabulary serves the yolo rules, the BACKLOG lens and the program's escalation rule.

Agent decision (2026-10-06, yolo): For me puts the existing decide group between product routes and the other needs_operator rows. Why: the criteria order irreversible, product, the other operator rows, then ops, and do not place decisions, which are product-like questions. Alternatives: decisions first, ahead of irreversible routes; or after ops routes.
