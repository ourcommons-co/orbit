---
id: EN-MW1GTUIR0VHO
title: "Keep Seedling landing visible through verified merge without keeping the model alive"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 8
depends_on: ["T-MVULFARGQSIW"]
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "After a Seedling finishes authoring/validation, a lightweight host view remains visible by default and renders distinct handoff accepted, landing/checks, merge queued, verified merged into the intended base branch, awaiting consent/review, failed and unchanged outcomes. Pure fixture rendering tests assert labels, task IDs and recovery/PR information. Only verified merge evidence for the expected repository/base/PR/task revision produces officially-in-backlog completion; a worktree row, successful push or accepted auto-merge alone never does."
    check:
      command: "grep -q 'only verified merge evidence reads officially in the backlog' tests/seedling-landing-progress.test.mjs && node --test tests/seedling-landing-progress.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "The agent/model exits before waiting on CI. Closing the progress view after acknowledged durable handoff does not terminate landing or erase its recoverable status. Fixture process-group hangup tests exercise the real generated host tail and detached worker boundary, including upstream qualification import after its prerequisite fix. Pre-handoff cancellation/failure reports an accurate retained-work outcome; it never emits an unwarranted safe-to-close receipt. Reopening progress recovers the latest attempt without duplicate commit, PR or merge side effects."
    check:
      command: "grep -q 'closing the view after hand-off ends nothing, and reopening repeats no commit, pull request or merge' tests/seedling-landing-progress.test.mjs && node --test tests/seedling-landing-progress.test.mjs tests/seedling-land.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    text: "A host observer continues from merge-queued to verified merged without model calls; use shared observation where available and no per-view rapid GitHub polling (at most once per minute per PR while active). Provider/network errors remain unknown/retryable, while failed checks, closed-unmerged PRs and merge-queue removal stay recoverable and never report success. Non-yolo consent/merge policy and NOT LANDED semantics remain unchanged. Fake-clock/gh fixtures prove deduplicated observation, terminal stop/cleanup, no busy waiting or agent relaunch, and multiple views sharing one PR observation where supported."
    check:
      command: "grep -q 'one observation per pull request per minute, shared between views, with no model call' tests/seedling-landing-progress.test.mjs && node --test tests/seedling-landing-progress.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md and help explain safe-to-close versus officially-landed, progress reopening, failure recovery and non-yolo pending review. The pinned behavior list names the tests. CHANGELOG.md under Unreleased explains the visible host progress default and the opt-out of closing the view while work continues. Any new command/config is tested as documented."
    check:
      command: "test -f tests/seedling-landing-progress-docs.test.mjs && test -f changelog.d/en-mw1gtuir0vho.md && node --test tests/seedling-landing-progress-docs.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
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
    - { kind: path, ref: ops/seedling_land.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/tab_status.mjs }
    - { kind: interface, ref: "a qualification import that survives a hangup (ops/brainstorm.mjs, ops/einstein_qualify.mjs)", from: T-MVULFARGQSIW }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: tests/seedling-landing-progress.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: ops/seedling_land.mjs, ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [ops/seedling_land.mjs, ops/brainstorm.mjs, ops/tab_status.mjs, tests/seedling-landing-progress.test.mjs, tests/seedling-landing-progress-docs.test.mjs, tests/seedling-land.test.mjs, ops/seedling_landing_progress.mjs, lib/backlog-land.mjs, tests/helpers/seedling-land.mjs, tests/ops-ui.test.mjs, tests/ops-brainstorm.test.mjs, lib/operator-help.mjs, docs/OPS-MENU.md, changelog.d/en-mw1gtuir0vho.md]
    changes: [ops-view, run-log]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23670-8aa6-7c73-8644-0f88b0142cb6, usage: { input: 104857, cache_read: 4687744, output: 27478 }, context_pct: 57.9 }
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; one piece already exists. A spec block was added, the four checks tightened, and the points raised
to 8 for what AC2 and AC3 ask.

**Exists:** the tab-title watcher follows a landing record that is queued or proposed, reads the pull request,
and shows done on a merge and "not landed" on a close (ops/tab_status.mjs). It runs only while the tab lives.
**Does not exist:** a progress view that stays after hand-off; reopening it; evidence matched on repository, base
branch, pull request and task revision; shared, de-duplicated observation; a state for removal from a merge
queue. The lander still prints "Safe to close" and returns once the merge is queued. The line references below
have moved.

