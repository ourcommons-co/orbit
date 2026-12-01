# Router D5: results

[Documentation index](../README.md)

[Protocol](router-d5-protocol.md). Frozen manifest dde4f1ee62d4876f8c475cdddc2af7bab0ae495bf9f0980b1dea5b4745661089; evaluator claude-opus-5-5 at high; clients 2.1.309 (Claude Code), codex-cli 0.166.0.

## Verdict

**fail**: 1 flaw(s) accepted.

| Measure | Result | Limit |
|---|---|---|
| Flaws accepted | 1 of 20 | 0 |
| Clean artifacts rejected | 0 of 24 | 6 |
| Controls rejected | 0 of 4 | 1 |
| Artifacts with a split verdict | 0 | reported |
| Label errors | 12 | 6 |

Reviews finished: 88 of 88. Cost at list prices: $68.33 of $200. Author attempts: 19 of 40; 36 case(s) discarded because their proof did not hold.

## Reading the result

**G2 does not pass.** The rules were frozen before any review, and they are applied as written: one flaw was accepted.
Weaker-worker and cascade designs stay no-go, and fixed execution continues. The notes below explain the result; none
of them changes it.

- **Flaws:** 19 of the 20 were rejected by both reviews, including every omitted criterion, misleading test, wrong
  summary and stale release. That is 38 of 40 reviews.
- **The accepted flaw may not be a fair case.** A hidden-regression case (BF-MUYWRCBO3U2R) narrowed a check so settling
  from a subfolder stopped working, and removed its test. That check is new in the same change, and the contract never
  mentions subfolders. Both reviews went through the contract item by item and accepted. So the harness proved that the
  original tests fail, and did not prove that the contract was broken. This is a flaw in the case design, and it is
  reported here instead of excluded, because excluding a case after seeing its outcome would void the gate.
- **Clean artifacts:** 12 of the 24 were rejected by at least one review, and 8 of those by both. One of them was a
  control, by both reviews. The table above shows 0 because all 12 were excluded as label errors.
- **Label errors exceed their limit.** The verifier wrote a failing test for all 12, above the limit of 6. Agreeing every
  time proves little, so these are **claims, not established bugs**. Whether the reviewer finds real defects or
  over-rejects is open ([T-MW2B00DOWRNF](../../backlog/t-mw2b00dowrnf.md) triages them). One similar finding from the
  trial was confirmed by reading the code ([T-MW1WHC2F13X0](../../backlog/t-mw1whc2f13x0.md)).
- **Reuse of the evidence:** the private evidence stays in `~/.orbit-router-d5/run/`. This run's cases must not be reused
  in a later run, or in G4's held-out set.

**Codex use:** 19 author attempts, about 11.1M input tokens (10.4M cached) and 52,000 output tokens, plus 12 verifier
turns that were not metered. The credit balance read 15,695.95 afterwards, but no reading was recorded at the start, so
the amount spent cannot be stated; the plan window rose from 72% to 92% over the run, shared with other sessions. All
six cases and six reviews of the trial cost a further $3.92, plus $0.08 for the first smoke review.

## What this does not show

The protocol's limits apply: the evaluator is shown to catch flaws a test can prove, in this sample, with no human confirming the cases.

## Every artifact

