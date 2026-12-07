# Bugbash ladder: more attempts and an escalation ladder, scoped to bugbash drains

Task T-MXAB59JRSQSG, initiative T-MXAB5A9S9HAV. This note is the design the implementation follows (V2, after the
Socrates panel below). The operator-facing description is docs/BUGBASH.md, "Bash".

## Problem

Every drain and every Router recovery stopped after two worker attempts. The cap was written in six places:

- `lib/router/attempts.mjs` `recoveryDecision`: `state.attempts.length >= 2` held; `activation.recovery.max_attempts !== 2` held.
- `lib/router/attempts.mjs` `drainPinnedRecoveryDecision`: the same two holds, and the successor had to be the pinned profile.
- `lib/router/attempts.mjs` `beginAttempt`: threw at `>= 2`, required `recovery.attempt === 2` and a single `RECOVERY[from]` edge.
- `lib/router/modes.mjs` `isException`: a G5 exception counted only with `max_attempts === 2`.
- `ops/dispatch_headless.mjs` `completeWorker`: handed off to a successor only when `state.attempts.length === 1`.
- `ops/drain.mjs` `classify`: `mine.length >= 2` was `failed`; a failed-CI retry needed `mine.length < 2`.

Three more gaps made an approved bugbash policy inert even with the cap lifted:

- `verifyCompletion` ran only `node --test tests/*.test.mjs` criteria, so the minted regression criterion
  (`node --test <t> && ! grep -q bugbash-pending <t>`) was never checked, and a `todo` test exits 0 anyway.
- `completeWorker` recorded `paid_usd` only for paid runs, so a subscription rung's list-price `cost_usd` never reached
  the attempt store; `spendOf` in `ops/drain.mjs` adds 0 for a null cost.
- No landing guard looked at a reproducer.

The operator decided (2026-12-05) that a bugbash initiative's bugs get more attempts, climbing a ladder of models to
the frontier, then go to the operator. That is a scoped exception to the routing spec's two-attempt allowance
(2026-11-16 remediation) and to "cascades stay off" (amendment 2026-11-05: item 1 says it, item 4 keeps recovery
routing manual). Every other drain keeps both. The method and its proposed defaults are in
docs/research/bugbash-method.md, "Recommended default escalation ladder and budgets"; where this note departs from
that proposal, it says so and why.

## Design

### When the ladder is open

`bugbashContext({ main, task, state, now, env, drain })` in `lib/router/attempts.mjs` is re-read before every rung, by
`recoveryRoute` and `beginRouted` in the dispatch and by `bugbashState` in the drain. It returns null for a task in no
bugbash initiative (nothing changes), and is in force only when all of these hold:

1. **Policy.** The task is a member (`depends_on`) of exactly one open EN carrying a `bugbash:` block with a usable
   policy (`maxAttempts`, `ladder`, a positive `rungReserveUsd` per rung, `budgetUsdPerBug`, `budgetUsdPerBash`). A
   policy without `ladder` takes `bugbash.ladder` (new in `plugin/lib/config.mjs`; default `[hydrogen-sub-xhigh,
   opus-high, neon-sub-xhigh, astra-high]`).
2. **Reproducer.** The member's own criteria name its pending reproducer. An RS member, or a re-triaged BF whose
   criteria do not (approval appends a section to an existing BF without adding the criterion), keeps two attempts.
3. **Drain.** The launch is the initiative's own drain: `ORBIT_DRAIN_ID` equals the initiative's id in lower case,
   as `orbit drain` sets it for its dispatches and the monitor inherits. A standalone dispatch of a member, or another
   drain holding it, keeps two attempts.
4. **Exception.** A current bugbash exception for that initiative, whose `ladder` equals the policy's, and the policy's
   own `exceptionExpires` not passed: the earlier of the two expiries ends it.

Then the cap is `min(policy.maxAttempts, exception.maxAttempts)`; otherwise it is two and every existing rule applies.

### The exception record

A new grant kind, `bugbash`, in `lib/router/grants.mjs`, stored in `.orbit/router/bugbash-exceptions.json` with the
same history (`grants.jsonl`), lock and field-by-field checks as every grant. It is kept out of `request.mjs` `STORES`,
so no route request reads or depends on it.

```json
{ "id": "bugbash-1", "gate": "G5", "surface": "bugbash", "scope": "bugbash-ladder", "policy": "orbit-best-guess-v2",
  "verdict": "excepted", "seat": "operator", "initiative": "EN-…", "maxAttempts": 4,
  "ladder": ["hydrogen-sub-xhigh", "opus-high", "neon-sub-xhigh", "astra-high"],
  "authorized_by": "operator", "reference": "seedling 2026-12-05 decision 3", "expires_at": "2026-12-15T00:00:00.000Z" }
```

