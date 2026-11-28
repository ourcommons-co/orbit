---
id: BF-MWSO8RDK0FFH
title: Say that an orbit plan --input file is missing instead of calling its path untrusted
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit plan create`, `update` and the other commands that take `--input <file>` answer a path that does not exist with `invalid: --input: missing file \"<path>\"` and exit 2, and write nothing. A dangling symlink, a symlink and a file others can write still get the trust refusal they get today, and `--input -` still reads stdin. The case 'a missing --input on a plan mutation is named as missing' in tests/durable-plan-cli.test.mjs holds it for create, update and receipt, and fails on the code before the fix, where the message is `untrusted plan path: expected owned, private, non-symlink storage`."
    check:
      command: "grep -q 'a missing --input on a plan mutation is named as missing' tests/durable-plan-cli.test.mjs && node --test tests/durable-plan-cli.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/plan.mjs" }
    - { kind: path, ref: "tests/durable-plan-cli.test.mjs" }
  outputs:
    - { kind: interface, ref: "orbit plan <mutation> --input <missing file>: the missing-file refusal", ac: [AC1] }
  effects:
    writes: ["ops/plan.mjs", "tests/durable-plan-cli.test.mjs", "backlog/bf-mwso8rdk0ffh.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20704-7959-7f80-bf4d-8583922f3218, usage: { input: 49380, cache_read: 870272, output: 4512 }, context_pct: 13 }
---

`orbit plan create --input missing.json` blames the file's ownership instead of saying it is not there. Recorded as
found work by BF-MWQAOU2YFPOF (#1432), which fixed the same thing for `orbit plan route`, and left there under the
drain's restricted grant.

## What is wrong

Verified on origin/main 520756af. In ops/plan.mjs the mutation branch (line 129) is
`else input = readBoundedJson(file)` with no check before it. `route` in the same file tests the path with `lstatSync`
and, on ENOENT, throws `--input: missing file "<path>"` (line 43); every other error is left to the bounded reader. Run
while minting: `node ops/plan.mjs create --expected-revision 0 --input missing-x.json` exits 2 with
`orbit plan: invalid: untrusted plan path: expected owned, private, non-symlink storage`, which sends the reader to
check permissions.

## Root-cause hypothesis

#1432 added the check inside `route` rather than at a point both branches share. Confirming evidence: the two messages
above for the same kind of path.

## How

Follow templates/kinds/bugfix.md. Share the lstat check between the two branches (a small helper in this file). lstat,
not stat, so a dangling symlink still reaches the trust refusal. `orbit plan validate` and the child-contract readers
already have their own messages or take no `--input` file here: check, and list anything else under Found work.

## Tests that prove it

Beside the `plan route ... --input preserves existing durable state` cases in tests/durable-plan-cli.test.mjs, with
their fixture: no plan record is created or changed, and the dangling-symlink case keeps its own message.

## Investigation

Before the fix, on parent 1e10db7c0e36434bb1ca2ff27bc3b234718a25e6,
`node --test --test-name-pattern 'a missing --input on a plan mutation is named as missing' tests/durable-plan-cli.test.mjs`
failed (exit 1): create returned `invalid: untrusted plan path: expected owned, private, non-symlink storage`.
The mutation branch at ops/plan.mjs:129 calls readBoundedJson directly, while route at lines 41–46 checks lstat first.
Hypothesis: the route-only existence check causes the inconsistent diagnostic. Sharing that check should make the
regression pass without changing trust refusals; a continued trust diagnostic for an absent ordinary path would refute it.

## Cause and fix

Confirmed: the new regression failed with the ownership diagnostic on unchanged production code.
A shared readInputFile helper now performs the existing route lstat preflight for route and every file-based
mutation before calling the bounded reader. Stdin still takes its separate existing branch. Tests cover all seven
mutations with absent and existing durable state, plus symlink, dangling-symlink and writable-file refusals.

## Found work

None. Checked ops/plan.mjs: validate accepts no --input, show/history reject it, and all mutations use the shared
reader. ops/router.mjs child-contract and dispatch readers already have explicit lstat missing-file diagnostics.
The durable store's other bounded reads handle persisted records and validation citations, not CLI --input.

## Agent decisions

Agent decision (2026-11-23, yolo): share the file preflight in ops/plan.mjs and leave the bounded store reader unchanged. Why: the CLI owns the --input diagnostic and the store also reads persisted records. Alternatives: change the store globally (rejected: changes unrelated record errors); duplicate the route check in mutations (rejected: lets the two diagnostics drift again).

Lesson: none
