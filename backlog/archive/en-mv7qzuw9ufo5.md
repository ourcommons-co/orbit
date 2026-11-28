---
id: EN-MV7QZUW9UFO5
title: "render directives reranks to the context budget and places the strongest directives at the start and end of the snippet"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs render directives --domain <d> --max <n> [--budget <chars>] [--query <terms>]` ranks the domain's entries (by the search ranking when `--query` is given, else by a documented static order: stated confidence first, then the number of books citing the entry, then code), cuts to `--max` and then to `--budget` characters (whole directives only, never a truncated one), and lays the snippet out with the first-ranked directive first, the second-ranked last, and the rest in rank order between them, each as `<CODE>: <directive>`. tests/design-map.test.mjs proves the budget cut, the order, and that a query changes the ranking."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the budget, the ranking and the placement, and names the corpus rule behind the placement (AIE-06A-RERANK_FOR_CONTEXT_FIT: rerank to the budget, mind order, models attend best to the ends)."
    check:
      command: grep -q -- '--budget' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

`render directives` (NF-MV7HZXB5PHQ2) prints the top n directives of a domain for a system-prompt snippet. The
corpus adds two things: rerank retrieved candidates to fit the context or token budget, and mind the order, since
models attend best to the start and the end (AIE-06A-RERANK_FOR_CONTEXT_FIT). A snippet for a small context
should therefore be cut by characters, not only by count, and should put its strongest two directives at the ends.

Agent decision (2026-10-14, yolo): the static order is stated confidence, then citing-book count, then code. Why: a directive several books state is the safest to put first when no query is known. Alternatives: alphabetical (rejected: arbitrary); the merge's cluster size (rejected: equals citing-book count in effect, and is not in the index).

Agent decision (2026-10-14, yolo): retain a ranked prefix after the count cap, counting Unicode code points and every output newline in the budget. Why: the actual snippet fits the stated character limit and preserves the strongest retained directives. Alternatives: skip long directives to pack weaker ones (rejected: loses the ranked-prefix contract); count only directive prose (rejected: codes and separators can overflow the context budget).
Agent decision (2026-10-14, yolo): query snippets use map-wide BM25 statistics and filter the requested domain before applying max. Why: query ranking agrees with search and other domains cannot consume the requested slots. Alternatives: rebuild BM25 on the selected domain alone (rejected: changes scores relative to search); take search's default top twenty before domain filtering (rejected: can discard every relevant domain match).
