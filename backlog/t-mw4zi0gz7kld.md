---
id: T-MW4ZI0GZ7KLD
title: Prove a backlog-only main tip from its parent's exact-SHA evidence
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - T-MW4MLJTS6TRQ
blocked_reason: null
created: 2026-11-06
origin: { by: agent, via: drain, drain: en-mw4mlmbri25z }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With a main tip whose push run took the backlog path, over a parent with a green push run that executed the three Ubuntu shards and test-macos-subset, and a backlog-only diff between them that passes pinned lint, scan and integrity tests and that no suite test names, judge(gather(...)) reports green; a diff outside backlog/, a failed pinned check, a suite test naming a changed task, or a parent without those executions does not.
    check:
      command: test -f tests/base-verdict-backlog-tip.test.mjs && node --test tests/base-verdict-backlog-tip.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.619689, session: 7cd964f9-6547-4004-9635-fbf92b936518, usage: { input: 22, cache_creation: 112425, cache_read: 879205, output: 27218 }, context_pct: 12.7 }
---

**What is wrong.** Since macOS left pull requests (T-MW4MLJPKIKXI), `orbit chain base-verdict` reads `unknown` on any
main tip whose push took the backlog path. In `judge` (`chain/base-verdict.mjs`), a tip with only `backlog` and `ci-ok`
walks to its parent, but the own-matrix branch is `k === 0` only and the parent's tree proof needs a pull-request run
with macOS, which no longer exists. Probing `judge` with that chain prints `unknown required tested-tree platform
evidence missing or unreadable`. The next code landing clears it, so the green-base gate holds on a healthy main until
then. AGENTS.md says backlog-only pushes inherit platform evidence "from a proven base", and on Orbit's own main no
base can now be proven that way.

**Wanted.** The walk reuses T-MW4MLJTS6TRQ's exact-SHA evidence for an ancestor, under the reader-only backlog exception
the tree path already has: the green run on the parent commit proves the parent's tree, and the diff from it directly
to the final tip must be nonempty and exclusively under `backlog/`, with `validateTip` and `suiteNamedTasks` passing at
the pinned tip, via `sha-backlog`. It stays in `judgeProof`. `gatherProof` today reads exact evidence only when `source`
is the tip, so this widens that gather and adds the diff facts. Scope itself stays exact-only.

docs/BATCH.md says "a parent's own matrix is not transitive proof of the final tip", and `tests/operator-docs.test.mjs`
pins that line; the proof here is the direct parent-to-tip comparison the tree path uses, not transitivity. Reword the
line to say so, and keep the walk bounded by the existing depth.

**Tests.** `tests/base-verdict-backlog-tip.test.mjs`: hand-built facts through `judgeProof` and `judge`, one named case per
refusal in AC1, and `gatherProof` on a scratch repository with `gh` stubbed, as in `tests/ci-reuse-sha.test.mjs`. Add its
map under `tests/fixtures/review-coverage-extra/`. Run it against the parent commit first: AC1's check must fail there.

**Reproduced.** On a91f6003, `node --test tests/base-verdict-backlog-tip.test.mjs` failed 14 of 29, the
`judge(gather)` case with `'unknown' !== 'green'`.

**Root cause.** `gatherProof` read exact evidence only when `source` was the tip (`chain/base-verdict.mjs:254`), and
`judgeProof` compared any such run with the tip's own SHA only (`:124`). At the parent the walk therefore had only the
tree path, which needs a pull-request run with macOS. The hypothesis would have been refuted had the facts carried a parent
run and still been refused elsewhere; `judge` reads the proof at `k = 1`, so adding the ancestor route to the gather and the
judge turned every case green, with no change to the walk.

**Fix.** The gather reads an ancestor's exact runs when the backlog exception is allowed, and the judge accepts them via
`sha-backlog` under the checks the tree path already applies, now one helper. A direct diff from proven evidence to the
tip, not transitivity. Scope passes no allowance, so it stays exact-only.

**Siblings.** The tree path's own exception is the one other reader of these facts, and now shares the helper. Line 344's
`reuse-verified` marker stays `k === 0` only, on purpose: a marker says what proved that commit, not what it executed.

Agent decision (2026-11-07, yolo): keep the pin on `docs/research/pr-closure-evidence-reuse.md`'s old sentence and reword only docs/BATCH.md. Why: that study is a dated record quoting the rule as it stood. Alternatives: reword both (rejected: rewrites what the study observed); drop the study's pin (rejected: loses a pin unrelated to this change).
Agent decision (2026-11-07, yolo): a failed pinned check on `sha-backlog` reads red, as on `tree-backlog`. Why: docs/BATCH.md says failure is red, and one helper keeps the two alike. Alternatives: unknown (rejected: hides a real failure as missing evidence); fall through to the tree path (rejected: its answer on the same diff is no different and its reason says less).
