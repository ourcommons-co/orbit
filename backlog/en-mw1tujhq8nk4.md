---
id: EN-MW1TUJHQ8NK4
title: Publish retained design-map research, reconcile its disposition and prepare verified cleanup
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-11-04-is-jev-working-is-the-design-map-being-used-effe.md
acceptance_criteria:
  - id: AC1
    done: true
    text: "Preserve retained commits/private evidence before integrating: a private manifest accounts for original commit/tree IDs, unique tracked/untracked payloads, source seals, holders and public/private dispositions. A verified Git bundle restores required commits/files in a fresh isolated directory. A read-only recovery verifier validates the manifest, restore receipt and immutable evidence hashes; missing artifacts or mismatches fail. Review inventory completeness separately; hashes cannot prove no payload was omitted."
    check:
      command: test -n "$RECOVERY" && node docs/research/design-map-depth/recovery.mjs --verify-private "$RECOVERY"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Restored analysis, interrupted-confirmation and selector entry points pass synthetic tests: original/adjudicated pilot tables and gate semantics remain distinct; interrupted S5 passes checkpoint verification and fails terminal completion; selector exclusions and exact card-only no-match behavior remain intact. Recovery tests cover stage relationships and inconsistent records. No live calls, new answers or experiment outcomes."
    check:
      command: test -f tests/design-map-depth-recovery.test.mjs && test -f tests/design-map-depth-analysis.test.mjs && test -f tests/design-map-depth-confirmation.test.mjs && test -f tests/design-map-depth-selection.test.mjs && node --test tests/design-map-depth-recovery.test.mjs tests/design-map-depth-analysis.test.mjs tests/design-map-depth-confirmation.test.mjs tests/design-map-depth-selection.test.mjs
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: A public closeout and allowlisted recovery manifest explain S3/review, S4 inconclusive, authorized S5 attempt/interruption, later trials/diagnostics and the November 3 park decision. Docs index, study README/report and task backlinks resolve. Public provenance names source commits, aggregates, limitations and private-record logical IDs/hashes; private locations remain private. Review that a reader can understand what happened and why nothing resumes.
    check:
      command: test -f docs/research/design-map-depth/closeout.md && test -f docs/research/design-map-depth/public/recovery.json && test -f tests/design-map-depth-recovery.test.mjs && node --test tests/design-map-depth-recovery.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    text: Reconcile S4 T-MVVZKO6P3UYO with verified criteria and closure conditional on final CI; set S5 T-MVVZKOB7KTH7 DEFERRED with interruption/park evidence, original origin and unmet criteria intact. Do not close adjacent work merely because later stages ran. The public recovery verifier checks IDs, dispositions, evidence relationships and that experimental selection is not connected to production.
    check:
      command: node ops/backlog_cli.mjs lint && node docs/research/design-map-depth/recovery.mjs --verify-public
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    text: Validate all exported additions against existing source-shingle/identifier privacy checks and the repository scan. CI uses synthetic/public artifacts only. Recovery tests reject private paths, raw source/model payloads and unknown manifest fields. Preserve unknown costs and the private descriptor-sender failure limitation rather than promoting it as production-ready.
    check:
      command: test -f tests/design-map-depth-recovery.test.mjs && node --test tests/design-map-depth-recovery.test.mjs tests/scan.test.mjs
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    done: true
    text: Private cleanup-candidates.md and a structured manifest enumerate exact worktree/branch, HEAD, holder, unique payload, archive/restore evidence, landed or retained-only disposition and proposed action. Verify records/restore instructions. No deletion without release of the existing preservation hold for named removals; pending approval is valid cleanup readiness. After merge append a private publication receipt mapping source commits to merge SHA and successful final-head CI, and verify expected main content.
    check:
      command: test -n "$RECOVERY" && node docs/research/design-map-depth/recovery.mjs --verify-private "$RECOVERY" --require-publication --require-cleanup-readiness
      expected_exit: 0
      timeout_s: 300
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes required ci-ok whole-suite checks. Record run ID, head SHA and result in the PR body. Keep suite-green unset until that evidence exists; unit agents run affected/local criterion checks, not npm test locally.
    check:
      command: npm test
      expected_exit: 0
kind: feature
actuals: { model: gpt-6-astra, harness: codex, session: 01a1ba9b-d73d-72b2-bfcb-7c8d9b9bb359, usage: { input: 130711, cache_read: 7854592, output: 42520 }, context_pct: 67.2 }
---

## Summary

Publish completed but unlanded design-map depth research and its final parked disposition. Restore reviewed S4 analysis, the interrupted S5 checkpoint and the experimental selector exactly once onto current main; preserve private evidence independently of disposable worktrees, reconcile stale task states and prepare an exact verified cleanup list. This is publication/recovery, not new research. Read the origin note's complete execution plan and retained-code/evidence tables first; it resolves precise private locations and chronology.

