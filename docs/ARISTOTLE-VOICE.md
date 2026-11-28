# Aristotle voice

[Documentation index](README.md)

Aristotle's voice component uses an **optional Kokoro worker**, separate from the
Orbit host. The selected engine is Kokoro-82M v1.0, q8 on CPU, af_heart, speed 1.
The operator preferred its sound in the recorded comparison; Speechify remains
the quality reference. Timing and by-ear evidence, including the original
truncation finding, are in the [research](research/aristotle-voice-and-brake-launch.md).
This component does not add the teaching session or a Listen button to execution
sessions. Status cues are separate.

## Optional setup

Normal Orbit installation neither installs the worker nor downloads a model.
Read the worker's [notices](../workers/aristotle-kokoro/NOTICE.md) and
[corresponding-source requirements](../workers/aristotle-kokoro/SOURCE.md).
The worker source is GPL-3.0-or-later. Its dependency graph includes eSpeak NG,
although the phonemizer wrapper's npm manifest says Apache-2.0. A process boundary
is not a GPL exemption. This delivery contains source and manifests only; binary
bundles require complete corresponding source and all upstream notices.

From the Orbit source checkout, install explicitly:

```sh
npm ci --prefix workers/aristotle-kokoro
```

Follow the [worker README](../workers/aristotle-kokoro/README.md) to obtain the
local model files and af_heart voice. The manifest pins all five content hashes.
A missing or different artifact is refused. The worker's local-only loader never
fetches a missing model at speech time. There is no Ava or paid-vendor fallback.

## Listening rules

The visible transcript stays unchanged. `listeningText(markdown, options)` from
`ops/aristotle_listening.mjs` makes a separate listening copy without a model call:

- Headings and prose keep their words; formatting and link destinations disappear.
- Numbered choices retain option labels, recommendations and nested pros/cons.
- Tables speak all column labels and values, including the first column’s units. Empty cells are named;
  duplicate/empty headers or uneven rows keep every cell in source order.
- Fenced and indented code becomes a counted “code block, N lines, skipped” marker.
- Task identifiers use titles resolved by `taskTitles(text, loadProject(...))`
  through the configured backlog CLI. Missing lookups say “unresolved task identifier”.
- Long numeric identifiers and hashes become “long identifier omitted”, preserving
  negation and avoiding misleading fragments. Short numbers, quantities, dates
  and versions remain. Known paths use caller-supplied labels; others become words.
- Literal pronunciation replacements run once, longest first, at token boundaries.
  Entries are never regexes or commands; replacements are not recursively spoken
  through the list again. Omitted code is not processed.

For example, `1. **Local** (recommended)` becomes `Option 1: Local (recommended)`.
The adapter accepts at most 64 KiB of source text and looks up at most 32 distinct
task IDs, each with a two-second and 64 KiB subprocess bound. It reports an explicit
unresolved marker when the backlog cannot answer.

## Project pronunciation

`speech.pronunciationFile` in `.orbit/config.json` defaults to
`.orbit/pronunciation.json`. `loadProject` resolves and validates the optional
file inside the project root, including symlink containment. Missing files are
allowed; malformed JSON, invalid schemas and escaping paths are errors naming
the config key. Neutral defaults live in `templates/aristotle/pronunciation.json`.
The listening adapter merges project entries over identical default terms.

```json
{"version":1,"entries":[{"term":"SQL","say":"ess cue ell"}]}
```

At most 256 unique entries, with nonempty `term` and `say` strings of at most
256 characters each; no control characters or unknown fields. The file limit is
64 KiB. Vocabulary belongs in project data, never in Orbit's code.

## Host client and Stop

The host creates one `SpeechClient` from `ops/aristotle_speech.mjs`, supplying
trusted worker argv and a private audio-cache parent directory. The worker runs
outside the teaching agent's filesystem boundary; later session integration owns
that boundary. `speak(text)` accepts up to 16,384 characters / 128 sentences;
each sentence is at most 512 characters. An overlong sentence is refused with a
shortening instruction. The worker checks the real tokenizer limit before inference,
with truncation disabled. A successful reply must cover the exact requested text.

One utterance may run at a time. A second `speak` rejects as busy; call `stop()`
and await the old utterance before replacing it. One chunk can be prefetched
while one plays; playback is serialized. PCM is bounded to 60 seconds per chunk,
24 kHz mono signed 16-bit samples, and must contain non-silent audio. Replies are
bounded and validated before writing private WAV files. macOS uses `afplay`.
Worker timeout defaults to 120 seconds; playback times out after 65 seconds.

`stop()` cancels the current player, pending synthesis and prefetch, and kills the
worker so stale replies cannot restart sound. A later explicit request starts a
new worker. `close()` permanently closes the client and releases children and
cache files; the session owner must await it on exit. The [session host](ARISTOTLE-SESSION.md) owns that integration and its separate live qualification gate. An idle worker releases its
model after 60 seconds, and the worker enforces a sampled 1.5 GiB RSS ceiling.
No audio cache survives a completed or failed utterance. Worker crash, invalid
coverage, silence and timeout reject the utterance; they do not trigger fallback.
Missing/incompatible worker or missing model returns an actionable setup error
pointing to this guide.

## Qualification

Offline fixtures exercise the real client with spawned worker/player fixtures,
including ordering, truncation, silence, Stop, timeout, restart and cleanup:

```sh
node --test tests/aristotle-speech.test.mjs tests/aristotle-worker.test.mjs
```

These tests neither download a model nor play audio. They do not prove the sound
or live model output. On a Mac with the optional dependencies, verified local
model and an audio device, run from this checkout:

```sh
node workers/aristotle-kokoro/manual-probe.mjs --model /path/to/local-model
```

The probe plays all three recorded research samples through the host client,
prints the installed dependency/Node/OS versions and sample completion records,
and always closes the client. Ctrl-C stops playback. Record the command, versions,
output and by-ear observation in the task body. A playback exit code proves device
API completion, not acoustic audibility. If the optional model or device is
unavailable, record the exact setup/refusal and leave live qualification open;
green fixture tests and CI cannot replace that evidence.
