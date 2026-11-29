---
id: NF-MVX0V9MXZ89H
title: Take the CI/CD and testing library into the shared design map
type: CH
status: WONTFIX
owner: operator
stream: needs_operator
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "The intake follows the current build path: the intake record docs/research/design-map-intake-cicd.md links docs/DESIGN-MAP.md and docs/research/design-map-build-batch4.md and names the main commit it read them at. The record names each command it ran by the form docs/DESIGN-MAP.md gives at that commit."
    check:
      command: "f=docs/research/design-map-intake-cicd.md; test -f $f && grep -q 'DESIGN-MAP.md' $f && grep -q 'design-map-build-batch4.md' $f && grep -qE '\\b[0-9a-f]{8,40}\\b' $f"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Review item: the record's '## Sources' table has one row for each of the ten sources in the operator's library (listed in the body), each with its title, format, slug, citation code, group (delivery, testing, agents or platform) and outcome: included, or excluded with the reason (for example a duplicate of an entry set already in the map, or a format the build cannot convert). The check proves each source has a row; the substance of each row is reviewed in the pull request."
    check:
      command: "f=docs/research/design-map-intake-cicd.md; grep -q '^## Sources' $f && for t in 'Continuous Delivery' 'Modern Software Engineering' 'Systematic Mapping Study' 'AI-Driven DevOps Automation' 'AI-Powered Code Optimization' 'ReAct' 'Reflexion' 'more cost efficient' 'GitHub Enterprise Cloud' 'ci-cd-collection'; do grep -q \"$t\" $f || exit 1; done"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "The served design map holds entries from the included sources, merged into the shared map (not a separate corpus) through the documented segment, distill, assemble, repair and swap steps, run on the map's one writing machine: at least the two Farley books, slugs continuous-delivery and modern-software-engineering, are cited by served entries, and `orbit design-map lint` passes on the served map. The record gives the entry count per source and per domain (testing-and-verification and process-and-delivery are expected to take most), the build's cost, and the map hash before and after. The check leaves out `orbit design-map lint` because it takes about 16 seconds on the 17,000-entry map, longer than `lint --run-checks` allows; the pull request quotes the lint result."
    check:
      command: "for s in continuous-delivery modern-software-engineering; do grep -rlqE \"book: $s$\" ~/orbit-design-map-live/entries || exit 1; done"
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "docs/README.md indexes the record next to the batch-4 intake record, and docs/DESIGN-MAP.md's paragraph on what ~/orbit-design-map-live assembles names this intake by its record. Neither the record nor the docs name a private source path, a home folder or a book excerpt longer than the map's quotation limit (tests/scan.test.mjs)."
    check:
      command: "grep -q 'design-map-intake-cicd.md' docs/README.md && grep -q 'design-map-intake-cicd.md' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; the final PR head's required ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
