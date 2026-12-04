---
id: T-MX992IFWT8SY
title: Sign the google-sub worker home in where the Socrates review wall can reach it
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [T-MX8FD4XGYYB6]
blocked_reason: null
created: 2026-12-05
origin: { by: operator }
unblock: { kind: external, effort: easy }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`antigravitySeat` (ops/socrates.mjs) takes `carbon-sub-high` for a google-sub worker home signed in through agy's file-based secret store, whose `Library/Keychains` is not the operator's own keychain, and still passes over one that links the operator's keychain. Test in tests/socrates.test.mjs: 'a google-sub worker home signed in through agy's file store is taken as carbon-sub-high'."
    check:
      command: "grep -q \"a google-sub worker home signed in through agy's file store is taken as carbon-sub-high\" tests/socrates.test.mjs && node --test tests/socrates.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/PROVIDERS.md, \"The Socrates reviewer seat\", says how the google-sub worker home is signed in so a review inside the wall can use it, whether an unwalled dispatch on the same home still finds that sign-in, and names a live review turn on `carbon-sub-high` (tests/fixtures/antigravity/socrates-review-sub-success.ndjson); docs/SOCRATES.md says the same in one sentence."
    check:
      command: "sed -n '/^#### The Socrates reviewer seat/,/^##/p' docs/PROVIDERS.md | grep -q 'socrates-review-sub-success' && test -s tests/fixtures/antigravity/socrates-review-sub-success.ndjson && grep -q 'file-based secret store' docs/SOCRATES.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/socrates.mjs
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: path
      ref: lib/router/provider-home.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
  outputs:
    - kind: interface
      ref: ops/socrates.mjs antigravitySeat on a file-store google-sub home
      ac: [AC1]
    - kind: doc
      ref: docs/PROVIDERS.md
      ac: [AC2]
  effects:
    writes:
      - ops/socrates.mjs
      - lib/antigravity-adapter.mjs
      - lib/router/provider-home.mjs
      - tests/socrates.test.mjs
      - tests/fixtures/antigravity/socrates-review-sub-*
      - docs/PROVIDERS.md
      - docs/SOCRATES.md
      - backlog/t-mx992ifwt8sy.md
    changes: []
  capabilities:
    required:
      - node-tests
      - macos-only
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Found while doing T-MX8FD4XGYYB6. `node ops/socrates.mjs --reviewer antigravity` runs agy inside a macOS `sandbox-exec`
wall that denies reads of `~/Library/Keychains` and running `/usr/bin/security` (`reviewWallProfile`,
lib/antigravity-adapter.mjs), so a reviewer's command cannot read any keychain item that trusts `security`, gh's token
among them. agy reads its Google sign-in through `/usr/bin/security`. On the machine where T-MX8FD4XGYYB6 was
qualified, the `google-sub` worker home's `Library/Keychains` is a link to the operator's own keychain, so inside the
wall agy was not signed in ("Please sign in to view available models"), and Socrates passes over `carbon-sub-high`
(`reviewKeychainProblem`) and pays for `carbon-high` (about USD 1 to 2 a review, docs/PROVIDERS.md, "Live spend").

agy has a fallback: denied `/usr/bin/security`, its log says "OS credential manager unavailable (fork/exec
/usr/bin/security: operation not permitted); falling back to file-based secret storage" (agy 1.5.24, observed
2026-12-05 under a scratch HOME). Signing the subscription worker home in once that way, with the home's keychain no
longer the operator's, should let the free seat run inside the wall. Not checked: where agy keeps that file store,
whether it holds a subscription sign-in across runs, and whether an unwalled dispatch on the same home (which can run
`security`) still finds it. Those are this task's questions.

The sign-in itself is the operator's (a browser login under the worker home), which is why `unblock` is `external`:
the agent prepares the command and the checks, the operator signs in, and the agent then records one live review turn
on `carbon-sub-high` (inside the 30-turn cap T-MX8FD4XGYYB6 set for that profile) and an unwalled dispatch check.

Related: T-MX8FD4XGYYB6 (the reviewer), T-MX8FHNVODRN8 (the panel, which would take the free seat), NF-MWWRKC0OCHUR
(dedicated worker homes).
