---
id: BF-MVFEMGJCLAEA
title: "Main-side verified reuse fails on 'proof exceeds transport limit' in ordinary merges, so main reruns the matrix"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A test reproduces the reported inputs: a valid proof for a three-shard PR run whose raw facts (jobs and steps of every attempt, including a retried attempt) exceed the scope step's 110,000-byte transport limit. Before the fix the scope step outputs proven=false with reason 'proof exceeds transport limit'; after it, the same valid proof reaches ci-ok as proven=true and `reuse-verified` still prints the evidence it relies on (the raw run, attempts, jobs and artifact responses, in full or by a durable reference such as a job log or artifact). A proof that is not valid, and a proof the transport cannot carry intact, still fall back to the matrix: never a truncated proof judged proven."
    check:
      command: node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by RS-MVEMUCQO4FEG's gate study (docs/research/gate-reachability.md, "Main-side reuse failed on four merges
on 2026-10-19"). After a merge, main's push should reuse the PR's verified run (`reuse-verified`, about 30 s) instead of
running the matrix. On 2026-10-19, after the three shards landed, it did for #436 (run 39257049600), #437
(39262593071) and #442 (39276932326), among others, but not for #433 (39247864961), #438 (39266214910), #440
(39271137764) or #441 (39274031680). Each of those ran the full matrix, about 7 minutes, and each scope log prints
`{"proven":false,"reason":"proof exceeds transport limit","fallback":"matrix"}`. #441 had one run and one attempt
and still failed, while #437 and #442 had the same shape and passed, so shard count and retries alone do not explain
it.

**Where.** The scope step (.github/workflows/test.yml, `classify backlog-only or verified reuse`) passes the proof
JSON through a step output and an environment string, and drops any proof above 110,000 bytes because Linux limits
one environment string to 128 KiB. `judgeProof` (chain/base-verdict.mjs) returns `raw: f`, every fact it judged:
the runs, every attempt's jobs with their steps, and the artifact responses. The three-shard matrix added jobs, and a
retried run adds a whole attempt; something in the embedded facts now crosses the limit in ordinary use.

**Cost.** Seven minutes of main matrix that tests nothing new, and a following unit's green-base gate waits on it.
It also blocks readiness item 5 in docs/plans/validation-delivery/next-steps/PLAN.md (verified reuse with main moving).

Root-cause hypothesis to confirm first: the size comes from `raw`, mostly the job steps. Refuted if a proof without
`raw` also exceeds the limit. Possible fixes, to choose by the evidence: carry only what `ci-ok` and
`reuse-verified` need through the output and keep the full raw facts in the scope job's log or an artifact; or
pass the proof as a file or artifact between jobs. Keep the fallback: a proof that cannot be carried intact runs the
matrix.

## Tests that prove it

- An oversized but valid proof (three shards, two attempts) is carried and proven (red before).
- A malformed or truncated proof still falls back to the matrix.

## Fix

Root cause confirmed by measurement: reproducing the proof for #441's merge (74231c5) with
`node chain/base-verdict.mjs proof --tip 74231c5` gave a **valid** proof (`proven: true`, run 39272705714) of
110,535 bytes, just over the scope step's 110,000-byte limit. 109,258 bytes were `raw`: the GitHub run object five
times (`runs`, `runPages`, `runPagesAfter`, `attempts`, `runAfter`, about 12.9 KB each; it embeds the PR title and
head commit message, which vary per PR) and job pages of 40.8 KB, 25.9 KB of them steps. So the proof sits near the
limit, and ordinary differences in wording tip it either way (#437 and #442 under, #441 over).

- `node chain/base-verdict.mjs transport` (chain/base-verdict.mjs) reads a proof on stdin and prints it without
  `raw` (marked `raw_facts: "printed in the scope job log"`), the fallback `proof exceeds transport limit` if even
  the compact proof passes 110,000 bytes, or `unreadable proof` for anything it cannot parse as an object.
- The scope step prints the full proof, raw facts included, in its own log, then carries only the transported
  proof to `ci-ok` and `reuse-verified`. For #441's merge the carried proof is 1,312 bytes, still proven.
- docs/BATCH.md says where the raw facts now are; the gate study's claim check follows the limit to its new place.

## Tests

- tests/ci-workflow.test.mjs: the real scope step with a valid proof whose raw facts are 140,000 bytes now outputs
  proven=true (red before: proven=false), the output carries no raw facts, and the scope log prints them in full.
- tests/base-verdict.test.mjs: `transport` drops `raw` and keeps the reason and executions; a compact proof above
  110,000 bytes falls back with `proof exceeds transport limit`; empty, truncated or non-object input reads as
  `unreadable proof`.

Agent decision (2026-10-20, yolo): carry the compact proof and print the raw facts in the scope job's log, rather than move the proof through an artifact. Why: the criterion accepts a job log as the durable reference, the scope step already prints the proof there, and an artifact adds an upload, a download and a permission to two jobs. Alternatives: pass the proof as an artifact (rejected: more moving parts on the path every merge takes); raise the limit (rejected: the 128 KiB environment ceiling is the kernel's, and the proof would cross it next).
Agent decision (2026-10-20, yolo): keep the size guard on the compact proof. Why: the proof must never be truncated into a pass, and a future field could grow it. Alternatives: drop the guard now the proof is small (rejected: removes the fallback the criterion keeps); guard only the raw facts (rejected: they no longer travel).

## Validation

- AC1: `node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs` with operator-docs and scan: 148/148.
- `node chain/base-verdict.mjs transport` on #441's real 110,535-byte proof: 1,312 bytes, still proven.
- AC2: `orbit load run --priority side -- env -u NO_COLOR npm test` on 71da2da: exit 0, 2,490/2,490 passed,
  0 skipped, 539.5 s.
- Independent code review (pr-review-toolkit:code-reviewer): no fail-open; `proven` can only pass through, never be
  set, and nothing else reads `raw`. Its one minor note (the reuse-verified test still described the old contract) is
  fixed.

Lesson: none.
