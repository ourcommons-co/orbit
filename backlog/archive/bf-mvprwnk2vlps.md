---
id: BF-MVPRWNK2VLPS
title: Stop UNBLOCK counting empty and already handled cursor discoveries as found work
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A committed cursor or found-held event whose whole text is an explicit no-discovery statement yields no found item. Excluded, case-insensitively with trailing punctuation ignored: `none`, `none.`, `none else.`, `none in unit 2.`, `none (unit 5).`, `none. Routed: none. Minted: none (plan `mint: none`).`, `nothing`, `no discoveries`, `n/a`. Kept as found items: `none of the fixtures clear ORBIT_MAIN`, `None in unit 2, but tests/ops-ui.test.mjs times out`, `nothing reads found-decisions.json from the archive`, `Minted: none; the brief misses the claim path`. The new tests/found-reconcile.test.mjs drives the real ops/unblock_queue.mjs --json over a committed fixture cursor with every listed line and fails on the current ops/found.mjs, which excludes only the literal `none`."
    check:
      command: node --test tests/found-reconcile.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    done: true
    covers: regression-test
    text: "An already handled discovery is durably reconciled by a `covered` row in `<backlog.dir>/found-decisions.json`: `{\"found\":\"<original text>\",\"decision\":\"covered\",\"task\":\"<existing task id>\",\"date\":\"YYYY-MM-DD\",\"reason\":\"<operator answer>\",\"sources\":[\"<source>\"]}`. It removes that text from every source, including case and whitespace variants, exactly as decline and mint rows do, and the cursors and program logs are left unedited. On the built-in backlog the task must exist open or archived (the T-MVIHGGWJV3OV shape: a DONE archived task); a covered row without `task`, without a nonempty `sources` list, or naming an unknown task fails the sweep with the file path and the offending value, like the existing malformed-file refusal. /unblock offers covered as a third found answer beside mint and decline: `questionOptions` in ops/unblock_view.mjs lists it, and plugin/commands/unblock.md and docs/BATCH.md document the row with the literal `\"decision\":\"covered\"`. Tests in tests/found-reconcile.test.mjs cover an already minted finding reconciled to an archived DONE task, a duplicate text at two cursors removed by one row, and each refusal."
    check:
      command: grep -q '"decision":"covered"' plugin/commands/unblock.md && grep -q '"decision":"covered"' docs/BATCH.md && node --test tests/found-reconcile.test.mjs tests/unblock.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    covers: regression-test
    text: "Citing a task ID never suppresses a discovery. Without a recorded answer, a discovery that names an open, DONE or archived task stays a pending found item, including `Known <ID> reproduced ...`, `Minted <ID> (slot 2): ...` and the p11-affected-loop shape `...; minted <ID> under program slot 8, independent follow-up.` Each found item carries `refs`: one `{ id, status }` per task ID the text cites (pattern `\\b[A-Z]{1,4}-[A-Z0-9]{12}\\b`, as in ops/aristotle_listening.mjs), with status from the backlog (open status, DONE or WONTFIX from the archive on the built-in backlog, `unknown` when not found). The queue text and the Ops pane show those refs on the item's detail line. Tests in tests/found-reconcile.test.mjs assert a genuine follow-up citing a DONE task stays pending with its ref status shown."
    check:
      command: node --test tests/found-reconcile.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC4
    done: true
    covers: regression-test
    text: "The CLI and Ops count the same reconciled pending set. ops/unblock_queue.mjs text output's header carries the same `· N found` suffix as `unblockRow` in ops/unblock_view.mjs (today the text header omits found work), and N equals the found cluster's item count in --json, the Ops row written by ops/unblock_view.mjs --row-file and the pane's discoveries line. Over one fixture with empty statements, a covered row, a declined row and pending finds, a test in tests/found-reconcile.test.mjs runs all three real entry points and asserts one N that counts only the pending finds."
    check:
      command: node --test tests/found-reconcile.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17b7d-4065-7983-bf72-5a4547241d5d, usage: { input: 68390, cache_read: 1039104, output: 12814 } }
