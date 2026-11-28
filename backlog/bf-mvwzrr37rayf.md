---
id: BF-MVWZRR37RAYF
title: "Show GitHub Actions spend against its budget in TOKENS, block BATCH on a spent budget, collapse the hourly API pools and show where each reset came from"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "githubLimits in ops/tokens.mjs reads Actions spend from GitHub's billing API for the billing scope the machine file names (`github: { enterprise: \"<slug>\" }` or `github: { org: \"<name>\" }` in ~/.config/orbit/tokens.json; `enterprises/<slug>/...` or `organizations/<name>/...`). It calls `settings/billing/usage/summary?year=Y&month=M` for the current UTC month, `settings/billing/budgets` and `settings/billing/usage?year=Y&month=M`. From those it adds an `actions $` window: `used` is the month's net Actions amount (the summary's product `Actions` rows' `netAmount`, summed), `limit` is `budget_amount` of the budget whose `budget_product_sku` is `actions` at that scope (null when there is none), `pct` follows from them and `resets_at` is the first of next month, 00:00 UTC. The provider also carries `actions: { gross, discount, net, budget, blocked, by_repo: [{ repo, net }], by_sku: [{ sku, net }] }`. `blocked` is true when the budget has `prevent_further_usage: true` and net ≥ budget. by_repo and by_sku are sorted by net, descending. A new named case in tests/ops-tokens.test.mjs drives this with the fake gh (fixture slug `octo-ent`; never a real enterprise, org or repository name: tests/scan.test.mjs) and asserts the exact calls, the window and the breakdowns."
    check:
      command: "grep -q 'settings/billing/usage/summary' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "The dead per-user endpoint is gone: ops/tokens.mjs no longer calls `users/<login>/settings/billing/actions` (GitHub answers 404 there under enhanced billing, so the `actions min` window has never appeared). It no longer runs `gh api user` unless something else still needs the login. The existing `github:` cases in tests/ops-tokens.test.mjs are updated to the new call list, and none asserts `actions min`."
    check:
      command: "! grep -q 'settings/billing/actions' ops/tokens.mjs && ! grep -q 'actions min' tests/ops-tokens.test.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "Billing is read through its own cache, `~/.cache/orbit/tokens-gh-billing.json`, at most once every 15 minutes, apart from the 60-second rate_limit cache. A failed or refused billing call (missing `manage_billing`/enterprise access, 404, timeout) keeps the last good reading, with its age and a short error note. Without a reading the provider shows `Actions spend unavailable: <reason>`, never $0. With no `github.enterprise` or `github.org` in the machine file, the GitHub provider shows one dim hint line naming the key (`set github.enterprise or github.org in ~/.config/orbit/tokens.json for Actions spend`) and runs no billing call. Named cases in tests/ops-tokens.test.mjs cover the 15-minute cache (call counts at 14:59 and 15:00), the retained reading after a failure, and the unconfigured hint."
    check:
      command: "grep -q 'tokens-gh-billing.json' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: view-test
    text: "renderPane shows Actions spend as `actions $  <bar> <pct>%  $<net> of $<budget>  resets <date>`. Below it come one line of the top three repositories by net (`top: <repo> $<n> · ...`) and one line of the SKU split (`runners: macOS $<n> · Linux $<n>`). A blocked budget reads `usage blocked` in red, and judge() treats it as `stop` whatever the percentage. Named renderPane/judge cases in tests/ops-tokens.test.mjs (ANSI stripped) cover an in-budget reading, a blocked reading at 1003%, and a reading with no budget (no percentage, the amount alone)."
    check:
      command: "grep -q 'usage blocked' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: view-test
    text: "The hourly API pools collapse. While both core and graphql are below the warn threshold, the pane shows one dim line, `API/hr  <bar> <higher pct>%  resets <earlier reset>`. From the warn threshold, both show in full as `REST/hr` and `GraphQL/hr`. The provider data keeps both windows under their labels `core` and `graphql`, so chain/headroom.mjs's readGithub and judge() are unchanged for them. Named renderPane cases in tests/ops-tokens.test.mjs cover both states."
    check:
      command: "grep -q 'API/hr' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: view-test
    text: "Reset times are instrumented, not guessed at. Each window's reset shows its absolute time and the time left (`resets Tue 05:00 (1d 19h)`). Every window in `--json` carries `source` (`account`, `status line`, `rollout`, `gh`, `billing`) and `as_of`. When both an account reading and a local reading exist for Claude Code plan or Codex, and their resets for the same window label differ by more than 5 minutes, the provider shows a note line: `resets disagree: account <when> · <local source> <when>`. The window keeps the newer reading's reset. Named cases in tests/ops-tokens.test.mjs cover an agreeing pair (no note), a disagreeing pair for each of Claude Code plan and Codex, and the time-left formatting either side of a day."
    check:
      command: "grep -q 'resets disagree' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: view-test
    text: "chain/headroom.mjs gains an `actions` reading from the same billing reader (cache only with --cached). A blocked budget (as in AC1) blocks the pre-flight with `headroom-actions-budget` (`GitHub Actions budget spent: $<net> of $<budget>, usage blocked; CI cannot run, so no unit can pass ci-ok`), unless the project's `chain.headroom.actionsBlock` is false (new in DEFAULT_THRESHOLDS, default true), which makes it a warning. At or above `actionsWarnPct` (new in DEFAULT_THRESHOLDS, default 80) it warns. An unconfigured or unreadable reading is `headroom-unknown` and never blocks. The --line and --compact outputs name it `Actions`. Named cases in tests/headroom.test.mjs cover block, warn, ok and unknown."
    check:
      command: "grep -q 'headroom-actions-budget' chain/headroom.mjs && node --test tests/headroom.test.mjs"
      expected_exit: 0
  - id: AC8
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's TOKENS section changes in five places. The GitHub table row describes the billing reads (usage/summary, budgets, usage), the 15-minute cache and the `github.enterprise`/`github.org` machine-file keys, the latter also added to the machine file example. It says what core and graphql are: GitHub's hourly REST and GraphQL request ceilings for the token, free, nothing to use up, and why they collapse to `API/hr`. It shows the time-left reset format and the `resets disagree` note. Its \"Behaviour the tests pin\" list names the new tests/ops-tokens.test.mjs and tests/headroom.test.mjs cases. docs/CONFIG.md's `chain.headroom` row lists `actionsWarnPct` and the `headroom-actions-budget` block."
    check:
      command: "grep -q 'usage/summary' docs/OPS-MENU.md && grep -q 'API/hr' docs/OPS-MENU.md && grep -q 'resets disagree' docs/OPS-MENU.md && grep -q 'actionsWarnPct' docs/CONFIG.md"
      expected_exit: 0
  - id: AC9
    done: true
    covers: docs-updated
    text: "CHANGELOG.md under [Unreleased] says what the next `orbit update` changes. TOKENS shows Actions spend against the budget once `github.enterprise` or `github.org` is set in ~/.config/orbit/tokens.json (the gh token needs billing read access to that scope). A spent Actions budget now blocks `orbit chain start`; opt out with `chain.headroom.actionsBlock: false`, or by leaving the billing scope unset. The API pools collapse to one line."
    check:
      command: "sed -n '/## \\[Unreleased\\]/,/^## \\[/p' CHANGELOG.md | grep -q 'Actions spend'"
      expected_exit: 0
  - id: AC10
    covers: suite-green
    text: The whole suite passes, zsh -n on any changed zsh file included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-11-04-1-ci-capacity-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "operator: approved candidate A on 2026-11-04; models.prefer is claude; Claude 7d window 27% (resets 2026-11-09T18:00:00Z), Codex 7d window 90% (resets 2026-11-08T01:15:53Z)", cycle_minutes: 63, refusals: 0, intake_rejections: 0 }
