---
id: EN-MWN35T0VC0OC
title: "Morse: choose the provider the host launches with (orbit morse start --provider, morse.provider)"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - BF-MWN35RU17M49
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The provider Morse launches with is a setting: `orbit morse start --provider claude|codex` saves it with the operator's other local settings (the `settings.saved` record), `morse.provider` in `.orbit/config.json` is the project's default, and with neither it is `claude`. The effective value is the saved one, else the config's, else `claude` (`effectiveSettings`, lib/morse/settings.mjs). A settings save that names no provider (`orbit morse start` with no flag, `orbit morse run --stage`, the panel's Start Morse) keeps the saved one. Any other word for the flag or the key is refused: the command with exit 2 and nothing saved, `orbit config check` with an error on `morse.provider`. The test 'the saved provider survives a save that names none' in tests/morse-operator.test.mjs holds the precedence and the carry-forward on `setupMorse` and `effectiveSettings`; tests/config.test.mjs holds the key."
    check:
      command: "grep -q 'the saved provider survives a save that names none' tests/morse-operator.test.mjs && grep -q 'morse.provider' tests/config.test.mjs && node --test tests/morse-operator.test.mjs tests/config.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The host launches with that provider. The background host `orbit morse start` owns (`startBackground`, lib/morse/service.mjs, which runs `orbit morse run --owned-host` with no provider) and a foreground `orbit morse run` with no `--provider` both dispatch `orbit dispatch <id> --headless --provider <effective provider>` at the coordinate stage; `orbit morse schedule` with no `--provider` does the same; an explicit `--provider` on `run` or `schedule` still wins for that command. The test 'the host launches with the saved provider' in tests/morse-admission.test.mjs runs `run --once --stage coordinate` after `setupMorse` saved `codex` and reads the stub dispatch's arguments; a case in tests/morse-schedule.test.mjs does the same for `schedule` with `morse.provider: codex` in the config."
    check:
      command: "grep -q 'the host launches with the saved provider' tests/morse-admission.test.mjs && node --test tests/morse-admission.test.mjs tests/morse-schedule.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit morse status` says which provider the next launch uses and where the value comes from: one line, `Launches: codex (saved by orbit morse start)`, `(morse.provider)` or `(the default)`, in the short and the `--details` form, and `provider: { value, source }` in `--json`. A named case in tests/morse-claude.test.mjs beside 'orbit morse grant, status and capabilities' (line 308)."
    check:
      command: "grep -q 'saved by orbit morse start' ops/morse.mjs && grep -q 'saved by orbit morse start' tests/morse-claude.test.mjs && node --test tests/morse-claude.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/MORSE.md says, in 'Turning it on' and 'Launches', how to choose the provider (`orbit morse start --provider`, `morse.provider`, the order between them and `--provider` on `run` and `schedule`) and no longer says only that `--provider` defaults to `claude`; docs/CONFIG.md's `morse` row lists `provider` with its values and default. A changelog fragment, changelog.d/en-mwn35t0vc0oc.md, says what the next `orbit update` adds and that nothing changes for a project that sets neither."
    check:
      command: "grep -q 'morse.provider' docs/MORSE.md && grep -q 'morse.provider' docs/CONFIG.md && test -f changelog.d/en-mwn35t0vc0oc.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/settings.mjs }
    - { kind: path, ref: lib/morse/session.mjs }
    - { kind: path, ref: lib/morse/service.mjs }
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/CONFIG.md }
  outputs:
    - { kind: interface, ref: "orbit morse start --provider and the morse.provider config key, read through effectiveSettings", ac: [AC1], contract: "docs/CONFIG.md" }
    - { kind: interface, ref: "the provider of the host's and the schedule's orbit dispatch --headless launches", ac: [AC2] }
    - { kind: interface, ref: "orbit morse status's Launches line and its --json provider field", ac: [AC3] }
    - { kind: doc, ref: "docs/MORSE.md, 'Turning it on' and 'Launches'; docs/CONFIG.md, the morse row; changelog.d/en-mwn35t0vc0oc.md", ac: [AC4] }
  effects:
    writes: ["lib/morse/host.mjs", "lib/morse/store.mjs", "lib/morse/settings.mjs", "lib/morse/session.mjs", "lib/morse/schedule.mjs", "ops/morse.mjs", "plugin/lib/config.mjs", "docs/MORSE.md", "docs/CONFIG.md", "changelog.d/en-mwn35t0vc0oc.md", "tests/morse-operator.test.mjs", "tests/morse-admission.test.mjs", "tests/morse-schedule.test.mjs", "tests/morse-claude.test.mjs", "tests/config.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f3e2-64c5-78e2-b9ac-27cef62c8671, usage: { input: 93149, cache_read: 1816704, output: 11054 }, context_pct: 39.7 }
---

The Morse host an operator starts with `orbit morse start` launches every worker on Claude: the owned host is never passed a provider, so the operator cannot point Morse's launches at Codex, whatever their provider budgets are.

## What is missing

- The host's launch takes its provider from the command line only: `launchNext(at.dir, { ..., provider: o.provider ?? 'claude', env })` (ops/morse.mjs:216), which `launchOne` passes to `orbit dispatch <id> --headless --provider <provider>` (lib/morse/schedule.mjs:83). `orbit morse run --provider` is checked against `PROVIDERS` (ops/morse.mjs:191).
- `orbit morse start` cannot pass one. It saves the stage (`setupMorse`, ops/morse.mjs:286) and calls `startBackground`, which spawns the host as `ops/morse.mjs run --owned-host` and nothing else (lib/morse/service.mjs:31). The host it owns therefore always runs with `o.provider` undefined, so at the coordinate stage every launch is `--provider claude`.
- `orbit morse schedule` has the same default (`o.provider ?? 'claude'`, lib/morse/schedule.mjs:187).
- No setting holds a provider. The saved settings are `{ enabled, stage, by }` (`setupMorse` emits `settings.saved`, lib/morse/settings.mjs:22; the store keeps the record whole, lib/morse/store.mjs:155), `effectiveSettings` reads only `enabled` and `stage` from them (lib/morse/settings.mjs:7-13), and the `morse` config keys (plugin/lib/config.mjs:584; docs/CONFIG.md, the `morse` row) are `enabled`, `stage`, `model`, `askWaitSeconds`, `hookWaitSeconds`, `inbound`, `codex`, `conversationReserve`, `messageLog` and `notify`. `morse.codex` chooses how a Codex dispatch runs (exec or app-server), not which provider Morse launches.
- `orbit morse status` does not say which provider a launch would use (ops/morse.mjs:362-374, `printStatus` :124-146).
- docs/MORSE.md, "Launches", says only: "`--provider` picks the harness (`claude` by default)".

## Design

- **The setting.** `setupMorse(main, { dir, stage, provider })` (lib/morse/settings.mjs) adds `provider` to the `settings.saved` record when one is given and copies the saved one forward when none is, since the store replaces `state.settings` with each record: without that, the panel's Start Morse (ops/morse_panel.mjs:212) or `orbit morse run --stage` (ops/morse.mjs:188) would erase it. `effectiveSettings` returns `provider` and where it came from: the saved value, else `morse.provider`, else `claude`. `DEFAULTS` (lib/morse/session.mjs:14) gains `provider: 'claude'`. No new record type: `settings.saved` only gains a field, which a host on older code reads without failing (it copies the record's data, lib/morse/store.mjs:155).
- **The config key.** `morse.provider` joins the key list and gets a value check in plugin/lib/config.mjs beside `morse.codex` (:595); docs/CONFIG.md's row lists it.
- **The launch.** `runCommand` (ops/morse.mjs:184-241) and `scheduleCommand` (lib/morse/schedule.mjs:170-197) use `o.provider ?? cfg.provider`. The host reads `morseConfig` once when it starts, as it reads the stage, so the owned host launches with what was saved when `orbit morse start` started it; a change needs `orbit morse stop` and `orbit morse start --provider <p>`, which the docs say.
- **The command.** `orbit morse start --provider <p>` validates the word before it saves anything; `--provider` is already a parsed option (ops/morse.mjs:258).
- **Status.** One `Launches:` line in both text forms and a `provider` field in `--json`.

