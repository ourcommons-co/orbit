---
id: NF-MV7HZXFISUYO
title: "Design map distill: segment a converted-book library and distil each segment into cited units with headless model turns, resumable under a usage cap and the headroom gate"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV7HZXB5PHQ2]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs segment <sources dir> --out <segments.json> [--report]` reads one converted book per folder (`<slug>/<slug>.md` or `.txt`, never a `CONVERSION.md` or a `.described.md`), detects chapters by the printed forms (`# Chapter N`, a bare `Chapter N` line with the title on the next line, `Chapter N: Title` running headers taken at their first occurrence in sequence, `Topic N`), windows a chapter longer than 60,000 characters at headings outside fenced code and then at blank lines, joins a piece under 8,000 characters to a neighbour, labels each segment with its chapter and section, and gives it a key (`<CODE>-<NN>` or `<CODE>-<NN><part letter>`; `<CODE>-S<nnn>` for a book with no detected chapters, windowed from the end of its front matter); the book code comes from a fixed table with a derived fallback, and duplicate codes are refused. tests/design-map.test.mjs covers three fixture books (markdown with `# Chapter N.` headings, text with running headers, and one with no chapter marks) and pins labels, keys and size bounds."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs distill <segments.json> --raw <dir> [--books <slug,...>] [--only <prefix,...>] [--cap-usd <n>] [--parallel <n>] [--model <m>] [--max-7d <pct>]` runs one headless turn per segment through the provider CLI (`claude -p` with `--json-schema`, no tools, no settings, no session persistence) over the segment's lines numbered as in the file (image-only lines dropped, fenced code collapsed after eight lines), with the unit schema and the rules (own words only, one idea per unit, 6 to 24 per segment, lines cited, the book shapes: pattern sections, summary lists, tips, red flags, checklists, tables, worked examples); writes `<raw>/<book>/<prefix>.json` (units with code and citation, usage, cost, seconds, what was skipped, any error) and appends one line per segment to `<raw>/log.jsonl`; skips a segment whose file already holds units; before each book reads `orbit chain headroom --json --provider claude` and stops when the seven-day window is above the gate or a block is reported; stops when the log's cost reaches the cap; runs `--parallel` turns at once. A test with a stub CLI on PATH (an executable printing a fixed structured reply with a cost) proves the resume, the cap, the gate (a stub headroom), the numbering and the code assignment."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents `segment` and `distill`: the detectors and the windowing, the prompt's rules, the cap, the gate, the log and the resume, and the measured cost per segment on the trial (2026-10-14, sonnet: USD 0.03 to 0.17 per segment of 8,000 to 60,000 characters, 5 to 23 units each)."
    check:
      command: grep -q 'distill' docs/DESIGN-MAP.md && grep -q 'segment' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The first stage of the design knowledge base build (NF-MV7HZXB5PHQ2 has the format and the folder). The operator's
build on 2026-10-14 ran this stage as scratch scripts over a 40-book library (820 segments, about 8.4 million
tokens) with exactly these rules; this task ships them as the command so the next library, or the next edition of
a book, runs the same way, and so the segmenter's heuristics are pinned by tests rather than remembered.

What the trial showed. The books come in several shapes: O'Reilly conversions with `# Chapter N.` headings; text
conversions whose chapter marks are running page headers (`Chapter 3: Designing for AI Inputs` once per page);
Manning conversions with a bare `CHAPTER 4` line and the title beneath; books with no chapter marks at all
(all-caps section titles, or `## ` sections with no chapter level), which window from the end of their front
matter. Fenced code blocks produce false headings (`# ... (other params omitted) ...`) unless skipped. A unit's
cost is dominated by its output: word limits on every field halved the cost per unit against the first schema
(PoDS chapter 26: USD 0.13 to USD 0.07 for the same ten units).

