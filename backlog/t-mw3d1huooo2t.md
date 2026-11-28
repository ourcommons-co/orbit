---
id: T-MW3D1HUOOO2T
title: Show how much of the Actions allowance is used, so TOKENS warns before paid usage starts
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-in-four-days-i-used-nearly-all-github-acitons.md", session: a8200568-b594-457a-be82-eaf71eab9a0a }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a billing reading of gross 268.88, discount 269.29, net 0 and budget 200, and `github.includedUsd` set to 300 in the machine's tokens.json, TOKENS shows the allowance about 90% used at the warn level instead of reading 0%, and `orbit chain headroom` gives a warning naming the allowance. With the key unset the pane states the dollars the allowance has covered, without a percentage, and never reads as nothing used. The test 'actions allowance' in tests/ops-tokens.test.mjs and in tests/headroom.test.mjs fails on the code before the fix."
    check:
      command: "grep -q 'actions allowance' tests/ops-tokens.test.mjs && grep -q 'actions allowance' tests/headroom.test.mjs && node --test tests/ops-tokens.test.mjs tests/headroom.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "The reading keeps gross as well as net for each repository and runner, and the pane shows the split while net is 0: with net 0 for every repository, it still shows which repository and runner used the allowance. The test 'actions gross split' in tests/ops-tokens.test.mjs fails on the code before the fix."
    check:
      command: "grep -q 'actions gross split' tests/ops-tokens.test.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    covers: regression-test
    text: "The pane states when the allowance and the budget run out at this month's pace, from gross spend per elapsed day. With 268.88 gross at 4.3 days, an allowance of 300 and a budget of 200, it reports the allowance ending on November 5 and the budget on about November 8 or 9. Early in the month, with under one elapsed day, it shows no estimate. A failed billing read gives no estimate. The test 'actions run-out estimate' in tests/ops-tokens.test.mjs covers these."
    check:
      command: "grep -q 'actions run-out estimate' tests/ops-tokens.test.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC6
    done: true
    covers: regression-test
    text: "A repository-scoped Actions budget is read as well as the organization's. With an organization budget that does not stop usage and a repository budget with `prevent_further_usage` for the current repository, whose net has reached its amount, the pane says that repository's usage is blocked, `orbit chain headroom` in that repository gives `headroom-actions-budget` as a block, and the drain holds. The same reading from another repository's checkout does not block it. An organization budget with no budget row for the repository behaves as it does today. The test 'actions repository budget' in tests/ops-tokens.test.mjs and in tests/headroom.test.mjs fails on the code before the fix."
    check:
      command: "grep -q 'actions repository budget' tests/ops-tokens.test.mjs && grep -q 'actions repository budget' tests/headroom.test.mjs && node --test tests/ops-tokens.test.mjs tests/headroom.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC4
    done: true
    text: "docs/CONFIG.md and docs/OPS-MENU.md describe `github.includedUsd`, the allowance line, the gross split, the run-out estimate and repository budgets, and CHANGELOG.md says under [Unreleased] what the next `orbit update` changes and that unsetting the key drops the percentage."
    check:
      command: "grep -q 'includedUsd' docs/CONFIG.md && grep -q 'includedUsd' docs/OPS-MENU.md && grep -qs 'includedUsd' CHANGELOG.md changelog.d/t-mw3d1huooo2t.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.070927, session: 42c1cb43-edd0-49e6-a98d-677448ba047e, usage: { input: 76, cache_creation: 202068, cache_read: 5519194, output: 67512 }, context_pct: 21.7 }
---

TOKENS read 0% for Actions while about 90% of the month's allowance was gone, and nothing warned the operator until they looked at
GitHub's own page. In the first 4.3 days of November the reading was gross $268.88, discount $269.29, net $0, budget $200.

The cause, read from the code: `ops/tokens.mjs:444` builds the `actions $` window from net against budget, so usage the allowance
covers counts as nothing. Lines 660 and 661 list only repositories and runners with net above 0, so the split disappears too, and
the reading keeps net alone for each. `chain/headroom.mjs:397` warns at 80% of that same figure, so BATCH's pre-flight stays quiet as well.
The allowance is not in the billing responses Orbit reads, so its size comes from a new machine-file key, `github.includedUsd`. In October the
discount was $300.01, which matches 50,000 minutes at $0.006. This is the size to expect, not a default to hard-code: a plan differs per account.

Keep net against budget as it is for the block: a spent budget still blocks. This task only adds warning earlier. Reproduce on the parent commit first,
per the kind's steps. Fixtures name no real repository.

