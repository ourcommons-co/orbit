# Registered design-map re-test: Stage 0 blocked

[Documentation index](../../README.md) · [Registered protocol](../design-map-test-validity.md#re-test-design)

Task RS-MVROX0IJ1PPB, 2026-10-30. **The run stopped at Stage 0: the required routed consultation procedure did
not render in the named adopting repository.** No question was authored, frozen, answered or judged. Neither
half has a headroom score or an effect verdict. The task is routed to `ops` with `access:` and remains open;
the registration is unchanged. The next run must re-verify Stage 0 after the product integration is repaired.

## Stage 0: commands and evidence

The operator named the checkout in the dispatch note. Its identity, configuration, task list, selected task,
rendered brief, search output and query-log rows are sealed in a private study folder. Nothing from the product's
questions, source text, entry codes or answers is published here. The committed
[stage0.json](stage0.json) contains aggregate counts, hashes and gate outcomes;
[model-digests.json](model-digests.json) records the local retrieval model files' SHA-256 values.
The private manifest locator is retained in the dispatch session log.

In the commands below, `PRODUCT` and `STUDY` stand for the private checkout and evidence folder, `DESIGN` and
`PROJECT_MAP` for the directories resolved from its configuration, and `TASK_ID` for the real task saved in
`render-task.json`. Paths are deliberately not expanded in this report. Product commands ran with that checkout
as their working directory, through child processes; Orbit work stayed in the assigned worktree. Every search
used `ORBIT_DESIGN_MAP_SESSION=f35462a2-8b18-40d5-b046-7c3e6f73eeb9`.

| Registered precondition | Command or record checked | Result |
|---|---|---|
| Operator names the repository privately | Dispatch note; `manifest.json`; `node docs/research/design-map-retest/verify.mjs --private "$STUDY"` checks its sealed bytes and nomination | Pass |
| Configuration names the two maps and query log | `orbit config check "$PRODUCT"`; read `.orbit/config.json` and check `designMap.dir`, `projectMap.dir`, `designMap.log` (also checked by `verify.mjs --private`) | Pass; config exit 0; all three keys present |
| Production project search returns applicability | `orbit design-map search --map project --hybrid --rerank 'Prefer explicit verification before changing a production workflow' --json` | Pass; exit 0, 20 rows, all with nonempty `applies_when`; one query-log row |
| Production design search returns applicability | Same command with `--map design` | Pass; exit 0, 20 rows, all with nonempty `applies_when`; one query-log row |
| Routed consultation renders there | `<backlog cli> list --json` piped to `node "$ORBIT_HOME/ops/task_brief.mjs" "$TASK_ID" --design-map "$PRODUCT"` | **Fail**; exit 0 but only a map pointer, with no numbered consultation steps or PR-record instructions |
| Live entry hash, split and held-out list | Read-only Node command below, using `readMap`, `mapHash` and the production split formula | Pass for both maps; no validation faults; split reproduced; every held-out code exists |
| Production retrieval configuration and model digests | Read resolved `loadProject(PRODUCT).designMap`; inspect session-filtered `designMap.log`; SHA-256 the cached Hub snapshot files; `verify.mjs --private` checks the sealed record | Pass; hybrid E5 retrieval, local MiniLM reranker, window 50 |

The task-list pipeline was executed as two child commands with the first command's exact stdout passed to the
second's stdin. That preserves the task list as evidence. All 81 returned tasks lack `kind`; all 81 have no required
route under the checkout's configuration. The selected real task therefore exercised the renderer's existing
pointer-only path. In [design-map-brief.mjs](../../../lib/design-map-brief.mjs), `designMapConsultation` returns only
the pointer when both the required route and `task.kind` are absent. This is independently exercised by
[design-map-brief.test.mjs](../../../tests/design-map-brief.test.mjs). A successful command exit alone does not satisfy
the registered requirement that the procedure render. No kind was invented or injected into the task list.

The installed Orbit command and this worktree were at `90969e1d38bc315906ee0d8b13684c84a4617ad7`. The two searches
ran at 00:15:37Z and 00:16:10Z on 2026-10-30. Despite the dispatch note's expectation of Jev, this checkout does
not enable `designMap.rerank.jev`: **both query-log rows say `cross-encoder`**, with no Jev fallback. Jev's
availability in Orbit is distinct from its activation in an adopter. No config was changed for the experiment.
The search queries above are gate probes, not treatment exposures or consultation for this documentation task.

The read-only hash and split verification used the following operations from the Orbit worktree (the live
`hash` and `split` CLI verbs write indexes and were not used):

```sh
node --input-type=module - "$DESIGN" "$PROJECT_MAP" <<'JS'
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readMap, mapHash } from './ops/design_map.mjs';
const sha = x => createHash('sha256').update(x).digest('hex');
for (const dir of process.argv.slice(2)) {
  const map = readMap(dir, { record: false });
  const meta = JSON.parse(readFileSync(join(dir, 'map.json')));
  const hash = mapHash(map.files);
  assert.equal(map.faults.length, 0);
  assert.equal(hash, meta.hash);
  assert.equal(hash, meta.split_hash);
  const held = map.entries.map(e => ({ code: e.code, rank: sha(JSON.stringify([meta.seed, e.code])) }))
    .sort((a, b) => a.rank.localeCompare(b.rank) || a.code.localeCompare(b.code))
    .slice(0, Math.floor(map.entries.length * meta.held_out_pct / 100)).map(e => e.code).sort();
  assert.deepEqual(held, [...meta.held_out].sort());
  console.log(JSON.stringify({ hash, entries: map.entries.length, held_out: held.length,
    held_out_sha256: sha(JSON.stringify(held)) }));
}
JS
```

Both splits use seed 20261014 and 10 percent held out. The design hash equals the registration's live hash;
there was no registration-to-Stage-0 drift. The design eligible pool is the held-out codes starting with
`AAPM`, `AAC`, `AAPT`, `AAPW`, `BVC`, `CR`, `MSEC`, `AAEG`, `STGA` or `AIST`; the project pool is held-out entries
of kind `decision` or `incident`. The first 40 candidates per half were provisionally ranked privately by
SHA-256 of `JSON.stringify(["design-map-retest-20261028", code])` while the gates were being checked.
These are candidate entries, not frozen questions. Applicability exclusions and source-grounded question
authoring never began. No candidate selection is represented as a question-set hash.

`orbit chain headroom --json --provider codex` and the same command for `claude` both returned empty `block`
lists. The retained readings show Codex's weekly usage at 47 percent; Claude's five-hour usage at 0 percent and
weekly usage at 85 percent. The stopping reason is the missing procedure, not provider headroom or budget.
No answering or judging cost was incurred; local retrieval probes have no reported dollar cost, so that cost
is unknown. Each search and the brief render ran once, with no transport or schema retry.

## Stage 1: not run

Both pilots are missing all ten answers. Answering model, effort, judge model and frozen question-set hashes
are **unset**, not inferred from this session or substituted from an earlier study. The registered stop remains
seven or more correct out of ten, per half. Neither half has a zero score or a “no headroom” verdict.
The required operator re-judgment sample also has no judgments to review. The live map was not sampled at
Stage 1 because that stage never started; its stage hash is explicitly null in the result file.

## Stage 2: not run

Neither half passed Stage 1. Each half has 30 unrun question pairs (60 unrun answer slots), no treatment queries,
reads, answers or blind judgments, and no Stage 2 map hash. Those pairs are conditional on passing Stage 1;
they are not observations or scored failures. The registered rule remains at least six net additional correct
answers and no more than two additional wrong answers. No retrieval snapshot was built, and no held-out entry
was supplied to an answering session. A resumed attempt must recheck the live hash and split before each stage.

## Recomputed record

Run `node docs/research/design-map-retest/verify.mjs`. It asserts internal consistency and compares the following
figures with the report. It does not recover private source material from hashes or independently re-run a live
probe. With private access, append `--private "$STUDY"` to verify all sealed artifact bytes, recount the backlog
and search rows, and recompute held-out list hashes. Individual model-file digests are in the linked JSON.

<!-- BEGIN RECOMPUTED -->
Seed: `design-map-retest-20261028`. Stage 0: **blocked**.

Backlog rows: 81; missing kind: 81; without a required route: 81.

| Half | Entries | Held out | Eligible | Search rows / with applies_when | Frozen questions | Pilot answers / missing | Paired answers / unrun slots | Verdict |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| project | 16253 | 1625 | 466 | 20 / 20 | 0 | 0 / 10 | 0 / 60 | blocked at Stage 0 |
| design | 17072 | 1707 | 208 | 20 / 20 | 0 | 0 / 10 | 0 / 60 | blocked at Stage 0 |

| Half | Stage 0 entry hash | Held-out list SHA-256 |
|---|---|---|
| project | `70b902145040fec1ff777e9bfd00dbdbd8c0042c9cb8b715060c5f89ec972008` | `1f37dc362ebd02a63d09931d2b97b0e45a1ba8ea7059d8f3eb5b0b2216d5d386` |
| design | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` | `743f6d2d6686313212e035ec75e31e194a53f5b24991a1b372685904d5785adb` |

Retrieval: intfloat/e5-base-v2; cross-encoder/ms-marco-MiniLM-L-6-v2; window 50; Jev enabled: false.

Private artifacts sealed: 25. No retries; no answering or judging calls.

| Local model | Cached revision | Hashed files |
|---|---|---:|
| intfloat/e5-base-v2 | `f52bf8ec8c7124536f0efb74aca902b2995e5bcd` | 10 |
| cross-encoder/ms-marco-MiniLM-L-6-v2 | `233902d25c440f23af6f7d6e94d2946bac0bee0a` | 6 |
<!-- END RECOMPUTED -->

## Decision

**Project map: blocked at Stage 0. Design map: blocked at Stage 0.** No scientific null or positive result follows
from a missing prerequisite. RS-MVROX0IJ1PPB is routed to the operator's `ops` stream with `access:` describing
the missing product consultation integration. Repair it in the adopting repository, then rerun every Stage 0
gate before authoring and freezing questions. This task stays open; neither half authorizes the dependent
real-world arm in RS-MVNHYCNU96A6.

The registered rules were not amended. The unattended session did not replace operator adjudication with a model,
silently enable Jev, change the task schema or manufacture a study result. Product-specific fixes belong in that
repository; the existing task route carries this blocker, so no duplicate Orbit task was minted.
