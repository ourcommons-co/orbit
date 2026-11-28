---
id: T-MUV5KYG5H3L3
title: Map blockers by impact and unblock effort
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      A pure module, ops/backlog_map.mjs, takes backlog CLI list rows and returns every open task that other open
      tasks wait on, each with kind (decision, signoff, pick_option, build, external), effort (easy or hard), where
      both came from (field or inferred), impact (the summed points of every open task waiting on it, directly or
      transitively, an unpointed task counting 1), major (impact at or above an exported threshold, 5) and its
      waiters as a tree. Rows come ordered major-easy, major-hard, minor-easy, minor-hard, then by impact. Its
      tests, in tests/backlog-map.test.mjs, cover each kind, both effort sources, transitive impact and the ordering.
    check: { command: node --test tests/backlog-map.test.mjs, expected_exit: 0 }
  - id: AC2
    text: >-
      A task may carry an optional `unblock: { kind, effort }` field. rowOf passes it through, and lint rejects an
      unknown kind or effort. When the field is absent, both are inferred: stream resolve_intent or a title starting
      "Decide" gives decision/hard; owner the operator gives signoff/easy; status BLOCKED with no unmet dependency
      gives external/hard; otherwise build, easy at 2 points or fewer and hard above. tests/backlog-cli.test.mjs
      covers the field, its lint errors and each inference.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      `backlog_cli.mjs map` prints a plaintext map: a heading per quadrant (major/minor x easy/hard) and, under each
      blocker, its id, kind, effort, impact and title, with its waiters indented beneath it as a tree. `map --json`
      gives the module's rows as { ok, data }. The file header and docs/CONFIG.md ("The built-in backlog", and the
      contract's optional `unblock` row field) describe it. It runs in well under a second on a 200-task fixture.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      The BACKLOG view gets a sixth lens, "map", which comes after blocked. It is built in backlog_view.mjs from the
      `list --json` rows the view already reads, with no new CLI query, so a project whose own backlog CLI has no
      `map` command still gets the lens. Each row shows a quadrant tag (e.g. 🔥 major·easy), the kind, the impact and
      the title, in the module's order, and the tab cycle and counts include the lens. docs/OPS-MENU.md says "six
      lenses" and has a table row for it. tests/ops-backlog.test.mjs covers the lens.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC5
    text: >-
      The mint brief (ops/backlog_mint_brief.mjs) asks the minting session to set `unblock` when the task is one others
      will wait on, and its tests still pass. The full suite passes, including scan.test.mjs (nothing project-specific
      added).
    check: { command: npm test, expected_exit: 0 }
---

The backlog knows which tasks wait on which (`blockers`, `unblockers`), but not which blocker to clear first. Wanted:
an accurate, fast, plaintext dependency map that ranks upstream blockers along two axes. **Impact if unblocked** is the
downstream points freed, split into major and minor. **Ease of unblocking** is easy or hard. Each blocker is also
categorised by the nature of the blocker: a spec decision, the operator's sign-off or final review, a pick from
recommended options, build work, or something external. Clearing major-easy blockers first frees the most work for
the least effort.

Category and effort come from an optional `unblock` front-matter field. When the field is absent, Orbit infers them
from stream, owner, status and points, so existing tasks and other projects' backlog CLIs work unchanged. The ranking
lives in one pure module (ops/backlog_map.mjs) that both the new `backlog_cli.mjs map` command and a new BACKLOG
"map" lens use. The lens derives from `list --json` rows, so it adds nothing to the backlog CLI contract.

Out of scope: a graphical render (archify, HTML). The operator chose plaintext; a visual layer can be a later task
on top of `map --json`.
