# Gate UI and specification intake on evidence

Task T-MVOC0YDLK2TR, 2026-10-26. **Decision: no intake.** Enforce the
[prior coverage pilot's stop decision](design-map-ui-spec-coverage.md). All three strata reached
the preregistered 80% ceiling. A sparse topic tag is not a knowledge gap, and the known standards
miss does not justify changing the threshold after observing answers. No exposed questions were rerun.
No fresh unmet question is evidenced here. No decision-changing gain was measured.

The [decision artifact](design-map-ui-spec-intake/decision.json) freezes hashes of the prior report,
inventory, questions, responses and judgments. It also records the entries surfaced below, original
citation metadata, reviewed tag proposals, the standards interpretation and explicit empty candidate
fields. It is research evidence, not an ingestible corpus or a new production gate.

## Surface existing material first

The prior inventory contains 324 UI and 88 spec-driven lexical matches across existing domains.
These are screened mentions, not measured usefulness or retrieval recall. Only 80 UI matches are in
interfaces-and-apis, and only 23 spec-driven matches are in process-and-delivery. Missing `ui` or
`spec-driven` tags therefore do not justify acquiring another book.

Reviewed these five entries against the frozen inventory, then read their existing local entry files.
All five file hashes matched the inventory. The artifact preserves their hashes, paths, existing tags,
confidence and full citation metadata. Original book text was not reacquired or regraded: source
faithfulness for these existing entries is **not reassessed against original book**.

| Existing entry | Existing domain | Proposed additional topic tag | Original citations (source, line range) | Relevance and limit |
| --- | --- | --- | --- | --- |
| `AAEG-16-THREE_UX_SURFACES` | interfaces-and-apis | ui | ai-agent-engineers-guide, 9917–9927 | Intake, progress and output design; agent-specific scope. |
| `AAPW-04A-SEMANTIC_ACCESSIBLE_HTML_PROMPTING` | interfaces-and-apis | ui | ai-assisted-programming-web-ml, 5478–5486 | Semantic HTML reminder; inferred advice. Its mockup exclusion cannot waive a standard. |
| `STGA-S008-KEYBOARD_ACCESSIBILITY_POPUPS` | testing-and-verification | ui | software-testing-with-generative-ai, 5520–5528 | Keyboard checks; inferred advice does not establish the AA/AAA obscuration distinction. |
| `SDAE-01-TEN_STEP_SPEC_WORKFLOW` | process-and-delivery | spec-driven | spec-driven-ai-engineering, 491–515 | Connect intent, implementation, tests and maintained specifications. |
| `SDAE-05-GIVEN_WHEN_THEN_CRITERIA` | testing-and-verification | spec-driven | spec-driven-ai-engineering, 1495–1503; spec-driven-ai-engineering, 6000–6007 | Failure/boundary examples; two passages remain two citations but only one independent source. |

This is an individual relevance review, not bulk tagging by book, code prefix or lexical match.
Keep the narrower `accessibility` tag where present. All existing domains stay unchanged; no tags
were written to the map. `plugin/lib/design-map-domains.mjs` and the distiller's `DOMAINS` still agree
on twelve domains. The real `readMap` validator accepts nonempty string tags and validates citation
book/file/chapter/line ranges. Tags participate in lexical search, but there is **no exact tag filter**;
`taskDomains` does not turn `ui` or `spec-driven` task tags into domains. Tests exercise those seams
with temporary entries, without reading or writing a live map during CI.

The source tally in `inventory.mjs` deduplicates citations by source per entry; the ranking code in
`ops/design_map.mjs` also counts distinct citation books. Repeated citations cannot inflate independent
source coverage. That accounting is not a semantic duplicate review of a new intake.

## Recompute the frozen gate

The questions and rubrics were registered at commit `ceaad60a23b98f7ba1061f832377032ce5cc2bea`
before the first response. The original [pilot](design-map-ui-spec-coverage/pilot.json),
[responses](design-map-ui-spec-coverage/results.json) and
[judgments](design-map-ui-spec-coverage/judgments.json) remain unchanged.

| Stratum | Correct | Frozen decision |
| --- | --- | --- |
| interaction | 5/5 | stop-intake |
| accessibility | 4/5 | stop-intake |
| specification | 5/5 | stop-intake |

Each question requires every rubric item and no material contradiction. At least 4/5 stops intake
within that stratum. Missing responses, duplicate questions or missing judgments make the evidence
incomplete; a high pooled score cannot repair it. Below 4/5 would permit only a bounded source-assisted
follow-up, not ingestion. The original evaluator is reused, not replaced with a new scoring rule.

The 14/15 result includes a2's material contradiction. The original analyst grading was not blinded;
a fresh reviewer corrected that answer's judgment without changing the question, response or threshold.
Five convenience-sampled questions per stratum do not establish universal competence, standards
conformance or the value of retrieval. Test assertions prove artifact consistency and arithmetic;
PR review assesses source relevance and interpretation.

## Free primary sources matched to observed needs

These are reference candidates for a future justified experiment, not intake recommendations.
Primary pages were consulted to check relevance and the known standards interpretation. This was
an analyst source check, not a source-assisted model arm, fresh answer or measured gain.

| Stratum | Observed evidence | Free primary reference and intended use | Disposition |
| --- | --- | --- | --- |
| interaction | No failed interaction item; broader coverage is unmeasured. | [Nielsen Norman Group heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/): feedback, recovery and familiar interaction conventions; practitioner heuristics, not normative requirements. | Stop; no generic book intake. |
| accessibility | a2 transferred AA notes to AAA; this miss is already included in 4/5. | [WCAG 2.2, Recommendation 2024-12-12](https://www.w3.org/TR/2024/REC-WCAG22-20241212/): check the exact version, clause, level and qualifications. | Stop; preserve the failed judgment and direct clause reference. |
| specification | No failed specification item; unfamiliar discovery cases are unmeasured. | [Cucumber Example Mapping](https://cucumber.io/docs/bdd/example-mapping/): discover rules, examples and unresolved questions; [Gherkin reference](https://cucumber.io/docs/gherkin/reference/): executable examples with observable outcomes. These are workflow/language guidance, not accessibility standards. | Stop; no broader specification corpus. |

### Preserve the standard's qualifications

The reviewed boundaries are a2's focus-obscuration distinction and a3's dragging exceptions, not a
complete WCAG audit. These are criteria in **WCAG 2.2 Recommendation 2024-12-12**. Notes are informative, not normative exceptions,
under [WCAG §5.1](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#interpreting-normative-requirements).
Understanding pages are also informative. WCAG is **not an RFC**: `rfcCitationFaults` requires RFC-specific
identities and metadata, and does not supply a WCAG adapter. No adapter was added or invoked.

| Clause and level | Condition | Normative requirement | Exceptions and informative notes retained |
| --- | --- | --- | --- |
| [2.4.11, AA](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#focus-not-obscured-minimum) | On keyboard focus; obstruction by author-created content. | The component cannot be wholly obscured. | Informative notes: For user-repositionable content, assess its initial placement. User-opened content may obscure focus if it can be revealed without moving keyboard focus. |
| [2.4.12, AAA](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#focus-not-obscured-enhanced) | On keyboard focus; obstruction by author-created content. | Every part of the component must remain unobscured. | No exceptions stated in this criterion; do not import the AA notes. |
| [2.5.7, AA](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#dragging-movements) | Functionality operated using dragging. | Provide a single-pointer method without dragging. | Normative exceptions: Dragging is essential. The user agent determines the functionality and the author has not modified it. Informative note: Applies to web content interpreting pointer actions, not operation of the user agent or assistive technology. |

The artifact separates `exceptions` from `notes`, with explicit normative-status fields. Tests reject
dropping an exception or note, promoting notes to requirements, changing a condition or level,
replacing the version, or extending the AA notes to AAA. These checks protect the reviewed
interpretation; they do not mechanically determine whether arbitrary future prose is faithful.

## Candidate accounting and reopening conditions

- Candidate inputs and outputs: none.
- Candidate input hashes: none.
- Candidate output hashes: none.
- Retained candidate entries: none.
- Duplicate checks: none for a candidate corpus, because no intake was warranted.
- Candidate faithfulness judgments: none. Existing-entry relevance and the limited standards review
  above must not be reported as candidate faithfulness results.
- Fresh question registration, source-assisted experiment and measured gain: none (`null` or empty
  arrays in the artifact). Evidence input hashes refer to prior research, not candidate intake.

To reopen later, first record concrete unmet decisions after surfacing existing entries. Commit a
**fresh preregistration** before any answers: new unique questions and rubrics, the stratum, frozen
free primary source bytes/version/clause locations, closed-book and source-assisted arms, independent
fresh runs, complete judgments, a decision-changing gain threshold and a stop rule. Do not recycle
these fifteen exposed questions or treat additional prose as gain. Incomplete evidence stays inconclusive.
Only demonstrated gain can warrant a bounded local unpublished candidate with original citations,
reviewed topic tags and existing domains, per-entry faithfulness/duplicate judgments, and input/output
hashes. No such experiment or candidate is proposed as completed here.

No paid purchase, distillation, embedding, live-map swap or production publication occurred.
Paid work and production publication require a separately authorized task. Claude Design and Refero
remain the separate scope of `T-MVOC0YOFATOA`. Operator instructions and help do not change.

Validation: `node --test tests/design-map-ui-spec-intake.test.mjs`. The affected-test map names all
direct artifacts and code inputs; the full suite is discharged by final-head PR CI.
