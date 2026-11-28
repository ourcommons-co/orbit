# Registered design-map re-test: project headroom established; provider stop

[Documentation index](../../README.md) · [Registered protocol](../design-map-test-validity.md#re-test-design) ·
[First Stage 0 stop](stage0-report.md) · [Earlier pilot checkpoint](resume-report.md)

Task RS-MVROX0IJ1PPB, continuation 2026-10-30. **The project pilot passes Stage 1: the supplied operator review
has exactly two disagreements with the blind judge, within the registered limit.** The operator also supplied
the nine needed book sources, which are copied and converted privately. Before any new model call, the pinned
answer provider reported a headroom block: Codex's seven-day allowance was 100 percent used. The task requires
stopping there. The design pilot and both paired stages remain unrun; no effect verdict is available.

The obsolete source-access and review route is cleared. The task remains open, BLOCKED, with owner operator and
stream needs_operator for the new provider-headroom condition. AC1 remains substantively open despite its
structural check passing. No protocol rule, pinned model, frozen project question or earlier judgment changed.

[continuation.json](continuation.json) publishes counts, hashes, verdicts and gate evidence;
[continuation-model-digests.json](continuation-model-digests.json) records fresh model-file hashes.
Product questions, keys, answers, operator notes, raw review save, book names and text remain private. Both earlier
reports and aggregate records remain reproducible through the [verifier](verify.mjs).

## Stage 0: fresh verification after the supplied prerequisites

Stage 0 now passes. `PRODUCT`, `STUDY`, `DESIGN` and `PROJECT_MAP` below denote private locations; no product
identity is published. Commands ran from the product root through child processes where the registration requires
it. Orbit work remained in the assigned worktree, rebased onto `origin/main` before continuing. Every CLI search
used `ORBIT_DESIGN_MAP_SESSION=22512ab9-eb4d-4015-93a3-6aa7d74ec564`.

| Registered precondition | Verification command or record | Result |
|---|---|---|
| Operator names the adopting repository | Retained private `manifest.json`; `node docs/research/design-map-retest/verify.mjs --private "$STUDY"` | Pass; unchanged nomination |
| Configuration names both maps and a query log | `orbit config check "$PRODUCT"`; inspect `.orbit/config.json` for `designMap.dir`, `projectMap.dir`, `designMap.log` | Pass; exit 0 and all three keys present |
| Project search exposes applicability | `orbit design-map search --map project --hybrid --rerank 'Prefer explicit verification before changing a production workflow' --json` | Pass; 20 rows with `applies_when`, one logged search |
| Design search exposes applicability | Same command with `--map design` | Pass; 20 rows with `applies_when`, one logged search |
| Production consultation renders | `<backlog cli> list --json` piped unchanged to `node "$ORBIT_HOME/ops/task_brief.mjs" "$TASK_ID" --design-map "$PRODUCT"` | Pass; a real bugfix renders all four steps and three required domains |
| Live map hashes, splits and held-out lists | Read-only Node command in the [first record](stage0-report.md#stage-0-commands-and-evidence), using `readMap(dir, {record:false})`, `mapHash` and seeded split reproduction | Pass; zero faults, every held-out code exists, both splits reproduced |
| Production retrieval and model digests | Inspect resolved `loadProject(PRODUCT).designMap`, session-filtered query-log rows, and SHA-256 of cached model snapshot files | Pass; E5, local MiniLM, window 50; Jev disabled |
| Provider headroom, required before new calls | `orbit chain headroom --json --provider codex`; same for `claude` | Codex exits 1 with `headroom-quota`; Claude exits 0 with no block |

The validation worktree revision is `7f6e79afcfed25435b4ee1c723ccacf5fb911ca6`. The backlog still has 80 rows, all with a
kind: 38 bugfix, 26 feature, 13 docs, 2 refactor and 1 ops-view. The 13 optional routes are docs. Both searches
report `cross-encoder`; Jev is disabled in the adopting repository, so these are not fallback events. The configured
production retrieval was retained. The two searches are precondition probes, not paired-arm exposures.

Both current live hashes and held-out lists match the earlier stages; there is no drift. The original Stage 1
hashes remain attached to the existing pilot and design preparation. Stage 2 has no map hash because it did not
start. Recheck hashes and splits again before any later stage; a change requires recorded drift and re-verification.

## Stage 1: supplied review establishes project headroom

The seed remains `design-map-retest-20261028`. The existing 40 project questions remain frozen under their original
hash: the first ten are the pilot and the next 30 are reserved. Selection is the registered ascending
`SHA256(JSON.stringify([seed, code]))` over held-out decisions and incidents. Author sessions received cited source
passages with line numbers, without entry titles, directives or `eval_queries`, and never answered study questions.
The source-based design selection still has 208 eligible held-out fourth-intake entries; no candidate was replaced
or excluded during this continuation.

The pinned answer model remains **`gpt-6.1-sol`, high effort**, matching the adopting program's recorded Codex lane.
The author and other-provider blind judge remain **`claude-sonnet-5-5`, high effort**. The earlier ten answers each
ran in a fresh empty-directory session with tools, MCP, user configuration and repository instructions disabled.
Judges saw only question, frozen key and answer. The earlier verifier continues to check the freeze, isolation,
session uniqueness, attempts and original machine judgments.

The machine score is unchanged: **0 correct, 8 partly, 2 wrong, 0 unsupported**. The supplied independent operator
review is **1 correct, 8 partly, 1 wrong, 0 unsupported**. The ten-item sample order is
`SHA256(JSON.stringify([seed, "operator-stage1", id]))`. There are **exactly two disagreements**: one machine
`wrong` becomes operator `partly`, and one machine `partly` becomes operator `correct`. The registered rule makes
a stage inconclusive only with **more than two** disagreements. The adjudication therefore passes, and the pilot's
0/10 machine score is below the **7-of-10 stop**. The operator's 1/10 score is also below that stop. Project
headroom is established; the machine results are preserved rather than overwritten by the sampled review.

The operator's free-text notes, their mapped enums and raw save remain private. The final review item's answer,
which the operator accidentally edited, was restored from the original answer before this continuation. All ten
reviewed answers now match their sealed answer hashes. The original unfilled packet was reconstructed from its
unchanged fields, checked byte-for-byte against its previously committed digest, and preserved separately so the
earlier checkpoint remains verifiable. This is preservation of a known artifact, not a new adjudication.

For the design half, all nine supplied originals were copied into separate new empty private directories before
conversion. PDF text extraction, EPUB spine-order XHTML stripping and unencrypted PalmDOC decompression produced
nine text files; every Python process used isolated mode. The public record contains anonymous source IDs, byte
counts, line counts and input/output hashes only. **Conversion does not establish that a cited passage was located.**
Passage matching, source-grounded question authoring and the design freeze remain unrun because the provider block
was observed before any new study model call. The design pilot's correct count is null, not zero. On resumption,
locate each passage in its converted source before authoring; an unlocated passage gets the prescribed exclusion
reason and the next seeded candidate, all before any design answer.

## Stage 2: eligible project half stopped before paired answers

The project half is now eligible for Stage 2, but the provider-headroom stop prevents its first pair. Its 30
reserved pairs remain frozen and unrun. The design half has no frozen questions and cannot enter Stage 2.
Each half has **60 unrun paired-answer slots**, zero paired judgments, zero treatment queries or reads, and a null
Stage 2 map hash. No retrieval snapshot was built. Missing results are explicit, not scored as failures.

At 2026-10-30T07:02:59.350Z, `orbit chain headroom --json --provider codex` reported the seven-day allowance at
100 percent and a quota block, with reset reported as **2026-11-04T10:08:40Z**. The final precondition record
confirmed that block. No new author, answering or judging session launched. No retry, provider substitution,
additional purchase or budget increase was attempted. The existing USD 20 reported-cost ceiling and 180-second
per-call cap remain; the previous ten Codex calls still have unknown dollar cost.

Once headroom is available, retain the frozen project set, all attempts and supplied review. Re-verify the
preconditions and map hashes before running its 30 pairs with alternating arm order, the full production routed
consultation procedure, hybrid search and reranking over snapshots excluding held-out entries, and recorded
queries, returned codes, reads and source/sibling hits. A held-out-entry retrieval remains leakage and is refused.
A seeded ten-judgment independent operator review is still required for Stage 2. The registered verdict requires
**at least six net additional correct answers and no more than two additional wrong answers**.

## Recomputed record

Run `node docs/research/design-map-retest/verify.mjs`. It checks both preserved checkpoints and recomputes the
current report from committed result files: operator/machine verdict counts, disagreements, the headroom gate,
source counts, missing slots and hashes. With `--private "$STUDY"`, it additionally checks sealed file bytes,
original pilot provenance, reviewed answer integrity, fresh command records, map metadata, logged rerankers,
converted source digests and the provider refusal. Public hashes cannot independently establish private source truth.

<!-- BEGIN RECOMPUTED -->
Seed: `design-map-retest-20261028`. Continuation Stage 0: **passed**. Map drift: **none**.

Backlog rows: 80; missing kind: 0; optional docs routes: 13.

| Project pilot judge | Correct | Partly | Wrong | Unsupported |
|---|---:|---:|---:|---:|
| Machine | 0 | 8 | 2 | 0 |
| Operator | 1 | 8 | 1 | 0 |

Operator reviews: 10 / 10; disagreements: 2. Adjudication: **passed** (more than two is inconclusive).

| Half | Frozen questions | Pilot answers / missing | Paired answers / unrun slots | Verdict |
|---|---:|---:|---:|---|
| project | 40 | 10 / 0 | 0 / 60 | headroom established; paired stage blocked by provider headroom |
| design | 0 | 0 / 10 | 0 / 60 | not measured; provider headroom block |

| Half | Current live entry hash | Frozen question file SHA-256 |
|---|---|---|
| project | `70b902145040fec1ff777e9bfd00dbdbd8c0042c9cb8b715060c5f89ec972008` | `ebb2bba8c54a0e98bce69f8dfad61b62164f10f771358b603b9686a582540070` |
| design | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` | unset |

Sources: 9 supplied; 9 privately converted; 0 passages located before the stop.

New calls: 0 author, 0 answer, 0 judge; retries: 0. Provider blocks: 1.

Codex 7d usage: 100%; reported reset: 2026-11-04T10:08:40Z.

Previous reported model cost: USD 0.415182; 10 calls still have unknown dollar cost. New reported model cost: USD 0.000000.

Continuation private artifacts sealed: 55.
<!-- END RECOMPUTED -->

## Decision

**Project map: headroom established, paired effect unmeasured. Design map: unmeasured.** Neither result authorizes
RS-MVNHYCNU96A6's real-world arm. The provider stop is an execution limit, not a scientific null or positive effect.
The supplied review and sources resolve the old route. The task stays open in the operator's needs_operator stream,
BLOCKED for provider headroom; AC1 remains open, and no closure is proposed. No protocol amendment, post-outcome
resampling, replacement provider, duplicate found-work task or substitute operator judgment was introduced.
