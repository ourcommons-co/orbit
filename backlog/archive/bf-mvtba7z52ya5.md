---
id: BF-MVTBA7Z52YA5
title: Verify locale handling in remaining production process-name readers
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For the remaining production name-bearing ps readers, record native UTF-8/C comparisons and fix only demonstrated identity or state errors. Keep a named regression for each confirmed error that fails on the parent and passes after the fix, plus failed-query cases that never infer another session's identity or an exited process from unreadable output. Preserve correct matching of non-ASCII run paths when ps escapes them. Record unaffected callers explicitly."
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-codex.test.mjs tests/dispatch-headless.test.mjs tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 7.588736, session: 8676ef5c-3315-4273-8037-00d3e1851e7b, usage: { input: 172, cache_creation: 243889, cache_read: 17933382, output: 102513 } }
---

## Summary

Found during BF-MVT5MPZBNU6J: native macOS `ps` preserves UTF-8 and invalid argv bytes under
`LC_ALL=en_US.UTF-8` but escapes them under `LC_ALL=C`. In particular, U+2028 in a shell path
breaks worktree-owner's JavaScript row regex under UTF-8, so that task fixes its two queries and
the isolation hook's name query. Other production name readers still inherit the caller's locale:

- `ops/tab_status.mjs:303`, `daemonRollouts`: `ps -axo pid=,args=`, then a dot-based row regex.
- `ops/tab_status.mjs:356`, `watch`: `ps -axo pid=,ppid=,comm=` used to discover an agent.
- `ops/dispatch_headless.mjs:74`, `commandOf`: `ps -ww -o args= -p <pid>` used by run-state checks.
- `ops/agents.zsh:916`, `_wt_whois`: `ps -o ppid=,comm= -p <pid>` used by worktree cleanup.

Reproduce each consumer's behavior before changing it; locale-sensitive bytes alone do not prove
its identity/state logic is wrong. Use the native reproduction in BF-MVT5MPZBNU6J: launch
`/bin/sleep` with an explicit argv[0] containing U+2028, `é`, or raw byte ff via Python's
`subprocess.Popen([name, b'30'], executable=b'/bin/sleep')`, inspect the same live pid under both
locales, and reap it in `finally`. Check that normalizing `ps` does not break literal matching
against non-ASCII run-directory paths. Record unaffected readers rather than changing them for
consistency alone. If none fail, close as not a bug with the evidence.

## Tests that prove it

- Add the smallest confirmed input as a named test beside that consumer's existing tests; use
  a PATH fixture reproducing the observed native bytes and prove it fails on the parent first.
- Include a query failure with stderr and malformed/missing output, asserting conservative
  unknown/refusal behavior rather than borrowed identity, a false ended state or unsafe cleanup.
- Test ASCII controls and non-ASCII path comparisons; preserve the consumer's existing contract.
- Run the affected files and `zsh -n ops/agents.zsh` if that reader changes. Full-suite evidence
  comes from the PR's final-head CI, following AGENTS.md.

## Boundaries

Do not change numeric-only `ps` readers without evidence. BF-MVT5MPZBNU6J owns worktree-owner
and the isolation hook; BF-MVRU3BTRVF7N owns raw ps probes in tests. Do not broaden this into
process-reader consolidation or different process ownership rules.

## Reproduction and root-cause hypothesis (2026-10-29)

Parent: `4ac10960`. Native macOS 26 arm64 (Darwin 25.6.0), before any edit. Each live process is `/bin/sleep`
(or `/bin/sh` reading a script named `app-server`) started by Python's `subprocess.Popen` with an explicit argv[0],
read under `LC_ALL=en_US.UTF-8` and `LC_ALL=C`, and reaped in `finally`.

Raw readings (`ps -o pid=,ppid=,comm=`, `pid=,args=`, `-ww -o args=`, `ppid=,comm=`): ASCII names are identical.
UTF-8 keeps the bytes (`c3 a9`, `ff`, `e2 80 a8`); C renders `M-CM-)`, `M^?` and `M-bM^@M-(`, and `0xAF` as `M-/`
(so `ï` becomes `M-CM-/`, a slash that was not in the name). ASCII controls render the same in every locale
(`\011`, `\012`, `^[`, `^?`); a backslash is not escaped. `C.UTF-8` reads like `en_US.UTF-8`.

Each consumer, end to end against the real `ps`:

