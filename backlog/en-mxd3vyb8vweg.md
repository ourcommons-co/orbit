---
id: EN-MXD3VYB8VWEG
title: Accept non-EN initiative umbrellas in orbit pm critique, set file-store env in _gemini_resume, and enable router.seat
type: EN
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "orbit pm critique <id> accepts any built-in backlog initiative umbrella (type: EN, no kind, empty acceptance_criteria, and >= 1 non-self member, including T- IDs with body self-links) while preserving existing-file precedence and refusing single implementation or 0-member tasks without writing .orbit/plan/; <main>/.orbit/pm/critique/<id>.json passes checkSocratesGate on a PM-started drain. Proven in tests/drain-pm-socrates-gate.test.mjs."
    check:
      command: node --test tests/drain-pm-socrates-gate.test.mjs
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "geminiResumePlan (ops/router_dispatch_choice.mjs) sets forceFileTokenStorage: true strictly for subscription worker homes holding a file-store refresh token (fileStoreSignedIn), and _gemini_resume (ops/agents.zsh) passes AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 strictly in that case and omits it for non-file-store subscription and api-key homes; zsh -n ops/agents.zsh and tests/router-dispatch-choice.test.mjs pass."
    check:
      command: zsh -n ops/agents.zsh && node --test tests/router-dispatch-choice.test.mjs
      expected_exit: 0
  - id: AC3
    covers:
      - behaviour-test
      - docs-updated
    text: ".orbit/config.json sets router.seat (enabled: true, maxBudgetUsd: 5, maxCostShare: 0.5, timeoutSeconds: 900), ./bin/orbit config check exits 0, docs/PROVIDERS.md and lib/operator-help.mjs reflect file-store _gemini_resume and <initiative-id> critique usage, changelog.d/ has the task fragment, and tests/config.test.mjs and tests/operator-docs.test.mjs pass."
    check:
      command: "./bin/orbit config check && node -e \"const c=JSON.parse(require('node:fs').readFileSync('.orbit/config.json','utf8')); const s=c.router?.seat||{}; process.exit(s.enabled===true && s.maxBudgetUsd===5 && s.maxCostShare===0.5 && s.timeoutSeconds===900 ? 0 : 1)\" && ! grep -q 'passes no switch' docs/PROVIDERS.md && node --test tests/config.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: ops/router_dispatch_choice.mjs
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: path
      ref: .orbit/config.json
    - kind: doc
      ref: docs/PROVIDERS.md
  outputs:
    - kind: interface
      ref: ops/pm.mjs critique non-EN initiative umbrella IDs
      ac:
        - AC1
    - kind: interface
      ref: ops/agents.zsh _gemini_resume file-store env
      ac:
        - AC2
    - kind: path
      ref: .orbit/config.json
      ac:
        - AC3
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC3
  effects:
    writes:
      - ops/pm.mjs
      - lib/operator-help.mjs
      - ops/router_dispatch_choice.mjs
      - ops/agents.zsh
      - .orbit/config.json
      - docs/PROVIDERS.md
      - tests/drain-pm-socrates-gate.test.mjs
      - tests/router-dispatch-choice.test.mjs
      - tests/operator-docs.test.mjs
      - changelog.d/*.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Operator decision (2026-12-07): Approve the 3-step sequence — land one cohesive pre-Bugbash setup PR (`ops/pm.mjs` non-`EN-` initiative critique support, `ops/agents.zsh` `_gemini_resume` `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`, and `.orbit/config.json` `router.seat.enabled: true`), then drain `T-MXAB5A9S9HAV` (*Bugbash*), then wrap and drain the Session Identity wave (`EN-MX5G8FBIK237` + 3 children).

## Exact Implementation Scope
1. **Accept any initiative umbrella `TASK_ID` in `orbit pm critique` and refuse single implementation tasks (`ops/pm.mjs`, `lib/operator-help.mjs`):**
   - In `ops/pm.mjs:200`, check existing-file precedence first (`const candidate = resolve(cwd, target); if (!existsSync(candidate) && TASK_ID.test(target))`, importing `TASK_ID` from `./backlog_cli.mjs`).
   - Resolve `dm = deliveryMap(target.toUpperCase(), all)` and filter self-links (`const memberIds = dm.members.map((m) => String(m.id).toUpperCase()).filter((id) => id !== dm.id.toUpperCase())`), matching `scopeOf` in `ops/drain.mjs:122-123`.
   - Validate that `enRow` is an initiative umbrella (`enRow.type === 'EN' && !enRow.kind && (!Array.isArray(enRow.acceptance_criteria) || enRow.acceptance_criteria.length === 0) && memberIds.length > 0`); refuse single implementation or 0-member tasks with an explicit error before invoking `drain.mjs --check` so `.orbit/plan/` is never written for leaf tasks.
   - Update help strings at `ops/pm.mjs:11,202,595` and `lib/operator-help.mjs:125` (`<note.md | initiative-id>`) and write `changelog.d/<task-id>.md` (one bullet).
   - Extend `tests/drain-pm-socrates-gate.test.mjs` with: (a) a `T-` initiative umbrella (`type: EN`, members, and a body self-link) writing `.orbit/pm/critique/<t-id>.json` and passing `checkSocratesGate` on a PM-started drain; and (b) refusal of an implementation task (`kind` / `acceptance_criteria`) or 0-member task without writing `.orbit/plan/`.
2. **Propagate `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` through `geminiResumePlan` and `_gemini_resume` (`ops/router_dispatch_choice.mjs`, `ops/agents.zsh`, `docs/PROVIDERS.md`), superseding `backlog/t-mx992ifwt8sy.md:131`:**
   - In `ops/router_dispatch_choice.mjs` (`geminiResumePlan`), import `fileStoreSignedIn` from `../lib/antigravity-adapter.mjs` and set `forceFileTokenStorage: Boolean(authMode === 'subscription' && workerHome && fileStoreSignedIn(workerHome))`.
   - In `ops/agents.zsh:2956-2958` (`_gemini_resume`), extract `forceFileTokenStorage` from `plan_json` and include `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` in the `_agent_tab` command strictly when true.
   - Update `docs/PROVIDERS.md:731-733` (replacing `'passes no switch'`) to document that `_gemini_resume` sets `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` on file-store subscription homes so unwalled interactive token refreshes stay in the file store.
   - Extend `tests/router-dispatch-choice.test.mjs` (`_gemini_resume`) covering file-store subscription (`AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` present), non-file-store subscription (absent), and `api-key` (absent) worker homes.
3. **Enable `router.seat` in `.orbit/config.json` with frontier-safe caps:**
   - Set `"seat": { "enabled": true, "maxBudgetUsd": 5, "maxCostShare": 0.5, "timeoutSeconds": 900 }` under `"router"` in `.orbit/config.json` (leaving `DEFAULT_ROUTER_SEAT.enabled = false` in `plugin/lib/config.mjs` unchanged for external adopters) and verify `./bin/orbit config check` and `tests/config.test.mjs` pass.
