---
id: T-MWXLVOODI5VD
title: Harness version probes outlast their bound on the first run after an upgrade
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Activation (lib/router/activation.mjs) reads the build of a `claude`, `codex` or `mirror` whose first `--version` takes 7 s, as a freshly upgraded binary's first run did on macOS (claude 2.1.326: 4.3 s; codex 0.171.0: 6.2 s), instead of recording null and blocking the profile. A named test in tests/router-practical.test.mjs runs activationPreview over fixture executables that answer after the delay, and fails on the code before the fix."
    check:
      command: "node --test tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The other harness build probes that refuse or fall back on an unread version honour the same bound: the launch-time build check (lib/router/launch-site.mjs), the child build probe (lib/router/children.mjs, 1.5 s), requalification (lib/router/requalify.mjs) and headless dispatch's version record (ops/dispatch_headless.mjs). Each has a test, or a named case, with a slow fixture executable, and a probe that never answers reports a timeout rather than an unknown or changed build."
    check:
      command: "node --test tests/router-practical.test.mjs tests/router-managed-child.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: lib/router/activation.mjs }
  outputs:
    - { kind: path, ref: lib/router/launch.mjs, ac: [AC1, AC2] }
  effects:
    writes: [lib/router/launch.mjs, lib/router/activation.mjs, lib/router/launch-site.mjs, lib/router/children.mjs, lib/router/requalify.mjs, ops/dispatch_headless.mjs, tests/router-practical.test.mjs, tests/router-managed-child.test.mjs, tests/dispatch-headless.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.404249, session: b13421f3-9715-43f5-b515-0ecbb7826cf7, usage: { input: 176, cache_creation: 176880, cache_read: 13842727, output: 60998 }, context_pct: 20.7 }
---

macOS checks a newly written executable on its first launch, and the time it takes grows with the binary: the harness
CLIs are now 200 to 350 MB single Mach-O files. T-MWXIG6T3TR3C found this behind `antigravity executable/build
unavailable`: agy 1.5.18's first `--version` took 3.1 to 3.4 s, the 2 s probe was killed (`ETIMEDOUT`), and activation
recorded `builds.antigravity: null`. That task gave agy's probes a 15 s bound (`VERSION_TIMEOUT_MS` in
lib/antigravity-adapter.mjs, `probeTimeout(harness)` in lib/router/launch.mjs) and left the other harnesses at 2 s.

The same delay hits them. Measured on 2026-11-27, a fresh copy of each binary's first `--version` under a scratch HOME:
`claude` 2.1.326 (353 MB, Homebrew cask) 4.27 s, `codex` 0.171.0 (298 MB) 6.18 s. A second run is well under a second.
So the first `orbit router activate --check` after `brew upgrade` reads no build for that harness, and the first
routed launch after it refuses or falls back as if the build had changed.

Probes with a short bound (`'--version'` callers): lib/router/activation.mjs (2000 ms, all harnesses but agy),
lib/router/launch-site.mjs (2000 ms), lib/router/children.mjs:212 (1500 ms), lib/router/requalify.mjs:9 (2000 ms),
ops/dispatch_headless.mjs:553 and :612 (2000 ms, a version record only, so a miss there is cosmetic),
lib/durable-plan-codex-capability.mjs:43 (1500 ms). lib/morse/client-version.mjs and ops/aristotle_session.mjs have
their own bounds; check them too.

Hypothesis to confirm first: every one of these misses on a binary's first run after an upgrade, and one shared bound
(`probeTimeout` for every harness, or a single `VERSION_TIMEOUT_MS`) fixes them without slowing a warm probe.

Found in T-MWXIG6T3TR3C (yolo found work), while finding why activation read no agy build.

## Reproduction (2026-11-27)

`node --test --test-name-pattern="R1: activation" tests/router-practical.test.mjs` on the parent commit (2d5a4c10): fixture
`claude`, `codex` and `mirror` that answer `--version` after 7 s; activationPreview recorded
`{ codex: null, claude: null, mirror: null }` after 6.0 s (three probes killed at 2 s each).