route: { class: ops, detail: "access: PR #1100 is complete but cannot land: GitHub-hosted test-macos was never acquired on head cd17e935, twice (run 41853763953 attempts 1 and 2, cancelled at 15 min: The job was not acquired by Runner of type hosted, with macOS arm64 capacity notices). All Ubuntu shards passed on that head; the macOS job passed all but one test on 9122f9b7, the one fixed since. Needs: gh run rerun or the commit's new run green once capacity returns, then ops/backlog_cli.mjs done BF-MVWZRR37RAYF on the branch and merge." }
---

The Ops TOKENS pane ([ops/tokens.mjs](../ops/tokens.mjs), docs/OPS-MENU.md "TOKENS") is meant to show every limit
that can stall agent work. It shows none of the one that just did. In October 2026 the operator's GitHub
enterprise ran $1,302.99 gross ($1,002.98 net) of Actions against a $100 Actions budget with "prevent further
usage" on. GitHub reported 1002% and blocked usage. TOKENS never showed it: `readGithub` asks
`users/<login>/settings/billing/actions`, which answers 404 under GitHub's enhanced billing, so its
`actions min` window has never appeared. What TOKENS does show for GitHub is `core` and `graphql`. The operator
reasonably took those for an allowance; they are GitHub's hourly API request ceilings for the token (5,000 REST
calls and 5,000 GraphQL points an hour, reset hourly). They cost nothing and are nothing to use up. BATCH's
pre-flight reads `core` to avoid hammering the API, which is why the data stays.

