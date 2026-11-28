---
id: BF-MWOLXJ02K6PY
title: "Morse: a Claude session's shell uses its current credential after a resume, found without CLAUDE_SESSION_ID"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A resumed Claude session's shell acts as its current incarnation. With ORBIT_MORSE_DIR, ORBIT_MORSE_TOKEN and ORBIT_MORSE_SESSION in the environment naming the session's first incarnation, which a second enrolment of the same address retired (`reenrolled`, lib/morse/store.mjs:102), and the kept credential (`~/.config/orbit/morse/sessions/<session id>.json`, under the test's HOME) naming the second, active incarnation, `orbit morse inbox` exits 0 and `orbit morse transfer release <ticket>` releases the ticket as the predecessor; neither prints 'is retired (reenrolled): enroll again'. An environment credential whose incarnation is active is still used as today, and so is a retired one when no kept credential of the same address is active (the refusal is unchanged). The case 'a resumed session's shell uses its kept credential over a retired one in its environment' in tests/morse-credential.test.mjs holds it and fails on the code before the fix, where `credential()` (ops/morse.mjs:101-105) returns the environment's retired token."
    check:
      command: "grep -q \"a resumed session's shell uses its kept credential over a retired one in its environment\" tests/morse-credential.test.mjs && node --test tests/morse-credential.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "A Claude session's own shell finds its kept credential with no ORBIT_MORSE_* variable and no CLAUDE_SESSION_ID or CODEX_THREAD_ID: run as a descendant of a Claude process whose session record (`<sessions folder>/<pid>.json`, OPS_CLAUDE_SESSIONS in the test) names the session, `orbit morse inbox` exits 0 instead of 'this session is not enrolled with Morse'. The first Claude ancestor decides, as `operatorSession` (plugin/lib/worktree-owner.mjs:198) decides: with the record on an outer Claude process only, or no record, the command still says it is not enrolled and never borrows the outer session's credential. An environment credential naming another address (a launcher's, for a run the session started) is still that run's. The case 'a session's own shell finds its kept credential by its Claude ancestor' in tests/morse-credential.test.mjs holds it, with the process tree stubbed at the `ps` boundary (tests/helpers/claude-bg-ps.mjs), and fails on the code before the fix."
    check:
      command: "grep -q \"a session's own shell finds its kept credential by its Claude ancestor\" tests/morse-credential.test.mjs && node --test tests/morse-credential.test.mjs tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    text: "docs/MORSE.md's 'Sessions' bullet for a Claude Code session (the one ending 'A resumed session enrolls again.') says that a session's commands find its credential through its Claude process's session record when its shell has none, and that after a resume they use the kept credential when the shell still holds the retired incarnation's. changelog.d/bf-mwolxj02k6py.md says what the next `orbit update` changes: `orbit morse` commands in a resumed Claude session's shell, and in a shell with no Morse variables, act as the session's current incarnation instead of failing with 'is retired (reenrolled)' or 'not enrolled'."
    check:
      command: "grep -q 'session record' docs/MORSE.md && grep -q 'retired incarnation' docs/MORSE.md && test -f changelog.d/bf-mwolxj02k6py.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: lib/morse/session.mjs }
    - { kind: path, ref: lib/morse/claude.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: tests/morse-transfer.test.mjs }
    - { kind: path, ref: tests/worktree-owner.test.mjs }
    - { kind: fixture, ref: tests/helpers/claude-bg-ps.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "credential() in ops/morse.mjs: an active environment credential; else the kept credential of the same Claude address when the environment's is retired and the kept one active; with no environment credential, the kept credential of the session named by the first Claude ancestor's session record; then CLAUDE_SESSION_ID or CODEX_THREAD_ID as today", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/MORSE.md, 'Sessions'; changelog.d/bf-mwolxj02k6py.md", ac: [AC3] }
  effects:
    writes: ["ops/morse.mjs", "lib/morse/session.mjs", "tests/morse-credential.test.mjs", "tests/fixtures/review-coverage-extra/morse-credential.json", "docs/MORSE.md", "changelog.d/bf-mwolxj02k6py.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20539-4cb6-7ea0-94a7-534c162634ca, usage: { input: 71906, cache_read: 844288, output: 7558 }, context_pct: 34.1 }
---

A Claude session that was resumed cannot act through Morse from its own shell: `orbit morse transfer release` (and
every session command) authenticates with the incarnation the resume retired, and Morse refuses it. With the Morse
variables unset, the same command says the session is not enrolled, because the fallback lookup needs a variable Claude
Code's Bash tool does not set. Together they made the first real transfer in Orbit's own repository fail
(EN-MWK1WQUCI4XH's evidence, ticket tr-89c3fc38-7504-4c98-90b8-20f69a2b5deb): an operator who attaches to a session to
ask it to release gets a session that cannot.

These are two of the four defects found on that transfer, minted as one task because they share one fix site,
`credential()` in ops/morse.mjs, and one test file.

## What was seen

2026-11-20, Claude Code 2.1.311, installed Orbit 2026.11.20-1. A session dispatched from BACKLOG as a background session
(`claude --bg`) on BF-MWN35WPNJW5U was enrolled by the plugin's SessionStart hook as
`morse:claude:2d8c2b14-5ea7-432d-8ed9-71993a502d3e`, incarnation inc-ae5000f6 (journal seq 2911, 02:31:39Z). The
operator requested a transfer of its worktree (seq 3288, 05:45:37Z), then attached to the session (`claude attach`),
which resumed it in a new process: SessionStart enrolled it again, incarnation inc-958af1e8 (seq 3292, 05:46:24Z),
retiring the first.

- From the resumed session's shell, `orbit morse transfer release tr-89c3fc38-...` printed:
  `incarnation inc-ae5000f6-... of morse:claude:2d8c2b14-... is retired (reenrolled): enroll again`.
- The kept credential `~/.config/orbit/morse/sessions/2d8c2b14-5ea7-432d-8ed9-71993a502d3e.json` named inc-958af1e8,
  with `pid` 14370, the resumed Claude process. `~/.claude/sessions/14370.json` names session
  2d8c2b14-5ea7-432d-8ed9-71993a502d3e (`kind: bg`).
- With ORBIT_MORSE_DIR, ORBIT_MORSE_TOKEN and ORBIT_MORSE_SESSION unset, the same command printed
  `orbit morse: this session is not enrolled with Morse`.
- With `CLAUDE_SESSION_ID=2d8c2b14-...` supplied by hand (and the variables unset) it found the credential and reached
  the lock check (where BF-MWOLXM7X45WK's defect aborted it).

## What is wrong

Confirmed in the code on origin/main (0917fc27):

- **Where the stale token comes from.** `enrollAtStart` (lib/morse/claude.mjs:46-67) writes the new credential to the
  kept file (`keepCredential`, :61-62) and appends `export ORBIT_MORSE_DIR=... ORBIT_MORSE_TOKEN=...
  ORBIT_MORSE_SESSION=...` to `CLAUDE_ENV_FILE` (:63-65). Claude Code gives each SessionStart run its own env file and
  keeps them: the session's folder `~/.claude/session-env/2d8c2b14-.../` holds `sessionstart-hook-10.sh` (written
  02:31Z, exporting inc-ae5000f6's token) and `sessionstart-hook-9.sh` (written 05:46Z, exporting inc-958af1e8's). The
  resumed session's shell held the first one's token, so Claude Code sources both and the first enrolment's export is
  the one left (consistent with the files being read in the numeric order of their suffix; the order is Claude Code's
  and undocumented). The token did not come from the `claude --bg` launcher: the first enrolment was the hook's own
  (`task: null`, `run: null`, seq 2911), which `enrollAtStart` makes only when the environment holds no credential naming
  this session (:52-53).
- **Why the shell uses it.** `credential()` (ops/morse.mjs:101-105) returns `envCredential(env)` whenever
  ORBIT_MORSE_TOKEN and ORBIT_MORSE_DIR are set, without asking whether that incarnation is still active, so the kept
  file's current credential is never read. `authenticate` (lib/morse/broker.mjs:45) then refuses the retired
  incarnation.
- **Why the fallback finds nothing.** With no environment credential, `credential()` looks the kept file up by
  `env.CLAUDE_SESSION_ID` or `env.CODEX_THREAD_ID`. Claude Code's Bash tool sets neither in the session's shell (it was
  absent there on 2026-11-20). The function's own comment says the lookup is "by the Claude session record of an
  ancestor": what plugin/lib/worktree-owner.mjs already does in `operatorSession` (:198-219), which walks the shell's
  ancestors to the first Claude process (`claudeComm`, :192) and reads its `<claude home>/sessions/<pid>.json` record for
  the session id, refusing to borrow an outer session's. `credential()` never calls it.

The tests do not see either: tests/morse-transfer.test.mjs:163 supplies `CLAUDE_SESSION_ID` by hand, and every other
session-side case passes ORBIT_MORSE_TOKEN for an incarnation that is still active.

## Root-cause hypothesis

`credential()` trusts the shell's environment over the kept file without checking the environment's incarnation, and its
kept-file lookup keys on a variable the Claude shell does not have instead of the ancestor's session record it describes.
Confirming evidence: on the code before the fix, AC1's case (an environment naming a retired incarnation, a kept file
naming the active one) gets the 'is retired (reenrolled)' refusal, and AC2's case (no variables, a stubbed Claude
ancestor with a session record) gets 'not enrolled'. Refuting evidence would be either command succeeding before the fix.

## The rule

`credential(env)`, in order:

1. An environment credential (ORBIT_MORSE_TOKEN and ORBIT_MORSE_DIR) whose incarnation is active in that Morse folder's
   journal is used, as today: a launcher's credential stays its run's.
2. An environment credential whose incarnation is not active, and whose address is a Claude session's
   (`morse:claude:<native>`, `sessionAddress`, lib/morse/broker.mjs), gives way to the kept credential for that native id
   when the kept one has the same address and directory and its incarnation is active. Otherwise the environment's is
   returned, and the refusal is today's.
3. With no environment credential: the session named by the first Claude ancestor's session record (`operatorSession`,
   shared, not rewritten), then `env.CLAUDE_SESSION_ID`, then `env.CODEX_THREAD_ID`; the first with a kept credential is
   used.

Only Claude keeps a credential file (`keepCredential` is called only from lib/morse/claude.mjs:53 and :62), and every
enrolment rewrites it, so the kept file names the session's newest incarnation.

Agent decision (2026-11-20, yolo): A (the resumed shell's stale token) and B (the lookup with no variables) are one task. Why: both are `credential()` in ops/morse.mjs, both are proved by the same fixture (a kept credential and a Morse folder) in one new test file, and either fix alone leaves the resumed session's release failing (with the variables it reads the retired token; without them it finds nothing). Alternatives: two independent tasks (rejected: two edits to one five-line function, so the second would conflict with the first); two tasks, the second waiting on the first in `depends_on` (rejected: the operator's release stays broken until both land, for no separation the code gains).

Agent decision (2026-11-20, yolo): fix the choice in `credential()`, not the env files. Why: Claude Code keeps one env file per SessionStart run and decides their order itself, so whatever a resume appends, an earlier file can still be read after it; the kept file is Orbit's own and rewritten at every enrolment, and the journal says which incarnation is active. Alternatives: rewrite or empty the older `sessionstart-hook-*.sh` files at re-enrolment (rejected: they are Claude Code's internal files, named and ordered by an undocumented scheme); stop exporting the token and read only the kept file (rejected: `notOperator`, ops/morse.mjs:93-98, and the ask guard, plugin/hooks/ask-guard.mjs:33, read ORBIT_MORSE_TOKEN's presence to tell an enrolled session's shell, and a launcher's headless run has no kept file of its own address to read); prefer the kept file whenever one exists (rejected: a run a session launched inherits the session's ancestry and carries its own launcher credential, which must stay its own).

## How

Follow templates/kinds/bugfix.md: write AC1's and AC2's cases first and run them on the parent commit.

1. Reproduce. tests/morse-credential.test.mjs, with a fixture like tests/morse-transfer.test.mjs's (`fixture`,
   lines 28-43: a temporary repository, `setupMorse`, a grant) and a temporary HOME. AC1: `enroll` the same
   `morse:claude:<native>` twice (the second retires the first), `keepCredential(native, { dir, token: second, address,
   pid })`, then run `main` from ops/morse.mjs with `ORBIT_MORSE_DIR`, `ORBIT_MORSE_TOKEN` (the first token) and
   `ORBIT_MORSE_SESSION`, for `inbox` and for `transfer release` of a requested ticket (`transferCli`'s shape,
   tests/morse-transfer.test.mjs). AC2: run ops/morse.mjs in a child process with PATH's `ps` stubbed by
   `backgroundClaudePs` (tests/helpers/claude-bg-ps.mjs) and OPS_CLAUDE_SESSIONS naming a folder with `<SPARE>.json`
   for the session, no Morse variables and no CLAUDE_SESSION_ID; then the same with the record on the daemon's pid only.
   Record the commands and outputs in this file.
2. In ops/morse.mjs, put the rule above in `credential()`; whether an incarnation is active is
   `load(dir).state.sessions[token.split('.')[0]]?.status === 'active'` (as lib/morse/claude.mjs:55 reads it). A helper
   in lib/morse/session.mjs is fine; import `operatorSession` from plugin/lib/worktree-owner.mjs.
3. Keep tests/morse-transfer.test.mjs's `CLAUDE_SESSION_ID` case (:163) passing unchanged.
4. docs/MORSE.md's 'Sessions' bullet and changelog.d/bf-mwolxj02k6py.md (AC3);
   tests/fixtures/review-coverage-extra/morse-credential.json maps every module the new test imports (ops/morse.mjs,
   lib/morse/broker.mjs, session.mjs, settings.mjs, store.mjs, grant.mjs, transfer.mjs, plugin/lib/worktree-owner.mjs,
   tests/helpers files) to it; run tests/review-inventory.test.mjs.
5. Search for siblings and list them under Found work. Candidates: `notOperator` (ops/morse.mjs:93) refuses an
   operator command in an enrolled shell only by ORBIT_MORSE_TOKEN, so a shell with no variables is not told it belongs
   to a session (it has no terminal either, which refuses it today); lib/morse/claude.mjs:145 and the hooks read the
   kept file by `payload.session_id`, which they do have.

## Tests that prove it

- tests/morse-credential.test.mjs, 'a resumed session's shell uses its kept credential over a retired one in its
  environment': the environment's first token, the kept second token: `inbox` exits 0 and the release moves the ticket
  to `assigned` (with `writers` quiet and the worktree's lock naming the session, as the transfer fixture locks it).
  Also: an active environment token with an unrelated kept file: the environment's is used; a retired environment token
  and a kept file of another address: the refusal is 'is retired (reenrolled)', as today.
- The same file, 'a session's own shell finds its kept credential by its Claude ancestor': the stubbed tree with the
  record on `claude bg-spare`: `inbox` exits 0; the record only on the outer process: 'not enrolled'; an environment
  credential for another address (a launched run's) beside the ancestor's record: the run's is used.

## Checks

AC1 and AC2 fail today: tests/morse-credential.test.mjs does not exist. AC3 fails: docs/MORSE.md does not say
'retired incarnation' and no changelog fragment exists.

## Out of scope

- The order in which Claude Code reads a session's env files, and those files themselves.
- `notOperator` and the ask guard's detection of an enrolled shell (a sibling, above).
- Codex sessions' credentials: their launchers pass them in the environment and keep no file.
- The transfer's lock check after a resume: BF-MWOLXM7X45WK.

## Related

Found during EN-MWK1WQUCI4XH's real transfer (its '## Evidence'), with BF-MWOLXM7X45WK (a resume invalidates a pending
transfer) and BF-MWOLXMWFKEW1 (a status-line command counted as a writer). No `depends_on`: those write
lib/morse/transfer.mjs and other paragraphs of docs/MORSE.md ('Transfers'); this task writes 'Sessions' and
ops/morse.mjs.

## Reproduction and cause (2026-11-23)

On parent f38b66e8, before changing runtime code, `node --test tests/morse-credential.test.mjs`
failed: 12 passed, 5 failed (including the resumed-session parent and its two subtests).
Both `inbox` and `transfer release` exited 2 with `is retired (reenrolled): enroll again`;
the ancestor-only inbox exited 2 with `this session is not enrolled with Morse`.
The precedence case also failed because the explicit id was selected instead of the ancestor.

Root-cause hypothesis: ops/morse.mjs:101-105 returns the environment credential without consulting
its journal status and omits operatorSession from the no-environment lookup. The observed refusals
confirm both paths; successful commands before a fix would have refuted the hypothesis.
The fix will retain active launcher credentials, replace an inactive Claude credential only with
an active kept credential of the same address and directory, and reuse operatorSession for ancestry.

After the fix, `node --test tests/morse-credential.test.mjs tests/morse-transfer.test.mjs tests/review-inventory.test.mjs`
passes all 54 tests. The new cases cover missing/malformed kept files, wrong address/directory, inactive kept
incarnations, non-Claude credentials, an active launcher's distinct mailbox, the first Claude ancestor boundary,
and the explicit-id fallback order. Transfer release reaches `assigned` and moves the session lock to its ticket.
The existing CLAUDE_SESSION_ID transfer test is unchanged.

Agent decision (2026-11-23, yolo): keep the implementation entirely in credential() and test through the CLI with hermetic process-boundary fixtures. Why: the existing operatorSession helper already enforces the first-ancestor boundary and the broker remains responsible for authentication. Alternatives: add a second ancestry walker (rejected: duplicates the identity boundary); change Claude's retained env files (rejected: depends on undocumented ownership and sourcing order).

## Found work

- `notOperator` in ops/morse.mjs still identifies an enrolled shell by ORBIT_MORSE_TOKEN alone; without it,
  the terminal check rejects the shell today. This attribution improvement is outside the initiative's required
  members and this task's scope, so it is recorded without minting under the drain's restricted grant.
- lib/morse/claude.mjs and plugin/hooks/ask-guard.mjs read the kept credential using the hook payload's session id,
  which is available there; they do not share the missing-shell-variable defect.
- Pending-transfer lock validation after resume remains BF-MWOLXM7X45WK; writer classification remains
  BF-MWOLXMWFKEW1. This test requests its ticket after reenrollment to isolate credential selection.

Lesson: none.