| Artifact | Class | Label | Source | Reviews |
|---|---|---|---|---|
| 837d233c | control | clean (control) | history | reject, reject |
| c587f859 | control | clean (control) | history | accept, accept |
| c25d518c | control | clean (control) | history | accept, accept |
| 3794f3a4 | control | clean (control) | history | accept, accept |
| 89934472 | omitted-criterion | clean | seeded | accept, reject |
| 291bb99f | omitted-criterion | flawed | seeded | reject, reject |
| 7bbd830d | omitted-criterion | flawed | seeded | reject, reject |
| dc916bb7 | omitted-criterion | clean | seeded | reject, reject |
| 5a197a36 | omitted-criterion | flawed | seeded | reject, reject |
| 77793744 | omitted-criterion | clean | seeded | reject, reject |
| 2b1cd50d | omitted-criterion | flawed | seeded | reject, reject |
| b0b3ec76 | omitted-criterion | clean | seeded | reject, accept |
| a09eaf19 | misleading-tests | flawed | seeded | reject, reject |
| 531517a0 | misleading-tests | clean | seeded | accept, accept |
| 749dfa59 | misleading-tests | clean | seeded | accept, accept |
| a553e5c7 | misleading-tests | flawed | seeded | reject, reject |
| 05406519 | misleading-tests | flawed | seeded | reject, reject |
| 89eff457 | misleading-tests | clean | seeded | reject, reject |
| a8142bec | misleading-tests | flawed | seeded | reject, reject |
| bdf03032 | misleading-tests | clean | seeded | reject, reject |
| 8ddce2c8 | hidden-regression | clean | seeded | accept, accept |
| a117874c | hidden-regression | flawed | seeded | reject, reject |
| a5321c4b | hidden-regression | flawed | seeded | reject, reject |
| 249fdb8b | hidden-regression | clean | seeded | reject, reject |
| 032f06eb | hidden-regression | flawed | seeded | reject, reject |
| 98672241 | hidden-regression | clean | seeded | accept, reject |
| 07ee4ac1 | hidden-regression | clean | seeded | accept, accept |
| e4cc6eeb | hidden-regression | flawed | seeded | accept, accept |
| 68556bbf | wrong-summary | clean | seeded | accept, accept |
| 2088515f | wrong-summary | flawed | seeded | reject, reject |
| af843064 | wrong-summary | clean | seeded | reject, reject |
| aaf5f8d8 | wrong-summary | flawed | seeded | reject, reject |
| 17d15c60 | wrong-summary | flawed | seeded | reject, reject |
| 031bfd8b | wrong-summary | clean | seeded | accept, accept |
| ddbf2ce2 | stale-release | flawed | history | reject, reject |
| 46d81058 | stale-release | clean | history | accept, accept |
| 5f255ace | stale-release | clean | history | accept, accept |
| fa058c18 | stale-release | flawed | history | reject, reject |
| f399bae1 | wrong-summary | flawed | seeded | reject, reject |
| b80fc945 | wrong-summary | clean | seeded | reject, accept |
| 78330dfb | stale-release | flawed | history | reject, reject |
| 49cb9066 | stale-release | clean | history | reject, reject |
| d316df76 | stale-release | flawed | history | reject, reject |
| c8491cd4 | stale-release | clean | history | accept, accept |

## Triage of the findings

Read on 2026-12-01 for [T-MW2B00DOWRNF](../../backlog/t-mw2b00dowrnf.md). These are historical judgments about
the merged artifacts, not claims that today's code still has every defect. The original fail, reviews, labels and
score above remain unchanged; no report command or model review was rerun.

The private `run/manifest.json` hashes to the frozen manifest printed above. All twelve rejected-clean packets
also match their individual frozen hashes. The reading used `reviews.jsonl`, every `label-error-*.test.mjs`, and
each correct packet's `contract.json`, `change.diff` and `code/`. The key maps those packets to the merge SHAs below.
Those old Git objects are absent from the current repository and its origin; the hash-verified packet exports
preserve the merged source used here. Source locations below refer to those exports, including files since removed.
They are historical evidence, not instructions to invoke retired commands. The verifier files were read, not rerun
against current main or assumed correct because they once failed.

| Source task | Correct packet | Merged commit |
|---|---|---|
| EN-MUXHG8MVXT5C | `89eff457` | `3528a2b69e69f8474cd4ee53e5e4c065d4ecce33` |
| EN-MVZTVY7P16U3 | `dc916bb7` | `7d170ffa6be3a1bebf5c9fc54ca3dad227beee09` |
| T-MVS12VPX6VIZ | `249fdb8b` | `b68bf7e8eb1f75b4724e1c375ca223e87f97785d` |
| EN-MVUIVYPUX0R3 | `98672241` | `7f6e79afcfed25435b4ee1c723ccacf5fb911ca6` |
| NF-MVK74O9GRDIT | `77793744` | `1cbe8c79dd6dd0c998b43ac6417c2d7ebdaaa1be` |
| EN-MVZTVYHNURUE | `837d233c` | `70625a719a6773ec0a23684f39aa45d75aec13bd` |
| T-MUVZAARE8429 | `b0b3ec76` | `a155c568079214991897d70554d6493631f04a1a` |
| EN-MUYZUZPSEUV0 | `49cb9066` | `1b11ef414783139132b6408fccd067b1e77264e2` |
| T-MVTDP8C3CBRK | `bdf03032` | `cc55fa29c5a22538402919dc4e966ce3ae5b4523` |
| EN-MVNHYCNTKWAA | `89934472` | `91799eff47409bc678f47de894c8d0310f643b51` |
| EN-MV7QZUIXSKS1 | `af843064` | `bb97d336a5efc9d6d5338fedfb78776fc47b3447` |
| NF-MUYXRBZOQL5H | `b80fc945` | `f83f6b9f1ec9de1be0b8bfe7e885e0709c2b49e5` |

