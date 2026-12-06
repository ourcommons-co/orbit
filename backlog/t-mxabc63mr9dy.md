---
id: T-MXABC63MR9DY
title: "Make Gemini Carbon the default Socrates reviewer in seedlings, pm critique and the pre-drain gate, falling back to cross-family"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A seedling's authenticated review (`ops/socrates_mcp.mjs`, launched by ops/brainstorm.mjs) accepts `--reviewer antigravity --fallback codex|claude`; ops/brainstorm.mjs launches it with Carbon first and the session's other provider as fallback. When the Carbon turn runs, the critique is Carbon's; when it refuses or fails (no ready Carbon seat, a paid bound or HTTP 402, a non-macOS host, an unchecked agy release), the same call runs one fallback turn and the returned critique's first line after its title is `**Carbon did not run:** <reason>`. A fallback that also fails returns both reasons and writes no critique."
    check: { command: "node --test tests/socrates-mcp-carbon.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit pm critique <note.md | EN-id>` with no `--reviewer` tries Carbon first and falls back to the existing cross-family choice with the same `Carbon did not run` line; `--reviewer antigravity|claude|codex` runs exactly that reviewer with no fallback; `--json` reports the reviewer that ran and any Carbon refusal reason."
    check: { command: "node --test tests/socrates-mcp-carbon.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The pre-drain gate (`checkSocratesGate` in lib/socrates-incorporation.mjs) accepts a review record whose reviewer is `antigravity` as cross-family for a plan authored by claude or codex, and still refuses a same-family reviewer; `recommended_reviewer` names antigravity first. tests/socrates-incorporation.test.mjs covers both."
    check: { command: "node --test tests/socrates-incorporation.test.mjs tests/socrates-mcp-carbon.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: behaviour-test
    text: "`socrates.carbonFirst` in .orbit/config.json (boolean, default true) turns Carbon-first off on all three surfaces when false, restoring today's reviewer choice exactly; `orbit config check` refuses a non-boolean value."
    check: { command: "node --test tests/socrates-mcp-carbon.test.mjs tests/config.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md no longer says the seedling's review tool and the pre-drain gate refuse the antigravity reviewer, and documents Carbon-first with its fallback and the `Carbon did not run` line; docs/PM.md's critique usage lists `--reviewer antigravity|claude|codex`; docs/CONFIG.md documents `socrates.carbonFirst`; changelog.d/t-mxabc63mr9dy.md says reviews now try Carbon first, that the paid `carbon-high` seat spends against the Router's google bound, and how to opt out."
    check: { command: "grep -q 'carbonFirst' docs/CONFIG.md && grep -q 'Carbon did not run' docs/SOCRATES.md && grep -q 'antigravity|claude|codex' docs/PM.md && ! grep -q 'not one the seedling' docs/SOCRATES.md && test -f changelog.d/t-mxabc63mr9dy.md", expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/socrates_mcp.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/pm.mjs }
    - { kind: path, ref: lib/socrates-incorporation.mjs }
    - { kind: interface, ref: "ops/socrates.mjs antigravitySeat and CARBON_SEATS" }
  outputs:
    - { kind: interface, ref: "socrates_mcp.mjs --reviewer antigravity --fallback", ac: [AC1] }
    - { kind: interface, ref: "orbit pm critique Carbon-first default and --reviewer antigravity", ac: [AC2] }
    - { kind: interface, ref: "pre-drain gate accepts antigravity reviewer", ac: [AC3] }
    - { kind: interface, ref: "socrates.carbonFirst config key", ac: [AC4] }
    - { kind: doc, ref: docs/SOCRATES.md, ac: [AC5] }
    - { kind: doc, ref: docs/PM.md, ac: [AC5] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC5] }
    - { kind: doc, ref: changelog.d/t-mxabc63mr9dy.md, ac: [AC5] }
  effects:
    writes: [ops/socrates_mcp.mjs, ops/brainstorm.mjs, ops/pm.mjs, lib/socrates-incorporation.mjs, plugin/lib/config.mjs, docs/SOCRATES.md, docs/PM.md, docs/CONFIG.md, changelog.d/t-mxabc63mr9dy.md, tests/socrates-mcp-carbon.test.mjs, tests/socrates-incorporation.test.mjs, tests/config.test.mjs]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { harness: antigravity, session: 6397449c-507e-4a5b-9e05-27fc64768096 }
---

Gemini 4 Carbon already reviews through the CLI (`ops/socrates.mjs --reviewer antigravity`, T-MX8FD4XGYYB6) and
takes a seat in `socrates panel`. Three surfaces still accept only claude or codex, so the operator cannot get a Carbon
review where they actually ask for one:

- the seedling's authenticated review: `ops/socrates_mcp.mjs` refuses any reviewer but `codex|claude` (its USAGE
  line), and ops/brainstorm.mjs launches it with `reviewer: otherProvider(agent)`;
- `orbit pm critique`: `--reviewer must be claude or codex` (ops/pm.mjs runCritique);
- the pre-drain gate: `CROSS_FAMILY_HARNESSES = ['claude', 'codex']` refuses an antigravity review record as
  `invalid_reviewer` (lib/socrates-incorporation.mjs).

docs/SOCRATES.md states the gap: "This reviewer is not one the seedling's `review` tool (ops/socrates_mcp.mjs) or the
drain's pre-drain gate (lib/socrates-incorporation.mjs) accepts".

The operator asked for a Carbon review in this seedling on 2026-12-05; it could not run, and the Codex review ran
instead. Operator's words: "Thats cooked, we need to add gemini models to socrates, Carbon is much better than Astra.
Is that already in the backlog? if not, we need it added asap".

Operator decision (2026-12-05): Carbon becomes the default Socrates reviewer in the seedling review tool, `orbit pm critique` and the pre-drain gate; when no Carbon seat is ready (no sign-in, HTTP 402, non-macOS), the review falls back to the existing Codex/Claude cross-family reviewer and the critique says Carbon did not run and why. Considered: Carbon as a selectable option with Codex/Claude kept as default; Carbon required with no fallback.

Carbon availability today: the subscription seat (`carbon-sub-high`) waits on T-MX992IFWT8SY (google-sub sign-in
inside the review wall), and the paid seat (`carbon-high`) reserves against the Router's google bound and has hit HTTP
402 (recorded in ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md, F4). That is why the fallback is required
and why this task does not depend on T-MX992IFWT8SY: it ships useful with the paid seat or the fallback alone.

Sequencing: EN-MXAA9ZWKRYRM also writes ops/socrates_mcp.mjs and ops/pm.mjs (its `--panel` mode and the panel
default for `orbit pm critique`). The operator asked for this asap, so this task goes first and EN-MXAA9ZWKRYRM now
depends on it; that task's panel default for `orbit pm critique` supersedes AC2's single-reviewer default when it lands,
and must keep `--reviewer antigravity` working.

Agent decision (2026-12-05, yolo): the fallback runs inside the same tool call, after the Carbon refusal or failure, so a seedling still gets exactly one returned critique per call and never sees the reviewer choice. Alternatives: returning the Carbon failure and letting the agent call again (rejected: the tool takes only the note, so the agent could not choose the fallback); running Carbon and the fallback in parallel every time (rejected: doubles cost and latency for every review when Carbon is healthy).

Out of scope: the independent seat's reviewer pairing (T-MW30UALEB0FT decides its own); the panel (already includes Carbon).

Tests that prove it: tests/socrates-mcp-carbon.test.mjs runs `socrates_mcp.mjs` and `orbit pm critique` as child
processes with stub `agy`, `codex` and `claude` binaries on PATH, a temporary HOME and a fixture Router activation,
following tests/socrates.test.mjs's antigravity stubs. Cases: Carbon runs; Carbon seat not ready; Carbon 402
(paid bound); non-darwin; fallback also fails; `socrates.carbonFirst: false` (byte-identical to today's choice);
explicit `--reviewer` with no fallback. tests/socrates-incorporation.test.mjs gains the antigravity accept and the
same-family refuse.
