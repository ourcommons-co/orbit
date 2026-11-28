# RFC citation ranges implementation plan

> **For agentic workers:** Use superpowers:executing-plans for this bounded audit.

**Goal:** Audit and correct only the two source ranges in T-MVOC7807DOO4.

**Architecture:** Keep current external inputs read-only. Record exact source windows,
two citation-only edits and hash receipts; build a fresh external scratch candidate.
Reuse the prior audit's inventory to pin every unrelated entry without duplicating it.

**Tech Stack:** Node built-ins and existing Orbit map/source checks.

**Spec:** `backlog/archive/t-mvoc7807doo4.md` (proposed closure).

## Global constraints

- No live writes, validator changes, kind-template edits or original-corpus edits.
- Work only in the dispatched worktree; whole-suite evidence comes from final-head CI.
- Current live hash is the original assembled hash: the label repair is not adopted.
- Preserve all label faults and all prose in this citation-only candidate.

## Review focus

- Source windows must retain physical LF line numbering, including blank/form-feed lines.
- Citation bounds must change in top-level YAML, citation YAML and rendered source footer.
- Advisory Appendix B must not become a normative obligation.
- Current live state may change: verification must refuse drift, never silently rebase.
- Scratch output must reject existing paths, overlap and symlink aliases before writes.

### Task 1: Audit artifacts, helper and operator documentation

**Files:** Create `docs/research/design-map-rfc-citation-ranges.md`, its sibling
`design-map-rfc-citation-ranges/` artifact directory, and
`tests/design-map-rfc-citation-ranges.test.mjs`. Extend operator-docs/operator-help tests
and add a review-coverage fixture.

**Interfaces:** `audit.mjs prepare|verify LIVE_MAP RFC_SOURCES ORIGINAL_MAP SCRATCH`.
Prepare writes a new external candidate; verify re-reads bytes without writing.

- [x] Add failing artifact, range-only, source-window and path-refusal tests.
- [x] Implement the bounded helper and capture external byte evidence.
- [x] Document source interpretation, expected lint/assemble refusals and later adoption.
- [ ] Run AC1, affected tests, scan and operator tests; independently review source meaning.
- [ ] Mark AC1, propose closure, commit explicit paths, push and open PR under YOLO.
- [ ] Record final-head CI run, SHA and result in PR; leave local AC2 unset.

Decision: widen ranges rather than trim summaries; preserve 32 pre-existing label faults.
Composing the previous label correction is a later adoption decision, outside this audit.

Independent review: both source interpretations confirmed, no findings; the two corrected
ranges preserve advisory/conditional meaning and all pre-existing label faults.
Artifact/operator tests: 61 passed. External byte verifier: passed. Full-suite evidence
will be recorded in the PR, without an evidence-only commit.