## Root-cause hypothesis

`probeTimeout(harness)` (lib/router/launch.mjs:99) gives every harness but agy 2000 ms, and the other probes hard-code
their own short bound (children.mjs:212 1500 ms, requalify.mjs:9 2000 ms, dispatch_headless.mjs:562 and :622 2000 ms).
A first run after an upgrade (4.3 to 6.2 s measured) outlasts each, `spawnSync` kills it with `ETIMEDOUT`, and the
caller reads `status !== 0` as an unknown build. Confirmed if raising every bound to agy's 15 s makes the 7 s fixture
read its build at each site with no other change, and a warm probe still returns as soon as the binary answers
(spawnSync's timeout is an upper bound, not a wait). Refuted if a 7 s fixture still reads null under a 15 s bound.

## Cause (confirmed)

The hypothesis held. Every router probe of `<harness> --version` had a bound shorter than a harness's first run after an
upgrade: `probeTimeout` (lib/router/launch.mjs:99) gave every harness but agy 2000 ms, used by activation
(activation.mjs:98) and the launch-time build check (launch-site.mjs:67); children.mjs:212 used 1500 ms,
requalify.mjs:9 2000 ms and dispatch_headless.mjs:562 and :622 2000 ms. spawnSync killed the slow run with
`ETIMEDOUT` and each caller read `status !== 0` as an unknown build. With one 15 s bound and no other change, the 7 s
fixtures read their builds at every site (R1 to R3 in tests/router-practical.test.mjs, R1 in
tests/router-managed-child.test.mjs, R1 in tests/dispatch-headless.test.mjs); on the parent code the same tests fail
with `{ codex: null, claude: null, mirror: null }`, `build-unqualified ... observed unknown`, `codex build unknown` and
`child-boundary-unqualified ... build unknown`. A warm probe is not slowed: spawnSync's timeout is an upper bound and
returns as soon as the binary answers.

The fix: lib/harness-version.mjs holds the one bound (`VERSION_TIMEOUT_MS`, 15 s, agy's since T-MWXIG6T3TR3C) and
reports a probe killed at it (`versionTimedOut`, `versionTimeoutDetail`). Each site uses it, and a probe that never
answers now says so instead of reading as a changed or unknown build: the launch-time check gives `build-timeout`
(codex and claude run fixed, Mirror and agy refuse), a child is held with `child-build-timeout`, requalification fails
with the timeout in its evidence file, and headless dispatch writes the timeout to the run's stderr.log.

Agent decision (2026-11-27, yolo): one exported constant in a new lib/harness-version.mjs, imported by every site, with `probeTimeout` removed. Why: one place to change the bound, no harness-name branch, and dispatch_headless and the agy adapter import it without loading the router. Alternatives: keep `probeTimeout(harness)` in lib/router/launch.mjs returning 15 s for all (rejected: a function that ignores its argument, and children, requalify and dispatch would import launch.mjs for one number); raise each literal to 15000 in place (rejected: six copies of one bound drift, which is how agy alone got 15 s).

Agent decision (2026-11-27, yolo): headless dispatch's two copies of the cli_version probe became one exported `cliVersion(plan, { detached, probe })`. Why: its timeout path is testable with an injected probe instead of a 15 s wait in a spawned monitor. Alternatives: an environment variable that shortens the bound in tests (rejected: a new knob only tests use); a never-answering fixture through a full dispatch (rejected: 15 s or more of suite time for a cosmetic record).

Agent decision (2026-11-27, yolo): the native child guard keeps a 1.5 s probe. Why: it runs inside a 5 s PreToolUse hook with `onFailure: block`, and its parent claude is already running, so its binary is warm. Alternatives: the shared 15 s (rejected: a slow probe would be killed with the hook and lose its reason); drop the guard's probe (rejected: it is the check that the build has not changed since the decision).

## Found work

- T-MWY2FDUHFAZW: Remaining harness version probes outlast their bound on a binary's first run after an upgrade
  (check-upgrades, Morse client version and its cached null, the Codex durable-plan capability, launch-agent.sh,
  aristotle_session).
