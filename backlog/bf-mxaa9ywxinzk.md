---
id: BF-MXAA9YWXINZK
title: Sync plugin/skills in orbit update and into routed Codex and Antigravity worker homes
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: orbitSkillsSteps in lib/personal-sync.mjs idempotently links every $ORBIT/plugin/skills/<name> (with SKILL.md) into <home>/.agents/skills/<name> and into existing Router worker homes (<home>/.orbit/router/workers/openai/.agents/skills/<name>, <home>/.orbit/router/workers/google/.agents/skills/<name>, <home>/.orbit/router/workers/google-sub/.agents/skills/<name>, plus registering <workerHome>/.agents/skills in <workerHome>/.gemini/config/skills.json when Antigravity worker homes exist), prunes only stale symlinks whose target points inside $ORBIT/plugin/skills/ without touching user-owned skills, and runs in both lib/adopt.mjs (orbit update) and install.sh.
    check:
      command: grep -q 'orbitSkillsSteps' lib/personal-sync.mjs && grep -q 'orbitSkillsSteps' lib/adopt.mjs && node --test tests/personal-sync.test.mjs tests/adopt.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: orbit pm health checks that every shipped plugin/skills/<name> is linked in <home>/.agents/skills/ and in existing Router worker homes, surfacing a drift warning when a link is missing or stale, and changelog.d/skill-sync-worker-homes.md documents the orbit update step.
    check:
      command: test -f changelog.d/skill-sync-worker-homes.md && node --test tests/pm-health.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/personal-sync.mjs
    - kind: path
      ref: lib/adopt.mjs
    - kind: path
      ref: install.sh
    - kind: path
      ref: lib/pm-health.mjs
  outputs:
    - kind: interface
      ref: lib/personal-sync.mjs orbitSkillsSteps across home and worker homes
      ac:
        - AC1
    - kind: interface
      ref: lib/pm-health.mjs plugin/skills sync drift check
      ac:
        - AC2
  effects:
    writes:
      - lib/personal-sync.mjs
      - lib/adopt.mjs
      - install.sh
      - lib/pm-health.mjs
      - tests/personal-sync.test.mjs
      - tests/adopt.test.mjs
      - tests/pm-health.test.mjs
      - changelog.d/skill-sync-worker-homes.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { harness: antigravity, session: 2707f2c0-da52-4166-b2ac-691ba6cc22e9 }
---

Source spec: ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md (Task 1).