## Decisions

Operator decision (2026-11-04): Note this for EINSTEIN to investigate as a bug for fixing please

Operator decision (2026-11-04): Also, please ensure when I close this brainstorm session that the relevant tasks are minted.  Btw: codex resume 01a1a55c-0c91-7462-8261-e0e598f8c9af might assist?

Operator decision (2026-11-04): Follow the story through and identify what was actually done to address the original concern, including later continuations rather than stopping at the initial diagnosis.

Operator decision (2026-11-04): Investigate why logged searches bypass Jev and establish S4’s true state; the operator recalls that S4 was already done.

Operator decision (2026-11-04): Search the repository thoroughly for completed but unlanded S4/S5 work, stale sessions and retained trees, and establish why PRs were not created.

Operator decision (2026-11-03, recovered from original transcript): “Ok lets park for now. Implement what we agreed to implement. Close this for now. targeted source consultation remains plausible in future”. Source: session `01a1a061-e8cb-7cd0-80c2-f3c24589cdd7`, user message at `2026-11-03T08:25:30.514Z`, preserved in the closeout cited below.

Operator decision (2026-11-04): Create a plan to safely land the recovered materials and include it in this note. Preserve the results and decisions for logs, EINSTEIN and future exploration, while enabling repository cleanup. A task will be minted when this session closes to execute the plan.

Agent decision (2026-11-04, yolo): Mint this recovery as one 5-point feature-kind enhancement with no prerequisite task. Why: restoring executable research, evidence and status is one publication outcome; S4/S5 reconciliation is its output. Alternatives: depend on S4/S5 completion (rejected: circular and would restart parked confirmation); create another retrieval experiment (rejected: research was parked).

BF-MW1TUJOODN5Y independently owns the later Seedling close failure.

## Execution specification

1. Start in an owned dev branch from current main. Revalidate task/PR/patch state and the source note; integrate only missing deltas. Never cd/git -C into retained trees: read absolute files or git show from your own tree. Intervening publication can supersede the original missing-patch observations.
2. Set RECOVERY to a task-specific private directory outside candidate trees, using the location identified in the note. Preserve Git history in a private bundle, verify it and restore into fresh owned scratch space. Record original HEAD/tree IDs, patch equivalence, unique tracked/untracked data, source manifests/hashes and holders. A bundle does not preserve non-Git evidence: inventory it separately. Do not archive credentials, client configuration or irrelevant caches. Preserve originals and old seals byte-for-byte.
3. Establish the export inventory before staging. Public: code, synthetic fixtures, aggregates, generic methods, opaque logical IDs, source commit IDs and hashes. Private: source text/titles, task briefs, raw answers, transcripts and personal paths. The private manifest resolves public logical IDs to locations. Verify frozen evidence in read-only modes or copies when legacy scripts write caches. No corpus/provider upload.
4. Review/transplant S4 delta 427f4caf41f8ad7dd11aeaac4128621e561bc65f OR copied equivalent e2838b96951b25958b79b88bb21ef9b2e1b80f43, never both. S5 registration/authoring: cc1307b4e318f4c30372858b4e264683baf70e6d; interruption: 7c23aec6a0fd53e2a899660160bc8447c94fd385. Research selection: 3764a55472df1df1a241ae54f39349bfd82d59a3 OR equivalent 0ba6aaac6109c1f6cb3a4769586753ec72e56027, never both. Check actual patch equivalence. Apply reviewed deltas onto main; never push/merge retained private ancestry wholesale.
5. Preserve machine/adjudicated S4 tables separately: adjudicated cards 56/60 versus cards+sections 59/60, three gains, zero losses, p=.25, inconclusive. S5's prospective exception is historical authorization: eight attempts, one accepted question, zero answers/judgments, interrupted checkpoint. Record later parking separately without rewriting sealed interruption evidence. Later trials/diagnostics are not S5 completion.
6. Keep section-selection.mjs and tests under research only. Preserve provisional 0.5 as historical policy, not a calibrated probability or production default. The structured-descriptor sender did not pass all private failure checks: retain it privately and document that limit. No production source fetching, new scoring/authoring, S5 restart, map refresh or EINSTEIN launch.
7. Update docs/research/design-map-depth.md, its README and docs/README.md. Add closeout.md and public/recovery.json below that research directory, with allowlisted provenance, stage relationships and reopening conditions. Preserve refutations: no demonstrated delivery benefit, no validated cutoff, no evaluated descriptor result; do not claim sources never help. Add a small read-only recovery.mjs verifier and tests/design-map-depth-recovery.test.mjs, covering malformed manifests, seal mismatch, missing restore receipts, incomplete publication and unauthorized cleanup. Reuse existing validators and frozen semantics. Register runtime/test coverage.
8. Reconcile S4/S5 through supported backlog commands, retaining origins. S4 closes only with actual evidence and final-head CI; S5 becomes DEFERRED with unmet criteria unchanged. Other inconsistencies are findings, not extra closure authority.
9. Run npm ci in the owned tree if needed, orbit test affected during/after integration, listed tests and local criterion checks. Inspect original verifier interfaces before S4 replay/S5 checkpoint validation; terminal S5 validation must reject interruption. Run privacy/export checks, lint, scan, operator-docs and git diff --check. CI receives no private input. Record final required ci-ok evidence in the PR body; marks remain pending until evidence exists.
10. Under the task's normal grant, publish/merge and verify main content. Append a private receipt with source mapping, merge SHA and CI run/head/result without rewriting old handoffs or making an evidence-only commit. A queued PR is not publication complete for this recovery task.
11. Produce exact cleanup candidates and restore instructions. Initial candidates are only the S4, S5, selector and diagnostic rows in the note; original S3/recovery trees remain retained by default. The existing hold requires fresh reconciliation and an operator cleanup decision. Complete preservation, restore verification and publication before presenting named removals. No deletion is needed for cleanup readiness. If later authorized, recheck ownership/HEAD/uniqueness and use supported narrow cleanup; refusal means retain, never force-delete or remove locks. Corpus, trials, evidence, conversations and recovery bundles are never cleanup targets.