- `orbit router grant bugbash --initiative <EN> --max-attempts <n> --ladder <id>... --reference <ref> --expires <date>`,
  refused inside an agent session as every grant is. `maxAttempts` is 2–8 and at most the ladder's length; each rung a
  current, unretired profile; expiry at most 30 days out.
- A later record for the same initiative supersedes the earlier at once; `orbit router grant withdraw bugbash <id>`
  ends it. The history keeps both.
- Which check reads it: `bugbashException` runs `gateGaps({ G5: record }, { surface: 'bugbash' })`, and
  `modes.isException('G5', r)` accepts the `bugbash-ladder` scope, so shape and expiry are enforced like any gate
  exception. The predecessor harness's own G5 from the activation is still required by `recoveryStop`, unchanged.
- `grant show` prints it `G5 excepted, not passed`; it is never `pass`.

### Ladder mechanics

- **Rungs.** The next attempt runs on the first rung above the last one run whose profile the Router finds eligible
  now (`nextRung`); a rung not eligible (not activated, not ready, not qualified for the task's consequence) is skipped
  without spending an attempt and named in the reason. The climb ends when the cap is reached or no rung above is
  eligible (`bugbash-exhausted`). This follows the method's "Ineligibility" rule; V1 held instead, which would have
  stalled every high-consequence bug at a low rung.
- **Choice.** The policy's rung replaces the single `RECOVERY[from]` edge; under `--provider auto` the rungs cross
  vendors as the operator ordered them.
- **Record.** `beginAttempt` re-verifies the exception id, the rung (above the last) and that the profile is the
  ladder's at that rung, then records `rung`, `profile` and `bugbash` on the attempt. Without the ladder it allows
  only attempt 2 on a `RECOVERY` edge, as before.
- **Pin.** An explicit `--profile` pin keeps precedence: `drainPinnedRecoveryDecision` allows the ladder's attempts on
  the pinned profile, with its budget, and never climbs. The operator's pin is a choice over routing, so Decision 2A's
  cross-vendor rule (a routing rule) does not override it.
- **Scheduling.** Only the drain launches rungs. Under an in-force ladder `completeWorker` records the rung's outcome
  (with its list-price `cost_usd`, and a challenge when the worker made one) and starts nothing, so the drain's note,
  `STOP`, worker limit and budget apply to every rung and no rung runs untracked. The drain's dispatch reaches
  `recoveryRoute`, which hands the rung the earlier rungs' diagnostics, branch and pull request. Outside the ladder,
  `completeWorker` keeps its one handoff.
- **Holds.** Today's stops still stop the climb: live predecessor, closed or merged PR, CI pending or unknown, a
  failure that is not a verified implementation failure.

### Challenge and reproducer integrity

- A rung challenges the reproducer by recording its final state (`orbit dispatch record`) with a `next_action`
  starting `reproducer-challenged:` and its evidence. `completeWorker` records failure class `reproducer-challenged`;
  `recoveryStop` holds with that stop and the drain blocks the task for the operator.
- `plugin/lib/bugbash-reproducer.mjs` (plugin-side, regex only, since the plugin's cached copy has no `lib/` or
  `node_modules`) recognises the pending criterion in any test folder, digests the test with its marker option removed
  plus the reproducer it runs, and judges landing.
- `freezeAcceptance` uses that digest, so un-marking keeps it and `verifyCompletion` runs the test: still marked, or
  un-marked but not executed and passing (todo, skipped, failing), is a verified `local-code-error`; a changed
  assertion or reproducer is `reproducer-altered`, which stops the climb.
- Landing: the rule guard's `gh pr merge` (only where the base holds a pending reproducer, so other merges cost one
  `git grep`) and the lander's `nextBatch` refuse a head whose change closes a bugbash member, or touches its pending
  test, while that test is still marked, edited, or not reached by the project's test command. The rule guard also runs
  the test on the head from the worktree at that head and requires it executed and passing. The lander takes the
  pinned head's green `ci-ok`: an un-marked test is a changed file, and the pre-screen runs every changed test file.
  `ops/land_path.mjs` re-checks only a record `nextBatch` built for the same pinned head and base, so the verdict holds.

### Budget

`rungBudget` reserves the chosen rung's `rungReserveUsd` (list-price dollars) before it launches:

- the bug's spend plus the reserve within `budgetUsdPerBug`;
- the bash's spend plus the reserve within `budgetUsdPerBash`, with every rung still launching or running counted at
  its reserve, so two bugs cannot both pass against the same last dollars;
