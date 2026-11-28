# p12-briefs-tooling cursor

- Run: 2026-10-23-1-briefs-tooling-0-1.
- Unit 7: EN-MVIXIGITTPRC implemented; proposed closure is conditional on final-head ci-ok and merge. Local AC1/AC2 verified; suite-green stays unmarked locally and is recorded in the PR body.
- templates/kinds/feature.md now requires a failure at the feature's own boundary, assertions on the criterion's observable outcome, stubs only at process boundaries, one named test per rule and no redundant case.
- Only BACKLOG-UNIT.md's "How to do one" section changes: write the fixed-shape approach note before editing; commit and run tests red before implementation and paste failing output under the criterion; copy the nearest existing test and use the kind template's fixture helper for new files.
- Eight named presence-only tests pin the new sentences. Red evidence comes from the test-only commit; these tests do not measure agent compliance. No CI tautology gate, runtime change or required-tag change.
- Unit 6's AGENT.md CI diagnosis, local reproduction, closure reversal, canonical causes and two-round ceiling remain intact.
- Unit 5: T-MVIBO5UDCNG2 remains open, routed ops for the original failing invocation, stderr and per-command exit capture; AC1/AC2 unmet. Its coverage characterizes behavior rather than reproducing the historical failure.
- Preserve the Bash one-shell start rule. Any eventual base-verdict fix first activates in the first program initialized after the next operator orbit update, not in program 2026-10-23-1.
- Unit 4's worktree-isolation and operator-dispatch guidance remains intact.
- Remaining plan units: none after unit 7 lands.
- Dropped: none.
- Found: none.
