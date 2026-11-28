---
id: RS-MVNGQRVXFXTJ
title: "Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-test-validity.md exists with the sections '## Tests reviewed', '## Known issues', '## Further issues found', '## What the evidence supports', '## Decisions resting on it' and '## Re-test design'. Its substance is reviewed in the pull request; the check proves only the structure."
    check:
      command: "f=docs/research/design-map-test-validity.md; test -f $f && for s in 'Tests reviewed' 'Known issues' 'Further issues found' 'What the evidence supports' 'Decisions resting on it' 'Re-test design'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "'## Known issues' confirms or refutes each issue listed in this task's body against its source (the report, its result files, the code or the archived task), citing each by path. Each issue is marked confirmed, refuted or cannot-verify, with the reason. An issue is never dropped silently."
    check:
      command: "f=docs/research/design-map-test-validity.md; for w in confirmed refuted 'cannot-verify' design-map-measurement.md design-map-rfc-value.md project-knowledge-value.md design-map-pilot.md; do grep -qi -- \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "'## Further issues found' records the agent's own investigation beyond the listed issues, covering at least: answer-key or label leakage, selection and authoring bias, judge and matcher validity, exposure versus actual use, model and setting comparability, corpus and map-hash drift between tests, and statistical power. For each area it states what was checked and the result, including 'no issue found' where that holds."
    check:
      command: "f=docs/research/design-map-test-validity.md; for w in leakage bias judge exposure power drift; do grep -qi \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "'## Decisions resting on it' names each decision that cited these tests (at least EN-MV8S57WOV4AV's removal of the snippet, the 'no adoption claim' of RS-MV7VMKP250RA, and the 'no headroom' stop of RS-MV8S57I9WI22), and says whether it still stands, should be revisited, or stands for a narrower reason. '## Re-test design' registers, before any run, a test of the operator's hypothesis below, with its decision rule written first."
    check:
      command: "f=docs/research/design-map-test-validity.md; for w in EN-MV8S57WOV4AV RS-MV7VMKP250RA RS-MV8S57I9WI22 'decision rule' hypothesis headroom; do grep -qi -- \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "Follow-on tasks the report proposes are minted as TODO in backlog/, with bodies naming RS-MVNGQRVXFXTJ. A proposed change to an existing open task (RS-MVNHYCNU96A6, RS-MVNG4HEFDNUH, RS-MVNHYCNWB8M8, RS-MV7VMKP250RA) is made in that task, not duplicated in a new one."
    check:
      command: "test \"$(grep -l 'RS-MVNGQRVXFXTJ' backlog/*.md | grep -v rs-mvngqrvxfxtj.md | wc -l)\" -ge 1"
      expected_exit: 0
  - id: AC6
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-test-guards-1-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%", pr: 837, cycle_minutes: 46, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The design map's tests are being read as "the map adds noise, or nothing". A review on 2026-10-25 (operator chat, in
the session that produced docs/research/design-map-consultation.md) found that the tests could not support that
reading: they were easy, ran on Orbit's own context only, never checked that the agent used the map, and never
touched the newest books. This task audits them properly before any further decision rests on them, and registers a
test that could support a claim either way.

## The operator's hypothesis (to test, not to assume)

With consultation made a hard requirement, better lookup (hybrid retrieval with reranking, the tuned candidates,
CLI rows that carry `applies_when`, routing by kind) and refined search parameters, as proposed in
docs/research/design-map-consultation.md and the follow-ons it minted, the map will help implementing agents in real
product work: a product repository adopting Orbit, which the operator names (its `.orbit/config.json`), not Orbit
itself. Register the re-test so that a null result is as clear as a positive one.

## Known issues to confirm or refute

Each issue gets a verdict in '## Known issues', from its source.

**Pilot (NF-MV66KDY2QYDS, docs/research/design-map-pilot.md)**

1. Only 3 flawed notes came out of the bug record, too few to show any effect.
2. Matcher recall was 0/4 in three runs and 1/4 in one. The matcher's words (chosen by Codex) rarely matched the
   reviewers' nouns, so the matcher settles little.
