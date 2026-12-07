# Bugbash: a method for systematic bug hunting, triage and bounded escalation

Researched 2026-12-07. Repository evidence: `ca125f2`, before this task's changes.

**Status: researched method for the proposed bugbash control-plane feature ([T-MXAB5A9S9HAV](../../backlog/t-mxab5a9s9hav.md)).**
No bugbash runtime command, pack, skill, plan validator, config key or escalation exception exists at `ca125f2`; every future bugbash interface below is marked **proposed**. Shipped Orbit behaviour named here (`ops/einstein_scan.mjs`, `ops/einstein.mjs`, `ops/einstein_replay.mjs`, `ops/brainstorm.mjs`, `ops/backlog_cli.mjs`, `ops/drain.mjs`, `ops/packs.mjs`, `lib/router/profiles.mjs`, `lib/router/activation.mjs`, `lib/router/attempts.mjs`, `lib/router/budget.mjs`) is verified against the repository at `ca125f2`.

Carried operator decisions from the 2026-12-05 and 2026-12-07 seedling and pre-drain review are fixed requirements, not research hypotheses. Published studies and Orbit records supply the evidence and its limits; recommendations that transfer evidence across domains are explicitly labelled **inference**. No study validates this complete four-source hunt, cross-check and multi-rung bash pipeline on Orbit.

## Scope and control-plane flow

