# Registered design-map re-test: design ceiling and project Stage 2 pass

[Documentation index](../README.md) · [Registered protocol](design-map-test-validity.md#re-test-design) ·
[First Stage 0 stop](design-map-retest/stage0-report.md) · [Project pilot](design-map-retest/resume-report.md) ·
[Provider stop](design-map-retest/continuation-report.md) · [Original BM25 stop](design-map-retest/advance-report.md)

Task RS-MVROX0IJ1PPB, completed 2026-10-30 under the operator's recorded disposition in PR #995 and subsequent
delegated review and publication instruction.
**The design half stops at Stage 1: no headroom.** Its machine score was 7 correct and 3 partly; the delegated
independent review scored 8 correct and 2 partly, with one disagreement. Project Stage 2 now has all 60 primary
answers and blind machine judgments. **The project half passes Stage 2:** nine net additional correct answers
and two fewer wrong answers meet the registered numeric rule. The delegated independent review has exactly
two disagreements among ten sampled judgments, within the registered limit. Both halves now have a verdict;
only the project half is eligible for the separately tracked Stage 3.

The [recovery aggregate](design-map-retest/recovery.json) publishes only counts, hashes, verdicts and retrieval
records with hashed queries and entry codes. Product questions, keys, answers, source identities, source text,
review packets and local paths remain private. All earlier checkpoints and the four nonconforming BM25 answers
remain intact. This report distinguishes the operator-authorized replacement from the registration's ordinary
transport/schema retry allowance; it does not silently rewrite the registered protocol.

## Stage 0: fresh gates and unchanged maps

Stage 0 now passes. `PRODUCT` and `STUDY` stand for private locations. The recorded commands ran from the
product root where required; Orbit edits remained in the assigned worktree. CLI probes used
`ORBIT_DESIGN_MAP_SESSION=e153aa4f-1813-44d5-908d-249380d7eb59`.

| Precondition | Command or record | Result |
|---|---|---|
| Operator nomination and retained evidence | Private `manifest.json`; `node docs/research/design-map-retest/verify.mjs --private "$STUDY"` | Nomination and earlier sealed evidence verified |
| Both maps and query log configured | `orbit config check "$PRODUCT"`; inspect `designMap.dir`, `projectMap.dir`, `designMap.log` | Exit 0; all present |
| Project search with applicability | `orbit design-map search --map project --hybrid --rerank 'Prefer explicit verification before changing a production workflow' --json` | Rows carry `applies_when`; log records cross-encoder |
| Design search with applicability | Same command with `--map design` | Rows carry `applies_when`; log records cross-encoder |
| Routed production procedure | `<backlog cli> list --json` piped unchanged to `node "$ORBIT_HOME/ops/task_brief.mjs" "$TASK_ID" --design-map "$PRODUCT"` | Real bugfix renders the complete procedure; no task lacks kind |
| Map hashes and seeded held-out lists | Private `stage0.mjs`: `readMap(dir, {record:false})`, `mapHash`, split reproduction | Both live hashes and held-out lists unchanged |
| Production configuration and model digests | Resolve `loadProject(PRODUCT).designMap`; SHA-256 cached model files | E5 embeddings, MiniLM cross-encoder, window 50, Jev disabled; [digests](design-map-retest/recovery-model-digests.json) |
| Retained snapshots and recovery probe | Private `preflight.mjs` rehashes snapshots, checks all held-out exclusions, then calls production MCP `search` for each map | Both cross-encoders confirmed; zero model calls |
| Provider headroom | `orbit chain headroom --json --provider codex`; same for `claude`, repeated before each model call | No initial block; subsequent readings retained privately |

The repaired launch supplies the configured `ORBIT_DESIGN_MAP_RUNTIME` manifest explicitly to the MCP server.
Its wrapper checks every search's query-log row before returning results. A missing or fallback reranker records
a stop and aborts the active model call; it does not qualify for an answer-quality retry. The first replacement
answer also received a separate completed-log check before any further pair ran. Every one of its queries used
`cross-encoder`. The probe and this first-answer check are distinct evidence. The retained query logs also
verify vector-ranked rows and rerank scores; public per-question records retain those counts.

## Stage 1: design no headroom; project headroom preserved

Selection retains seed `design-map-retest-20261028`, ascending `SHA256(JSON.stringify([seed, code]))`, with ten
pilot and 30 reserved questions per half. No question, key, exclusion, routing plan or source selection changed.
Both 40-question files were frozen before their respective first answers. Design questions were authored from
supplied cited passages by sessions that never answered; project questions retain their original source freeze.

The actual sealed answer pin is **`gpt-6.1-sol`, high effort**, and the actual sealed machine-judge pin is
**`claude-sonnet-5-5`, high effort**. Authors also used the latter pin. Answers use fresh isolated sessions;
closed-book sessions have tools, MCP and repository instructions disabled. Blind judges see only the question,
frozen key and answer, using correct/partly/wrong/unsupported.

The project pilot remains 0 correct, 8 partly and 2 wrong by the machine, versus 1 correct, 8 partly and 1 wrong
by the operator. Its exactly two disagreements meet the registered limit, preserving Stage 2 eligibility.
The design pilot's delegated review verifies all ten retained answers and confirms the seven-of-ten ceiling.
Its 30 paired questions remain unrun under the registered stop, rather than being counted as missing execution.

The operator explicitly delegated the independent operator review to Claude. The supplied review metadata calls
the machine judge Codex, but the sealed launches identify Claude as the machine judge and Codex as the answerer.
We retain the actual pins and the authorized delegation, and make no claim that this review uses a different
model family from the machine judge. The same metadata discrepancy occurs in the completed project Stage 2
review. Its provenance records Claude and the operator's delegation, but no exact reviewer model pin. Both
review packets were blind to machine verdicts; the raw metadata and review notes remain private and hash-bound.

## Stage 2: same questions, repaired retrieval, blind judging

The operator authorized replacing only the four BM25 retrieval answers, retaining their unaffected closed-book
answers, and then completing the remaining 26 pairs. None of the original eight answers had been judged when
that disposition was given. The four BM25 answers are preserved as nonconforming and excluded from primary
scoring; they are not relabelled as transport or schema failures. Their unknown scores receive a sensitivity
bound below, without inventing judgments.

Different questions run in batches; every model call remains isolated. Each question retains separate fresh
closed-book and retrieval sessions, the same answer pin, and its frozen
alternating arm order. The four replacements are necessarily later than their original closed answers; that
operator-authorized timing exception is explicit. Incidents retain the production bugfix route; decisions retain
the feature route. The prompt uses the production `consultationSteps` renderer: project queries first, then one
query per routed design domain, reads only where applicability fits, at most two per domain and four total.
All queries, returned rows, reads and answers are retained; procedure deviations remain visible and never cause
answer-quality retries. Eight questions made a second project query after the design-domain queries. Their
answers remain in the primary analysis, and their records name this ordering deviation; they are not presented
as fully compliant executions of the consultation procedure. All treatment queries used hybrid retrieval with
cross-encoder reranking, and no held-out entry was returned.

Both retained snapshots exclude every held-out entry, including unselected entries. They retain production
vectors for unchanged entries, with held-out vectors removed and metadata bound to the snapshot hashes.
Source coverage counts a read of the source entry or a sibling with the same cited file and source-segment
prefix; a returned row alone is insufficient. An own held-out entry is refused as leakage.

Machine judging uses the frozen rubric and seeded blind order across all 60 primary answers. The independent
review sample is the first ten judgments ranked by `SHA256(JSON.stringify([seed, "operator-stage2", id, arm]))`.
Its packet supplies both answers for each sampled question, labelled target and comparison without arm names
or machine verdicts. Only the ten sampled target judgments determine the registered disagreement count; the
comparison answers provide the context requested by the operator. More than two disagreements makes the stage
inconclusive. The delegated Claude review completed on 2026-10-30: 2 correct, 6 partly, 1 wrong and 1 unsupported,
versus the machine's 0 correct, 7 partly, 2 wrong and 1 unsupported for those same targets. There are exactly
two disagreements, so adjudication passes. Every question, key, source line and both answers match the sealed
pre-review packet. The independent sample tests the judgment reliability gate; it does not replace selected
machine verdicts in the full paired totals. The comparison-answer notes likewise do not change the scoring.

The decision rule stays **at least six net additional correct answers and no more than two additional wrong
answers**. With independent review complete and within the disagreement limit, the project half passes this rule.
Reported model cost retains the USD 20 ceiling and each call the 180-second cap. Dollar cost unreported by Codex
remains unknown. One retry is allowed only for a transport or schema failure, with both attempts retained.

## Recomputed record

Run `node docs/research/design-map-retest/verify.mjs`. It verifies every earlier checkpoint and recomputes the
figures below from committed aggregates. Add `--private "$STUDY"` to verify sealed artifact bytes, actual answers,
blind-judge inputs, query logs, retained closed answers and the review packet. Hashes bind private evidence;
they do not independently establish source truth.

<!-- BEGIN RECOMPUTED -->
Seed: `design-map-retest-20261028`. Fresh Stage 0: **passed**. Map drift: **none**.

| Half | Frozen questions | Question SHA-256 |
|---|---:|---|
| project | 40 | `ebb2bba8c54a0e98bce69f8dfad61b62164f10f771358b603b9686a582540070` |
| design | 40 | `f75b90139d0e80f294961a8232a9095e9f9f8da1446024fecaa9c6722a6c40c2` |

| Design pilot | Correct | Partly | Wrong | Unsupported |
|---|---:|---:|---:|---:|
| Machine | 7 | 3 | 0 | 0 |
| Delegated review | 8 | 2 | 0 | 0 |

Design review: 10 / 10; disagreements: 1; adjudication: **passed**; verdict: **null, no headroom**. Design paired answers: 0 / 60.

Project primary answers: 60 / 60; judgments: 60 / 60; independent reviews: 10 / 10.

| Project arm | Correct | Partly | Wrong | Unsupported | Ungraded | Missing |
|---|---:|---:|---:|---:|---:|---:|
| closed | 0 | 20 | 7 | 3 | 0 | 0 |
| retrieval | 9 | 14 | 5 | 2 | 0 | 0 |

Net correct: 9; additional wrong: -2; machine six-net-correct rule: **passed**.

| Project review sample | Correct | Partly | Wrong | Unsupported |
|---|---:|---:|---:|---:|
| Machine | 0 | 7 | 2 | 1 |
| Delegated review | 2 | 6 | 1 | 1 |

Project review: 10 / 10; disagreements: 2; adjudication: **passed**; verdict: **passed, eligible for stage 3**.

Treatment queries: 134; reads: 83; source-segment sibling reads: 8 / 30; questions with procedure deviations: 8.

Sensitivity: four original BM25 answers retained, excluded from primary scoring and unjudged. Substituting their unknown verdicts gives net-correct bounds 8 to 12 and additional-wrong bounds -3 to 1; this is not a BM25 effect estimate.

| Half | Live hash | Snapshot entries / excluded |
|---|---|---:|
| project | `70b902145040fec1ff777e9bfd00dbdbd8c0042c9cb8b715060c5f89ec972008` | 14628 / 1625 |
| design | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` | 15365 / 1707 |

New calls: 56 answer, 60 judge; retries: 0.

New reported cost: USD 0.464161; prior reported cost: USD 0.727343. Unknown dollar cost: 56 new calls and 28 prior calls.

Private artifacts sealed: 1127. Completed review SHA-256: `f24813aae5f5b09d080fc93099c45f32b83866c83d0f405a5755a5f42fbff11b`.

Pre-review packet SHA-256: `a92ffba0b764f5cfe9c27abe127eccf574fa0661c50187dbea334201930ff8f3`.
<!-- END RECOMPUTED -->

## Decision

**Design map: null, no headroom. Project map: passed, eligible for Stage 3.** Both verdicts include the registered
independent review gate. The completed review clears the handoff route and satisfies AC1's substantive scope;
task closure is conditional on final-head CI and merge.

RS-MVNHYCNU96A6 owns the real-world arm and may enroll the project half only; this report neither runs that arm
nor establishes a delivery benefit. The project pass describes these 30 questions, pinned answer model and map
hashes under the recorded recovery disposition. The four replaced BM25 answers, their sensitivity bounds, eight
consultation-order deviations and delegated-review provenance remain limitations of the result. Lesson: none.
