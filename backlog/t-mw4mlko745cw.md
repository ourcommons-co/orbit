---
id: T-MW4MLKO745CW
title: "Knowledge packs: per-workflow rule files with Pinned and Guidance sections, id-ed bullets and a size lint"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "packs/<workflow>.md exist for land and implement-<kind> (one per templates/kinds kind); every rule is a bullet with an R-id; each pack has ## Pinned and ## Guidance and stays under 12,000 bytes; a lint (backlog lint or its own test) fails a duplicate id, a missing section or an oversize pack, and checks that each Pinned bullet is byte-equal to its source line when it names one."
    check:
      command: test -f tests/packs.test.mjs && node --test tests/packs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/TEMPLATES.md (or a new docs/PACKS.md linked from the index) documents packs.
    check:
      command: grep -rq 'packs/' docs/TEMPLATES.md docs/PACKS.md 2>/dev/null
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.885352, session: 9dfafa33-939e-46da-90af-92d7b42c788e, usage: { input: 28, cache_creation: 112560, cache_read: 1271599, output: 36522 }, context_pct: 12.8 }
---

**Why.** Placement beats size: Claude Code compaction kept 53% of constraints after one round and 10% after five
(Compaction Cliff); the same rules in CLAUDE.md or re-injected from a store survived 63/63 (mem0's replication). One big
base document was the worst variant in SkillGLoW (negative in 4/12). §2 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Move, do not rewrite: `packs/land.md` takes the brief's "How to finish" prose (`ops/task_brief.mjs`) and
DRAIN-NOTE's merge rules as Pinned bullets; `packs/implement-<kind>.md` take each kind template's rules. Ids let
Einstein (EN-2) count and replace bullets by id instead of appending. Delivery is the next task. The brief keeps its own copy of the moved prose until T-MW63KVBA41KD's trigger holds (Operator decision, 2026-11-07, decision 3).

## Agent decisions

Agent decision (2026-11-08, yolo): land's bullets from the brief keep its `${rules}`, `${base}`, `${task.mark_with}` and `${task.close_with}` as written, and T-MW4MLKS2QLZX resolves them if it delivers land. Why: the moved text stays byte-equal to its source line, so the lint can catch drift. Alternatives: reword them with generic nouns and name no source (rejected: a rewrite the lint cannot check); fill them with this repository's values (rejected: the pack would stop being general and could not equal its source).

Agent decision (2026-11-08, yolo): the bugfix design-map and sibling-search steps go in Guidance, keeping every implement pack's Pinned at or under 1.5 KB. Why: T-MW4MLKS2QLZX injects Pinned verbatim at up to 1.5 KB, and the brief carries its own design-map section. Alternatives: pin all eight steps (rejected: over 2 KB, past the delivery cap); shorten the steps (rejected: Pinned is moved, not rewritten).

Agent decision (2026-11-08, yolo): a source is named by path with no line number, and a wrapped Markdown item counts as one line, joined with one space. Why: a line number would fail the lint on every unrelated edit to a busy file such as ops/task_brief.mjs, and one line per rule lets Einstein replace by id. Alternatives: name a line range (rejected: breaks on any unrelated edit above it); keep the source's wrapping in the pack (rejected: a rule would span lines, complicating count and replace by id).
