---
id: EN-MV3GIZSVRK3O
title: "Socrates: rename the second opinion and review_once to Socrates"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - DO-MV3FHHSSV6TF
  - EN-MV3G8R5VERFG
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/socrates.mjs is the review-once protocol under its new name: one read-only critique turn by --reviewer codex|claude on --file, with the arguments, file rules, launch pattern and timeout ops/review_once.mjs has at that point. Output is <file>.socrates-<reviewer>.md beside the file, headed 'Socrates (<reviewer>) on <file>'. ops/review_once.mjs stays as an alias that runs the same code with the same arguments and output. Tested with a stub reviewer on PATH and a temporary HOME, through both names."
    check:
      command: "node --test tests/socrates.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "'Second opinion' becomes Socrates in the brainstorm. NOTE_SECTIONS' last section is 'Socrates'. The brief's section is headed Socrates, tells the session that a request for Socrates or for a second opinion (the old name) both mean this, gives the ops/socrates.mjs command, and keeps the one-turn rule. The Ops BRAINSTORM preview and `wt brainstorm` say Socrates, and the preview's recent-notes list leaves out both *.socrates-*.md and the older *.second-opinion-*.md files. Older notes headed 'Second opinion' still list and read as before. Tests pin the brief and the preview text."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's BRAINSTORM section calls it Socrates throughout, names ops/socrates.mjs and the review_once.mjs alias, and promises no multi-round debate. No operator doc still calls it a second opinion except as the old name."
    check:
      command: "grep -q 'socrates.mjs' docs/OPS-MENU.md && ! grep -i 'second opinion' docs/OPS-MENU.md | grep -qvi 'old name'"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-2-0-3, unit: 3, model: gpt-6.1-sol, pr: 252, cycle_minutes: 110, first_pass: false }
---

Socrates is the review-once second opinion under a catchier name (2026-10-11 Einstein brainstorm, idea note
`2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder). It is one read-only critique
turn by the other provider on a Markdown file: ops/review_once.mjs, offered in a brainstorm as the "second opinion".
This task renames both, the command and the brainstorm's word for it, so there is one name.

It is the first task of the Socrates stream, built before Einstein relies on it. Next, NF-MV3HDH37V1T5 gives the
operator profiles to shape Socrates (practices, worked examples, skills, corpus, model), and NF-MV3HDH7EKTWV compares
profiles. Einstein (NF-MV3GIZXE2PNQ) waits on the profiles and calls ops/socrates.mjs with a named profile.

The multi-round `tools/plan-debate` is gone (DO-MV3FHHSSV6TF removes its doc reference), and this task does not bring
it back. Any multi-round experiment is its own task, judged against the 2026-10-10 triage note's Cluster 7 evidence
(docs/research/program-report-team-practices.md:51-56).

Operator decisions (2026-10-11): Socrates is the review-once protocol renamed. "Second opinion" also becomes
Socrates. Socrates is its own task, separate from Einstein, so it can be experimented on alone.
Agent decision (2026-10-11, yolo): keep review_once.mjs as an alias and accept "second opinion" as the old name. Why:
installed copies, existing notes and habits use the old names, and an alias is easy to undo. Alternatives: a hard
rename (rejected: it breaks machines that have not updated and the brief text on them).

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): unblocked. EN-MV3G8R5VERFG goes in depends_on, so a plan orders this after it, and the row is TODO. Why: the block was only an ordering wait, which depends_on expresses. Alternatives: keep it BLOCKED until EN-MV3G8R5VERFG lands (rejected: a program could not plan the chain in one go).

Agent decision (2026-10-13, yolo): preserve unit 2’s current file routing: ideas reviews beside the input and repository reviews under .orbit/reviews with bounded hashed slugs, changing only their suffix to socrates. Why: AC1 retains the file rules the protocol has at implementation time, and unit 2 intentionally separated repository outputs. Alternatives: write reviews beside repository files (rejected: reverses the prerequisite’s routing); keep second-opinion output from the alias (rejected: AC1 requires both names to run the same code and output).

Agent decision (2026-10-13, yolo): program 2026-10-11-3's boundary merged PR #252 (40554df) after its third CI run (38355388169, head 48be3dc) passed on macOS and Linux; the two red macOS rounds were the flaky pending-boundary fixture BF-MV6A8E55ZZS4 tracks, and every criterion was already checked. The unit is skipped (no unit-end). Why: the playbook's retry cannot start while the unit's own PR is open (BF-MV5ILF35PXD3), and merging green, finished work is what the retry agent would do. Alternatives: route ops and skip (rejected: finished work waits on the operator); start the retry anyway (rejected: the program's claims refuse it and spend a re-plan).
