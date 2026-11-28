---
id: NF-MV8S9J43MM98
title: "Project-history intake for the project map: decisions, incidents, findings, conventions and gotchas distilled from a project's own tasks, pull requests, research and memory"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [EN-MV8S57DIMHFW]
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map segment|distill --class project <repo>` reads a project's own history as sources: archived backlog task files (body, criteria, agent decisions, root-cause sections), merged pull request bodies fetched once into a sources folder with their numbers and merge commits, docs/research reports, and memory topic files. Each segment records its kind of source and its stable identity (task ID, PR number, path at commit). Tests build sources from a fixture repository and a recorded PR list without network access."
    check:
      command: node --test tests/design-map-project.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Distilled units use the kinds `decision` (choice, why, rejected alternatives), `incident` (symptom, cause, fix, guard), `finding` (measured result with denominator and date), `convention` (a rule the repository enforces) and `gotcha` (a trap and its workaround); every unit cites a task ID, a PR number or a repository path at a commit, and lint checks the citation exists in the source set. Lint also refuses a unit naming a home folder, a denylisted name or a secret (the tests/scan.test.mjs patterns). Tests cover each kind's required fields and each refusal, with a stub provider."
    check:
      command: node --test tests/design-map-project.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the project class: sources, unit kinds, citations, the generality checks and where the built map lives (outside the repository, configured per project); docs/research/project-knowledge-map.md is linked from it."
    check:
      command: "grep -q 'class project' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

First build step of the project knowledge map (docs/research/project-knowledge-map.md): distil the history a model cannot have into entries the existing tooling can lint, embed, search and serve. The design-map study found general design knowledge adds nothing for a frontier model; a project's own decisions, incidents and conventions are exactly what it cannot know. Orbit's own history is the first corpus: 212 archived tasks (149 with agent decisions, 60 bugfixes), 340 merged pull requests, 29 research reports and the memory topics.

Reuse the distill pipeline's provider isolation, usage gate, records and repair turn, and the merge's set-aside of refused units (EN-MV8S57DIMHFW). Build Orbit's own project map as the acceptance run and record its size, cost and refused units in the task body.

Agent decision (2026-10-15, yolo): five unit kinds with source citations, rather than free-text summaries. Why: kinds give search and the faithfulness audit something checkable, and citations let an agent open the source. Alternatives: index raw task and PR text directly (rejected: long, repetitive and unranked; retrieval would return whole documents); a single 'lesson' kind (rejected: decisions, incidents and conventions answer different questions).


Agent decision (2026-10-23, yolo): snapshot committed history into an immutable external source set and publish project units as singletons. Why: citations remain reproducible, and merge cannot blend different decisions or incidents. Alternatives: read working files on every run (rejected: citations could point at uncommitted or changed text); use the book merge prompt (rejected: it does not preserve the five project kinds and their structured evidence).

Agent decision (2026-10-23, yolo): use Haiku for the acceptance corpus after a four-source Sonnet pilot, preserving the pilot's recorded provenance and a USD 60 cumulative cap. Why: the corpus now has 1,037 segments and the pilot cost USD 0.4742222 for 22 units, making full Sonnet extraction an uncertain fit within the existing cap. Alternatives: Sonnet for every source (rejected: projected cost exceeds the default cap on this pilot); deterministic keyword summaries (rejected: they cannot reliably distil causes, alternatives and measured findings).

## Implementation and verification record

- Committed source snapshots, per-kind details, source-set membership and shared generality checks are implemented. Project publication reuses repair, provider isolation, cost records and refused-unit set-aside.
- Local criteria: AC1 and AC2 passed all 37 project tests; AC3 documentation check passed. Initial regression: 187 design-map/scanner tests passed. Project fixture coverage includes offline PR reuse, committed content, all five kinds, each required field, repair preservation, source forgery, private values, missing source sets, memory repositories and isolated CLI execution.
- Acceptance build completed outside the repository in `~/orbit-project-map-intake-20261023`; its corpus, cost and refusal records are below.

- Fresh review found and reproduced three issues: repository-unbound PR caches, output inside another checkout of the source repository, and relative memory paths checked from the wrong directory. Fixed each with a failing-then-passing regression; later-created worktrees and pipeline progress records are also excluded from repository destinations. Review concerns about semantic faithfulness, stronger authentication of local snapshots, incremental refresh and broader secret patterns remain outside this intake's explicit scope; provenance and existing scan parity are enforced here. No minor findings were deferred.
- The first affected-test run passed 306/307. Its only failure was the operator documentation test still reading scanner definitions from the test file; it now reads the shared runtime module. The corrected affected-test run passed all 315 tests, including retrieval of structured project details.
- Staging the new scanner exposed a missing documentation-test selector in the supplemental coverage map. Added that mapping so scanner changes select both the scanner tests and the documentation claims that read it. The expanded inventory test also required the two reviewed modules to be recorded in `docs/REVIEW.md`; their review and test coverage are now recorded there. The final affected-test result is recorded in the PR body.
- Lesson: none. The discovered invariants are covered by tests and the stable behavior is documented.


## Acceptance run (2026-10-23)

- Corpus at commit `140c898c48f1b492a6b922cc19cca3a083195808`: 1,028 source records (371 archived tasks, 586 merged PRs, 54 research reports, 17 memory topics), split into 1,037 segments. All segments completed; 25 returned no units. Two failed extractions completed on one retry; their original records remain under `failed-attempts/pass-1/`.
- Size: 6,063 extracted units, 6,053 published entries, 22,762,433 bytes of entry Markdown (21.71 MiB). Published kinds: 1,796 decisions, 504 incidents, 589 findings, 1,862 conventions and 1,302 gotchas. Map hash: `2d06589ef85e363f8712240e04da90f98d97f46caa5c65766bc81eab4c8b26ff`.
- Reported provider usage: USD 9.61890577 for extraction including repairs and retries; USD 0 for merge. Four source records used the Sonnet pilot, 1,033 used Haiku. This is provider-reported usage, not an invoice amount; the cumulative cap was USD 60.
- Refused extraction units: 82 after repair and retries. Seventy hit the quotation gate and sixteen lacked required kind details; four hit both. Their codes, candidate text and reasons remain in `raw/*/*.json` and the consolidated `acceptance.json` outside the repository.
- Refused publication units: 10, all exceeding the 40-word directive limit. `merge-refused.json` records them; the other units published successfully. These remain set aside with their reasons:
  - `PH1A57F4CB59891045B5A5-S1-LAND_REPAIR_WITH_TASK_OPEN`
  - `PH5CAE5DCF8636C4000CE9-S1-HEALTH_LINE_ATTRIBUTION_RULE`
  - `PH5E073B2E11E5C0E1CBD8-S1-MINT_UNIT_FROM_RUN_LOG`
  - `PH6310B49F82D845520D20-S1-GONE_REGISTRATION_ANCHOR`
  - `PH87AB293663A99223A2A2-S1-SIDE_SESSION_OVER_SESSION_START_ROUTING`
  - `PH9A952AF0AD6232BD9238-S1-INBOX_ADD_REFUSAL_RULES`
  - `PHA80248B8956BE14DA667-S1-OWN_OPEN_PR_HIDDEN_RETRY_TRAP`
  - `PHC00F1F1050F4B9C68674-S1-LOGGED_HOLDS_ON_WAITING_LINE`
  - `PHCB5389F89A4D2B2BE90F-S1-QUALIFY_FIVE_MINUTE_GATE`
  - `PHD36D7F61B82221D4AE5E-S1-MEMBER_WATCH_THIRTY_SECOND_POLL`
- The source catalog, source bytes, extraction and merge records, map and validation artifact all live under `~/orbit-project-map-intake-20261023`. Semantic faithfulness and retrieval-value evaluation remain later project-map work; this intake validates structure, source membership, quotations and generality.

- Final validation: lint passed for all 6,053 entries; E5-base-v2 embedding produced 768-dimensional vectors (18,594,816 bytes) in 258.39 seconds. Lexical and hybrid CLI retrieval passed, with no hybrid fallback; MCP search and get passed using the standalone service's lexical fallback without a confined runtime manifest. `acceptance.json` records the hashes, counts, reported usage, refusals and checks. AC4 remains pending the final PR head's required `ci-ok`.
