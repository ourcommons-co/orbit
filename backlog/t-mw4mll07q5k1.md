---
id: T-MW4MLL07Q5K1
title: Router to shadow on Orbit, with cache, auth mode, tag, tier, confidence and phase in every launch record
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - T-MW4MLKKS4DL3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Orbit's .orbit/config.json sets router.mode shadow; each launch record in .orbit/router/launches.jsonl carries cache_read_input_tokens, cache_creation_input_tokens, auth_mode, boundary, phase, capability tag (when the task has one) and the worker's reported confidence once the run ends; launches are unchanged.
    check:
      command: test -f tests/router-launch-record.test.mjs && node --test tests/router-launch-record.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/ROUTER.md lists the new record fields.
    check:
      command: grep -q 'cache_read_input_tokens' docs/ROUTER.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.197906, session: a46a7895-56b6-492d-a88e-f01adcd1aeb2, usage: { input: 62, cache_creation: 182733, cache_read: 4317771, output: 43612 }, context_pct: 19.8 }
---

**Why.** Every model switch cold-starts the prompt cache, and Claude Code scopes the cache to machine, directory and
git snapshot, so each worktree worker already starts cold: routes may change only at phase boundaries (Claude Code and
OpenAI caching docs). Learned up-front routers sit 10–30 pp below oracle (Routing Plateau); route on evidence. Shadow
logs the recommendation without changing a launch (`docs/ROUTER.md`). §7 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Config, record fields, a join to the worker's final.json confidence. Nothing routes differently.

Agent decision (2026-11-08, yolo): what only a run's end knows goes on a separate `end` line that `readLaunches` folds into its launch. Why: the launch log is append-only and survives run folders. Alternatives: rewrite the launch line (rejected: the log is never rewritten); join final.json at read time (rejected: every report would walk run folders that may be gone).
Agent decision (2026-11-08, yolo): `auth_mode` says `login` when no key or provider variable is set. Why: the launch sees that cheaply, and it cannot tell a subscription from another console sign-in. Alternatives: `subscription` (rejected: claims more than was observed); read the keychain at launch (rejected: slows every launch to read a credential store).
Agent decision (2026-11-08, yolo): the record also carries `tier` (`spec.capabilities.tier_hint`), and the end-of-run fields stay null on an interactive launch. Why: the title names the tier though AC1 does not, and an interactive launch has no monitor to write an end line. Alternatives: leave tier out (rejected: the title asks for it); add a shell hook after each interactive session (rejected: outside this task's shadow-logging scope).