- for a paid profile, the machine ledger's `remaining_usd` (`lib/router/budget.mjs`; the US$25 target and US$75
  ceiling unchanged; the launch still reserves there).

A rung's spend is its paid cost, else its reported list-price `cost_usd` (Claude and Antigravity report one, on
subscriptions too). A rung of this bug that reported none, with no rate to price its tokens, holds the next rung
(`cost-unknown-budget-hold`), as AC5 and the 2026-12-07 operator decision require; in the bash's total it counts at its
reserve. Neither `budget-exhausted` nor the hold escalates: both route.

### Drain

- `bugbashState` gives `classify` each member's cap, rungs used, live rung, stops and budget. The cap replaces both
  `2`s. A reproducer stop blocks the task whatever its pull request shows; a budget stop blocks only where a climb
  would come next (retry, failed-CI retry, first launch), so a green pull request is still waited on. A spent ladder is
  `failed` with `bugbash_exhausted`. Each routed member gets a failure packet, `packets/<task>.json`, listing every rung.
- `--check` prints per member its rung, next profile, attempts left and budget left (bug and bash).
- `noteFor` carries the policy, `packs/implement-bugfix.md`, `plugin/skills/systematic-debugging/SKILL.md`, the
  pending reproducer rule and every earlier rung.
- `report.json`/`REPORT.md` gain `bugbash.rungs`: per rung, attempts, landings, eligible failures, attempted
  escalations and verified rescues by the next rung (`rungMetrics`).
- An ordinary initiative, or the member in another drain: `continue once, then fail` unchanged.

```mermaid
flowchart LR
  F[rung stops] --> V{verified implementation failure?}
  V -- no: infra, requirements, CI pending, live predecessor --> H[hold]
  V -- reproducer-challenged / reproducer-altered --> O[operator, failure packet]
  V -- yes --> E{own drain, exception in force, under the cap?}
  E -- no --> O
  E -- yes --> R{an eligible rung above?}
  R -- no --> O
  R -- yes --> B{bug, bash and machine budget; cost known?}
  B -- no --> O
  B -- yes --> L[drain launches that rung with every earlier rung's diagnostics, branch and PR]
```

## Risks

- The ladder is an authorized, unproven experiment: `excepted` is permission, not effectiveness. Orbit has recorded
  no recovery launch to measure one rung against another; `bugbash.rungs` in the drain report is how the rescue rate
  will be measured.
