---
id: CH-MVUG4YU8AOQI
title: "Run a bounded live trial of Beam through Mirror on Reflection's API: at most five Ops-dispatched units under a provider-held cap"
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [EN-MVUIVYPUX0R3]
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-intake-harnesses.md gains a `## Native Mirror trial record` section stating the operator's grant (provider Reflection's own API, model Beam-1.0-501B-A23B through Mirror 0.1.1, a spend cap held at the provider, at most five units of docs or two-point bugfix kind, the stop rule), each unit's task id, pull request, CI outcome and ledger row (`ops/backlog_cli.mjs ledger --gate mirror/Beam-1.0-501B-A23B` or the harness id Orbit records), the verdict against the evaluation gate in docs/research/routing-evidence.md, and the operator's admit-or-reject decision with its reason."
    check:
      command: "grep -q '^## Native Mirror trial record' docs/research/model-intake-harnesses.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (no key, account, project name or home folder) included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18cda-badc-7781-90ac-ff9398cd1997, usage: { input: 87546, cache_read: 1072000, output: 11981 } }
---

**Why.** The operator's goal (2026-10-26) is to move work off Anthropic and OpenAI spend where possible. The Codex-door
trial of Beam (CH-MVHREO6SD9QN) is parked: OpenRouter's Responses bridge rejects Beam's tool-result continuation
(RS-MVU7LQEKURME, #941), and Reflection's public API offers Chat Completions only, so Codex cannot reach it directly.
RS-MVUBTHCDWW48 (#960) then showed that Mirror 0.1.1 on Reflection's own API completes an unattended tool-using Beam
turn. Orbit's native Mirror adapter (NF-MVOJ06M8FWHS, #928), Ops dispatch to Mirror (EN-MVOJ0ANQA7FO, #930) and
BATCH workers on Mirror (EN-MVOJ0ATHSDVY, #935) are landed but proved only against fixture binaries. This trial is
their first real use: the same evaluation-gate stage 2 as the Codex-door trial, on the native route.

**Operator-owned.** The grant is the operator's: the cap (held at Reflection as a spend limit or prepaid balance,
since Orbit cannot see this provider's dollars), the unit count and the stop rule. An agent then chooses the units
(open docs or bugfixes of at most two points that no lane holds), dispatches each through Ops dispatch to Mirror,
and writes the record.

**Known constraints (Mirror 0.1.1, #928/#930).** `exec` runs only in a folder the operator has opened Mirror in once,
so each unit's worktree needs that trust (the adapter's documented behaviour decides how); unattended resume is not
supported, so a unit that stops is restarted fresh, not resumed. A trial over Ops dispatch (interactive-capable) fits
these better than an overnight BATCH run.

**Stop rule (proposed, for the grant):** stop at the cap; at a unit that sends a request to any host but
Reflection's; at a native error naming the request shape; or when two units fail CI twice.

## Tests that prove it

- The record's heading check and tests/scan.test.mjs over the record; the ledger rows are read by the gate runner.

## Grant

Granted by the operator on 2026-10-30, in the supervising session: "Mirror trial: $10 cap, 5 units, stop rule as
proposed". So: Beam-1.0-501B-A23B through Mirror 0.1.1 on Reflection's own API; a USD 10 cap held at Reflection on
the key (Orbit cannot see this provider's dollars, so the cap is the provider's); at most five units of docs or
bugfixes of at most two points that no lane holds, dispatched one at a time with `orbit dispatch <id> --headless
--provider mirror`; the stop rule above (the cap; a request to any host but Reflection's; a native error naming the
request shape; two units failing CI twice). Each unit's worktree is trusted on the operator's behalf by headless
dispatch, as docs/PROVIDERS.md documents, and runs one turn with no resume.

Agent decision (2026-10-30, yolo): make the trial depend on EN-MVUIVYPUX0R3, which adds Reflection as a Mirror host and makes it the default, rather than run it on the adapter's OpenRouter route. Why: the grant and the qualifying probe (#960) are Reflection's API, while the adapter today launches only `--api openrouter`, a host never qualified for a tool-using Mirror turn. Alternatives: run the trial on OpenRouter now (rejected: it would test an unproven host under a cap set elsewhere); patch the adapter by hand for the trial (rejected: an unreviewed change in a shared module).

## Recorded result (2026-10-30)

The supervising session supplied all five completed runs; no further unit was launched.
docs/research/model-intake-harnesses.md now records the grant, launch/exit evidence,
four first-run green merged PRs (#984, #987, #994, #996), and #1002 queued for
auto-merge with CI jobs not started because of GitHub Actions billing. The sanitized
snapshot is docs/research/model-intake-native-mirror-trial.json. The ledger gate
returned insufficient: four closed rows, zero recorded accepted outcomes, missing
CI/first-pass/refusal fields and no comparable unit cycles. Landed cycles are
excluded by the gate. This operating decision is not a formal gate pass.

Agent decision (2026-10-30, yolo): keep Mirror as one standing lane on Reflection's free allowance, one unit at a time, for ≤3-point bugfix, test and docs rows, with the trial's stop rule and a daily usage check. Why: five of five units produced correct, landed or landable PRs with first-run green CI where CI ran, at no visible cost. Alternatives: stop Mirror after the trial (rejected: wastes free, proven capacity); run several Mirror lanes concurrently (rejected: untested concurrency, the 60 requests/min cap and unconfirmed cached-read accounting).

The decision above is copied verbatim from the supervising session under the
operator's yolo delegation. All five cost_usd fields remain null. No charge or
allowance refusal was observed; cached-read allowance accounting and the cap
setting were not independently verified by this recording session.

Found work: BF-MVUYYW0JIX5K — Read native Mirror session activity before marking
a headless dispatch silent (bugfix, two points, no dependencies, TODO).
Design map: not applicable (recording supplied trial evidence and decision).
Lesson: none. The status fault is captured as a regression task.

AC1 is a review item: its heading check proves presence; the PR review and
tests/operator-docs.test.mjs check the substance against the snapshot, adapter and
gate code. AC2 remains pending final-head ci-ok; proposed closure is conditional
on CI and merge. Billing-blocked jobs are not code failures or correction rounds.
