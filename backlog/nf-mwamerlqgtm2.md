---
id: NF-MWAMERLQGTM2
title: orbit dispatch --headless and orbit drain have no Let Orbit decide form
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit dispatch <id> --headless` has a scripted 'Let Orbit decide' form, `--provider auto`, whose fallback harness is codex as the chooser's row has it: under router mode automatic the decision may choose the harness, the dispatched line and run.json name what launched, and run.json's `requested.pinned` is false. Under fixed or shadow, or when no decision can be applied, it runs the fallback harness. A named `--provider claude|codex|mirror` stays pinned, and `--provider auto` with `--profile` exits 2. The test 'orbit dispatch --provider auto lets the Router choose the harness' in tests/router-dispatch-decision.test.mjs proves the four cases."
    check:
      command: "grep -q \"^test('orbit dispatch --provider auto lets the Router choose the harness'\" tests/router-dispatch-decision.test.mjs && node --test tests/router-dispatch-decision.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit drain <EN-id>` can leave the harness to the Router per task (the same open form, chosen explicitly), its `--check` and capability preconditions say which harness each launch may use, and attempts.jsonl records the harness that launched. A drain given `--provider <h>` still pins every launch to it. The test 'a drain with --provider auto leaves each launch to the Router and records what launched' in tests/drain-prelaunch.test.mjs proves it."
    check:
      command: "grep -q \"^test('a drain with --provider auto leaves each launch to the Router and records what launched'\" tests/drain-prelaunch.test.mjs && node --test tests/drain-prelaunch.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md (Headless dispatch), docs/DRAIN.md (`--provider`) and docs/ROUTER.md (Launch sites) describe the open form, its fallback and when it refuses; changelog.d/nf-mwamerlqgtm2.md says what the next `orbit update` adds. Review item: the check pins the flag in the three docs and the fragment; the passages are reviewed in the pull request."
    check:
      command: "grep -q -- '--provider auto' docs/OPS-MENU.md && grep -q -- '--provider auto' docs/DRAIN.md && grep -q -- '--provider auto' docs/ROUTER.md && test -f changelog.d/nf-mwamerlqgtm2.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: bin/orbit }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/router_dispatch_choice.mjs }
    - { kind: doc, ref: docs/ROUTER.md }
  outputs:
    - { kind: interface, ref: "orbit dispatch <id> --headless --provider auto", ac: [AC1] }
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs, ac: [AC1] }
    - { kind: interface, ref: "orbit drain <EN-id> --provider auto", ac: [AC2] }
    - { kind: path, ref: tests/drain-prelaunch.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [bin/orbit, ops/agents.zsh, ops/drain.mjs, lib/operator-help.mjs, tests/router-dispatch-decision.test.mjs, tests/drain-prelaunch.test.mjs, docs/OPS-MENU.md, docs/DRAIN.md, docs/ROUTER.md, changelog.d/nf-mwamerlqgtm2.md]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at 086665a8)

Partly done. The launcher half landed in #1240: ops/dispatch_headless.mjs already applies a Router decision to a
launch that is not pinned (about lines 372-424). #1534 made the chooser name its blocking gate. What remains is
the command surface:

- `bin/orbit` (line 166) accepts only a named provider: `claude`, `codex`, `mirror` or `antigravity`.
- The drain pins a provider for every launch (ops/drain.mjs, about lines 83-85, default claude, and where it
  builds each launch).

All three checks used to pass with nothing done: each ran a whole existing test file. Each now greps for a named
test at the start of a line, or for the flag in the docs, so all fail today.

Agent decision (2026-11-27, yolo): the open form is `--provider auto`, its fallback is codex, and `auto` with `--profile` is refused. Why: the criterion offers `--provider auto` as its example; the chooser's own "Let Orbit decide" row falls back to codex; and `--profile` (Antigravity) is a pinned launch that the dispatch already refuses together with a Router harness. Alternatives: a separate `--decide` flag (rejected: a second way to name the provider); fall back to claude, the drain's default (rejected: differs from the chooser the form mirrors).

Agent decision (2026-11-27, yolo): Morse's launches are out of scope. Why: EN-MWN35T0VC0OC (DONE) already ruled "Let Orbit decide" out for Morse, whose provider is the operator's saved choice. Alternatives: add it to Morse here (rejected: reverses a recorded ruling inside another task); have Morse pass `--provider auto` when no provider is saved (rejected: changes what Morse launches by default without a decision).

`bin/orbit` is on the Router's medium severity list, hence `consequence: high`. Points: 5. Files this task creates:
changelog.d/nf-mwamerlqgtm2.md. ops/drain.mjs is also written by EN-MWEN512Z6MB7, EN-MWEN51ZEEU2R and
BF-MWUB8O0GFVBJ: no prerequisite among them; whichever lands later merges `origin/main` first.

Found while fixing T-MWAIWJYTWT4N. Since that fix a named `--provider` pins the harness, so the only path that lets
the Router choose the harness is the chooser's "Let Orbit decide" row (`_task_headless <id> codex '' '' decide` in
`ops/agents.zsh`, which passes `--router-harness` to `ops/dispatch_headless.mjs launch`). A script, a supervising
session and `orbit drain` have no such form: `bin/orbit` requires `--provider claude|codex|mirror`, and the drain
passes its own `--provider` (default `claude`) to every launch, so under automatic routing a drain's tasks all run on
one harness and the Router chooses only the model.

Wanted: a scripted open form of `orbit dispatch --headless`, and a way for a drain to use it. The launcher half
exists (`--router-harness`, `requested.pinned: false` in run.json, the `launched=` line). What is missing is the
command's option, its fallback harness, and the drain's side: its capability preconditions are those of
`--provider`'s harness (docs/DRAIN.md, "The compiled order"), and its attempts record `ctx.limits.provider`, so an
open drain must check and record per chosen harness. The shell half also reserves the worktree and writes the brief
for the fallback harness before the Router chooses (`_wt_take --codex`, the Codex brief form); the open form should
settle those from what launched.

Tests that prove it: `tests/dispatch-headless.test.mjs` (the open form through `bin/orbit` with a handed decision
for another harness launches it and names it; fixed and shadow run the fallback; a named provider stays pinned),
`tests/drain-prelaunch.test.mjs` (an open drain launches with the open form and records the launched harness; a
drain with `--provider` pins), `tests/operator-docs.test.mjs`.


## Outcome (2026-11-30)

Already implemented in the source imported at 8dc50aa. All three non-suite criterion commands pass against runtime HEAD 2d9fe96: automatic dispatch routing (35 tests), drain prelaunch/attempt recording and the documented auto form. Closure is proposed with this reconciliation; suite-green stays locally unset and the final reconciliation PR head ci-ok is the acceptance evidence.
