---
id: T-MW4MLK1JAY23
title: orbit update moves only to eligible version tags, and the green-base gates read the last green tag
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW1RBMCMXLC3
  - T-MW4MLJD5LE74
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit update` fast-forwards the installed copy to the newest eligible version tag (T-MW1RBMCMXLC3's eligibility module), never past it, and says which version it moved to; with no eligible tag it stays put and says why. Drain's and BATCH's green-base checks accept main when the last eligible tag is green and main is red only on commits after it that are not yet judged. Tested on a scratch repository with a temporary HOME."
    check:
      command: test -f tests/update-tags.test.mjs && node --test tests/update-tags.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: AGENTS.md step 6 and docs/AGENT-REFERENCE.md say update moves to green tags.
    check:
      command: grep -q 'version tag' AGENTS.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.586003, session: 21ebc154-2fff-47ce-add2-45a0e8974363, usage: { input: 44, cache_creation: 204625, cache_read: 3253737, output: 64904 }, context_pct: 21.7 }
---

**Why.** Every remediation in EN-1 reduces what a single landing proves: a Darwin defect outside the subset can sit
on main up to 12 hours, and a pre-screened PR moves ~8.5% of Linux reds to main. Today `orbit update` fast-forwards to
`origin/main` and the shell layer reads the installed copy live, so a reduced gate could put untested Orbit under the
product's agents. The options report makes the release gate the safety story for any macOS reduction; §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** `orbit update` resolves the newest version tag the eligibility module accepts and moves there; `--check` prints
the target. The drain's and dispatch's green-base reading gain a "last green tag" source so a stale red after a green tag
does not stall the queue. CHANGELOG line: update follows tags, opt out with `update.follow: main`.

**Depends on** T-MW1RBMCMXLC3 (tags, `orbit version`, the eligibility module).

## Agent decisions

- Agent decision (2026-11-07, yolo): CI cuts a version from a scheduled or requested run with `test-macos-full` green, plus `ci-ok` on the commit's own push run, and no longer from a push run. Why: the cut looked for a `test-macos` job main no longer runs, so no tag could ever appear and update would freeze every machine; §4 of target-architecture.md asks for a green full run, so a Darwin defect outside the subset cannot reach a machine. Alternatives: accept `test-macos-subset` on push (rejected: it removes the safety the release gate is for); leave the cut for a later task (rejected: update would stay put for good).
- Agent decision (2026-11-07, yolo): A red is "judged" when a re-run failed it again or a second commit since the version failed too; only one first-attempt red commit after an eligible version reads green. Why: the criterion does not define it, these facts already exist on the runs, and the next landing settles it so a real break cannot pass for long. Alternatives: any red after a green tag passes (rejected: a broken main would never stop a batch); an age limit on the red (rejected: a clock says nothing about the code, and a quiet main would stall on its own flake).
- Agent decision (2026-11-07, yolo): The last-green-tag source lives in `chain/base-verdict.mjs` alone. Why: it is the one judge for BATCH's gate and the pre-flight; the drain and dispatch read no base health, so a red main cannot stall them. Alternatives: add a green-base check to the drain (rejected: it would add the stall this task removes); a second reader in the drain (rejected: two judges can disagree).
- Agent decision (2026-11-07, yolo): `update.follow` is read from the Orbit checkout's own committed config, as `update.soak` is. Why: same reader and rule as the soak. Alternatives: a machine-level file (rejected: new surface with no asker); an environment variable (rejected: the Ops row and session notice would read differently from a shell).
- Agent decision (2026-11-07, yolo): The session notice and the UPDATE row count commits to the target version, reading it through the installed copy's `orbit version target` when the cache refreshes. Why: counted against `main` they would read behind for good, offering an update that does nothing. Alternatives: leave them on `main` (rejected: a permanent false notice); import the module into the plugin (rejected: the plugin cache holds no `ops/`).