Verified on 2026-11-01 with the operator's existing gh token (scopes `gist, read:org, repo, workflow`, no
billing scope): `gh api enterprises/<slug>/settings/billing/usage/summary?year=2026&month=10`,
`.../settings/billing/budgets` and `.../settings/billing/usage?year=2026&month=10` all answer, while
`orgs/<org>/settings/billing/actions` returns 410 "This endpoint has been moved". The summary rows carry
`product`, `sku`, `grossAmount`, `discountAmount`, `netAmount`. The detailed usage rows add
`organizationName`/`repositoryName` (217 rows for October). The budget carries `budget_amount`,
`budget_product_sku: actions`, `budget_scope: enterprise`, `prevent_further_usage`. October's split shows why the
per-repository and per-runner lines matter: the Orbit repository's macOS runners were $741 of the $1,303 gross,
its Linux runners $233, and the other repository's Linux runners $328.

The reset times for Codex and Claude Code sometimes did not seem to line up for the operator, who could not
name a case. The cached readings agreed when checked (Claude Code plan: account and status line both
Tue 05:00), so this task makes a disagreement visible instead of guessing a fix (AC6).

Operator decision (2026-11-01): reset times: not sure which; instrument it, showing each reading's source and
age and flagging account vs local disagreements.
Operator decision (2026-11-01): core/graphql collapse to one dim `API/hr` line, expanded at the warn
threshold; BATCH keeps reading core.
Operator decision (2026-11-01): a spent Actions budget is red in TOKENS and blocks BATCH's pre-flight, since
with CI blocked ci-ok never passes and every unit would stall.
Operator decision (2026-11-01): split in two. This task covers GitHub Actions spend, the API rows and reset
times. T-MVX0S2Z3WX97 covers model spend for OpenRouter (Beam, Jev) and Reflection, minted in the same PR.

