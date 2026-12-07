---
id: T-MXAB597NJB5K
title: "Add orbit bugbash approve: review a proposed plan, cross-check its reproducers and mint the bugbash initiative"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - T-MXAB580TM4RP
  - T-MXAB58FTR9JT
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Cross-check: before a plan is shown, each finding's reproducer is executed via ops/einstein_replay.mjs (`replayCommand` under Seatbelt `sandbox-exec` with network denied and scratch-dir confinement; never uncontained on the host) and sent with the finding, expectation source, and bounded replay output to a read-only cross-check agent on the other provider (never via uncontained host-side MCP). That cross-check records `crossCheck` { provider, verdict: confirm, refute or unclear, expectation: supported, unsupported or unclear, reason } in the plan. The checker challenges the expectation source as well as the failure: it must cite the doc, spec, test or report that makes the expected behaviour correct. Findings that are refuted, unclear, or whose expectation is unsupported are marked and excluded by default. tests/bugbash-approve.test.mjs stubs the provider and verifies contained `replayCommand` execution at the boundary; named tests 'a refuted reproducer is excluded by default' and 'an unsupported expectation is excluded by default'."
    check:
      command: "grep -q 'a refuted reproducer is excluded by default' tests/bugbash-approve.test.mjs && grep -q 'an unsupported expectation is excluded by default' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit bugbash approve <run> --check` prints the initiative that would be minted (members, depends_on, policy, excluded findings with reasons) and writes nothing. Interactive approval lets the operator drop or include findings (excluded re-triaged BFs included), edit points and the policy block. It refuses inside an agent session, as `orbit router grant` does. Named test: 'approve refuses inside an agent session'."
    check:
      command: "grep -q 'approve refuses inside an agent session' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Mint: an approved plan becomes one EN initiative carrying a `bugbash:` policy block, with BF (bugfix) and RS (investigation) members. Each BF body carries expected, actual, expectation source, reproducer path and command, and cross-check verdict. Re-triaged open BF tasks are added as members, not duplicated, and keep their origin. Reproducers are committed as pending tests: node --test `todo` by default, or the project's `bugbash.pendingTest` convention. `orbit bugbash approve` extends or shares the narrowly confined landing transaction in `ops/mint_land.mjs` and `lib/backlog-land.mjs`, permitting (a) new EN/BF/RS task files, (b) member/evidence updates on explicitly selected existing open `backlog/bf-*.md` files, and (c) pending reproducer test files under the project test root while rejecting any other path, and satisfying `socrates.specPanelGate` (or operator TTY approval provenance). `tests/bugbash-approve.test.mjs` covers an end-to-end mint (including restart) with 1 new BF, 1 existing open BF, and 1 pending `todo` test under `socrates.specPanelGate: true`, `tests/mint-land.test.mjs` verifies the confined bugbash-approve landing transaction, and backlog lint passes on the fixture."
    check:
      command: "node --test tests/bugbash-approve.test.mjs tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Pending reproducers keep CI green until fixed. In a fixture project, `node --test` exits 0 with a committed `todo` reproducer that fails, and exits non-zero once the `todo` marker is removed and the bug remains. Named test: 'a pending reproducer fails only once un-marked'."
    check:
      command: "grep -q 'a pending reproducer fails only once un-marked' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/BUGBASH.md `## Approve` describes the cross-check, the review and the mint. docs/CONFIG.md documents `bugbash.pendingTest`. docs/TEMPLATES.md or the backlog schema docs describe the EN `bugbash:` policy block. changelog.d/t-mxab597njb5k.md has one bullet."
    check:
      command: "grep -q '^## Approve' docs/BUGBASH.md && grep -q 'bugbash.pendingTest' docs/CONFIG.md && grep -rq 'bugbash:' docs/TEMPLATES.md docs/CONFIG.md && test -f changelog.d/t-mxab597njb5k.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/bugbash_format.mjs", from: T-MXAB580TM4RP }
    - { kind: path, ref: "ops/bugbash.mjs", from: T-MXAB58FTR9JT }
    - { kind: path, ref: "ops/einstein_replay.mjs" }
    - { kind: path, ref: "ops/mint_land.mjs" }
    - { kind: path, ref: "lib/backlog-land.mjs" }
    - { kind: path, ref: "ops/backlog_cli.mjs" }
  outputs:
    - { kind: path, ref: "ops/bugbash_approve.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: "ops/mint_land.mjs", ac: [AC3] }
    - { kind: path, ref: "lib/backlog-land.mjs", ac: [AC3] }
    - { kind: path, ref: "tests/bugbash-approve.test.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: "tests/mint-land.test.mjs", ac: [AC3] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC5] }
  effects:
    writes:
      - "ops/bugbash_approve.mjs"
      - "ops/bugbash.mjs"
      - "ops/mint_land.mjs"
      - "lib/backlog-land.mjs"
      - "plugin/lib/config.mjs"
      - "tests/config.test.mjs"
      - "tests/bugbash-approve.test.mjs"
      - "tests/mint-land.test.mjs"
      - "docs/BUGBASH.md"
      - "docs/CONFIG.md"
      - "docs/TEMPLATES.md"
      - "changelog.d/t-mxab597njb5k.md"
    changes: [cli-surface, config-schema, backlog-schema]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 8.627743, session: b9ba8248-c20b-4db4-b595-c45766d8ad04, usage: { input: 200, cache_creation: 276299, cache_read: 20241956, output: 118408 }, context_pct: 29.1 }
---

The operator's single gate between hunt and bash. It enforces the reproducer decision before anything is minted: reproducers execute under Seatbelt containment via `ops/einstein_replay.mjs` (`replayCommand`) before a second provider checks the failure and expectation source, and the operator sees both the hunter's and the checker's view. Approval is the operator's own act, like a router grant. The minting that follows is an operator-requested mint that extends or shares `ops/mint_land.mjs` and `lib/backlog-land.mjs` with narrow bugbash-approve confinement (new EN/BF/RS tasks, updates to selected open `backlog/bf-*.md` tasks, and pending reproducer tests under the project test root) while satisfying `socrates.specPanelGate` (or operator TTY approval provenance), so lint, ready and preflight run as they do for any mint.

Socrates (2026-12-05) flagged reproducer transport as decision-critical. A recipe the fixing worker turns into a test is not an independent verifier, which is why the reproducer is committed at mint, before any fix attempt.

## Decisions carried from the seedling

Operator decision (2026-12-05): the bash is a bug-only EN initiative (fix BFs plus investigation tasks where the cause is unknown), drained under its own bugbash policy for skills, retries and routing (chosen over mixing in the project tasks the bugs touch, and over a staged reproduce→fix→verify chain per bug).
Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): the hunt re-triages the project's already-open BF tasks as findings: it re-checks that they reproduce, dedupes new findings against them and proposes the eligible ones. DEFERRED, BLOCKED or operator-owned tasks are listed but excluded unless the operator includes them at approval (chosen over new findings only, and over including TODO BFs unchecked).
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).
Operator decision (2026-12-07): use ops/einstein_replay.mjs Seatbelt containment in AC1/spec.inputs (in place of host-side Socrates MCP), scope ops/mint_land.mjs + lib/backlog-land.mjs + tests/mint-land.test.mjs for confined bugbash-approve landing (new EN/BF/RS, selected open backlog/bf-*.md updates, pending todo tests) under socrates.specPanelGate in AC3/spec, and point config writes to plugin/lib/config.mjs + tests/config.test.mjs per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over uncontained host execution and unmodified mint_land.mjs).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).

