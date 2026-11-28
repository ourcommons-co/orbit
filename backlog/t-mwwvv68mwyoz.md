---
id: T-MWWVV68MWYOZ
title: Qualify a bounded Antigravity mode for workspace, read-only and child seats
type: RS
kind: feature
status: TODO
owner: operator
stream: needs_operator
points: 5
depends_on: [T-MWWVV57PZYIT]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "lib/antigravity-adapter.mjs offers a workspace permission mode (agy --mode auto --sandbox, or what the live qualification shows bounds writes to the worktree), qualified by a test whose stub replays a captured stream: an edit inside the worktree proceeds, an action outside it is soft-denied and fails the run, and a launch where the terminal sandbox is unavailable refuses before agy starts. The Gemini profiles then list workspace-write, so headless dispatch's bounded small-task path can reach hydrogen-low. The case 'a workspace-bounded Antigravity turn fails on an action outside its worktree' in tests/antigravity-adapter.test.mjs covers it."
    check:
      command: "grep -q 'a workspace-bounded Antigravity turn fails on an action outside its worktree' tests/antigravity-adapter.test.mjs && node --test tests/antigravity-adapter.test.mjs tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md's 'Antigravity adapter' section records the workspace mode under the heading 'Antigravity workspace mode', and says, with the evidence, whether a read-only seat (SEEDLING, Einstein, Socrates) or a Router child can run on Antigravity; HARNESSES.antigravity.sandbox stays null unless that evidence qualifies a read-only translation."
    check:
      command: "grep -q 'Antigravity workspace mode' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: lib/router/profiles.mjs }
  outputs:
    - { kind: interface, ref: lib/antigravity-adapter.mjs PERMISSION_MODES workspace, ac: [AC1] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC2] }
  effects:
    writes: [lib/antigravity-adapter.mjs, lib/router/profiles.mjs, lib/router/launch.mjs, tests/antigravity-adapter.test.mjs, tests/router-practical.test.mjs, tests/fixtures/antigravity/**, docs/PROVIDERS.md, docs/ROUTER.md]
    changes: []
  capabilities: { required: [node-tests, macos-only], tier_hint: frontier }
  consequence: high
  complexity: complex
route: { class: product, detail: "premise: On pinned agy 1.5.17 (macOS), the scoped editor denied a sibling edit, but the terminal created a file in a temporary directory outside the worktree. AC1 stays open. T-MWXIG6T3TR3C should repeat the terminal-escape check on the installed 1.5.18. Workspace, read-only and Router child seats remain refused pending qualification." }
---

## Review note (2026-11-27, checked at the head after #1582)

The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. Its spec block was already complete (high, complex, frontier). No check
was changed.

**The evidence has gone against AC1.** AC2 is done: docs/PROVIDERS.md records that on agy 1.5.17, and again on
1.5.18 (T-MWXIG6T3TR3C, DONE), the terminal wrote into a temporary directory outside the worktree, and concludes
that this "rules out granting workspace-write". The adapter already refuses workspace mode, with a test that pins
the refusal. So the route's request to repeat the check on 1.5.18 has been carried out, and the agent decision
below that pins 1.5.17 is out of date: the adapter now pins 1.5.18.

**The operator's choice:** close this on the negative result, rewording AC1 to the refusal that is already pinned;
or keep it open for a new candidate, which means either a sandbox option from Google that confines temporary
directories or an account on which the automatic mode is available. The live runs use the operator's Google key
and balance.

What an agent can write without a live run: replay tests from the recorded fixtures, one in which an action that
was soft-denied but still reported success fails the run, one in which an unavailable sandbox refuses before the
client starts. AC1 fails today (its named test does not exist). This task's id appears in
tests/antigravity-adapter.test.mjs, in a comment about its fixtures, so a change to this file makes CI run the
full suite.

The Antigravity adapter qualifies one permission mode: unattended, every tool call approved
(`--dangerously-skip-permissions`). So the Gemini profiles carry only `unrestricted-write`, need yolo, and are
excluded from workspace-only, read-only and child assignments. `hydrogen-low` is unlikely ever to be picked from a
headless dispatch, because the bounded small-task path asks for workspace writes (BF-MWJ6D2GX8ELA). Google documents
`--mode auto` with `--sandbox` (a terminal sandbox with OS containment) and scoped `permissions.allow` rules. That may
be a workspace-write boundary, but NF-MWWRKC0OCHUR did not qualify it: `auto` needs the terminal sandbox, which
business accounts lack, and a push or a network call would be soft-denied.

Qualify the workspace mode against a live run. Then decide, with evidence, whether any read-only seat or Router child
can run on it. Children are also held by the Router's own child-boundary qualification (lib/router/children.mjs).
Keep each seat refused until its evidence exists.

Agent decision (2026-11-26, yolo): use the locally retained agy 1.5.17 executable for the live runs, under scratch worker homes with updates disabled. Why: this tests the build the adapter admits. Alternatives: use the installed 1.5.18 (rejected: the adapter refuses that build); change the adapter pin (rejected: the unattended contract would need fresh qualification).
