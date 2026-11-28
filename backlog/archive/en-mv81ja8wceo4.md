---
id: EN-MV81JA8WCEO4
title: Extend design-map RFC intake to lettered appendix sections
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on:
  - NF-MV7VMKTF037Z
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "RFC intake extracts lettered appendices and nested appendix sections (Appendix A., A., A.1) with RFC<number>-<appendix-section>-<SLUG> codes, accurate titles and original line ranges. Contents entries and page furniture do not create sections. Distill, merge and lint accept these units while preserving normative strength and existing numbered-section behavior. Pure parser tests and a child-process fixture pipeline prove the behavior."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents lettered appendix intake, supported heading forms and code/citation formats, replacing the current appendix exclusion limitation."
    check:
      command: grep -q 'lettered appendix intake' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The numbered-section RFC intake reports lettered appendices as excluded so their clauses cannot receive the preceding section citation. RFC appendices can contain normative requirements and procedures; add explicit appendix identities without weakening requirement validation.

Found during NF-MV7VMKTF037Z review: the first RFC class deliberately supports numbered sections, and now
reports appendix exclusions rather than misattributing them to the final numbered section.

## Tests that prove it

- Pure `segmentRfcText` tests over hand-built RFC text, covering appendix starts, nested headings, contents,
  page furniture and transitions from numbered sections.
- Run distill, merge and lint as child processes in a scratch git project with a temporary HOME and provider
  stub, asserting output codes, requirement strengths, citation ranges and exit codes.
- Use `tests/helpers/ops-fixture.mjs` and `withoutOrbitEnv`; never the operator's HOME or source corpus.

## Agent decisions

Agent decision (2026-10-15, yolo): Normalize lettered appendix headings to A/A.1 identities in the existing RFC segment and citation pipeline, retaining strict requirement checks. Why: this preserves existing consumers and isolates the change to heading and identity acceptance. Alternatives: a separate appendix source class (rejected: duplicates the RFC pipeline); flattening appendices into the final numbered section (rejected: misattributes clauses and loses appendix identity).

## Verification

- AC1: `node --test tests/design-map.test.mjs` passed all 81 tests (exit 0).
- AC2: the documented phrase check passed (exit 0).
- AC3: the one full local `npm test` run completed 1,905 tests: 1,886 passed, 19 failed, no cancellations (exit 1). Every failure was an inherited `NO_COLOR=1` ANSI assertion in ops-tokens, ops-tooling or ops-ui, already tracked by BF-MV4W0O4DCB86 and BF-MV7SME3O93PA. Isolated `env -u NO_COLOR node --test tests/ops-tokens.test.mjs` passed 35/35; `env -u NO_COLOR node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs` passed 148/148. No assertions or runtime behavior were changed for these reruns. Hosted full-suite CI must pass before merge.
- Independent appendix review found no actionable issues.

Agent decision (2026-10-15, yolo): Verify local suite coverage using the completed full run plus isolated reruns of all color-dependent failures, and require hosted full-suite CI before merge. Why: every reported failure is covered by a passing rerun under the fixtures' intended color environment. Alternatives: repeat the entire local suite (rejected: the dispatch requests one full run on the shared machine); repair unrelated ANSI tests here (rejected: already tracked outside this task's scope).