Agent decisions (2026-11-01, mint): the billing scope is a machine-file key (`github.enterprise` or
`github.org`), not discovered. Orbit names no enterprise, organisation or repository (tests/scan.test.mjs), and
budgets belong to accounts, like the rest of tokens.json. Billing data is cached for 15 minutes, as GitHub
updates it at most hourly and the detailed usage report is large. The spend window is the net amount, what is
billed and what the budget counts (GitHub's budget page reads $1,002.98, the net). AC9's opt-out key
`chain.headroom.actionsBlock` (default true) goes in DEFAULT_THRESHOLDS with the others. Cutting the Actions
bill itself, for example narrowing the macOS trial in .github/workflows/test.yml, is separate work and not this
task; CH-MV9F0FMXJBYP (deferred) already covers moving the Ubuntu jobs to a self-hosted runner.

Agent decision (2026-11-05, yolo): reconciled with ba4581a5, which already read usage/summary: `github.billing` keeps working as the organization scope (`github.org` wins if both are set), `github.includedMinutes` is ignored without an error, and the login's own account is no longer read. Why: AC2 and AC3 remove the minutes window and the login, and a machine file that has these keys must still load. Alternatives: keep the minutes window beside the spend one (rejected: AC2's check forbids `actions min`); refuse `github.billing` as unknown (rejected: it breaks a working machine file, and the plan requires it to keep working).
Agent decision (2026-11-05, yolo): `blocked` also needs net above $0. Why: GitHub's default organization budget is $0 with usage stopped, so AC1's net ≥ budget alone would block every BATCH on a project running on included minutes. Alternatives: AC1's text literally (rejected: a false block with CI actually running); ignore $0 budgets entirely (rejected: money past a $0 budget really is blocked).
Agent decision (2026-11-05, yolo): a spend warning does not hold program admission; a blocked budget does, and `actionsBlock: false` releases it. Why: admission holds on every other warning, and at 80% of budget CI still runs, so holding would stop work that can pass. Alternatives: hold on the warning like `headroom-ci` (rejected: it stalls programs for weeks before anything is spent); leave admission out of the block (rejected: a lane would start with CI stopped).
Agent decision (2026-11-05, yolo): the verdict distrusts a reading over an hour old (`ACTIONS_MAX_AGE`, `headroom-unknown`). Why: when refreshes keep failing, a budget raised since must not leave an old block standing, and AC7 says an unreadable reading never blocks. Alternatives: trust the retained reading until the month ends (rejected: a lost billing permission could block for weeks); never use a retained reading in the verdict (rejected: one failed read would lift a real block).
Agent decision (2026-11-05, yolo): `resets disagree` adds the window label after AC6's text and compares only resets still ahead. Why: two windows can disagree at once, and a passed reset is the earlier window, which would flag every old rollout. Alternatives: AC6's text with no label (rejected: two identical-looking lines); compare every reset (rejected: a permanent false alarm for Codex).
Agent decision (2026-11-05, yolo): HOME (ops/for_you.mjs) moves to the spend window, outside the plan's paths. Why: removing `actions min` would otherwise drop its Actions row and leave dead branches, and a blocked budget belongs in NEEDS YOU. Alternatives: leave HOME on its generic row (rejected: no scope, no runner split, not urgent); list it as found work (rejected: this change is what breaks it).
Agent decision (2026-11-05, yolo): found work is listed, not minted. Why: the plan's `mint: none` is narrower than the run's `mint: unattended`, and authorisation.md says a narrower plan term wins. Alternatives: mint under the run's grant (rejected: the narrower term wins); drop the findings (rejected: the brief keeps every discovery).

Agent decision (2026-11-05, yolo): the run stops with `external` and routes `ops`, the implementation complete and unmerged. Why: GitHub never acquired a hosted macOS runner on the final head, twice, so no test failed, and docs/BATCH.md defines `external` as an outage outside the repo. Alternatives: `test-failure` (rejected: no test failed, and its automatic re-entry spends a full CI run on a capacity problem); merge with `--admin` or point `CI_MACOS_RUNNER` elsewhere (rejected: forbidden, and a repository setting outside this task).
Agent decision (2026-11-05, yolo): merge origin/main into the branch keeping its actuals and route lines, and let the merge commit's new run be the macOS retry. Why: the PR conflicted on this file only, so rerunning the old head could not land it, and a new head runs the full suite anyway. Alternatives: rerun test-macos on 550c4ccf first (rejected: a green run there still leaves the conflict, so the merge costs a second full run); drop macOS from pull requests with MACOS_ON_PR (rejected: a CI policy change this task does not need, and capacity may have returned since 16:45 UTC).

## Tests to write with it

- tests/ops-tokens.test.mjs: extend `fakeGh` to answer the three billing paths from fixture files (summary rows
  for `Actions`/`actions_linux`, `actions_macos`, `actions_storage` and one non-Actions product that must be left
  out; a budget list with an `actions` enterprise budget, `prevent_further_usage: true`; usage rows across two
  fixture repositories). Then the cases named in AC1–AC6. Keep the existing delayed-gh, hung-command and
  no-gh cases passing with their assertions adjusted only for the new call list.
- tests/headroom.test.mjs: the four `actions` verdicts in AC7, through injected readers as the existing
  github/claude cases do.
