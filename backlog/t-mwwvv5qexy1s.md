---
id: T-MWWVV5QEXY1S
title: Let an Antigravity worker push and open its pull request without the operator's sign-in
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: [T-MWWVV57PZYIT]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A pinned Antigravity dispatch whose worker runs git push and gh pr create succeeds against the fixture's origin and a stub gh, through a credential channel that writes no token, credential helper store or keychain link into the worker home (the worker home holds only its settings file afterwards), and the run's push is refused with a named reason when that channel is unavailable. The case 'an antigravity worker pushes and opens its pull request without the operator sign-in in its home' in tests/dispatch-headless.test.mjs drives the real command."
    check:
      command: "grep -q 'an antigravity worker pushes and opens its pull request without the operator sign-in in its home' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER-ADOPTING.md's 'Adopting Gemini in a project' describes how a Gemini worker pushes and no longer says a pull request may be left for the operator to open; the Antigravity brief form in ops/task_brief.mjs no longer says pushing may not be signed in."
    check:
      command: "! grep -q 'may be left for you to open' docs/ROUTER-ADOPTING.md && ! grep -q 'pushing may not be signed in' ops/task_brief.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The Antigravity launch plan gives the worker the operator's git identity only (user.name and user.email, e.g. through GIT_CONFIG_COUNT/GIT_CONFIG_KEY_n/GIT_CONFIG_VALUE_n or a generated config file in the run folder), not the whole global config: a credential.helper, an include.path or a url.<base>.insteadOf carrying a token in the operator's ~/.gitconfig or ~/.config/git/config never reaches the agy process. The case 'the worker gets the operator's git identity and none of its credential settings' in tests/antigravity-adapter.test.mjs covers it, with both global files present."
    check:
      command: "grep -q \"the worker gets the operator's git identity and none of its credential settings\" tests/antigravity-adapter.test.mjs && node --test tests/antigravity-adapter.test.mjs"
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
    - { kind: path, ref: ops/dispatch_headless.mjs }
  outputs:
    - { kind: interface, ref: lib/antigravity-adapter.mjs launchPlan environment, ac: [AC1] }
    - { kind: doc, ref: docs/ROUTER-ADOPTING.md, ac: [AC2] }
  effects:
    writes: [lib/antigravity-adapter.mjs, ops/dispatch_headless.mjs, ops/task_brief.mjs, tests/dispatch-headless.test.mjs, tests/antigravity-adapter.test.mjs, docs/ROUTER-ADOPTING.md, docs/PROVIDERS.md]
    changes: []
  capabilities: { required: [node-tests, gh-api], tier_hint: frontier }
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a217c9-fe62-7751-8b10-f317d21b12c2, usage: { input: 108876, cache_read: 5323264, output: 17193 }, context_pct: 52.3 }
---

An Antigravity worker runs with HOME set to its dedicated worker home (NF-MWWRKC0OCHUR), so the operator's Google
sign-in stays out of reach. The same swap hides git's credential helpers and `gh`'s sign-in. The launch passes
`GIT_CONFIG_GLOBAL`, so the worker can commit, but it may be unable to push or open its pull request. A Gemini run
then reports usage and an exit state, but few landed outcomes. That is the measure `orbit router report` needs before
Gemini is promoted.

Find a channel that gives the worker push and pull-request access for this repository only, and copies no credential
into the worker home. Candidates to compare: a `GH_TOKEN` or `GIT_ASKPASS` resolved per launch from a project-scoped
Keychain item, as provider-key.mjs resolves provider keys; a fine-grained token limited to the repository; or a push
the monitor makes on the worker's behalf after the turn. Record the choice as a decision, with what each alternative
would expose. Never link the operator's keychain into the worker home: that is the sign-in the separate HOME hides.

From PR #1526's review (deferred minor, 2026-11-26): the launch plan sets GIT_CONFIG_GLOBAL to the operator's whole
global git config, so a credential helper or a token-bearing `url.insteadOf` in it reaches the worker, and only one of
`~/.gitconfig` and `~/.config/git/config` is passed. Whatever channel this task chooses for push access, the identity the
worker commits with should come without the operator's other git settings (AC4).

Agent decision (2026-11-26, yolo): Use a one-repository fine-grained token from the project's Keychain account or a dispatch-specific environment variable for Git and gh. Why: the worker can publish in its turn with GitHub enforcing the configured scope and no credential file in its home. Alternatives: inherit the operator's GH_TOKEN or askpass (rejected: exposes the operator's grants to every worker command); publish from the monitor (rejected: gives the monitor authority to push worker-selected output and create its pull request after the turn).
