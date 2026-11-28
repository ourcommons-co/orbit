---
id: T-MWKFJK3FB731
title: "Router: a task summary over 4096 characters gets no routing decision while the chooser previews one"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit router request <id> --dispatch ... --boundary headless` for a task whose summary is 5000 characters, under router.policy orbit-best-guess-v1, writes its input file and exits 0, and `orbit plan route` on that input returns a decision, not `no-decision: text contains control sequences or exceeds 4096 characters`. Named test: 'router request: a task summary over 4096 characters still yields a decision' in tests/router-request.test.mjs, red on the parent commit."
    check:
      command: "grep -q 'a task summary over 4096 characters still yields a decision' tests/router-request.test.mjs && node --test --test-name-pattern='summary over 4096' tests/router-request.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The chooser's preview (`dispatchPreviewInput`, ops/router.mjs) applies the same bounds the launch applies: an input the launch's `plainData` would refuse makes the preview report `recommendation unavailable` with the reason, never a recommended profile. Named test: 'chooser preview refuses what the launch would refuse' in tests/router-dispatch-choice.test.mjs, built with an over-long criterion or another field the characterization does not bound, red on the parent commit."
    check:
      command: "grep -q 'chooser preview refuses what the launch would refuse' tests/router-dispatch-choice.test.mjs && node --test --test-name-pattern='preview refuses what the launch' tests/router-dispatch-choice.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/router/characterization.mjs
    - kind: path
      ref: lib/durable-plan.mjs
  outputs:
    - kind: interface
      ref: lib/router/characterization.mjs
      ac: [AC1]
    - kind: interface
      ref: ops/router.mjs
      ac: [AC2]
  effects:
    writes:
      - lib/durable-plan.mjs
      - ops/router_dispatch_choice.mjs
      - lib/router/characterization.mjs
      - ops/router.mjs
      - tests/router-request.test.mjs
      - tests/router-dispatch-choice.test.mjs
    changes: [cli-surface]
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fd5a-7074-7261-a97f-f9c0d5eadbf0, usage: { input: 84882, cache_read: 1428736, output: 6847 }, context_pct: 38.5 }
---

**What is wrong.** A headless launch of a task whose summary is longer than 4096 characters gets no Router decision.
It runs the harness's fixed default, while the dispatch chooser previewed a routed profile for the same task. Seen on
2026-11-17: the operator chose "Let Orbit decide" for T-MW8JQAKLWJ1P, the chooser showed codex gpt-6-astra high, and
the launch ran Codex with no model or effort, so `~/.codex/config.toml`'s default (gpt-6.1-sol, medium) ran it.
`.orbit/router/launches.jsonl` recorded `outcome: kept-default`, `reasons: [no-decision]`, detail `router request:
orbit router: text contains control sequences or exceeds 4096 characters`. Nothing told the operator; the run was
stopped and dispatched again by hand.

**Cause (from the code).**
- `characterizeWork` (lib/router/characterization.mjs:24) bounds the summary at 6000 characters:
  `String(context.summary ?? task.summary ?? task.title ?? '').slice(0, 6000)`.
- The launch path, `orbit router request` (ops/router.mjs:225), runs `plainData(file)` on the input before writing it.
  `plainData` (lib/durable-plan.mjs:34) refuses any string over 4096 characters.
- The chooser's preview, `dispatchPreviewInput`, returns at ops/router.mjs:222 (`if (preview) return input;`) before
  that check. So the preview recommends a profile for an input the launch then refuses.
- `buildDecision` (lib/router/dispatch.mjs:107) turns the thrown error into `unavailableDecision` and prints
  `router: no-decision: ...` to stderr. A headless dispatch from the chooser shows the operator nothing.

**Reach.** On 2026-11-17, 37 of 152 open tasks had summaries over 4096 characters. Among them were T-MW8JQAKLWJ1P,
EN-MW2S3LG99DUC, T-MW1EB25ZHDKA, T-MW1QPL9D683J and T-MW1QPLDL0KH9 in the Router programme, and CH-MW2S3PNR0GSW and
EN-MWK1WQUCI4XH. The minted finalisation tasks keep their history in the body, so the number grows.

**Root-cause hypothesis to confirm first.** The 6000-character summary bound is the only field the characterization
leaves above `plainData`'s 4096-character string limit. Criteria are cut at 600 characters and check commands at 500.
Confirm it by running `orbit router request` on a fixture task with a 5000-character summary on the parent commit
(expect the refusal) and with 4096 (expect success). If another field also exceeds the limit, the fix covers it too.

**Fix shape.** Bound the summary to what `plainData` accepts, from one shared constant, not two numbers that can drift
again. Then make the preview run the same `plainData` check the launch runs, and report unavailable when it fails, so
the chooser never recommends what the launch will refuse.

## Tests that prove it

- tests/router-request.test.mjs: 'router request: a task summary over 4096 characters still yields a decision'. Use a
  fixture task row with a 5000-character summary under the practical policy, with an active activation. Assert the
  request exits 0 and `plan route` returns a decision outcome. Run it on the parent commit first; it should show the
  `exceeds 4096 characters` refusal.
- tests/router-dispatch-choice.test.mjs: 'chooser preview refuses what the launch would refuse'. Use the existing
  `setup()` fixture with a field the characterization leaves over the limit (for example a string under `declared`).
  Assert the preview prints `recommendation unavailable` and the reason. This is the failure mode: the preview and
  the launch must agree.
- No change to `plainData`'s 4096-character bound itself. It protects durable plan records beyond the Router.

Found by the operator's session on 2026-11-17 while running the Router programme (CH-MW2S3PNR0GSW's order). Dispatch it
ahead of the remaining Router tasks: until it lands, choose the model by hand for a task with a long summary.

## Investigation

Parent: 1ee182d330e2ed3f1349965df8b1f7e3423656f5. Before production edits,
`node --test --test-name-pattern='summary over 4096|preview refuses what the launch' tests/router-request.test.mjs tests/router-dispatch-choice.test.mjs`
passed the 4096-character case and failed the 5000-character case with exit 2:
`orbit router: text contains control sequences or exceeds 4096 characters`.
The preview regression also failed: it recommended `gpt-6.1-sol · high` for a scope string
that the launch rejected with the same error and without writing an input.

Root-cause hypothesis, recorded before the fix: characterization's summary cap (6000) exceeds
plainData's string cap (4096), and request returns preview input before validation. The
boundary comparison confirms the summary mismatch. The stronger claim that summary is the
only potentially oversized field is refuted: scope strings and declared fact values are
not truncated. Preserve those semantic fields and reject invalid inputs consistently;
truncate only the descriptive summary. A valid preview must retain its runtime predictor,
but that function must be excluded from the durable data being checked.

## Resolution

`LIMITS.text` in lib/durable-plan.mjs is the shared 4096-character bound, used by
plainData and characterization. The durable bound is unchanged. Both request paths
validate the same durable projection; only the runtime predictor is omitted, and
preview keeps that predictor for selection. Invalid scope/declared values are not
silently shortened. The chooser wrapper now forwards the refusal reason to stderr.
The parent regressions pass after the fix, including a valid preview with its predictor.

Agent decision (2026-11-21, yolo): export the existing string cap as LIMITS.text and validate the durable projection before returning previews, forwarding the chooser error on stderr. Why: this preserves the durable contract and valid preview behavior while fixing both observed failures. Alternatives: raise plainData's limit (rejected: weakens unrelated durable records); truncate every string (rejected: changes semantic fields such as scope and permissions).

Sibling search: inspected characterizeWork callers in practical.mjs and offlineSmallTask,
the child request validation, and preview returns in ops/router*.mjs. The child path already
validates its durable input. Other unbounded characterization fields are now refused by
both paths. No additional instance of the 6000-character cap was found in Router callers.

Lesson: none; the violated invariant is captured by regression tests.


Agent decision (2026-11-21, yolo): use the normal CI-gated merge procedure under landing.authority agents, as the dispatch note explicitly directs for non-lander authority. Why: the operator authorized this task to push, open and merge its PR, and AGENTS.md permits that procedure under the current setting. Alternatives: use a lander pin (rejected: the configured lander has no landing authority); leave a tentative operator route (rejected: the direct dispatch authorization already resolves which procedure to follow).
