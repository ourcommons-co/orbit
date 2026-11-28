# Socrates (Codex) on pr-closure-evidence-reuse.md

Author: Claude. Reviewer: Codex.
Profile: default. SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718.
Reviewed draft SHA-256: 94605d37ccd3fb0c55d8ea086842c559868eaa33f5a98416b90c8a236e090eea.
One read-only critique turn through ops/socrates.mjs reviewTurn,
2026-10-19T11:21:12.285Z, 1.3 minutes.
Context: this task's worktree. The exported review API preserves the provider/tool restrictions
and saves the review here; the CLI publisher targets the main checkout.
Link targets were rewritten from absolute worktree paths to repository-relative paths, with line numbers moved
out of the targets as "(line N)"; the critique text is otherwise unchanged.

1. **The problem is real, but narrowly scoped.** Orbit’s own task-closing agents can trigger another full hosted run because PR classification uses the whole PR diff, even when the latest commit only archives a task. This affects delivery latency and CI cost; it is not evidence of a problem in every adopting project. The [workflow](../../.github/workflows/test.yml) (line 85) supports that distinction.

2. **Related mechanisms and decisions already exist.** [RS-MVEUZHJ0KP7D](../../backlog/archive/rs-mveuzhj0kp7d.md) completed the overlap study; [EN-MV9GSKJYWB8L](../../backlog/en-mv9gskjywb8l.md) still blocks removing local full-suite validation. Main-side reuse exists in [base-verdict.mjs](../../chain/base-verdict.mjs) (line 65), but requires actual executions of the required jobs. Cross-head PR reuse would be new.

3. **Correct these claims before landing.**

   - **“A looser rule would still have saved no matrix” does not follow.** The [recorded #412 sequence](../../docs/research/pr-closure-evidence-reuse.json) has a successful intermediate closure publication followed by another successful publication. If the intermediate run qualified, skipping its matrix would save that execution; the later full run would also preserve ordinary main reuse. Other eligibility conditions remain unverified. Keep “zero strict-rule candidates”; withdraw the broader zero-saving conclusion.
   - **The proposed boundary does not establish safety.** Unchanged tests can depend on the task’s path or status, both changed by the allowed closure. [operator-docs.test.mjs](../../tests/operator-docs.test.mjs) (line 42) already demonstrates this dependency. Auditing only the closing task’s criteria does not cover every affected suite test. BF-MVF5W26G1LBN is therefore relevant to the candidate’s safety, not merely adjacent found work.
   - **Audit-step success is insufficient for the proposed gate.** The [audit explicitly exits zero for failed checks](../../ops/acceptance_evidence.mjs) (line 6). Specify validation of record dispositions or a new gating mode. Promoting warnings to `ci-ok` failures is another authority change beyond accepting cross-revision coverage.
   - **The completion claims are premature.** The named critique and dispositions files are absent, and the current operator-docs tests cover the overlap study, not this study. These remain deliverables under [RS-MVEWYU4JVWKT AC1–AC2](../../backlog/rs-mvewyu4jvwkt.md) (line 17); headings alone cannot discharge them.

4. **Biggest risk: certifying changed test inputs as equivalent.** A trusted verifier proves only its predicate; a metadata-only predicate does not prove suite equivalence. The smallest worthwhile implementation is the separately scoped [BF-MVF5W26G1LBN](../../backlog/bf-mvf5w26g1lbn.md), with a regression demonstrating that a task-file change cannot silently invalidate skipped tests. Keep reuse parked.

5. **Deferral is justified; the document is not yet ready unchanged.** Zero strict candidates, unresolved safety, and added audit machinery justify declining implementation now. The two-publication arithmetic also supports rejecting overlap under the preserved attempt metric. However, distinguish final-head reuse from intermediate reuse, repair the acceptance claims, and frame the outcome as a bounded deferral—not proof that reuse cannot save hosted work.
