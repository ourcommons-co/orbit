---
id: RS-MW1GTU568YK7
title: "Specify approved concurrent Seedling splits without recursive spawning"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/seedling-splits.md specifies a flat, operator-approved concurrent-session contract. Before launch the parent shows child names, scope/non-goals, shared decisions, expected outputs and the exact requested concurrency. Approval covers only that version/set; cancellation launches nothing; changed scope/count or a child requesting descendants requires a new parent proposal and explicit approval. Points or a generic yolo grant do not authorize recursive splits. Distinguish operator-visible Seedling sessions from internal research subagents."
    check:
      command: "f=docs/research/seedling-splits.md; t=tests/seedling-split-contract.test.mjs; test -f $f && grep -q 'a child-of-child request needs a new parent proposal' $t && node --test $t"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "Review item: choose a compatible host launch/approval boundary, stable parent/child identities, immutable approved context plus explicit amendments, note/worktree ownership, concurrency/headroom behavior, serialized operator questions, partial failure/resume and reconciliation/deduplication ownership. Preserve read-only brainstorm and credential boundaries; child self-authored approval must not launch work. Propose display-name updates without changing provenance identity. Include a state/transition table tested against stale approvals, replay/duplicate launch, crash, declined child, child-of-child, overlapping results and unavailable provider."
    check:
      command: "f=docs/research/seedling-splits.md; t=tests/seedling-split-contract.test.mjs; grep -q '^## States and transitions' $f && grep -q 'a stale approval launches nothing' $t && grep -q 'a replayed approval launches once' $t && node --test $t"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    text: "Review item: compare the existing host Seedling launcher and supported session/provider primitives, identify reusable parts and any missing capability, then mint the bounded implementation tasks with concrete contract checks and dependencies in this PR. Report task IDs and verify their files exist. Code-shaped proposals are labelled proposed; no real child sessions, new dispatches, live provider calls, sandbox widening or runtime orchestration are executed in this research task."
    check:
      command: "ids=$(awk '/^## Implementation tasks/{on=1;next} /^## /{on=0} on' docs/research/seedling-splits.md | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | sort -u); test -n \"$ids\" && for i in $ids; do test -f \"backlog/$(echo $i | tr 'A-Z' 'a-z').md\" || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the required ci-ok whole-suite checks, including privacy scan and operator documentation tests. Record CI run id, head SHA and result in the PR body; leave local suite-green unset until that evidence exists. Follow repository affected-test and shell syntax checks; unit agents do not run npm test locally."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/brainstorm_brief.mjs }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
    - { kind: doc, ref: backlog/en-mw1gtt08voev.md }
  outputs:
    - { kind: doc, ref: docs/research/seedling-splits.md, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/seedling-split-contract.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [docs/research/seedling-splits.md, tests/seedling-split-contract.test.mjs, "tests/fixtures/seedling-splits/**", "tests/fixtures/review-coverage-extra/*.json", "backlog/*.md", docs/README.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23444-a8ae-7640-a2f7-b633196d5699, usage: { input: 85878, cache_read: 2055424, output: 16073 }, context_pct: 41.5 }
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted, and not settled: nothing about splits is built. A spec block was added and the three checks, which
were nearly identical, now each test their own criterion.

**Morse is a missing input.** This was written before Morse existed. docs/MORSE.md now says Morse is "not a
recursive spawner": enrolment does not authorise Seedling splitting or helpers beyond the grant's workers, and it
makes Morse the authorised coordinating role. The comparison of host-owned approval and launch paths must include
it.

**"Internal research subagents" now differs by provider.** In a Codex seedling, sub-agents are switched off
(docs/research/seedling-sandbox.md); in a Claude seedling, the Skill and Agent tools are pre-approved
(docs/OPS-MENU.md). The contract has to say what each case means for an approved split.

EN-MW1GTT08VOEV owns the split-proposal stage, and says a split launches no child. This research need not wait for
it, and both tasks say so; the implementation tasks minted here should depend on it.

The checks passed on a placeholder. AC1 now names the test 'a child-of-child request needs a new parent proposal';
AC2 a `## States and transitions` heading and the tests 'a stale approval launches nothing' and 'a replayed
approval launches once'; AC3 an `## Implementation tasks` section whose task ids resolve to files in `backlog/`.
All three fail today. A new test file needs its entry in the coverage map. It launches no session and makes no
provider call.

## Summary

The operator wants distinct inquiries to run concurrently after approving a proposed split, without descendants recursively creating more sessions. Specify safe, understandable orchestration and a finishable implementation breakdown before changing the host/sandbox boundary.

## Scope, evidence and tests

Inspect ops/brainstorm.mjs (launch, header, locks and host tail), ops/brainstorm_brief.mjs, existing session identity/resume code and tests/ops-brainstorm.test.mjs. The current sandbox forbids dispatch: a future explicit split needs a host-owned approval/launch path; do not put privileged launch in an agent's note or make note text executable. Reuse existing supported provider adapters, not a second agent runtime.

Recommend parent-owned reconciliation and minting with isolated child results, but compare against independent child landing before choosing; document why the chosen ownership prevents collisions and conflicting decisions. Names may evolve independently of launch/session/note identifiers. The operator's two-or-three example is not an imposed fixed cap: propose an explicit configurable bound based on available headroom and make every approved count visible.

Offline contract tests exercise the proposed deterministic transitions with fixtures; they do not prove live session behavior. Implementation successors must include real host entry-point fixture tests. Preserve missing/failed child outputs as unknown and never silently mark them complete. Child questions should not overwhelm the operator with concurrent prompts. Source existing launch behavior by file/line; relevant history is listed below.

## Dependencies and related work

EN-MW1GTT08VOEV supplies the staged interview and split proposal point; research can run independently, while runtime implementation successors should depend on its final interface as needed. Historical EN-MV3G8PWSIK5U, BF-MV66MYOAB4XK, BF-MVKLF9YBPIA4, BF-MV3B56KUB30J and T-MUV5TS985YMO cover identity, locks and write ownership. No unfinished prerequisite to design.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Seedling is the single operator entry point, with depth scaled to uncertainty: quick qualification for a clear, evidenced fix and fuller brainstorming for an uncertain idea. Chosen over a full interview and research sequence for every idea.

Operator decision (2026-11-04): Ordinary structured conversational feedback after a freestyle reply is sufficient; proactive suggestions while typing are not required. Explore whether Seedling should maintain mandatory fields/stages regardless of reply format, consulting the design map on early specification and idea development. The typing symptom is earlier text becoming invisible on a new line in a recalled Seedling or MINT description prompt, while the full input still submits.

Operator decision (2026-11-04): Session splitting must be proposed for explicit approval, with the matters assigned to each proposed session shown first. Prefer running the approved sessions concurrently. Prevent recursive uncontrolled spawning; further subdivision must remain under a manual check rather than inheriting blanket approval from the first split. The operator used two or three sessions as an example, not a fixed concurrency cap.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/docs.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks RS-MW1GTU568YK7 in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready RS-MW1GTU568YK7 --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.

## Research disposition

Agent decision (2026-12-02, yolo): Extend the operator-side Seedling host with version-bound review and project-wide, opt-in whole-roster admission, then reconcile in the parent alone. Why: the existing launcher already owns both provider walls and the parent landing tail, and replay can preserve a single write owner. Alternatives: restore Morse coordination (rejected: Morse was retired and enrollment never authorized splits); let each child mint and land (rejected: overlapping evidence could produce duplicate tasks or conflicting decisions).

The staged interview has landed. Three successors consume it explicitly. The coverage map now derives the contract test from its static imports. The docs and in-memory fixture model carry the proposed behavior. Live tab isolation and recovery are implementation criteria for the successors.
