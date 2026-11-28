---
id: T-MV8A7KLIXIKK
title: Adjudicate the paired design-map audit's residual severe findings and changed-text declines
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [RS-MV85NF5KKJWY]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/design-map-paired-adjudication.md records a source-backed disposition for all four repaired severe entries and all five changed-text decline candidates from the paired audit. A fresh reviewer reads each cited window and distinguishes repair damage, pre-existing source gaps and grader disagreement. Substance is reviewed in the pull request; the heading check proves presence only."
    check:
      command: test -f docs/research/design-map-faithfulness/paired-results.json && grep -q '^## Dispositions' docs/research/design-map-paired-adjudication.md
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Review item: the adjudication records explicit external map and source inputs, their hashes, and per-citation judgments for the nine entry codes. Account for any later repair changes before recommending edits. Preserve the paired audit's frozen snapshots and grades; commit only derived evidence. Tests pin disposition coverage to paired-results.json and paired-repaired-grades.json."
    check:
      command: grep -q '^## Verification' docs/research/design-map-paired-adjudication.md && node --test tests/design-map-faithfulness.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, including tests/scan.test.mjs and tests/operator-docs.test.mjs.
    check:
      command: npm test
      expected_exit: 0
---

The paired audit met its keep rule, but four severe grades remain in the repaired snapshot and five changed-text entries have a component or individual-citation decline. These are candidates for adjudication, not proof that the repair caused damage: different masked graders assessed the two versions. The three weakest-overall declines were all on unchanged text and are already reported as disagreement.

Severe entries: BRAS-S021-RETURN_SIMPLE_JSON_STRUCTURES, JCAP-S008-FORKJOIN_FORK_AND_JOIN, AALM-S028-MCP_TOOL_FAIL_LOUDLY_STRUCTURED, FDSD-02B-SERVER_TEMPLATING_IMMUTABLE_IMAGES.

Changed-text decline candidates: MDD-03-PLATFORM_API_NORMALIZATION, AALM-S002-GRAPH_DB_FOR_RELATIONSHIPS, SDI-12-RAFT_REPLICATE_EVENT_LOG, ADP-10-MCP_TRANSPORT_SELECTION, LLMF-03C-TEMPORAL_SPLITS_AND_DECISION_TIME_ADMISS.

Use docs/research/design-map-faithfulness/paired-results.json and paired-repaired-grades.json as the machine-readable inventory, and the two paired sample files for frozen wording and source hashes. The external repair was ongoing when the audit froze; establish whether a finding still applies before any follow-up repair. Do not overwrite or regrade the audit artifacts to make the results improve.

Tests that prove it: pair each report claim with exact disposition coverage derived from the committed severe and changed-text-decline lists; verify source coordinates, hashes and judgment aggregation; retain paired audit tests; run tests/operator-docs.test.mjs, tests/operator-help.test.mjs and npm test. Extend operator-facing help pins only if such instructions change.

Agent decision (2026-10-15, yolo): mint one adjudication task for residual severe grades and changed-text decline candidates. Why: the findings need source review while preserving the frozen measurement and acknowledging grader variation. Alternatives: repair them during the audit (rejected: exceeds the measurement scope and contaminates its evidence); treat every lower grade as proven repair damage (rejected: independent graders can disagree, including on unchanged text).
