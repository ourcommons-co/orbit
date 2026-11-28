# Codex: can a running turn be told something?

[Documentation index](../README.md)

Slice 0b of the [Morse alignment design](../superpowers/specs/2026-11-24-morse-alignment-design.md), run 2026-11-24 on
**codex-cli 0.171.0**, model `gpt-6.1-sol`, effort `low`. **Result: pass.** A notice sent with `turn/steer` reached the
running turn every time, and every misdirected one was refused with an error. **A caution:** being told is not the same
as adjusting. When the task did not ask about messages, one of two turns acted on the notice and one ignored it.

## Method

[`morse-codex-steer/probe.mjs`](morse-codex-steer/probe.mjs) starts a fresh `codex app-server` per case in a scratch
directory outside any repository: read-only sandbox, approval `never`, the installed sign-in and configuration. The turn
runs `sleep 8` three times, then reports. The notice is plain text input in Morse's message stamp (`messagesText`),
sent when the first command finishes, with the running turn's id as `expectedTurnId`. The conditions were registered in
the [plan](../superpowers/plans/2026-11-24-morse-alignment-checks.md) (Task 1) before any live turn.

Eight recorded turns, plus four smoke turns before them (one unsteered, three steered; all as expected, not counted).
[The record](morse-codex-steer.jsonl) keeps each turn's start and end, finished items, the steer and its answer; paths are
replaced by `<scratch>`, `<codex-home>` and `<user-folder>`, and other notifications are left out.

## Results

| Case | Runs | Observed |
|---|---|---|
| steered | 3 | `turn/steer` answered with the running turn's id; one turn only; the final message held the code it was sent |
| no steer | 1 | `NONCE=none` |
| wrong `expectedTurnId` | 1 | error -32600, `expected active turn id … but found …`; the turn carried on and said `NONCE=none` |
| after the turn completed | 1 | error -32600, `no active turn to steer` |
| unprimed, recorded only | 2 | one said *green* (the notice's change), one said *blue* (the old brief) and did not mention the notice |

The steered input appears in the turn as a `userMessage` item within about 15 ms of the call, while later commands
still run. The `untrusted` context kind was not used: it is in the experimental schema only.

## What this does and does not show

- Proved, on this version: delivery into a running turn, bound to that turn, when sent between commands. A steer for another
  turn, or sent after `turn/completed`, is refused and the sender sees it.
- **Not tested: the moment between the final message and `turn/completed`.** A steer accepted there would return a turn id and might never be
  read. Slice 4 must treat the answer as *accepted*, not *read*, until the agent replies.
- **Not proved: that the receiver adjusts.** Two unprimed turns are far too few for a rate, and the prompts were tiny. They
  do show that a delivered notice can be passed over in silence. Slice 4 must measure adjustment on real work, with
  the notice's wording and the session note ("you may be told of changes; say how you took them") as things to test. The
  design's reply (`adjusted`, `no-effect`, `conflict`) is how silence becomes visible, so it matters more than expected.
- Not shown: a routed launch, hooks and guards under app-server, higher effort, other models, or a steer during a long
  model response rather than between commands.
- Nothing here records a Morse capability. A changed Codex version needs the probe again.

Design map: not applicable; this reports protocol observations.
