---
id: BF-MWX40RXLG9J8
title: "Name the blocking gate when Let Orbit decide has no recommendation"
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "With a current activation whose G2–G4 for the selected harness are exceptions, and a later G1 record for that harness with verdict inconclusive and evidence 'project guard not proven; waiting on live denial test', recommendation() in ops/router_dispatch_choice.mjs throws an error whose message names the harness, the model and effort, 'G1 inconclusive' and that evidence text. For the reported incident that is one line like 'Automatic recommendation unavailable for Codex / gpt-6-astra (high) — G1 inconclusive. Project guard not proven; waiting on live denial test.' The message no longer reads 'required routing gates are unavailable'. The case 'chooser names the blocking gate, its verdict and recorded evidence' in tests/router-dispatch-choice.test.mjs proves it, and it fails on the current code."
    covers: regression-test
    check: { command: "grep -qF 'chooser names the blocking gate, its verdict and recorded evidence' tests/router-dispatch-choice.test.mjs && node --test --test-name-pattern='chooser names the blocking gate' tests/router-dispatch-choice.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    text: "The refusal uses the effective gates that launch uses (activationGates over the store, then gateGaps with the harness as its surface), and it names every gap with the reason it does not count. A gate with no record reads 'G<n> missing'. A gate whose record has passed its expires_at reads 'G<n> expired <date>'. A gate with a fail or inconclusive verdict reads 'G<n> <verdict>', followed by its evidence. A G2–G4 that the activation excepts is not named. The case 'chooser names missing and expired gates and leaves excepted gates out' in tests/router-dispatch-choice.test.mjs covers a missing G1, an expired G1, and two gaps in one message."
    covers: regression-test
    check: { command: "grep -qF 'chooser names missing and expired gates and leaves excepted gates out' tests/router-dispatch-choice.test.mjs && node --test --test-name-pattern='chooser names missing and expired gates' tests/router-dispatch-choice.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    text: "Run as the BACKLOG chooser runs it (node ops/router_dispatch_choice.mjs <dir> <id>, with no mode), the gate refusal of AC1 prints a short label on stdout naming the harness, gate and verdict (for example 'unavailable: Codex G1 inconclusive'): control characters stripped and at most 160 characters, so the row reads 'Let Orbit decide (unavailable: Codex G1 inconclusive)'. Stderr carries the full AC1 line with the same stripping applied, since the evidence is free text from the private gate store. A refusal with no gate cause (no activation, unreadable task, no decision) keeps its current reason. The case 'chooser row shows the short gate reason and stderr the full line' in tests/router-dispatch-choice.test.mjs spawns the script and checks both streams, including evidence that contains an escape sequence."
    covers: regression-test
    check: { command: "grep -qF 'chooser row shows the short gate reason and stderr the full line' tests/router-dispatch-choice.test.mjs && node --test --test-name-pattern='chooser row shows the short gate reason' tests/router-dispatch-choice.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    text: "The BACKLOG dispatch review (ops/backlog_view.mjs, the route() helper near line 972) still treats every unavailable label as unavailable. A gate-refusal label such as 'unavailable: Codex G1 inconclusive' never shows as 'Orbit decides: …'. The row says that Codex, the standard headless route, would run, and it may append the short reason. A case in tests/ops-backlog.test.mjs named 'dispatch review does not present a gate refusal as Orbit deciding' proves it."
    covers: regression-test
    check: { command: "grep -qF 'dispatch review does not present a gate refusal as Orbit deciding' tests/ops-backlog.test.mjs && node --test --test-name-pattern='dispatch review does not present a gate refusal' tests/ops-backlog.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    text: "docs/OPS-MENU.md, in the 'Let Orbit decide' paragraph that now says missing inputs show `recommendation unavailable`, says that a gate refusal names the harness, gate, verdict and recorded evidence, and points to `orbit router gate show` for the full record."
    covers: regression-test
    check: { command: "grep -n 'Let Orbit decide' -A12 docs/OPS-MENU.md | grep -q 'orbit router gate show'", expected_exit: 0 }
  - id: AC6
    text: The whole suite passes.
    covers: suite-green
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/router_dispatch_choice.mjs }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: interface, ref: lib/router/activation.mjs activationGates }
    - { kind: interface, ref: lib/router/modes.mjs gateGaps }
    - { kind: fixture, ref: tests/helpers/practical-router.mjs fixtureActivation }
  outputs:
    - { kind: interface, ref: ops/router_dispatch_choice.mjs recommendation() gate refusal message, ac: [AC1, AC2] }
    - { kind: interface, ref: ops/router_dispatch_choice.mjs chooser label and stderr line, ac: [AC3] }
    - { kind: interface, ref: ops/backlog_view.mjs dispatch review route label, ac: [AC4] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC5] }
  effects:
    writes: [ops/router_dispatch_choice.mjs, ops/backlog_view.mjs, tests/router-dispatch-choice.test.mjs, tests/ops-backlog.test.mjs, docs/OPS-MENU.md]
    changes: [ops-view]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a21674-5c05-7513-a63c-746764e2c10a, usage: { input: 73382, cache_read: 2027136, output: 8223 }, context_pct: 35.1 }
