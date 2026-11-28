---
id: RS-MV5XYS00903K
title: Confirm every orbit chain program command writes plain output when stdout is not a TTY or NO_COLOR is set
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md's command table (section 13) says that every `orbit chain program` command writes plain stdout, JSON or text with no ANSI escapes, whatever the TTY and NO_COLOR, so a ticker or a scheduled tick can parse `status --json` (its `waiter.pid`, `worktree_wait.pid`) and `ready`'s verdict; and that `status` prints JSON with or without `--json`. The claim is pinned by a named test 'every program subcommand writes plain stdout' in tests/program.test.mjs that runs `check`, `ready`, `status`, `next`, `log`, `stop`, `wake` and `mint-slot` on the dry fixture with stdout piped, once with NO_COLOR unset and once set, and asserts no byte 0x1b in stdout or stderr."
    check:
      command: grep -q 'no ANSI' docs/PROGRAM.md && node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Found while running the adopting project's first large unattended program (71 units, 11 stages, 2026-10-12 and
13) from a scheduled tick outside a terminal: a tick that read a pid from `program status` output would break on
an ANSI escape, and nothing pinned that there is none.

The code as read on 2026-10-13, to be confirmed by the test. bin/orbit:58 execs `node chain/program.mjs`. Nothing
under chain/ imports ops/style.mjs or writes an escape: a grep for `\x1b`, `\u001b`, `\033`, `\e[`, `style.mjs`,
`NO_COLOR` and `FORCE_COLOR` over chain/ and bin/orbit finds nothing, and the only `isTTY` is chain/start.mjs:71,
an interactive-prompt check. `init`, `status`, `next`, `report`, `log`, `rebase` and `stop` print
`JSON.stringify(result, null, command === 'status' ? 2 : 0)` (chain/program.mjs:609-620); `supervise`
(:575-583), `verify-intake` (:586-589) and `ask` (:590-595) print JSON; `boundary`, `settle`, `wake` and
`mint-slot` print JSON (chain/program-runtime.mjs:424); `check` prints JSON with `--json` and plain text
otherwise (chain/program-check.mjs:232-233); `ready` prints JSON with `--json` and `formatVerdict`
(chain/ready.mjs:346, unstyled) otherwise. Errors and usage go to stderr as text. `status` accepts `--json`
(:597) but always prints JSON. The pid-bearing fields are `waiter.pid`, `worktree_wait.pid` (docs/PROGRAM.md:327)
and `last_event.supervisor_pid` (chain/program.mjs:327-342). So the answer appears to be yes, with no test
pinning it: no program test mentions NO_COLOR or a TTY.

The two open NO_COLOR tasks do not cover this: BF-MV4W0O4DCB86 makes tests/ops-tokens.test.mjs pin its own colour
mode and BF-MV5ALKJGR946 does the same for tests/ops-tooling.test.mjs and tests/ops-ui.test.mjs, both about Ops
fixtures under an inherited NO_COLOR=1, not about chain program output. A gap seen outside this task's scope, to
list as found work rather than fix here: ops/style.mjs:9-10 turns colour off on any non-empty NO_COLOR and never
checks `isTTY`, so Ops output that uses it emits escapes when piped unless NO_COLOR is set.

Expected: the claim is written where a ticker's author reads it, and a test keeps it true.

Agent decision (2026-10-13, yolo): mint a small docs task with the pinning test rather than extend BF-MV4W0O4DCB86 or BF-MV5ALKJGR946. Why: those tasks fix Ops test fixtures and say production NO_COLOR behaviour is right; this one documents and pins chain program output, which they never touch. Alternatives: extend BF-MV5ALKJGR946 (rejected: a chain program assertion in an Ops UI fixture task would split its scope); close the finding with no task (rejected: nothing would pin the claim a scheduled tick relies on).

Agent decision (2026-10-13, yolo): the pinning test drives `ready` through chain/program-ready.mjs's `main` with the headroom reader injected, as the existing `programReady` helper does, and every other command through chain/program.mjs as bin/orbit execs it. Why: the real machine readers run `gh api` and read the operator's token cache; the injected reader keeps the test offline while stdout is still a pipe. Alternatives: the raw CLI for `ready` (rejected: network and the operator's cache); leaving `ready` out (rejected: the criterion lists it and it is the one text-mode verdict a ticker parses).

Agent decision (2026-10-13, yolo): the test runs `wake` after `stop`, so it answers `stale` instead of re-entering a live program. Why: a live `wake` calls `boundaryProgram`, which would launch a real boundary session from the CLI; the output path is the same JSON print either way. Alternatives: `wake --fire <stale generation>` (rejected: exercises only the waiter's own entry, not the operator form); a stubbed launcher (rejected: the CLI has no launch injection).

Agent decision (2026-10-13, yolo): one fresh dry fixture per colour mode, `NO_COLOR` and `FORCE_COLOR` deleted from the inherited environment before each pass. Why: `init` refuses a second init of a stopped program, and an inherited `NO_COLOR=1` (the case BF-MV4W0O4DCB86 and BF-MV5ALKJGR946 hit) would make the "unset" pass a second "set" pass. Alternatives: re-initialising one fixture (rejected: refused after `stop`); trusting the inherited environment (rejected: the unset pass would silently vanish under a launcher's NO_COLOR=1).

Found work (minted here, 2026-10-13): BF-MV60OAWALZ9T, ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set; BF-MV61L4CHCQKC, program-brief length cap counts the checkout path, so the test fails in a worktree with a long branch name.

AC2 evidence (2026-10-13): `npm test` in this worktree after `npm ci` fails one test, tests/program-brief.test.mjs's compact-prefix cap, at 16022 characters against a cap of 16000 because the brief embeds this worktree's 100-character path once; the same test passes from a 40-character clone of this branch (15942 at ~/orbit-dev), and every other test in the suite passes here. That is BF-MV61L4CHCQKC, not this change: the brief never reads docs/PROGRAM.md or the tests.
