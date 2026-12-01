---
id: BF-MX4KRPE43MX2
title: "Fix multi-provider --provider auto dispatch: cross-harness locks, brief, recovery, Gemini eligibility and Opus preference"
type: BF
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Worktree lock reservation under `--provider auto` (`decide`) uses `orbit:launch=<ms>` so routed Claude and Antigravity sessions claim the worktree without `rule-guard` denial; task brief reflects the resolved harness (`inside=1`, `CLAUDE.md` vs `AGENTS.md`).
    check:
      command: zsh -n ops/agents.zsh && node --test tests/dispatch-headless.test.mjs tests/worktree-owner.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Under `orbit-best-guess-v1` with YOLO `unrestricted-write`, `consequence: low` tasks in an isolated git worktree with declared write scope infer `reversibility: 'reversible'`; `activationPreview` includes `neon-sub-xhigh` and `neon-xhigh` in `trusted` (`incumbents`, `consequence: 'high'`); `PREFERENCES` ranks `opus-high` ahead of `astra-high`/`sol-high` on `consequential`/`complex` and ahead of `fable-medium` on `ordinary`; `RECOVERY` escalates cross-provider."
    check:
      command: node --test tests/router-practical.test.mjs tests/router-eligibility.test.mjs tests/router-grants.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "Bounded recovery after a failed `--provider auto` `antigravity` attempt escalates without throwing on missing `--profile`; non-pinned `--provider auto` `antigravity` build mismatch/timeout falls back (`refused: false`) while pinned `--provider antigravity --profile ...` still refuses."
    check:
      command: node --test tests/dispatch-headless.test.mjs tests/router-launch-site.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/agents.zsh` included; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/task_brief.mjs
    - kind: path
      ref: lib/router/activation.mjs
    - kind: path
      ref: lib/router/characterization.mjs
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: lib/router/launch-site.mjs
    - kind: path
      ref: plugin/lib/worktree-owner.mjs
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
    - kind: path
      ref: ops/dispatch_headless.mjs
      ac:
        - AC1
        - AC3
    - kind: path
      ref: lib/router/activation.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/router/characterization.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/router/profiles.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/router/launch-site.mjs
      ac:
        - AC3
  effects:
    writes:
      - ops/agents.zsh
      - ops/dispatch_headless.mjs
      - ops/task_brief.mjs
      - lib/router/activation.mjs
      - lib/router/characterization.mjs
      - lib/router/profiles.mjs
      - lib/router/launch-site.mjs
      - lib/router/check-upgrades.mjs
      - lib/router/upgrade-evidence.mjs
      - docs/ROUTER.md
      - changelog.d/*.md
      - tests/dispatch-headless.test.mjs
      - tests/worktree-owner.test.mjs
      - tests/router-practical.test.mjs
      - tests/router-eligibility.test.mjs
      - tests/router-grants.test.mjs
      - tests/router-launch-site.test.mjs
    changes:
      - cli-surface
      - run-log
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 56.020222, session: f4952f88-1f44-45ae-8e8f-1a613c35e95d, usage: { input: 224, cache_creation: 478623, cache_read: 39016422, output: 148582 }, context_pct: 49.1 }
---

Audit of `--provider auto` headless dispatch identified five structural bugs preventing multi-provider execution plus the operator's routing policy updates (2026-12-01, decisions 1B + 1A + 2A):

1. **Cross-harness worktree lock deadlock (`bin/orbit:171-172`, `ops/agents.zsh:2630`, `plugin/lib/worktree-owner.mjs:238-255`):** `--provider auto` (`decide=decide`) currently passes `--codex` to `_wt_take`, locking the worktree as `orbit:session=codex:<ms>`. When the Router switches to `claude` or `antigravity`, neither harness's `SessionStart` hook claims a `codex:<ms>` lock, so `rule-guard` hard-blocks every edit and mutating `git` command (`exit 2` / `hook_denied`). Reserve with generic `orbit:launch=<ms>` when `decide` is set (claimed cleanly by Claude, Codex and Antigravity `SessionStart` hooks), and re-key to `orbit:session=mirror:<ms>` only if Router selects Mirror.
2. **Cross-harness headless brief (`ops/agents.zsh:2616-2618`, `ops/dispatch_headless.mjs`, `ops/task_brief.mjs:39-94`):** Render or refresh the task brief for the resolved harness after routing (including `inside=1`, `CLAUDE.md` vs `AGENTS.md`, Antigravity one-turn / `GH_TOKEN` guidance, and matching `inboxBrief`) rather than hardcoding Codex before routing.
3. **Antigravity recovery crash (`ops/dispatch_headless.mjs:350, 428, 485, 660-663`):** When a `--provider auto` (`requested.pinned === false`) launch runs attempt 1 on `antigravity` and triggers bounded recovery, `completeWorker` calls `launch({ provider: run.provider, routerHarness: true })` without `profile`, which throws at line 350 before `recoveryDecision` can escalate. Pass `run.requested.harness` (or permit `routerHarness: true` without `profile` on recovery) so escalation to `opus-high` / `astra-high` executes cleanly.
4. **`antigravity` build-drift fallback (`lib/router/launch-site.mjs:78-91`, `lib/router/check-upgrades.mjs`, `lib/router/upgrade-evidence.mjs`):** Under `--provider auto` (`routerHarness`), an `antigravity` version mismatch or `--version` timeout falls back (`refused: false`) instead of aborting the launch, while pinned `--provider antigravity --profile ...` keeps hard refusal. Extend `check-upgrades.mjs` / `upgrade-evidence.mjs` for `antigravity` where appropriate.
5. **Eligibility Catch-22 (`1B` + `1A`, `lib/router/activation.mjs:170-178`, `lib/router/characterization.mjs:21`, `lib/router/eligibility.mjs:103-107`):**
   - Decision `1B`: add `neon-sub-xhigh` and `neon-xhigh` to `trusted` (`incumbents`, `consequence: 'high'`, `fallbacks`) in `lib/router/activation.mjs` so frontier Gemini profiles qualify for `consequential` and `complex` tiers upon re-activation.
   - Companion `1A`: in `lib/router/characterization.mjs`, infer `reversibility: 'reversible'` when `consequence === 'low'`, declared `scope` is non-empty, and `context.gitWorktree` is true even under YOLO `unrestricted-write`, so non-trusted low-consequence profiles (`hydrogen-sub-*`, `carbon-sub-medium`, `sol-low`, `fable-low`) are not blocked by `consequence-not-covered`.
6. **Preference and recovery ladders (`2A`, `lib/router/profiles.mjs:33-51`):**
   - `consequential`: `['opus-high', 'neon-sub-xhigh', 'astra-high', 'neon-xhigh']` (Claude Opus 5.5 first, Gemini Neon xhigh subscription second ahead of `astra-high`).
   - `complex`: `['neon-sub-xhigh', 'opus-high', 'neon-xhigh', 'neon-sub-high', 'neon-high', 'sol-high', 'astra-high']`.
   - `ordinary`: move `opus-high` ahead of `fable-medium` (`['hydrogen-sub-xhigh', 'carbon-sub-medium', 'hydrogen-xhigh', 'carbon-medium', 'sol-medium', 'opus-high', 'fable-medium', 'pro-high']`, keeping DeepSeek entries intact until DeepSeek retirement lands).
   - `RECOVERY`: cross-provider escalation (`sol-medium`/`sol-high` -> `['opus-high', 'neon-sub-xhigh', 'astra-high']`; `astra-high` -> `['opus-high', 'neon-sub-xhigh']`; `opus-high` -> `['neon-sub-xhigh', 'astra-high']`; `neon-*`/`carbon-*`/`hydrogen-*` -> `['opus-high', 'astra-high']`).
7. Update `docs/ROUTER.md` and add a changelog fragment in `changelog.d/` noting the routing order change and that re-running `orbit router activate` updates `trusted` grants.

## Root cause

Hypothesis, stated before the fix (2026-12-01): `--provider auto` is implemented as "dispatch Codex, and let the
Router move the harness inside the launch", so everything the shell half decides before the launch (the worktree
reservation, the brief) and everything the launcher treats as pinned to its `provider` argument (the Antigravity
profile check, the agy build refusal, the recovery relaunch) is decided for the wrong harness. The eligibility and
ordering items are policy data that never caught up with the Gemini profiles. Each part would be refuted if its
reproduction passed on the parent commit (6a893c3); none did.

| # | Cause, at | Reproduction on 6a893c3 | Observed |
|---|---|---|---|
| 1 | `ops/agents.zsh:2630` reserves with `--codex` because `bin/orbit:172` passes `codex` as the engine for `auto`; `plugin/hooks/worktree-claim.mjs:44` and the Antigravity hook's `acceptReserve: 'antigravity'` never take `orbit:session=codex:<ms>` (`plugin/lib/worktree-owner.mjs:240-257`) | `node --test --test-name-pattern='^R1: --provider auto reserves' tests/dispatch-headless.test.mjs` | lock was `orbit:session=codex:1796123910182`, expected `orbit:launch=<ms>` |
| 2 | `ops/agents.zsh:2616-2618` renders the one brief with `$engine` (`codex`) and `inside=''` before `dispatch_headless.mjs` routes (`:406-428`) | same test, brief assertions | the routed Claude session was sent the `AGENTS.md` form with no "launched inside that worktree" sentence |
| 3 | `ops/dispatch_headless.mjs:661` relaunches with `provider: run.provider`, the harness that ran, and `:350` refuses Antigravity without `--profile` before `recoveryDecision` (`:397`) runs | `node --test --test-name-pattern='^R3:' tests/dispatch-headless.test.mjs` | `dispatch: recovery stopped: Antigravity runs only a pinned Gemini profile: give --profile ...` and no second run |
| 4 | `lib/router/launch-site.mjs:80,87` refuses every Antigravity build drift or timeout, although under `auto` the site's fixed configuration is Codex | `node --test tests/router-launch-site.test.mjs` (new file) | `[false, true, null, ['build-unqualified']]`: refused, where the fixed configuration should run |
| 5 | `lib/router/activation.mjs:170` trusts no Gemini profile, so both Neon xhigh profiles are qualified `low`; `lib/router/characterization.mjs:21` infers `reversible` only under sandboxed permissions, so yolo's `unrestricted-write` makes all work need `high` (`lib/router/eligibility.mjs:103-107`) | `node --test tests/router-practical.test.mjs tests/router-eligibility.test.mjs tests/router-grants.test.mjs` | `reversibility` was `unknown` and `required_consequence` `high`; no Gemini profile was eligible for high-consequence work |
| 6 | `lib/router/profiles.mjs:33-51` | same command | `consequential` was `['neon-sub-xhigh', 'neon-xhigh', 'astra-high', 'opus-high']` |

Found while confirming 3: once the profile check no longer throws, the successor still cannot work. An Antigravity
session claims the worktree as `orbit:session=<conversation id>` with no pid (its hook's parent can serve several
conversations), nothing releases that lock when the turn ends, and a pid-less lock has no successor, so the Claude
session a recovery starts is refused every edit exactly as in 1. The monitor that watched the attempt end is the one
party that knows the lock's holder is gone.

## Fix

- 1: `_task_headless` reserves with no provider flag under `decide` (`orbit:launch=<ms>`, which the Claude, Codex and
  Antigravity SessionStart claims all take). Mirror runs no hook, so the launcher re-keys the reservation to
  `orbit:session=mirror:<ms>` once routing has settled on Mirror, and releases it if the launch then fails.
- 2: under `decide` the shell renders the brief once per harness and passes the others as `--brief-for
  <harness>=<file>`; the launcher sends the form of the harness that runs and keeps them all in the run folder's
  `briefs.json`, so a recovery on another harness is briefed for it too.
- 3: a "Let Orbit decide" recovery relaunches from what was asked for (`run.requested.harness`, with the flags the
  dispatch was given, now recorded as `requested_flags`) and lets the Router name the successor. Before it, the
  monitor hands the worktree on: it replaces the ended attempt's own lock with a launch reservation, and stops the
  recovery when the lock is anyone else's.
- 4: `siteRoute` runs the fixed configuration, with the reason, when the Gemini route's agy cannot be verified and
  the site's fixed configuration is on another harness; a pinned Gemini profile still refuses.
- 5, 6: the two Neon xhigh profiles join the trusted set, low-consequence worktree work with a declared write scope
  is reversible under `unrestricted-write`, and the preference and recovery ladders follow decision 2A.

Each regression test (`R1`, `R3`, `R4`, `R5`, `R6` by name) failed on 6a893c3 with the observation above and passes
with the fix.

## Agent decisions

- Agent decision (2026-12-01, yolo): created `tests/router-launch-site.test.mjs`, the file AC3's check names, for the agy build-drift cases. Why: the check as written fails on a missing file, and the existing `tests/router-launch-sites.test.mjs` (plural) is outside this task's declared writes. Alternatives: edit AC3's check to the plural file (rejected: it rewrites an acceptance criterion the operator set); add the cases to `tests/router-practical.test.mjs` alone (rejected: AC3's command would still exit non-zero).
- Agent decision (2026-12-01, yolo): left `lib/router/check-upgrades.mjs` and `lib/router/upgrade-evidence.mjs` unchanged. Why: `antigravityLaunch` runs exactly the release the adapter was checked on and refuses any other build, so a probe of a newer agy could record evidence no launch would accept. Alternatives: add `antigravity` to `mechanisms` (rejected: it would qualify builds the adapter then refuses, and the scratch probe has no Gemini worker home); probe only the activated build (rejected: it changes nothing).
- Agent decision (2026-12-01, yolo): a "Let Orbit decide" recovery hands the worktree lock on before it starts the successor (`handOver` in `ops/dispatch_headless.mjs`), and stops when the lock is not the ended attempt's. Why: with the profile crash fixed, the Claude successor of an Antigravity attempt was still refused every edit by the pid-less conversation lock, the same deadlock as item 1. Alternatives: mint it as found work (rejected: item 3 asks that the escalation execute cleanly, and each recovery would spend a turn that cannot write); release the lock from an Antigravity session-end hook (rejected: agy has no such hook, and it would not cover Mirror's or an unclaimed reservation).
- Agent decision (2026-12-01, yolo): read `hydrogen-*` literally, so `hydrogen-low` and `hydrogen-sub-low` also recover onto `opus-high`, then `astra-high`. Why: item 6 names the family with no tier exception. Alternatives: keep the two small-tier profiles on `sol-medium`, `fable-medium` (rejected: it contradicts the stated ladder); recover them onto `neon-sub-xhigh` (rejected: the task keeps Gemini's recovery off Google).
- Agent decision (2026-12-01, yolo): the shell renders one brief per harness and passes the others to the launch as `--brief-for <harness>=<file>`; the launch keeps them in the run folder's `briefs.json`. Why: only the launch knows the harness, only the shell knows the project's `taskBrief` command, and a recovery needs the forms again. Alternatives: route in a separate command, then render (rejected: two decisions for one launch can disagree, and it doubles the Router calls); have the launcher run the brief renderer (rejected: it would bypass a project's own `taskBrief`).
- Agent decision (2026-12-01, yolo): the reservation is re-keyed for Mirror only, as item 1 says; Codex and Antigravity keep the launch reservation their SessionStart hooks claim. Why: the task is explicit, and both hooks take a launch reservation (`tests/worktree-owner.test.mjs`, R1). Alternatives: re-key to each provider's lasting lock (rejected: it departs from the instruction and adds lock transitions to every routed launch); leave Mirror on the launch reservation (rejected: it lapses after ten minutes with Mirror still working).
- Agent decision (2026-12-01, yolo): the activation record's recovery mapping lists only successors the activation holds, and one incumbent and one fallback row covers both Neon xhigh profiles. Why: a record should not name a profile of a provider it leaves out, and both profiles are one harness, model and effort. Alternatives: store the ladders unfiltered (rejected: `neon-sub-xhigh` would appear in records without Google; eligibility already excludes it, so behaviour is the same); two identical rows (rejected: `orbit router grant` allows one of each).
- Agent decision (2026-12-01, yolo): under "Let Orbit decide" the adapter's own `antigravity-build-unqualified` refusal also runs fixed. Why: it is the same drift, seen from the adapter's checked release, and would otherwise still abort the launch. Alternatives: fall back only on the activation-build check (rejected: an agy that matches the activation but not the adapter would keep refusing); fall back on every adapter refusal (rejected: a missing worker home or wrong provider is a setup error the operator should see).
- Agent decision (2026-12-01, yolo): the flags a "Let Orbit decide" launch was given are recorded as `run.json`'s `requested_flags`, beside `requested`. Why: a recovery restarts from what was asked for, and the run's own `flags` are already in the routed harness's words. Alternatives: put them inside `requested` (rejected: readers compare `requested` as `{ harness, pinned }`); translate the routed flags back (rejected: a bounded Codex launch drops them, so they cannot be recovered).
- Agent decision (2026-12-01, yolo): also edited `docs/PROVIDERS.md` and `tests/fixtures/router-activation-record-04ca2f4f.json`, outside the declared writes. Why: the provider page's worktree-hold row and one cited line described the old reservation, and the fixture is the golden activation record, whose recovery ladders decision 2A changes. Alternatives: leave the page stale (rejected: it would contradict docs/ROUTER.md); weaken the golden test (rejected: it guards every other field of the record).
- Agent decision (2026-12-01, yolo): updated `tests/router-child-guard.test.mjs`, outside the declared writes, so its Fable-alias cases use the extraction tier and it asserts the new choice for an ordinary Claude child. Why: decision 2A puts `opus-high` ahead of `fable-medium` on ordinary work, so an ordinary read-only Claude child now runs `opus-high` and no Claude child selects `fable-medium` first. Alternatives: keep `fable-medium` first for children (rejected: the task gives one `ordinary` order, and children route through it); delete the two cases (rejected: they are the only cover of the unqualified Fable alias).
- Agent decision (2026-12-01, yolo): minted BF-MX4M8CAQI650 (Mirror keeps the same refusal under "Let Orbit decide") as ready found work. Why: it is the sibling of item 4, and the operator's instruction for Antigravity is the precedent. Alternatives: fix it here (rejected: the task names Antigravity alone, and siblings do not widen scope); route it for a decision (rejected: yolo decisions do not route).
