---
id: NF-MV7VML26VBAF
title: "Design map intake for developer documentation and OpenAPI schemas: interface conventions distilled from well-designed platforms, cited by document and section"
type: NF
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV7HZXFISUYO, NF-MV7HZXJX16CC]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`ops/design_map.mjs distill --class api <sources dir>` reads a folder of developer documentation pages (Markdown or text, one file per page, with a manifest naming the platform, the page's title and its source URL) and OpenAPI documents (JSON or YAML), segments documentation by heading and schemas by path and component, and runs the extraction with an interface-specific prompt and schema: units are conventions of the interface (naming, versioning, pagination, idempotency keys, error shapes, rate limits, authentication, deprecation) and the design rules they imply, `domain` interfaces-and-apis unless the unit plainly belongs elsewhere; each unit cites the platform, the page title and section or the schema path, and the manifest's URL; the code is `<PLATFORM>-<PAGE SLUG>-<SLUG>`. A test over a fixture (two documentation pages and one small OpenAPI document) proves the segmentation, the citation and the code."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the `api` class: the folder and manifest layout, what the prompt asks for, the code form, and the note that terms of use govern what may be fetched and stored (the map stores paraphrased conventions and citations)."
    check:
      command: grep -q 'class api' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The third non-book source class (design knowledge-base note, 2026-10-14; docs/research/design-map-build.md): the
documentation and schemas of platforms whose interfaces are known for their design, which teach how a developer-facing
interface is shaped. The unit shape is a convention and the rule behind it; the citation is the page and section (or
the schema path) and the URL the manifest records, since pages move. Which platforms is the operator's list.

Agent decision (2026-10-14, yolo): a local folder with a manifest rather than a fetcher. Why: fetching is a separate concern with terms of use and rate limits; the intake reads what the operator has saved and records the URL. Alternatives: fetch pages by URL in the intake (rejected: scope and terms); OpenAPI only (rejected: most conventions live in the prose guides).
