---
id: DO-MW1D2UR0XMZP
title: "Record the Meta-Harness seedling's decision: Einstein proposal selection stays with the operator"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-the-prompt-is-written-to-tmp-claude-0-home-user.md", session: 21bd9313-c9b0-4970-9a11-ccd8234f42ef }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/EINSTEIN.md carries the dated Operator decision (2026-11-04) that proposal selection stays with the operator (no Einstein grant, no auto-graduation), with the evidence that would reopen it expressed in terms of drains, and the sources it weighed by URL. The substance is reviewed in the pull request; the check proves the lines exist. Design-map run source classes and weight-space experiments are retired and outside this task."
    check:
      command: "grep -q 'Operator decision (2026-11-04)' docs/EINSTEIN.md && grep -qi 'reopens when' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/EINSTEIN.md }
    - { kind: doc, ref: docs/research/einstein-method.md }
  outputs:
    - { kind: doc, ref: docs/EINSTEIN.md, ac: [AC1] }
  effects:
    writes: [ docs/EINSTEIN.md ]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ed8-d29f-7361-8b96-30945d0b3e16, usage: { input: 69976, cache_read: 607360, output: 2744 }, context_pct: 17.3 }
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added and AC1's check tightened.

None of the three decisions is recorded yet: neither document carries the decision line, a reopen condition or
the weight-space wording. The fact the task rests on still holds: the embeddings record and the setup check
compare a model name and a command hash, and neither holds a weights hash or a revision. "The four classes" of
source are still the four in docs/DESIGN-MAP.md.

One thing to re-point. The reopen condition for the first decision, as an agent wrote it below, reads "over at
least two programs" and gives a future grant the program grant's shape. Programs were retired on 2026-11-05
(docs/research/drain-vs-program.md); unattended work now runs through drains and Morse. The operator's own words,
quoted below, do not mention programs, so writing the condition in terms of drains or Morse runs changes no
decision of theirs.

AC1's check was three single greps, which one stub line per document would satisfy. It now also requires the
decision line in both documents, a reopen condition and the weights-hash fact. It fails today. Two other open
tasks write docs/EINSTEIN.md (EN-MW1D2UF82KQW, EN-MW1E5UMS3FSL); whichever lands later merges `origin/main` first.

Einstein's repeat check reads the repository and the archive, not the ideas folder (docs/EINSTEIN.md "Method";
research method, "Define"). A decision that lives only in a seedling note is one a later run re-proposes. The
2026-11-04 seedling on Meta-Harness (Lee et al., arXiv 2603.28052) and weight-space programming (Takehi et al.,
2 November 2026) closed three areas; this task writes them where the next run will find them.

## The decisions, verbatim from the note

- Operator decision (2026-11-04): E (selection stays with the operator; what reopens it), F (no weight-space
  experiment now; what reopens it) and the run source class (not now) close as decisions recorded in the repository
  as well as the note: one docs task adds dated decision lines with their reopen conditions, and records the found
  item that no model-weights hash is pinned.

What each line says, with the evidence to cite:

1. **Selection stays with the operator** (docs/EINSTEIN.md). The paper's agentic gain is a leaderboard delta of
   +1.7 points with no variance reported, gains on 7 of 89 tasks, at about USD 500 per search iteration
   (arXiv 2603.28052 Table 7, App. B.3; the TerminalBench-2 README of github.com/stanford-iris-lab/meta-harness);
   Orbit's ranking rubric is uncalibrated by its own account (docs/research/einstein-method.md "Measure", and the
   53% judge agreement it cites); the consultation A/B has zero merged units per arm
   (docs/research/design-map-consultation-ab.md). Reopens when EN-MW1D2UF82KQW's OUTCOMES.md files show, over at
   least two programs, graduated proposals whose falsifier readings moved in the predicted direction, with the
   parked and rejected count beside them. A grant, if ever written, takes batches/PROGRAM-GRANT.md's shape: who
   granted, lanes (docs, tests, briefs), `executable_by_ai: yes` and a falsifier and a per-lens history as the
   admission test, numeric caps pinned in config, a never-list, `grant_sha256` adoption.
2. **No run source class in project-history intake** (docs/DESIGN-MAP.md, beside the four classes). Runs are per
   machine and gitignored; agent logs can hold private material; tests/scan.test.mjs denylists names; the map must
   stay outside every checkout. On the machine that ran the units, `orbit chain briefs-report --units`
   (EN-MW1D2UJ41PWU) and Einstein's chain-evidence signal already reach the traces. Reopens when a cross-machine
   reader is needed and a redaction step for agent logs exists.
3. **No weight-space edit of the local reranker** (docs/DESIGN-MAP.md, in the reranking section). The post's
   evidence is one 0.8B language model with a known loop failure, one edit per forward-pass budget, no seeds, no
   retrieval model (rikiyat.github.io/blog/weight-space-programming; the authors: "Fixing loops, however, is not the
   same as making a model better at math"). Orbit's bar is already met more cheaply: MiniLM hit@5 70/160 against
   Jev 101/160 at about USD 0.001 per query (docs/research/design-map-jev-rerank-larger.md). Found fact to record:
   the embeddings manifest and runtime record pin the model name, command hash and vector hash but no weights
   hash or revision (`ops/design_map_embeddings.mjs`, `ops/design_map_setup.mjs`), so any future weight change
   starts by pinning one. Reopens when the authors' benchmark ships with a retrieval task, or an edit reproduces
   across two model families with intervals.

Keep Orbit general: no project, person or home folder in the lines.

## Tests that prove it

- The grep check above, paired with tests/operator-docs.test.mjs if it pins either doc's headings.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Retain only the Einstein selection decision; do not add new design-map decisions or a PROGRAM grant shape.

## Agent decisions

Agent decision (2026-12-01, yolo): retain the selection decision alone, use at least two drains for reopening, and cite the removed consultation record at its historical revision. Why: the reconciled criteria retire design-map decisions and PROGRAM grants while preserving the evidence for operator selection. Alternatives: restore the retired study and grant shape (rejected: outside the surviving scope); omit the historical A/B evidence (rejected: loses a source the decision weighed).

## Validation

AC1 is reviewed against the decision, the cited sources and the investigator's existing operator-only qualification instruction in ops/einstein_brief.mjs. Proposed OUTCOMES.md records are explicitly marked proposed. AC2 remains pending final-head CI; closure is conditional on ci-ok and merge.
