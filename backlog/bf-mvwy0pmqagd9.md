---
id: BF-MVWY0PMQAGD9
title: Enforce the no-tools boundary for isolated Mirror study calls
type: BF
kind: bugfix
status: DEFERRED
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator }
acceptance_criteria:
  - id: AC-ISOLATION
    covers: regression-test
    text: "A synthetic tool-seeking response cannot execute a command in isolated study mode; unsupported enforcement fails before source transmission, and native tool activity cannot yield an accepted draft."
    check: { command: "grep -qF 'isolated study mode refuses before sending source when no enforced no-tools boundary is qualified' tests/design-map-depth-beam.test.mjs && grep -qF 'a tool-seeking response in isolated study mode runs no command' tests/design-map-depth-beam.test.mjs && node --test tests/design-map-depth-beam.test.mjs tests/mirror-adapter.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes ci-ok; the PR body records its run ID, SHA and result."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/beam.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
  outputs:
    - { kind: path, ref: docs/research/design-map-depth/beam.mjs, ac: [AC-ISOLATION] }
    - { kind: path, ref: tests/design-map-depth-beam.test.mjs, ac: [AC-ISOLATION] }
  effects:
    writes: [docs/research/design-map-depth/beam.mjs, lib/mirror-adapter.mjs, tests/design-map-depth-beam.test.mjs, tests/mirror-adapter.test.mjs, changelog.d/bf-mvwy0pmqagd9.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status, and the deferral text below is unchanged. Its condition has not been
met: no CI check fails for it, and the study it protects was parked on 2026-11-03
(docs/research/design-map-depth.md).

The boundary is as it was: the study call runs Mirror in `approve` with one iteration
(docs/research/design-map-depth/beam.mjs), and a violation is caught only after it has happened. Mirror's newer
isolated executor (lib/mirror-adapter.mjs) runs tools inside a VM: it contains an execution, it does not prevent
one, so it does not meet the criterion's "cannot execute".

The check used to pass with nothing done (both files pass today). It now requires two named tests: one in which a
stand-in `mirror` records whether it read its input, asserting the call is refused before any source is sent when
no enforced no-tools boundary is qualified; one in which a tool-seeking response writes no marker file. It fails
today. No live Mirror call is authorised by this task. Complex: it depends on what Mirror can enforce, and if
Mirror has no such mechanism the honest result is a refusal before sending. The changelog fragment is needed only
if lib/mirror-adapter.mjs changes; T-MW1GF0FHUC94 and T-MW30UA9DTRKH also write that file.

## What and why

Found during S2 checkpoint replay. A successful, schema-valid response came from a
native session with two requests and one completed shell tool call. The adapter's
prompt-only no-tools instruction did not prevent execution. Its empty scratch
working directory does not restrict absolute paths. The existing multiple-request
check correctly refuses the response once the earlier false-refusal check no longer
masks it, but that detection occurs after tool execution.

Deferred under the 2026-10-30 test-reliability cutoff; no CI-red failure is asserted.
S2 retains its separate protocol stop. This task grants no live calls, changes to
study rules, consent settings, provider substitutions or checkpoint acceptance.

## Root-cause hypothesis

The native launch exposes tools while the study relies on a prompt to prohibit them.
Confirm with a synthetic provider boundary and native launch configuration; refute
if an enforced tool-disable mechanism already applies to the launch and the tool
record represents no execution. Do not use real source material in regression tests.

## Scope and approach

Inspect docs/research/design-map-depth/beam.mjs, lib/mirror-adapter.mjs and their tests.
Find a supported enforced no-tools boundary for the pinned native harness. If none
exists, fail before source transmission and record the unsupported capability for
the operator; do not silently switch providers or weaken the contract. Verify native
activity as a second check, retaining unknown telemetry explicitly. Preserve ordinary
interactive Mirror tools outside this isolated study mode.

Reproduce before fixing, then demonstrate the regression fails on the parent and
passes with the fix. Test successful tool-free JSON, a tool request, missing telemetry,
and multiple native requests. Run orbit test affected and its listed test files.
Consult the applicable design-map routing with synthetic implementation context only;
keep private study payloads out of the repository and consultation prompts.

## Hand-off

Generic fixture evidence, supported launch configuration or explicit unsupported
verdict, and local validation. The supervisor separately decides how the stopped
study resumes; this task does not authorize resuming it.


## I1 implementation (2026-11-01)

S2 now launches with approval required and one iteration, and inspects native
session records read-only. Tool requests, approval/execution records and tool
results cannot produce accepted drafts. Missing evidence fails closed; synthetic
fixtures cover these cases and the Reflection host restriction.

Remaining scope: absolute prevention of all tool execution. Mirror approval mode
can permit tools that do not require approval; I1 detects and discards those calls
after execution. The operator expressly authorized this detection boundary for S2,
but the stronger AC-ISOLATION prevention claim is not established. Keep this task
DEFERRED and suite-green pending; do not claim a sandbox that Mirror does not supply.


## Further S2 evidence (2026-11-01)

One further author attempt and one annotation attempt produced native tool-request
and tool-result evidence under I1; both were discarded. The annotation result
reported interruption, so it does not establish successful command completion.
This reinforces the remaining distinction between detection/discard and absolute
prevention. Keep this task DEFERRED; no additional live calls are authorized here.