Agent decision (2026-11-19, yolo): the saved setting and the config key accept `claude` and `codex`, not `mirror`, while `orbit morse run --provider mirror` stays as it is today. Why: the dispatch does not enroll a headless Mirror run with Morse (T-MWLSMRIA5VR4; docs/MORSE.md, "Mirror"; the managed Mirror path is deferred, EN-MWK1WR8E289O), so a standing Mirror default would launch workers that cannot ask Morse anything. Alternatives: accept all of `PROVIDERS` (rejected: for that reason); refuse `mirror` on `run --provider` too (rejected: it removes a flag value that works today, outside this task).

Agent decision (2026-11-19, yolo): the operator's saved value wins over the repository's `morse.provider`. Why: which provider has budget is a fact of the operator's machine and accounts, and `orbit morse start` already holds the operator's local choices; the config key is the project's default for a machine that saved none. Alternatives: the config key as a ceiling, like `morse.stage` (rejected: providers have no order to cap); only the flag, no config key (rejected: an adopter who always launches on one provider would retype it on every machine); only the config key (rejected: it is a committed file, and the choice is per machine).

Agent decision (2026-11-19, yolo): the host reads the provider once at start, not at every tick. Why: it reads its stage the same way, and one reading means `orbit morse status` can say what a running host will use. Alternatives: read it each tick so a saved change applies to a running host (rejected: a second, different lifetime for one of the host's settings, and status would have to report both); have `orbit morse start --provider` restart a running host when the value changed (rejected: stopping the host hands every waiting question back to the operator, so the restart stays the operator's own act).

