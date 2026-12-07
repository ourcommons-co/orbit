---
id: T-MXAB58FTR9JT
title: "Add orbit bugbash hunt: static repo scan and records hunting that re-triages open BF tasks and proposes a bugbash plan"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - T-MXAB580TM4RP
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit bugbash hunt [--focus <area>] [--since <ref>] [--provider claude|codex] [--dry-run]` runs in an adopted project (bin/orbit routes `bugbash` to ops/bugbash.mjs). `--dry-run` prints JSON naming the provider, run folder, session id, argv, sources and focus, and creates no folder or ledger entry. A real run records a ledger row (`{ id, started, sources, focus, provider, cost_usd, findings, outcome }`, outcome one of plan, none, invalid, failed, capped). tests/bugbash-hunt.test.mjs drives the command as a child process on a fixture project with a temporary HOME and a stubbed provider at the process boundary."
    check:
      command: "node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The hunt reuses the Einstein/seedling sandbox: the main checkout read-only, only the run folder writable, non-Markdown files allowed only under `<runDir>/reproducers/` and `<runDir>/evidence/` (the runtime sources write screenshots and logs there), and credential files denied. ops/brainstorm.mjs (`markdownOnlyDenies(runDir)` and `Edit` deny globs / nested edit rules, plus `edit-guard`) is updated so parent markdown-only denies do not block non-Markdown writes inside `<runDir>/reproducers/` and `<runDir>/evidence/` while keeping non-Markdown writes directly in `<runDir>` and Seedling/Einstein sandboxes denied. An MCP server beyond the allowlist refuses the launch before any model starts. Named test: 'hunt sandbox writes only the run folder'."
    check:
      command: "grep -q 'hunt sandbox writes only the run folder' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Open BF tasks are re-triaged as findings: over a fixture backlog holding an agent-owned TODO BF, a DEFERRED BF, a BLOCKED BF and an operator-owned BF, the hunt's inventory (given to the brief and kept in the run folder) lists the TODO one as a candidate to re-check. It lists the other three as listed-but-excluded with their reason. Named test: 'open BF tasks are re-triaged'."
    check:
      command: "grep -q 'open BF tasks are re-triaged' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "After the provider exits, the host validates `<runDir>/PLAN.md` with validatePlan. An invalid or missing plan records outcome `invalid` with the reasons and is never shown as an empty run. Named test: 'an invalid plan is recorded, not hidden'."
    check:
      command: "grep -q 'an invalid plan is recorded, not hidden' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/BUGBASH.md has `## Hunt` describing the command, its flags, the sources this task implements (static, records, open-bf), the sandbox and the ledger. orbit help lists `bugbash`. changelog.d/t-mxab58ftr9jt.md has one bullet."
    check:
      command: "grep -q '^## Hunt' docs/BUGBASH.md && grep -q 'orbit bugbash hunt' docs/BUGBASH.md && test -f changelog.d/t-mxab58ftr9jt.md && node --test tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/einstein.mjs" }
    - { kind: path, ref: "ops/brainstorm.mjs" }
    - { kind: path, ref: "ops/einstein_scan.mjs" }
    - { kind: path, ref: "ops/bugbash_format.mjs", from: T-MXAB580TM4RP }
    - { kind: path, ref: "bin/orbit" }
  outputs:
    - { kind: path, ref: "ops/bugbash.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: "tests/bugbash-hunt.test.mjs", ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC5] }
  effects:
    writes:
      - "ops/bugbash.mjs"
      - "ops/bugbash_brief.mjs"
      - "bin/orbit"
      - "tests/bugbash-hunt.test.mjs"
      - "docs/BUGBASH.md"
      - "docs/README.md"
      - "changelog.d/t-mxab58ftr9jt.md"
      - "ops/einstein.mjs"
      - "ops/brainstorm.mjs"
      - "lib/operator-help.mjs"
      - "tests/einstein.test.mjs"
      - "tests/fixtures/darwin-tests.json"
      - "tests/fixtures/review-coverage.json"
      - "backlog/t-mxab58ftr9jt.md"
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 9.182403, session: 96cae8de-7782-48b2-b754-11495b173b04, usage: { input: 200, cache_creation: 300637, cache_read: 21004234, output: 128783 }, context_pct: 31.3 }
---

