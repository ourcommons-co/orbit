---
id: BF-MV3X4U6U59H7
title: A concurrent fetch into the shared .git fails a unit launch with 'cannot lock ref'
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`fetchBase` (chain/ready.mjs) retries a fetch whose output matches the ref-lock race (`cannot lock ref`, `unable to update local ref`, `.lock': File exists`) up to three times a second apart and returns the first success; any other failure returns at once; the pre-flight (`gather`) and `syncMain` (chain/start.mjs) fetch through it. tests/ready.test.mjs gives a stub whose first fetch fails with `cannot lock ref` and second succeeds, and asserts `fetch.ok`; a stub failing three times still blocks with `fetch-failed`; a `fatal: could not read from remote repository` is not retried."
    check:
      command: "node --test tests/ready.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "chain/launch-agent.sh retries its `git pull --ff-only` of the main checkout the same way (three tries, one second apart, only on the ref-lock race) and still exits 1 with the error on anything else; `shellcheck -S warning chain/launch-agent.sh` passes and a test pins the retry."
    check:
      command: "shellcheck -S warning chain/launch-agent.sh && node --test tests/launch-agent.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Seen 2026-10-11 in program 2026-10-11-3, run 2026-10-11-3-tooling-0-3: unit 2's agent merged #179 (23b573b) at
14:27Z, and the supervisor launched unit 3 at the same moment. chain/launch-agent.sh's `git -C $MAIN pull -q
--ff-only origin main` failed with `error: cannot lock ref 'refs/remotes/origin/main': is at 23b573b but expected
f411127`: another process (the agent's worktree, which shares the main checkout's .git, fetching after its merge)
updated the ref between the pull's read and its lock. The supervisor ended the run `launch-failed`, and the
program spent a two-minute `retry`. Every unit boundary has this window, so it recurs by chance.

Git's ref-lock failure is transient: the second fetch a second later sees the moved ref and succeeds. The three
places Orbit fetches `origin/<base>` into the shared .git around a launch (the pre-flight, `syncMain`, and the
launcher's pull) should retry it a few times and still fail closed on anything else.