---

## What is wrong

When "Let Orbit decide" in the BACKLOG chooser (the `d` key, `_task_pick` in `ops/agents.zsh` near line 1992) has no
recommendation because a gate blocks it, it says only `router: required routing gates are unavailable`. It drops
which harness and model the Router picked, which gate blocked it, the gate's verdict and the evidence the operator
recorded. The operator cannot tell what to fix.

`ops/router_dispatch_choice.mjs` `recommendation()` (lines 21–30) routes the task, takes `decision.choice.harness`,
computes `gateGaps(activationGates(main, harness, activation), { surface: harness })` and then throws one fixed
error. That is already the calculation launch uses (`lib/router/launch-site.mjs` line 171 reads `activationGates`
under automatic mode). The fix keeps that calculation and reports what it found. Each gap can be a missing record,
an expired one, a record for another surface, or a fail or inconclusive verdict. A gate record (`lib/router/gates.mjs`
`gateRecord`) holds its reason in `evidence`. G1 is always read live from the store and can never be excepted
(`effectiveActivationGates`); G2–G4 may rest on the activation's exceptions, so those must not be reported as gaps.

## Incident (operator report, 2026-11-26)

At 16:13:32 AEDT an adopter project's BACKLOG chooser on Orbit 2026.11.26-2 printed
`router: required routing gates are unavailable` for T-WKJW74MSS013, and the automatic recommendation stopped there.
At 16:14:37 the task launched through the direct Claude row as session bb37df08.

A read-only reconstruction showed the choice was OpenAI gpt-6-astra at high effort, through Codex. The activation
was current until 30 November and supplied current G2–G4 exceptions. Codex's latest G1 record, from 24 November, was
`inconclusive` with evidence "project guard not proven; waiting on live denial test". A specific message would have
been enough:

> Automatic recommendation unavailable for Codex / gpt-6-astra (high) — G1 inconclusive. Project guard not proven;
> waiting on live denial test.

The other `router:` lines earlier in that scrollback came from other checks: one found no current activation, the
other could not read live task ownership.

## Root-cause hypothesis

`recommendation()` throws a fixed string where it holds the gap list and the decision. Throwing a message built from
them fixes it. Confirm by running the AC1 case against the parent commit: it should fail with the old fixed string.

Confirmed on parent `7501f2a557ba06aa70ccabccb03d349d54f5e928` before changing production code.
`node --test --test-name-pattern='chooser names the blocking gate' tests/router-dispatch-choice.test.mjs`
exited 1 with `AssertionError: required routing gates are unavailable`. The fixture selected a profile before the
new G1 record was appended. At `ops/router_dispatch_choice.mjs:27–28` the chooser reduced the effective gap list
to its length and threw that literal.
The chooser now formats the short reason and the full diagnostic from the same effective records and gap list.
The regression passes with the recorded verdict and evidence and leaves current exceptions out.

