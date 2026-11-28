---
id: T-MVSVQBSI2D3S
title: "R16's doc rule: take a join off any name a test binds to the repository root, not only ROOT/root/REPO"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "R16's doc rule in tests/review-inventory.test.mjs (`unroutedDocReads`) reports a test that reads a doc by `join(repo, 'docs', 'X.md')` where the test binds `const repo = join(import.meta.dirname, '..')`, when no row routes the doc to it, and does not report `join(root, 'docs/X.md')` where the test binds `const root = makeProject()` or `mkdtempSync(...)`. A named fixture test, 'R16: a doc joined off a name bound to the repository root is reported; a join off a fixture root is not', fails on the parent commit."
    check:
      command: "grep -q 'R16: a doc joined off a name bound to the repository root is reported; a join off a fixture root is not' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 3.143072, session: 05660342-91f0-4df1-b724-600de68cd349, usage: { input: 548, cache_creation: 89015, cache_read: 1357968, output: 20356 } }
---

**What is wrong.** R16's doc rule (`namedPaths` in tests/review-inventory.test.mjs) takes a `join(base, ...)` as a read
of this repository's file only when `base` is spelled `ROOT`, `root` or `REPO`. Tests also bind the repository root
to `repo` (tests/design-map-brief.test.mjs:22, tests/design-map-setup.test.mjs:16), `ORBIT` (tests/install.test.mjs:22),
`KIND_ROOT` and `orbit`, so a doc read as `readFileSync(join(repo, 'docs/X.md'))` selects no test and R16 stays green.
The other way round, about 30 tests bind `root` to a temporary repository (`makeProject()`, `mkdtempSync(...)`), and
a join off that `root` counts as a read of this repository's file.

Found by BF-MVR6JA8UFKQ1's sibling search. That task gave R16's config rule a `rootBinding` pattern (names bound to
`join(import.meta.dirname, '..')`, `resolve(...)` of it, or `fileURLToPath(new URL('..', import.meta.url))`) and left the
doc rule's `ROOT|root|REPO` default unchanged. On 2026-10-29, running the doc rule with those names added reported
only `docs/AGENT-REFERENCE.md: tests/install.test.mjs`, which is not a read: install.test.mjs:517 checks that a
generated text contains the path. So no doc read is missed today; the gap is latent.

**Fix shape (the implementer confirms).** Have `unroutedDocReads` pass `namedPaths` the names `rootBinding` finds in
the test, perhaps keeping `ROOT|root|REPO` when the test binds them to nothing else, so a helper's parameter still
counts. Settle the install.test.mjs case: a `text.includes(join(ORBIT, ...))` names a path and reads nothing, like the
existing fixture's `join(copy, 'docs/A.md')`. Keep the guard lexical.

## Tests that prove it

- The reported input as its own named fixture case beside "a doc read by a quoted, relative or root-joined path is
  reported until a row routes it": a test binding `repo` to the repository root and reading `join(repo, 'docs/X.md')`
  with no rows is reported (red on the parent commit), and passes once a row routes it.
- A failure mode: a test binding `root` to `makeProject()` and reading `join(root, 'docs/X.md')` is not reported.

## Root cause (2026-10-30)

`unroutedDocReads` called `namedPaths(source, test)` with the default `roots = new Set(['ROOT', 'root', 'REPO'])`: a
fixed spelling list, while the config, chain and ops rules derive the names from the test's own bindings with
`rootBinding`. Reproduced before the fix with the new fixture test: with no rows, the rule reported
`docs/X.md: tests/b.test.mjs` and `docs/X.md: tests/c.test.mjs` (fixture roots bound to `makeProject()` and
`mkdtempSync(...)`) and missed `docs/X.md: tests/a.test.mjs` (`repo` bound to the root) and `docs/Y.md: tests/d.test.mjs`
(`ORBIT`). A probe over the real tests confirmed the gap was latent: the binding-derived scan dropped no reported doc
and surfaced only `docs/AGENT-REFERENCE.md: tests/install.test.mjs`, a `text.includes(join(ORBIT, ...))` comparison.

**Fix.** `boundRoots(source)` (the `rootBinding` names) is the one source of root names for all four rules; the doc rule
passes it to `namedPaths`, whose default is now empty. A join inside `.includes(...)` is removed before path extraction,
so a compared path is named, not read. The existing fixture's `resolve(root, 'chain/briefs/X.md')` joins off the bound
`ROOT` instead. Siblings: none; no other guard keeps a fixed root-spelling list.

Agent decision (2026-10-30, yolo): drop the fixed `ROOT|root|REPO` default instead of keeping it for names a test binds to nothing. Why: the probe found no test joining a tracked doc off an unbound `ROOT`/`root`/`REPO`, and eight fixture-root `root` joins to `.md` files that the default would keep counting. Alternatives: keep the default for unbound names (rejected: reinstates the fixture-root over-report this task names); require helpers to bind their root parameter (rejected: no such helper exists, nothing to require).
Agent decision (2026-10-30, yolo): settle `text.includes(join(ORBIT, 'docs/AGENT-REFERENCE.md'))` by removing `.includes(join(...))` lexically before extraction, not by a routing row. Why: the project map's finding says only real reads get rows, and the guard stays lexical. Alternatives: add a row routing docs/AGENT-REFERENCE.md to tests/install.test.mjs (rejected: records a read that never happens and selects the slow install test on doc edits); rewrite the install.test.mjs assertion as a template literal (rejected: dodges the guard instead of settling the case).
