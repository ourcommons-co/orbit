---
id: T-MVRHF8ZAA0AI
title: Audit a sample of a Haiku-distilled project-history map against its cited sources
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/project-map-faithfulness-audit.md has a '## Pre-registered' section written before any grading and a '## Results' section. Pre-registered names the map (the product repository's project-history map, by hash, distilled with Haiku on 2026-10-28), a seeded random sample of 50 entries stratified by kind, the grading scale (faithful, partly faithful, unfaithful, each against the entry's cited source lines in the frozen `sources/` snapshot), a miss check over 20 seeded sources that yielded zero units, and the decision rule: recommend a stronger-model rerun of a source slice only if more than 10% of sampled entries are unfaithful or more than 25% of the zero-unit sources hold a decision, incident or finding the map lacks. Results gives counts per grade and kind, the miss rate, the cost of any model used to grade, and the verdict against the rule. The report names entry codes and counts only, never entry or source text, so it names no project content."
    check:
      command: "f=docs/research/project-map-faithfulness-audit.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '10%' $f && grep -q '25%' $f"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Operator decision (2026-10-28): audit before deciding whether to re-distill. The product repository's history map
(NF-MVPWU8SQ5NVB phase 5) was distilled with Haiku for USD 21.73: 3,206 sources, 16,286 candidate units, 16,253
published, 33 set aside for overlong directives, 11 sources failing after repair, 236 sources yielding nothing. A
full Sonnet rerun would cost roughly USD 350 to 400 at the rate Orbit's own intake pilot measured, so the rerun is
decided on evidence, not on the model's reputation.

Lint proves provenance (every citation names a real source, path, commit and line range), not semantic
faithfulness: an entry can cite the right lines and still misstate them (docs/DESIGN-MAP.md, "Project-history
intake"). This audit measures the second.

The map lives outside this repository (its `projectMap.dir`); the agent reads it by path. If the verdict
recommends a rerun, the follow-on names the slice (for example merged pull requests only) and runs it into a new raw
folder, merged into a new map folder and swapped in, so the served map is never half rebuilt.

Agent decision (2026-10-28, yolo): the report and its JSON name each entry by an opaque id, `<segment prefix>#<first 8 hex of SHA-256 of the code>`, not the full entry code; `audit.mjs show` resolves one locally. Why: a code's slug paraphrases the entry's title, so full codes would put project content in Orbit. Alternatives: full entry codes (rejected: the slugs name the product's domain and features); the segment prefix alone (rejected: several entries share one prefix, so it does not identify an entry).
Agent decision (2026-10-28, yolo): grade with isolated Claude Opus 5.5 provider turns (Orbit's `runTurn`, provider-reported cost, USD 10 cap), with the session agent reviewing every unfaithful grade, every miss and five seeded others. Why: the criterion asks for the grader's cost, and the isolated turn reports dollars and keeps entry text out of the session. Alternatives: the session agent grading all 70 items inline (rejected: no metered cost, and 70 private windows would crowd the session); Codex as a different model family (rejected: it reports tokens, not dollars, so the cost line would be unknown).
Agent decision (2026-10-28, yolo): the miss-check population is the 236 segments that published nothing (225 empty extractions and 11 failures after repair), and a miss is a decision, incident or finding with every required detail stated that the map lacks. Why: 236 is the operator's own count, and the intake's contract tells any model to omit a candidate missing a required detail, so only complete ones argue for a stronger model. Alternatives: the 225 empty extractions alone (rejected: departs from the operator's 236); counting any mention (rejected: a stronger model under the same contract would omit it too, so it cannot argue for a rerun).
Agent decision (2026-10-28, yolo): after the two-entry trial and before the full run, the miss check's match step became one isolated turn per segment rather than one per candidate; the trial's discarded turn counts in the cost. Why: per-candidate turns on the long research segments would have run past the pre-registered USD 10 cap, and the pre-registration says "one more isolated turn". Alternatives: raise the cap (rejected: it was pre-registered); fewer search hits per candidate (rejected: lowers the chance of finding an entry the map does hold, inflating misses).
