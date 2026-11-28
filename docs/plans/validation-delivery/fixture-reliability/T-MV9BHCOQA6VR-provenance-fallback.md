# Post-window provenance fallback and authorised integration

This records a **real rejected proof**, not a failed test or an unsafe accepted
reuse. It follows the coordinator's separate acceptance of T-MV9BHCOQA6VR and
preserves all earlier held-for-review and failed-run evidence.

## Successful CI, rejected reconstruction

Published closing head `96f2e3e4bb89ed3087a0a70c68b2096d5dcaaebf` produced PR run
**39174030707**, attempt **1**, created 2026-10-18 **22:51:18 UTC**, completed
**23:03:48 UTC**. All required jobs and ci-ok passed. The acceptance audit covered
exactly T-MV9BHCOQA6VR: AC1 passed 48/48 (check duration **17441 ms**, Node
17406.926 ms); AC2 was covered by the shard/ci-ok dependency on the tested revision.
The task's criteria were accepted; the separate holder issue remains unresolved.

| Execution | Job ID | Queue s | Whole job s | Functional step s | Tests / pass / fail / skip |
|---|---:|---:|---:|---:|---|
| Ubuntu shard 1 | 117812919261 | 2 | 608 | 531 (Node 530.714) | 1153 / 1150 / 0 / 3 |
| Ubuntu shard 2 | 117812919034 | 2 | 728 | 705 (Node 705.510) | 1240 / 1237 / 0 / 3 |
| macOS | 117812918986 | 4 | 415 | 381 (Node 380.825) | 2393 / 2387 / 0 / 6 |
| scope | 117812876245 | 2 | 10 | — | success |
| ci-ok | 117815439307 | 2 | 4 | — | success |

Ubuntu shard 2 bounded ci-ok. Shard 1's acceptance-evidence step took 18 s; shard
2's skipped audit is not a zero-duration execution. Both shards reported runner
parallelism 2; predictions stayed 548.953 s / 53 files and 548.946 s / 52 files.
Linux confinement setup took 12 s / 15 s. API step times have second granularity.
Run-created to ci-ok was **750 s**; instrumented push-start to ci-ok **756.782 s**,
push-completion to ci-ok **754.241 s**. No merge followed this publication.

Probe CPU was 12.223 ms on Ubuntu shard 2, 6.974 ms on macOS and 10.533 ms in the
fresh acceptance check. Controlled pause CPU/elapsed were 13.003/213.092 ms,
6.860/340.359 ms and 11.487/211.557 ms respectively. No probe assertion was skipped.
Existing platform skips are preserved in raw logs, not hidden as passes.

The installed proof judge then returned:

```json
{"proven":false,"fallback":"matrix","switch":"enabled","reason":"merge-tree mismatch"}
```

The tested-tree artifact recorded:

- Head: `96f2e3e4bb89ed3087a0a70c68b2096d5dcaaebf`.
- Base: `a47d8f5f9ad5f655cac961cba1513b0864bf7826`.
- Tested merge: `5d8ac56e6f7ec08670a13c3a3782cf96f2fad29a`.
- Tested tree: `bb90f70f8e56c99aff0ad810c3e7923cd669731e`.
- Workflow blob: `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`.

The fetched tested merge's actual first parent was
`681059a9bee5ca0b3a8cf256e7645bcbe321f0b9`; its second parent was the recorded head.
Reconstruction from the recorded base/head produced
`5925c990db393863b75d7a1a4782399d7c511a98`, a different tree. The PR API also still
reported baseRefOid `a47d8f5`. The root cause of that stale base metadata is not
established here. The judge correctly rejected inconsistent evidence. No artifact
was edited, no switch/guard was bypassed, no CI rerun was requested, and no merge
or main fallback execution occurred. The coordinator was informed immediately.

Raw proof SHA-256:
`2655f7215cae40c380c06f3b375e0988e6c3c68d74912b210dc3dce4baed8e15`.
Full hosted log SHA-256:
`c00546dccf3b3df8a86dcc1c5d9888f3881bbb59286236c6f10336ea409181ce`.
Acceptance artifact SHA-256:
`3383f3544f81c836f822997bd4846ed5d1db1272a75abb91d5e16c19beb1c6a4`.
Raw records and immutable run-specific copies are retained in the investigation
scratch directory; the adjacent JSON includes exact job/step and reconstruction
observations. This is a post-window fallback observation for #14.

## Separately authorised next publication

The coordinator verified and authorised normal integration of current main,
requiring a docs-only delta, identical executable blobs to local-tested b9df9b7,
equal recorded-base/current-main reconstructions, targeted scan/operator-docs
checks, then one new publication and fresh CI/proof. Stop if main adds executable
changes, a conflict changes code or provenance still fails. No runtime repair,
extra local full suite, guard bypass, installed update or sibling dispatch.

Fetching main confirmed that `a47d8f5..681059a` changes only
`docs/plans/validation-delivery/ci-evidence/CH-MVC5HJ6ROB1P.md` (#406).
`git merge --no-edit origin/main` completed without conflicts as
`fbf63e3fb7599e3b7dae33615e7248580a22b19d`, tree
`bb90f70f8e56c99aff0ad810c3e7923cd669731e`. Every tracked tree entry outside
`docs/` and `backlog/` exactly matches b9df9b7 (including modes and object IDs),
which is stronger than executable-only equality. The adjacent JSON records the
entry count and manifest hash. No runtime or test fixture changed during this
integration. A new publication is required to obtain a fresh coherent proof on
the integrated head; it is not an unchanged retry to hide a failure.

The final local reconstruction equality, targeted checks, subsequent publication
and final hosted/main evidence will be recorded as they complete. Hosted evidence
belongs in #413's body to avoid another evidence-only publication.

Targeted `node --test tests/scan.test.mjs tests/operator-docs.test.mjs` passed
**22/22**, exit 0, Node **19430.02225 ms**; separate wall/host samples were not
captured. No local full suite was run. All **551** tracked entries outside docs
and backlog match b9df9b7, manifest SHA-256
`9100699c1877089923ba806bacdd0c968a3b822e21b4e3df0a1b4cdf87cd9a86`.
For integration commit fbf63e3, both `merge-tree a47d8f5 HEAD` and
`merge-tree origin/main HEAD` equal its tree bb90f70f8e56c99aff0ad810c3e7923cd669731e.
The same equality and blob check are required again on the final publication head
after adding only this evidence. That final exact result is recorded in the PR
body and sent to the coordinator rather than causing an evidence-only CI rerun.