---

UNBLOCK overstates retained discoveries. On 2026-10-27 at a7b87be, `node ops/unblock_queue.mjs --repo <dev copy> --json` reports 100 found items, all from committed `batches/*/CURSOR.md` `- Found:` lines. Eleven are empty statements such as `none.`, `none else.`, `none in unit 2.` and `none. Routed: none. Minted: none (plan `mint: none`).` Forty-nine cite existing task IDs. Six cite completed BF-MVKGNJKJHR6O. batches/p11-affected-loop/CURSOR.md:12 says its discovery was minted as T-MVIHGGWJV3OV, which is DONE in backlog/archive/t-mvihggwjv3ov.md. Some ID-citing entries record work already minted or tracked; others may hold a distinct follow-up, such as the env-isolation rule in batches/p12-project-map/CURSOR.md:22, which cites BF-MVKGNJKJHR6O but proposes new work.

Root cause: `foundItems` in ops/found.mjs excludes only the literal `none` (`key(text) === 'none'`, line 51), exact normalized task titles and texts answered in `backlog/found-decisions.json`; its key normalizes only case and whitespace (line 12). The answer file accepts only `decline` and `mint` (lines 31-32), so there is no way to record "already handled by this existing task" without pretending a mint happened or declining real work. Separately, `queueText` in ops/unblock_queue.mjs:183 counts only holds in its header, while `unblockRow` in ops/unblock_view.mjs:24 appends `· N found`, so the CLI and Ops summaries disagree.

The fix has two separate parts. Automatic filtering removes only whole-text no-discovery statements: no judgment is needed and none is made. Everything else that is already handled needs an operator answer, recorded as a `covered` row naming the existing task with the original sources, so provenance survives and the cursors stay untouched. A cited task ID is shown as context with its status and never hides an item. This task ships the mechanism; reconciling the 49 live ID-citing findings is the operator's, through an ordinary /unblock session after it lands. No criterion asserts a live total.

Operator decision (2026-10-27): mechanism only. The task ships the empty-statement filter and the recorded covered answer; the operator reconciles the live findings later in an ordinary /unblock session, so judgment stays with the operator and no total is assumed.
Operator decision (2026-10-27): show cited status. The queue JSON, CLI text and Ops pane list each cited task ID with its status, which speeds review of covered versus distinct follow-ups and never suppresses an item.
Agent decision (2026-10-27): the answer is named `covered` and keyed by the original text with the existing case/whitespace key, like decline and mint, so one row removes a text from every source; the dedupe key is otherwise unchanged. Automatic filtering does not act on "minted", "existing" or "known" phrasing, because entries such as batches/p11-affected-loop/CURSOR.md:12 and batches/p12-project-map/CURSOR.md:22 mix a handled task with a possible new follow-up. Alternatives: reuse `mint` with an existing task id (rejected: it falsely records a mint that never happened); key covered rows by source line instead of text (rejected: decline and mint key by text, and one answer must clear a text repeated across cursors).
Agent decision (2026-10-27): the empty-statement list is the observed `none` family plus `nothing`, `no discoveries` and `n/a`, matched against the whole text only, so a sentence that starts with "none" or "nothing" and says more stays reviewable. Alternatives: filter only the observed `none` family (rejected: the operator asked for common explicit statements, and `nothing` or `no discoveries` are equally unambiguous); match any text starting with `none` (rejected: it would hide real findings such as `none of the fixtures clear ORBIT_MAIN`).