3. The 12 entries were written for the pilot from Orbit's own record, so this is not a test of the built map.

**Critic eval (RS-MV7VMKP250RA, docs/research/design-map-measurement.md, 2026-10-15 run)**

4. Ceiling: the plain critic found 18/20, so the map arm could gain at most 2, below the registered net gain of 3.
   The test could not pass.
5. The flaws were easy: each was a one-sentence planted violation that both critics mostly found.
6. Label leak: the filenames carried the label (`fNN-…` flawed, `sNN-…` sound), not opaque `n01`–`n30`.
7. The Codex model was not pinned to the registered model; both arms ran on the CLI default.
8. The freeze hash used the run's own framing, not the registered aggregate.
9. Adjudication was a machine session, not the operator's, and is still unsigned. `unsupported` was used only for
   misreadings, so the adjudicated unsupported count is a floor.
10. Exposure is not use. The map arm got a rendered review profile in its prompt plus read access to the corpus,
    with MCP off in both arms, and nothing recorded whether the critic opened any entry.
11. It measured a critic reviewing notes, not an implementer building, and no delivery arm was ever run.
12. Corpus: held-out entries of the first build (classic design, distributed-systems, reliability and testing books,
    plus finance-LLM, knowledge-graph and SRE volumes). The fourth intake of 2026-10-22, the recent
    agentic-engineering books (docs/research/design-map-build-batch4.md), was never tested by any study.
13. Context: every note was set as unbuilt work in Orbit, a tooling repository whose own AGENTS.md and docs already
    cover much of what a critic needs. Domains were skewed (architecture 6 of 20).
14. Authoring: a Claude session wrote each flawed note from the held-out entry itself, so the flaw is the entry's own
    check. That risks measuring conformity to the map, the pilot's own warning.
15. One serial run with the default profile first, so a temporal or order effect cannot be ruled out.

**RFC pilot (RS-MV8S57I9WI22, docs/research/design-map-rfc-value.md)**

16. The questions came from some of the most-documented specifications there are (OAuth 2.0 and its security
    practice, bearer tokens, JWT, TLS 1.3, HTTP semantics and HTTP/1.1), so near-ceiling closed-book scores are
    expected.
17. Exact-match answers test recall of normative text, not applying it in a design.
18. It ran at low reasoning effort, and the retrieval arm never ran, so it shows no headroom on these questions and
    nothing about retrieval.

**Project-knowledge pilot (RS-MV8S9JQ05ZLW, docs/research/project-knowledge-value.md)**

19. A small answering model (Haiku) may not represent the implementing agents' model.
20. Retrieval was BM25 only (no embeddings): the source was in the top five for 14 of 40 questions. The gain is
    probably bounded by retrieval, not by content.
21. The questions were written in the map's own idiom, which favours lexical search over real agent queries.
22. Orbit only; the keep rule was missed (18 points against 25, wrong answers +5).

**Retrieval measurements (design-map-dev.md and the five 2026-10-24 reports)**

23. Single-target known-item labels: another useful entry gets no credit.
24. Dev questions were derived from entries, not from real agent queries, so they share the entries' vocabulary.
25. The candidates were measured one at a time; their combination is unmeasured (RS-MVNG4HEFDNUH).

**Across tests**

26. No test used production hybrid retrieval with reranking as the agent's lookup.
27. No test required consultation. The 2026-10-25 audit found agents almost never consult when it is optional, so
    every result conflates "the content does not help" with "the content was not used".
28. No query log was on, so actual use is unknown in every test.
29. No test measured delivery outcomes (reverts, later bugs, review findings, cost) in any repository.
30. The tests read different map builds (the first build, the repaired and assembled live map, a project map), so
    their results do not compose into one claim about "the map".

## Investigate further

