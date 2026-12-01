---
id: T-MW2B00DOWRNF
title: "Triage the D5 reviewer's 12 findings on merged code: which are real defects, which are over-strict"
kind: docs
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/router-d5-results.md gains a table of the 12 findings below, each classed by reading the code and contract as a real contract violation, a real defect the contract never promised, a test-coverage gap, or over-strict, with the over-rejection rate that leaves. Each real defect is minted as its own task, or named as already tracked. The verifier's failing tests are read, not trusted: a test that only restates the claim counts for nothing. Review item: the substance is reviewed in the pull request, not proven by the check; its matches establish only the section, source-task names and rate line."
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23194-5daa-7203-9926-e7bc0835765b, usage: { input: 187792, cache_read: 5342464, output: 28451 }, context_pct: 46.6 }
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

## Agent decisions

Agent decision (2026-12-01, yolo): read the hash-verified frozen packet exports for the original merge SHAs. Why: the private manifest and all twelve packet hashes match, while the historical merge objects are absent from the current repository and origin. Alternatives: triage current main (rejected: it includes later repairs and removals); route solely for missing Git objects (rejected: the complete frozen merged-code exports are readable and authenticated by the recorded manifest).

Agent decision (2026-12-01, yolo): preserve the original D5 fail and report product-level and revised-clean denominators separately. Why: the renderer packet omits the accepted renderer contract, and several verifier tests prove different claims from the named findings. Alternatives: count every red test as confirmation (rejected: changed behavior or a different defect does not establish the cited violation); rerun report and replace the frozen score (rejected: the task forbids report and the historical outcome must remain reproducible).

Agent decision (2026-12-01, yolo): mint twelve scoped implementation follow-ups and five historical disposition records, closing four retired records WONTFIX and the already-bounded query record DONE conditional on CI. Why: every established defect remains tracked without reviving retired design-map, Jev, Program or Memory Inbox code. Alternatives: leave retired repairs dispatchable (rejected: their runtime and test entry points were deliberately removed); omit records for historical defects (rejected: AC1 requires an explicit tracking disposition).

## Local review evidence

The private manifest SHA-256 matches dde4f1ee62d4876f8c475cdddc2af7bab0ae495bf9f0980b1dea5b4745661089;
all twelve correct-packet hashes match their entries. Read the original reviews, contracts, merged-code exports,
diffs and all twelve verifier files. The results note distinguishes nine primary contract violations, one unpromised
liveness defect, one coverage gap and one packet-context over-rejection. Independent verifier defects keep eleven
of the twelve artifact rejections justified. No model was called and no original evidence was rewritten.

Found work and its exact IDs are linked in docs/research/router-d5-results.md. Current runtime code is unchanged.
Local suite-green remains unset; proposed closure is conditional on final-head ci-ok and merge.

Validation: the exact AC1 command passes. All 101 targeted tests passed across backlog lint, the generality scan,
operator documentation and operator help. The research note's local links and current follow-up write targets were
checked separately; the five closed historical records' source-paired checks pass. Whole-backlog lint passes for
1,340 task files. The active follow-ups' named regression checks intentionally remain unmet until their repairs.
