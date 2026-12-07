---
id: T-MXDRQ00P4C1Y
title: "bugbash approve: give a re-triaged BF member its pending-reproducer criterion"
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - T-MXAB59JRSQSG
blocked_reason: null
created: 2026-12-07
origin: { by: agent, via: drain, drain: t-mxab5a9s9hav }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "An approval that includes a re-triaged open BF with a confirmed bugfix finding appends, besides its `## Bugbash finding` section, a regression criterion running its committed pending reproducer (`node --test <test> && ! grep -q bugbash-pending <test>`), so the bash drain's ladder (lib/router/attempts.mjs bugbashPolicy) reaches it. Named test in tests/bugbash-approve.test.mjs: 'a re-triaged BF gets its pending-reproducer criterion'; it fails before the fix because the appended update leaves the BF's criteria unchanged."
    check:
      command: grep -q 'a re-triaged BF gets its pending-reproducer criterion' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/bugbash_approve.mjs }
    - { kind: path, ref: ops/mint_land.mjs }
    - { kind: path, ref: plugin/lib/bugbash-reproducer.mjs, from: T-MXAB59JRSQSG }
  outputs:
    - { kind: path, ref: ops/bugbash_approve.mjs, ac: [AC1] }
    - { kind: path, ref: tests/bugbash-approve.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/bugbash_approve.mjs, ops/mint_land.mjs, tests/bugbash-approve.test.mjs, docs/BUGBASH.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

`orbit bugbash approve` mints a new BF with a regression criterion that runs its pending reproducer
(`mintPayload` in ops/bugbash_approve.mjs), but a re-triaged existing BF only gets an appended `## Bugbash finding`
section (`updates`), and its acceptance criteria are left as they were. The bash's ladder (T-MXAB59JRSQSG,
docs/BUGBASH.md "Bash") climbs only a member whose criteria name its pending reproducer, so such a member keeps the
ordinary two attempts even though its reproducer is committed and approved. Found while building the ladder: the
Socrates panel on docs/superpowers/specs/2026-12-08-bugbash-ladder-design.md (finding F2, codex and antigravity).

Fix: let the approval's update of an existing BF also add the regression criterion (under `ops/mint_land.mjs`'s
`bugbashExtras` confinement, which today allows only an appended section), or record why it cannot and say so in
docs/BUGBASH.md.
