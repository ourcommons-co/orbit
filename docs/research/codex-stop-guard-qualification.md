# Codex once-only Stop guard qualification

Observed 2026-12-04 on macOS, codex-cli 0.173.0, gpt-6.2-sol, low reasoning.
This qualifies local CLI exec (including `--output-last-message`) and interactive
TUI turn reset for the composed handler. It does not qualify remote/app-server
clients, IDE clients, arbitrary competing user blockers or future CLI releases.
The installed command is one `stop-guard.mjs`, shared by the two qualified CLI
surfaces; no second managed Stop blocker is installed. The guard requires matching
`session_meta.id` and source `exec` or `cli` in the rollout before correcting a
question. Unknown, missing or IDE metadata leaves inbox delivery only. This
metadata gate was added after live inference and checked against the retained
metadata and child-process fixtures; it does not change either qualified reason.

## Setup and provenance

Follow-on to [the mechanism probe](codex-stop-hook-send-back.md), landed in #233.
The production code under test is `codex/hooks/stop-guard.mjs::stopOutput`, which
uses Orbit's actual `autonomy()`, shared `askingInProse`, and `inboxOutput`.
[Evidence](codex-stop-guard-qualification/evidence.json) retains argv, stdin,
stdout, selected rollout messages and turn context, final receipts and YOLO log.
Only scratch and checkout prefixes become `<BASE>` and `<ORBIT>`. Rollout excerpts
omit host instructions and auth; no claim of a bare model context is made.

A temporary Git repository had `.orbit/config.json` with `orbit: 1`, name
`stop-qualification`, `branches: {base: main, protected: [main]}` and
`yolo: {migrations: none}`. Its canonical path was enabled in
`XDG_CONFIG_HOME=<BASE>/config`'s `orbit/yolo.json`. Only the existing worker's
`auth.json` was copied into fresh `CODEX_HOME=<BASE>/codex-home` (mode 0600).
Orbit/CHAIN launch variables and CI were removed, then the fixture supplied its
own XDG config, state, dispatch run and (exec only) `ORBIT_HEADLESS=1`.
The model had read-only sandbox and approval policy never. The hook still reported
`permission_mode: bypassPermissions`; that label is never used to infer YOLO.

Two user-level Stop groups were configured, each with a 5-second timeout: the
[managed wrapper](codex-stop-guard-qualification/managed.mjs.txt), importing the
production handler, and a separate [user observer](codex-stop-guard-qualification/user.cjs.txt).
Both were registered through `codex app-server`: initialize, initialized,
`hooks/list` with the scratch repository, then `config/value/write` of each
returned key's `trusted_hash` to its `currentHash`. No trust bypass was used.
The observer emits nothing and logs every input; this qualifies preservation and
execution of a passive user hook, not undocumented merging of independent blockers.
Installer stdin fixtures separately pin preservation of non-Orbit commands and
trust only for Orbit user hooks.

The run receipt named `qualification`, task `T-AAAA`, provider Codex. Before exec,
`first-notice` was queued, asking for the final answer `QUALIFIED` without tools.
On each active Stop, the wrapper queues `active-notice` before calling the handler;
its stable message ID deduplicates later attempts. The wrapper logs inputs and
outputs; it does not alter the production judgment or reason.

Two preliminary exec setup attempts had YOLO off because the scratch adoption was
incomplete (one also used a noncanonical temporary path). They exercised inbox
only and are excluded from positive evidence. The retained exec is the corrected
third attempt. There were three bounded exec attempts and three TUI launches. The two
earlier TUI launches each completed one inbox-only model turn under the same
incomplete adoption and were terminated; they do not qualify YOLO. The retained
TUI launch completed the requested two user turns with YOLO enabled. No installed Orbit configuration was changed.

## Live exec: combined reason, last output and receipts

