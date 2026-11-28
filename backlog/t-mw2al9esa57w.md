---
id: T-MW2AL9ESA57W
title: Read every page of the billing budgets answer, so an Actions budget on a later page still blocks
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: [BF-MVWZRR37RAYF]
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a budgets answer whose first page has has_next_page true and no Actions budget, and whose second page holds a spent one with prevent_further_usage at the configured scope, the reading carries that budget and blocked is true, for an enterprise scope and for an organization scope. A budget on a third page is read too, and a last page (has_next_page false or absent) is the last budgets call: with one page the calls are exactly today's three. The test 'an Actions budget on a later page still blocks' in tests/ops-tokens.test.mjs holds it. It fails on the code before the fix."
    check:
      command: "grep -q 'an Actions budget on a later page still blocks' tests/ops-tokens.test.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "A repository-scoped Actions budget on a later page is read too, even when the first page already holds the organization's Actions budget: repo_budgets carries its row with blocked true, repositoryBudget finds it for that repository, and the pane shows its repo budget window as usage blocked. The test 'a repository Actions budget on a later page still blocks' in tests/ops-tokens.test.mjs holds it. It fails on the code before the fix."
    check:
      command: "grep -q 'a repository Actions budget on a later page still blocks' tests/ops-tokens.test.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "A later page that fails, prints no JSON or has no budgets list is a failed read: it keeps the last good reading with its age and the reason, and without one the pane says Actions spend unavailable, never that there is no budget. The same holds when page 20 still says has_next_page true: there is no page 21 call, and the reason names the 20-page bound. The test 'a failed later budgets page keeps the last good reading' in tests/ops-tokens.test.mjs holds these cases. It fails on the code before the fix. docs/OPS-MENU.md's GitHub row under TOKENS says the budgets answer is read 'to its last page, at most 20'."
    check:
      command: "grep -q 'a failed later budgets page keeps the last good reading' tests/ops-tokens.test.mjs && grep -q 'to its last page, at most 20' docs/OPS-MENU.md && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/tokens.mjs }
    - { kind: path, ref: chain/headroom.mjs }
    - { kind: path, ref: tests/ops-tokens.test.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "fetchBilling (ops/tokens.mjs): the budgets answer is read to its last page, at most 20, before billingReading judges the enterprise or organization budget and the repository budgets", ac: [AC1, AC2] }
    - { kind: interface, ref: "actionsBilling: a failed or unbounded later page is a failed read, which keeps the last good reading", ac: [AC3] }
    - { kind: doc, ref: "docs/OPS-MENU.md, TOKENS, the GitHub row; changelog.d/t-mw2al9esa57w.md", ac: [AC3] }
  effects:
    writes: ["ops/tokens.mjs", "tests/ops-tokens.test.mjs", "docs/OPS-MENU.md", "changelog.d/t-mw2al9esa57w.md", "backlog/t-mw2al9esa57w.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20a61-ab44-7fb0-8a10-38956755908f, usage: { input: 78874, cache_read: 2131200, output: 9004 }, context_pct: 19.8 }
---

`fetchBilling` in `ops/tokens.mjs` (BF-MVWZRR37RAYF, PR #1100, landed) reads `settings/billing/budgets` once, and
the answer is paginated (`has_next_page`). An organization whose Actions budget falls on a later page reads as having no
budget, so a spent budget never blocks `orbit chain start`: the failure the new block exists to prevent, and a silent one.

The same loss hits a repository's own Actions budget: `repositoryBudgets` filters the same single page, so a spent
repository budget on a later page never blocks that repository's checkouts. GitHub documents ten budgets a page by
default (`page`, from 1), so eleven budgets of any product are enough.

## The fix rule

- Page 1 stays today's call, `<scope>/settings/billing/budgets`, with no query. While an answer has `has_next_page`
  exactly true, the next call is `<scope>/settings/billing/budgets?page=2`, then 3 and so on, directly after page 1 and
  before the usage call. `billingReading` gets one object whose `budgets` is every page's list in order.
- Read to the last page: never stop at the first Actions budget, since a repository's may be on a later page than the
  organization's. Stop after page 20; a further page is a failed read whose reason names the bound.
- Any page that fails (gh exit, timeout, no JSON, no `budgets` list) fails the read, as the three calls do today. The
  whole set is one read of the 15-minute billing cache, so a failed one also waits its 15 minutes.
- `budgetSpent`, `repositoryBudget` and chain/headroom.mjs do not change.
- The changelog fragment says what the next `orbit update` changes: an Actions budget beyond GitHub's first page of
  budgets now shows and blocks; there is nothing to opt out of.

Agent decision (2026-11-23, yolo): read every page rather than stopping at the first Actions budget. Why: the code reads organization and repository budgets from one list and either may be on a later page. Alternatives: stop at the first Actions budget (rejected: loses a repository budget after it); one filtered call per scope (rejected: more calls for the common one-page answer).
Agent decision (2026-11-23, yolo): a page past the bound of 20 is a failed read. Why: a partial list read as complete is the silent failure this task removes. Alternatives: judge what was read (rejected: says no budget when one may follow); no bound (rejected: the task asks for one).
Agent decision (2026-11-23, yolo): keep the default page size and leave page 1's call unchanged. Why: the common one-page case keeps its exact call and its tests. Alternatives: per_page=100 (rejected: changes every read's call); per_page only from page 2 (rejected: the pages would not line up).

Tests: extend `fakeGh` in tests/ops-tokens.test.mjs to answer `budgets?page=N` from a fixture file of its own, and read
the calls it logs; run each named test once against the parent commit to see it fail. No call reaches GitHub.

## Root-cause hypothesis and reproduction

Hypothesis: `fetchBilling` (ops/tokens.mjs:483-488 at the parent) makes one budgets call and passes its first-page list straight to `billingReading`; the latter's scope lookup and repository filter can therefore never see later budgets. A first-page `has_next_page: true` followed by a spent budget should reproduce a missing block; collecting all validated pages before judging should restore both blocks. If later pages were already fetched, this hypothesis would be refuted.

Before changing runtime code, each named regression was run against the unchanged parent implementation with `node --test --test-name-pattern='^<name>$' tests/ops-tokens.test.mjs`:
- `an Actions budget on a later page still blocks`: failed, enterprise page 2 budget was null instead of 6.
- `a repository Actions budget on a later page still blocks`: failed, repo_budgets was empty instead of two blocked rows.
- `a failed later budgets page keeps the last good reading`: failed, the first-page partial reading replaced the last good blocked budget.
All calls use fakeGh fixture files; no billing call reaches GitHub.

## Cause confirmed and validation

The three pre-fix failures confirm the hypothesis: the caller never fetched page 2, then judged an incomplete list as a complete reading. `fetchBilling` now validates and concatenates pages in order, continues only on boolean true, and returns an error before usage when any page fails or page 20 still advertises another. The existing cache therefore retains its last good reading and throttles the failed attempt for 15 minutes without changes to budget judgement or headroom.

Sibling search: `rg -n 'has_next_page|settings/billing/budgets' ops chain --glob '*.mjs'` found only this reader; both its scope and repository consumers are covered here. No additional found work. Lesson: none (the invariant is captured by regression tests and the stable behavior by docs).
