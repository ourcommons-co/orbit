---
id: T-MWA9ASKQY63Q
title: Router keeps routing when Codex or Claude updates itself
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
type: BF
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When the observed codex/claude --version differs from the activation's recorded build, a 'Let Orbit decide' dispatch does not fail: it launches the site's fixed configuration (the same launch the menu's fixed rows make) and prints one line naming the harness, the qualified build, the observed build and the command that requalifies. A paid-only or harness-switching choice is never launched on an unqualified build."
    check:
      command: "node --test tests/router-launch-sites.test.mjs tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "An operator command (for example `orbit router requalify [--check]`) reruns the claude/native and codex/managed boundary probes against the installed builds with scratch-only authorization, writes their evidence under ~/.orbit/router/, and updates the boundaries in the operator's activation settings file only when every probe passes; --check writes nothing. The probes live in the repository (not in a one-off rollout folder) and assert refusal codes, not message wording. docs/ROUTER.md says what a CLI update does to routing and how to requalify."
    check:
      command: "node --test tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/router.mjs }
    - { kind: doc, ref: docs/research/model-routing-probes.md }
  outputs:
    - { kind: path, ref: lib/router/launch-site.mjs, ac: [AC1] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1] }
    - { kind: interface, ref: "orbit router requalify", ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC2] }
  effects:
    writes: [lib/router/launch-site.mjs, lib/router/activation.mjs, lib/router/requalify.mjs, lib/router/probes/**, ops/dispatch_headless.mjs, ops/router.mjs, ops/agents.zsh, tests/router-launch-sites.test.mjs, tests/router-practical.test.mjs, tests/operator-docs.test.mjs, tests/helpers/practical-router.mjs, tests/fixtures/review-coverage-extra/router-practical.json, docs/ROUTER.md, changelog.d/t-mwa9askqy63q.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: complex
---

On 2026-11-10 a BACKLOG dispatch with "Let Orbit decide" failed outright:
`dispatch: router: build-unqualified: the native build changed or could not be observed before launch` then
`route refused: build-unqualified` and "the headless launch failed". Codex had self-updated 0.166.0 → 0.167.0 and
Claude 2.1.309 → 2.1.311 since the 2026-11-09 activation. `siteRoute` (`lib/router/launch-site.mjs:64`) compares
`<harness> --version` with `activation.builds` and refuses; `ops/dispatch_headless.mjs:262` turns that into a thrown
error. The message names neither build nor the fix, and the fix needed live probe scripts from a one-off rollout
folder (`~/.orbit/router/rollout-2026-11-09/evidence/`, importing a since-stale checkout and pinning the old Claude
version), then `orbit router activate` from the operator's terminal. The operator's stance: updating the CLIs should
not break the harness.

Keep the safety property (no routed child or paid choice runs on an unqualified build); change what happens around
it: fall back to the fixed launch the site already authorizes, say exactly why and what to run, and make
requalification one command. The 2026-11-10 requalification (evidence in `~/.orbit/router/requal-2026-11-10/`,
probes copied there) is the procedure to productize; its revoked-parent assertion needed `revoked` added to the
expected refusal text, so assert on codes.

Tests that prove it: `tests/router-launch-sites.test.mjs` (build drift → fixed launch plus one explanatory line; no
paid or cross-harness choice launched), `tests/router-practical.test.mjs` (requalify --check writes nothing; failing
probe leaves boundaries unchanged; passing probes update them), `tests/operator-docs.test.mjs`.

## Agent decisions

Agent decision (2026-11-10, yolo): on build drift, fall back to the fixed launch and require an explicit requalify, rather than auto-trusting a new build. Why: keeps the boundary qualification's guarantee while removing the outage, and matches how siteRoute already treats a missing decision. Alternatives: accept any newer build automatically (rejected: drops the qualification the boundary exists to provide); pin the CLI versions and disable self-update (rejected: fights the vendors' updaters and leaves security fixes waiting on Orbit).

Reuse `clientVersion` from `lib/morse/client-version.mjs` (BF-MWK1WHVLQ2HI) for build discovery: it returns the complete trimmed `--version` stdout, or null, with a two-second bound and a cache keyed by resolved binary path and mtime. Keep Router's drift policy in this task; Morse enrollment does not alter routing.

### Closed with live evidence — 2026-11-21

Shipped by #1378 (fallback to the fixed launch on build drift, `orbit router requalify`): final head a1e27c7c passed
`test` run 44454242983, and the push run on its merge commit 3ebb0071 passed the full suite (run 44456435825). The
first live use, the 2026-11-21 renewal after codex-cli 0.169.0 → 0.170.0, found two defects in the Claude probe, both
fixed: BF-MWQ3AWA6HXDX (#1407: signed out under the scratch HOME on macOS) and BF-MWQ52F62H98S (#1409: a framed but
correct child answer was held; the child transcript is now kept). The operator's run then qualified claude/native
2.1.311 and codex/managed 0.170.0 (`~/.orbit/router/requalify-GcUTi4/`), wrote both boundary rows, and
`orbit router activate --check` read ready with no blockers.
