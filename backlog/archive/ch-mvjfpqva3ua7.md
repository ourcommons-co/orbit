---
id: CH-MVJFPQVA3UA7
title: Run the faithfulness repair over the remaining 5,561 book entries, then assemble and swap the served map
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - NF-MV8S573UJCY5
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-build.md gains a `## Faithfulness repair, completion` section recording the run over the remaining book entries: the commands as run, the totals `orbit design-map repair --stats` prints over the copy (entries processed, revised, kept and dropped, refused fields, entries skipped for missing sources), the Codex weekly window at the first and last batch, the wall time, and the assembled map's entry count and hash after `swap`. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-build.md; grep -q '^## Faithfulness repair, completion' $f && grep -q 'repair --stats' $f && grep -qi 'weekly' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The 'What it measured' paragraph of docs/DESIGN-MAP.md's Faithfulness repair section states the completed totals over all 10,991 first-build entries (the first run's 5,430 plus this run's) and links the completion section."
    check:
      command: "grep -q 'design-map-build.md#faithfulness-repair-completion' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

NF-MV8S573UJCY5 ported the faithfulness repair into `orbit design-map repair` (docs/DESIGN-MAP.md, Faithfulness
repair). Its first run, the script, processed 5,430 of the first build's 10,991 entries before the Codex usage gate
stopped it; the other 5,561 are unrepaired copies in the served map. This is the operator-side run that finishes
them, then the assemble and swap that serve the result. Moved out of NF-MV8S573UJCY5's AC3, whose dispatch note made
the run an operator job: the unit delivered the command and its tests.

What the port's checks against the real data showed (2026-10-22, read-only): the copy's `repair/` records hold 5,430
graded codes and the next batch number is 181; every one of the 5,561 remaining entries resolves its citations under
the converted books' `<stem>/<file>` layout, so none will be skipped.

Steps (the folders as the first run left them; `<books>` is the converted-books folder the re-audit used):

1. `orbit design-map repair --dir ~/orbit-design-map --sources <books> --out ~/orbit-design-map-v2` (Codex, batches
   of thirty, five in parallel, gate at 90 percent of the weekly window). It skips the 5,430 already graded. At the
   batch-4 rate of about 0.6 weekly points per 100 entries this takes about 33 to 38 points and five hours, so start
   it with the window at or under about 50 percent; a run stopped at the gate is resumed by the same command.
2. `orbit design-map repair --stats --out ~/orbit-design-map-v2` for the totals; `lint --sources` runs on the output
   already, and the summary's `lint` must be empty.
3. `orbit design-map assemble --out <new map> ~/orbit-design-map-v2 <RFC map> <batch-4 repaired map> --drop-log
   ~/orbit-design-map-v2/repair/log.jsonl --drop-log <batch-4 repair log>`, then `orbit design-map swap <new map>
   <live map>`, as the batch-4 intake did (docs/research/design-map-build-batch4.md, Assemble and swap).

The 5,430 entries the script graded carry no `verified` event (the script predates the OKF fields); this run stamps
only the entries it grades.

## Run completed by the operator (2026-10-22 to 2026-10-23); this task is now the record only

Owner changed to agent on 2026-10-23: steps 1 to 3 above are done, so the unit writes the two docs sections from
the facts below and changes nothing else.

Agent decision (2026-10-23, yolo): reassign to an agent rather than leave an operator row for paperwork. Why: the operator-side work the owner marked is finished. Alternatives: the operator writes the record (rejected: a two-point docs unit is what agents are for); close the task without a record (rejected: AC1 and AC2 are the only durable account of the completed repair).

- Command, from the installed copy: `orbit design-map repair --dir ~/orbit-design-map --sources ~/orbit-sources
  --out ~/orbit-design-map-v2 --provider codex --usage-stop 85`, started 2026-10-22 about 11:40 UTC. It reported
  "5430 entries already processed; 5561 to grade in 186 batches of 30, 5 in parallel". Wall time about 8 hours.
- All batches ran; 185 succeeded and one failed ("batch 213: ERROR no structured reply"). Graded 5,531: keep 1,803,
  revise 3,717, drop 11; refused fields 31; `verified` events 5,503; no entry skipped for missing sources. Codex
  weekly window 36 percent at the first batch; it reset during the run and read 10 percent at the last.
- The failed batch was re-run with the same command on 2026-10-23 (resume): 30 graded, keep 9, revise 21, drop 0,
  verified 30, remaining 0, window 10 to 11 percent.
- `orbit design-map repair --stats --out ~/orbit-design-map-v2` after the retry: batches 367 (180 by the script,
  187 by the command), processed 10,991, keep 3,534, revise 7,437, drop 20, refused 31, verified 5,533; grades
  faithful 3,541, partial 7,118, contradicted 292, unsupported 40; modes strengthened-claim 4,172,
  invented-rationale 2,838, dropped-qualification 1,951, added-prescription 1,705, scope-generalization 1,074,
  dropped-exception 292, inference-as-stated 185, citation-span 184, corrective-inference 102, other 100,
  merge-scope 56.
- `lint --sources` on the finished copy found 47 twelve-word quotations: 30 in fields no repair touched (first-build
  wording) and 17 in fields the script's 2026-10-15 run had revised; none from the ported command, whose own gate
  refused 31 fields. The 47 were paraphrased with haiku (same meaning and strength; the gate re-verified, two
  needed a second attempt) and the before-and-after kept in the operator's job folder; after that, zero quotation
  faults and plain `lint` valid over 10,991 entries. Five citations remain flagged "no unambiguous originating
  segment" (KGLA-S025-PAGERANK_QUALITY_OF_CONNECTIONS, KGLA-S045-SURROUNDING_CONTEXTS_SHAPE_NETWORKS,
  LEH-08B-AVOID_OVERENGINEERING_PROMPT_MODULE, LLMF-08-CONSTRAIN_BEHAVIORAL_NUDGES,
  SEAG-21A-SEMVER_OVERPROMISES_HYRUMS_LAW): their line ranges straddle two windows under the current segmenter, a
  segmentation artefact, left as is.
- Assembled and swapped on 2026-10-23: `assemble` over the v2 copy, the RFC map and the batch-4 repaired map with
  both drop logs, then `swap`. Served map: 17,072 entries, hash 23718074 (v2 10,971 after its 20 drops, RFC 2,077,
  batch-4 4,024 after its 20 drops), embeddings current; the previous map (17,083, hash 9654ffee) is kept beside it
  with a timestamp suffix.
- Follow-ups for the record's last paragraph: a `verified` back-fill for the 5,430 script-graded entries from their
  batch records, and re-citing the five straddling citations by their originating window.
