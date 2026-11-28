---
id: EN-MW2WV8NHSRBN
title: A seedling with no backlog worktree gets Edit and Write behind the edit guard, for Markdown in the ideas folder
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "For a seedling with no backlog worktree, claudeDeny no longer lists Edit and Write, the edit-guard hook is installed with the ideas folder as its only allowed folder, and edits beneath the ideas folder are pre-approved. The guard refuses a .md path outside the ideas folder and a path inside it that is not .md, symlinks resolved. Tests pin the settings and the guard's verdicts; NotebookEdit stays denied."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's BRAINSTORM section says a seedling writes its note with Edit and Write whether or not it has a backlog worktree, and the brief no longer tells an agent without one to write through the shell."
    check:
      command: "grep -q 'edit guard' docs/OPS-MENU.md && node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
route: { class: product, detail: "rule-clash: security change, the operator reviews this pull request personally (task body; docs/research/seedling-sandbox.md, none is merged on a green check alone). The drain grant's merge approval does not name that review, so the agent left the pull request open." }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.684529, session: 1d2fdffd-6059-46c7-8940-9a3027ca04eb, usage: { input: 54, cache_creation: 154996, cache_read: 3143224, output: 40785 }, context_pct: 17.1 }
---

A Claude seedling gets Edit and Write back, behind the edit-guard hook, only when it has a backlog worktree
(`claudeDeny(servers, { edits: Boolean(backlog) })` in ops/brainstorm.mjs). A project with its own backlog CLI, or
none, has no backlog worktree, so its seedlings have no edit tools at all and write their note with shell
here-documents: three notes in the two such sessions on record (`cat > <ideas>/<note>.md <<'NOTE' ...`). The shell
may already write any `.md` file in the ideas folder, so the deny protects nothing there; it only makes the note
slower to write and impossible to edit in place.

The edit guard already confines Edit and Write to named folders and `.md` files. Installing it with the ideas folder
alone gives these seedlings the same tools as the others and no new place to write.

Security change: it removes Edit and Write from a deny list. The operator reviews this task's pull request
personally.

Found by BF-MVXIJKLGUCDF's review of the seedling sandbox (docs/research/seedling-sandbox.md, which ranks this task among its follow-ups).

## Agent decisions

Agent decision (2026-11-05, yolo): leave `claudeDeny`'s default and `CLAUDE_DENY` denying Edit and Write, and have `claudeArgs` always pass `{ edits: true }`. Why: the Socrates reviewer calls `claudeDeny(servers)` and installs no edit guard, so its denies must not change. Alternatives: remove Edit and Write from `CLAUDE_DENY` (rejected: the reviewer would lose two denies); add a second seedling-only deny list (rejected: two lists to keep in step for one option).

Agent decision (2026-11-05, yolo): end the guard's installed hook command with `|| exit 2`. Why: only exit 2 blocks a tool, so a guard that crashes or cannot load would let the edit through, and this task makes the hook the only barrier on Edit and Write for more sessions. Alternatives: leave it and list it as found work (rejected: it would ship the gap in the change that widens it); catch errors inside the guard (rejected: a failed import happens before any of its code runs).

Agent decision (2026-11-05, yolo): leave the Codex brief's "apply_patch or the shell" as it is. Why: this task is about Claude's Edit and Write, and Codex has neither. Alternatives: name only apply_patch (rejected: Codex's shell writes are BF-MW2WV7DAYZPC's subject); drop the shell from every agent's line (rejected: it changes briefs the task does not cover).

Agent decision (2026-11-05, yolo): open the pull request and leave it for the operator instead of merging on green under the drain grant. Why: this task and docs/research/seedling-sandbox.md say the operator reviews it personally and that none of these is merged on a green check alone, and the grant does not name that review. Alternatives: merge once `ci-ok` passes (rejected: it skips the review the task requires, on a change that removes a deny); stop before opening the pull request (rejected: the operator would have nothing to review).

Correction (2026-11-06): #1128 merged without the personal review this task requires. The landing session read the open pull request as an agent that had failed to merge, told the operator so, and merged on the operator's go-ahead without reading this task's review rule, so that go-ahead was given without it. The review is still owed; this task's route stays until it is done.

Agent decision (2026-11-06, yolo): leave the merge in place and ask the operator to review it before the next `orbit update`. Why: nothing reaches a machine's installed copy until that update, so the review can still come first, and the operator can still choose a revert. Alternatives: revert now (rejected: three more CI runs and a re-merge for work the operator may accept, and the choice is theirs once they know); say nothing and treat the go-ahead as the review (rejected: the operator did not know a review was owed).
