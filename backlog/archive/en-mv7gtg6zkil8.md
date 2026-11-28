---
id: EN-MV7GTG6ZKIL8
title: Socrates eval reads each note against the checkout at a commit the set names, so a retrospective note is judged against the code of its day
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`socrates.mjs eval` reads an optional `context_commit` per note (in the sidecar as a top-level field beside the flaws array is not possible, so in a `<set>/eval-manifest.json` map of note name to commit, or a `--context-at <manifest>` flag): for a note with a commit, the reviewer's read-only context is a detached worktree of `--context` at that commit, cut under a temporary directory for the run and removed after; notes without a commit read `--context` as today; the report records each note's context commit. A test over a scratch repository with two commits proves the reviewer saw the older tree for the note that names it."
    check:
      command: node --test tests/socrates-eval.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md's 'Compare profiles with planted flaws' says how a note names its context commit and why a retrospective set needs it (a note read against today's code draws 'already built' as its first finding)."
    check:
      command: grep -q 'context commit' docs/SOCRATES.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0

---

Found by the design-map pilot NF-MV66KDY2QYDS (docs/research/design-map-pilot.md, "What would change", item 1).
The pilot's eval set was retrospective: each note was a task's file as it stood at its mint commit, read by both
providers' reviewers with `--context` pointing at a current checkout. The default profile's first finding on every
such note was that the proposal was already built, because it was: the notes were a week or more old. That finding
displaced the design critique the eval was meant to measure, and it is an artefact of the set's shape, not of the
profiles. A note must be read against the code of its own day.

The change: a per-note context commit, named in the set's manifest (the flaws sidecar is an array by contract and
cannot carry it), under which the eval cuts a detached worktree of the context checkout at that commit for the
reviewer to read and removes it after the run. The report records the commit per note. Sets without commits behave
as today.

Agent decision (2026-10-14, yolo): the commit is named in a manifest beside the set, not in the sidecar. Why: the sidecar is a flaws array by contract (an empty array is a sound note) and a wrapper object would change every loader and test. Alternatives: a wrapper object in the sidecar (rejected: changes the format for every set); a fixed `--context-commit` for the whole set (rejected: retrospective notes come from different dates).

Implementation evidence (2026-10-14): a scratch repository with two commits and stub reviewers proves that pinned notes read their recorded commit while unpinned notes read the current context. Both provider paths are covered; HEAD/status remain unchanged, temporary worktrees are removed after success and reviewer failure, and invalid manifests fail before launch. The new cases failed before implementation; the combined eval/profile suite passes 22 tests. Whole-suite evidence is recorded separately at the final branch gate.

Final verification (2026-10-14): `env -u NO_COLOR npm test` passed all 1795 tests at normal concurrency, with no skips (507.8 seconds). An earlier full run exposed a missing review-inventory registration for the new design-map module, now corrected, and the pre-existing MERGE QUEUE stale-row failure tracked by BF-MV4Z6C15JNX9; that case passed unchanged in isolation and in the final full run. No assertions, waits or concurrency limits were weakened.