route: { class: ops, detail: "access: the library sits on the reading laptop and the design map builds only on its writing machine; moving the sources there and building needs the operator. Swept by DO-MWXJLF7QVFTQ." }
spec:
  inputs:
    - { kind: doc, ref: docs/DESIGN-MAP.md }
    - { kind: doc, ref: docs/research/design-map-build-batch4.md }
    - { kind: path, ref: ops/design_map_segment.mjs }
  outputs:
    - { kind: doc, ref: docs/research/design-map-intake-cicd.md, ac: [AC1, AC2] }
    - { kind: interface, ref: "the served design map's entries that cite the included sources", ac: [AC3] }
    - { kind: doc, ref: docs/README.md, ac: [AC4] }
  effects:
    writes: [docs/research/design-map-intake-cicd.md, docs/README.md, docs/DESIGN-MAP.md, ops/design_map_segment.mjs, tests/design-map.test.mjs]
  capabilities:
    required: [design-map, node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted, with three things out of date. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added and one
check corrected.

- **The library has grown.** It now holds 13 sources; three were added on 2026-11-26 and are not in the list
  below. Whether they are included is the operator's decision, and AC2 needs a row for each one that is.
- **A cited test file does not exist** (tests/design-map-segment.test.mjs); the segmenter's tests are in
  tests/design-map.test.mjs.
- **docs/README.md does not index the batch-4 record**, so "next to the batch-4 record" in AC4 has no anchor; link
  the new record wherever the design-map records are listed.

AC3 had a false positive: it matched a source's name as a word boundary, so `modern-software-engineering` already
matched the 129 entries of a different, longer-named source and the check could pass with nothing done. It now
matches the whole line. All four checks fail today.

**The operator's step:** decide the source list, copy the library to the map's one writing machine
(docs/DESIGN-MAP.md, "Keep one writing machine"; this machine is the reading laptop), and authorise the build's
spend (the last batch cost about USD 50). An agent can register the codes and tests first, then run the build
steps and write the record. It spends allowance and swaps the shared map, hence `consequence: high`. Points: 3 is
low if the list grows to 13.

The operator has collected a library of articles, papers and books on CI/CD, DevOps and testing. Agents should be able to
consult it through the design map the way they consult the books already there. This task takes them in through
the current build path: segment, distill, assemble, repair and swap (docs/DESIGN-MAP.md), with
docs/research/design-map-build-batch4.md as the model. It no longer waits for the design-map-depth study or a plan
from it; the decisions below say why. If that study resumes, these sources may need rebuilding.

The library sits in an operator-local folder named `orbit-optimising-CICD-materials` on the reading laptop. The design
map is built only on its one writing machine (docs/DESIGN-MAP.md, "Keep one writing machine"), so the first step is to
get these files into the private source library on that machine, where the build can read them. The files are
copyrighted and never enter this repository; only the intake record does, with titles, formats and counts.

The ten sources:

| Title | Format | Proposed slug | Group |
| --- | --- | --- | --- |
| Continuous Delivery: Reliable Software Releases (Humble, Farley) | EPUB | continuous-delivery | delivery |
| Modern Software Engineering (Farley) | EPUB | modern-software-engineering | delivery |
| CI/CD Pipeline Optimization Using AI: A Systematic Mapping Study (Oct 2025) | PDF | cicd-ai-systematic-mapping | delivery |
| AI-Driven DevOps Automation for CI/CD Pipeline Optimization (Aug 2024) | PDF | ai-driven-devops-automation | delivery |
| AI-Powered Code Optimization in Continuous Integration (Sanchez, Willie, 2024) | PDF | ai-code-optimization-ci | testing |
| ReAct (paper) | PDF | react-paper | agents |
| Reflexion (paper) | PDF | reflexion-paper | agents |
| How we make AI coding more cost efficient without sacrificing task quality (The GitHub Blog) | PDF | github-ai-coding-cost | platform |
| GitHub.com Help Documentation (GitHub Enterprise Cloud Docs), saved page | HTML | github-enterprise-cloud-docs | platform |
| ci-cd-collection (a curated list: README and five diagrams) | Markdown and PNG | ci-cd-collection | delivery |

The slugs are proposals. The citation codes are the implementer's to register, unique against the segmenter's table
(ops/design_map_segment.mjs; MSEC already belongs to modern-software-engineering-with-codex). The map already holds
ReAct- and Reflexion-style entries from other books (for example
DAI-06A-REACT_PROGRESS_AND_ESCALATION and BAAA-07A-REFLECTION_PROMPT_STRUCTURE). The original papers still go in,
and the build's duplicate handling decides what survives. The record says what it dropped. The ci-cd-collection's
diagrams carry no text the intake can cite: the record says whether they were described or left out.

Operator decision (2026-11-01): mint the corpus intake and the Entire investigation as two tasks; this one is the intake, T-MVX1DOVHF083 is Entire.
Operator decision (2026-11-01): merge the material into the shared design map, not a separate CI/CD corpus.
Operator decision (2026-11-01): the uplift has not landed (a backlog of pull requests); its plan will appear at docs/research/design-map-depth/plan.md, and the intake follows it.
Operator decision (2026-11-03): keep BLOCKED and track S1: T-MVVZKNIS2F01 is on the backlog (IN_REVIEW), so it goes in depends_on as the 2026-11-01 agent decision planned; the hold stays on the plan file at docs/research/design-map-depth/plan.md, which does not exist yet and no task yet produces.
Operator decision (2026-11-04): take T-MVVZKNIS2F01 out of depends_on, because its layer has been on main since #1010, and reopen this task's hold on the plan file.
Operator decision (2026-11-04): use today's build path now rather than wait for the parked design-map-depth study: back to TODO, no plan-file requirement, follow docs/DESIGN-MAP.md and the batch-4 intake record, accepting that these sources may need rebuilding if the study resumes. This replaces the earlier decisions to wait for the uplift and its plan.

Agent decision (2026-11-01, yolo): hold this task BLOCKED on the uplift's canonical source layer (T-MVVZKNIS2F01) and its plan, with the plan file required by AC1; depends_on stays empty only because T-MVVZKNIS2F01 is not on main yet (lint refuses an unknown ID), so whoever unblocks this adds it to depends_on once it lands. Why: S1 decides how a source is converted and indexed, and the plan, still unwritten, decides how sources enter the served map. Alternatives: depend on the whole S1–S6 study chain (rejected: S2–S5 are a pilot and its verdict, not the intake path, and waiting on them could hold this back for weeks with no format reason); stage conversions now in today's format (rejected: that is the wrong-format landing the operator wants to avoid).

Agent decision (2026-11-01, yolo): kind docs, type CH. Why: the Orbit-side change is an intake record and doc lines; the map content lands in the private map repository. If the build path needs an Orbit code change (for example registering codes in ops/design_map_segment.mjs), add a test for it in tests/design-map-segment.test.mjs and keep it in this pull request. Alternatives: kind feature (rejected: no Orbit behaviour is wanted, only content and its record); type NF as minted (rejected: the design map already exists and this feeds it, it builds nothing new).

Related: docs/research/design-map-build-batch4.md is the shape of the last intake record. T-MVVZKNVN7XX4 to T-MVVZKOB7KTH7 are the rest of the depth study. CH-MV9F0FMXJBYP (self-hosted runner) is the CI-cost task these sources bear on most.

Tests that prove it: the AC checks above. tests/scan.test.mjs keeps private paths and excerpts out of the record. tests/operator-docs.test.mjs covers the docs index entry.

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): operator, routed ops so an unattended grant does not launch it. Evidence: the library is on the reading laptop and the map builds only on its writing machine (docs/DESIGN-MAP.md, 'Keep one writing machine'); moving the sources and building there needs the operator.