- A Codex rung reports no cost and Orbit has no rate for its tokens, so its own bug cannot climb past it. The default
  ladder puts it on the top rung; a ladder that puts it lower (the method's `sol-medium` fallback) stalls after it.
  Pricing Codex tokens would lift that.
- Two members launched in the same instant could both pass the bash check before either records its attempt; the
  drain launches one at a time, with spacing, so the window is a restart race only.
- A re-triaged BF climbs only once its criteria name its reproducer; until `orbit bugbash approve` adds that
  criterion, such a member keeps two attempts.
- `orbit chain briefs-report` does not yet read per-rung outcomes; the drain report does.

## Adversarial review

| Reviewer | Status | Reason | Model | How it ran | Critique |
| --- | --- | --- | --- | --- | --- |
| codex | ran |  | gpt-6.2-astra | codex exec, read-only, one turn, astra-62-high | ~/orbit-dev/.orbit/reviews/claude-worktrees-feat-t-mxab59jrsqsg-drain-a-bugbash-initiative-under-its-own-docs-superpowers-specs-2026-12-08-bugbash-b35fa00f1f.socrates-codex.md |
| claude | ran |  | claude-opus-5-5[1m] | claude -p, read-only, one turn, opus-high (fallback from fable-high: not in the current activation) | ~/orbit-dev/.orbit/reviews/claude-worktrees-feat-t-mxab59jrsqsg-drain-a-bugbash-initiative-under-its-own-docs-superpowers-specs-2026-12-08-bugbash-b35fa00f1f.socrates-claude.md |
| antigravity | ran |  | gemini-4-carbon-high | /usr/bin/sandbox-exec, scratch checkout, high effort, carbon-sub-high | ~/orbit-dev/.orbit/reviews/claude-worktrees-feat-t-mxab59jrsqsg-drain-a-bugbash-initiative-under-its-own-docs-superpowers-specs-2026-12-08-bugbash-b35fa00f1f.socrates-antigravity.md |

| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | Accepted | ## Design | The ladder is in force only in the initiative's own drain (ORBIT_DRAIN_ID), and the earlier of the policy's exceptionExpires and the grant's expiry ends it; tests cover a standalone dispatch and another drain | codex | none | Membership does not prove the launch came from the bash; policy expiry ignored |
| F2 | Accepted | ## Design, ## Risks | Only a member whose criteria name its pending reproducer climbs; RS members and re-triaged BFs keep two attempts | codex, antigravity | none | Re-triaged BFs and RS members have no pending criterion |
| F3 | Accepted | ## Design | The lander relies on the pinned head's green ci-ok, whose pre-screen runs every changed test file, plus the un-marked, unaltered, discovered checks; the rule guard runs the test itself | codex | Codex asked for separate executed-test evidence on the lander; the pre-screen rule already supplies it | Lander must require head-bound execution evidence |
| F4 | Accepted | ## Design, ## Risks | rungBudget counts rungs still launching or running at their reserve in the bug and bash totals | codex | none | Two bugs can spend the bash's last reserve concurrently |
| F5 | Accepted | ## Design | Ineligible rungs are skipped without spending an attempt, per the method's Ineligibility rule | claude | V1 held instead | Holding on an ineligible rung stalls high-consequence bugs at rung 1 |
| F6 | Rejected | ## Design | AC5 and the operator decision of 2026-12-07 require estimate-or-hold for a null-cost rung, which is later than the method's proposal; the bash total counts an unknown rung at its reserve | claude | Claude follows the method's reserve-charge rule; the minted AC5 says hold | Unknown cost should be charged at the reserve and climb |
| F7 | Accepted | ## Design | Stated which check reads the record: bugbashException runs gateGaps with surface bugbash; the predecessor's per-harness G5 is still required | claude, antigravity | none | gateGaps with surface harness never reads a bugbash-surface record |
| F8 | Rejected | ## Design | AC1 and AC3 require the pinned path to change its cap with the pin keeping precedence; an operator's explicit pin is a choice over routing, and it never climbs | claude | Claude would leave pinned multi-attempts out of v1 under Decision 2A | Same-profile retries break Decision 2A |
| F9 | Accepted | ## Design | The exception's maxAttempts is bounded by the ladder's length at record and at isException | claude | none | Exception range looser than the policy |
| F10 | Accepted | ## Design | Stated that the rung replaces the RECOVERY edge and what beginAttempt re-verifies | claude | none | beginAttempt's RECOVERY edge check must be addressed |
| F11 | Accepted | ## Design | Only the drain launches rungs; completeWorker records the rung and starts nothing under an in-force ladder | antigravity | none | completeWorker and the drain both launching rungs splits scheduling |
| F12 | Accepted | ## Design | The bugbash store is kept out of request.mjs STORES, and a later record supersedes | antigravity | none | Adding to STORES breaks route requests; clash refusal blocks a later record |
| F13 | Accepted | ## Problem, ## Design | completeWorker records the rung's list-price cost_usd on the attempt | antigravity | none | Subscription runs never record cost on the attempt |
| F14 | Accepted | ## Design | The plugin module parses criteria with regular expressions and no yaml import | antigravity | none | plugin/lib cannot import yaml |
| F15 | Rejected | ## Design | land_path re-checks only a record nextBatch built for the same pinned head and base, so the reproducer verdict cannot change; a moved head rebuilds | antigravity | none | land_path fastForward and mergeDirect are not gated |
| F16 | Accepted | ## Problem | Corrected the count to six and the amendment items | claude, antigravity | none | Citation errors |

**Synthesis:** All three seats agreed the problem is real and the operator has settled the product decision; they
differed on how the V1 note would fail in execution. Every lone catch was checked against the code. Codex's drain
binding (F1) and in-flight reservation (F4), Claude's ineligible-rung skip (F5) and gate-surface question (F7), and
Antigravity's split scheduling (F11), cost plumbing (F13) and plugin import limit (F14) were confirmed in
`lib/router/attempts.mjs`, `lib/router/modes.mjs`, `ops/dispatch_headless.mjs` and `plugin/lib/`, and the Design was
rewritten for each. Two disagreements were settled by the task's own acceptance criteria rather than by vote: a
null-cost rung holds its bug's climb because AC5 and the later 2026-12-07 decision say so (F6), and a pinned profile
takes the ladder's attempts without climbing because AC1 and AC3 require it (F8). The lander's direct paths (F15) were
rejected after reading `ops/land_path.mjs`: they re-check a record built by the guarded `nextBatch`. V2 narrows the
ladder to the bash's own drain and to members with a reproducer, makes the drain the only scheduler, and records cost
on every rung, so the measured rescue rate reflects the rungs rather than plumbing gaps.