The hunt phase for the two read-only sources: a static repo scan and Orbit's records and signals. Records are CI failures, recurring drain failures (ops/einstein_scan.mjs), drain reports and the open BF tasks, which are re-triaged. The run loads the bughunt skill and pack (T-MXAB580TM4RP) and writes FINDINGS and a proposed PLAN.md in the plan format. Reuse Einstein's launcher, sandbox, run folder and ledger code (ops/einstein.mjs `einsteinLaunch`, ops/brainstorm.mjs) rather than copying them. Einstein's falsifier replay (docs/EINSTEIN.md) is a precedent for contained command execution, which a reproducer needs.

Out of scope: runtime sources (T-MXAB58WCQHLK), the cross-check and approval (T-MXAB597NJB5K), and scheduling (on demand only in v1). Einstein's "proposal selection stays with the operator" rule holds: the hunt mints nothing.

## Decisions carried from the seedling

Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): v1 hunt sources are all four: static repo scan, records and signals, runtime browser on a web app, and runtime CLI/API probing.
Operator decision (2026-12-05): a hunt starts on demand, with an optional focus (an area, or changes since a ref); no schedule or post-merge trigger in v1.
Operator decision (2026-12-05): the hunt re-triages the project's already-open BF tasks as findings: it re-checks that they reproduce, dedupes new findings against them and proposes the eligible ones. DEFERRED, BLOCKED or operator-owned tasks are listed but excluded unless the operator includes them at approval (chosen over new findings only, and over including TODO BFs unchecked).
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).
Operator decision (2026-12-07): explicitly specify in AC2 that ops/brainstorm.mjs (markdownOnlyDenies(runDir) and Edit deny globs) is updated so parent markdown-only denies do not block non-Markdown writes inside <runDir>/reproducers/ and <runDir>/evidence/ per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over leaving recursive parent denies to block reproducer and evidence writes).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).

## Agent decisions

Agent decision (2026-12-08, yolo): Claude's Edit and Write tools never write in reproducers/ or evidence/; only the sandboxed shell writes files there (edit-guard refuses them and names the shell via --open), the nested Edit deny rules exempt the two folders one level deep because Claude Code also feeds them to its shell sandbox, and a hunt never passes Claude --dangerously-skip-permissions so the permission check resolves a swapped folder link. Why: the shell can swap an open folder for a link, and docs/research/seedling-sandbox.md measured that link escape for unsandboxed edit tools (BF-MW3DJJAYOZQ9); real-sandbox tests show the shell writes the two folders and the edit tools cannot. Alternatives: let edit-guard allow any file directly in the open folders (rejected: reopens the measured escape, raised by the Socrates panel's Antigravity seat); top-level-only Markdown denies (rejected: would allow non-Markdown files in every other sub-folder, against AC2's "only under").
Agent decision (2026-12-08, yolo): blocked headroom records outcome capped. Why: AC1's outcome list has no skipped, and a provider limit is a cap. Alternatives: add a skipped outcome as Einstein has (rejected: outside AC1's list); failed (rejected: nothing failed).
Agent decision (2026-12-08, yolo): the hunt's provider, Claude budget and Codex minutes come from the project's einstein config section. Why: no new config key or schema change in v1, and the hunt is Einstein's launcher. Alternatives: a new bugbash config section (rejected: schema and docs work beyond this task); fixed defaults (rejected: ignores the project's caps).
Agent decision (2026-12-08, yolo): the host gathers the records itself with einstein_scan's gather and scan and writes <runDir>/evidence/candidates.json, recording a missing source as skipped; it checks the plan's recordsSnapshot path and the file's SHA-256 at validation. Why: the hunter may not run state-writing commands (R-bh02), Codex can read only Markdown or open-folder files in the run folder, and a skipped source must never read as zero. Alternatives: read <state>/einstein/candidates.json (rejected: may be stale or absent and is Einstein's state); let the hunter run orbit einstein scan (rejected: R-bh02).
Agent decision (2026-12-08, yolo): the host refuses a plan that fills a crossCheck, lists a source the run did not hunt, or proposes an open BF task the inventory excluded. Why: the cross-check is the other provider's (T-MXAB597NJB5K) and exclusions are lifted only by the operator at approval. Alternatives: accept any schema-valid plan (rejected: lets a hunter vouch for itself); strip the fields silently (rejected: hides the hunter's error).
Agent decision (2026-12-08, yolo): a TODO BF held by a live session or open pull request is not excluded in v1; waits_for is. Why: ops/hand_out.mjs's holds need the worktree hold scan, which reads other sessions' worktrees; the hunter re-checks at HEAD either way. Alternatives: run the hold scan (rejected: would mark those tasks held by this run); query gh for open pull requests (rejected: network for a read the hunter can do itself).
