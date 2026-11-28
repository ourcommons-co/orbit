---
id: EN-MV8S57DIMHFW
title: Design-map merge sets aside units its publication gates refuse, with a report and an optional shortening pass, instead of refusing the whole publish
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map merge` sets aside each unit its publication gates refuse (quotation run, directive length, missing check, ambiguous originating citation) instead of refusing the whole publish: it publishes the rest, writes `merge-refused.json` beside the output with each unit's code and messages, and exits nonzero only when nothing could be published or when `--strict` is given. Tests cover a mixed batch publishing its valid units and reporting the refused ones."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit design-map shorten --refused <merge-refused.json> --raw <raw> --out <raw copy>` rewrites only the refused fields through one provider turn per batch, keeping the RFC requirement keyword exactly (and no keyword, and no label, for a PROCEDURE unit), paraphrasing any run longer than the quotation gate and restoring the 40-word directive limit; a test with a stub provider proves a rewritten unit passes the gates and a label such as `PROCEDURE:` is refused."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's RFC section documents the set-aside report and the shortening pass."
    check:
      command: "grep -q 'merge-refused' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

The first real RFC intake (2026-10-15) produced 2,078 units, and `merge` refused to publish any of them because 268 failed a publication gate (quotation over twelve words, directive over forty words, an ambiguous originating segment). Recovering them took three scripts outside the repository: a loop that removed refused units round by round, a Codex shortening pass, and a fix for the pass writing `PROCEDURE:` into directives. The result, 2,077 RFC entries in the live map, is the content the study points to as most likely to help (exact normative detail that models misremember). Bring the recovery into the tooling so the next intake does not need the scripts.

Agent decision (2026-10-15, yolo): set aside refused units by default, keep --strict for the old behaviour. Why: one bad unit should not block hundreds of good ones, and the report keeps every refusal visible. Alternatives: relax the gates (rejected: they protect quotation limits and directive form); fix units by hand (rejected: 268 of them).

Agent decision (2026-10-23, yolo): shorten through the existing isolated Claude turn runner into a new raw copy, applying only reported text fields after the original gates pass. Why: this keeps source provenance intact and recovery reversible. Alternatives: edit raw in place (rejected: loses the original extraction); let the provider repair citations too (rejected: source identity needs evidence, not generated replacements).
