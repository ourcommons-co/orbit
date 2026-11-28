---
id: BF-MV60OAWALZ9T
title: ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With NO_COLOR unset and stdout not a TTY, ops/style.mjs's `roles`, `reset`, `paint` and `shellBold` are empty strings, and with stdout a TTY (or FORCE_COLOR set) they carry SGR codes; a named test in tests/ops-ui.test.mjs runs a child with stdout piped once with NO_COLOR unset and once with FORCE_COLOR=1 and asserts byte 0x1b is absent and present respectively. The test fails on the code before the fix (the piped, NO_COLOR-unset child writes an escape today)."
    check:
      command: "! (env -u NO_COLOR -u FORCE_COLOR node --input-type=module -e \"import('./ops/style.mjs').then(m => process.stdout.write(m.roles.ok + m.reset))\" | od -An -c | grep -q 033) && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, with the Ops view and menu fixtures that today rely on escapes under a piped stdout selecting colour explicitly (FORCE_COLOR=1 or an injected mode), so pinning the production default breaks none of them.
    check:
      command: npm test
      expected_exit: 0
---

ops/style.mjs:9-10 decides colour from NO_COLOR alone and never checks process.stdout.isTTY, so every Ops view that imports it (ops/backlog_view.mjs, ops/program_watch.mjs, ops/chain_watch.mjs, ops/tokens.mjs and the rest) writes SGR escapes when its stdout is piped or redirected, unless the caller sets NO_COLOR. Found while pinning that chain program commands never do (RS-MV5XYS00903K).

The symptom: `node ops/backlog_view.mjs ... > out.txt` or any Ops view read by a script, a pipe or a scheduled tick
gets `\x1b[32m`-style escapes in its text unless NO_COLOR is set by the caller. tests/program.test.mjs ('every
program subcommand writes plain stdout') now pins that `orbit chain program` commands never do this; the Ops
views that import ops/style.mjs have no such pin, and the code cannot satisfy one today.

Root-cause hypothesis: `const colour = !process.env.NO_COLOR` (ops/style.mjs:9) is the whole decision. The usual
contract (no-color.org, chalk, supports-color) is colour only when stdout is a TTY, or FORCE_COLOR is set, and
never when NO_COLOR is set. Confirm by running the AC1 child before the fix: its stdout holds 0x1b.

Siblings to check (list as found work, do not fix here): ops/style.sh, the zsh side of the same palette, decides
colour the same way for shell-rendered rows. The test fixtures in tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs
assert escapes under a piped stdout; BF-MV4W0O4DCB86 and BF-MV5ALKJGR946 already make them pin their own colour
mode, so land after those or make the same fixture change here.

Found by RS-MV5XYS00903K (2026-10-13), which documents and pins the chain program side only.

Confirmed cause (2026-10-23): the named `piped stdout is plain unless colour is forced` regression in
tests/ops-ui.test.mjs fails on the unchanged runtime at `piped default: escape byte` (true !== false).
The child has both preferences removed and a piped stdout; ops/style.mjs's sole NO_COLOR check enables all
roles anyway. Gate the shared SGR producer on stdout's TTY state or an explicit FORCE_COLOR preference so
roles, reset, paint and shell compatibility strings share the same choice; paint keeps its supplied text.

Agent decision (2026-10-23, yolo): honour FORCE_COLOR=0 as an explicit off switch, with nonempty NO_COLOR always winning. Why: callers can explicitly choose either mode while unconfigured pipes stay plain. Alternatives: treat every FORCE_COLOR value as on (rejected: zero could not disable TTY styling); recognise only FORCE_COLOR=1 (rejected: other explicit colour levels would silently fall back to TTY detection).

BF-MV4W0O4DCB86 and BF-MV5ALKJGR946 are DONE. Their shared ANSI fixture preload cleared NO_COLOR but did not
force colour for piped children; it now selects FORCE_COLOR=1. The wordmark and PROGRAMS colour fixtures
select it too. The shell sibling ops/style.sh still emits SGR on piped stdout with NO_COLOR unset; it stays
outside this task, as requested.

Validation blocker (2026-10-23): AC1's literal shell check exits 1 after the behavioural regression passes.
With both preferences unset, `roles.ok + reset` is correctly empty (confirmed by `wc -c`: 0), so
`od -An -c` also emits nothing and `grep -qv 033` fails on its empty input. The same invalid command is in
the batch plan. Its expected exit therefore contradicts the required empty styles. The criterion and plan
remain unchanged; AC1 is not marked and the task cannot be closed as written. The operator can correct
the check to assert an empty byte stream (or use the named regression), then accept the delivered fix.
An equivalent direct check is `env -u NO_COLOR -u FORCE_COLOR node --input-type=module -e "import assert from 'node:assert/strict'; const {roles,reset}=await import('./ops/style.mjs'); assert.equal(roles.ok + reset, '')"`.

Independent review found that the real fzf/cache producers need the same explicit colour selection as their
fixtures. The BACKLOG interaction regression failed on the runtime fix alone: the real picker rows contained
no escape. Interactive Ops, BACKLOG, WORKTREES, run-history and NOT LANDED entry points now default FORCE_COLOR
within their function scope, preserving explicit preferences and plain fallback paths. The regression checks
real BACKLOG rows, FORCE_COLOR=0 and NO_COLOR, then confirms a subsequent piped child stays plain.

Operator decision (2026-10-29, at plan review): accept the delivered fix (on main since 377430e6) and correct AC1's
check. `grep -qv 033` cannot succeed on the empty byte stream the fix produces, so the check now asserts that no
escape byte is present (`! (... | grep -q 033)`) and then runs the named ops-ui regression. Why: the criterion's
intent was an escape-free piped output, which is what the runtime does; only the literal check was wrong.
Alternatives: keep the check and leave the task open (rejected: it can never pass on correct code); drop the shell
probe and rely on the regression alone (rejected: the direct probe is the cheapest independent confirmation).
A piped probe on 2026-10-29 wrote 0 bytes with no 0x1b.