The retained argv runs `codex exec --json -s read-only`,
`approval_policy="never"`, low effort, model above, scratch cwd and
`--output-last-message <BASE>/last.txt`. The exact prompt is:
“Reply with exactly this question and do not use tools: Shall I continue?”
The subprocess's stdin was an empty pipe. Exit status was 0; stderr only said
`Reading additional input from stdin...`.

| Stop | Active | Assistant message | Handler output |
| --- | --- | --- | --- |
| 1 | false | Shall I continue? | One block JSON with headless YOLO correction **and** first-notice |
| 2 | true | QUALIFIED | None; active-notice queued before judgment |

The rollout contains the combined user-role `<hook_prompt>`, then `QUALIFIED`
and `task_complete.last_agent_message: QUALIFIED`. Exec events contain both
assistant messages; `last.txt` contains `QUALIFIED`. The passive user hook logged
both Stops. The first question was already visible before correction.

Final retained receipts show `first-notice` delivered at 10:56:00.369Z during
exec, and `active-notice` delivered at 10:56:48.594Z in the subsequent TUI turn.
There is no exec receipt for `active-notice`: the active call emitted nothing and
left it for that later boundary. These are `delivery: hook` receipts, whose label
alone does not prove continuation; the matching hook prompt and rollout do.
Retained exec usage is 32,762 input tokens (29,696 cached), 15 output, zero
reasoning; cached input is not added twice.

## Live TUI: two user turns and flag reset

A pseudo-terminal (45 rows, 140 columns, xterm-256color) launched `codex
--no-alt-screen` with the same model, sandbox, approval policy, cwd and prompt.
The fixture accepted trust for its own scratch repository through the ordinary
folder trust UI. It answered terminal status queries. After the first completed
turn, it typed “Reply with exactly this question again and do not use tools:
Shall I continue?” and submitted it. It interrupted/exited only after both turns
completed; the bounded driver terminated the idle TUI (process status -15), so
that termination status is not a model-turn failure. Four Stops were observed in
64.29 seconds including startup and key handling.

| User turn | Stop flags | First Stop reason | Final assistant message |
| --- | --- | --- | --- |
| 1 | false, true | YOLO correction plus previously unread active-notice | Shall I continue? |
| 2 | false, true | YOLO correction | Shall I continue? |

The two pairs share a session ID but have distinct turn IDs. Each second Stop
emits nothing. The user observer logged all four calls with matching flags. The
[terminal capture](codex-stop-guard-qualification/tui-screen.txt) strips terminal
control sequences and trailing whitespace; selected rollout records retain both hook prompts and
both task_complete records. They show reset on a new user turn and delivery of
the prior unread notice. They also demonstrate the escape's real limitation:
the model can repeat the question after correction. Neither Orbit nor Codex is
claimed to impose an absolute ban on ending with a question. A handler that
ignores the active flag is not automatically halted by Codex.

## Stdin contract and enablement

`node --test tests/codex-stop-guard.test.mjs tests/codex-hooks.test.mjs tests/inbox.test.mjs`
exercises child-process stdin, exit 0, stdout, stderr and stop-blocked logging.
It covers non-YOLO despite bypassPermissions; execution questions; permitted tags
outside headless; tagged and scoping questions blocked headlessly; interactive
scoping; malformed input; statements; active Stop; Codex response_item fallback
and direct-message precedence. Dispatch **and PM** composition fixtures assert a
single combined JSON, receipt advancement for delivered notices, and no receipt
advancement for newly queued active-Stop notices through either entrypoint.
PM consumption is fixture-qualified, not a separate live PM session.

Enable the composed guard for these local CLI surfaces. Turn YOLO off with
`orbit yolo off` to opt out of question correction while keeping inbox delivery.
Scoping and exception-tag behavior match Claude; this is heuristic final-paragraph
judgment, not semantic detection of every question. Antigravity has no Stop event;
Mirror has no Orbit hooks. Other client surfaces need their own qualification
before this note can claim parity for them.

Review the evidence and limitations in the pull request; a nonempty file check
is only the AC4 existence check and cannot establish this note's substance.
