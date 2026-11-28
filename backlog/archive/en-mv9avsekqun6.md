---
id: EN-MV9AVSEKQUN6
title: Base verdict treats a tip as green when it differs from a green merged pull request head only under backlog/, so a backlog-only merge no longer costs the next unit a full main CI wait
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - CH-MV9F0FMRN54S
blocked_reason: null
created: 2026-10-15
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: 'judge in chain/base-verdict.mjs returns green with via: "tree-backlog" only when every changed path between the merged PR head tree and tip tree lies under backlog/, current-tip backlog lint passes, and all required platform evidence for the otherwise unchanged code is proven. After CH-MV9F0FMRN54S, a Linux-only PR ci-ok is not complete evidence: combine valid Linux evidence with the required successful macOS evidence for that code; pending, red, missing or unreadable required macOS preserves the corresponding non-green verdict, including through lint-only ancestry. A non-backlog difference never qualifies. gather supplies the diff paths and tip lint result; detail identifies the evidence runs and path count. tests/base-verdict.test.mjs covers complete evidence, macOS pending/red/missing/unreadable, failed or unreadable tip lint, non-backlog differences, missing/red PR evidence, lint-only ancestor walks and the existing exact-tree rule with its platform safeguards. New cases fail before the change; legacy complete-matrix evidence remains reusable.'
    check:
      command: node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/BATCH.md and the base-verdict comment document tree-backlog for differences only under backlog/, require successful current-tip lint, and distinguish proven Linux PR evidence from required macOS evidence after the platform split. They must not claim a Linux-only PR tested every required platform. Explain the pending/red/unknown cases and complete-matrix legacy compatibility.
    check:
      command: grep -q 'tree-backlog' chain/base-verdict.mjs && grep -qi 'only under .backlog/' docs/BATCH.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Measured in program 2026-10-15-1's stage survive (2026-10-15). Before each unit, the agent brief's gate
(`orbit chain base-verdict`, chain/briefs/AGENT.md section 1) waits until `main`'s tip is green. When the tip is the
merge of the previous unit's pull request and its tree equals the pull request head's, the gate passes at once
(the `via: "tree"` rule, chain/base-verdict.mjs:68). When anything else landed on `main` while that pull request
waited, the trees differ and the gate waits for the tip's full push run, about 11 minutes here:

| Merge | Other merges while its PR was open | Tree equal to PR head | Next unit's wait |
|---|---|---|---|
| 9882802 (#354, unit 1) | #353 (AGENTS.md, one backlog file) | no | 11 min (04:40 → 04:51) |
| dbafd00 (#357, unit 2) | #355, #356 (backlog files only) | no | 11 min (05:26 → 05:37) |
| e8a3888 (#359, unit 3) | none | yes | none (unit 4 started 46 s after the merge) |

The dbafd00 wait was spent re-testing code the pull request head had already tested: the only difference was two
backlog task files from minting pull requests, which CI itself treats as lint-only (test.yml's scope job,
`grep -qv '^backlog/'`). Minting runs during a program (planner sessions, the operator's MINT, found-work pull
requests), so this recurs. The AGENTS.md case (9882802) is deliberately not covered: docs are read by tests
(tests/operator-docs.test.mjs and others), so a docs change must be tested.

The revised rule requires backlog lint to pass on the current tip before reusing code evidence. Lint failure or unreadability never grants green. The historical PR-head full-matrix rationale is superseded by the platform-aware criteria above: after the split, successful Linux PR evidence alone cannot replace required macOS proof.

Related: NF-MV6MG0V3W85G (handover once the pull request is queued) changes when the next unit starts relative to
the merge, but not this gate.

Agent decision (2026-10-15, yolo): limit the rule to differences under backlog/, the set CI already treats as lint-only. Why: it removes the measured repeat case with no new trust assumption, since CI makes the same call. Alternatives: also accept docs-only differences (rejected: tests read the docs, so a docs change can turn the suite red); drop the gate's wait whenever the merged pull request head was green (rejected: an unrelated code merge in between is exactly what the gate exists to catch).


Agent decision (2026-10-16): incorporate the Socrates design critique into the task itself: depend on the macOS split, require complete platform proof and current-tip lint, and correct the documentation criterion. Alternatives: keep the safeguards only in the delivery runbook (rejected: standalone Ops dispatch does not load it automatically); accept Linux-only PR green after the split (rejected: it bypasses required macOS evidence).

Agent decision (2026-10-16, yolo): Lint a disposable clone pinned to the current tip and retain the existing completed-run platform evidence rules. Why: dirty local files cannot certify a remote revision, and Linux-only PR evidence cannot replace macOS proof. Alternatives: lint the caller's working tree (rejected: it may differ from the tip); accept successful Linux PR evidence alone (rejected: it bypasses required macOS validation).