## Shape of the change

- In `recommendation()`, build the message from `decision.choice` (harness, model, effort) and, for each gap from
  `gateGaps`, the effective record's verdict, `expires_at` and `evidence`. Name the harness by a display label
  (Codex, Claude, Beam (Mirror), Gemini (via Antigravity)) and keep the gate id.
- The wrapper mode (no `--read`/`--check`) now prints `recommendation unavailable` whenever the child fails. Let a
  gate refusal give the short label instead, through stdout or another channel the implementer chooses, and keep
  the 160-character, control-stripped limit. Strip control characters from the stderr line too: it can carry free
  text from the gate store.
- `ops/backlog_view.mjs` `route()` compares the label to the literal `recommendation unavailable` and would show a
  new short label as "Orbit decides: unavailable: …". Make it recognise any unavailable label (AC4).
- `--check` still checks only that routing is available; this task leaves the `orbit-auto` launch path alone.

## Tests to write

In `tests/router-dispatch-choice.test.mjs`, built on `setup()` and `practicalFixture`. Its `fixtureActivation`
already writes a G1 pass per harness and an activation whose G2–G5 are recorded:

- 'chooser names the blocking gate, its verdict and recorded evidence' (AC1): call `recommendation()` once to learn
  the harness the fixture's decision picks. Then use `appendGateRecord` to append a later G1 `inconclusive` record for
  that harness, with the incident's evidence text. Assert the thrown message names the harness label, model, effort,
  `G1 inconclusive` and the evidence. Assert it does not name G2–G4. Run it on the parent commit first and record
  the failure.
- 'chooser names missing and expired gates and leaves excepted gates out' (AC2): a store with no G1 for the harness
  gives `G1 missing`. A G1 pass with a past `expires_at`, or a `now` past it, gives `G1 expired <date>`. Two gaps
  appear together in one message.
- 'chooser row shows the short gate reason and stderr the full line' (AC3): spawn the script with no mode, as the
  existing 'chooser reports unavailable…' case does. Give it evidence containing `\x1b[31m`. Assert stdout is the
  short label, at most 160 characters with no control characters, and stderr holds the full line, stripped.

In `tests/ops-backlog.test.mjs`, next to the existing `Codex, the standard headless route` assertions:
'dispatch review does not present a gate refusal as Orbit deciding' (AC4).

## Out of scope (recorded follow-ups)

- **Restoring Codex G1** (the report's fix 2) is operator work, not code. Run
  `orbit router guard-check --provider openai --dir <worktree>` (PR #1509) against the intended linked checkout and
  review trust and hooks in the dedicated `CODEX_HOME`. Then capture native pre-tool and command-policy denial
  receipts through the operator-authorised scratch route (docs/ROUTER-ADOPTING.md, near line 159), and record a
  fresh G1 pass. The adopter's 24 November preflight evidence (`codex-project-guards-preflight-20261124.json` under `~/.orbit/router/`) shows what the worker homes
  loaded that day, not what they load now.
- **Automatic fallback** to another harness when the first choice is blocked (the report's fix 3) is not part of
  this task. The refusal stays a refusal, and the chooser's manual rows stay as they are. Automatic fallback would
  need its own authorisation.
- T-MWWVV5ZCPMIV (Gemini chooser row) edits the same file but does not depend on this task.

## Decisions

Operator decision (2026-11-26): this task covers fix 1 only, the specific refusal message. Fix 2, restoring Codex G1
evidence, stays operator work. Fix 3 stays out: no automatic fallback, since that needs its own authorisation.
Operator decision (2026-11-26): the reason appears in both places. The "Let Orbit decide (…)" row gets a short form
within its 160-character limit, and the full line, with the gate's evidence, goes to stderr above the picker.

Agent decision (2026-11-26, yolo): Carry the short gate label on the failed reader's stdout. Why: the bounded wrapper already captures stdout separately from diagnostics. Alternatives: parse stderr (rejected: evidence is free text); add a separate pipe (rejected: the existing streams suffice).