| Reader | Input | UTF-8 | C |
|---|---|---|---|
| `daemonRollouts` (tab_status.mjs:303) | `/opt/\u2028/codex app-server` | daemon not found | found |
| `daemonRollouts` | `é`, `ff`, `ï` in the path | found | found |
| `watch`'s ps → `findAgent` (tab_status.mjs:356) | agent `/opt/\u2028/claude` under the shell | `null` | found |
| `watch`'s ps → `findAgent` | parent of the agent named `/opt/\u2028/zsh` | `null` | found |
| `watch`'s ps → `findAgent` | `é`, `ff`, `ï` | found | found |
| `listRuns` → `commandOf` (dispatch_headless.mjs:74) | live monitor naming `<tmp>/state-é/dispatch/run-1` | running | **exited** |
| `listRuns` → `commandOf` | the same with `\u2028` or `ï` | running | **exited** |
| `listRuns` → `commandOf` | ASCII run folder | running | running |
| `_wt_whois` (agents.zsh:916), `_wt_end`'s `comm == claude` | `/opt/{plain,é,\u2028,ff,ï}/claude` | match | match |
| `_wt_whois`'s cwd (lsof, not ps) | cwd `<tmp>/wt-é` | same path | `\xc3\xa9`: differs |

Hypothesis, stated before the fix: each reader's result depends on the rendering its parser or comparison was
written for, and the caller's locale picks the rendering. (1) The row regexes in `daemonRollouts`
(`/^(\d+)\s+(.*)$/`) and `findAgent` (`/^(\d+)\s+(\d+)\s+(.+)$/`) use `.`, which cannot match the raw U+2028 that
ps emits under a UTF-8 locale, so the daemon's or agent's row (or a link above the agent) is dropped. Both compare
only ASCII names (`codex`, `app-server`, `claude`), so pinning their ps to `LC_ALL=C`, as agent_holds.mjs and
worktree-owner.mjs do, normalizes the row without breaking a comparison. (2) `commandOf` compares the command line
literally with the run folder path, which needs the process's own bytes: under C the path no longer matches and a
live run reads as exited. Pinning it to C would break it in every locale; pinning it to `C.UTF-8` keeps the bytes
whatever the caller's locale. (3) Separately, `commandOf` returns the same `null` for a gone pid and a failed query,
so a ps that cannot be read makes a live run exited. Confirmation: named regressions with a PATH `ps` replaying
these bytes fail on the parent and pass after the fix; refutation would be a parent pass. `_wt_whois`'s ps half is
unaffected (zsh's `read` does not split on U+2028 and the tail is `claude` in both renderings), so it stays as is.

## Resolution and verification

Pre-fix run (production code at the parent; `processTree` only extracted from `watch`'s inline default, unchanged):
`node --test --test-name-pattern='Unicode line separator|non-ASCII|ps that cannot be read|either ps rendering|ps that fails' tests/ops-ui.test.mjs tests/ops-codex.test.mjs tests/dispatch-headless.test.mjs tests/ops-worktrees.test.mjs`
failed 4 of 7: the non-ASCII run folder under C read `exited` (expected `running`); a ps failing with stderr for a
live pid read `exited` (expected `unknown`); the U+2028 daemon gave `[]` (expected `[5]`); the U+2028 agent and
wrapper gave `[null, null]` (expected `[20, 40]`). The three characterization tests (é, `\011`, failed and
unreadable ps for both tab readers; `_wt_whois`) passed on the parent, as the native evidence predicts. After the
fix all 7 pass, and the native script reads every row above correctly in both locales.

- `ops/tab_status.mjs`: `processTree` (watch's ps, now exported as findAgent's input) and `daemonRollouts`'s ps run
  with `LC_ALL=C`. Both compare only ASCII names, so the escaped rendering keeps every row parseable.
- `ops/dispatch_headless.mjs:commandOf` runs ps in a UTF-8 locale (`en_US.UTF-8` on macOS, `C.UTF-8` elsewhere), so the literal run-folder comparison sees the
  path's own bytes whatever the caller's locale. When ps fails or prints nothing, it asks `kill(pid, 0)`: a gone pid
  is still `exited`, a live one is the new `unknown` state, never `exited`. `runState`, the file header,
  `bin/orbit` usage and docs/OPS-MENU.md name the state.

Unaffected, recorded rather than changed: `ops/agents.zsh:_wt_whois`'s ps query (zsh's `read` does not split on
U+2028 and `${comm:t}` is `claude` in both renderings; a failed ps returns 1 and `_wt_end` keeps the worktree of a
live pid). A characterization test pins that in tests/ops-worktrees.test.mjs. Its lsof cwd field is a different
reader: found work below. Locale-independent: ASCII controls (`\011`, `\012`, `^[`, `^?`) render the same in every
locale, so a run folder holding one already fails `commandOf`'s literal match in both; not changed (no locale cause,
no realistic input). Known limit of C readers, not changed: `0xAF` renders as `M-/`, so a final name component
like `ïclaude` reads as `.../claude`; no realistic agent name has that shape, and agent_holds.mjs shares it.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations (session
`a851c4e3-1b05-4dc2-88a2-c2868e86e046`, all `--hybrid --rerank`).

