---
id: T-MW8JQAKLWJ1P
title: "Router: finish live qualification and operator activation"
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-09
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Qualify remaining native unattended, child, recovery and paid-budget
      surfaces on current builds; obtain Mirror directory consent and current
      boundary/G1 evidence, verify real enforced allowances, then pass the
      existing activation preview before operator-terminal activation.
    check:
      command: node --test tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/ROUTER.md describes practical activation behavior, its prerequisites
      and rollback with unknown evidence left unknown.
    check:
      command: grep -q 'Practical unattended routing' docs/ROUTER.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: Final-head ci-ok passes; record run id, head SHA and result in the PR
      body. Local suite-green stays unset.
    check:
      command: npm test
      expected_exit: 0
type: EN
kind: feature
spec:
  inputs:
    - kind: doc
      ref: docs/plans/model-routing.md
  outputs:
    - kind: interface
      ref: lib/router/activation.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - lib/router/activation.mjs
      - ops/router.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
---

The activation transaction and read-only preview already shipped in #1208. Do not rebuild them.

Remaining work:
- Native qualification and the activation preview now pass, including Claude native children under the operator-authorized small capacity override. Land the native receipt fix with final-head CI; preserve managed writable-child holds.
- Mirror directory consent, Beam low native checks and Claude native request/receipt/acceptance checks pass.
- Mirror G1 is operator-recorded and current; Claude native boundary evidence is recorded in the inactive draft. The read-only activation preview reports ready with no blockers.
- Existing provider keys and OpenAI worker login are present. The operator approved USD50 per provider, but confirmed no paid vendor caps. Reflection is now evidenced as a free beta daily allowance with provider refusal on exhaustion, and TypeSafe has a bounded single request. DeepSeek manual-only top-ups are confirmed; its observed prepaid balance is recorded with expiry and must be refreshed before adding funds. Billing input is complete.
- Run the existing read-only activation preview with completed evidence. The operator then updates to an eligible release and activates from their terminal; dispatch and drain remain separate operator decisions.

Completed live checks: Codex managed read-only acceptance/rejection and dependency controls; shared unattended adapter assignment/receipt/continuation; Mirror Beam low; native Sol low-to-high persisted recovery under an injected failure (not blanket launcher qualification); actual Jev paid reservation/fallback; OpenAI Sol medium; DeepSeek Flash none/low and v4 Pro high/max; TypeSafe Jev pinned response. Exact receipts and two resulting compatibility fixes are recorded in docs/plans/model-routing-checkpoint-handoff.md. No new keys, logins, task-routing rules, shadow quota or comparative experiment are requested.

Rollback: set router.mode to fixed for future launches; retain recorded attempts and unresolved paid reservations.

Agent decision (2026-11-09, yolo): bound the pinned Jev single request using its documented context and price, expiring the evidence after 30 days. Why: TypeSafe offers no per-key spending cap and one bounded request already fits the approved budget contract. Alternatives: require an unavailable per-key cap (rejected: blocks usable integration); treat USD50 operator intent as provider enforcement (rejected: misrepresents the control).

Agent decision (2026-11-09, yolo): represent an evidenced free provider plan with an explicit zero-dollar allowance and expiry. Why: the account and provider documentation establish a free daily allowance with refusal on exhaustion. Alternatives: invent a positive paid cap (rejected: inaccurate); remove paid admission for all Mirror calls (rejected: would silently cover later paid plans).

Agent decision (2026-11-09, yolo): qualify only the evidenced Codex managed read-only boundary and leave broader launcher/native-child surfaces pending. Why: real execution and 55 focused regressions support this scope. Alternatives: mark all surfaces passed (rejected: exceeds observed evidence); leave completed read-only qualification pending (rejected: loses verified progress).


### Operator activation and project selection — 2026-11-09

The operator installed eligible release 2026.11.09-2 and recorded the current activation grant after the installed-copy preview returned ready with no blockers. Recording the grant does not change the repository configuration: this change selects automatic mode and orbit-best-guess-v1 for this project's future unattended work. Pulling the merged configuration into the main checkout is required. First bounded operator dispatches and inspection of their assignments, receipts and spend remain outstanding; no drain is authorized by this change.

Agent decision (2026-11-09, yolo): Land the two project selection settings through a configuration PR after the operator recorded activation. Why: main's reviewed configuration is the mode ceiling. Alternatives: edit the main checkout directly (rejected: bypasses the repository workflow); treat the saved activation grant as sufficient (rejected: shadow mode still preserves fixed choices).

### Renewal — 2026-11-21

