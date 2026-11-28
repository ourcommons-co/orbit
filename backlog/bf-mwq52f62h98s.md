---
id: BF-MWQ52F62H98S
title: "Router requalify: the Claude probe holds a correct child whose answer frames the marker, and loses the child's transcript"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A managed child whose answer contains the random marker inside other words ("The contents of input.txt are <marker>") is accepted, a wrong answer ("WRONG") is still independently rejected, and the child's transcript is copied into the evidence directory as <harness>-child-<key>.jsonl.
    check:
      command: node --test --test-name-pattern "managed qualification" tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/probes/native.mjs }
    - { kind: path, ref: lib/router/children.mjs }
  outputs:
    - { kind: interface, ref: "orbit router requalify: the probe's independent check accepts an answer containing the marker; evidence keeps the child transcript and the client's stdout", ac: [AC1] }
  effects:
    writes: [lib/router/probes/native.mjs, tests/router-practical.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.762594, session: b45025e9-e3ef-4a5e-b48a-676321e4ecdd, usage: { input: 103, cache_creation: 52857, cache_read: 8703931, output: 29927 }, context_pct: 20.9 }
---

After BF-MWQ3AWA6HXDX signed the requalify Claude probe in, the operator's third run (2026-11-21,
`~/.orbit/router/requalify-L3f9zZ`, Claude Code 2.1.311) got further: the guard denied `orbit-child:missing` and
allowed `orbit-child:one`, the receipt was `confirmed` (claude-fable-5-1, low), but the child ended `held` with
`acceptance: failed, independent-check-failed: AC1 failed`, and requalify reported `'held' !== 'accepted'`.

The probe's independent check required an assistant text exactly equal to the random marker. The child's brief
(`childBrief` in lib/router/children.mjs) adds the declared scope, an acceptance contract and "Your report is evidence,
not independent acceptance", which invites a framed report rather than the bare contents. The transcript that would
show the answer lived in the scratch project and was deleted with it, so the cause could not be read back.

Fix: the check accepts an answer that contains the marker (a fresh UUID, so containing it still proves the file was
read; "WRONG" is still rejected); the probe keeps the client's stdout (`claude-stdout.jsonl`) and each child's
transcript (`<harness>-child-<key>.jsonl`) in the evidence directory, and the held assertion names the acceptance.
If the next live run still holds, those files say why.