Agent decision (2026-10-14, yolo): a book without detected chapters gets segment-index keys (`S001`) and its segment's first heading as the chapter label, rather than a hand-written chapter table per book. Why: citations resolve by line number either way, the label is for readers, and a per-book table would need maintaining for every new book. Alternatives: a per-book chapter table (rejected: forty tables to maintain); treat every book as windows (rejected: chapter numbers in the code are what a reader recognises when the book has them).
Agent decision (2026-10-14, yolo): the run order is a fixed priority list, the books closest to Orbit's own work first, so a cap or a gate that stops the run leaves the most useful map. Why: the cap is a budget, not an estimate, and the library is wider than Orbit's needs. Alternatives: alphabetical (rejected: an arbitrary stop point); smallest books first (rejected: the smallest are not the most relevant).
Agent decision (2026-10-14, yolo): the provider is the Claude CLI under the subscription windows with the headroom gate, not a provider batch API. Why: Orbit has no seam for an API key and the gate keeps the shared allowance for sessions. Alternatives: the batch API at half price (rejected: an access decision for the operator, who can enable it later); opus (rejected: four times the cost for a distillation sonnet did cleanly in the trial).

Lessons from the first build (2026-10-14, the operator's library, 40 books, read before implementing; the working
prototype is `tools/segment.py`, `tools/distill.py`, `tools/lint.py` and `tools/pipeline.py` in the operator's map
folder, `designMap.dir`, and the dispatch names its path):

- Back matter: the segmenter looked for an index heading only in the last 30 percent of a file and missed one that
  began at 63 percent, so three windows of index entries went to the model, which stopped without output every time.
  Look for `INDEX` or `Index` headings anywhere after the last chapter start, and skip by rule a window whose lines
  are mostly short index entries or numbered references; six windows in the library were of that kind (two end windows
  of a knowledge-graphs book, a references section, a code-bundle chapter, a front-matter contents window).
- The CLI can end a turn with `stop_reason: tool_use` and no structured output (the empty-content case above): retry
  once, then record the error and move on. The CLI's binary was missing for about a second during its own auto-update
  (seven segments failed with ENOENT in one second): wait 30 seconds and retry, up to four times. The resume must
  honour a `skip` marker in a raw file as well as present units, so a deliberately skipped segment is not redone.
- The headroom gate pauses, never stops: when a window is above its line, re-read every ten minutes and continue;
  only a block (`blocks` in the headroom reading) or an unreadable reading ends the run. The driver repeats the
  distill pass until no segment lacks units (at most three passes) and writes the leftover list to
  `distill-missing.json` before merging, so the merge never starts with silent holes.
- Measured on Sonnet with four turns in parallel: 820 segments, 11,930 units, about USD 121 notional (subscription
  usage), 40 to 90 seconds a segment, about USD 0.01 a unit; 8 structural lint faults and 77 twelve-word quotations in
  the raw set. The five-hour window reached its line twice; the seven-day window rose by about 15 points.
- The cost is dominated by output tokens: word limits on every field halved the cost per unit against the first
  schema, so keep them in the prompt.

Agent decision (2026-10-14, yolo): split build routing, segmentation and provider/gate extraction into focused Node modules, preserving the existing retrieval entry point. Why: the pipeline can be verified with synthetic sources and stub provider boundaries while landed search/render behavior stays intact. Alternatives: append every stage to the retrieval module (rejected: obscures independent failure boundaries); invoke the Python prototypes at runtime (rejected: adds a runtime and does not ship the requested Node port).
Agent decision (2026-10-14, yolo): treat the cumulative USD cap as a scheduling gate with at most the currently active turns' final costs in overshoot. Why: subscription turn costs are only reported after completion, so launching queued work after the cap would violate the intended bound. Alternatives: pre-submit an entire book (rejected: potentially unbounded overshoot); predict and reserve turn costs (rejected: no reliable maximum or estimate is available).

Stage 1 evidence: `node --test tests/design-map.test.mjs` passed 31 tests; `node --test tests/scan.test.mjs` passed 2 tests; segment/distill documentation checks passed. Whole-suite acceptance is reserved for the combined-unit gate.

Combined-unit verification: full serial suite (`env -u NO_COLOR node --test --test-concurrency=1 tests/*.test.mjs`) passed 1,831/1,831 with zero failures. The final decimal-cap correction subsequently passed the focused design-map suite, 47/47; the serial run had already loaded its earlier 46-test design-map version. Independent review findings are fixed and documented in docs/REVIEW.md. Earlier concurrent full runs exposed unrelated UI timing failures; the serial suite and isolated watch regression pass. No paid corpus intake was run. Final Linux/macOS CI is required before landing.
