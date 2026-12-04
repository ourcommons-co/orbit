---
id: BF-MX92AU0LNC8I
title: Hold interactive Antigravity launches off auto-update and requalify agy 1.5.24
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: 'buildPmLaunch({ provider: "antigravity", ... }) in ops/pm.mjs defaults AGY_CLI_DISABLE_AUTO_UPDATE to "true" while preserving an explicit caller env.AGY_CLI_DISABLE_AUTO_UPDATE value, and non-passthrough _agent_launch antigravity in ops/agents.zsh exports AGY_CLI_DISABLE_AUTO_UPDATE=${AGY_CLI_DISABLE_AUTO_UPDATE:-true}; named regression tests fail before the fix and pass after, and zsh -n ops/agents.zsh passes.'
    check:
      command: zsh -n ops/agents.zsh && grep -q "AGY_CLI_DISABLE_AUTO_UPDATE" ops/pm.mjs && grep -q "AGY_CLI_DISABLE_AUTO_UPDATE:-true" ops/agents.zsh && node --test tests/pm-launch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: AGY_CHECKED.version in lib/antigravity-adapter.mjs is "1.5.24" with every AGY_CHECKED.facts entry "observed" (workspace mode remaining refused), and all Antigravity adapter, plugin, tools, and Router build-pin tests pass against 1.5.24.
    check:
      command: "node -e \"import('./lib/antigravity-adapter.mjs').then(m => process.exit(m.AGY_CHECKED.version === '1.5.24' && Object.values(m.AGY_CHECKED.facts).every(v => v === 'observed') ? 0 : 1))\" && node --test tests/antigravity-adapter.test.mjs tests/antigravity-plugin.test.mjs tests/dispatch-headless.test.mjs tests/router-grants.test.mjs tests/router-practical.test.mjs tests/tools.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: docs/PROVIDERS.md, docs/PM.md, docs/BATCH.md, and docs/ROUTER-ADOPTING.md document the agy 1.5.24 check and the interactive AGY_CLI_DISABLE_AUTO_UPDATE=true default, tests/operator-docs.test.mjs passes, and a changelog.d/ fragment records the change and opt-out.
    check:
      command: grep -q "1.5.24" docs/PROVIDERS.md && grep -q "1.5.24" docs/BATCH.md && grep -q "1.5.24" docs/ROUTER-ADOPTING.md && grep -q "AGY_CLI_DISABLE_AUTO_UPDATE" docs/PM.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
    - kind: doc
      ref: docs/PM.md
    - kind: doc
      ref: docs/BATCH.md
    - kind: doc
      ref: docs/ROUTER-ADOPTING.md
  outputs:
    - kind: path
      ref: ops/pm.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
    - kind: path
      ref: lib/antigravity-adapter.mjs
      ac:
        - AC2
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC3
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC3
  effects:
    writes:
      - ops/pm.mjs
      - ops/agents.zsh
      - lib/antigravity-adapter.mjs
      - docs/PROVIDERS.md
      - docs/PM.md
      - docs/BATCH.md
      - docs/ROUTER-ADOPTING.md
      - tests/pm-launch.test.mjs
      - tests/antigravity-adapter.test.mjs
      - tests/antigravity-plugin.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/helpers/practical-router.mjs
      - tests/router-grants.test.mjs
      - tests/router-practical.test.mjs
      - tests/tools.test.mjs
      - tests/fixtures/antigravity/agy-1-5-24-*
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
      - macos-only
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.791433, session: f965a4a6-55d3-42d3-84d4-186c12f094ef, usage: { input: 210, cache_creation: 200922, cache_read: 15343884, output: 55722 }, context_pct: 21.5 }
---

Operator decision (2026-12-05): interactive agy and orbit pm --provider antigravity launches omit AGY_CLI_DISABLE_AUTO_UPDATE=true (unlike headless workers in lib/antigravity-adapter.mjs HOLD_RELEASE and _gemini_resume in ops/agents.zsh), allowing agy to silently auto-update from 1.5.23 to 1.5.24 underneath AGY_CHECKED.version.

1. Set AGY_CLI_DISABLE_AUTO_UPDATE to "true" by default (while preserving an explicit caller override such as AGY_CLI_DISABLE_AUTO_UPDATE=false in env) in both buildPmLaunch({ provider: "antigravity", ... }) in ops/pm.mjs and non-passthrough _agent_launch antigravity in ops/agents.zsh. Add failing-then-passing regression tests in tests/pm-launch.test.mjs and tests/antigravity-adapter.test.mjs.
2. Following CH-MX8HHOUV3L73 (be2e8c3), requalify agy 1.5.24 live under the configured Google subscription worker home through launchPlan and readOutcome (or verify non-network contract surfaces if no signed-in worker home or key is present in the environment), update AGY_CHECKED in lib/antigravity-adapter.mjs to version "1.5.24" (date "2026-12-05", workspace mode remaining refused), update version pins in Antigravity and Router tests, update docs/PROVIDERS.md, docs/PM.md, docs/BATCH.md, and docs/ROUTER-ADOPTING.md, and add a changelog.d/<task-id>.md fragment naming the change and how to opt out (AGY_CLI_DISABLE_AUTO_UPDATE=false).

