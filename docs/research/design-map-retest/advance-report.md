# Registered design-map re-test: design pilot ceiling; nonconforming paired stop

[Documentation index](../../README.md) · [Registered protocol](../design-map-test-validity.md#re-test-design) ·
[First Stage 0 stop](stage0-report.md) · [Project pilot](resume-report.md) ·
[Earlier provider stop](continuation-report.md)

Task RS-MVROX0IJ1PPB, resumed 2026-10-30 after the operator restored provider headroom. **The design pilot scored
7 correct and 3 partly correct, reaching the registered 7-of-10 ceiling.** Its paired stage stays unrun. The
project half retains its established headroom and its original 30 reserved questions. Four project pairs were
exposed through an unintended BM25 fallback and are nonconforming. The run stopped with 52 paired-answer slots
and all 60 paired judgments missing. The task is routed to the operator for a protocol decision. Independent
operator review of the design judgments remains required; a machine score alone does not discharge that gate. AC1 remains open.

The [aggregate record](advance.json) contains counts, hashes, verdicts and per-question retrieval
records with hashed queries and codes. All questions, keys, answers, book passages, source identities, product
content and operator review packets remain in the private study. The previous three checkpoints remain intact.
No protocol rule, pinned model, existing question or previous judgment was changed.

## Stage 0: fresh preconditions and map drift

Stage 0 now passes. `PRODUCT`, `STUDY`, `DESIGN` and `PROJECT_MAP` denote private locations. The recorded commands
ran from the product root where required; Orbit edits remained in the assigned worktree. CLI probes used
`ORBIT_DESIGN_MAP_SESSION=113c2f8f-6307-41d6-990b-e84a728bf52b`.

| Precondition | Command or record | Result |
|---|---|---|
| Operator nomination and retained evidence | Private `manifest.json`; `node docs/research/design-map-retest/verify.mjs --private "$STUDY"` | Existing nomination and sealed checkpoints verify |
| Configuration names both maps and the log | `orbit config check "$PRODUCT"`; inspect `designMap.dir`, `projectMap.dir`, `designMap.log` | Exit 0; all three present |
| Project search returns applicability | `orbit design-map search --map project --hybrid --rerank 'Prefer explicit verification before changing a production workflow' --json` | 20 rows with `applies_when`; logged |
| Design search returns applicability | Same command with `--map design` | 20 rows with `applies_when`; logged |
| Production routed consultation renders | `<backlog cli> list --json` piped unchanged to `node "$ORBIT_HOME/ops/task_brief.mjs" "$TASK_ID" --design-map "$PRODUCT"` | A real bugfix renders all four steps and three required domains |
| Hashes, split and held-out membership | Private Stage 0 command uses `readMap(dir, {record:false})`, `mapHash`, and seeded split reproduction, as in the [original commands](stage0-report.md#stage-0-commands-and-evidence) | No faults; both splits reproduced; no drift |
| Production retrieval and model digests | Resolve `loadProject(PRODUCT).designMap`; inspect session-filtered query logs; SHA-256 cached model files | E5, MiniLM cross-encoder, window 50; Jev disabled; [model digests](advance-model-digests.json) retained |
| Provider headroom | `orbit chain headroom --json --provider codex`; same for `claude`, repeated before each model call | Fresh preconditions have no block; per-call records retained privately |

All 80 open backlog rows have kinds: 38 bugfix, 26 feature, 13 docs, 2 refactor and 1 ops-view. Only the 13 docs
routes are optional. Both live hashes and held-out lists equal the previous checkpoint. Stage 1 records these
hashes with the design freeze; Stage 2 rechecks them and reproduces both splits before building its snapshots.
The precondition probes and retrieval preflight are separate from treatment observations.

## Stage 1: design ceiling; project headroom preserved

Selection uses seed `design-map-retest-20261028` and ascending
`SHA256(JSON.stringify([seed, code]))`, with ten pilot and 30 reserved questions per half. The design selection
retains the first 40 of 208 eligible held-out fourth-intake entries, with no exclusions or replacements. All nine
supplied sources remain private. Their converted line numbering differs from the map's original citations, so
passages were located in the supplied texts and their converted line spans retained with the original citations.
Four separate author sessions received those numbered source passages, without entry titles, directives or
`eval_queries`. They wrote questions and keys and never answered study questions. All 40 questions and keys were
frozen before the first design answer.

The answer model remains **`gpt-6.1-sol`, high effort**; author and other-provider judge remain
**`claude-sonnet-5-5`, high effort**. Each pilot answer used a fresh empty-directory session with tools, MCP, user
configuration and repository instructions disabled. Each blind judge received only the question, key and answer,
using the registered correct/partly/wrong/unsupported rubric. Attempts and raw outputs are retained.

The design machine score is **7 correct, 3 partly, 0 wrong, 0 unsupported**. Seven reaches the registered ceiling,
so its 30 paired questions stay unrun. The seeded ten-item independent operator review packet is ready privately
and unfilled. Until that review supplies the disagreement count, the design result is a **machine no-headroom
result pending adjudication**, not a final adjudicated null.

The project pilot remains **0 correct, 8 partly, 2 wrong** by the machine and **1 correct, 8 partly, 1 wrong** by
the operator. There are exactly two disagreements, within the registered limit, and both scores are below seven.
Those ten answers, their review and the frozen 40-question file remain unchanged; project Stage 2 eligibility is preserved.

## Stage 2: four project pairs exposed without the registered retrieval

The project continuation uses the original 30 reserved questions. Each question has separate closed-book and
retrieval sessions, with the same pinned model and effort, starting closed-book on the first reserved question
and alternating order thereafter. Before any paired answer, routing was fixed by source kind: incidents use the
adopting repository's production bugfix route and decisions its feature route. The production
`consultationSteps` renderer supplies the procedure without changing its query, applicability, read or stop rules.
The route plan and prompts are retained privately. This operational choice is not a resampling or a changed
success threshold.

The treatment exposed only the production MCP `search` and `get` tools with the query log enabled. It was intended
to use hybrid search with the local cross-encoder, but its private launch omitted the configured
`ORBIT_DESIGN_MAP_RUNTIME` environment setting. The server therefore returned BM25-only rows and degraded-retrieval
notices; every treatment query logged a null reranker. The initial snapshot preflight checked returned rows and
tool availability but failed to reject that degradation. The live CLI probes had passed because they discover the
default runtime manifest independently. This is a harness error, not evidence against the map or its content.

Both snapshots exclude **all** held-out entries, including entries outside the selected 40. Lexical indexes are rebuilt; unchanged entries retain their production embedding vectors, with
held-out rows removed and metadata bound to the new entry hashes. Snapshot hashes, split evidence and vector
counts are recorded. One local snapshot-preparation error omitted required vector-reader arguments; it was fixed
before the snapshot freeze or any paired answer, and the failed preparation script is preserved. It consumed no
model attempt.

Every query, returned code, read and answer is retained privately. Public per-question records hash the queries
and codes and retain their counts and verdicts. A source hit requires a read of the source entry or a sibling with
the same cited file and source-segment prefix; a returned row alone does not count as a read. Retrieval of an own
held-out entry is refused as leakage. Procedure deviations remain explicit and do not trigger answer-quality
retries. No paired answer was judged after the exposure failure was found. The frozen blind-judgment plan and
required independent operator sample remain unrun. The rule remains **at least six net additional correct answers
and no more than two additional wrong answers**.

<!-- EXECUTION STATUS -->
Four pairs (eight answers) are retained as exposed, nonconforming observations; the remaining 26 pairs and all
paired judgments are unrun. The retrieval records also retain the agents' late second project queries, after
routed design-domain queries. Neither deviation is hidden by scoring these answers as a registered treatment.
The source/sibling-read figures below describe the degraded attempts only.

Further model calls were stopped. A read-only recovery probe supplied the existing configured runtime manifest
and verified `cross-encoder` for both snapshots, with no new model call. It does not repair the exposed results.
The private launch remains stopped; none of the four completed treatment answers was replaced. BM25 returned
usable rows and each answer completed, so these were not relabelled as transport or schema failures to obtain a
retry. The registration authorizes no post-exposure replacement or rule amendment within this study. The operator
must decide the disposition of this nonconforming stage; a fresh study, if wanted, needs a new registration.

No provider block or cost-cap stop occurred. Headroom was checked before every call. The USD 20 reported-cost
ceiling and 180-second per-call cap were retained; Codex dollar cost remains unknown and is not treated as zero.
<!-- END EXECUTION STATUS -->

## Recomputed record

Run `node docs/research/design-map-retest/verify.mjs`. It verifies the preserved checkpoints and recomputes this
report from committed aggregates, including the pilot threshold, paired counts, source/sibling reads, missing
slots, hashes and costs. With `--private "$STUDY"`, it also verifies the sealed private artifacts, source-grounded
freeze, isolated launches and snapshots excluding held-out entries. Published hashes bind private evidence;
they do not independently prove its source truth.

<!-- BEGIN RECOMPUTED -->
Seed: `design-map-retest-20261028`. Fresh Stage 0: **passed**. Map drift: **none**.

| Half | Frozen questions | Question SHA-256 |
|---|---:|---|
| project | 40 | `ebb2bba8c54a0e98bce69f8dfad61b62164f10f771358b603b9686a582540070` |
| design | 40 | `f75b90139d0e80f294961a8232a9095e9f9f8da1446024fecaa9c6722a6c40c2` |

| Pilot | Correct | Partly | Wrong | Unsupported | Independent reviews |
|---|---:|---:|---:|---:|---:|
| project (machine, preserved) | 0 | 8 | 2 | 0 | 10 / 10 |
| design (machine) | 7 | 3 | 0 | 0 | 0 / 10 |

Design sources: 9 supplied; 9 converted; 40 passages located. Design paired answers: 0 / 60 (machine ceiling stop).

Project paired answers: 8 / 60; judgments: 0 / 60; independent reviews: 0 / 10.

| Project paired arm | Correct | Partly | Wrong | Unsupported | Ungraded answers | Missing answers |
|---|---:|---:|---:|---:|---:|---:|
| closed | 0 | 0 | 0 | 0 | 4 | 26 |
| retrieval | 0 | 0 | 0 | 0 | 4 | 26 |

Net correct: unmeasured; additional wrong: unmeasured; machine six-net-correct rule: unmeasured.

Treatment queries: 19; reads: 9; questions with a source-segment sibling read: 1 / 30; questions with protocol faults: 4.

Protocol: **nonconforming; stopped**; 4 exposed pairs used BM25 without reranking. Recovery probe: both cross-encoders; zero model calls.

| Half | Live hash | Snapshot entries / excluded |
|---|---|---:|
| project | `70b902145040fec1ff777e9bfd00dbdbd8c0042c9cb8b715060c5f89ec972008` | 14628 / 1625 |
| design | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` | 15365 / 1707 |

New calls: 4 author, 18 answer, 10 judge; retries: 0.

New reported cost: USD 0.312161; prior reported cost: USD 0.415182. Unknown dollar cost: 18 new calls and 10 prior calls.

Private artifacts sealed: 350.
<!-- END RECOMPUTED -->

## Decision

**Design map: machine no-headroom result, independent operator review pending. Project map: headroom established;
paired stage nonconforming and unmeasured.** Neither half authorizes the real-world arm in RS-MVNHYCNU96A6. The
task is routed `product` to the operator for the recorded `rule-clash`, with the design review also outstanding.
It remains open; AC1's structure can pass while its independent adjudication and paired-result substance remain incomplete.
The registered review gate cannot be replaced by another model or a yolo decision. No protocol amendment,
post-outcome resampling, replacement provider or task closure is proposed. Lesson: none.