Not verified: how this behaves where `landing.authority` is `lander`; the Seedling lander has no reference to
that setting.

AC1 and AC3 shared one command, and all four passed on a placeholder test file. Each now names its own test:
AC1 'only verified merge evidence reads officially in the backlog'; AC2 'closing the view after hand-off ends
nothing, and reopening repeats no commit, pull request or merge'; AC3 'one observation per pull request per
minute, shared between views, with no model call'. AC4's text asks for a line under Unreleased in CHANGELOG.md,
which CI refuses in a pull request: write the fragment changelog.d/en-mw1gtuir0vho.md, which the check now
requires. All four fail today. A new test file needs its entry in the coverage map (tests/fixtures/review-coverage-extra/).

**Keep it off `bin/orbit`.** AC4 allows "any new command/config". The Seedling lander is not on a severity list,
so as specified this is `consequence: low`; a reopen command wired into `bin/orbit` would make it high. If the
design needs one, say so in the pull request and treat the change as high.

**A direct conflict to order.** NF-MWYB9589QOU9 moves the lander's landing step out of ops/seedling_land.mjs into
a shared module: the same function this task changes. Neither is a prerequisite of the other, so no edge was
added, but they must not run together; whichever lands second merges `origin/main` and reworks its change.
BF-MWXCPRALNLO3 writes the same file too. The edge to T-MVULFARGQSIW is a true prerequisite, kept: AC2 tests the
qualification import after that fix.

## Summary

Seedling landing already detaches, but its required-checks path reports merge-queued and returns; the operator wants visible reassurance until tasks are officially in the backlog without keeping an AI waiting. Extend status observation and presentation around the existing worker rather than creating another lander.

## Scope, evidence and tests

Primary surfaces: ops/seedling_land.mjs:212-267 (handoff/follower), :140-182 (merge queue versus merge result), ops/brainstorm.mjs host tail, existing tab-status/observer code, docs/OPS-MENU.md:2208-2237 and tests/seedling-land.test.mjs. Read backlog/README.md: in-flight rows are visible before landing, so row presence cannot be the completion proof.

Use a pure view model and fixture process/gh adapters. Add tests for stale attempt/PR evidence, mismatched base, new task content after review, cancellation before consent, tab closure during every local phase, queued then merged, queued then removed, network unknown, unchanged tasks and no privileged calls from the agent sandbox. Stub only external process boundaries. Run zsh -n on changed zsh and shellcheck -S warning on changed sh/bash. No real GitHub writes in tests. Required checks still gate merge; no bypass, model polling or recurring paid review.

The existing Einstein import survival task must land first for a complete host-tail lifetime guarantee. Do not reimplement its import fix here. Failures retain enough local status/log/task identity for existing recovery; do not promise completion solely because a PID once existed.

## Dependencies and related work

Depends on T-MVULFARGQSIW for the foreground qualification-import lifetime gap. Archived T-MVUELNBCFJ6L (detached landing), T-MVUELNERO5EX (titles), T-MVUNJDC73X7B (consent race), NF-MV8UWCMR8ZO6 (host lander) are existing foundations, not new dependencies. No dependency on the mint-quality or editor investigations.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Prefer visible reassurance until minted tasks have officially entered the backlog, while avoiding unnecessary lag, latency and spend. Ask the agent to recommend closing behavior; a loader until merge, background execution and an acknowledged handoff remain options, with no requirement to keep a model active merely to wait.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/ops-view.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks EN-MW1GTUIR0VHO in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready EN-MW1GTUIR0VHO --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.

Agent decision (2026-12-02, yolo): Follow landing from active host views and reopen the saved journal with seedling_land.mjs --progress. Why: the detached worker owns publication and one shared read per minute verifies the exact task blobs without a model. Alternatives: add a bin/orbit command (rejected: expands the public command surface); run an always-on observer (rejected: spends GitHub requests after all views close).

Agent decision (2026-12-02, yolo): Use static ESM imports for review coverage. Why: the current affected-test selector traces those imports and tests/test-affected.test.mjs requires Orbit to have no hand-maintained extra map. Alternatives: add the old review-coverage-extra fragment (rejected: violates the current inventory test); omit coverage routing (rejected: would miss regressions on future module changes).