Agent decision (2026-11-20, yolo): record the provider and its source in the existing host.started record. Why: status must describe the active generation after a second start changes the saved choice or a foreground run overrides it. Alternatives: read the current settings for every status call (rejected: the host may still be using its earlier choice); change the host on the next tick (rejected: the operator chose restart-time changes).

## Tests that prove it

- tests/morse-operator.test.mjs, beside 'setup is local, repository policy is a ceiling, and retry never renews a revoked grant' (line 174): `setupMorse(main, { dir, provider: 'codex' })` then `effectiveSettings(main, env).provider` is `codex`; a later `setupMorse(main, { dir, stage: 'observe' })` keeps it; with nothing saved and `morse: { provider: 'codex' }` in the fixture config it is `codex`; with neither it is `claude`; `setupMorse` with `provider: 'mirror'` or an unknown word throws and saves nothing.
- tests/config.test.mjs: `morse.provider: 'codex'` passes `orbit config check`; `'gpt'` is an error naming `morse.provider`.
- tests/morse-admission.test.mjs, in the host-launch case (lines 160-190): the stub `orbit` records its arguments; after `setupMorse(..., { provider: 'codex' })`, `run --once --stage coordinate --json` dispatches with `--provider codex`; `run --once --stage coordinate --provider claude` dispatches with `claude`.
- tests/morse-schedule.test.mjs: with `morse: { enabled: true, provider: 'codex' }`, `schedule --stage coordinate` records `dispatch T-HUB --headless --provider codex` (the existing assertion at line 121 is the Claude default).
- tests/morse-claude.test.mjs: `status` prints `Launches: claude (the default)`, and `Launches: codex (saved by orbit morse start)` after a save.

## Checks

AC1 to AC4 fail today: no test file has the named cases, `morse.provider` is in no file under docs/, plugin/ or tests/, and no changelog fragment exists.

## Out of scope

- A provider per task or per launch chosen by Morse's reasoning: the operator's setting is the whole of this task.
- "Let Orbit decide" for Morse's launches (the Router choosing the harness): `--provider` pins the harness, as every headless dispatch does (docs/OPS-MENU.md, "Headless dispatch").
- A picker for the provider in the Morse panel or console.
- Enrolling Mirror runs (T-MWLSMRIA5VR4, EN-MWK1WR8E289O).

## Related

EN-MWK1WIG2P3TI (DONE) made the host launch the schedule; commit f9271bf1 added `orbit morse start` and the owned background host (lib/morse/service.mjs). This task waits on BF-MWN35RU17M49 in `depends_on` for file-overlap sequencing only (both write ops/morse.mjs, lib/morse/settings.mjs, lib/morse/schedule.mjs and tests/morse-schedule.test.mjs, and `orbit drain` does not check file overlap); it needs none of that task's behaviour. Member of EN-MWN36015LQNW.
