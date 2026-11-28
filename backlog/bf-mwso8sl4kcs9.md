---
id: BF-MWSO8SL4KCS9
title: Settle the lander lease test that once read a held lease as unreadable
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "One of two endings, and the task says which. (a) Reproduced: the case 'a lease renewed while it is read is still read as held by its holder' in tests/land-shadow.test.mjs moves the lease ref to the holder's next commit between readLease's ls-remote and its fetch, and the read names the holder and expiry; it fails on the code before the fix, where the body is null, and the full loop still refuses a second machine by name. (b) Not reproducible: this file has a '## Not reproducible' section naming the attempts (how many runs of the lease cases, under what load, on which commit and Node), what was ruled out, and any hardening the code alone justifies. Either way tests/land-shadow.test.mjs passes, and a lease whose message is not a lease is still refused as unreadable and left for the operator."
    check:
      command: "(grep -q 'a lease renewed while it is read is still read as held by its holder' tests/land-shadow.test.mjs || grep -q '^## Not reproducible' backlog/bf-mwso8sl4kcs9.md) && node --test tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/land.mjs" }
    - { kind: path, ref: "tests/land-shadow.test.mjs" }
    - { kind: doc, ref: "docs/LAND.md" }
  outputs:
    - { kind: interface, ref: "readLease: one consistent sha and body", ac: [AC1] }
  effects:
    writes: ["ops/land.mjs", "tests/land-shadow.test.mjs", "backlog/bf-mwso8sl4kcs9.md"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a20764-a10e-76e1-8f97-5560844b1549, usage: { input: 75006, cache_read: 828032, output: 6299 }, context_pct: 29.2 }
---

Seen once, in one local run during EN-MW2S3LG99DUC (#1437, "Found work"), and never reproduced there: a lander test
fixture refused a competing machine with the unreadable-lease message where its assertion expected the message naming
the holder. Both paths refuse ownership, so nothing was landed wrongly; the message is wrong, and the unreadable one
tells the operator to delete the ref.

**Do not hold this open for a reproduction.** One observation may not come back. T-MWINU9DKL4C8 asked for a failing
parent test that nobody could produce, and held a drain lane for about 15 hours. The criterion takes either ending.

## What the code says

Read and tried on origin/main 520756af.

- The test is 'the loop renews its lease every tick, a second machine is refused, the local lock refuses a second run,
  and STOP releases' (tests/land-shadow.test.mjs:555), the one case where another lander reads a lease that is being
  renewed, every 0.1 s.
- `readLease` (ops/land.mjs) asks origin twice: `ls-remote` for the sha, then `fetch` of the ref, then `git log` on the
  *first* sha. `writeLease` gives each renewal a commit with no parent ("Each commit has no parent, so renewing every
  tick grows no history"). If the ref moves between the two calls, the fetch brings the new commit and not the one that
  was named, `git log` fails, the `catch` returns `body: null`, and `leaseVerdict` calls it held and unreadable.
- A probe in a scratch repository, with a `git` that renews the lease right after `ls-remote`, gave exactly that:
  `{ sha, body: null }`, where the plain read gives the holder. So the race exists in the code. That it is what the one
  observed failure was is likely, and not proven.

## Root-cause hypothesis

A renewal landed between the two calls. Confirming evidence: the named case fails on the parent commit. It is refuted
for the observation, not for the code, if the fixture's renewals cannot overlap the read; record that if so.

## How

### Reproduction and hypothesis before the fix

Ending (a), reproduced deterministically on parent `90caa77072dc0753d0522633affe42f081e89b95`, Node v26.10.0.
One run of `node --test --test-name-pattern='a lease renewed while it is read is still read as held by its holder' tests/land-shadow.test.mjs`
failed: actual body `null`, expected the holder, renewal time and expiry. The injected git renews immediately after
the reader's first ls-remote; real git fetch brings only the new parentless commit into a separate clone. The test
also confirms that the old object is absent. No artificial system load or timing retries were needed.

Hypothesis: ops/land.mjs:187-191 reads a SHA before fetching a moving ref, then misclassifies a missing old object
as malformed JSON. A missing old object and null body confirm it; a fetched old object or correct holder on the
parent would refute this reproduction. The observed failure confirms the code race, without proving it caused the
historical flaky run. The loop fixture's separate process renews every 0.1 seconds, so renewal can overlap a read.

Follow templates/kinds/bugfix.md. Read one consistent value: take the sha from what the fetch brought (it writes no
FETCH_HEAD today), or read again when the named commit is not here, within a small bound. A body that really is not a
lease must stay unreadable and held: never steal, and keep `renewLease` telling a lost lease from a problem.

## Tests that prove it

The named case with an injected `git` (readLease takes one), and the existing lease cases ('an expired lease is taken
over, and an unreadable one is refused and left for the operator').

## Resolution

`readLease` makes at most three list/fetch/read attempts when the listed commit cannot be read. The body is always
parsed from the returned SHA. Git failures remain operational errors after the bound; only JSON parse failure
returns an unreadable, held lease. `renewLease` therefore keeps distinguishing an unverified renewal (`problem`)
from evidence of another holder (`lost`). No shared FETCH_HEAD or local ref is introduced.

The regression passes with the fix. Continuous renewals before and after each listing exercise the bound and
preserve the last confirmed renewal SHA. The full loop assertion now checks its actual holder's name. The existing
malformed-message, expired-lease and compare-and-set cases remain the failure-mode coverage.

Agent decision (2026-11-23, yolo): use up to three read attempts and propagate exhausted git reads as problems. Why: this preserves the shared-checkout contract and separates unavailable objects from malformed messages. Alternatives: use FETCH_HEAD (rejected: concurrent fetches share it); fetch into a temporary local ref (rejected: adds ref mutation and cleanup to a read path that currently leaves local refs alone).

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "why was the lander lease chosen as a parentless commit with no FETCH_HEAD"; "Prefer deterministic injected interleavings over timing retries when reproducing concurrent lease reads"; "Prefer bounded rereads of missing immutable objects over shared mutable FETCH_HEAD when reading a moving git lease"; "Prefer failing closed with an operational problem over declaring a lease lost when concurrent renewal prevents a consistent read"
- PH91655D65F3CBC3A84E92-S1-FETCH_HEAD_SHARED_ACROSS_FETCHES: applied: readLease preserves --no-write-fetch-head in the shared checkout.
- CR-02-FAILING_TEST_FIRST_BUG_AGENT: applied: deterministic regression failed on the parent before editing ops/land.mjs.
- POSD-18-DESIGN_FOR_READING_NOT_WRITING: applied: explicit bounded loop separates git read errors from JSON parse errors.
- none found (reliability-and-operations): "Prefer failing closed with an operational problem over declaring a lease lost when concurrent renewal prevents a consistent read"

## Found work

Searched readLease callers and ls-remote/fetch pairs in ops/land.mjs and ops/land_path.mjs. No additional instance
of missing lease objects being treated as malformed JSON was found. Batch PR heads already check object presence;
base reads use ordinary ancestry and report git failures. No additional task is needed for this initiative.

Lesson: none. The violated invariant is captured by the regression tests.

Closure is proposed conditional on final-head ci-ok; the local suite-green criterion remains unset. No local full
suite run is authorized; CI evidence belongs in the pull request body.
