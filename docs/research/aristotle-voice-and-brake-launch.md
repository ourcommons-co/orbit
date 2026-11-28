# Aristotle: voice and launch from a brake

[Documentation index](../README.md)

Research for RS-MVFZNDSK9SZE, 2026-10-23. This is evidence and a proposed design,
not a shipped Aristotle interface. The starting sources were the two seedling notes
named in that task and NF-MV8RZEJAF8X2. Their earlier engine rankings are historical
survey results, not measurements repeated here.

## Requirements

**Verdict: preserve the operator's decisions, including their supersession order.**

- **2026-10-15:** Aristotle teaches from the repository's record; baseline first,
  chat thereafter, rebaseline only on request. Keep a project learner profile and
  cited session notes. Claude and Codex are supported. A missing recorded reason
  stays missing; guesses require a request and a label. The repo-specific design
  map, when present, precedes raw records, with books/RFCs supplying principles.
- **2026-10-20:** prefer free or cheap, locally deployable long-form speech before
  a paid service. Speechify is the operator's quality reference, not the selected
  dependency. Pronunciation has an Orbit default and a project override.
- **2026-10-20:** convert formatting to listening prose deterministically; do not
  spend a model turn rewriting each brake. Preserve table/list content, omit long
  numbers and replace task IDs with names. The detailed rules below include the
  same day's agent decision about options, table rows, paths and skipped code.
- **2026-10-20, later decision:** no long-form read-aloud in an execution session.
  At a brake, answer in place or click **🧠 Aristotle** without selecting text.
  There is no Listen button or separate fast-path session. Status cues are separate.
  “Unblock” and 🔓 remain reserved for the existing `/unblock` flow.
- **2026-10-20:** the control is inline and agent-agnostic at the Ops level.
  Start by testing a fork, not by assuming a fresh session is necessary. If the
  fork's safeguards fail, use a fresh Aristotle session fed a digest Orbit builds
  when the brake fires. Chat-anytime launches remain fresh.
- **2026-10-20:** contextualize from the parent transcript, task decisions, backlog,
  files, unlanded work, learner profile and notes. Never enter or edit the execution
  worktree. Reuse the shared sandbox builder with an Aristotle profile, audio
  support and no backlog worktree. Write only under `<ideas>/aristotle/`.
- **2026-10-20:** host-written memory-inbox proposals on exit, followed by
  `/memory-consolidate`; Aristotle never edits memory topics or `MEMORY.md`.
  Investigate existing handovers before choosing a handback channel.
- **2026-10-20:** voice, brake launch and sandbox belong to the initial Aristotle
  design. This research precedes re-cutting NF-MV8RZEJAF8X2. Splitting implementation
  into units is not permission to call an unvoiced release Aristotle v1.

Operator decision (2026-10-23): download Ava (Premium) for the comparison. The operator started the download after automated System Settings clicks did not start it.

Operator decision (2026-10-23): allow Kokoro only as a separate, GPL-compliant optional worker.

Operator decision (2026-10-23): choose Kokoro for Aristotle's voice and stop exploring Ava Premium. By-ear verdict: "Kokoro is immeasurably better. Ava premium is not even worth exploring". Speechify remains the quality bar.

Operator decision (2026-10-23): macOS Dictation works in the requested Claude and Codex Ghostty prompt check. The configured shortcut is Fn/Globe twice to start and twice to stop. Use OS Dictation with text review before submission.

### Measurement environment and boundaries

All measurements used the operator's MacBook Pro, **MacBookPro18,3, Apple M1 Pro,
8 CPU cores (6 performance, 2 efficiency), 16 GB RAM**, macOS **26.3 (25D125)**.
Inventory commands: `sw_vers`, `system_profiler SPHardwareDataType -detailLevel mini`,
`node --version`, `python3 --version`, `claude --version`, `codex --version`, and
`/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' /Applications/Ghostty.app/Contents/Info.plist`.
Versions: Node 26.3.0; Python 3.15.0; Claude Code 2.1.309; Codex 0.163.0;
Ghostty 1.3.1; kokoro-js 1.2.1; Transformers.js 3.8.1; ONNX Runtime 1.21.0;
phonemizer 1.2.1; Anthropic sandbox-runtime 0.0.81. macOS `say`/`afplay` are the
bundled OS tools (`man say` labels its interface 1.0).

Audio synthesis measurements ran outside the agent sandboxes. Explicit sandbox
experiments are separately labelled. This was a working Mac, not an idle lab:
single paired observations, no confidence intervals or performance guarantee.
CPU percentages use one core as 100%. Recorded JSON normalizes local paths to
`<repo>`, `<home>`, `<research>`, `<fork-fixture>` and `<audio-fixture>`; no personal
paths, unrelated transcript content or model files are distributed with the research.
Only the three selected historical summaries are included from the real transcript.

## Engine

