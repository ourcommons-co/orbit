---
id: T-MWLSMRIA5VR4
title: "Morse: a headless Mirror run's brief says Morse is enrolled, but the dispatch never enrolls it"
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: agent, via: drain, drain: en-mwk1wquci4xh }
spec:
  inputs:
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/morse/launch.mjs }
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "the headless brief's Morse section, written only for a run the dispatch enrolls", ac: [AC1] }
  effects:
    writes: ["ops/task_brief.mjs", "ops/dispatch_headless.mjs", "lib/morse/launch.mjs", "chain/harnesses.mjs", "docs/MORSE.md", "tests/morse-launch.test.mjs", "tests/morse-doc.test.mjs"]
    changes: [chain-brief]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a project with morse.enabled, the brief ops/task_brief.mjs writes for a headless Mirror dispatch has no '## Morse' section (or the dispatch enrolls the Mirror run, so the section is true); a test covering the Mirror case fails on the code before the fix and passes after it, and the Claude and Codex headless briefs keep their section."
    check:
      command: "node --test tests/morse-launch.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f356-4e99-7bc1-aa9b-86ef352e1e5e, usage: { input: 77332, cache_read: 1564928, output: 5938 }, context_pct: 33.7 }
---

A headless dispatch in a project with Morse enabled gets the brief's Morse section (`morseBrief()`, ops/task_brief.mjs,
"...is enrolled for this session... ask it with `orbit morse ask`") whatever its provider. But a Mirror run never
enrolls: `monitorActivated` in ops/dispatch_headless.mjs returns to `monitorMirror` before `morseLaunch`, and the
dispatch drops any inherited `ORBIT_MORSE_*`, so `orbit morse ask` refuses the Mirror session as not enrolled. The
registry's `mirror.exec.discover` row (chain/harnesses.mjs) cites the `orbit morse ask` CLI as its evidence too.

Found by DO-MWK1WOU5S1OX's pass over docs/MORSE.md, which now states that the dispatch does not enroll a Mirror run
and that its run inbox is bridged instead. Fix either way: drop the section (and correct the registry row's evidence)
for a provider the dispatch does not enroll, or enroll the Mirror run through lib/morse/launch.mjs; then update
docs/MORSE.md, "Mirror", and its capability table (tests/morse-doc.test.mjs pins both).

## Reproduction and hypothesis

On parent `b9ff9e8f`, `node --test tests/morse-launch.test.mjs` exited 1. With Morse enabled, the default headless
brief contained `## Morse` for all three providers. The new test failed on Mirror (`true !== false`).

Hypothesis: the renderer at ops/task_brief.mjs:138 checks headless mode and project activation but misses the
provider check. Dispatch removes inherited credentials at ops/dispatch_headless.mjs:153 and branches to the Mirror
monitor at line 555 before reaching enrollment at line 560. If this explains the failure, restricting the section
to the two providers on the enrollment path will make the Mirror assertion pass while both positive controls pass.

The same test now passes for all three providers. Mirror's native conversation ID reaches both `run.json` and
`record.json` in `monitorMirror` (ops/dispatch_headless.mjs:463), which supplies independent evidence for discovery.

Agent decision (2026-11-19, yolo): omit the Morse section from the default headless Mirror brief and cite the native conversation record for discovery. Why: the adapter already identifies the conversation and dispatch does not issue it a Morse credential. Alternatives: enroll Mirror (rejected: changes credential delivery and the native launch contract); remove Mirror discovery from the registry (rejected: tests/mirror-workers.test.mjs verifies the recorded conversation ID).
