---
id: CH-MWN3D3QS7S7C
title: "Verify automatic bounded Beam dispatch on the adopter Mac"
type: CH
status: BLOCKED
owner: operator
stream: needs_operator
kind: docs
points: 2
depends_on: [RS-MWN3D3DX7O4O]
blocked_reason: "Await the unminted bounded-workspace qualification and Router integration members of T-MWMZ7FFU5VJK (steps 2 and 3), a release carrying them, its installation, and the adopter activation pilot (external T-BHYTJJBD6P6D)."
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review the installed release, refreshed machine qualification, successful external activation pilot and the dispatch evidence. Verify each reference against the same dispatch before closing."
    check: { command: "grep -qE '^First eligible release: v[0-9]' backlog/ch-mwn3d3qs7s7c.md && grep -qE '^Activation pilot: .* passed [0-9]{4}-' backlog/ch-mwn3d3qs7s7c.md", expected_exit: 0 }
  - id: AC2
    covers: docs-accurate
    text: "The sanitized evidence ties the selected profile, actual model and effort, revalidated boundary, confirmed receipt, independent check and accounting to one real automatic dispatch. Review the linked originals."
    check: { command: "jq -e '(.dispatch_id | strings | length > 0) and .selection == \"Let Orbit decide\" and .profile == \"beam-low\" and .harness == \"mirror\" and .provider == \"reflection\" and .model == \"Beam-1.0-501B-A23B\" and .effort == \"low\" and .receipt == \"confirmed\" and .boundary.revalidated == true and (.boundary.evidence | strings | length > 0) and .check.passed == true and (.check.evidence | strings | length > 0) and ((.usage | type == \"object\" and length > 0) or (.unresolved_reservation | strings | length > 0))' docs/research/bounded-beam-dispatch.json", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "Final-head ci-ok passes. Record its run and SHA in the pull request."
    check: { command: "npm test", expected_exit: 0 }
route: { class: ops, detail: "Operator runs the real adopter pilot after installation and activation." }
spec:
  inputs:
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: doc, ref: docs/ROUTER.md }
    - { kind: interface, ref: "orbit dispatch --headless" }
  outputs:
    - { kind: path, ref: backlog/ch-mwn3d3qs7s7c.md, ac: [AC1] }
    - { kind: fixture, ref: docs/research/bounded-beam-dispatch.json, ac: [AC2] }
  effects:
    writes: [backlog/ch-mwn3d3qs7s7c.md, docs/research/bounded-beam-dispatch.json]
  capabilities:
    required: [macos-only, node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

Still BLOCKED, and the block is real. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added.

RS-MWN3D3DX7O4O is DONE (its native qualification passed). The two members this task waits for, the
bounded-workspace qualification and the Router integration (steps 2 and 3 of T-MWMZ7FFU5VJK), have not been
minted: no task file names them, the two test files T-MWMZ7FFU5VJK cites do not exist, and the `beam-low` profile
is still unrestricted. Nothing here can move until someone mints them. Once the integration member exists, this
task should depend on it; that edge cannot be added before the id exists.

**The operator's step:** install the release on the adopter machine, pass the pilot there, and choose "Let Orbit
decide" on one real task. An agent mints steps 2 and 3 first, and afterwards writes the sanitised record from the
dispatch records.

AC1's second half accepted any text after "Activation pilot:", "pending" included. It now requires the word
passed and a date, and uses `grep` (not `rg`, which a CI runner may lack). Both checks fail today.
docs/research/bounded-beam-dispatch.json is created by this task. It ends in a paid dispatch, hence
`consequence: high`.

External prerequisite for final acceptance only: adopter activation task `T-BHYTJJBD6P6D` must pass its ordinary-task pilot. Record the first eligible release carrying Router integration and verify installation on the adopter Mac. Refresh the machine qualification, verify allowance and select **Let Orbit decide** on one fully specified, low-consequence small task with an independent check.

Save the sanitized fields verified by AC2 in `docs/research/bounded-beam-dispatch.json`. Keep private evidence on the machine and include stable references that resolve to the same dispatch. An explicit manual selection, a fixture or a fallback leaves this task open. Close this member and the initiative only after reviewing that dispatch against all criteria.

Operator decision (2026-11-26): keep it blocked, and name the gap. RS-MWN3D3DX7O4O passed on 2026-11-19, but T-MWMZ7FFU5VJK steps 2 and 3, the bounded-workspace qualification and Router integration members, are not minted yet, so no release can carry the integration. This check waits on those members, a release carrying them, and the external adopter pilot T-BHYTJJBD6P6D.