Evidence mismatch stops unsupported publication claims; privacy findings are removed before push. CI failures leave a recoverable state and prohibit cleanup. Revert harmful publication through ordinary rules; restore authorized removed trees from verified archives. No installation or orbit update.

## Related work and validation at mint

S4 T-MVVZKO6P3UYO and S5 T-MVVZKOB7KTH7 are reconciliation subjects, not dependencies. The origin note catalogs S1/S3, corpus/audit and later trial evidence. Retrieval-guidance/credential remediation stays separate.

Kind template: feature. New verifier/test paths deliberately do not exist before execution. Private checks fail until RECOVERY identifies a real verified manifest. No private replay, implementation or suite success is claimed at mint. All done marks remain unset.

Mint validation (2026-11-04): backlog lint passed across 822 task files. The main checkout CLI ran lint --run-checks EN-MW1TUJHQ8NK4 from the assigned backlog worktree and exited 0 with no already-passing warnings; suite-green was skipped. ready --json returned ready:true, unknown:false, reasons:[] (structural readiness only). No implementation, private replay or whole-suite run was performed, and no done marks were set. The task file is uncommitted for the host landing flow.

## Recovery implementation and evidence

[Closeout](https://github.com/ourcommons-co/orbit/blob/58753d6732e72097173c7859c4442b402ecd0f88/docs/research/design-map-depth/closeout.md) ·
[Public provenance](https://github.com/ourcommons-co/orbit/blob/58753d6732e72097173c7859c4442b402ecd0f88/docs/research/design-map-depth/public/recovery.json).

The selected S4, S5 registration/interruption and selector deltas were transplanted
once onto the current-main baseline. S4 copies have identical research deltas with
different coverage insertion context; selector copies have identical stable patch IDs.
Private preservation includes a verified complete-history bundle, a fresh restore of
all six source/copy commits and their changed files, four clean candidate inventories,
independent study/trial copies and eleven verified historical seals. The private
manifest resolves logical evidence IDs; source text, titles, briefs, raw answers,
transcripts and personal paths stay private. Inventory review found no unique
untracked candidate payload beyond excluded Git pointers. Original S3/recovery trees
remain retained, and no cleanup was performed.

S4 private replay reproduced the original/adjudicated results and inconclusive verdict.
S5 checkpoint verification passed against the archived pinned runtime; terminal
completion correctly failed. Source-shingle and identifier export checks passed with
zero hits. S5's origin and unmet criteria are unchanged. S1 remains IN_REVIEW; later
research execution does not establish all its fidelity/closure criteria, so no adjacent
task is closed here.

Agent decision (2026-11-08, yolo): Preserve frozen bytes and permit at most 1e-12 platform rounding only for calculated power fields in S4 replay. Why: observed differences were at most 4.45e-16, with all counts and decisions identical. Alternatives: rewrite sealed exports (rejected: destroys immutable evidence); retain bitwise floating comparison (rejected: rejects equivalent replay across platforms).

Agent decision (2026-11-08, yolo): Stage recovery closure conditional on merged publication, leaving AC6 and suite-green marks pending until their actual evidence exists. Why: AC6 requires this PR's own merge receipt, which cannot precede the proposed closure commit. Alternatives: mark publication complete before merge (rejected: unsupported claim); make an evidence-only follow-up commit (rejected: repository rules forbid it).

The private cleanup list records exact candidates and restore instructions, pending a
named operator cleanup decision under the unchanged hold. Post-merge verification must
append the publication receipt and pass AC6 before reporting completion. The PR body
records final-head ci-ok evidence; no evidence-only commit or installation is needed.
