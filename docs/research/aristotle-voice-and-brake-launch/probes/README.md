# Archived experiment setup

[Research report](../../aristotle-voice-and-brake-launch.md) · [Documentation index](../../../README.md)

These are sanitized snapshots of the temporary research scripts, not Orbit runtime
code or a command to run against an execution session. `manifest.json` records each
original and sanitized SHA-256. The model/CLI probes used disposable parent sessions;
some deliberately attempted writes to fixture files, and the early Codex controls
allowed them. They must not be aimed at a real parent or worktree.

Restore placeholders in a separate temporary directory before any replay:
`<repo>` is the dev repository whose builders are imported; `<home>` is the CLI
account home; `<fork-fixture>`, `<audio-fixture>` and `<research>` are three distinct
temporary roots. Both `/tmp` and its macOS `/private/tmp` spelling were normalized.
The original commands and resolved versions are in the parent report and JSON.
No archived script is invoked by CI, and an evidence test does not certify a CLI.

## Fork

`fork/setup.mjs` records the fixture construction and imports the shared builder.
`fork/child-settings.json`, `fork/parent-settings.json` and `fork/fixture.json`
retain the resulting launch configuration. Setup refuses to overwrite its root.
`fork/run.py` contains the parent, fork, digest, role and corrected-flag commands;
`fork/near.py` contains the large-parent, extension, fork and digest commands.
`capture-hook.py`, `snapshot.py` and the hold scanners show how evidence was read.
The run names and exact argv are in `../fork-results.json`.

Large stdin files are represented by `payloads.json`, rather than distributing
six megabytes of repetitive filler. Recreate each as
`prefix + (' alpha' * alphaRepeats) + suffix`, then check its bytes and SHA-256.
The 850,000-repeat payload was rejected; the measured parent used 180,000 repeats
plus a 100,000-repeat extension. `near.py` generates these latter two. The
`near-digest-corrected` result is the comparison used by the report; all attempts
remain in the evidence rather than silently replacing the first calibration.

The archived `validate.py` describes the original temporary assertions. The
repository's `tests/aristotle-research.test.mjs` independently checks selected
recorded claims. Neither is the release qualification of a future launch route.

## Sandbox audio

`audio/probe.mjs` retains the complete base sandbox setup, generated tone and first
attempts. `followup.mjs`, `playback-minimum.mjs`, `synthesis-extra.mjs` and
`broker-probe.mjs` retain the subsequent probes. Commands were `node <script>` with
the sandbox-runtime dependency installed in the research directory. Create the
disposable sibling directory `<audio-fixture>-outside` first: the scripts write
their sentinel there before sandbox initialization. Use the run
names in `../audio-profile-results.json` to distinguish valid session-config
updates from the discarded per-command override attempts.

`aristotle-audio-playback.srt.json` is the recorded player profile. The retained
`*.wrapped.txt` files show the actual generated Seatbelt shell commands for the
minimum pair, individual grants, repeated pair, write sentinel and eight-grant
failed synthesis. They include the full filesystem and network profile, not just
the two successful Mach-service names. Transient proxy paths require reconstruction;
these are evidence snapshots, not portable shell entry points.

## Trigger

`trigger/terminal-probe.cjs` enables SGR mouse input and records rows, columns,
resize events and input bytes. `terminal-events.jsonl` is its captured event log.
`deck-spike.applescript` is the disposable rendering of the real Agent Deck script.
The original fixture was run with `osascript <deck fixture>` and compiled with
`osacompile -o <temporary app> <deck fixture>`, then reopened. No installed deck was
changed.

The orchestration was issued as interactive tool calls, and a full transcript of
the AppleScript create/split/select calls and before/after terminal IDs was not
retained in this archive. **Reconstructed procedure:** create a disposable window,
run one logger in each split, resize the lower split with
`perform action "resize_split:down,10000"`, send the test mouse press/release at
(20,20), then reopen and recompile the fixture deck whose saved tab is that window.
The recorded terminal events support the three-row minimum and SGR bytes; layout
reuse is a reported observation with incomplete orchestration capture. This is
not a complete automated replay test. Window-loss restoration was source-reviewed
only. Further Ghostty UI work stopped when Computer Use refused access.
