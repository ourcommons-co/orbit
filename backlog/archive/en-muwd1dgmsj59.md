---
id: EN-MUWD1DGMSJ59
title: Stop a run on a usage-limit error and hold until the reset
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      chain/usage-limit.mjs exports `usageLimitIn(text)`: given an agent's stdout log it returns `{ hit, until }`
      where `hit` is true when the log carries one of the installed Claude Code's usage-limit, weekly-limit or
      spend-cap messages (a pinned table of patterns, each with the fixture line it was taken from; a rate-limit
      message that the CLI retries itself is not a hit) and `until` is the reset time the message names, or null.
      `run.mjs next` consults it before returning `recover` for an agent that exited without a terminal event:
      when the crashed agent's log shows a hit, `next` writes `<runs>/HOLD` (`{ until, reason, run_id }`) and
      returns `end` with reason `usage-limit: resets <until>`; `usage-limit` is a standard stop code. While HOLD's
      `until` is in the future, `next` returns `wait` with `hold_until` instead of any `launch` or `recover`, for
      every run, and `run.mjs preflight` refuses with exit 4 so the launcher cannot start an agent into a spent
      allowance; an expired HOLD is removed on the next read. A log with no hit recovers as today (fail open to
      recovery, never to a silent hold). tests/run.test.mjs covers the patterns over fixture lines, the end,
      the hold across two runs, the expiry and the preflight refusal.
    check: { command: "node --test tests/run.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: >-
      chain/briefs/SUPERVISOR.md section 2 says, additively, that an `end` with `usage-limit` or a `wait` with
      `hold_until` means the account's allowance is spent until that time, that nothing is relaunched before it,
      and that the supervisor reports the time and ends its session rather than polling through the hold.
      docs/BATCH.md section 7 lists the stop code and section 5 the HOLD file; the launcher's header comment
      names exit 4. tests/batch-briefs.test.mjs pins the supervisor brief's line.
    check: { command: "grep -q 'usage-limit' docs/BATCH.md && grep -q 'usage-limit' chain/briefs/SUPERVISOR.md && node --test tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

A chain agent is a headless `claude -p` session. The Claude Code docs say an interactive session waits for an
allowance reset and resumes by itself, and that the CLI fails fast on a spend or quota 429 rather than retrying;
nothing documents an auto-wait for print mode, and the chain's own supervisor treats an agent that exits without
a handover as a crash: it recovers once, then ends with `second-crash`. So a spent five-hour or weekly allowance
costs a run two launches, a recovery handover the supervisor writes by hand, and an end code that hides the cause,
and every other run on the machine does the same in turn. One reported harness retried an exhausted limit
thirty-seven times in thirty-five seconds; Orbit must never do that.

The fix is small and in code: recognise the message, record when the allowance resets, and hold every run on
the machine until then. The hold lives in the runs dir, not the run dir, because the allowance is the account's
and every lane shares it (the planning session's report on agent fleet resource and CI limits, 2026-10-06). The
pattern table is pinned to the installed CLI's wording with fixture lines, so a changed message fails a test
rather than silently never matching; an unmatched exit still recovers as today.

The program layer's health playbook (NF-MUW7E4JRXVQT) later treats `usage-limit` as "park every lane until the
reset, then re-open with one lane"; this task gives it the signal and the hold.