install.sh:326-362 (step_codex_skills) links $ORBIT/plugin/skills/* into ~/.agents/skills/, but lib/adopt.mjs:448-452 (orbit update) omits that step — leaving skills added after initial install.sh (such as orbit-pm) missing from ~/.agents/skills/ after orbit update. In addition, routed non-Claude workers (~/.orbit/router/workers/openai, google-sub, google) run with HOME=<workerHome> and currently receive no .agents/skills links (or .gemini/config/skills.json registration), leaving routed Codex and Antigravity workers unable to discover Orbit portable skills natively.

## Reproduction & Localisation

- Command (against parent commit before fix): `node --test tests/adopt.test.mjs tests/pm-health.test.mjs`
- Observed failures:
  - `tests/adopt.test.mjs:439` (`BF-MXAA9YWXINZK: update links plugin/skills into operator home and existing worker homes, previews under --check, and is idempotent`): `AssertionError: [] — 0 !== 4` because `update()` returned zero `codex-skills` steps.
  - `tests/pm-health.test.mjs:107` (`BF-MXAA9YWXINZK: pm-health detects missing and stale plugin/skills links across operator home and existing worker homes`): `AssertionError: 'ok' !== 'warn'` because `collectPmHealth().sync.status` reported `'ok'` despite missing shipped skill symlinks across `<home>/.agents/skills/` and existing worker homes.
- Localisation:
  - `install.sh:326-362` (`step_codex_skills`) implements `$ORBIT/plugin/skills/*/SKILL.md` symlinking only in shell and only for `$HOME/.agents/skills/<name>`, with no stale-symlink pruning and no Router worker-home sync.
  - `lib/personal-sync.mjs:100-276` exports `sharedSkillsSteps`, `personalRulesSteps`, and `personalSyncSteps`, with no `orbitSkillsSteps` function to link `$ORBIT/plugin/skills/*` into operator and worker homes or register `<workerHome>/.agents/skills` in Antigravity worker homes' `.gemini/config/skills.json`.
  - `lib/adopt.mjs:448-452` (`refreshUpdate`) invokes `codexAgentsStep`, `codexHooksStep`/`codexWorkerHooksSteps`, `antigravityPluginStep`, `personalSyncSteps`, and `inputThemeSteps`, omitting shipped `plugin/skills` sync completely.
  - `lib/pm-health.mjs:76-84` (`inspectPersonalSync`) checks only `sharedSkillsSteps` and `personalRulesSteps`, so missing or stale shipped `plugin/skills` links never surface as drift.

## Root-cause hypothesis

- Hypothesis: Shipped `plugin/skills` symlinking was authored inline in `install.sh:326-362` for `$HOME/.agents/skills` alone instead of as a shared Node helper in `lib/personal-sync.mjs`, so `lib/adopt.mjs` (`orbit update`) never runs it, existing Router worker homes (`openai`, `google`, `google-sub`) never receive `.agents/skills` links or Antigravity `skills.json` registration, stale Orbit-owned symlinks are never pruned, and `lib/pm-health.mjs` (`inspectPersonalSync`) has no check to detect drift.
- Confirming evidence: Extracting idempotent, ownership-safe `orbitSkillsSteps` in `lib/personal-sync.mjs` and wiring it into `lib/adopt.mjs`, `install.sh`, and `lib/pm-health.mjs` makes the failing regression tests in `tests/adopt.test.mjs` and `tests/pm-health.test.mjs` pass while preserving all existing `install.sh` and personal-sync contracts.
- Refuting evidence: If `update()` or `inspectPersonalSync()` already had a skill-linking path that failed for another reason (such as a permission/path mismatch or silent error swallowing), the regression tests would not show zero `codex-skills` steps and `sync.status === 'ok'`.

## Confirmed Cause & Fix

- Confirmed cause: `install.sh:326-362` was the sole implementation of `$ORBIT/plugin/skills/*` linking and targeted only `$HOME/.agents/skills`, with neither `lib/adopt.mjs:448-452` (`orbit update`) nor `lib/pm-health.mjs:76-84` (`inspectPersonalSync`) calling any shipped-skill sync, and nothing linking skills into existing Router worker homes (`openai`, `google`, `google-sub`) or registering `<workerHome>/.agents/skills` in Antigravity worker homes' `.gemini/config/skills.json`.
- Evidence confirming the cause: Running `node --test tests/adopt.test.mjs tests/pm-health.test.mjs` against the parent commit failed with `0 !== 4` (`codex-skills` steps returned by `update()`) and `'ok' !== 'warn'` (`collectPmHealth().sync.status` with unlinked skills). After extracting `orbitSkillsSteps` into `lib/personal-sync.mjs` and wiring it into `lib/adopt.mjs`, `install.sh`, and `lib/pm-health.mjs`, both regression tests plus all 56 tests across `personal-sync`, `adopt`, `pm-health`, and `install` pass.
- Why the fix addresses it: A single Node helper (`orbitSkillsSteps` in `lib/personal-sync.mjs`) is now the source of truth for `install.sh` (`step_codex_skills`), `orbit update` (`lib/adopt.mjs` `personal-sync` phase), and read-only drift detection (`lib/pm-health.mjs` `inspectPersonalSync`). It idempotently links every `$ORBIT/plugin/skills/<name>` containing `SKILL.md` into `<home>/.agents/skills/` and existing `openai`/`google`/`google-sub` worker homes (leaving retired `deepseek` untouched), registers `<workerHome>/.agents/skills` via `withSkillsEntry` in Antigravity worker homes' `.gemini/config/skills.json`, preserves foreign conflicts as `manual`, and prunes only stale symlinks whose resolved target lies strictly inside `$ORBIT/plugin/skills/` without a valid `SKILL.md`.

## Agent decisions

- Agent decision (2026-12-06, yolo): Have `orbitSkillsSteps` honour `ORBIT_PERSONAL_SYNC=off`, keep step name `codex-skills`, and run inside `lib/adopt.mjs`'s existing `personal-sync` phase ahead of `personalSyncSteps`. Why: matches the documented opt-out in `changelog.d/orbit-pm.md` and `lib/personal-sync.mjs`, keeps `tests/install.test.mjs` and `tests/update-safety.test.mjs` journal phases compatible, and ensures `~/.agents/skills/` exists before `sharedSkillsSteps` registers it in `~/.gemini/config/skills.json`. Alternatives: ignore `ORBIT_PERSONAL_SYNC=off` in `orbitSkillsSteps` (rejected: breaks the opt-out contract documented for adopter `orbit update` changes and causes drift noise in tests that set `ORBIT_PERSONAL_SYNC=off`); add a separate `codex-skills` update journal phase (rejected: requires changing `tests/update-safety.test.mjs` outside this task's write-set without functional benefit).
- Agent decision (2026-12-06, yolo): Register the resolved `<workerHome>/.agents/skills` path via `withSkillsEntry(raw, resolve(skillsDir), '~/.agents/skills')` in Antigravity worker homes' `.gemini/config/skills.json`. Why: matches AC1's literal path contract and Antigravity's `plugins.json` convention while recognizing an existing `'~/.agents/skills'` entry without duplicating it. Alternatives: write only `'~/.agents/skills'` (rejected: ambiguous when inspected outside `HOME=<workerHome>` and differs from AC1's `<workerHome>/.agents/skills`); reject existing `'~/.agents/skills'` entries by adding a second entry (rejected: creates duplicate skill discovery entries).

## Sibling audit (Found work — not minted into this drain)

- `lib/router/provider-home.mjs` (`prepareOpenaiHome`, `prepareGoogleHome`, `prepareGoogleSubHome`): newly created worker homes do not run `orbitSkillsSteps` until the next `orbit update` or `install.sh` (listed under Found work; not needed by `EN-MXAAA09SGBTJ`'s existing worker homes).
- `docs/PROVIDERS.md:109` and `docs/OPS-MENU.md:817`: still describe `~/.agents/skills/` linking as `install.sh`-only without mentioning `orbit update` or Router worker homes (listed under Found work).