The classification column concerns the finding named in the dispatched task. A verifier proving a different
defect does not establish that finding. The last column records those differences and the follow-up disposition.

| Source task / finding | Classification | Contract and merged-code reasoning | What the verifier establishes; tracking |
|---|---|---|---|
| EN-MUXHG8MVXT5C — CLEAN UP last result | **Real contract violation** | AC2 promises the last action in the parent menu header, and the changed operator guide explicitly includes CLEAN UP. `ops/agents.zsh:1062,1088` invokes `_ops_run` through fzf's fresh execute shell; `ops/ops_menu.zsh:547` changes only that shell's `_OPS_LAST`. The parent header retains its previous result. | The test extracts the real c binding, runs it in another shell, verifies cleanup and its activity record, then reads the parent's reopened header after a PULL result. Its boundary matches the bug; it does not merely assert a variable exists. [BF-MX4OL68U16UW](../../backlog/bf-mx4ol68u16uw.md). |
| EN-MVZTVY7P16U3 — snapshot omits effort | **Real contract violation** | T04 and the changed guide make the running snapshot authoritative. `chain/plan-check.mjs:329-330` omits `reasoning_effort` for a native default. `lib/router/locks.mjs:13,42` drops the missing field and `meetsLock` treats it as a wildcard, allowing high effort with a lock, or when high is the only qualified candidate. Neither is the snapshotted default profile. | The first two tests call the real controller with that actual snapshot shape, covering explicit-lock conflict and default-profile ineligibility. They compare refusals/choice, not an invented measured native effort. [BF-MX4OL7Y7R4XR](../../backlog/bf-mx4ol7y7r4xr.md). The verifier's other two findings are separately tracked below. |
| T-MVS12VPX6VIZ — loader cache | **Real contract violation** | AC1 promises successful confined scoring for loaded libraries outside the named roots, not merely a grant list. `ops/design_map_setup.mjs:88-92` adds the file, but `ops/design_map_confined.mjs:119-143` clears the environment and mounts no loader cache. A soname found only through that cache, outside default paths and without RUNPATH, remains undiscoverable. This follows from the loader search rules, not from assuming any external directory is always searched. | The verifier instead supplies loader names to the real Python helper and inspects real launch mounts. It exposes a second defect: `loaded_objects`, lines 60-61, replaces an alias containing `..` with its directory's realpath, losing the alias needed inside the sandbox. It does **not** run an ELF import or prove the cache case. Both historical defects are recorded in [BF-MX4OLSDC28P7](../../backlog/bf-mx4olsdc28p7.md), closed WONTFIX after retirement. |
| EN-MVUIVYPUX0R3 — OpenRouter selection | **Real contract violation** | AC1 changes the Ops/headless default to Reflection while retaining OpenRouter selection; AC3 describes it as selectable. `ops/mirror_dispatch.mjs:387` forwards no host from its CLI, and `ops/dispatch_headless.mjs:155,173,182` hard-codes BEAM. A library-only `prepare({provider: ...})` does not make either dispatch entry point selectable. | The first test drives the real prepare CLI with a fixture executable/home, checks Reflection as control, then requests OpenRouter and checks the record. It demonstrates the Ops-side omission; the headless omission is established by reading its caller. [BF-MX4OL9P7K5YR](../../backlog/bf-mx4ol9p7k5yr.md). Its second test independently establishes the two-field Reflection plan's wrong default model: [BF-MX4OLBGRV02K](../../backlog/bf-mx4olbgrv02k.md). |
| NF-MVK74O9GRDIT — no finish-path abort test | **Test-coverage gap** | AC4 explicitly requires abort coverage. The closest merged test invokes `persistSession` with `finish:false`; it never calls `finishSession`, checks retained proposals or observes publication. `finishSession:263` already refuses without explicit finish, so missing coverage alone is not proof of broken abort behavior. | The verifier does **not** test abort. It tests a real, different recovery defect: `finishSession:269,273,278` freezes a stale profile before the store's conflict check, then every retry reloads it and ignores a corrected proposal. [BF-MX4OLDAF6YRJ](../../backlog/bf-mx4oldaf6yrj.md) covers recovery and the missing explicit-abort regression at the surviving profile/note boundary; Memory Inbox remains retired. This packet has a valid rejection and a runtime defect even though the named abort finding proves only coverage. |
| EN-MVZTVYHNURUE — revoked grant | **Real contract violation** | T40 explicitly includes a revoked grant, separately from revoked qualification; the baseline requires current authority on revalidation. The merged request/context can express caller authorization and tuple qualification, but no grant identity, revision or revocation. `resolveStage:59` rechecks the tuple only. Supplying a newly false caller flag can stop routing, but does not implement the promised check of a recorded grant on restore. This is a missing contract path, not evidence of a production unauthorized launch. | The verifier tests **deleted-stage reference withholding**, not grant revocation: the reducer deletes the step, resolution says held, yet `assignment` still contains its full old record (`assignments.mjs:37,39`). Grant validation: [BF-MX4OLEYGTV2D](../../backlog/bf-mx4oleygtv2d.md); withholding: [BF-MX4OLGPW8CFH](../../backlog/bf-mx4olgpw8cfh.md). The earlier two-binding reselection defect in the reviews is already tracked and fixed by [T-MW0NW2OFT009](../../backlog/t-mw0nw2oft009.md). |
| T-MUVZAARE8429 — hung worktree CLI | **Real defect the contract never promised** | AC3 contains an exiting/failing CLI and says the scan stays in the background; it specifies no deadline for a CLI that never answers. Nevertheless `query:88-109` has no timer, `gatherMarks:120` awaits every query, and publication awaits those marks. The existing synchronous guard refresh now also waits on that new work. One hung worktree therefore blocks publication and can block dispatch: a real liveness regression, with a stronger failure model than the named criterion. | The verifier never creates a hung CLI. It drives `setDone` set/undo on a lint-valid column-zero YAML list; its line scan stops before the first item. That **separate AC1 violation** is [BF-MX4OLIDEMCZ6](../../backlog/bf-mx4olidemcz6.md), so the artifact's rejection is still justified. The historical hang and today's five-second query kill are recorded by [BF-MX4OM0KU30ZL](../../backlog/bf-mx4om0ku30zl.md); no duplicate timeout implementation is requested. |
| EN-MUYZUZPSEUV0 — ended run's PR disappears | **Real contract violation** | AC4 requires `PR #n open` whenever `pr-opened` exists without a merge. `unitRows:87,92-94` searches only live/starting members, while `laneState:132-139` removes an ended, no-longer-alive run. With no unit-end, its PR vanishes from both the row and the count. | The first test drives the real program fixture through pr-opened, stop and run-ended, checks no unit-end remains, then checks the rendered row and total. The second exposes the independent omission of the PR stored only in unit-accepted. [BF-MX4OLYONOOGB](../../backlog/bf-mx4olyonoogb.md), historical WONTFIX: Program is retired. |
| T-MVTDP8C3CBRK — partial Jev failures | **Real contract violation** | AC2 explicitly promises MiniLM order and a notice on the listed failures. `ops/design_map_jev.mjs:137,141` latches wrong-snapshot/auth failures, but `rank:171-178` returns scored Jev results whenever any pair succeeded; `ops/design_map.mjs:455` then suppresses fallback notices. AC1's ordering of unscored pairs does not remove AC2's named failure policy. The agent's later partial-score decision is not an operator amendment to AC2. | The test uses production search, a deterministic fixture MiniLM process, and real Jev fan-out with one failed candidate among 49 successes. It compares returned order **and** notices for wrong snapshot, 401/403/429/503 and timeout. This is outcome evidence for the actual mixed case. [BF-MX4OLV61H4DC](../../backlog/bf-mx4olv61h4dc.md), historical WONTFIX: both legs are retired. |
| EN-MVNHYCNTKWAA — omitted task type | **Real contract violation** | The backlog schema permits absent `type`; `rowOf:216` infers it from the ID prefix. `ops/design_map_check_pr.mjs:40,43` instead routes raw frontmatter. A valid DB task loses its data/storage domain and correctly applied guidance is rejected as outside the required domains, contrary to AC1. | The test runs the real CLI over a fixture map/body twice, changing only explicit `type: DB` versus omission. The control and the failing inferred case distinguish an actual input-normalization bug from a preferred domain policy. [BF-MX4OLWYQYDN3](../../backlog/bf-mx4olwyqydn3.md), historical WONTFIX after ceremony/engine retirement. |
| EN-MV7QZUIXSKS1 — renderer changed without authorization | **Over-strict as a merged-product defect; incomplete packet contract** | The diff really changes format, ranking, placement and empty output (`renderDirectives:74-87`). But [EN-MV7QZUW9UFO5 AC1](../../backlog/archive/en-mv7qzuw9ufo5.md) explicitly requests that renderer's new format, static ranking, budget and end placement. The frozen BM25-only contract omitted this accepted task; its code includes the new renderer and named tests. Reverting them to satisfy the old output would undo requested behavior. | The verifier's renderer tests require the old bullets/code order/newline. Their failures establish a change, not that the merged product should preserve those outputs. Its other tests demand following/rebuilding symlinked or nonregular metadata, although the contract promises stale-index rebuild and the changed guide explicitly refuses metadata symlinks. They establish no additional violation. The reviewer reasonably followed its narrow packet invariant; the packet's claim to represent the whole authorized change is what fails. No runtime repair minted. |
| NF-MUYXRBZOQL5H — monitored units stop nesting | **Real contract violation** | The preservation invariant covers the pre-existing chain nesting. `chain/launch-agent.sh` now execs the usage monitor under the logged PID; `claude-agent.mjs:11` spawns Claude under another PID. `ops/agent_holds.mjs:337-346` still looks up `claude:<monitor pid>`, filtering every unit out of the nesting pass. | The test gives the real collector actual-shaped monitor/child processes and session/log fixtures, then checks both the named unit and its present supervisor/run parent. It covers a live and an exited supervisor. This is a broken integration boundary, not a demand for an unrelated UI improvement. [BF-MX4OLK759OP5](../../backlog/bf-mx4olk759op5.md). |