Implementation notes. Follow the bugfix kind template: write tests/found-reconcile.test.mjs first, run it against the parent commit and record the failures in this task before changing code. Reuse the `project(t)`, `create`, `setStatus` and git-commit fixture shape of the found tests in tests/unblock.test.mjs (around line 457), and the real CLIs: ops/unblock_queue.mjs (--json and text) and ops/unblock_view.mjs (--row-file and the pane). Put the filter and the covered validation in ops/found.mjs; on the built-in backlog, look up task existence and status with `readTasks` from ops/backlog_cli.mjs, which already includes archived tasks; on a custom backlog CLI, validate only that `task` is nonempty and take ref status from the ledger rows, else `unknown`. Extend the /unblock contract test in tests/unblock.test.mjs (around line 550) for the covered answer. Keep the existing decline and mint behaviour and their tests unchanged.

Out of scope: writing any row to the live backlog/found-decisions.json, editing cursors or program logs, changing the cursor `- Found:` format, and the unrelated ORBIT_WT dry-run fix in T-MVKFJWNQJ2H4, which also touches ops/unblock_view.mjs. Related: BF-MVKGNJKJHR6O and T-MVIHGGWJV3OV are the done tasks cited above. No task must land first.

## Reproduction and hypothesis

Before changing implementation, `node --test tests/found-reconcile.test.mjs` against parent
`22317ea9f78c6855fe917e07bdc2b30671add6af` exited 1: all 14 tests failed. Both cursor and held-event
fixtures retained the empty statements beyond bare `none`; valid covered answers failed with
`expected an array of {found, decision: decline|mint, task (for mint)}`; refusal diagnostics omitted
the offending fields/values; cited items had undefined refs. The combined count fixture failed at
the covered-answer refusal before it could compare the views.

Root-cause hypothesis: intake conflates literal text filtering with discovery reconciliation, and the
answer schema has no existing-task association. `ops/found.mjs:51` only rejects `key(text) === 'none'`,
lines 31–32 accept only decline/mint, and lines 53–55 build no refs. Separately,
`ops/unblock_queue.mjs:183` builds its header from holds only. Whole-text empty matching, validated
covered associations and contextual task refs should make these entry-point regressions pass while
retaining all substantive follow-ups. A remaining false exclusion or disagreement between the real
CLI and Ops outputs would refute that hypothesis.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (project first, then routed domains; each with the session ID from the launch and `--hybrid --rerank`):
- project: "why were retained discoveries in ops/found.mjs and UNBLOCK recorded by text with operator answers"
- testing-and-verification: "Prefer real CLI regression fixtures over parser-only tests when verifying discovery reconciliation and UI counts"
- code-design-and-refactoring: "Prefer narrow whole-text matching and explicit covered answers over task-ID heuristics when reconciling discoveries"
- reliability-and-operations: "Prefer refusing invalid persisted decisions with field and value diagnostics over silently hiding retained work"

Unavailable: all four searches exited 1 because the configured embedding interpreter does not exist.
No results or entries were read; no rephrased searches were attempted. Runtime provisioning is already
tracked by NF-MVPWU8SQ5NVB.

## Resolution and local evidence

The regression confirms the hypothesis: all 14 reconciliation tests pass after adding whole-text
empty matching and covered-row validation in `ops/found.mjs`. The existing case/whitespace key and
decline/mint filtering are unchanged. One built-in task read supplies archived status and coverage
validation; custom CLIs retain their ledger-only status and nonempty-task contract. Queue and pane
details show refs, and the CLI header counts the same found items as Ops.

AC1, AC3 and AC4: `node --test tests/found-reconcile.test.mjs` passed (14 tests).
AC2: the two documented covered-row checks and
`node --test tests/found-reconcile.test.mjs tests/unblock.test.mjs` passed (40 tests).
AC5 remains pending the final PR head's required ci-ok; `npm test` was not run locally.

Sibling search: searched discovery filtering, answer files and mint/decline callers in ops, plugin
commands, docs and tests. The queue, pane, dry run and command contract are updated together; no
additional discovery-intake implementation needed a separate repair. No live answer rows, cursors
or program logs were edited. Live findings remain for the operator's later /unblock session.

Lesson: none. The invariant is captured by the regression tests.
