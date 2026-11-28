---
id: T-MW4MLJH39HEM
title: "Stop catch-up merges: merge the base only on a conflict, and let the guard allow a merely-behind direct merge"
type: T
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: The rule-bypass guard allows `gh pr merge <n> --merge` when mergeStateStatus is BEHIND and the base branch ruleset does not require an up-to-date branch (strict false), refuses it when strict is true or the ruleset cannot be read, and still refuses DIRTY, --admin and failing checks. Tested with a fake gh as tests/rule-guard.test.mjs does, in a test whose name says merely behind.
    check:
      command: grep -q 'merely behind' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: hook-test
    text: "Yolo rule 4, chain/briefs/AGENT.md and batches/DRAIN-NOTE.md say: merge the base only when the pull request conflicts (DIRTY); never when it is merely behind. tests/autonomy.test.mjs pins the new wording."
    check:
      command: node --test tests/autonomy.test.mjs && ! grep -q 'says the branch is behind its base, merge' plugin/lib/autonomy.mjs && ! grep -q 'behind or conflicts with the base' chain/briefs/AGENT.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.677849, session: 296bfd73-99d7-47f8-a7bb-baae6d4c8d68, usage: { input: 26, cache_creation: 113498, cache_read: 1092805, output: 27560 }, context_pct: 12.8 }
---

**Why.** 31 catch-up merges in 1–5 November and 34 "Merge branch 'main'" heads in 1–6 November, each a full CI run
(24 of the 34 green). The ruleset on main does not require an up-to-date branch (strict false), so "behind" never needed
a merge: yolo rule 4 (`plugin/lib/autonomy.mjs:79`) and `chain/briefs/AGENT.md` (§3, behind or conflicts) tell agents to
merge anyway, and the rule-bypass guard (`plugin/lib/rule-guard.mjs` `ghMergeState`) refuses a BEHIND direct merge,
which forces it. This is lever 1 of the CI-reduction options report (T-MW3D1IG4VN7T) and §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.**
- Guard: BEHIND is allowed when the base branch's rules say strict is false. Read it once per merge command from
  `gh api repos/{owner}/{repo}/rules/branches/<base>` (`required_status_checks` rule, `strict_required_status_checks_policy`),
  inside the existing 5 s budget; unreadable means refuse, as today. DIRTY, --admin and red checks are unchanged.
- Text: yolo rule 4, the chain brief and DRAIN-NOTE: "merge `origin/<base>` into your branch only when GitHub reports a
  conflict (DIRTY); a branch that is merely behind lands as it is". Record the cause `conflict` in `## CI attempts` when it
  happens, so the next report can count conflicts separately.
- CHANGELOG line: agents stop merging the base when merely behind; opt out by setting strict on the ruleset.

**Writes.** `plugin/lib/rule-guard.mjs`, `plugin/lib/autonomy.mjs`, `chain/briefs/AGENT.md`, `batches/DRAIN-NOTE.md`,
their tests, CHANGELOG.

**Boundaries.** Do not touch `--auto` handling (T-MW2ALA3B5DYA) or the landing path; the lander (EN-2) later replaces
self-merging altogether.

## Agent decisions

Agent decision (2026-11-06, yolo): the guard allows a BEHIND merge only when a required_status_checks rule states strict false; a base with no such rule refuses as today. Why: only a stated false is proof, and absence may mean classic branch protection, which this endpoint does not report. Alternatives: treat no rule as not strict (rejected: guesses from silence on an unknown protection); also read classic branch protection (rejected: another API call and outside this task's read).
Agent decision (2026-11-06, yolo): add `conflict` to the collector's CAUSES, and so to chain/briefs/BACKLOG-UNIT.md, ops/task_brief.mjs and docs/BATCH.md, which tests pin to that list. Why: the next report can count conflicts only if the collector reads the cause. Alternatives: name `conflict` only in the three listed texts (rejected: the collector would not read it and the report could not count it); reuse `main integration` (rejected: conflicts could not be counted separately).
Agent decision (2026-11-06, yolo): the changelog line is the fragment changelog.d/t-mw4mljh39hem.md, not an edit of CHANGELOG.md. Why: AGENTS.md and CI refuse a direct edit of [Unreleased]. Alternatives: edit CHANGELOG.md as the task's Writes says (rejected: CI refuses it); run `orbit changelog compile` here (rejected: it folds other tasks' fragments into this pull request).
Agent decision (2026-11-06, yolo): the rule, brief and note keep an exception for a base whose rules are strict, recorded as `main integration`. Why: strict is the task's opt-out, and there GitHub and the guard still require the merge. Alternatives: an unconditional "never when behind" (rejected: strands a pull request in an opted-out repository); drop the opt-out (rejected: the task states it).
