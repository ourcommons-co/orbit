---
id: RS-MUY1K0YUEZVZ
title: "Establish fixtures and baselines for Jev-assisted prior-work retrieval"
type: RS
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: ["RS-MUW7E1HTO828","T-MUV5TS985YMO"]
blocked_reason: null
created: 2026-10-07
summary: "Define and freeze a source-grounded evaluation of prior-work discovery before BRAINSTORM and MINT. Compare existing agent search, lexical retrieval and Jev-assisted reranking without changing normal workflows."
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Create tests/fixtures/jev/retrieval.json and a corpus manifest with a frozen repository revision, stable task/document/section IDs, source spans and hashes. Include at least 60 queries, split by query family into at least 20 development and 40 held-out cases, with same-topic-but-distinct tasks, archived prior decisions, contradictions, no-match cases, missing facts and adversarial text. Include representative genuine backlog-derived queries; label synthetic cases separately. Exclude the originating task as a trivial self-match and document any historical versus current-snapshot interpretation. Gold relevance and overlap labels include source-grounded rationales, and are reviewed independently of the system being evaluated; disagreements remain explicit. A fixture validator rejects missing sources, changed hashes, duplicate IDs, split leakage and inconsistent labels. Use generic/sanitized fixtures compatible with tests/scan.test.mjs, never home paths or private session dumps."
    check:
      command: "node --test tests/jev-fixtures.test.mjs tests/scan.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Write docs/research/jev-evaluation.md with Baseline, Dataset, Metrics, Decision rule, Budget and Sources sections. Trace the repeated search requirement to ops/backlog_mint_brief.mjs and ops/brainstorm_brief.mjs; record corpus size and what remains unknown about actual search frequency and spend. Define identical research outputs for all comparison arms: related task IDs, source spans, conflicting prior decisions and unresolved questions. Separate unavailable telemetry from zero cost. This task prepares the comparison; it runs no paid inference."
    check:
      command: "test -f docs/research/jev-evaluation.md && node --test tests/jev-fixtures.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "Before running Jev, freeze development/test assignments, independent label review provenance, candidate limits and decision rules in the report and manifest. Measure candidate recall separately from ranking, top-k evidence recall, missed contradictions, false duplicate suggestions, downstream evidence correctness, corrective reads, context tokens, tool calls, p50/p95 latency and complete cost. Predeclare an exploratory target of at least 95% gold evidence recall in the shortlist, zero observed misses of labelled critical contrary decisions, no added material downstream errors, and at least 25% less downstream reading input or 25% lower complete monetary cost. Report uncertainty and inconclusive outcomes; these small-sample targets never prove rare-error safety. Separate cash spend, cached-token cost and subscription usage. Document a no-build result if workload value cannot be demonstrated."
    check:
      command: "node --test tests/jev-fixtures.test.mjs && rg -n 'Decision rule|Budget|Sources' docs/research/jev-evaluation.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Record the two following evaluation limits for future live runs: retrieval study at most USD 5 across all paid providers and 2,000 total requests; citation probe at most USD 2 and 300 total requests. These are ceilings, not targets. Retries and downstream comparisons count. Unknown prices prevent live execution; no new accounts, purchases, plan upgrades or private-data export. Use existing authorized credentials only and retain offline replay as the default. If data/access is missing, state exactly what remains unmeasured rather than inventing observations."
    check:
      command: "rg -n '2,000|300|USD 5|USD 2|unmeasured' docs/research/jev-evaluation.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full suite passes after npm ci in the implementation worktree. Fixture preparation does not install or update Orbit."
    check:
      command: "npm test"
      expected_exit: 0
---

BRAINSTORM and MINT already require agents to look for same or adjacent work, including archived tasks. This is a concrete recurring semantic-reading step where TypeSafe's reranking and entity-alignment recipes may help. The first question is whether less agent reading can preserve the relevant evidence; model labels alone are not success. Build a bounded evaluation dataset and contract before a live comparison or workflow integration.

Primary reading: https://docs.typesafe.ai/cookbooks/rerank_typesafe ; https://docs.typesafe.ai/cookbooks/entity_alignment ; https://docs.typesafe.ai/cookbooks/classifying_rag_passages ; https://docs.typesafe.ai/cookbooks/semantic_find ; https://www.entagl.com/blog/typesafe-jev-benchmark-ai-decision-models . Cookbook results often use Jev 1.12 and small selected examples; they do not establish Orbit performance. Read docs/research/program-caching.md:164 for the existing code-first and authority boundaries, and docs/research/shared-memory.md before considering any memory scope.

The named fixture, test and report paths are deliverables to create, not claims that they already exist. Keep the corpus small and inspectable; no vector database, memory migration, global filesystem crawl or benchmark framework. Related but not prerequisites: EN-MUW7DO14XE9G (usage measurement), RS-MUXPZF58WVB2 (memory decision), T-MUV5TF88XFS5 (task templates).

Newly landed adjacent research: RS-MUY1I3NC2TOF defines delivery-wide evaluation, RS-MUY1I3VASYM1 studies prefix stability, and RS-MUY1I3Z7S8JQ studies bounded factual-model routing. Reuse compatible metric definitions and available evidence from them, but do not duplicate their reports or block this narrow retrieval fixture set on delivery-run telemetry. This task supplies Jev-specific retrieval cases; it does not replace their broader research.

## Implementation decisions

Agent decision (2026-10-08, yolo): freeze a retrospective repository-only corpus at 75a9bb4b1d39573cb40e43162bf8f4c87f1eeb8f, with 60 queries in 12 whole families (20 development, 40 held-out), 25 repository excerpts and one synthetic adversarial document. Why: bounded, source-verifiable cases can establish the contract without private sessions, paid inference or a retrieval service. Alternatives: chronological reconstruction or a larger live corpus, both requiring additional evidence and scope.

Agent decision (2026-10-08, yolo): retain canonical evidence labels, explicit hard negatives, unjudged alternative passages and one unresolved overlap ambiguity; disclose that the source-only review is independent of evaluated-system outputs but performed by the fixture author. Why: neither missing annotations nor ambiguous scope should manufacture a negative or a reviewer consensus. Alternatives: force binary labels or claim independent-annotator agreement without evidence.

Agent decision (2026-10-08, yolo): prepare current-agent, lexical and Jev-assisted comparison contracts without executing them or integrating Jev. Why: actual search frequency, complete spend and downstream benefit are unmeasured; the existing delivery report and available adjacent task requirements can be reused without waiting on delivery telemetry. Alternatives: pay for a live pilot now or block this fixture preparation on reports absent from the frozen checkout.

Validation (2026-10-08): every AC check passed. AC1: 15 fixture/privacy tests; AC2 and AC3: 13 fixture tests plus the report/heading checks; AC4: both budget and unmeasured-evidence checks. After npm ci, npm test passed all 1,134 tests with no failures or skips. The first full pass found a directory link unsupported by the existing documentation checker; the report reference was corrected, targeted checks passed, and the complete suite was rerun successfully. All 25 repository excerpts match their frozen Git sources. No paid inference or installed-copy lifecycle command was run.

Agent decision (2026-10-08, yolo): merge current main into the implementation branch after the prefix report landed and archived its task, update that reference, and reuse its first-request/aggregate, session-tail and TTL accounting guidance without changing the frozen corpus. Why: the report should consume newly available adjacent evidence while fixture hashes and gold remain reproducible. Alternatives: refreeze cases on a moving revision or keep a stale documentation link.
