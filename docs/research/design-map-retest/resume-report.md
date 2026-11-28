# Registered design-map re-test: project pilot measured, review pending

[Documentation index](../../README.md) · [Registered protocol](../design-map-test-validity.md#re-test-design) ·
[Earlier Stage 0 stop](stage0-report.md)

Historical checkpoint before the supplied operator review and sources; see the [current report](../design-map-retest.md).

Task RS-MVROX0IJ1PPB, resumed 2026-10-30. **Stage 0 now passes. The project pilot's blind machine score is
0 correct out of 10; operator adjudication is outstanding.** The design half could not start question authoring
because its cited book files were not located on this machine. Neither half has a final headroom or effect
verdict. Stage 2 remains unrun. The task is routed to `ops` with `access:` for source access and the registered
operator review, and remains open. No registered rule changed.

The earlier stop, its 25 sealed private artifacts and its original aggregate files are retained. The new
[resume.json](resume.json) contains counts, hashes, machine verdicts and gate outcomes only;
[resume-model-digests.json](resume-model-digests.json) records freshly checked model-file digests.
Product questions, keys, answers, source text, entry codes, configuration and identity remain in the private
study folder beside the earlier manifest. The resume folder and review-packet locator are in the dispatch log.

## Stage 0: re-verified commands and evidence

`PRODUCT`, `STUDY`, `DESIGN` and `PROJECT_MAP` below denote the private checkout, study folder and configured map
roots. Commands ran from the product root where the registration requires it, through child processes. Orbit
work stayed in the assigned worktree. Every CLI search used
`ORBIT_DESIGN_MAP_SESSION=c63fce86-28aa-4816-a767-f8764edd9f4c`.

| Registered precondition | Verification command or record | Result |
|---|---|---|
| Operator names the repository | Dispatch nomination and the retained private `manifest.json`; `node docs/research/design-map-retest/verify.mjs --private "$STUDY"` | Pass; unchanged nomination |
| Configuration names both maps and a query log | `orbit config check "$PRODUCT"`; inspect `.orbit/config.json` for `designMap.dir`, `projectMap.dir`, `designMap.log` | Pass; exit 0 and all three keys present |
| Project search exposes applicability | `orbit design-map search --map project --hybrid --rerank 'Prefer explicit verification before changing a production workflow' --json` | Pass; 20 rows, all with `applies_when`, one logged search |
| Design search exposes applicability | Same command with `--map design` | Pass; 20 rows, all with `applies_when`, one logged search |
| Production consultation renders | `<backlog cli> list --json` piped unchanged to `node "$ORBIT_HOME/ops/task_brief.mjs" "$TASK_ID" --design-map "$PRODUCT"` | Pass; a real bugfix renders the full four-step procedure and three required domains |
| Live hashes, splits and held-out lists | The read-only Node command in the [earlier record](stage0-report.md#stage-0-commands-and-evidence), using `readMap(dir, {record:false})`, `mapHash` and the seeded split formula | Pass; zero validation faults, every held-out code exists, both splits reproduced |
| Production retrieval and model digests | Inspect resolved `loadProject(PRODUCT).designMap`, session-filtered query-log rows and SHA-256 of cached model snapshot files; verify the sealed artifacts | Pass; E5, local MiniLM, window 50 |

All 80 backlog rows now have a kind: 38 bugfix, 26 feature, 13 docs, 2 refactor and 1 ops-view. The 13 rows with
no required domains are docs, for which consultation is optional. The real bugfix's rendered procedure requires
project lookup first, one query per routed domain, applicability filtering, no more than two reads per domain
and four overall, and stopping without rephrasing when nothing fits. The previous pointer-only behavior remains
correct for a task with neither a kind nor a required route; the adopting backlog integration now supplies kinds.

Validation used worktree head `4e0f131f3d4bccb15c5ade03f824eb2ef96038ab`; the installed command revision
recorded after the probes is `e98e1ef4bdc7a71f8078140a1fb856bff0480379`. Both searches actually report **`cross-encoder`**.
The adopter's resolved configuration still has Jev disabled; Jev 1.14 was therefore neither used nor attempted,
and these searches were not Jev fallback events. No configuration was changed to match the dispatch note's
expectation. The registered production-at-run-date rule was retained.

Both live hashes and held-out lists match the earlier attempt and registration where applicable. Stage 1
preparation hashed the entry bytes again and re-verified both splits before any answer; neither map drifted.
These searches were gate probes, not treatment exposures. Provider headroom had no block for either provider.

## Stage 1: project pilot; design sources unavailable

The seed is `design-map-retest-20261028`. Eligible held-out entries were ranked by
`SHA256(JSON.stringify([seed, code]))`: 466 project decisions/incidents and 208 fourth-intake design entries.
The first 40 project entries were retained in order, with no applicability exclusions: ten pilot questions and
30 reserved questions. Source packets preserve the cited passage, numbered source lines and full-source hash.
Four isolated author sessions received ten source packets each, with entry titles, directives and `eval_queries`
omitted. Those sessions never answered a study question. All 40 questions and keys were frozen together before
the first answer; their exact file hash is below. No question was replaced after seeing an answer or judgment.

The answer model was **`gpt-6.1-sol`, high effort**, explicitly pinned by a lane of the adopting repository's
latest recorded program. The private model plan preserves that plan and program's locations; this is a test of
that implementing model, not every model used by the product's programs. Each pilot question ran in a separate
fresh Codex session, in an empty directory, with user configuration, repository instructions, tools, MCP,
plugins and web search disabled. Launch records and raw events are retained; the verifier checks ten distinct
session IDs, the isolation flags, no tool events, and that every launch followed the freeze.

Author and judge were **`claude-sonnet-5-5`, high effort**. Each judge session received only the question, frozen
key and answer, without a condition label, retrieval trace or entry code. It used the project-knowledge pilot's
four-way rubric: correct, partly, wrong, unsupported. All ten answers were judged in seeded order. The results
are **0 correct, 8 partly, 2 wrong, 0 unsupported**. Machine scoring is below the registered **7-of-10 stop**,
but it does not yet establish a Stage 1 pass.

The required operator sample is ready privately as `operator-stage1-review.json`: ten items ordered by
`SHA256(JSON.stringify([seed, "operator-stage1", id]))`, with question, key and answer but no condition or machine
verdict. It covers all ten available judgments. **Zero operator re-judgments have been supplied.** More than two
disagreements would make the stage inconclusive, as registered. The headless run cannot supply that independent
operator judgment; no model was substituted for it. Stage 2 eligibility therefore remains pending.

For the design half, the first 40 candidates cite nine distinct book files. A search of the available local
stores did not locate those files; the exact filenames and search record are private. The map entries are
available, but neither their wording nor their `eval_queries` can substitute for the cited book passages.
No design question, key, freeze, model answer or judgment exists. Its correct count is null, not zero. The
Stage 1 map hash records preparation only. Source access must be restored before this half can be authored.

The additional model-work ceiling was set before answers at USD 20 of reported cost, with a 180-second cap
per call; Codex dollars are unreported and remain unknown. Headroom was checked before every model call.
No provider block occurred, and every call succeeded on its first attempt. The one transport/schema retry
allowance was unused. Source availability and operator review, not a provider or budget stop, limit this run.

## Stage 2: not run

Neither half has a completed Stage 1 decision. The project half's 30 reserved pairs are frozen but unrun;
the design half has no frozen questions. Each half has 60 unrun answer slots, zero consultation queries,
reads or paired judgments, and a null Stage 2 map hash. No retrieval snapshot was built and no held-out entry
was shown to an answering session. Missing pairs are not observations or scored failures.

After source access and adjudication, recheck the live hashes and splits before the next stage; record any drift.
Only a half that passes Stage 1 may run the 30 reserved pairs, alternating arm order and using the full routed
procedure over production hybrid retrieval with reranking on a snapshot excluding held-out entries. The rule
remains **at least six net additional correct answers and no more than two additional wrong answers**.

## Recomputed record

`node docs/research/design-map-retest/verify.mjs` checks the original and resumed records against their reports.
The resumed check recomputes counts and the pilot score from the committed per-question hashes and verdicts.
With `--private "$STUDY"`, it additionally verifies every sealed file's bytes, the seeded selection, question
freeze, model launches, answers, blind judgments and pending review packet. Public hashes alone cannot recover
or independently establish the truth of the private source material.

<!-- BEGIN RECOMPUTED -->
Seed: `design-map-retest-20261028`. Resumed Stage 0: **passed**.

Backlog rows: 80; missing kind: 0; without a required route: 13 (docs).

| Half | Entries / held out / eligible | Search rows / with applies_when | Frozen questions | Pilot answers / missing | Machine correct | Paired answers / unrun slots | Verdict |
|---|---:|---:|---:|---:|---:|---:|---|
| project | 16253 / 1625 / 466 | 20 / 20 | 40 | 10 / 0 | 0 | 0 / 60 | pending operator adjudication |
| design | 17072 / 1707 / 208 | 20 / 20 | 0 | 0 / 10 | not scored | 0 / 60 | blocked before question authoring |

| Half | Stage 0 and Stage 1 entry hash | Frozen question file SHA-256 |
|---|---|---|
| project | `70b902145040fec1ff777e9bfd00dbdbd8c0042c9cb8b715060c5f89ec972008` | `ebb2bba8c54a0e98bce69f8dfad61b62164f10f771358b603b9686a582540070` |
| design | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` | unset |

Project machine judgments: 0 correct; 8 partly; 2 wrong; 0 unsupported. Operator reviews: 0 / 10.

Retrieval: intfloat/e5-base-v2; cross-encoder/ms-marco-MiniLM-L-6-v2; window 50; Jev enabled: false.

Model calls: 4 author, 10 answer, 10 judge; retries: 0; provider blocks: 0.

Reported model cost: USD 0.415182; 10 calls have unknown dollar cost. Private artifacts sealed: 250.
<!-- END RECOMPUTED -->

## Decision

**Project map: pending operator adjudication. Design map: blocked before question authoring.** These are
incomplete measurements, not scientific nulls or positive effect claims. The existing task is routed to the
operator's `ops` stream with `access:` for the missing source files and review. AC1 remains open despite its
structural grep passing; the task is not closed. Neither half authorizes RS-MVNHYCNU96A6's real-world arm.

The earlier integration blocker is resolved. No protocol amendment, production configuration change,
post-outcome resampling, duplicate found-work task or substitute operator judgment was made. The next execution
must preserve the frozen project questions and all existing attempts rather than restart the pilot.
