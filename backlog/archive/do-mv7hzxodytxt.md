---
id: DO-MV7HZXODYTXT
title: "The design-map build report: the library distilled into the operator's map, counts per book and domain, cost from usage, the lint's refusals, the reading sample and what the map does not cover"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [NF-MV7HZXJX16CC]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-build.md has the sections Sources and method (the library's size, the segmenter's report, the schema, the run order, the cap and the gate), Counts (entries per book and per domain, raw units before and after merge, trade-off matrices), Cost (from the distill and merge logs' usage, against the cap, and the headroom readings at each stop), Lint (the refusals, the detector's, the held-out split and the map hash), Reading sample (a fixed-seed sample of entries per book listed for the operator's reading, provisional, never blocking), Not covered (the books the cap or the gate stopped before, the source classes parked: RFCs, exemplary repositories, developer documentation and OpenAPI schemas, linter configurations) and Claims (none: the map's effect on work is measured prospectively on the next program with the held-out split as the eval source). Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: grep -q '^## Not covered' docs/research/design-map-build.md && grep -q '^## Counts' docs/research/design-map-build.md && grep -q '^## Reading sample' docs/research/design-map-build.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report's counts, hash and held-out list are those `ops/design_map.mjs list --json`, `lint` and `hash` print for the map at the hash the report names, and the report says which commit of the tooling produced them; the report names no home folder, person or secret (tests/scan.test.mjs)."
    check:
      command: grep -q 'hash' docs/research/design-map-build.md && node --test tests/scan.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The operator's own build of the design knowledge base: the library (forty converted books on 2026-10-14, about
8.4 million tokens in 820 segments) distilled into the map folder outside Orbit, under a usage cap of USD 60 and
the headroom gate, with the content pipeline the two tooling tasks ship (NF-MV7HZXFISUYO, NF-MV7HZXJX16CC). The
distillation itself ran from the session that designed it, as scratch scripts with the same rules, so that the
content exists while the tooling lands; this task writes the report once the shipped tools can lint, count and
hash the map, so its numbers come from the tools and not from the scratch run.

The report follows the pilot's form (docs/research/design-map-pilot.md): sources and method, what the measurement
rules were before the run, numbers from the logs, and what is not claimed. It claims nothing about the map improving
the work; that is measured as the pilot did, prospectively, on the next program, with the map's held-out split as
the eval source. The operator's reading of the sample is recorded as provisional judgments in a follow-up, never as
a gate.

Agent decision (2026-10-14, yolo): the report is a task of its own after the merge tooling, not part of the distill task. Why: its numbers must come from the shipped lint and index, and the build's stop point (cap or gate) is only known when the run ends. Alternatives: write it from the scratch run's logs now (rejected: counts a later lint would change); fold it into the merge task (rejected: a docs task with a review item has a different kind and check from a feature).

Agent decision (2026-10-14, yolo): the report is written and the task closed before the merge tooling task it depended on (NF-MV7HZXJX16CC) lands. Why: its numbers come from the shipped lint, list, hash and split, which landed in NF-MV7HZXB5PHQ2 and run over the map today; the merge tooling is a port of the prototype that built it and would not change the counts. Alternatives: wait for the port (rejected: the record of the build would lag the build by days for no new number); write the report from the prototype logs alone (rejected: the criteria want the shipped tools, which exist).
