---
id: BF-MWAOLA0DDUFT
title: Say in the yolo rules and the guard's refusal that a subagent resumed after it finished cannot write in its old worktree
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on:
  - T-MW2ALA3B5DYA
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a yolo session and a git command (or an Edit) aimed at a worktree under `.claude/worktrees/agent-*` that no session owns, the test 'the refusal for a finished subagent worktree says to start a new subagent' in tests/rule-guard.test.mjs passes: the call is refused as before, and the refusal keeps its current text and adds that a finished subagent's worktree is not owned again when the subagent is resumed, so the work goes to a new subagent in a worktree of its own, which merges this one's branch by name. In the same test, the refusals for any other unowned worktree, for an agent-* worktree locked to another session, for the main checkout and for the session's own start worktree are word for word what they were, and no call that was refused is allowed. It fails on the code before the fix."
    check:
      command: "grep -q 'the refusal for a finished subagent worktree says to start a new subagent' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Rule 7 of `orbit yolo rules` says in one sentence that a subagent resumed after it finished does not own its old worktree, so its work goes to a new subagent in a worktree of its own; the rest of rule 7 is unchanged. The test 'yolo rule 7 says a resumed subagent does not own its old worktree' in tests/autonomy.test.mjs holds it, and fails on the code before the fix. changelog.d/bf-mwaola0dduft.md has one bullet saying what the next `orbit update` changes."
    check:
      command: "grep -q 'yolo rule 7 says a resumed subagent does not own its old worktree' tests/autonomy.test.mjs && test -f changelog.d/bf-mwaola0dduft.md && node --test tests/autonomy.test.mjs tests/yolo-briefs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: tests/rule-guard.test.mjs }
    - { kind: path, ref: tests/autonomy.test.mjs }
  outputs:
    - { kind: interface, ref: "place (plugin/lib/rule-guard.mjs): the unowned-worktree refusal for a path under .claude/worktrees/agent-* gains one sentence; no decision changes", ac: [AC1] }
    - { kind: doc, ref: "yolo rule 7 (plugin/lib/autonomy.mjs); changelog.d/bf-mwaola0dduft.md", ac: [AC2] }
  effects:
    writes: ["plugin/lib/rule-guard.mjs", "plugin/lib/autonomy.mjs", "tests/rule-guard.test.mjs", "tests/autonomy.test.mjs", "changelog.d/bf-mwaola0dduft.md", "backlog/bf-mwaola0dduft.md"]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a20a7e-a522-7aa1-887f-5c32561bb949, usage: { input: 80647, cache_read: 1210112, output: 6867 }, context_pct: 32.5 }
---

Seen while T-MVZSK9Q8E0YG was built, in a yolo session that ran each part in a subagent with its own worktree.

A subagent finished its first phase and reported. The orchestrator resumed the same subagent with a message to
carry on in its worktree. Its first `git merge` there was refused by the rule-bypass guard
(`plugin/lib/rule-guard.mjs`, standing `unlocked`): "is a worktree no session owns: in yolo, work only in one you
created (EnterWorktree)". The worktree is locked only while the subagent runs, and a resumed subagent does not get
the lock back, so the guard reads its own worktree as nobody's.

The refusal is right and nothing was retried. The cost was a wasted resume, because neither the yolo rules nor the
refusal says that this is the case or what to do: start a new subagent in a worktree of its own and have it merge
the first one's branch by name.

Fix the words, not the guard: the refusal for a path under the subagent worktree folder gains that sentence, and
rule 7 of the yolo rules (`orbit yolo rules`) says a resumed subagent does not own its old worktree. Whether a
resumed subagent should own its worktree again is a separate question for the operator; record it in the pull
request and do not change the guard's decision here.

The words go in `place`, in its last branch alone (yolo, standing `unlocked`, not the session's own start worktree), when
the worktree's path ends in `.claude/worktrees/agent-<one name>`. The start-worktree branch before it keeps its text: it
already says to stop and route.

Agent decision (2026-11-23, yolo): a criterion of its own for rule 7. Why: the old check never read the rules' text, so it could pass without it. Alternatives: grep autonomy.mjs in AC1's check (rejected: greps prose, not the printed rule); leave it to review (rejected: a drain agent has no reviewer before landing).

Tests: the named cases in tests/rule-guard.test.mjs and tests/autonomy.test.mjs, each run once against the parent commit
to see it fail.

## Reproduction and root cause

Parent: `44bb6ce9592d66f82fa935c6cfc261965990f20a`. Before changing either runtime file, each named test was run once:

- `node --test --test-name-pattern='the refusal for a finished subagent worktree says to start a new subagent' tests/rule-guard.test.mjs`: one failing test; the actual refusal ended at `(EnterWorktree)`, missing the resumed-subagent explanation. All preceding unchanged-refusal cases passed.
- `node --test --test-name-pattern='yolo rule 7 says a resumed subagent does not own its old worktree' tests/autonomy.test.mjs`: one failing test; printed rule 7 was exactly the old rule, missing the new sentence.

Root-cause hypothesis, before the fix: `place` at `plugin/lib/rule-guard.mjs:221` uses the same generic unowned-worktree refusal for a finished subagent as for any other unlocked worktree, and `yoloRules` at `plugin/lib/autonomy.mjs:99` omits the resumed-subagent ownership limitation. The observed refusals confirm that the ownership decision already works; adding only these two explanations should make the named tests pass while the other refusals stay byte-for-byte unchanged. A changed verdict or any unrelated refusal text would refute the proposed fix's scope.

The fix leaves the `place` decision branches in order and appends guidance only in the final yolo/unlocked branch for a path ending in `.claude/worktrees/agent-<one name>`. Rule 7 gains one sentence after its existing text. The tests confirm the cause: the missing sentences now appear, while main-checkout, another session's lock, start-worktree and unrelated unowned-worktree refusals retain their exact wording. The test also excludes an empty agent name, a nested child and an agent-named worktree outside the subagent folder.

Design-map consultation followed reproduction and preceded the runtime change: one project query and one query per routed domain, with four fitting entries read. Applied PHDAAC40953F7D93CC93CC-S1-BYPASS_GUARD_HOLDS_IN_YOLO (preserve guard decisions), SDAE-18-ERROR_TESTS_EXACT_OUTCOMES (exact refusal assertions), SDAE-25-REVIEW_AGAINST_ARTIFACTS (review branch/path scope against AC1/AC2), and BAAA-03B-GRACEFUL_FAILURE_STRUCTURE (explanation and actionable branch-by-name recovery). Full queries are recorded in the pull request's Design map section.

Sibling search covered `place` callers, `worktree-owner.mjs`, `worktree-claim.mjs`, `autonomy.mjs` and `lib/yolo.mjs`. Git mutations and file edits share `place`; both rules entry points share `yoloRules`. No further wording copies require a fix. Whether a resumed subagent should regain ownership remains a separate operator question, recorded in the pull request; no ownership change is proposed here.

Closure is conditional on final-head `ci-ok` and merge. AC3's local suite-green mark stays unset; CI evidence belongs in the pull request body. Lesson: none.
