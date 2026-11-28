---
id: T-MVNNC6PW1YCZ
title: Treat runtime dependency digests in development research artifacts as provenance
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: [T-MVNF9L6UL7WG]
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Comment-only edits to each runtime dependency recorded in the lexical, embedding-text, fusion and rerank-input results no longer fail their artifact checks. A named fixture case, 'moved runtime dependency digests are reported, not failed', changes each dependency separately and asserts the real artifact suite verdict and stale-provenance diagnostics. It fails on the parent before the fix. The results retain their original measured digests."
    check:
      command: "grep -q 'moved runtime dependency digests are reported, not failed' tests/design-map-dev.test.mjs && node --test tests/design-map-dev.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Measurement scripts, dev queries, identifier probes and held-out queries/labels remain pinned. Fixture mutations still fail the artifact suite, as does malformed recorded runtime provenance."
    check:
      command: "node --test tests/design-map-dev.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172dd-3f55-7ef0-9247-c963b4161a2e, usage: { input: 83893, cache_read: 1018880, output: 6732 } }
---

Found while fixing T-MVNF9L6UL7WG. The four digest loops in
`tests/design-map-dev.test.mjs` (parent `6060f5d`, lines 517, 609, 695, 818)
also compare runtime dependency bytes to historical measurements. The assigned fix
exempts only `ops/design_map.mjs`; the same coupling remains for the other runtime
files. For example, a comment in `ops/design_map_embeddings.mjs` still invalidates
all four results even though no measurement script or frozen input changed.

Scope: the dependency keys recorded in
`docs/research/design-map-dev/results-{lexical,embedding-text,fusion,rerank-inputs}.json`:
`ops/design_map_embeddings.mjs`, `ops/design_map_vectors.mjs`,
`ops/design_map_resident.mjs`, `ops/design_map_rerank.mjs`,
`ops/design_map_provider.mjs`, `ops/design_map_confined.mjs`,
`ops/design_map_embed.py`, and `ops/design_map_rerank.py`.
Retain valid measured identities and report drift, preserving the strict script
and frozen-input checks. Do not regenerate results merely to update a digest.
The separate held-out comparison's pre-run freeze in
`docs/research/design-map-retrieval/evaluate.mjs:validateComparison` intentionally
locks the tooling used for a new measurement; it is outside this task.

## Tests that prove it

Extend the disposable repository/child artifact runner in
`tests/design-map-dev.test.mjs`. For each scoped module, append a valid comment to
its fixture copy (use Python comment syntax for `.py`), keeping every measurement
input unchanged. Assert suite success and diagnostics for every affected artifact;
run the new named case against the parent before implementing the exception.
Keep the existing negative script/query mutation cases, and add malformed recorded
dependency digests to the failure-mode coverage. Record the confirming failure,
root-cause hypothesis and final passing command in this task before closure.

AC2 legitimately passes before implementation: it preserves an existing invariant
while AC1 isolates the missing behavior. AC3 is discharged by the final PR head's CI.

Agent decision (2026-10-25, yolo): mint the remaining runtime digest pins as a separate bugfix. Why: they are concrete siblings outside the assigned module exception. Alternatives: expand T-MVNF9L6UL7WG to exempt all dependencies (rejected: it would relax unassigned contracts); discard the observation (rejected: the same CI failure remains reproducible for those modules).

## Investigation (2026-10-25)

Before implementation, added only fixture regressions on parent `08ff119` and ran:

```sh
node --test --test-name-pattern='^moved runtime dependency digests are reported, not failed$' tests/design-map-dev.test.mjs
```

Confirming failure: exit 1, all eight dependency subcases failed (nine failures
including their parent test). Each child artifact runner reported
`<dependency>: pinned measurement digest changed; re-measure`, with its stack at
`assertArtifactDigests`, `tests/design-map-dev.test.mjs:23:19` on the parent.
The embeddings, vectors and Python embed comments each failed all four artifacts;
resident failed three, rerank/provider/Python rerank two each, and confined one.
Only the fixture dependency changed; the measurement scripts, inputs and results
were copied unchanged. Python mutations used `#` comments.

Root-cause hypothesis, recorded before changing the helper: the exception at
lines 21–23 recognises only `ops/design_map.mjs`, so valid historical identities
for the other runtime dependencies fall through to strict current-byte equality.
Extending that exact-path exception should make all eight mutation subcases pass
with one stale-provenance diagnostic per affected artifact, without rewriting
results. The existing script/query mutations and new malformed-dependency cases
must still fail their child suites. Failure of any of those predictions would
refute the hypothesis and require further investigation.

Agent decision (2026-10-25, yolo): extend the existing provenance exception with an explicit set of the eight scoped runtime paths. Why: it preserves the strict default for every other digest and reuses the existing diagnostics. Alternatives: exempt every `ops/` path (rejected: it would silently relax future unassigned contracts); refresh the recorded digests (rejected: it would replace measured identities without a new measurement).

## Resolution and validation

The exact-path set in `assertArtifactDigests` now includes the eight scoped
dependencies. SHA-256 format validation still precedes the exception; all other
paths still require byte equality. The hypothesis was confirmed: the same named
regression now exits 0 (eight dependency subcases and their parent pass), with
one measured/current diagnostic in every affected artifact. The fixture also
asserts that all four results remain byte-for-byte unchanged.

The negative script/input mutations and malformed dependency cases passed before
the fix (34 tests, exit 0), preserving the existing invariant. After the fix the
final local acceptance command passed (79 tests, exit 0):

```sh
grep -q 'moved runtime dependency digests are reported, not failed' tests/design-map-dev.test.mjs && node --test tests/design-map-dev.test.mjs
```

This executes both AC1's named-case check and AC2's test-file command, including
all ten script/frozen-input mutations and malformed digests in all 22 affected
artifact/dependency pairs. The affected development-artifact and review-inventory
tests also passed together (92 tests). Independent review found no actionable
issues. No research JSON, measurement script or runtime module changed.

Sibling search covered digest consumers in the development and retrieval tests
and research scripts. No additional historical runtime equality checks were
found. `validateComparison` remains an intentional strict pre-run freeze and was
left untouched. Found work: none. Lesson: none (the violated invariant is now
covered by the regression).

Closure is proposed conditional on the final PR head's required `ci-ok` passing
and merge. AC3's `npm test` command is unchanged and its local mark stays unset;
the PR body will carry the CI run ID, head SHA and result.