## Root cause

Hypothesis (stated before the fix): the two interactive launch paths never set `AGY_CLI_DISABLE_AUTO_UPDATE`, while
the headless paths do. Confirmed if a launch through each path reaches agy with the variable unset; refuted if
either already passes `true`.

- `buildPmLaunch` in ops/pm.mjs built `launchEnv` with only Orbit's PM variables; the `antigravity` branch added
  argv but no environment, and `orbit pm` spawns `agy` with `{ ...process.env, ...launch.env }`.
- `_agent_launch` in ops/agents.zsh exported only the cap adapter's `env=` lines; nothing in its antigravity path set
  the variable, unlike `_gemini_resume` (`AGY_CLI_DISABLE_AUTO_UPDATE=true` in its tab command) and the adapter's
  `HOLD_RELEASE` (lib/antigravity-adapter.mjs, `workerEnv`).

Reproduced before the fix, on the parent commit 3341eee:
`node --test --test-name-pattern='^R[12]:' tests/pm-launch.test.mjs tests/antigravity-adapter.test.mjs` failed both:
R1 `agy is held off auto-update by default` (actual `undefined`, expected `'true'`), R2 `an interactive launch keeps
the checked release` (the fixture agy logged `UPDATE: null`). With an unset variable agy spawns its background
updater on every session (docs/PROVIDERS.md, "Holding the release"). The fix sets the variable in both paths from
the same rule (a non-empty caller value wins, else `true`); both tests pass after it, and a pass-through command
(`agy --version`, `agy update`) still gets nothing added.

Evidence on what moved agy on 2026-12-04 is not conclusive: the binary is dated 08:45Z, the google-sub worker's
logs that day all say "Auto-update disabled", and the operator HOME's agy logs show no updater run after 2026-12-03.
`orbit update`'s tools step runs `agy update` on every update (lib/tools.mjs `localOnlySelfUpdate`), which is
another path past `AGY_CHECKED`; minted as T-MX943OF46E0W.

## Requalification on agy 1.5.24 (2026-12-05)

Live under the google-sub worker home through `launchPlan` and `readOutcome` (scratch repositories, no API key): an
unattended turn (hydrogen-low, answered, always-proceed), neon-xhigh at xhigh (answered), `--mode accept-edits` soft
denial (stderr notice, `denied_actions`, failed), the subscription's auto mode (request-review, failed as unattended),
`.codex` PreToolUse exit-2 hook and forbidden `prefix_rule` (both `hook_denied`, no marker written). Without network
cost: `--version` 1.5.24 in 0.07 s writing nothing under a scratch HOME; `--help` lists every flag Orbit passes; the
log line "Auto-update disabled via environment variable"; a bare scratch HOME asked for login and failed after 61 s;
`modelProvider: gemini` without a key exited 1; a rejected key gave HTTP 400, `status: ERROR`, exit 3; `agy -p /usage`
printed four lines `parseAgyUsage` reads. Captures are tests/fixtures/antigravity/agy-1-5-24-*.

- Agent decision (2026-12-05, yolo): an empty `AGY_CLI_DISABLE_AUTO_UPDATE` counts as unset in `buildPmLaunch`, as `${VAR:-true}` does in zsh. Why: the two paths then follow one rule, and agy holds only on `true`. Alternatives: keep any defined value including empty in Node (rejected: the PM and the wrapper would disagree on the same environment); force `true` always (rejected: the operator's decision keeps an explicit override).
- Agent decision (2026-12-05, yolo): requalified live under the configured google-sub worker home rather than only the non-network surfaces. Why: the brief prefers it where a signed-in home exists, and it was signed in. Alternatives: non-network surfaces only (rejected: weaker evidence when a live turn was available); the API-key home (rejected: paid calls where the subscription covers the same facts).
- Agent decision (2026-12-05, yolo): the `.codex` control turns ran with `launchPlan`'s `runDir`, which repointed the worker home's plugins.json entry at this worktree; I set it back to the installed copy's `plugin/antigravity`, the entry a dispatch writes. Why: the plugin enforces those controls, and a dispatch rewrites the entry anyway. Alternatives: leave the worktree path (rejected: it disappears when this worktree is removed); delete the file (rejected: its prior content was unknown and a dispatch expects the entry).
- Agent decision (2026-12-05, yolo): left the PROVIDERS.md rows for pack and inbox delivery at their older agy versions and the PM front-door row at 1.5.20 (adding only its new variable). Why: this check did not exercise those interactive hooks, and a row checked on an older version says so. Alternatives: bump them (rejected: no evidence); recheck interactively (rejected: a headless run cannot).