- Project: "what broke when ps process readers inherited the caller locale or were pinned to LC_ALL=C"
- testing-and-verification: "Prefer a fixture that replays the native bytes at the executable boundary and fails on the parent over a parser-only unit test"
- code-design-and-refactoring: "Prefer pinning the subprocess locale to the rendering the consumer compares against over rewriting the parser"
- reliability-and-operations: "Prefer reporting an unknown state over inferring a process exited when its probe fails"
- PH4DFAB4AC74997F8AF2BF-S1-PER_PROBE_C_LOCALE_CHOICE: applied: `LC_ALL=C` scoped to the two ASCII-name ps probes in tab_status.mjs; its `does_not_apply_when` (a non-ASCII pattern) is why `commandOf` reads in a UTF-8 locale instead.
- PH3F7C84936CC823838915-S1-EXITED_DESCENDANT_REFUSES_PROBE: applied: `commandOf` re-checks liveness only on a failed or empty ps; a gone pid passes as exited, a live unreadable one stays visible as `unknown`.
- AIST-S004-MOCKING_DEPTH_BALANCE: applied: only the ps executable is replaced (tests/helpers/locale-ps.mjs) and the real readers run end to end; the native live/reused/gone status test stays.
- none found (code-design-and-refactoring): "Prefer pinning the subprocess locale to the rendering the consumer compares against over rewriting the parser"
- none found (reliability-and-operations): "Prefer reporting an unknown state over inferring a process exited when its probe fails"

## Agent decisions

Agent decision (2026-10-29, yolo): pin the two tab_status ps readers to `LC_ALL=C` rather than add the `s` flag to their row patterns. Why: the repository's ps readers (agent_holds.mjs, worktree-owner.mjs, load.mjs, chain/run.mjs) scope C to the probe, and the project map records that choice for ASCII matchers. Alternatives: a dotAll row pattern under the caller's locale (rejected: leaves each reading dependent on the caller's locale, unlike every other ps reader); `C.UTF-8` plus a dotAll pattern (rejected: two changes per reader where one fixes the demonstrated error).
Agent decision (2026-10-29, yolo): read `commandOf` in a UTF-8 locale, `en_US.UTF-8` on macOS and `C.UTF-8` elsewhere. Why: it compares a filesystem path literally and C escapes it (demonstrated); macOS has always shipped `en_US.UTF-8` but not always `C.UTF-8`, and a missing locale falls back to C, which would regress a UTF-8 caller. Alternatives: `LC_ALL=C` (rejected: makes every non-ASCII run read exited); `C.UTF-8` everywhere (rejected: on a macOS without it a UTF-8 caller would newly read such runs as exited); match the run id instead of the folder (rejected: changes the documented contract that the command line names the run folder).
Agent decision (2026-10-29, yolo): report a live pid that ps cannot read as a new `unknown` state. Why: the criterion forbids inferring an exited process from unreadable output, and the task names unknown as the conservative reading. Alternatives: `running` (rejected: borrows identity from a pid that may have been reused, which `commandOf` exists to catch); keep `exited` (rejected: the false ended state this task removes).
Agent decision (2026-10-29, yolo): add tests/ops-codex.test.mjs to AC1's check. Why: the daemon regression belongs beside daemonRollouts's existing tests, which live there. Alternatives: put it in tests/ops-ui.test.mjs (rejected: away from its consumer's tests); leave the check as minted (rejected: it would not run that regression).

## Found work

BF-MVTFKAUISYN0, Verify locale handling in production lsof path readers: under C, lsof prints a non-ASCII cwd as
`\xNN` (natively observed), and `_wt_whois`'s cwd, agent_holds.mjs's cwd and rollout rows, `openRollouts` and two
zsh cwd readers compare those paths with Orbit's.
