---
id: BF-MVU5JZH9IK5G
title: A config key added with its schema locks every not-yet-updated installed copy out of Ops and dispatch
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test 'a repository config key newer than the installed validator does not lock the operator out' in tests/config.test.mjs reproduces the 2026-10-29 case: a project config whose `designMap.rerank` carries a key the validator does not know (`jev`), read through the paths that `ops` and `orbit dispatch` use to load the project (`config.mjs env` / `loadProject`), no longer exits 1 with `orbit config: … unknown (…)`; it loads, ignores the unknown key, and warns once on stderr naming the key and that the installed copy may be behind (`orbit update`). `orbit config check` (`config.mjs check`) still exits nonzero on the same config, so CI and the operator's own check stay strict. The test fails on the parent commit."
    check:
      command: "grep -q 'newer than the installed validator does not lock the operator out' tests/config.test.mjs && node --test tests/config.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18aab-7670-71a3-a951-5bd6ce66bdda, usage: { input: 76974, cache_read: 874496, output: 10215 } }
---

**What happened.** On 2026-10-29 #908 (T-MVTDP8C3CBRK) added `designMap.rerank.jev` to Orbit's own
`.orbit/config.json` in the same pull request as the validator change that accepts it. Every installed copy still
on the previous commit then refused the dev copy's config: `ops` printed
`orbit config: …/.orbit/config.json: designMap.rerank.jev: unknown (model, command, k)` and exited before drawing
the menu, and `orbit config check` failed the same way. Headless `orbit dispatch` goes through the same shell layer,
so new launches would have refused too. One `orbit update` fixed it, but only once the operator noticed; an
unattended night of lanes, or another machine that updates later, would have stalled on it. Any adopted project that
lands a new key before its machines update meets the same wall.

**Root-cause hypothesis.** plugin/lib/config.mjs's `validate` (line 134) reports an unknown key under a known section
as an error, and every loader (`loadProject`, `config.mjs env`, the CLI wrapper at the end of the file) turns any
validation error into a hard exit. That is right for `orbit config check` and CI, which must catch typos, and wrong for
the runtime loaders, which read a config that may be newer than the code reading it. Confirm by running the AC1 case
on the parent: the loader exits 1 on the unknown `jev` key.

**Fix shape (the implementer chooses and records it as an agent decision).** Keep `check` strict; make the runtime
loaders treat an unknown key under a known section as a warning (ignored, named once, with the `orbit update` hint)
while still refusing malformed values of keys they do know. Alternatives to weigh: a CI check that Orbit's own
config also validates under the base commit's validator, forcing schema-first landing (stricter for Orbit itself,
but no help to adopters whose machines update at different times); or an AGENTS.md rule only (no enforcement).

Found by the supervising session of the 2026-10-29 backlog close-out, at 23:10 local, when `ops` refused to open after
the 22:50 pull; the operator ran `orbit update` and nothing was lost.

## Tests that prove it

- tests/config.test.mjs: 'a repository config key newer than the installed validator does not lock the operator
  out', a temporary project with `.orbit/config.json` carrying `designMap.rerank.jev`, read through the runtime loader
  as a child process (exit 0, one warning naming `designMap.rerank.jev`) and through `config.mjs check` (exit
  nonzero, the same message as today); run on the parent once to show the loader refused.
- A failure mode kept: a known key with a wrong type (for example `designMap.rerank.k: "fifty"`) still refuses in the
  runtime loader.

## Investigation

Before the fix, on parent `e5cf6db818f80d5ca37f13179040b76d2b99e109`, ran
`node --test --test-name-pattern='a repository config key newer than the installed validator does not lock the operator out' tests/config.test.mjs`.
It exited 1: the `config.mjs env` child exited 1 with
`designMap.rerank.jev: unknown (model, command, k)`, where the test expected 0. The fixture removes only `jev`
from the current validator's allowed-key list and diagnostic in a temporary module: the parent already knows
`jev`, so reproducing the older installed schema requires that simulation. Strict `check` rejected it as expected.

Root-cause hypothesis (before implementation): `runtimeProblems` at plugin/lib/config.mjs:125 filters only
top-level unknown-key errors; the nested error at :334 survives and `loadProject` at :512 throws. The shell's
`_orbit_load` at ops/agents.zsh:68 returns failure when `config.mjs env` exits nonzero, preventing Ops and dispatch.
The failing child process confirms that path. If nested unknowns were already filtered, the child would have
loaded and this hypothesis would be refuted. Known-key type errors must remain fatal after the change.

## Agent decisions

Agent decision (2026-10-30, yolo): Extend the shared runtime policy to unknown keys at every schema-checked depth, omit those members from the freshly read in-memory config, and keep strict validation unchanged. Why: machines can update independently, known invalid values must still refuse, and explicit diagnostic metadata avoids parsing error text or dotted user-defined names; the shared autonomy caller must retain the same policy for headless launches. Alternatives: require schema-first landing with a base-validator CI check (rejected: does not protect adopters or machines that update later); add an AGENTS.md sequencing rule only (rejected: cannot enforce compatibility at runtime).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then one per routed domain; session `6bd1154f-03ef-4309-9c04-b2693c90ff13`):
- Project: "What broke when config validation rejected keys newer than the installed Orbit runtime?"
- testing-and-verification: "Prefer a failing subprocess regression and malformed-value cases when changing runtime config compatibility"
- code-design-and-refactoring: "Prefer one validator with explicit unknown-key diagnostics over parsing error strings when runtime and strict config policies differ"
- reliability-and-operations: "Prefer ignoring unknown configuration fields with an update warning over stopping runtime startup during staggered upgrades"
- PH0BC11E69A210A81DC3CE-S1-INSTALLED_COPY_AND_LIFECYCLE_OFF_LIMITS: applied: temporary older-schema fixture and worktree commands leave the installed copy untouched.
- WELC-11-INTERCEPTION_POINTS_NEAR_CHANGE: applied: config.test.mjs tests env and loadProject directly, including a demonstrated pre-fix failure.
- SEAG-08-OPTIMIZE_FOR_READER: applied: configProblems explicitly classifies unknown members instead of recognizing diagnostic strings.
- SEAG-01-UPGRADE_REGULARLY_TO_KEEP_CHEAP: applied: runtime compatibility plus an update hint permits staggered upgrades without locking out operators.

## Cause and verification

The pre-fix subprocess failure confirms the top-level-only filter was the cause. One validator now records
unknown members separately from malformed known values. Strict `validate` and `check` retain all diagnostics;
runtime validation accepts only unknown-member problems, and `loadProject` removes those exact object members
before resolution and emits the existing once-per-process warning. Removing them matters for sections such as
`projectMap`, where resolution otherwise interprets every entry as a path. No config file is rewritten.
The original regression passes after this change; additional cases cover malformed known keys, open maps,
dotted server names, repeated loads, stderr separation and the shared autonomy predicate.

Sibling search: runtime callers converge on `loadProject`; `autonomy` shares `runtimeProblems`, and its
compatibility assertion is updated in this fix. Strict config-check callers keep `validate`. No separate
out-of-scope sibling requiring a found-work task was identified.

Lesson: none (the violated invariant is captured by the regression test).