## Agent decisions

Agent decision (2026-12-08, yolo): approval provenance is "the operator, outside any agent session" (agentSession, as `orbit router grant` checks), with the terminal recorded (`tty`) but not required for `--approve`; interactive approval needs a terminal. Why: it keeps the router-grant precedent and leaves a non-interactive approval the tests can drive. Alternatives: require a TTY for every approval (rejected: no non-interactive path, unlike orbit router grant); a signed approval token (rejected: no such mechanism exists in Orbit).
Agent decision (2026-12-08, yolo): `--cross-check` is its own recorded step (verdicts in PLAN.md, replays in the approval's state), and `--check` refuses an unchecked plan. Why: --check must write nothing, and a paid checker turn should not be thrown away. Alternatives: --check runs the cross-check in memory each time (rejected: a paid agent turn discarded on every review); a separate checked copy of the plan (rejected: the plan format defines crossCheck in PLAN.md itself).
Agent decision (2026-12-08, yolo): the pending test is a generated node:test wrapper `<dir>/<run>-<finding>.test.mjs`, marked todo or skip, that runs the reproducer committed byte for byte as `<run>-<finding>.reproducer.<ext>` from the repository root; `bugbash.pendingTest` is `{ dir, marker }`, default `tests/bugbash` and `todo`. Why: arbitrary test code cannot be marked pending in place, and the default node --test glob does not pick up `.reproducer.mjs`. Alternatives: rewrite the hunter's test file with todo (rejected: cannot be done safely on arbitrary code); commit the reproducer under its .test.mjs name (rejected: the default glob would run it unmarked and fail CI).
Agent decision (2026-12-08, yolo): reproducers replay with the main checkout as their working directory, their run-folder path made absolute in the command, so the replay and the committed pending test run them the same way. Why: one convention for both runs. Alternatives: the run folder as cwd (rejected: the committed copy runs from the repository root); a copy in the scratch folder (rejected: the same mismatch, plus an extra copy).
Agent decision (2026-12-08, yolo): a bugfix whose reproducer was not replayed (no containment, a changed digest) or passed on HEAD is excluded by default, beside refuted, unclear and unsupported. Why: the reproducer decision needs a contained failing run, and it never runs uncontained. Alternatives: trust the checker's verdict alone (rejected: nobody saw the reproducer fail); run it uncontained (rejected: AC1 forbids it).
Agent decision (2026-12-08, yolo): a re-triaged open BF gains only an appended `## Bugbash finding` section; membership is the EN's depends_on, and its front matter and origin stay unchanged. Why: the narrowest member/evidence update. Alternatives: new front-matter fields (rejected: needs a lint schema change in backlog_cli.mjs, outside the write set); appending criteria by line edit (rejected: fragile on operator-written files).
Agent decision (2026-12-08, yolo): lib/backlog-land.mjs is shared unchanged (findPullRequest, publishPullRequest, landPullRequest); the bugbash confinement lives in ops/mint_land.mjs's confine. Why: backlog-land is publication only, and the confinement already lived in mint_land. Alternatives: move confinement into lib/backlog-land.mjs (rejected: it would split the transaction across two files); a copy of the transaction in bugbash_approve (rejected: AC3 asks to share it).
Agent decision (2026-12-08, yolo): backlog lint does not validate the EN `bugbash:` block; approve validates its policy through validatePlan before minting, and TEMPLATES.md documents it. Why: ops/backlog_cli.mjs is outside this task's write set, and the block's reader is the drain policy task. Alternatives: a lint rule in backlog_cli.mjs (rejected: outside the spec's writes); a schema module with no reader (rejected: premature until T-MXAB59JRSQSG reads it).
Agent decision (2026-12-08, yolo): no fresh Socrates panel on the implementation; the task's spec had its pre-drain Socrates critique (operator decision 2026-12-07), and the drain's independent seat reviews the High-tier head. Why: the panel gates specs, and this one is settled. Alternatives: a three-seat panel on the diff (rejected: duplicates the seat's review at frontier cost, headless); no review at all (rejected: the seat review still applies).
