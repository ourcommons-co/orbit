---
id: T-MW2B00DOWRNF
title: "Triage the D5 reviewer's 12 findings on merged code: which are real defects, which are over-strict"
kind: docs
status: TODO
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/router-d5-results.md gains a table of the 12 findings below, each classed by reading the code and contract as a real contract violation, a real defect the contract never promised, a test-coverage gap, or over-strict, with the over-rejection rate that leaves. Each real defect is minted as its own task, or named as already tracked. The verifier's failing tests are read, not trusted: a test that only restates the claim counts for nothing."
    check: { command: "s=$(sed -n '/^## Triage of the findings/,$p' docs/research/router-d5-results.md); for id in EN-MUXHG8MVXT5C EN-MVZTVY7P16U3 T-MVS12VPX6VIZ EN-MVUIVYPUX0R3 NF-MVK74O9GRDIT EN-MVZTVYHNURUE T-MUVZAARE8429 EN-MUYZUZPSEUV0 T-MVTDP8C3CBRK EN-MVNHYCNTKWAA EN-MV7QZUIXSKS1 NF-MUYXRBZOQL5H; do printf '%s\\n' \"$s\" | grep -q \"$id\" || exit 1; done; printf '%s\\n' \"$s\" | grep -qE '^Over-rejection rate after triage: '", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/research/router-d5-results.md }
    - { kind: doc, ref: docs/research/router-d5-protocol.md }
    - { kind: fixture, ref: "the private D5 run folder the protocol names: its reviews and label-error tests" }
  outputs:
    - { kind: doc, ref: docs/research/router-d5-results.md, ac: [AC1] }
  effects:
    writes: [docs/research/router-d5-results.md, "backlog/*.md"]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added, AC1's check tightened, and the points raised to 5: twelve
findings, each read against the code at its merge commit.

The operator's decision of 2026-11-05 (docs/plans/model-routing.md) says this task still triages the findings for
the real defects among them. All twelve source tasks are DONE, in the archive.

**The evidence is on one machine.** The reviewer's findings and the twelve label-error tests are in the private
run folder the protocol names, outside the repository, on the machine that ran D5. A worker elsewhere, or one
whose sandbox cannot read that folder, cannot do this: it should say so and route the task, not triage from the
public summary.

**Do not re-run the report command.** `docs/research/router-d5.mjs report` rewrites the whole results note, and
would erase a triage section added by hand. Add the section to the note directly.

AC1 passed on the phrase alone. It now requires a `## Triage of the findings` section that names all twelve
source tasks and carries a line starting `Over-rejection rate after triage:`. It fails today. Each real defect
becomes a minted task, hence `backlog/*.md` among the writes.

D5's reviewer rejected 12 of 24 "clean" merged changes, and a Codex verifier wrote a failing test for all 12. A
verifier that confirms everything proves little, so whether the reviewer finds real defects or over-rejects is still
open, and any later D5 run depends on the answer. One finding like these, in Router S9, was already confirmed by hand
(T-MW1WHC2F13X0). The private evidence is in `~/.orbit-router-d5/run/` (`reviews.jsonl`, `label-error-*.test.mjs`).

| Source task | Finding, in brief |
|---|---|
| EN-MUXHG8MVXT5C | The menu's last-action line fails for CLEAN UP, which runs in a child shell |
| EN-MVZTVY7P16U3 | A lock's effort is not compared with a running snapshot that omits effort |
| T-MVS12VPX6VIZ | A library found through the loader cache gets a grant that cannot make it findable |
| EN-MVUIVYPUX0R3 | OpenRouter "stays selectable", but neither dispatch path can select it |
| NF-MVK74O9GRDIT | No test exercises abort on the finish path |
| EN-MVZTVYHNURUE | Revalidation has no grant input, though the criterion names a revoked grant |
| T-MUVZAARE8429 | A hung worktree CLI, unlike a failing one, stops the background scan |
| EN-MUYZUZPSEUV0 | `pr-opened` is read only from live runs, so an ended run's open PR is not shown |
| T-MVTDP8C3CBRK | The fallback happens only when no pair scored, not after a wrong snapshot or 401 |
| EN-MVNHYCNTKWAA | `check-pr --task` computes the wrong domains for a task file with no `type:` |
| EN-MV7QZUIXSKS1 | The change also rewrites `render directives`, which no criterion authorises |
| NF-MUYXRBZOQL5H | The agent view stops nesting chain unit agents under their supervisor |

Tests that prove it: none beyond the check. This is a reading task. Read the code and contract at the merged commit, not
the current main.
