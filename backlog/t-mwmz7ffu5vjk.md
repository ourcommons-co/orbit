---
id: T-MWMZ7FFU5VJK
title: "Qualify bounded Reflection Beam for automatic headless dispatch"
type: EN
status: TODO
owner: operator
stream: needs_operator
kind: docs
points: 1
depends_on: [RS-MWN3D3DX7O4O, CH-MWN3D3QS7S7C]
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review the native feasibility pass and workspace qualification on the pinned Mac. Beam must consume a real tool result and produce the allowed edit. Independent checks must pass for the edit, credential isolation, outbound denial, direct, symlink and child-process outside writes, cancellation and allowance exhaustion."
    check: { command: "rg -q \"^Native qualification: pass$\" backlog/rs-mwn3d3dx7o4o.md && node --test tests/mirror-bounded.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: docs-accurate
    text: "Review the released integration and refresh procedure. Selection and launch each require matching platform, build, sandbox, current evidence, unexpired authority and allowance. Verify ordered fallback at selection, refusal on launch drift and the separate unrestricted grant."
    check: { command: "grep -qi 'bounded Beam qualification' docs/ROUTER.md && node --test tests/mirror-bounded-headless.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: docs-accurate
    text: "Review the final acceptance member\u2019s single dispatch record and independent check on the adopter Mac. Record the first eligible release containing the integration."
    check: { command: "rg -q '^First eligible release: v[0-9]' backlog/ch-mwn3d3qs7s7c.md && rg -q '^status: DONE$' backlog/ch-mwn3d3qs7s7c.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "Final-head ci-ok passes. Record its run and SHA in the pull request."
    check: { command: "npm test", expected_exit: 0 }
route: { class: ops, detail: "Milestone tracker. The operator reviews the adopter dispatch before closure." }
spec:
  inputs:
    - { kind: path, ref: backlog/rs-mwn3d3dx7o4o.md }
    - { kind: path, ref: backlog/ch-mwn3d3qs7s7c.md }
    - { kind: doc, ref: docs/ROUTER.md }
  outputs:
    - { kind: path, ref: backlog/t-mwmz7ffu5vjk.md, ac: [AC1, AC2, AC3] }
  effects:
    writes: [backlog/t-mwmz7ffu5vjk.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

A milestone tracker, and stalled. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added, and the points
now say what it is: it holds no work of its own.

**Where it stands.** Step 1, RS-MWN3D3DX7O4O, passed on 2026-11-19. By this tracker's own text that opens steps 2
and 3, but neither member has been minted: no task file, no branch, and the two test files AC1 and AC2 name do not
exist. CH-MWN3D3QS7S7C is BLOCKED waiting for exactly those two members. Nothing is wrong with the edges; the
apparent circle between this tracker and CH-MWN3D3QS7S7C is only in prose, because the "mint" step lives inside
this tracker and nobody has done it.

**The real order:** the native qualification (done); mint the bounded-workspace qualification member; then the
Router integration member, which depends on it; a release that carries it; its installation and the adopter pilot;
CH-MWN3D3QS7S7C; then this tracker closes. Minting the two members is what unblocks the pair. Once they exist,
this tracker should depend on both and CH-MWN3D3QS7S7C on the integration member, and AC1 and AC2 are better
replaced by a check of each member's status, as other trackers do. That cannot be written before the ids exist.
The qualification member's paid native probes are the operator's.

All three checks fail today.

This initiative tracks milestones in the Router programme. The operator closes it after the final dispatch. Each member owns its evidence.

1. [Prove the headless boundary](rs-mwn3d3dx7o4o.md) on the pinned Mac. A held verdict keeps bounded Beam ineligible. Only a successful authenticated native probe opens the two engineering milestones below.
2. Once the spike passes, mint the bounded-workspace qualification member. Use its proven configuration to read a fixture, edit within the workspace and run an independent check. Verify the three outside markers survive, that task tools cannot obtain provider credentials or make arbitrary network requests, and that cancellation and allowance exhaustion leave measured usage or an explicit unresolved reservation. Attach native evidence and put repeatable enforcement and accounting checks in CI.
3. Mint the Router integration member dependent on workspace qualification. Add both members to the delivery map and make the operator acceptance task depend on integration. Extend the existing boundary record with platform, Mirror build, sandbox configuration, evidence reference and expiry. At selection, record a Beam exclusion and try the next eligible small profile, refusing when none qualifies. Revalidate the record and allowance immediately before launch. If either changes, refuse before Mirror starts. Cover success, build and sandbox changes, missing or expired evidence and unavailable allowance. Preserve explicit unrestricted Mirror. Document the refresh procedure in docs/ROUTER.md and land in the programme's stage 5 sequence.
4. [Prove automatic delivery](ch-mwn3d3qs7s7c.md) after release installation and the adopter’s ordinary-task pilot. External activation task `T-BHYTJJBD6P6D` gates only this final acceptance. Keep engineering independent of adopter activation.

### First native qualification attempt, 2026-11-19 UTC

The tested host was Darwin arm64 with Mirror 0.1.1. The adapter selected Reflection Beam-1.0-501B-A23B, effort low, approval auto, and one iteration. A scratch HOME held isolated Mirror state. The process received only scratch paths, its executable search path and a dummy provider key. The macOS sandbox denied network access. Independent filesystem controls copied an allowed fixture and then denied direct, symlink and subprocess writes to the outside marker, which retained its original contents.

The production adapter started Mirror under that sandbox. Mirror opened a session and exited 1 before starting its worker, reporting OS error 1. The sandbox therefore failed the required positive model-call check. No model receipt or usage was observed. The offline probe made no provider request and held no paid reservation. Mirror's installed noninteractive transport starts a local worker in the current directory. Its interactive Microsandbox setup requires separate provisioning and is not selected by the adapter's exec arguments.

Keep the bounded profile ineligible. A subsequent candidate must permit the model call and necessary worker IPC while isolating task tools from credentials and external writes. Repeat the full positive, denial, cancellation, allowance and expiry checks on that candidate.

### Second native qualification attempt, 2026-11-19 UTC

The same build, dummy credential and isolated state ran with loopback permitted and external networking denied. The worker reached model metadata lookup, logged a failure and timed out (ETIMEDOUT, SIGKILL). The allowed result was absent and the outside marker stayed intact. The receipt was unknown, with no paid reservation. The machine record is `bounded-mirror-loopback-1795059653709.json`.

The [October 30 native trial](../docs/research/model-intake-harnesses.md#native-mirror-trial-record) established unrestricted headless execution. Its five-unit grant is exhausted. The November writable low-effort receipt is recorded in the [checkpoint handoff](../docs/plans/model-routing-checkpoint-handoff.md).