Operator decision (2026-11-05): drastically reduce the CI done in Orbit and keep the landing cadence up for the product repository, a real product. The task must properly explore other options before a path is committed, so the earlier choices (GitHub-hosted with optimisations, a full run on main twice a day) stand as candidates and are not settled. Considered: the ceiling of $500 a month across the organization still stands.

Operator decision (2026-11-05): until the options report lands, protect the product by giving Orbit its own hard-stop Actions budget (about $100 for the rest of November), making the organization budget alert-only or high enough not to stop usage, and holding Orbit's programs and drains. This replaces the earlier $500 organization budget at half pace. Considered: also turning off macOS on Orbit pull requests, keeping the earlier answer, no interim change.

Those decisions need each repository's share to be visible, which is why the split is in scope. They also make a repository budget the real stop, and Orbit cannot see one:
`billingReading` in `ops/tokens.mjs` keeps only the budget whose `budget_scope` equals the billing scope, so Orbit's cap could be reached with `blocked` false, and BATCH and the drain
would launch work into CI that cannot run. Check against a live answer how the budgets API names the repository entity, and whether a repository budget counts usage the allowance covers
(GitHub's pages do not say; https://docs.github.com/en/rest/billing/budgets). T-MW2AL9ESA57W (later-page budgets) is adjacent and may land first; T-MW3D1IG4VN7T (the options report) uses the same figures.

## Cause (recorded by the fix)

Reproduced on parent 69ae5e67: `node --test --test-name-pattern='actions (allowance|gross split|run-out estimate|repository budget)' tests/ops-tokens.test.mjs tests/headroom.test.mjs tests/drain-stop.test.mjs` failed all 12 new tests; the pane read `actions $ 0% $0 of $200` with no `top:` or `runners:` line.

Hypothesis, confirmed: every Actions figure derived from net (`ops/tokens.mjs` `netBy`, the `actions $` window, `chain/headroom.mjs` `pct`), so usage the allowance covers counted as nothing; and `billingReading` selected only the budget whose `budget_scope` equals the billing scope, so a repository budget was invisible. The tests pass with discount and gross kept beside net and repository rows read, while every existing net-against-budget block test stays as it was. The block's rule did not change.

Live check (2026-11-06, `organizations/<org>/settings/billing/budgets`): rows carry `budget_scope` and `budget_entity_name` (the organization's name for an organization budget). The account had four organization budgets and no repository budget, so a repository row could not be observed, and creating one is a billing write this task does not own. GitHub's REST page says the entity is "The repository name, or owner/repo", so both forms match. Its budgets page says a budget applies to metered usage and "paid use", which supports net; it does not say so of repository budgets outright, and that stays unverified until one exists. If such a budget proves to count covered usage, `budgetSpent` is the one place to change.

Agent decision (2026-11-06, yolo): the allowance's figure is the discount, not gross. Why: the discount is what the allowance actually covered, it stops at the plan's size (live: $300.00 with gross $364.14), and the reported month reads 90% either way. Alternatives: gross (rejected: it runs past 100% into paid usage, so it overstates the allowance); net subtracted from gross (rejected: the same figure with rounding, and the reported month has discount above gross).

Agent decision (2026-11-06, yolo): the allowance window is warn_only, so a full allowance is amber and never the red stop level. Why: nothing stops when it fills, the task only adds warning earlier, and a red TOKENS row would claim a stop. Alternatives: the ordinary thresholds (rejected: 95% would read as a stop); cap its percentage below stop (rejected: it would misstate the figure).

Agent decision (2026-11-06, yolo): keep the code `headroom-actions-budget` for the allowance warning. Why: program admission already leaves that code's warnings out of a hold, so an allowance warning cannot hold a lane. Alternatives: a new code (rejected: every consumer would need to learn it, and a missed one would hold lanes); no pre-flight warning (rejected: AC1 asks for it).

Agent decision (2026-11-06, yolo): the changelog text lands as the fragment `changelog.d/t-mw3d1huooo2t.md`, and AC4's check now accepts it there or in CHANGELOG.md. It reaches [Unreleased] at the next `orbit changelog compile`. Why: AGENTS.md requires a fragment and `orbit changelog check` refuses a pull request that folds its own, since only fragments already in the base may be folded, so the check as written could not pass in this pull request; the repository's rules override the task. Alternatives: compile in this pull request (rejected: `orbit changelog check` refuses it, tried and undone); mention the key elsewhere in CHANGELOG.md to satisfy the grep (rejected: it passes the check without saying what the criterion asks); a second pull request just to compile (rejected: another full main run while Actions spend is the problem, for text the next compile folds anyway).