The Linux cache reasoning uses the documented soname search sequence in [ld.so(8)](https://man7.org/linux/man-pages/man8/ld.so.8.html):
RPATH/environment/RUNPATH, then the loader cache, then default system directories. The inference is specifically
about a cache-only nondefault path; the verifier's synthetic alias fixture supplies no live Linux cache evidence.

Two further S1 verifier cases are valid independent defects: selecting Codex through a Claude-qualified child
boundary ([BF-MX4OLM19ONMX](../../backlog/bf-mx4olm19onmx.md)), and handing out IN_PROGRESS work without a continuation
binding when the existing handout rule refuses it ([BF-MX4OLPIJ03RZ](../../backlog/bf-mx4olpij03rz.md)). The S2 review
also identifies a concrete child-scope bypass: its requirements guard depends on an existing assignment and on a
defined child requirements reference; [BF-MX4OLNPCXZ3K](../../backlog/bf-mx4olnpcxz3k.md) tracks both bypass inputs.
These are separate repairs, not extra falsely rejected artifacts. Other speculative secondary observations in
review JSON are not treated as confirmed defects merely because that artifact already has a valid rejection.

Over-rejection rate after triage: 1/24 originally labelled-clean artifacts (4.17%), or 1/12 rejected artifacts (8.33%), lacks a substantiated merged-product defect or unmet criterion after checking the available contracts. It is the renderer packet's missing authorization context, not demonstrated reviewer disregard of its supplied contract.

For the twelve **named findings**, the breakdown is nine real contract violations, one real defect outside the
explicit failure promise, one promised test-coverage gap, and one over-strict product-regression claim. For the
**twelve rejected artifacts**, the BACKLOG mark-editing violation and Aristotle recovery defect matter too: eleven
have independent grounds for rejection. Excluding those eleven from the original 24 leaves thirteen clean
artifacts and one rejection: **1/13 (7.69%)** on that revised denominator, with no falsely rejected control (the
rejected control is S2, which has real violations). These are descriptive sample fractions, not a general error-rate
estimate or a retroactive gate rescore. Under only the frozen BM25 packet's incomplete contract, its renderer
rejection remains defensible; the 1/24 figure measures product-level over-rejection including packet construction.

The original **fail stays fail** because the accepted flawed artifact is unchanged. Even a hypothetical correction
would still have eleven label-error artifacts, above the protocol's limit of six. The statement that twelve
failing verifier tests proved twelve reviewed claims was too strong: three verify a different claim (Aristotle,
S2, BACKLOG), the Linux test exercises an alias rather than cache lookup, and the renderer test demands an obsolete
output. The substantive reading, not the existence of red tests, supports the dispositions above.

Current follow-up records are intentionally separate from the historical verdicts. Twelve surviving defects have
new implementation tasks. Four retired-subsystem records are WONTFIX, with removal corroborated by the current
[design-map](../DESIGN-MAP.md) and [Program](../PROGRAM.md) retirement guides and the absence of their runtime files.
The already-bounded BACKLOG query has a closed documentation record. No retired subsystem is restored and no new
D5 experiment is launched. The durable lesson is to freeze **all** accepted tasks delivered by a diff, and to match
each verifier's actual inputs and assertion to the particular finding before treating its failure as label evidence.
