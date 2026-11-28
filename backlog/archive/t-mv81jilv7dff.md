---
id: T-MV81JILV7DFF
title: Briefs and their map search pointer use hybrid retrieval when the map has current embeddings
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [NF-MV7QZURPHQJ9]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When designMap.dir holds current embeddings (index-embeddings.json matching the map hash and the configured model and command), the brief pointer line names `orbit design-map search --hybrid <terms>`; when they are missing or stale it names plain `search` and logs nothing extra. tests/design-map-brief.test.mjs covers both cases with a fixture map and a stub embedding command, and fails on the parent commit."
    check:
      command: node --test tests/design-map-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Per the coordinating session's brief-time cost gate, directive selection keeps the existing domain-ordered static ranking when measured one-shot hybrid startup is too costly. Record that measurement and decision; tests pin current, missing and stale embedding cases, whole directives and the shared 1,200-character budget."
    check:
      command: node --test tests/design-map-brief.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's deployment layers say when briefs use hybrid retrieval and how an operator enables it on a machine (install, cache the model, run `orbit design-map embed`)."
    check:
      command: grep -q 'hybrid' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

NF-MV7QZURPHQJ9 adds local embeddings and reciprocal rank fusion behind `orbit design-map search --hybrid`, and
keeps ordinary search and directive rendering on BM25. The briefs that put the map in front of Orbit's agents
(task, brainstorm, mint and program) still name plain `search` and select directives by domain alone. The
retrieval evaluation (docs/research/design-map-retrieval.md) found BM25 recall at ten of 0.22 on held-out
questions, with paraphrase the largest miss class. So the hybrid layer helps an agent only if the brief tells it
to use the flag, and only on a machine whose map has been embedded.

Found while wiring Orbit's own config to its built map (the config named no map folder, so every brief for
Orbit's tasks carried no map at all).

Agent decision (2026-10-14, yolo): switch the pointer to hybrid only when current embeddings exist, rather than always. Why: a machine without the optional Python setup must keep working with BM25 and no new warnings. Alternatives: always name `--hybrid` and let search fall back (rejected: every search would warn once on stderr on machines without embeddings); make hybrid the default for plain `search` (rejected: it changes the evaluated baseline and the scope NF-MV7QZURPHQJ9 kept deliberately narrow).

Agent decision (2026-10-15, yolo): keep task directives in the existing domain-ordered static ranking and revise AC2 to the coordinating session's explicit cost gate. Why: a local measurement took 3.04 s to initialize hybrid retrieval plus 3.73 s for its first query, versus 35 ms for its next query; one-shot briefs cannot reuse the warm embedder (the existing brief took 2.53 s). Alternatives: rank task title and summary during every brief (rejected: adds model startup to dispatch); introduce a shared daemon for brief ranking (rejected: new lifecycle and deployment scope).

The pointer checks metadata without reading binary vectors or starting a provider (legacy JSON includes vectors inline).

Validation: the local full suite ran once (1,982 passed; the sole failure was the chain-environment isolation inventory after this task added a program-brief import). Added the existing no-chain-env helper before that import; the isolation and brief tests then passed together, 12/12. The pull request must also pass the full Linux/macOS CI checks before merge. No new lesson or found work.
