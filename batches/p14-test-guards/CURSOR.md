# Cursor: p14-test-guards

- Run: 2026-10-27-1-test-guards-0-1 (member of program 2026-10-27-1). Last unit done: 1 (t-mvnf9majrl1d).
- Unit 1: T-MVNF9MAJRL1D proposed closed in PR PR_NUMBER (branch fix/p14-test-guards-unit-1), conditional on its `ci-ok`.
  tests/helpers/probe.mjs now gives `probe(pattern)` (pgrep -f under LC_ALL=C: alive / dead / unknown, with `detail`),
  `waitForExit(pattern, { tries, intervalMs, what })` (unknown rejects at once) and `publish(file, content, { write })`
  (sibling write, then rename). tests/static-safety.test.mjs refuses a raw `pgrep` call in tests/ (`// probe-allow:` exempts).
- Next: unit 2, T-MVNF9M2SDENI (R3, owned processes). Its plan says "after T-MVNF9MAJRL1D (the probe helper it may use)":
  `waitForExit` is the bounded absence wait a reap-before-rmSync teardown can call. Add the R3 rule beside R5's in
  tests/static-safety.test.mjs; the rule's own sample lines live in that file, which RAW_PGREP_EXEMPT already skips for R5.
- Left: units 2 to 5 (R3, R1, R2, R4). Dropped: none.
- Found: raw `ps` probes in tests read a failed or empty reading as a state without LC_ALL=C (program-dry-launch stub state, acceptance-evidence /bin/ps reaping checks, refresh-check-timeout, acceptance-timeout, ops-tokens, ops-ui psRows, dispatch-headless): give tests/helpers/probe.mjs a ps reading and extend the R5 rule to raw ps.
- Found: R5's existsSync-then-parse half has no static rule yet: a test may still parse a file another process writes before it is whole.