Do not stop at this list. Read each protocol, its result files and the code that ran it, and look for issues not
named here: answer-key or label leakage into any prompt or sandbox; selection bias in which entries, questions or
notes were kept; judge and matcher validity; whether exposure was what the protocol said (prompt bytes, denied
roots, MCP inventory); comparability of models, settings and order between arms; drift of map hashes between
protocol and run; statistical power against the effect size each rule required. Record checks that found nothing
too. Where a private artifact outside the repository would settle a question, say what it would show and ask the
operator for it, routing the task if it cannot proceed without it.

## Re-test design (register before any run)

At least:

- **Headroom first.** A closed-book pilot on entries from the fourth intake (the 2026 agentic-engineering books)
  and on product-repository questions that a strong model plausibly gets wrong. Run the paired comparison only if
  closed-book scores fall below the gate.
- **Real-world arm.** Implementing agents in the operator-named product repository adopting Orbit, under the
  required consultation step (EN-MVNHYCNSJOKR), with improved retrieval (RS-MVNG4HEFDNUH) and the query log on
  (CH-MVNHYCNPWPAX), so use is proven per unit.
- **Outcomes**, not citations: reverts, later bugs naming the task, review findings, CI attempts, tokens and cost,
  as RS-MVNHYCNU96A6 registers. Extend that task to the product repository rather than duplicating it.
- **Harder planted flaws** if a critic arm is kept: subtle, project-specific or known model blind spots, opaque
  filenames, a pinned model, operator adjudication.
- **Separate the halves:** report the project map and the design map separately.

Keep Orbit general (tests/scan.test.mjs): the report names no project, person or home folder. Refer to the
product repository as "an adopting product repository", and keep its own details in that repository.

## Outcome

docs/research/design-map-test-validity.md (with design-map-test-validity/power.mjs). Follow-on tasks minted for AC5:
RS-MVROX0IJ1PPB, RS-MVROX0P4GQBJ, DO-MVROX0LWXJYT; changed in place: RS-MVNHYCNU96A6, RS-MV7VMKP250RA.

Agent decision (2026-10-28, yolo): mint the report's follow-on tasks in this task's branch although the run's plan says `mint: none`. Why: AC5 makes the follow-ons this task's own deliverable, while `mint: none` governs work found outside a unit's scope. Alternatives: list them only as found work in the cursor (rejected: leaves AC5 unmet and the re-test unregistered in the backlog); take program mint slots (rejected: slots meter found work outside scope, so spending them here would misreport the program's found-work brake).

Agent decision (2026-10-28, yolo): extend RS-MVNHYCNU96A6 by a dated body section and one added dependency (RS-MVROX0IJ1PPB), leaving its criteria as written. Why: AC5 asks for the change in that task, and a unit does not rewrite another task's criteria. Alternatives: rewrite its AC1 for the product repository (rejected: changes another task's criteria); mint a separate product-repository A/B (rejected: AC5 forbids the duplicate).

Agent decision (2026-10-28, yolo): leave RS-MV7VMKP250RA BLOCKED with a note that it can close as inconclusive. Why: its own record waits on the operator's sign-off, which the note shows cannot change its decision. Alternatives: close it now (rejected: the sign-off it records is the operator's); route it (rejected: it is already held for the operator).

Agent decision (2026-10-28, yolo): register the re-test's thresholds as a 7-of-10 headroom stop, a six-net-correct-of-30 question rule and a one-sided 90 percent delivery interval, each checked by power.mjs. Why: they give 7 to 11 percent false passes with no effect and 83 percent power for a 30-point question gain, where the earlier ratio rule kept the step 26 to 28 percent of the time with no effect. Alternatives: reuse the RFC pilot's 8-of-10 gate (rejected: too little headroom left for a 20-point rule); keep the consultation A/B's ratio rule (rejected: its false-keep rate).

Agent decision (2026-10-28, yolo): finish with cannot-verify verdicts where only private study folders would settle a question, without routing for them. Why: they settle details, not any verdict this report rests on. Alternatives: route ops for the study folders (rejected: the task can be completed without them); infer the private contents (rejected: unverifiable claims).