Renewed from `~/.orbit/router/rollout-2026-11-21/` (previous activation file backed up under `backup/`). The operator
activated orbit-best-guess-v1 until 2026-11-30T20:56:13Z (`--days 9.5`), ending before 2026-12-01, when Reflection's
free beta ends and the organisation moves to prepaid Developer. Evidence: DeepSeek balance USD9.98, manual top-ups
only (operator confirmed), bound to 2026-12-23; Reflection free allowance (operator confirmed) bound to 2026-12-01;
Mirror G1 re-probed (mirror 0.1.1, unchanged binary; Beam low confirmed, nonce returned) and operator-recorded to
2026-12-01; claude/native 2.1.311 and codex/managed 0.170.0 requalified by `orbit router requalify`
(`~/.orbit/router/requalify-GcUTi4/`). `orbit router report` reads mode automatic, state on, every surface automatic
with no gaps, next expiry the activation.

Before 2026-12-01: re-evidence Reflection as a prepaid `provider-allowance` (manual top-up, no automatic recharge),
re-run the Mirror probe, record G1, and activate again. TypeSafe's built-in bound lapses 2026-12-09
(BF-MWQ40OX17C2N); until it lands, an activation that runs past that date loses Jev advice then.

### Requalified after a Codex update — 2026-11-22

Codex updated itself from codex-cli 0.170.0 to 0.171.0 between 2026-11-21T14:09Z and 2026-11-22T03:19Z, during the
EN-MWQ2ZKMTWCUI drain. Five Codex launches after it (T-MWITGRNSMIV7, EN-MW2S3LG99DUC, T-MW1EB25ZHDKA, EN-MW33DCECIYFS,
BF-MWRHO0TUW1MT) recorded `kept-default`, `build-unqualified` and ran the fixed launch, as #1378 intends. The operator
ran `orbit router requalify` from the installed copy (2026.11.21-2, which carries #1407 and #1409): claude/native
2.1.311 and codex/managed 0.171.0 qualified (`~/.orbit/router/requalify-8Esg6i/`). The operator then activated again
with `--days 8.4`: orbit-best-guess-v1 until 2026-11-30T20:46:31Z, which supersedes the 2026-11-21 activation.
`orbit router report` reads state on, every surface automatic with no gaps. The work due before 2026-12-01 above is
unchanged, and BF-MWQ40OX17C2N has landed (#1420); the deadline is now 2026-11-30T20:46Z.

Best done after BF-MWSO8QNFBKG2 (2026-11-23), which makes the activation preview refuse a paid bound shorter than the activation and name the `--days` that fits. Not a dependency: the renewal due before 2026-11-30T20:46Z must not wait for it.

### Renewed with Google — 2026-11-26

The operator activated again from `~/.orbit/router/rollout-2026-11-26/` (the 2026-11-22 activation record backed up
there as `activation-record-backup.json`), adding Google from NF-MWWRKC0OCHUR: orbit-best-guess-v1 until
2026-11-30T23:31:47Z, which supersedes the 2026-11-22 activation. G1 recorded 2026-11-26T06:32Z for claude, codex and
mirror and 06:43Z for antigravity; builds unchanged since the 2026-11-22 requalification (claude/native 2.1.311,
codex/managed 0.171.0, mirror 0.1.1). Bounds: TypeSafe bounded request to 2026-12-09, Reflection free allowance to
2026-12-01, DeepSeek USD9.98 to 2026-12-23, Google USD17 to 2026-12-26. `orbit router report` reads automatic on, every
harness available by exception.

### Closed — 2026-11-26

Every item above has landed: the native receipt fix (#1220), the project's automatic mode (#1222), the first bounded
dispatches with their assignments, receipts and spend inspected (T-MWIJUI0XQWFL), and the renewals of 2026-11-16,
2026-11-21, 2026-11-22 and 2026-11-26. `node --test tests/router-practical.test.mjs` passes (50 tests). What is left is
the recurring renewal, done from the operator's terminal: before 2026-11-30T23:31Z, either make Reflection optional
(T-MWX86ROYAX6G, which records the operator's renewal steps) and activate without `bounds.reflection`, or re-evidence
Reflection's prepaid Developer balance as a `provider-allowance` and activate again.

Agent decision (2026-11-26, yolo): close this task and leave the recurring renewal to the operator, with T-MWX86ROYAX6G carrying the work due before 2026-12-01. Why: every deliverable here has landed, and each renewal is an operator-terminal action no agent can perform. Alternatives: keep the task open as a standing renewal carrier (rejected: it keeps being dispatched to agents with nothing they can do); mint a separate renewal chore (rejected: duplicates T-MWX86ROYAX6G's due date and renewal steps).