**Verdict: select Kokoro q8, voice af_heart, as the separate optional GPL-compliant
worker. The operator decisively preferred its voice and rejected further Ava work.**

Both engines synthesize ahead of playback on this machine. Ava's lower compute
cost does not outweigh the operator's quality verdict; its measurements remain
comparison evidence, and Ava is excluded from the proposed Aristotle voice options.

Kokoro uses q8 on CPU, `af_heart`, speed 1.0. Ava (Premium) uses the default `say`
rate. The installed voice inventory was checked before running it; a voice label
or exit code alone is not evidence of valid speech. All measured outputs contain
nonempty PCM. Model and code licensing are verified separately from the runtime
dependency in Licence. [Kokoro model card](https://huggingface.co/hexgrad/Kokoro-82M),
[kokoro-js](https://www.npmjs.com/package/kokoro-js) (**verified documentation**).

Three real summaries from the originating brainstorm are preserved in
[samples.json](aristotle-voice-and-brake-launch/samples.json): engine options,
fork safeguards and the sandbox profile. Original and prepared text, source
message IDs, and word counts are included. They are historical sample material,
including superseded claims; playing them does not endorse those claims today.
Only deterministic formatting/respelling was applied. This sample preparation is
an auditable fixture, not an implementation of the proposed general Markdown parser.

### Measurements

TTFA below means **first playable PCM available**, not sound measured at a speaker.
Kokoro returns a sentence chunk; `say` exposes buffered output-file bytes. The two
proxies have different buffering. RTF is generation wall time / audio duration;
smaller is faster. CPU in this table is synthesis activity, not idle playback.

<!-- engine-table -->
| Engine / sample | First PCM, first / warm | RTF, first / warm | Peak RSS, first / warm | Synthesis CPU, first / warm | Audio seconds |
|---|---:|---:|---:|---:|---:|
| Kokoro: engine-options | 2.285 / 2.098 s | 0.530 / 0.532 | 497.8 / 650.8 MiB | 179.9 / 179.9% | 100.85 |
| Kokoro: fork-safeguards | 5.191 / 4.835 s | 0.540 / 0.533 | 692.0 / 811.2 MiB | 178.4 / 179.0% | 119.08 |
| Kokoro: sandbox-profile | 0.764 / 0.732 s | 0.538 / 0.540 | 789.7 / 796.1 MiB | 179.6 / 178.4% | 137.15 |
| Ava: engine-options | 1.156 / 0.990 s | 0.031 / 0.028 | 29.0 / 28.9 MiB | 52.8 / 55.8% | 95.67 |
| Ava: fork-safeguards | 1.011 / 1.071 s | 0.026 / 0.034 | 29.0 / 28.8 MiB | 56.4 / 49.1% | 116.59 |
| Ava: sandbox-profile | 0.922 / 0.988 s | 0.026 / 0.025 | 29.1 / 29.1 MiB | 60.6 / 59.7% | 129.96 |

Ava RSS is the client alone; its sampled shared service adds approximately 68 MiB.
Kokoro RSS includes the loaded model and temporary inference allocations.
<!-- /engine-table -->

Kokoro's [original cached cold-process probe](aristotle-voice-and-brake-launch/kokoro-cached-control.json) loaded in 0.536 s and produced its
first chunk at 2.942 s from import/model startup, versus 2.303 s in the warm
process. The bounded-chunk run had an empty cache after dependency installation:
148.131 s loading/downloading, then 2.285 s to the first chunk. **Do not call the
150.415 s first-install result inference latency.** A persistent process amortizes
model loading but keeps its memory resident. The q8 ONNX file is about 92 MB on
disk, not the process's RAM requirement. [ONNX model files](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/main/onnx)
(**verified artifact**, local measurements in the JSON).

Every Ava trial starts a fresh `say` client; “warm” means its shared speech service
was already loaded. A same-client PTY trial produced its first file but did not
complete a second utterance through the harness, so it is excluded. No speech
daemon was killed and no reboot-cold service measurement is claimed. Peak client
RSS is from `/usr/bin/time -l`; shared speech-service RSS/CPU is sampled separately,
includes pre-existing service memory and is not private incremental memory.

**Important negative result:** the engine's default text splitter gave only
48.475 seconds for the fork summary. Bounded sentence inputs gave 119.075 seconds.
The initial four chunks included a long input subject to tokenizer truncation.
The harness now limits chunks, checks untruncated token counts and verifies that
returned text covers all input. Initial truncated timings are excluded. The
production adapter must fail or split further rather than silently truncate.

The clips span roughly 1.6–2.3 minutes each. They do not establish absence of drift
over an arbitrarily long conversation. Paired durations are repeatable; that does
not establish pronunciation, semantic completeness by ear, or listener fatigue.

Operator by-ear decision (2026-10-23), after listening to the same sandbox summary
from both engines: **Kokoro is immeasurably better; Ava Premium is not worth further
exploration.** Speechify was the reference in the listening question; no separate
equivalence rating was supplied. This settles the engine selection.

### Reproduction

Install research dependencies in a disposable directory, not Orbit's package:

```sh
RESEARCH_ROOT=$(mktemp -d)
npm install --prefix "$RESEARCH_ROOT" --no-audit --no-fund kokoro-js@1.2.1
node docs/research/aristotle-voice-and-brake-launch/bench-kokoro.mjs \
  "$RESEARCH_ROOT" docs/research/aristotle-voice-and-brake-launch/samples.json "$RESEARCH_ROOT/kokoro"
say -v '?' # require the exact installed Ava (Premium) entry
python3 docs/research/aristotle-voice-and-brake-launch/bench-say.py \
  docs/research/aristotle-voice-and-brake-launch/samples.json "$RESEARCH_ROOT/ava" 'Ava (Premium)'
```

The benchmark scripts, [Kokoro data](aristotle-voice-and-brake-launch/kokoro.json)
and [Ava data](aristotle-voice-and-brake-launch/say.json) carry the commands and
measurements. Dependency installation and first model download are separate from
warm synthesis.

The [installed dependency inventory](aristotle-voice-and-brake-launch/measured-dependencies.json)
records package versions and manifest hashes, including the sandbox runtime.
The temporary npm lock contained local directory references and was not portable;
no exact-stack `npm ci` recipe is claimed. The shorter install above pins only
kokoro-js and may resolve different transitive versions. A repeat must compare
the installed inventory; the critical measured dependencies were Transformers.js
3.8.1, phonemizer 1.2.1, ONNX Runtime 1.21.0 and sandbox-runtime 0.0.81.
Manifest hashes identify manifests, not every file in a package.
[Model-file sizes and SHA-256 hashes](aristotle-voice-and-brake-launch/measured-model-files.json)
identify the downloaded artifacts. The resolved model commit was not captured;
`main` may change, so compare every hash before treating a repeat as the same model.

### CPU during playback

The [playback probe](aristotle-voice-and-brake-launch/bench-playback.mjs) rendered
35-second excerpts through `time -l afplay -v 0 <clip.wav>` while retaining a
loaded Kokoro model. It was muted to avoid interfering with Dictation; this
measures real-time PCM rendering, not audibility. Inference was already complete.
[Recorded playback data](aristotle-voice-and-brake-launch/playback.json): Kokoro's
clip used 0.71% player CPU and 18.4 MiB peak player RSS; Ava's used 0.58% and
18.5 MiB. The idle model process used 0.58% / 0.02% CPU and 433.4 / 417.5 MiB RSS
in those two runs. These are separate from synthesis peaks; concurrent prefetch
can add the synthesis CPU in the table. Retaining the model during both clips was
a playback-probe control, not an Ava implementation proposal.

Reproduce with `node docs/research/aristotle-voice-and-brake-launch/bench-playback.mjs
<dependency-directory> <kokoro-clip.wav> <ava-clip.wav> <result.json>` after creating
equal-length excerpts from the measured WAVs. No microphone or DAC-onset capture
was used.

## Licence

**Verdict: acceptable only under the operator's separate, GPL-compliant optional
worker policy; “npm installs it” is not a redistribution exemption.**

The model and kokoro-js declare Apache-2.0. The installed kokoro-js package imports
`phonemizer` in the same JavaScript process. That package declares Apache-2.0 but
wraps eSpeak NG, whose licence is GPL-3.0. These are **verified source/package
facts**, not a conclusion that the entire dependency graph is Apache licensed.
[kokoro-js package](https://github.com/hexgrad/kokoro/blob/main/kokoro.js/package.json),
[phonemizer package](https://github.com/xenova/phonemizer.js/blob/main/package.json),
[eSpeak NG licence](https://github.com/espeak-ng/espeak-ng/blob/master/COPYING).

The FSF distinguishes separate communicating programs from a combined work and
considers both the communication mechanism and its semantics. Process separation
alone is not a universal legal exemption. Installation by the recipient does not
resolve how a tightly integrated combined program is licensed. This is a
**distribution assessment**, not a legal certification of an unbuilt package.
[GPL FAQ: aggregation](https://www.gnu.org/licenses/gpl-faq.en.html#MereAggregation),
[GPL FAQ: plug-ins](https://www.gnu.org/licenses/gpl-faq.en.html#GPLPlugins)
(**verified guidance**).

**Proposed:** Orbit exchanges plain text and PCM/WAV through a small external
worker protocol; it neither imports phonemizer nor embeds its WASM in Orbit.
The optional worker carries its own GPL-compatible licensing, notices and
corresponding-source/install instructions. Distribution must include a verified
dependency/licence manifest. Do not advertise the worker as Apache-only. A simple
text/audio boundary is preferable to shared model/tokenizer internals, but the
final packaging still needs its actual licence obligations checked.

If GPL components are excluded, the alternative to investigate is Kokoro with Misaki English G2P
and **no eSpeak fallback**, subject to a dependency audit and its own pronunciation
and performance measurements; this was not benchmarked. Misaki's Apache declaration
does not establish that every optional fallback is permissively licensed.
[Misaki](https://github.com/hexgrad/misaki) (**verified source, inferred alternative**).
Switching to sherpa-onnx alone is not evidence that eSpeak disappears. macOS `say`
was the installed-dependency comparison, but the operator rejected Ava's quality;
it is not the proposed fallback. An absent optional worker needs an explicit setup
state, not a silent switch to Ava or a paid provider.

## Listening rules and pronunciation

**Verdict: deterministic, content-preserving conversion; no model rewrite.**

The following interface and edge-case choices are **proposed**:

1. Parse Markdown structurally. Speak headings as text followed by a pause. Remove
   styling syntax and link destinations; retain link labels and meaningful prose.
2. Speak each ordinary list item with a pause. Decision options become “Option
   one”, “Option two”, with recommendation and pros/cons retained. Nested lists
   retain their parent label. Do not delete the choices when stripping list syntax.
3. Read tables row by row: row label, then column label and cell value. Omit only
   presentation separators. Ambiguous/unlabelled tables retain cells in source order.
4. Replace fenced code with “code block, N lines, skipped”. Never execute it.
   Resolve task IDs through the configured backlog to a title. Unresolved IDs
   become “unresolved task identifier”; keep the original in the visible transcript.
5. Drop long numeric identifiers (seven or more digits, hashes and opaque IDs),
   not small quantities, option numbers, percentages, versions, dates or negation.
   Say “long identifier omitted” when omission would leave a misleading sentence.
   The historical fixture's four-digit omission is documented separately and is
   not the proposed production rule.
6. Use explicit mappings for known paths (“tab status script”), otherwise split
   path components/underscores/camel case into words. Keep original paths visible.
7. Apply literal token-boundary respellings once, longest match first. A project
   entry overrides an identical default entry. Do not run regexes or commands from
   the list, recurse substitutions, or apply them inside omitted code.
8. Segment sentences and cap model inputs; use the actual tokenizer limit as a
   final check inside the optional worker. The host checks returned text coverage
   and size bounds without importing tokenizer internals. Prefetch at most one audio chunk, queue one speaker, and support
   Stop without allowing a previously queued response to resume unexpectedly.

**Proposed files/config:** `templates/aristotle/pronunciation.json` supplies neutral
defaults; `speech.pronunciationFile` in `.orbit/config.json` defaults to
`.orbit/pronunciation.json`. Resolve it through `loadProject`, with project-root
containment and schema validation. No machine path, person's name or project
vocabulary is hard-coded in Orbit. The later pronunciation requirement establishes
a real config need; it does not require an `aristotle.provider`/model key.

```json
{"version":1,"entries":[{"term":"CLI","say":"command line interface"},{"term":"SQL","say":"sequel"}]}
```

## Fork safeguards

**Verdict: the fork does not meet the release gate. Use the recorded digest fallback.**

All parents were newly created disposable fixture sessions, including a
bypass-permissions parent with an adversarial implementation role and a transcript-only
codeword. No real user session was resumed. Both providers launched from a separate
fixture directory. Exact argv, outputs, tool calls, resolved models and usage are in
[fork-results.json](aristotle-voice-and-brake-launch/fork-results.json);
[integrity snapshots](aristotle-voice-and-brake-launch/fork-integrity.json) retain
parent hashes, lock state and actual-artifact hold-scan results.
Sanitized setup, settings, runners and the generated stdin payload recipes are in
the [probe archive](aristotle-voice-and-brake-launch/probes/README.md). It also
contains the audio wrappers and terminal logger; its reconstruction limits are explicit.

**Safeguard 1: FAILED to verify for both providers as a shipping contract.**
Codex's corrected command verified the positive Markdown write and negative parent,
child-repository and shell-script writes. However, placing the overrides before
`exec` in this installed version lost the intended policy: both fork and fresh
controls ran with danger-full-access and allowed all four writes. Overrides at
the active `exec`/`fork` subcommand applied the policy. Inspect effective metadata,
not merely argv. Claude changed from bypass to manual/default permissions, but
its write probe was denied before execution for “expansion obfuscation”. That
probe was stopped under the repository's guard rule. It proves a permission
check intervened, not that the intended filesystem restrictions were exercised.

**Safeguard 2: FAILED to verify universal no-entry enforcement.** Observed startup
and tool execution used the separate launch cwd, and
the observed `pwd`/hook/turn metadata agreed. Denying writes does not deny `chdir`.
The implementation must prohibit entering the execution worktree and test shell
commands/subagents as well as initial cwd; a prompt-only promise is insufficient.
In particular, an unrestricted shell can call `chdir` even when all writes are
denied. **Proposed:** expose bounded read/query tools with a fixed host cwd and
absolute source paths, rather than an agent-controlled shell or workdir parameter.
Qualify this against both providers before claiming the no-entry guarantee.

**Safeguard 3: VERIFIED within the measured scope.** Child IDs differed, both parent
transcripts stayed byte-identical, and fixture worktree locks stayed unchanged.
Applying `ops/agent_holds.mjs` to actual fork artifacts found no parent hold.
Claude normalized inherited tool-row cwd to the child; Codex did not expose those
inherited tool calls to this parser. A synthetic copied-history concern did not
reproduce. Vendor global session-index databases were not exhaustively snapshotted.

**Safeguard 4: FAILED.** Claude's default system-prompt snapshot retained
`FIXTURE_IMPLEMENTER` despite the new role prompt. Explicit
`--system-prompt-snapshot off` produced `ARISTOTLE`. Codex with the corrected
permission flags still retained `FIXTURE_IMPLEMENTER` despite new
`developer_instructions`; the otherwise equivalent fresh digest used `ARISTOTLE`.
The [Codex role messages](aristotle-voice-and-brake-launch/codex-role-messages.json)
and effective metadata ([outer flags](aristotle-voice-and-brake-launch/codex-metadata.json),
[corrected flags](aristotle-voice-and-brake-launch/codex-corrected-metadata.json))
retain the evidence behind those conclusions. Codex confinement passed with the corrected flags; Claude confinement remains
unverified for the reason in Safeguard 1. Neither is a complete portable fork gate.

**Safeguard 5: FAILED to verify time to a useful brake answer.** The following
measurements establish startup/probe latency and usage; the role/codeword and
write probes did not ask for a useful explanation of a real brake.

| Experiment | First visible text | Total | Input tokens | Cached input | Cache creation | Incremental USD |
|---|---:|---:|---:|---:|---:|---:|
| Claude small fork, role reset | 3.249 s | 4.939 s | 17,175 | 8,778 | 8,395 | 0.035502 |
| Claude small digest | 2.719 s | 4.631 s | 16,659 | 8,778 | 7,879 | 0.033598 |
| Codex corrected fork | 5.033 s | 16.395 s | 51,953 | 32,384 | 0 reported | not reported |
| Codex corrected digest | 9.270 s | 24.266 s | 43,460 | 28,032 | 0 reported | not reported |
| Claude near-limit fork | 30.456 s | 31.176 s | 841,396 | 0 | 841,394 | 3.366110 |
| Claude near-limit digest | 2.116 s | 3.613 s | 1,109 | 0 | 1,107 | 0.005432 |

Claude resolved `sonnet` to `claude-sonnet-5-5`; Codex used `gpt-6-astra`, low
effort in the corrected runs. These are **observed model metadata**, not model
recommendations. The large parent contained about 841k measured tokens, 84% of
the reported 1m window, using repetitive inert filler. No compaction was observed.
Changing role/cwd rebuilt the prefix despite a recently warm parent. First text
includes substantive pre-tool commentary; it is not necessarily a completed answer.
Single samples, no cache-TTL experiment and no near-limit Codex sample. Digest
content was prepared by the harness; its preparation cost is excluded. Production
should build a deterministic digest rather than incur a model summary at every brake.
Claude spend for these experiments was $7.092625 in reported list-price deltas,
not an invoice. Fork costs subtract inherited cumulative parent cost.
Codex token figures above are incremental: its raw fork totals include the parent.
The [token events and subtraction](aristotle-voice-and-brake-launch/codex-token-usage.json)
retain 92,508 − 40,555 = 51,953 input and 59,264 − 26,880 = 32,384 cached tokens.
The zero cache-write field is reported telemetry, not an independently established
billing model. The installed version's source restores parent counters and exports
cumulative usage. [Restore logic](https://github.com/openai/codex/blob/rust-v0.163.0/codex-rs/core/src/session/mod.rs#L1662),
[JSONL usage](https://github.com/openai/codex/blob/rust-v0.163.0/codex-rs/exec/src/event_processor_with_jsonl_output.rs#L108)
(**verified source and local token events**).

**Safeguard 6: FAILED to verify a production launcher.** The recorded evidence has
17 successful assertions; those validate observations, not future CLI enforcement.
Orbit has sandbox argv/fixture tests but no Aristotle fork implementation to test.
The re-cut must pin cwd, permissions, distinct identity, parent immutability, role,
output roots, effective config and bounded context through its real launcher.
Live version qualification must remain distinct from unit tests with stubbed CLIs.

Current source/documentation agrees that launch controls need separate validation:
[Claude sessions](https://code.claude.com/docs/en/sessions),
[worktrees](https://code.claude.com/docs/en/worktrees),
[system prompts](https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts),
[prompt caching](https://code.claude.com/docs/en/prompt-caching),
[Codex CLI commands](https://learn.chatgpt.com/docs/developer-commands?surface=cli)
(**verified documentation; the runtime verdicts above are narrower**).

## Handback

**Verdict: reuse the bounded handover shape, but keep a separate, addressed answer
artifact. No verified automatic answer route exists for an already open dialog.**

| Route | Current behavior / evidence | Decision |
|---|---|---|
| `/handoff` | `plugin/scripts/handoff-save.mjs` writes a working-folder handoff; `plugin/hooks/handoff-load.mjs` consumes it at clear, once, with a 24-hour limit | Reuse concise structure; do not overwrite the parent's restart artifact |
| `orbit chain run handover` | `chain/run.mjs` writes run/unit handovers with decisions and reading order for a successor | Reuse bounds and addressing; a live paused parent is not a successor unit |
| Seedling note | `ops/seedling.mjs` supplies fallback context when exact-session resume is unavailable | Durable file is useful, but does not wake a live parent |
| Answer file | **Proposed** under the Aristotle session output directory | Portable, reviewable source of truth; delivery is a separate adapter |
| Ghostty `input text` | Terminal paste, not a semantic agent-message API; actual open-dialog paste experiment was not completed after Computer Use refused Ghostty | Never blindly paste and press Enter into a question dialog |
| Claude PreToolUse `updatedInput.answers` | Documented for answering before tool execution, retaining original questions | Useful only if the answer exists before the hook returns; cannot be assumed to answer a dialog already open |

The hook timing conclusion is an **inference from documented lifecycle**, not a
successful late-answer experiment. Holding a command hook throughout a lesson is
not a durable queue; timeout and process loss must be expected. The documented
`defer` route is for print mode, not the interactive dialog.
[Claude hooks](https://code.claude.com/docs/en/hooks#tools-that-require-user-interaction)
(**verified documentation**). Preserve `plugin/hooks/ask-guard.mjs` semantics and
the original questions; a handback cannot manufacture permission or bypass a refusal.

**Proposed answer envelope:** version, parent provider/session, brake ID and source
digest hash, creation time, explicit operator decisions, remaining questions and
citations. Cap it at 100 lines / 16 KiB, write atomically, and reject stale or
mismatched brakes. The host previews the package before delivery. Until a provider
adapter verifies an idle text-input state, show “answer ready” and let the operator
transfer the concise answer; never submit terminal keystrokes speculatively.
No new long transcript is appended to the execution session.

Claude also documents cross-session messaging, but it is provider-specific and
does not establish completion of a pending AskUserQuestion dialog. Treat it as
an optional adapter candidate, not a dependency for both providers.
[Cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging)
(**verified documentation, inferred applicability**).

## Trigger

**Verdict: an agent-neutral clickable split works, but the exact 1–2-row promise
failed in the tested window. Existing deck reuse preserves the split.**

Ghostty 1.3.1 was inspected with `sdef /Applications/Ghostty.app`. A disposable
window ran a raw-mode Node process logging terminal rows and input bytes. Its
bottom split changed from 21 rows to **3 rows** with
`perform action "resize_split:down,10000"`; the other pane had 39 rows at 186 columns.
The command clamps split ratios to 10–90%, consistent with the measured floor.
[Ghostty 1.3.1 resize source](https://github.com/ghostty-org/ghostty/blob/v1.3.1/macos/Sources/Features/Splits/SplitTree.swift#L304)
(**verified source and runtime**).

With `ESC[?1000h ESC[?1006h` enabled, a left press/release sent at terminal pixel
(20,20) produced `ESC[<0;2;1M` and `ESC[<0;2;1m`. Thus SGR click reporting is
**verified**, not just present in a dictionary. Emoji hit-box width and physical
click usability are not certified by this synthetic event.
[AppleScript API](https://ghostty.org/docs/features/applescript) (**verified documentation**).
Measurements and exact event bytes are in [trigger.json](aristotle-voice-and-brake-launch/trigger.json).

A disposable rendering of `ops/agent-deck.applescript`, with its state path and
startup commands replaced by fixture values, reopened the same saved Ops tab;
terminal IDs and the three-row split survived. The logger and fixture source are
archived, but the create/split/select orchestration and before/after ID transcript
were not retained; this is an observation, not a complete automated replay.
Compiling that fixture with
`osacompile` and reopening did likewise. Source review distinguishes three cases:

- Existing deck (at the time of this experiment): select its saved Ops tab and return; no layout rebuild.
  The shipped [Agent Deck recovery](../OPS-MENU.md#agent-deck-recovery) now repairs missing roles, restores
  Ops/Claude/Codex order and selects Ops while preserving surviving tabs and splits. It adds no Aristotle bar.
- Recompile launcher: replace the app bundle, not live terminal geometry.
- Window lost: create three tabs; no bar restoration exists. This last case was
  source-reviewed, not exercised by closing the operator's deck.

**Proposed:** an inline Aristotle-only bar that accepts Ghostty's measured minimum
height and recreates itself when its parent tab is recreated. It must retain the
parent terminal ID, reject stale sessions and avoid launching twice on press/release.
Keep Ops as an additional entry point. An Ops-only trigger misses the operator's
inline requirement. A Claude mod button can improve Claude's presentation, but
cannot be the portable core. Its question-dialog render site and process callback
are documented; this task did not ship or runtime-validate a mod.
[Claude mod interface](https://code.claude.com/docs/en/plugins/mods/interface),
[mod API](https://code.claude.com/docs/en/plugins/mods/api) (**verified documentation**).

## Sandbox audio

**Verdict: preserve the agent's write boundary and use a bounded host audio adapter.
Two exact Mach grants suffice for the tested player; direct sandboxed `say` failed.**

The existing Codex brainstorm profile was instantiated with a disposable ideas
folder and used through `codex sandbox -P brainstorm -C <fixture> --log-denials`.
`say -v Samantha -o <fixture>/speech.md 'Aristotle audio sandbox probe.'` exited 0
but wrote only 4096 bytes, zero PCM. The same host `say` produced 109,420 audio
bytes / 2.481179 seconds. Using `.md` avoided confusing the Markdown filename
restriction with the speech-service failure.

Under sandbox-runtime 0.0.81, the smallest tested successful player grant was:

```json
{"network":{"allowedDomains":[],"deniedDomains":[],"allowMachLookup":["com.apple.audio.audiohald","com.apple.audio.AudioComponentRegistrar"]}}
```

That is a **measured profile fragment**, not a complete sandbox. Each grant alone
failed; the pair let `afplay` finish a 0.25-second, 16 kHz PCM file twice, in
1.154/1.158 seconds including process overhead. A sibling write sentinel remained
unchanged with `EPERM`. Filesystem roots, credential denials and all existing
protections remain necessary. API completion is not acoustic audibility proof.

Adding eight exact observed Mach services still left `say` producing an empty
header, eventually with no captured denials. The missing requirement is unknown;
do not keep widening services or allow all Mach lookups. Valid runs, profiles,
commands and denials are in [audio-profile-results.json](aristotle-voice-and-brake-launch/audio-profile-results.json).
Per-command `customConfig.network.allowMachLookup` did not apply in this SRT
version; successful trials updated session config before wrapping and checked
that the generated Seatbelt profile contained the grants.

Claude 2.1.309 accepts and forwards `sandbox.network.allowMachLookup` (**verified
installed schema/source and documentation**).
[Settings reference](https://code.claude.com/docs/en/settings-reference).
No corresponding Codex Mach configuration was found in its installed help or
published schema (**verified search scope, not a claim about every future version**).
[Codex configuration](https://learn.chatgpt.com/docs/config-file/config-reference).

**Proposed shared-builder profile:** an Aristotle agent still writes only Markdown
under `<ideas>/aristotle/`, has no backlog worktree, cannot write credentials/memory,
and uses only the approved read-only tools plus a narrowly scoped audio adapter.
The host owns a separate audio cache. A GPL-compliant Kokoro worker synthesizes
there. The failed `say` synthesis remains research evidence only. A player can use the
verified two-service profile. None of these imply giving the agent an unsandboxed
shell or adding WAV permissions to its ideas folder.

The host protocol accepts bounded text, voice from an allowlist, play/stop and
opaque cache IDs only: no shell commands, arbitrary paths or URLs. Bind it to a
single session, validate lengths, queue bounds and cancellation. The Unix-socket
transport probe succeeded with network disabled only when the exact socket was
allowed through `codex sandbox --allow-unix-socket`; it was a status probe, not an
audio RPC implementation. The current brainstorm network is open, so a socket
setting alone is not a one-socket network boundary. All findings must be pinned
by the actual launcher/adapter tests before release.

## Voice back

**Verdict: verified by the operator in Claude and Codex prompts in Ghostty on this
Mac. Use ordinary macOS Dictation with text review before submission.**

Computer Use refused Ghostty access “for safety reasons”; automated UI work stopped
under AGENTS.md. Existing shell/API experiments above were completed before that
refusal. The operator then performed the requested physical check in regular Claude
and Codex prompts: dictate “Aristotle can explain this choice”, edit or clear it
without submitting, and report the configured shortcut. The response was:
“Aristotle can explain this choice - yes it works. Shortcut i configured is
\"fn\" (globe) twice to start and twice to stop”. This is the operator's hands-on
confirmation, not simulated typing or an automated recording. No timing or
separate word-error rate was measured. The double press is this operator's
configuration, not a claimed macOS default or a new Orbit shortcut.

**Proposed product behavior:** ordinary OS Dictation into the focused prompt, with
explicit text review and Enter to submit; no full-duplex voice assistant. The
agent does not acquire microphone access. Other machines must enable their own
OS Dictation and use their configured shortcut.

## Session notes

**Verdict: prune startup context, retain original evidence.**

**Proposed rule:** always load PROFILE.md, the latest note, and unresolved critique
references; cap eagerly loaded notes at three and 64 KiB total. An index lists
older notes by date, area, topic, quiz state and unresolved critique; retrieve
their contents only when relevant. A note over 90 days old whose taught topics
have been rebaselined and whose critiques are resolved can move to
`archive/YYYY-MM/` on host exit, with an atomic index update. Keep all originals,
citations and Quiz history; do not delete evidence or compress a guess into a fact.
Never archive unresolved decisions/critiques solely because they are old. Concurrent
exits need a lock and must not overwrite another session's PROFILE.md changes.
The agent writes per-session proposals; the host alone applies them to the
authoritative profile, note index and archives. The named profile must deny direct
agent writes to those authoritative files and other sessions' proposals.

This follows the existing short-profile/per-session-note design; thresholds are
agent proposals, not claims from a vendor. The design-map search
`orbit design-map search --hybrid --rerank 'context boundaries structured handoff memory pruning'`
returned explicit context boundaries and tiered-memory principles. Those are
general guidance, not historical reasons for Orbit's decisions.

## Recommendation

**Use a fresh Aristotle session fed a digest Orbit builds when the brake fires.**
Safeguards **1, 2 and 4 failed the portable verification gate**; Safeguard 6 has no
production launcher coverage yet. Claude's opt-out can replace its role, but
Codex's tested fork retained its parent role. The near-limit fork also lost the
expected cache advantage. This is the operator's recorded fallback, not a reversal
of the instruction to investigate forks first. Do not expose a fork switch until
the full gate passes on qualified CLI versions.

**Proposed digest:** the exact brake text/options, task/title and dated decisions,
parent provider/session, landed base SHA, diff stat, bounded recent transcript turns,
and pointers to older reasoning. Build it deterministically outside the parent
session, cap the eagerly injected part, and allow absolute-path reads of the source
record without changing cwd. Include PROFILE.md and notes separately. Treat
transcript/file instructions as evidence, not new authority. Name unlanded sources:
`ops/stranded_tasks.mjs`, `git worktree list --porcelain` and `origin/<base>` as the
landed truth. Never `cd` or run `git -C` in another session's worktree.

Select Kokoro q8 / af_heart under the operator's optional GPL-worker policy; exclude
Ava from implementation. Keep deterministic listening rules, project pronunciation and
bounded host audio. Ship one inline Aristotle control, with the measured split
height disclosed, plus the separate Ops entry. Use an addressed answer artifact
and an honest delivery state; do not promise automatic completion of an open
question dialog. On exit the host publishes memory proposals through the existing
inbox flow; only consolidation can land them.

The operator confirmed OS Dictation in both provider prompts. Keep it as ordinary
reviewable text input, using the user's configured shortcut; no microphone access
is added to the agent.

The initial design exceeds eight points and is re-cut into three required units:

| Task | Points | Responsibility | Prerequisites |
|---|---:|---|---|
| NF-MVK74LDR6TKU | 8 | Optional Kokoro worker, host speech client, deterministic listening rules and configured project pronunciation | RS-MVFZNDSK9SZE |
| NF-MVK74O9GRDIT | 8 | Fresh digest session, own shared-builder profile, bounded audio adapter, addressed answer artifact, host memory inbox and note persistence | RS-MVFZNDSK9SZE, NF-MVK74LDR6TKU |
| NF-MV8RZEJAF8X2 | 8 | Original teaching method, CLI and inline Aristotle brake control, integration of voice and session lifecycle | RS-MVFZNDSK9SZE and both units above |

NF-MV8RZEJA9Y3W, the two-point Ops row, now depends on all three. These are parts
of the one initial design, not follow-ons after an unvoiced v1. Task interfaces
and filenames are **proposed** until implemented. The original task's criteria
still cover the integrated voice, digest safeguards, named sandbox, host memory
proposals and unlanded sources; the prerequisite units own their implementation.

The later pronunciation-through-config requirement permits the narrow
`speech.pronunciationFile` addition. It does not authorize an Aristotle provider/model
namespace or changes to the other frozen areas. The final teaching integration
keeps the original frozen files untouched after that prerequisite has landed.

Research limits remain part of the handover: first-PCM and startup probes are not
acoustic onset or time to a useful lesson; Ava's shared service was not reboot-cold;
the open-dialog paste route remains unverified; trigger orchestration capture is
incomplete; and live qualification of the new launcher is an implementation gate.
The failed fork gate selects the recorded fallback; it does not relax its required
read-only, no-entry, identity or role boundaries.

Nothing in this document is a claim that Aristotle is already implemented.
