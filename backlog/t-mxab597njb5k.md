---
id: T-MXAB597NJB5K
title: "Add orbit bugbash approve: review a proposed plan, cross-check its reproducers and mint the bugbash initiative"
type: NF
status: TODO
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
    covers: behaviour-test
    text: "Cross-check: before a plan is shown, each finding's reproducer goes to an agent on the other provider, run host-side as ops/socrates_mcp.mjs runs Socrates. That agent runs the reproducer under containment and records `crossCheck` { provider, verdict: confirm, refute or unclear, expectation: supported, unsupported or unclear, reason } in the plan. The checker challenges the expectation source as well as the failure: it must cite the doc, spec, test or report that makes the expected behaviour correct. Findings that are refuted, unclear, or whose expectation is unsupported are marked and excluded by default. tests/bugbash-approve.test.mjs stubs the provider at the process boundary; named tests 'a refuted reproducer is excluded by default' and 'an unsupported expectation is excluded by default'."
    check:
      command: "grep -q 'a refuted reproducer is excluded by default' tests/bugbash-approve.test.mjs && grep -q 'an unsupported expectation is excluded by default' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "`orbit bugbash approve <run> --check` prints the initiative that would be minted (members, depends_on, policy, excluded findings with reasons) and writes nothing. Interactive approval lets the operator drop or include findings (excluded re-triaged BFs included), edit points and the policy block. It refuses inside an agent session, as `orbit router grant` does. Named test: 'approve refuses inside an agent session'."
    check:
      command: "grep -q 'approve refuses inside an agent session' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "Mint: an approved plan becomes one EN initiative carrying a `bugbash:` policy block, with BF (bugfix) and RS (investigation) members. Each BF body carries expected, actual, expectation source, reproducer path and command, and cross-check verdict. Re-triaged open BF tasks are added as members, not duplicated, and keep their origin. Reproducers are committed as pending tests: node --test `todo` by default, or the project's `bugbash.pendingTest` convention. The tasks land through the `orbit mint --from` path as one pull request, and backlog lint passes on the fixture."
    check:
      command: "node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: behaviour-test
    text: "Pending reproducers keep CI green until fixed. In a fixture project, `node --test` exits 0 with a committed `todo` reproducer that fails, and exits non-zero once the `todo` marker is removed and the bug remains. Named test: 'a pending reproducer fails only once un-marked'."
    check:
      command: "grep -q 'a pending reproducer fails only once un-marked' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs"
      expected_exit: 0
  - id: AC5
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
    - { kind: path, ref: "ops/socrates_mcp.mjs" }
    - { kind: path, ref: "ops/backlog_cli.mjs" }
  outputs:
    - { kind: path, ref: "ops/bugbash_approve.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: "tests/bugbash-approve.test.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC5] }
  effects:
    writes:
      - "ops/bugbash_approve.mjs"
      - "ops/bugbash.mjs"
      - "lib/config.mjs"
      - "tests/bugbash-approve.test.mjs"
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
---

The operator's single gate between hunt and bash. It enforces the reproducer decision before anything is minted: a second provider confirms each reproducer fails for the stated reason, and the operator sees both the hunter's and the checker's view. Approval is the operator's own act, like a router grant. The minting that follows is an operator-requested mint and lands through the existing `orbit mint --from` path, so lint, ready and preflight run as they do for any mint.

Socrates (2026-12-05) flagged reproducer transport as decision-critical. A recipe the fixing worker turns into a test is not an independent verifier, which is why the reproducer is committed at mint, before any fix attempt.

## Decisions carried from the seedling

Operator decision (2026-12-05): the bash is a bug-only EN initiative (fix BFs plus investigation tasks where the cause is unknown), drained under its own bugbash policy for skills, retries and routing (chosen over mixing in the project tasks the bugs touch, and over a staged reproduce→fix→verify chain per bug).
Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): the hunt re-triages the project's already-open BF tasks as findings: it re-checks that they reproduce, dedupes new findings against them and proposes the eligible ones. DEFERRED, BLOCKED or operator-owned tasks are listed but excluded unless the operator includes them at approval (chosen over new findings only, and over including TODO BFs unchecked).
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).