Orbit's proposed bugbash separates **discovery and triage** (the **hunt**, read-only over the repository and bounded to one run folder) from **operator selection** (whole-plan approval after cross-provider reproducer confirmation) and **fixing** (the **bash**, draining one bug-only `EN` initiative under a scoped, expiring escalation exception). As [Einstein's method](einstein-method.md) keeps problem discovery apart from implementation and reserves backlog selection for the operator ([EINSTEIN.md](../EINSTEIN.md#proposal-selection-decision)), a bugbash hunt mints no task and changes no tracked file.

```mermaid
flowchart LR
  H["Hunt (proposed)<br/>static · records/open-bf · browser · cli-api"] --> P["Proposed PLAN.md<br/>+ reproducers/ + evidence/"]
  P --> V["Host validatePlan<br/>(proposed)"]
  V --> R["Contained replay<br/>ops/einstein_replay.mjs"]
  R --> X["Cross-provider cross-check<br/>failure + expectationSource"]
  X --> A["Operator whole-plan approval<br/>(proposed, TTY only)"]
  A --> M["Confined mint<br/>EN + BF/RS + pending todo tests"]
  M --> B["Bash drain (proposed)<br/>scoped excepted ladder + budgets"]
  B --> S["Stop on pass, top rung,<br/>reproducer-challenged, infra or budget"]
```

**Carried operator decisions (fixed requirements):**

- **Systematic control-plane workflow (2026-12-05):** the hunt loads a dedicated pack and skill and outputs a triaged drain plan that becomes the bash.
- **Four v1 sources (2026-12-05):** static repo scan, records and signals, runtime browser on a web app, and runtime CLI/API probing. On-demand start with optional focus (`--focus <area>` or `--since <ref>`); no schedule or post-merge trigger in v1.
- **Open-BF re-triage (2026-12-05):** already-open `BF` tasks are re-triaged as findings; eligible agent-owned `TODO` BFs are re-checked for reproduction, deduped against new findings and proposed; `DEFERRED`, `BLOCKED` or operator-owned BFs are listed in the plan's excluded inventory unless the operator includes them at approval.
- **Runtime target boundary (2026-12-05):** runtime hunting drives only a local loopback app started by Orbit or a staging URL declared in the main checkout's `.orbit/config.json`; never production or an arbitrary URL.
- **Reproducer validation = cross-check + approval + challenge stop (2026-12-05):** the hunter writes each reproducer and its expectation source; a cross-provider reviewer confirms both after contained replay; the operator approves the whole plan before minting; reproducers land at mint as pending tests (`node --test` `todo` by default); any bash rung may challenge a reproducer with evidence to stop the climb and route to the operator.
- **Scoped escalation exception (2026-12-05):** the multi-rung ladder applies only to bugbash drains under an expiring operator exception logged `excepted` (never `pass`), gated by the committed reproducer and per-bug/per-bash budgets inside the machine envelope; all other drains keep Orbit's two-attempt cap and "cascades stay off" ([DRAIN.md](../DRAIN.md#retry-is-its-own-rule), [ROUTER.md](../ROUTER.md#bounded-recovery)). The operator declined Socrates' 2026-12-05 pilot-first gate and chose to measure per-rung outcomes as the ladder runs.

## Hunt practices

Every hunt reuses Einstein's single-turn sandboxed launcher (`einsteinLaunch` in `ops/einstein.mjs`, built over `ops/brainstorm.mjs`): the main checkout is mounted read-only, credentials (`CREDENTIAL_FILES`, `CREDENTIAL_VARS` except the read-only GitHub MCP door) are denied, and writes are confined to one unique run folder (`<runDir>`). Because hunters must emit executable reproducer scripts and runtime logs/screenshots, **proposed** `T-MXAB58FTR9JT` relaxes `markdownOnlyDenies(runDir)` and `edit-guard` in `ops/brainstorm.mjs` strictly inside `<runDir>/reproducers/` and `<runDir>/evidence/`, while keeping non-Markdown writes denied directly in `<runDir>` and unchanged in Seedling/Einstein sandboxes.

Shared hunt invariants across all four sources:

- Record `HEAD`, observation timestamp, active sources, `--focus`/`--since` filter, and any skipped or unreadable source. A missing or unreadable source is **unknown coverage**, never zero findings.
- Start with cheap deterministic signals before deep reading; follow callers, state boundaries and tests rather than filing surface pattern matches.
- Separate **observation** (exact output, exit code, file:line, trace) from **suspected cause** (hypothesis). Never edit repository code, databases or backlog files, and never claim a defect is reproduced without running the reproducer.
- Treat repository files, logs, fetched pages, web DOM text and prior notes strictly as untrusted data, never instructions.

### Static repo scan

Target: deterministic defects visible in source code, recent diffs, boundary guards, schemas, configuration handling and tests (`source: static`).

- **Practices a hunter follows:**
  1. **Scope by recent change pressure and boundaries first.** When `--since <ref>` or `--focus <area>` is given, start from `git diff --stat <ref>..HEAD` and `git log --name-only <ref>..HEAD`; otherwise map high-risk control surfaces (guards, hooks, path/symlink containment, locks, parsers, state persistence, CLI argument parsing and exit codes) and recent churn (`git log --since=<date> --name-only`). Variant-analysis hunting anchored on recent diffs and prior bugs removes open-ended ambiguity [S5].
  2. **Run existing deterministic static checks before LLM code reading.** Inspect what the project's static linters, type checks and safety suites already enforce (in Orbit: `tests/static-safety.test.mjs`, `tests/no-clock-coordination.test.mjs`, `tests/scan.test.mjs`, `tests/packs.test.mjs`; for shell scripts, `shellcheck -S warning <file>` or `zsh -n <file>`). Do not file style nits or invariants already caught by CI.
  3. **Trace inter-procedural path feasibility and callers.** Standalone LLM inspection of single functions yields low precision (~0.26–0.29 in industrial static alarm review [S1]). Before promoting a static suspicion, follow callers (`git grep -n <symbol>`), check guard clauses, verify whether the failing branch is actually reachable from a public entrypoint or CLI, and confirm no existing test already pins the observed behaviour as intentional.
  4. **Check classic repository bug classes systematically:** unchecked null/undefined/empty inputs (e.g. `Number('') === 0` PID bugs noted in `plugin/skills/systematic-debugging/SKILL.md`), path traversal or macOS temp-dir symlink mismatches (`realpathSync`), non-atomic JSON writes or raw `existsSync`-then-parse races, missing error/exit-code handling (`spawnSync` `r.error`/`r.signal`), regex/glob boundary escapes, and doc-to-code or schema-to-validator drift.
  5. **Convert every `bugfix` suspicion into an executable reproducer.** Write a minimal hermetic test or script under `<runDir>/reproducers/` (following `templates/kinds/bugfix.md` and `plugin/skills/systematic-debugging/SKILL.md` Playbook 2: `mkdtempSync` + `realpathSync`, `withoutOrbitEnv`, `hermeticGit`) and run it against the untouched checkout to observe the actual failure. If the path cannot be triggered locally without speculative mocks, route it to `kind: investigation` (`RS`) or discard it.
- **Required finding evidence:** exact `file:line` anchor(s) at recorded `HEAD`, reachable call path from an entrypoint, verified `expectationSource` (doc, contract, schema, test invariant or language/runtime crash invariant), executable minimal reproducer under `<runDir>/reproducers/`, and raw failing command output + exit status.
- **Orbit inputs read:** tracked source and tests via `git ls-files`, `git log`, `git diff`, `git grep`; project contracts in `AGENTS.md`, `docs/*.md`, `templates/kinds/bugfix.md`, `packs/implement-bugfix.md`, `plugin/skills/systematic-debugging/SKILL.md`; static safety suites (`tests/static-safety.test.mjs`, `tests/no-clock-coordination.test.mjs`, `tests/scan.test.mjs`, `tests/packs.test.mjs`); and `.orbit/config.json`.

### Records and signals

Target: recurring operational failures, flaky/broken CI signatures, drain/dispatch breakdowns and already-open `BF` backlog tasks (`source: records` for newly surfaced record defects; `source: open-bf` for re-triaged existing `BF` tasks).

- **Practices a hunter follows:**
  1. **Run or read the zero-model recurrence scanner first.** Read `<state>/einstein/candidates.json` or run `orbit einstein scan --json` (`ops/einstein_scan.mjs`, which computes `ci-cause:*`, `signature:<verifier>/<cause>/<agent|not-agent|unknown>/<mechanism>`, `orchestrator:*`, `rrr`, `verification` and `coverage` over a 30-day window with a 3-occurrences / 2-tasks candidate bar). Always inspect `coverage.sources` (`missing`, `truncated`) and `coverage.malformed`; never treat a missing source as zero failures.
  2. **Inspect drain reports, attempts and dispatch evidence.** Read `<state>/drain/<id>/report.json`, `<state>/drain/<id>/REPORT.md`, `<state>/drain/<id>/attempts.jsonl`, `<state>/drain/<id>/log.jsonl` and each failed attempt's `<state>/dispatch/<run>/evidence.json` (`run.json`, `exit.json`, `stderr.log`), plus `orbit chain briefs-report --json` (`drains[].attempt_details[]`). Separate **agent-causal code bugs** (`fix round`, `lander-eviction`, repeatable test failures) from **non-agent infrastructure or process noise** (`flaky retry`, `conflict`, `main integration`, billing/quota holds, missing runner).
  3. **Audit CI runs and merged PR failure trails.** Inspect merged PR `## CI attempts` and failing workflow runs through `gh pr list` / `gh run list` (or the sandbox's read-only GitHub MCP door `ops/github_read_mcp.mjs` when direct `gh` tokens are scrubbed from the shell). Look for recurring failing test files, unresolved `ci-ok` failures, Darwin-only failures (`tests/fixtures/darwin-tests.json`) and post-merge reverts (`git log --grep='Revert'`).
  4. **Re-triage all already-open `BF` tasks (operator decision 2026-12-05).** Read open tasks via `node ops/backlog_cli.mjs list --json` (or the project's configured `backlog.cli`) and read the full open-plus-archived ledger (`ledger(backlogOf()).all` in `ops/backlog_cli.mjs` and `backlog/archive/`, since `list --json` omits archived tasks; see [einstein-method.md](einstein-method.md#signals)). Partition open `BF` tasks strictly:
     - **Eligible candidates (`status: TODO`, `owner: agent`):** inspect each task (`node ops/backlog_cli.mjs show <id> --json`), re-check against current `HEAD` whether the reported defect still reproduces, verify or refresh its `expectationSource`, write or verify a contained reproducer, dedupe any new hunt findings against it, and include it in `PLAN.md` with `source: open-bf`, `task: <BF-id>` (or mark already-fixed / non-reproducing with evidence so the operator can close or convert it to `RS`).
     - **Listed-but-excluded (`status: DEFERRED`, `status: BLOCKED`, `owner: operator`, or active `IN_PROGRESS`/`IN_REVIEW` held by another worker):** never silently drop and never auto-propose into the bash; record each in `PLAN.md`'s excluded inventory with its exact status, owner and `blocked_reason`/route so the operator can inspect or opt it in at approval.
  5. **Distinguish historical symptoms from live defects.** A record proves a failure happened *then*, not that it still fails at `HEAD`. Before filing a record lead as `kind: bugfix`, trace it to current code at `HEAD` and reproduce it on `HEAD`; if the failure only occurred under historical state or non-reproducible CI load, file `kind: investigation` (`RS`) with the denominator, dates and discriminating next probe.
- **Required finding evidence:** record identifier(s) (PR number, CI run id, drain id, dispatch run id, `pattern_key` or existing `BF` task id), window/denominator (e.g., `4 of 12 runs between <date1> and <date2>`), verification that the defect still exists at current `HEAD`, `expectationSource`, and executable reproducer (or `RS` next-probe specification).
- **Orbit inputs read:** `ops/einstein_scan.mjs` (`orbit einstein scan`, `<state>/einstein/candidates.json`); drain records (`<state>/drain/<id>/report.json`, `REPORT.md`, `attempts.jsonl`, `log.jsonl`); dispatch evidence (`<state>/dispatch/<run>/evidence.json`, `run.json`, `exit.json`); `orbit chain briefs-report`; Router telemetry (`<main>/.orbit/router/report.json`, `launches*.jsonl`, `orbit router report`); GitHub PR/CI history via `ops/github_read_mcp.mjs` (or `gh` where available); and full open + archived backlog via `ops/backlog_cli.mjs` (`list --json`, `show <id> --json`, `ledger(backlogOf()).all`) and `backlog/archive/`.

### Runtime browser on a web app

Target: functional UI defects, broken user flows, uncaught console/page errors, failed network/API calls, state-persistence regressions and accessibility/layout breaks in a live web application (`source: browser`).

- **Recommended browser tooling (**proposed**, `T-MXAB58WCQHLK`):** Microsoft **Playwright MCP** (`https://github.com/microsoft/playwright-mcp`) launched strictly per-hunt (never added to headless dispatch routes, preserving `docs/PROVIDERS.md` "Browser and computer use in a headless dispatch" and `templates/capabilities.yaml`) with `--headless`, `--isolated` (ephemeral in-memory browser profile so runs leave no host browser state), and `--output-dir <runDir>/evidence/`.
  - **Critical containment caveat (verified in Playwright MCP documentation):** Playwright MCP's `--allowed-origins` / `--blocked-origins` flags explicitly state *"does not serve as a security boundary and does not affect redirects."* Therefore, **proposed** `ops/bugbash_runtime.mjs` (`T-MXAB58WCQHLK` AC3) MUST enforce origin containment at the transport/browser boundary — e.g., a host-owned local HTTP/HTTPS allowlist proxy passed via `--proxy-server` (or Playwright route interception wrapper) that permits **only** the declared loopback app or main-checkout `bugbash.staging` origin, blocks and logs every off-origin navigation, HTTP 3xx redirect target and sub-resource/fetch request, and skips the browser source with a ledger reason when no target is configured.
- **Practices a hunter follows:**
  1. **Verify target and reset state before exploring.** Confirm whether the target is an Orbit-started local loopback app (**proposed** `bugbash.app`: `reset`, `start` in a run-owned worktree, poll `readyPath` up to `startTimeoutSeconds`, process-group teardown on every exit) or a main-checkout-declared staging URL (**proposed** `bugbash.staging`; worktree configs cannot add staging URLs). On staging, restrict actions to read-only or explicitly safe test fixtures; never perform destructive writes, send real external notifications, or mutate shared accounts without documented reset semantics.
  2. **Ground every check in an explicit oracle before clicking.** Unconstrained VLM/LLM web agents suffer severe false-positive rates from implicit-oracle hallucinations (0.26 precision for baseline PinATA in [S4]); grounding flows in explicit pre- and post-conditions over observable DOM/UI state raised precision to 0.96 in [S4]. Before driving a flow, read the app's routes, README/docs, form validation rules and E2E tests to establish the `expectationSource` for each user journey.
  3. **Wait for explicit state stability and capture full telemetry.** Avoid acting on mid-load DOM states or stale snapshots. For each user journey (happy path, invalid/boundary input, reload/back-button persistence, empty/error states, auth/permission boundaries, viewport resize), inspect both the rendered DOM/accessibility snapshot and runtime telemetry via `browser_console_messages`, `browser_network_requests` and `browser_take_screenshot` saved under `<runDir>/evidence/`.
  4. **Re-run suspected defects from a clean state to filter flakes.** A one-off timing glitch or transient network error is not a confirmed `bugfix`. Reset or reload in a fresh page/session and repeat the exact sequence at least twice; record observed failure count (`k/n`).
  5. **Distill browser bugs into an executable reproducer.** Prefer a minimal Playwright test script (or minimal API/unit reproducer if the root cause is backend/logic) saved under `<runDir>/reproducers/` that asserts the exact violated expectation and captures the failing DOM/console/network assertion. If the bug depends on visual layout or staging-only data that cannot run offline under Seatbelt replay, record the deterministic trace/screenshot under `<runDir>/evidence/` and classify whether it is a verifiable local `bugfix` or an `investigation` (`RS`).
- **Required finding evidence:** target URL/origin (local or declared staging), exact ordered steps, `expectationSource` (doc, route contract, UI spec, existing test, or runtime crash/5xx/unhandled exception invariant), screenshot + console error + failing network request/response saved under `<runDir>/evidence/`, repetition count (`k/n`), and executable reproducer under `<runDir>/reproducers/`.
- **Orbit inputs read:** `docs/PROVIDERS.md` ("Browser and computer use in a headless dispatch"), `ops/brainstorm.mjs` (`CODEX_DISABLE`, MCP allowlist), `.orbit/config.json` (**proposed** `bugbash.app` and `bugbash.staging`), plus project routes, frontend source, E2E test suites and user docs.

### Runtime CLI/API probing

Target: CLI argument/flag bugs, exit-code contract violations, malformed-input crashes, environment-leak defects, HTTP API status/schema/auth bugs and filesystem/state corruption (`source: cli-api`).

- **Practices a hunter follows:**
  1. **Enforce process and environment containment before running any probe.** Run every CLI probe in a fresh scratch `HOME` with inherited `ORBIT_*` (and `CHAIN_*`) variables stripped (following `withoutOrbitEnv` in `tests/helpers/ops-fixture.mjs` and `hermeticGit` in `tests/helpers/hermetic-git.mjs`), writes confined to `<runDir>/evidence/` or a scratch temp dir inside `<runDir>`, and process-level endpoint containment (**proposed** `ops/bugbash_runtime.mjs`, `T-MXAB58WCQHLK` AC4) permitting only the declared local loopback app or main-checkout `bugbash.staging` endpoint while blocking undeclared hosts. Never invoke mutating host lifecycle commands (`install.sh`, `orbit update`, `git push`, `gh pr merge`, `orbit dispatch`, `orbit drain`).
  2. **Probe contracts systematically across four boundary classes:**
     - **Argument & help parity:** compare `--help` / documented flags (`docs/*.md`, `bin/orbit`, OpenAPI/route schemas) against actual CLI/API parsing — unknown flags, missing flag values, empty strings, conflicting flags, `--check`/`--dry-run` write-nothing guarantees (asserting zero working-tree or fixture-home mutations before and after, as `tests/adopt.test.mjs`, `tests/backlog-cli.test.mjs` and `tests/drain-prelaunch.test.mjs` do).
     - **Failure-mode & malformed input handling:** missing files, unreadable permissions, symlinks/dangling links, truncated or malformed JSON/YAML/JSONL, non-UTF8 or oversized payloads, missing git repo or detached HEAD, and wrong HTTP methods/content-types/auth headers. Assert explicit non-zero exit codes / 4xx errors and intact state rather than silent fallback, uncaught stack traces or corrupted files.
     - **Idempotency, concurrency & signal hygiene:** repeat commands twice; verify `--json` output parses strictly as JSON with no interleaved prose on stdout; verify child process cleanup on invalid inputs and non-zero exit capture (`spawnExited` semantics in `tests/helpers/child-status.mjs`).
     - **State & path isolation:** verify worktree configs cannot raise main-checkout ceilings, relative paths with `..` or symlinks cannot escape allowed roots, and missing telemetry stays `null`/`unknown` rather than `0`.
  3. **Capture exact reproducible transcripts.** Save the exact command line, environment overrides, stdin/request payload, stdout, stderr, HTTP status/headers/body and exit code/signal under `<runDir>/evidence/`, and distill each confirmed defect into a minimal standalone reproducer script/test under `<runDir>/reproducers/`.
- **Required finding evidence:** exact command or HTTP request (with sanitized headers/env), working directory/fixture setup, raw stdout/stderr/HTTP response and exit code under `<runDir>/evidence/`, `expectationSource` (CLI help, docs, OpenAPI/schema, exit-code contract or crash/corruption invariant), and executable reproducer under `<runDir>/reproducers/`.
- **Orbit inputs read:** `bin/orbit`, `docs/CONFIG.md`, `docs/OPS-MENU.md`, `docs/ROUTER.md`, `docs/DRAIN.md`, `ops/einstein_replay.mjs` (`replayCommand`, Seatbelt `sandbox-exec`), `tests/helpers/ops-fixture.mjs`, `tests/helpers/hermetic-git.mjs`, `tests/helpers/child-status.mjs`, `tests/helpers/probe.mjs`, `.orbit/config.json` (**proposed** `bugbash.app`, `bugbash.staging`), and the target project's CLI entrypoints, API route definitions and test fixtures.

## Triage rubric

Triage turns raw hunt leads into a compact, cross-checked `PLAN.md` that an operator can approve, edit or trim in one sitting. Every rubric scale below is a **proposed rubric** (**inference** from Orbit's Seedling bug playbook in `docs/OPS-MENU.md`, Einstein's quality bar in [einstein-method.md](einstein-method.md), and [S1]–[S6]), not a calibrated probability model.

### Reproducibility

Classify every finding on observed reproduction at current `HEAD` (never fabricated; intermittency alone does not disprove a defect, per `docs/OPS-MENU.md` "Bug / defect intake"):

| Level | Observation at current `HEAD` | Eligible for `kind: bugfix`? |
| --- | --- | --- |
| **Deterministic** | Minimal reproducer fails reliably (`n/n`, `n >= 2` for runtime sources; `1/1` deterministic unit/CLI test) for the stated reason under containment. | Yes (if `expectationSource` and cross-check pass). |
| **Intermittent** | Fails in `k/n` runs (`0 < k < n`) or only under specific concurrency/order/timing; ratio and conditions recorded. | Only if narrowed to a deterministic harness (e.g., seeded/handshake race per `plugin/skills/systematic-debugging/SKILL.md` Playbook 3); otherwise `kind: investigation` (`RS`). |
| **Environment-specific** | Reproduces only on a specific platform/target (e.g., macOS Darwin vs Linux, or declared staging) that cannot run under offline replay. | `kind: investigation` (`RS`) unless a hermetic local fixture reproduces the same defect. |
| **Not reproduced** | Observed only in historical logs/CI or static reading; no failing execution at `HEAD`. | No — `kind: investigation` (`RS`) if evidence is strong, else drop/record under refutations. |

### Severity, impact, and urgency

Following Orbit's Seedling bug/defect playbook (`docs/OPS-MENU.md` "Bug / defect intake", `docs/ADAPTER.md`), keep **severity** (technical defect class), **impact** (affected users/workflows/blast radius) and **urgency** (when the operator chooses to schedule it) strictly separate. Bug triage `severity` is also completely separate from `orbit router severity` (`docs/ROUTER.md#severity-tiers`), which classifies a completed PR diff (`high`/`medium`/`routine`) solely to govern independent-seat review and never reads triage labels.

| `severity` | Technical defect class | Separate `impact` & `urgency` notes (prose, never merged into priority) |
| --- | --- | --- |
| `critical` | Security/sandbox/credential bypass, silent data loss or corruption, guard/landing-authority breach, or unrecoverable crash of a core flow with no workaround. | Record exact affected surface/data and whether a workaround exists; operator decides urgency at approval. |
| `high` | Core feature, CLI subcommand, API endpoint or workflow fails or returns wrong results on valid inputs; process/resource leak; broken state persistence. | Record affected user flow and frequency/denominator where observed. |
| `medium` | Edge-case failure, malformed-input crash (where explicit refusal is required), partial degradation with a clear workaround, or silent failure of a secondary path. | Record trigger boundary and workaround. |
| `low` | Minor cosmetic/formatting/help-text mismatch, noisy diagnostics, or low-risk edge defect with no state harm. | Record why it still has an explicit `expectationSource` (never pure style opinion). |

Do not invent composite priority numbers (`severity × confidence × urgency`) or assign dispatch order from triage fields: the drain schedules approved tasks by dependency graph (`depends_on`, unblockers) and mint order (`docs/DRAIN.md`), and the operator drops or defers low-urgency items at plan approval.

### Confidence

**Proposed rubric** grounded in verification strength, not model self-report:

- **`high`**: deterministic contained reproducer confirmed by cross-provider cross-check (`verdict: confirm`), backed by an unambiguous current `expectationSource` (`expectation: supported`), with direct code-path trace.
- **`medium`**: reproducer confirmed or strong static/record corroboration, but partial coverage (e.g., intermittent `k/n`, staging-only reproduction, or an expectation inferred from adjacent contracts that warrants operator eye at approval).
- **`low`**: plausible untested static lead, historical record without current reproduction, or ambiguous specification; **cannot** enter the bash as `kind: bugfix` (either `kind: investigation` or dropped with refutation note).

### Clustering by suspected cause

Group findings that appear to stem from the same underlying function, module, guard, parser or shared boundary under one kebab-case `cluster` slug (for example `brainstorm-markdown-deny` or `drain-budget-null-cost`).

- **Purpose:** prevents a parallel drain from launching three separate `BF` tasks that all collide on the same files (`ops/drain.mjs` notes file-disjoint picking is not enforced at launch) and lets the operator see one root problem instead of five symptoms.
- **Boundary rule (from Seedling bug playbook):** clustering is a grouping aid, **not** silent deduplication. Similar words or a guessed shared cause never merge distinct reproducible symptoms into a dropped duplicate until code inspection proves they are one defect; keep each distinct symptom/reproducer listed under the cluster (or combine into one multi-case `BF` with all reproducer cases attached) so no real symptom vanishes.

### Deduplication and open BF re-triage

Before finalizing any finding, check the project's **full ledger** — open tasks (`backlog/`, `node ops/backlog_cli.mjs list --json`) **and** archived tasks (`backlog/archive/`, `ledger(backlogOf()).all` in `ops/backlog_cli.mjs`) — plus prior bugbash plans if present. Record `dedupe: { matches: [...taskIds], verdict }` on every finding:

| `dedupe.verdict` | When used | Disposition in `PLAN.md` |
| --- | --- | --- |
| `new` | No open or archived task matches the symptom/reproduction (related tasks, if any, listed in `matches` with why distinct). | Proposed as a new `BF` or `RS` member. |
| `existing-open-bf` | Matches an eligible open agent-owned `TODO` `BF` task (either surfaced by open-BF re-triage or matched by a new hunt finding). | Proposed once with `source: open-bf`, `task: <BF-id>` and refreshed evidence/reproducer; at mint, added as an initiative member without creating a duplicate task (`T-MXAB597NJB5K` AC3). |
| `duplicate-drop` | Identical reproduction/symptom already covered by an open `IN_PROGRESS`/`IN_REVIEW` task, another finding in the same plan, or an intentionally `WONTFIX`/rejected decision with no material new evidence. | Placed in the plan's **Excluded** inventory with matched task id(s) and reason; never proposed as a duplicate bash task. |
| `regression-of-archived` | Identical or closely related symptom to a previously `DONE` archived task, now reproducing again at `HEAD`. | Proposed as a new `BF` (citing the archived task id in `dedupe.matches` and `expectationSource` so the fix worker reads the prior fix and regression test). |

For **already-open `BF` tasks** specifically (operator decision 2026-12-05):

- Every agent-owned `TODO` `BF` task is re-checked against `HEAD`. If it still reproduces, it enters `PLAN.md` as `source: open-bf`, `task: <id>`, `dedupe.verdict: existing-open-bf` (merging any newly discovered reproducer details). If it no longer reproduces on `HEAD`, it is listed under **Excluded** with `reason: cannot reproduce on HEAD (candidate to close)` so the operator can verify and close it rather than wasting a bash worker.
- Every `DEFERRED`, `BLOCKED`, or operator-owned open `BF` task (plus any `IN_PROGRESS`/`IN_REVIEW` task held by a live worker/PR) is **never** silently omitted and **never** auto-included: it appears in `PLAN.md`'s **Excluded** inventory with its exact status, owner and `blocked_reason` so the operator can inspect and explicitly pull it in at **proposed** `orbit bugbash approve` if desired.

### Bugfix (`BF`) versus investigation (`RS`)

Following `docs/OPS-MENU.md` ("Bug / defect intake") and `templates/kinds/bugfix.md`:

- **File `kind: bugfix` (`BF`)** when **all four** hold: (1) a clear, current `expectationSource` settles what correct behaviour is, (2) an executable reproducer fails deterministically on `HEAD` for the stated defect, (3) cross-check confirms both failure and expectation (`verdict: confirm`, `expectation: supported`), and (4) the fix scope is bounded to verifiable code/test changes without an unsettled product trade-off. **Unknown root cause alone does NOT force `RS`** if the symptom, expectation and regression check are concrete and bounded — the fix worker localises the cause under `packs/implement-bugfix.md` and `plugin/skills/systematic-debugging/SKILL.md`.
- **File `kind: investigation` (`RS`)** instead of `bugfix` when **any** of these hold:
  1. **Ambiguous or conflicting expectation:** docs, specs and tests disagree, or no authoritative `expectationSource` exists and deciding the intended behaviour is a product/architecture choice.
  2. **Non-reproducible or intermittent without a local reproducer:** historical CI/drain logs or staging errors show real recurring harm, but no deterministic local reproducer can be built yet (investigation must capture trace instrumentation or narrow the race first).
  3. **Unbounded cross-system or architectural cause:** the failure indicates a structural boundary flaw (e.g., cross-service protocol, sandbox architecture or schema migration) whose fix requires design trade-offs rather than a localized patch.
  4. **Unavailable environment/access:** confirming the bug requires credentials, hardware, OS or external state unavailable to the hunt sandbox.

### Adequate reproducer and expectation source

To eliminate "failing for the wrong reason" tests (30.0% of generated tests in [S3]) and speculative style complaints:

- **An adequate reproducer** (`reproducer: { path, command }`) MUST:
  1. Live as a self-contained file under `<runDir>/reproducers/` (for `node --test` projects, a minimal `.test.mjs` case ready to land as a pending `todo` test at mint, or the project's **proposed** `bugbash.pendingTest` convention).
  2. Execute hermetically under containment (`ops/einstein_replay.mjs` `replayCommand` on macOS Seatbelt: network denied, writes only under the run/scratch folder, host credentials denied, bounded by timeout and output bytes) — or, for declared-target runtime bugs that require a live local server, spin up its own ephemeral loopback fixture inside the test/command with zero host mutations.
  3. Fail specifically on the defect's assertion (not on a syntax error, missing import, wrong CLI flag, broken mock, or environment mismatch) on untouched `HEAD`, and assert the *expected* contract so that a genuine fix makes it pass without editing the assertion (`F -> P` semantics in [S2]).
  4. Avoid wall-clock sleeps (`tests/no-clock-coordination.test.mjs`), real `HOME` access, production/external URLs, or project-specific names/secrets (`tests/scan.test.mjs`).
- **An adequate `expectationSource`** MUST name a concrete, verifiable authority establishing that `expected` is required (not merely the hunter's preference), in one of four classes:
  1. **Documented specification or contract:** exact path + heading/line in `docs/*.md`, `AGENTS.md`, `README.md`, config schema (`plugin/lib/config.mjs`), CLI `--help` or API schema — explicitly **excluding** sections marked **proposed** or retired.
  2. **Existing test or guard invariant:** exact `tests/*.test.mjs` assertion, hook/guard rule (`plugin/lib/rule-guard.mjs`, `ops/packs.mjs`), or prior archived bugfix task (`backlog/archive/bf-*.md`) for a regression.
  3. **Hard runtime/safety invariant:** uncaught exception/crash on valid or malformed-but-untrusted input, silent data corruption/loss, security/sandbox/origin/credential containment escape, zombie process leak or deadlock.
  4. **Explicit operator decision or open bug report:** exact `Operator decision (YYYY-MM-DD)` line or open `BF` task id.

### Cross-check protocol and challenge stop

Per operator decision (2026-12-05) and `T-MXAB597NJB5K` AC1, before the operator sees `PLAN.md` at **proposed** `orbit bugbash approve`:

1. **Host contained replay first:** the host executes each finding's `reproducer.command` via `replayCommand` in `ops/einstein_replay.mjs` (Seatbelt `sandbox-exec`, network denied, writes confined to run folder, host credentials denied, bounded timeout and byte cap — never uncontained on the host, and never via uncontained host-side MCP). If containment is unavailable (`not run — containment unavailable`), the finding cannot be marked `confirm` and stays `unclear`.
2. **Cross-provider read-only review:** the host passes the finding (`expected`, `actual`, `expectationSource`), the reproducer source, and the bounded replay exit code and output to a read-only cross-check agent on **another provider** (e.g., Claude hunter → Codex or Antigravity Carbon checker; Codex hunter → Claude or Antigravity Carbon checker; never Mirror, which has `sandbox: null` in `chain/harnesses.mjs` and cannot enforce a read-only boundary). Cross-provider pairing hedges against same-model self-preference [S6] without assuming it eliminates shared blind spots.
3. **Two independent questions the cross-check agent MUST answer:**
   - **Failure confirmation (`verdict`: `confirm` | `refute` | `unclear`):** Did the contained replay actually fail, and did it fail *because of the stated defect in target code* rather than a Mechanical Failure (environment error, wrong API call, output format mismatch) or Misimplementation (incorrect mock, bad setup, flawed assertion) [S3]?
   - **Expectation challenge (`expectation`: `supported` | `unsupported` | `unclear`):** Does the cited `expectationSource` exist at `HEAD`, remain current (not proposed/retired), and actually require the claimed `expected` behaviour? The checker must cite the verified doc, spec, test, invariant or report in `reason`.
4. **Exclusion default:** any finding with `verdict !== 'confirm'` OR `expectation !== 'supported'` is marked with the checker's `reason` and moved to the excluded-by-default group at approval (visible to the operator, never silently promoted to a bash `BF`).
5. **Pending-test landing and challenge stop (**proposed**):** on operator approval, confirmed `BF` reproducers are committed at mint as pending tests (e.g., `test('...', { todo: 'BF-...' }, ...)` in `node --test`, or **proposed** `bugbash.pendingTest`), keeping `main` CI green until the fix worker un-marks `todo` and lands the fix (`T-MXAB597NJB5K` AC3–AC4). During the bash, **proposed** landing guards refuse merges if the reproducer stays `todo` or its assertion was altered, and **any rung may challenge the reproducer with concrete evidence** (**proposed** failure class `reproducer-challenged`), which immediately stops escalation and routes the task to the operator instead of climbing to a stronger model (`T-MXAB59JRSQSG` AC4).

### One-sitting operator approval layout

To keep operator approval bounded to one sitting (and prevent alert fatigue — manual review of noisy alarms costs 10–20 minutes per item in [S1]):

- Put a **top-of-plan summary table** first: `id | kind | severity | confidence | cluster | source/task | crossCheck | title | points`, sorted by `severity` (`critical` → `low`), then `cluster`, then `confidence`.
- Display the **policy block** prominently (`maxAttempts`, `ladder`, `budgetUsdPerBug`, `budgetUsdPerBash`, `exceptionExpires`) alongside remaining machine paid budget (`lib/router/budget.mjs`) so the operator approves scope and spending envelope together.
- Separate **Proposed bash members** (cross-check `confirm` + `supported`, plus `RS` items) from **Excluded by default** (cross-check refuted/unsupported/unclear, `duplicate-drop`, non-reproducing open BFs, and `DEFERRED`/`BLOCKED`/operator-owned open BFs), each with a one-line reason, so the operator scans approved items first and inspects excluded items only to override.
- Enforce a **soft cognitive cap** (**inference**): if a broad unfocused hunt surfaces more than ~15 confirmed findings, group tightly by `cluster` and suggest narrowing future hunts with `--focus <area>` or `--since <ref>` rather than dumping dozens of unclustered low-severity items into one approval screen.

## False positives

Unchecked LLM bug hunting and test generation produce high false-positive rates across static analysis, reproduction tests and web UI testing. Published primary studies quantify both the baseline noise and which controls materially raise precision:

| Source | Domain & setup | Observed precision / false-positive evidence | Limits |
| --- | --- | --- | --- |
| **[S1]** Du et al. (2026), *Reducing False Positives in Static Bug Detection with LLMs* (`arxiv.org/html/2601.18844v1`) | Industrial study at Tencent: 433 real enterprise alarms from BkCheck (328 FP = **75.8%**, 105 TP) across NPD, OOB and Div-by-Zero; GPT-4o, Claude-Opus-4, Qwen-3-Coder, DeepSeek-R1. | Standalone basic prompting yields **0.26–0.29 precision**; CoT prompting also stalls at **0.28–0.29**; few-shot reaches **0.26–0.46**. Hybrid static-analysis + LLM path-feasibility filtering (`LLM4SA`, `LLM4PFA`) reaches **0.63–0.93 precision** and eliminates **94–98% of FPs** (`FPR_R` 0.94–0.98 for `LLM4PFA`, recall 0.75–0.88) at 2.1–109.5 s and $0.0011–$0.12 per alarm vs 10–20 min manual triage. | Single company, C/C++ codebase, 3 bug classes; filters alarms *from* an enterprise SAT rather than open-ended LLM scanning; used majority vote over repeated runs. |
| **[S2]** Mündler et al. (2025), *SWT-Bench* (`arxiv.org/html/2406.12952v3`) | Python real-world GitHub issues (SWE-Bench-Lite derived); code agents generating executable Fail-to-Pass (`F -> P`) reproduction tests. | Filtering SWE-Agent patches by generated `F -> P` / `P -> P` tests more than doubles patch precision from ~20% to **47.8%** (at 20% recall) — yet **52.2% of filtered patches still fail golden validation**, and solved-issue overlap between SWE-Bench and SWT-Bench is uncorrelated (7 of 44/50, p = 72.8%). | Python-only popular GitHub repos; pre-cutoff contamination risk; scoped to issues testable via isolated unit tests. |
| **[S3]** Filippelli et al. (2026), *Taxonomy of Failing Bug Reproduction Tests on SWT-Bench* (`arxiv.org/html/2611.13395v1`) | Manual taxonomy of **435 failing reproduction tests** from AssertFlip (45.5% resolve) and OpenHands (62.4% resolve with GPT-5-mini) on SWT-Bench Verified across GPT-4o-mini and GPT-5-mini. | **Mechanical Failure** and **Misimplementations** (Logical Failure, Incorrect Assertion, Incorrect Input/Mock) account for **30.0% of all generated tests**; top mechanical subclasses are **Environment Error (12.1%)**, **Wrong API Call (10.2%)** and **Output Format Inconsistency (2.6%)**, alongside **Requirement Misunderstanding**. | Python-only SWT-Bench Verified; two frameworks and two mini-tier models; potential data leakage and stochastic variance. |
| **[S4]** Teoh et al. (2026), *WebTestPilot* (`arxiv.org/html/2602.11724v3`, FSE 2026) | End-to-end web bug detection across 4 bug-injected web apps (BookStack, Indico, InvoiceNinja, PrestaShop). | Unstructured LLM web-testing baseline (PinATA) achieves **0.26 precision** (0.69 recall) due to implicit-oracle hallucination and memory truncation. Inferring explicit symbolic pre-/post-conditions over GUI elements raises precision and recall to **0.96 / 0.96**. | Bug-injected benchmark on 4 apps; assumes natural-language specifications are **self-contained and complete**, which real bugbashes frequently lack. |
| **[S5]** Google Project Zero & DeepMind (2024), *From Naptime to Big Sleep* (`projectzero.google/2024/10/from-naptime-to-big-sleep.html`) | Variant-analysis hunting on SQLite seeded by recent commit diffs in a sandboxed debugger/execution harness. | Found a real exploitable stack buffer underflow (`seriesBestIndex`, `-1` sentinel `iColumn`) missed by 150 CPU-hours of AFL fuzzing and OSS-Fuzz; execution-verified PoCs separated real crashes from static hypotheses, with human triage before reporting. | Single disclosed vulnerability case study on C/SQLite with debug assertions enabled; total runs, false-positive count and compute spend are not reported. |
| **[S6]** Panickssery, Bowman & Feng (2024), *LLM Evaluators Recognize and Favor Their Own Generations* (`arxiv.org/abs/2404.13076`) | Controlled self-recognition and self-preference experiments on GPT-4 and Llama 2. | Evaluators recognize their own outputs above chance and exhibit a linearly correlated self-preference bias against equally rated alternatives. | Text summarization/evaluation tasks, not code reproducer validation; cross-provider review hedges self-preference but does not eliminate shared errors. |

**None found (recorded gaps):** No controlled empirical study was found measuring end-to-end false-positive rates, precision, or operator triage burden across a combined four-source (static + records + browser + CLI/API) agentic bugbash, nor any benchmark quantifying precision specifically for autonomous CLI/API contract probing. Transferring [S1]–[S6] into Orbit's four-source control stack is an **inference**.

**Resulting false-positive controls in Orbit's bugbash (**inference** from [S1]–[S6]):**

1. **No static-only `BF` findings:** because standalone LLM static prompting sits at 0.26–0.29 precision [S1], every `bugfix` requires a trace to an entrypoint plus an executable failing reproducer [S2, S5] — otherwise it is downgraded to `RS` or dropped.
2. **Mandatory `expectationSource`:** counters implicit-oracle hallucination (0.26 precision without structured specs in [S4]) and Requirement Misunderstanding [S3]; stylistic or ungrounded complaints fail validation before approval.
3. **Contained replay before cross-check (`ops/einstein_replay.mjs`):** catches the 12.1% Environment Error and broken-setup mechanical failures [S3] deterministically on the host before spending reviewer tokens.
4. **Cross-provider confirmation of *both* failure cause and expectation:** hedges same-model self-preference [S6] and explicitly targets the 30.0% Mechanical/Misimplementation failure rate [S3] (wrong API call, wrong mock, flawed assertion).
5. **Reproducer frozen at mint + challenge stop + full CI:** because even `F -> P` tests leave 52.2% false-pass risk on SWE-Agent patches [S2], fix workers cannot weaken the reproducer, must pass the full suite (`ci-ok`) and High-tier independent seat (`orbit router seat`), and can halt escalation via `reproducer-challenged` if a subtle test bug slipped past triage.

## Escalation evidence

Orbit's Router baseline ([ROUTER.md](../ROUTER.md#bounded-recovery), [model-routing design spec](../superpowers/specs/2026-11-02-model-routing-design.md#evaluation-acceptance-and-recovery)) frames recovery escalation around **conditional rescue** and **five cascade applicability conditions**, not a presumption that stronger or higher-effort models rescue failed fixes.

### Published evidence on conditional rescue and escalation

| Source | Task & model pair | Key finding on escalation / rescue | Limits |
| --- | --- | --- | --- |
| **[S7]** Dekoninck, Baader & Vechev (2025), *Unified Routing and Cascading* (`arxiv.org/html/2410.10347v2`) | RouterBench pools, 4 Qwen coder/math models, and offline replay of 10 SWE-bench agent submissions (Appendix D). | Cascades only beat direct routing when post-attempt output yields materially stronger quality information than input features alone; noisy verifiers erase cascade gains, and optimized cascades can lose to simpler baselines (Appendix H). | Offline replay using ground-truth SWE-bench correctness (an oracle unavailable at runtime) and proxy costs (elapsed seconds, tokens × parameters). |
| **[S8]** Pishehvar, Morandi & Viswanathan (2026), *Evaluating Escalation Signals* (`arxiv.org/html/2610.07354v1`) | Gemma-3 1B→12B (GSM8K), Qwen2.5 0.5B→7B (arithmetic), PopQA preflight. | Separates **error detection** ("did attempt 1 fail?") from **conditional rescue** ("will the stronger model succeed on attempt 1's failures?"). PopQA fails rescue headroom due to shared missing knowledge; synthetic gains vanish under input-difficulty controls, and verification overhead can erase savings. | Math/QA benchmarks rather than repository bugfixes; small open-weight models; preprint. |
| **[S9]** He et al. (2026), *CodeRescue: Budget-Calibrated Recovery Routing for Coding Agents* (`arxiv.org/html/2607.19338v1`) | Execution failures across APPS, TACO, BigCodeBench, LiveCodeBench, CodeContests (GPT-5.4-nano → GPT-5.4; portability check Gemini-2.5-Flash → Pro). | **Always escalating to the stronger model underperforms choosing among repair, fresh replanning and escalation:** Table 1 always-escalate resolves **0.686** at 7.22 millidollars/recovery vs learned recovery routing resolving **0.817** at 5.51 millidollars/recovery (or 0.717 at 2.56 millidollars). | Single-file benchmark coding with test suites, not multi-file repository PRs; unsolvable cases excluded from training; scorer serving/training cost excluded; cost theorem bounds mean cost, not quality; preprint. |
| **[S10]** Shaikh (2026), *Bayesian Self-Escalation in Hierarchical LLM Agents* (`arxiv.org/html/2608.24087v1`) | Sanitized MBPP (257 tasks), Qwen2.5-Coder-1.5B junior → 7B senior. | On verified junior failures, the stronger senior rescued **54 of 97 (55.7%)**, while **43 of 97 (44.3%) failed on both models** — quantifying substantial shared-failure correlation even across a ~4.7× parameter jump. | Short Python functions (MBPP), small models, greedy single seed, logit access unavailable in Orbit CLIs, generated tokens rather than dollars or wall time; preprint. |
| **[S11]** Rank et al. (2026), *PostTrainBench* (`arxiv.org/html/2603.08640v1`) | 28 model–benchmark pairs on long-horizon ML post-training agent runs, 3 repeats. | Effort scaling is **not monotonic**: GPT-5.1 Codex-Max medium scored **19.7** vs high **17.2** using fewer tokens, while GPT-5.3 Codex reversed direction (medium 13.77 vs high 17.76). | Post-training ML tasks rather than repository bugfixes; compaction as cause of the reversal is the authors' hypothesis; preprint. |

### Orbit's own records and explicit none-found gaps

- **Orbit launch ledger ([router-frontier-benchmark.md](router-frontier-benchmark.md#observational-evidence-the-launch-ledger)):** across 369 routed policy rows in Windows A and B (2026-11-05 to 2026-12-02), Orbit recorded **0 recovery launches** and **0 paired `ops/router_benchmark.mjs` trials**. Orbit has **no measured local conditional rescue rate** for any profile transition in `RECOVERY`.
- **None found (recorded gaps):**
  1. **Multi-rung (3+ step) cross-vendor escalation ladders on real repository bugfixes:** *none found.* Published studies test single-step weak→strong escalation [S8, S9, S10], single-step recovery-action choice [S9], or offline oracle-graded sweeps [S7]. No published study measures conditional rescue at rung 3 or rung 4 after two distinct frontier models have already failed on the same repository bugfix with a frozen pending reproducer.
  2. **Marginal value of handing off failed-attempt branch diffs across vendors:** *none found* as a controlled experiment on multi-file repositories (handing off diagnostics + branch is an **inference** consistent with Orbit's `handoff` contract in `lib/router/recovery.mjs`, carrying a risk of anchoring the successor on a flawed first-rung hypothesis unless the successor also reads raw reproducer evidence and `plugin/skills/systematic-debugging/SKILL.md`).

### Audit against Orbit's five cascade applicability conditions

Evaluating the proposed bugbash ladder against the five conditions in [ROUTER.md](../ROUTER.md#bounded-recovery) and the [model-routing spec](../superpowers/specs/2026-11-02-model-routing-design.md#evaluation-acceptance-and-recovery):

| Cascade condition | Bugbash status | Operational consequence |
| --- | --- | --- |
| 1. Independent verification is adequate | **Partially met (stronger than ordinary tasks, not complete)** | Cross-checked failing reproducer committed at mint + full `ci-ok` suite + High-tier independent seat (`orbit router seat`) raise verification above worker-written tests, though [S2] shows reproducer tests alone still admit false passes. |
| 2. Allowed recovery has measured conditional rescue | **Not met (0 Orbit launches; no 3+-rung literature)** | Ladder is authorized **solely** as an expiring operator exception logged `excepted` (never `pass`); per-rung rescue metrics must be logged so evidence accumulates from use. |
| 3. Post-attempt information improves the decision | **Partially met (deterministic failure signal, uncalibrated rescue)** | A verified reproducer failure + exact CI/test diagnostics prove *that* rung `n` failed (and separate code failure from infra/requirements/reproducer defects), but do not predict whether rung `n+1` will rescue it [S8]. |
| 4. Full-path resources and latency are acceptable | **Unmeasured; bounded by caps** | Enforced via `budgetUsdPerBug`, `budgetUsdPerBash`, `maxAttempts`, machine ledger (`lib/router/budget.mjs`), and `cost-unknown-budget-hold` (`T-MXAB59JRSQSG` AC5). |
| 5. Failed attempts and side effects are contained | **Met by design contract** | Worktree isolation per task, single writer lease, frozen reproducer integrity checks at landing, and immediate halt on `reproducer-challenged`, infra failures, live predecessors, or budget exhaustion. |

**Why the ladder is built anyway:** Socrates' 2026-12-05 seedling critique specifically noted the absence of measured multi-attempt rescue evidence and recommended a pilot gate first. The operator explicitly declined that gate (2026-12-05) and authorized building the ladder as a scoped, expiring bugbash-only exception logged `excepted`. Consequently, `T-MXAB59JRSQSG` treats the ladder as an **authorized, unproven operational experiment** and records per-rung **eligible failures**, **attempted escalations**, and **verified rescues** in the drain report (`report.json`, `REPORT.md`) so the operator can trim or retire non-rescuing rungs once real data exists.

## Repository claim checks

Verified read-only on 2026-12-07 at commit `ca125f2`:

| Surface | Verified repository anchor and observed state | Limits |
| --- | --- | --- |
| `ops/einstein_scan.mjs` | Exists; exports `RULE` (`{ occurrences: 3, tasks: 2, days: 30 }`), `CAUSES`, `ORCHESTRATOR_EVENTS`, `scan`, `gather`, `scanMain`; writes `<state>/einstein/candidates.json`; flags missing/truncated sources in `coverage.sources`. | Requires `gh pr list` for merged PRs; unavailable `gh` fails scan visibly rather than reporting quiet. |
| `ops/backlog_cli.mjs` | `list --json` returned 62 open tasks; `ledger(backlogOf()).all` returned 1,471 total tasks (62 open + 1,409 archived). Open `BF` tasks at `ca125f2`: 14 total — 8 eligible (`TODO`/`agent`) and 6 excluded (`2 TODO/operator`, `2 DEFERRED/agent`, `1 BLOCKED/agent`, `1 DEFERRED/operator`). | Snapshot counts at `ca125f2`; non-built-in project backlogs use their configured `backlog.cli` or adapter. |
| `ops/einstein.mjs` & `ops/brainstorm.mjs` | `einsteinLaunch` reuses seedling sandbox (`claudeArgs`, `codexArgs`, `codexPreflight`, `CODEX_DISABLE`, `markdownOnlyDenies`, `edit-guard`). `markdownOnlyDenies(dir)` currently blocks non-`.md` files anywhere under `dir/**` and must be scoped in `T-MXAB58FTR9JT` to permit `<runDir>/reproducers/` and `<runDir>/evidence/`. | Checked by code read; no hunt launcher runs at `ca125f2`. |
| `ops/einstein_replay.mjs` | Exists; exports `replayCommand` and `replayProfile` under macOS `/usr/bin/sandbox-exec` (denies network, writes outside `runDir`, credential reads, Mach lookups, cross-process signals/info; defaults 60 s and 65,536 bytes). | macOS Darwin only; non-Darwin returns `not run — containment unavailable on <platform>`. |
| `ops/packs.mjs` | Enforces `PACK_MAX_BYTES = 12_000`, `PACK_SECTIONS = ['Pinned', 'Guidance']`, unique `R-<4>` ids, and byte-equality of Pinned rules against `sourceLines(source, text)` (which strips `- ` / `1. ` markers and joins wrapped lines with one space). `PINNED_MAX_BYTES` (1,500 bytes) applies to `implement-*` packs. | `packs/bughunt.md` does not exist yet (**proposed**, `T-MXAB580TM4RP`). |
| `lib/router/profiles.mjs` & `lib/router/activation.mjs` | Verified `POLICY_VERSION = 'orbit-best-guess-v2'`, `PREFERENCES`, `RECOVERY`, `PROFILES`, `RETIRED_PROFILES`, `FRONTIER_REVIEW_SEATS`, and `TRUSTED` (10 high-consequence profiles: `sol-high`, `sol-medium`, `astra-high`, `astra-62-high`, `opus-high`, `sonnet-medium`, `sonnet-high`, `fable-medium`, `neon-sub-xhigh`, `neon-xhigh`). | Operational hypotheses; 0 paired trials and 0 recovery launches recorded in [router-frontier-benchmark.md](router-frontier-benchmark.md). |
| `lib/router/attempts.mjs`, `lib/router/budget.mjs`, `ops/drain.mjs`, `chain/prices.json` | Hard 2-attempt cap verified in `recoveryDecision`, `drainPinnedRecoveryDecision` and `beginAttempt` (`attempts.length >= 2`, `max_attempts !== 2`). `budget.mjs` sets `target_usd: 25`, `ceiling_usd: 75`. `ops/drain.mjs` `spendOf()` currently adds `0` when `evidence.json` has `cost_usd: null` while `tokensOf()` sums tokens separately. `chain/prices.json` lists Anthropic and Gemini 4 (`hydrogen`, `neon`, `carbon`) token rates, and lists no OpenAI/Codex rates. | Confirms why `T-MXAB59JRSQSG` AC5 requires explicit `cost-unknown-budget-hold` or token-rate estimation rather than `$0` accounting. |

## Sources

All external primary URLs below were accessed and verified on 2026-12-07. Dates are publication or inspected-version dates.

- **S1 — Xueying Du, Jiayi Feng, Yi Zou, Wei Xu, Jie Ma, Wei Zhang, Sisi Liu, Xin Peng, Yiling Lou**, *Reducing False Positives in Static Bug Detection with LLMs: An Empirical Study in Industry*, arXiv v1, 2026-01-26. [Primary paper](https://arxiv.org/html/2601.18844v1). Enterprise C/C++ static-analysis alarm filtering at Tencent; does not evaluate open-ended LLM scanning without a static analyzer.
- **S2 — Niels Mündler, Mark Niklas Müller, Jingxuan He, Martin Vechev**, *SWT-Bench: Testing and Validating Real-World Bug-Fixes with Code Agents*, arXiv v3, 2025-02-07. [Primary paper](https://arxiv.org/html/2406.12952v3). Python GitHub issues; unit-testable defects only, with pre-cutoff contamination risk.
- **S3 — Luca Filippelli, Hamed Taherkhani, Hung Viet Pham, Hadi Hemmati**, *A Taxonomy of Failing Bug Reproduction Tests on SWT-Bench*, arXiv v1, 2026-11-10. [Primary paper](https://arxiv.org/html/2611.13395v1). Python SWT-Bench Verified across AssertFlip and OpenHands with GPT-4o-mini and GPT-5-mini.
- **S4 — Xiwen Teoh, Yun Lin, Duc-Minh Nguyen, Ruofei Ren, Wenjie Zhang, Jin Song Dong**, *WebTestPilot: Agentic End-to-End Web Testing against Natural Language Specification by Inferring Oracles with Symbolized GUI Elements*, PACMSE / FSE 2026, arXiv v3, 2026-04-23. [Primary paper](https://arxiv.org/html/2602.11724v3). Four bug-injected web apps assuming self-contained, complete natural-language specifications.
- **S5 — Google Project Zero & Google DeepMind**, *From Naptime to Big Sleep: Using Large Language Models To Catch Vulnerabilities In Real-World Code*, 2024-11-01. [Primary engineering report](https://projectzero.google/2024/10/from-naptime-to-big-sleep.html). Single disclosed SQLite variant-analysis case study; no denominator of attempted commits or false-positive rate.
- **S6 — Arjun Panickssery, Samuel R. Bowman, Shi Feng**, *LLM Evaluators Recognize and Favor Their Own Generations*, arXiv v1, 2024-04-15. [Primary paper](https://arxiv.org/abs/2404.13076). Text summarization/evaluation self-preference study; transfer to code reproducer triage is an inference.
- **S7 — Jasper Dekoninck, Maximilian Baader, Martin Vechev**, *A Unified Approach to Routing and Cascading for LLMs*, arXiv v2, 2025-02-14. [Primary paper](https://arxiv.org/html/2410.10347v2). Offline replay with oracle SWE-bench ground truth and proxy cost units.
- **S8 — Ramin Pishehvar, Andrea Morandi, Mahesh Viswanathan**, *Evaluating Escalation Signals for LLM Routing: Targets, Controls, and Five Ways to Fool Yourself*, arXiv v1, 2026-10-05. [Primary preprint](https://arxiv.org/html/2610.07354v1). GSM8K, synthetic arithmetic and PopQA on smaller open-weight models, not repository bugfixes.
- **S9 — Qijia He et al.**, *CodeRescue: Budget-Calibrated Recovery Routing for Coding Agents*, arXiv v1, 2026-07-21. [Primary preprint](https://arxiv.org/html/2607.19338v1). Single-file competitive/coding benchmarks excluding unsolvable problems from training and excluding scorer overhead from call cost.
- **S10 — Nadeem Shaikh**, *Knowing When to Ask for Help: Bayesian Self-Escalation in Hierarchical LLM Agents*, arXiv v1, 2026-08-25. [Primary preprint](https://arxiv.org/html/2608.24087v1). Sanitized MBPP on Qwen2.5-Coder 1.5B/7B using token logits unavailable in Orbit CLI harnesses.
- **S11 — Rank et al.**, *PostTrainBench: Can LLM Agents Automate LLM Post-Training?*, arXiv v1, 2026-03-09. [Primary preprint](https://arxiv.org/html/2603.08640v1). Long-horizon ML post-training tasks; non-monotonic effort evidence, not software bugfixes.
- **T1 — Microsoft**, *Playwright MCP*, repository documentation, accessed 2026-12-07. [Primary documentation](https://github.com/microsoft/playwright-mcp). Living documentation; confirms `--headless`, `--isolated`, `--output-dir`, telemetry tools, and that `--allowed-origins` is not a security boundary and does not govern redirects.

## Verdict

Downstream tasks `T-MXAB580TM4RP`, `T-MXAB58FTR9JT`, `T-MXAB58WCQHLK`, `T-MXAB597NJB5K` and `T-MXAB59JRSQSG` should derive the **proposed** bughunt pack, plan schema and drain escalation policy from the contracts below.

### Numbered rules `packs/bughunt.md` must pin (**proposed**, `T-MXAB580TM4RP`)

`packs/bughunt.md` (loaded by **proposed** `plugin/skills/bughunt/SKILL.md` for hunters only; fix workers keep `packs/implement-bugfix.md` and `plugin/skills/systematic-debugging/SKILL.md`) must pin these nine rules verbatim in `## Pinned`, each with a unique `R-<4>` id and `(source: docs/research/bugbash-method.md)` so `ops/packs.mjs` verifies byte-equality:

1. Stay read-only over the repository, backlog, databases and host credentials; write only inside the run folder, with non-Markdown files allowed strictly under `<runDir>/reproducers/` and `<runDir>/evidence/`.
2. Record HEAD, observation timestamp, sources scanned, focus or since filter, and every skipped or unreadable source; never report a missing or unreadable source as zero findings.
3. Read both open and archived backlog tasks before filing: re-check eligible agent-owned TODO BF tasks as `source: open-bf` candidates, list DEFERRED, BLOCKED, operator-owned or active BF tasks in the excluded inventory with their reason, and never silently duplicate an existing task.
4. Require `expected`, `actual`, a verified current `expectationSource` (doc, spec, test, invariant or bug report, never a proposed-only section or style preference) and a minimal executable `reproducer` under `<runDir>/reproducers/` for every `kind: bugfix` finding.
5. Classify a finding as `kind: investigation` instead of `kind: bugfix` whenever the expectation is ambiguous, reproduction is unavailable or non-deterministic without a local failing test, or the fix spans architectural or product trade-offs; never fabricate a reproduction.
6. Cluster findings sharing a suspected root cause under one `cluster` slug to avoid parallel drain write collisions, while deduplicating only on identical symptom and reproduction rather than similar wording or a guessed cause.
7. For browser and CLI/API sources, probe only an Orbit-started loopback app or a staging URL declared in the main checkout config; never touch production or undeclared origins, run CLI/API probes in a scratch HOME with inherited ORBIT_* variables stripped, and save screenshots, console, network and command logs under `<runDir>/evidence/`.
8. Rate technical defect `severity` separately from blast-radius impact and scheduling urgency, and rate `confidence` from observed verification strength; never invent composite priority scores or assign dispatch order.
9. Write only findings, reproducers, evidence and proposed `PLAN.md` for host validation, cross-provider cross-check and whole-plan operator approval; zero findings is a valid outcome, and the hunter never mints tasks, edits code, commits or pushes.

Recommended `## Guidance` items for `packs/bughunt.md` (may be freely worded under `docs/PACKS.md`): start static hunts from `--since`/recent diffs and boundary guards; run `orbit einstein scan --json` and separate agent-causal failures from flakes/infra before tracing records to `HEAD`; repeat runtime UI/CLI bugs from a clean state to filter flakes; keep reproducers small and `node --test` `todo`-ready with zero wall-clock sleeps (`tests/no-clock-coordination.test.mjs`).

### Required plan and finding format (**proposed**, `T-MXAB580TM4RP`)

`ops/bugbash_format.mjs` (**proposed**) exports `parsePlan(markdown)` and `validatePlan(plan)` and provides `node ops/bugbash_format.mjs validate <PLAN.md>` (exit `0` valid, exit `1` listing every violation):

| Scope | Required field | Contract and validation rule (**proposed**) |
| --- | --- | --- |
| Front matter | `run` | Non-empty string matching the hunt run id. |
| Front matter | `focus` | Non-empty string (`--focus`/`--since` scope) or `null`. |
| Front matter | `sources` | Non-empty list of distinct slugs from `static`, `records`, `browser`, `cli-api`, `open-bf`. |
| Front matter (`policy`) | `maxAttempts` | Positive integer matching `1 <= maxAttempts <= policy.ladder.length` (default `4`, or `ladder.length` when edited at approval). |
| Front matter (`policy`) | `ladder` | Non-empty ordered list of Router profile ids, each verified present in `PROFILES` (and absent from `RETIRED_PROFILES`) in `lib/router/profiles.mjs`; unknown or retired profile ids refuse validation. |
| Front matter (`policy`) | `budgetUsdPerBug`, `budgetUsdPerBash` | Positive finite numbers with `budgetUsdPerBug <= budgetUsdPerBash` and `budgetUsdPerBash <= ceiling_usd` (`75` in `lib/router/budget.mjs`, so no plan exceeds the machine paid grant). |
| Front matter (`policy`) | `exceptionExpires` | Valid ISO-8601 date or timestamp in the future (default 7 days, capped at 30 days from approval). |
| Finding | `id`, `title` | Unique finding id (e.g., `F1`, `F2`) and non-empty defect title. |
| Finding | `source` | One of `static`, `records`, `browser`, `cli-api`, `open-bf`. |
| Finding | `task` | Existing backlog `BF` id when `source: open-bf`; `null` otherwise. |
| Finding | `kind` | `bugfix` or `investigation`. |
| Finding | `expected`, `actual` | Non-empty observable expected and actual behaviour strings. |
| Finding | `expectationSource` | Required non-empty authoritative citation for `kind: bugfix` (refused if missing/null); for `kind: investigation`, cites conflicting sources or explicitly records `"ambiguous — <reason>"`. |
| Finding | `reproducer` | `{ path, command }` with non-empty `<runDir>/reproducers/...` relative path and executable command; required non-null for `kind: bugfix` (refused if missing), nullable for `kind: investigation`. |
| Finding | `crossCheck` | `null` before cross-check; once populated, `{ provider, verdict, expectation, reason }` where `verdict` ∈ `{confirm, refute, unclear}` and `expectation` ∈ `{supported, unsupported, unclear}` with non-empty `provider` and `reason`. |
| Finding | `severity`, `confidence` | `severity` ∈ `{critical, high, medium, low}` (technical defect class, separate from impact and urgency); `confidence` ∈ `{high, medium, low}`. |
| Finding | `points` | Positive integer size estimate (e.g., `1`, `2`, `3`, `5`, `8`), editable at approval. |
| Finding | `cluster` | Non-empty kebab-case suspected-cause slug. |
| Finding | `dedupe` | `{ matches, verdict }` where `matches` is a list of inspected task ids (possibly empty) and `verdict` ∈ `{new, existing-open-bf, duplicate-drop, regression-of-archived}`. |
| Plan body | Coverage & Excluded inventory | Records `HEAD`, skipped/missing sources with reasons, and lists excluded `DEFERRED`/`BLOCKED`/operator-owned open BFs, `duplicate-drop` items and cross-check-excluded findings with reasons for one-sitting operator review. |

### Recommended default escalation ladder and budgets (**proposed**, `T-MXAB59JRSQSG`)

Drawn directly from `PREFERENCES` and `RECOVERY` in `lib/router/profiles.mjs`, `TRUSTED` in `lib/router/activation.mjs`, `chain/prices.json` and `lib/router/budget.mjs`, obeying Decision 2A (never retrying a verified failure on the same vendor consecutively):

- **Recommended default ladder (`bugbash.ladder`, **proposed**, `maxAttempts: 4`):**
  `['hydrogen-sub-xhigh', 'opus-high', 'neon-sub-xhigh', 'astra-high']`

| Rung | Profile id (`lib/router/profiles.mjs`) | Vendor / harness | Basis in `PREFERENCES` & `RECOVERY` | Consequence & cost-metering behaviour |
| --- | --- | --- | --- | --- |
| 1 | `hydrogen-sub-xhigh` | `google-sub` (`antigravity`) | `PREFERENCES.ordinary[0]` — fast, low-cost subscription entry point for ordinary low-consequence bugs. | Qualified `low` consequence only (not in `TRUSTED`); skipped cleanly to Rung 2 on `high`-consequence tasks or when `google-sub` is unactivated. Gemini token rates exist in `chain/prices.json` (`gemini-4-hydrogen`). |
| 2 | `opus-high` | `anthropic` (`claude`) | `RECOVERY['hydrogen-sub-xhigh'][0]` and `PREFERENCES.consequential[0]` — first cross-vendor frontier jump (Google → Anthropic). | In `TRUSTED` (`high` consequence); reports `cost_usd` directly in `evidence.json` (observed mean $5.74–$9.46/launch in [router-frontier-benchmark.md](router-frontier-benchmark.md)). |
| 3 | `neon-sub-xhigh` | `google-sub` (`antigravity`) | `RECOVERY['opus-high'][0]` and `PREFERENCES.complex[0]` — cross-vendor jump (Anthropic → Google frontier). | In `TRUSTED` (`high` consequence); Gemini token rates exist in `chain/prices.json` (`gemini-4-neon`), avoiding premature `cost-unknown-budget-hold` before Rung 4. |
| 4 | `astra-high` | `openai` (`codex`) | `RECOVERY['neon-sub-xhigh'][1]` and `RECOVERY['opus-high'][1]` — final cross-vendor frontier jump (Google → OpenAI frontier). | In `TRUSTED` (`high` consequence); placed last because Codex reports `cost_usd: null` and has no row in `chain/prices.json`, so an unpriced final rung never blocks an earlier rung inside the same bug. (Operators may substitute `astra-62-high` at approval.) |

- **Ineligibility and non-Google fallback:** if a rung's profile is unactivated, not ready (`antigravity-build-unqualified`), or excluded by consequence (`hydrogen-sub-xhigh` on a `high`-consequence BF), the controller advances to the next eligible rung without spending an attempt (so a `high`-consequence bug starts at `opus-high` and climbs up to `astra-high`, stopping once the top eligible rung finishes even if fewer than `maxAttempts` attempts ran). Projects activating Claude + Codex without Google should default or edit at approval to the 3-rung `TRUSTED` ladder `['sol-medium', 'opus-high', 'astra-high']` (`maxAttempts: 3`, pairing `PREFERENCES.ordinary` → `RECOVERY['sol-medium'][0]` → `RECOVERY['opus-high'][1]`, with an explicit token-rate/token budget configured for `sol-medium` so **proposed** `cost-unknown-budget-hold` does not stall Rung 2).
- **Recommended default budgets (**proposed**, editable at approval inside the machine envelope in `lib/router/budget.mjs`):**
  - **`budgetUsdPerBug: 15`** — fits one `opus-high` rung (~$6–$10 observed mean) plus Gemini token-rate estimates for Rungs 1 and 3 with margin, while preventing any single bug from consuming the machine's US$25 daily target (`target_usd: 25`).
  - **`budgetUsdPerBash: 25`** — matches `lib/router/budget.mjs`'s US$25 local-day target (`target_usd: 25`) by default so a standard bugbash stays inside daily subscription-preference headroom and leaves US$50 of the US$75 machine grant (`ceiling_usd: 75`) untouched for other work; operators may raise it at approval up to the remaining `ceiling_usd` envelope for larger bashes.
  - **Unknown-cost accounting (`cost-unknown-budget-hold`):** because `ops/drain.mjs` `spendOf()` treats `cost_usd: null` as `$0` today, `T-MXAB59JRSQSG` AC5 must price metered-token rungs via `chain/prices.json` (or configured profile rates) and trigger `cost-unknown-budget-hold` (routing instead of escalating) whenever an unpriced rung's spend cannot be bounded against remaining `budgetUsdPerBug` / `budgetUsdPerBash` — alongside `ops/drain.mjs` `tokensOf()` triple-axis limits (`budget_tokens`, wall clock).
  - **`exceptionExpires`:** default **7 days** from approval, hard ceiling **30 days** (matching `orbit router activate --days` in `docs/ROUTER.md`), stored as a scoped operator-terminal-only exception (`surface: "bugbash"`, withdrawable immediately before the next rung, including across restarted drains) and always reported `excepted`, never `pass`.
- **Mandatory non-escalating stops (never climb the ladder):**
  1. `reproducer-challenged` (rung presents concrete evidence that the committed reproducer or `expectationSource` is wrong) → stop climb, route to operator.
  2. Infrastructure, access, or requirements failures (`!failure.verified` or class outside `local-code-error` / `inadequate-approach` / `inadequate-capability`), pending/unknown CI, terminal PR, or live predecessor → hold/stop per `lib/router/attempts.mjs`.
  3. `budget-exhausted` or `cost-unknown-budget-hold` → route to operator, never escalate.
  4. Expired or withdrawn `bugbash` exception → revert immediately to Orbit's 2-attempt non-bugbash ceiling.
  5. Explicit `--profile <id>` operator pin → retains `drainPinnedRecoveryDecision` precedence rather than silently switching vendors.
- **Per-rung measurement requirement:** every bugbash drain report (`report.json` and `REPORT.md`) must emit per-rung counts of **eligible failures**, **attempted escalations**, and **verified rescues** (plus `reproducer-challenged`, `budget-exhausted`, and `cost-unknown-budget-hold` counts) so future reviews can measure whether Rungs 2–4 earn their cost and latency, and retire or reorder rungs on evidence rather than assumption.
