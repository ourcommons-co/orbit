---
id: NF-MVK74LDR6TKU
title: "Aristotle voice: optional Kokoro worker, deterministic listening rules and project pronunciation"
type: NF
status: DONE
owner: agent
stream: implement
points: 8
depends_on:
  - RS-MVFZNDSK9SZE
blocked_reason: null
created: 2026-10-22
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-10-20-how-to-incorporate-text-to-speech-directly-into.md
  session: dc805bd9-f1d3-43dd-b6ca-89f2f0e7a4e6
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: An optional worker package under workers/aristotle-kokoro/ runs Kokoro-82M q8 on CPU with af_heart,
      separately from Orbit. Its bounded versioned text-to-PCM/WAV protocol is consumed by
      ops/aristotle_speech.mjs; Orbit does not import phonemizer or its WASM. The worker ships GPL-compatible
      licensing, notices, a dependency manifest and corresponding-source/install instructions. Pin the tested
      engine dependencies and model content hashes, and verify the actual distribution obligations rather than
      calling process separation a GPL exemption. The normal Orbit install does not install the worker or
      download a model. A missing or incompatible worker produces a useful setup state; there is no Ava or
      paid-vendor fallback. Tests drive the real client with a fixture worker, and validate worker packaging
      and its offline protocol without model downloads.
    check:
      command: node --test tests/aristotle-speech.test.mjs tests/aristotle-worker.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A pure listeningText input adapter implements the research report rules without a model call: Markdown
      headings and prose survive; list choices retain labels, recommendations and pros/cons; tables retain row
      and column labels and cells; link destinations and formatting are removed; code becomes a
      skipped-line-count marker; task IDs resolve through the configured backlog to titles with an explicit
      unresolved marker; long numeric identifiers and hashes are omitted without dropping short numbers,
      quantities, versions, dates or negation; known paths have explicit labels and otherwise become words.
      Fixtures include ambiguous tables, nested choices, unavailable task lookup, code, Unicode and misleading
      omissions. The visible transcript remains unchanged."
    check:
      command: node --test tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: Neutral respellings live in templates/aristotle/pronunciation.json. loadProject resolves
      speech.pronunciationFile from project config, default .orbit/pronunciation.json, with project-root
      containment and schema {version:1,entries:[{term,say}]}. Missing optional project files use defaults;
      malformed or escaping paths give an actionable configuration error. Project entries override identical
      default terms; apply literal token-boundary replacements once, longest match first, without regex
      execution or recursive substitutions. Test two different projects, no project file, bad schemas, symlink
      escape and overlapping terms; tests/scan.test.mjs proves no project vocabulary or home path is
      hard-coded.
    check:
      command: node --test tests/aristotle-speech.test.mjs tests/config.test.mjs tests/scan.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: The optional worker validates its actual tokenizer limit and reports complete input-text coverage with
      sentence-bounded audio. The host validates returned text coverage and size bounds without importing the
      tokenizer, rejects silent or truncated successful outputs, prefetches at most one chunk and serializes
      playback. Stop cancels current and queued speech; stale worker replies cannot restart it. Bound request
      text, PCM size, queue depth and model/cache residency; release on session exit and handle worker
      crash/restart. Tests use a real spawned fixture worker to exercise chunk order, truncation, silence,
      cancellation, timeout and cleanup. A manual Mac probe records actual Kokoro playback using the research
      samples, installed versions and command; CI never downloads models or plays audio.
    check:
      command: node --test tests/aristotle-worker.test.mjs tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: docs/ARISTOTLE-VOICE.md documents optional worker setup, GPL obligations, the measured Kokoro choice,
      configuration and listening rules, stopping speech, explicit unavailable/setup states and how to run the
      manual probe. docs/CONFIG.md documents speech.pronunciationFile and its project-local default.
      docs/README.md links the guide. Operator-docs tests pair claims with the actual parser and client; no
      execution-session Listen button or change to status cues is introduced.
    check:
      command: node --test tests/operator-docs.test.mjs && grep -q speech.pronunciationFile docs/CONFIG.md && grep
        -q Kokoro docs/ARISTOTLE-VOICE.md
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes, including the repository scan.
    check:
      command: npm test
      expected_exit: 0
kind: feature
unblock:
  kind: build
  effort: hard
actuals: { run: 2026-10-23-1-aristotle-0-3, unit: 1, model: gpt-6-astra, harness: codex, reason: "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%", pr: 703, cycle_minutes: 56, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Implement the voice component of Aristotle's initial design, from docs/research/aristotle-voice-and-brake-launch.md. This is a prerequisite of NF-MV8RZEJAF8X2, not a post-v1 enhancement. Ownership: the optional worker package, host speech client and deterministic text adapter, neutral/project pronunciation and their docs/tests. The session boundary is NF-MVK74O9GRDIT; the teaching command and inline control remain NF-MV8RZEJAF8X2. Status cues (NF-MVFZLFHGDP7F) are separate and are not a dependency.

The protocol and paths named in these criteria are proposed implementation interfaces. Keep plain text/audio at the optional worker boundary; do not move engine internals into Orbit. Fixture tests must drive actual exported functions and spawned worker processes using tests/helpers/ops-fixture.mjs and withoutOrbitEnv, never the operator's HOME. Record live model qualification separately from offline protocol tests.

Operator decision (2026-10-23): choose Kokoro for Aristotle's voice and stop exploring Ava Premium. By-ear verdict: "Kokoro is immeasurably better. Ava premium is not even worth exploring". Speechify remains the quality bar.

Operator decision (2026-10-23): allow Kokoro only as a separate, GPL-compliant optional worker.

Operator decision (2026-10-20, supersedes the in-place Listen and the "listen, then reply" fast path): **no read-aloud in the execution session.** For a quick decision the operator reads the brake and answers in place, with no session and no button ("Decide now" is the reserved name if a control is ever needed, never 🔓 or "Unblock"). Listening is only for Aristotle sessions: the listening rules, the pronunciation list and the long-form engine are Aristotle's voice.

Operator decision (2026-10-20): when triggered, the text is lightly reformatted for listening by defined rules, not rewritten by a model. Strip the formatting that breaks spoken prose (tables, lists), drop long numbers, and replace an id with its words (a task name instead of a task id). Repo-specific pronunciation is part of it: each repo can teach the speaker how to say its own words. Free or cheap, high-quality, local engines come first, before any paid vendor, so Orbit stays redeployable and not vendor-locked.

Agent decision (2026-10-23, yolo): permit only the config work needed for speech.pronunciationFile, defaulting to .orbit/pronunciation.json; keep an aristotle provider/model key and the other frozen files out of scope. Why: the later explicit pronunciation-through-config requirement establishes the real need that the earlier freeze lacked. Alternatives: hard-code project terms in Orbit (rejected: violates Keep Orbit general); add a general Aristotle config namespace now (rejected: no additional need is established).

Agent decision (2026-10-23, yolo): re-cut Aristotle v1 into three required eight-point units: voice NF-MVK74LDR6TKU, restricted session and host lifecycle NF-MVK74O9GRDIT, and teaching plus brake-control integration NF-MV8RZEJAF8X2; the Ops row NF-MV8RZEJA9Y3W waits on the set. Why: the combined voice, sandbox, lifecycle and teaching scope exceeds eight points, while each unit has an independently testable boundary. Alternatives: keep the old five-point task unchanged (rejected: it omits the operator's initial-design requirements); ship teaching first with voice and safeguards as follow-ons (rejected: the operator requires them in Aristotle v1).

## Implementation evidence (2026-10-25)

Unit 1 of run 2026-10-23-1-aristotle-0-3 implements the optional worker, host client,
listening adapter and pronunciation. Initial tests were committed before implementation
(0d84ea0); further bounds/transport and review regressions were committed before their
fixes. The final affected tests passed 224/224, including voice/worker, config, docs,
inventory, backlog lint, static safety and repository scan. Full suite-green remains
conditional on the final PR head's ci-ok; its run/head/result goes in the PR body,
without a local AC6 mark or evidence-only commit.

AC4 manual Mac qualification: `node workers/aristotle-kokoro/manual-probe.mjs --model .orbit/voice-work/model`
exited 0, using a worktree-local copy of the research model and the existing research
installation through an ignored node_modules link. Every model/voice content hash
matched; all installed package versions present in the worker lock matched (no
installed-version differences). Node v26.3.0, Darwin 25.3.0; kokoro-js 1.2.1,
Transformers.js 3.8.1, phonemizer 1.2.1, onnxruntime-node 1.21.0. The client validated
coverage/non-silent PCM and serialized actual afplay output for all research samples:
engine-options 116637.649 ms; fork-safeguards 141771.793 ms; sandbox-profile 159034.931 ms.
These are total synthesis-plus-playback elapsed times, not TTFA or sound-quality ratings.
No new by-ear verdict is claimed; the operator's recorded engine choice stands.
After tightening filesystem-cache handling and startup memory monitoring, a fresh final
worker also played the first sentence of engine-options through the same client and
player successfully. The command was a Node module invocation constructing SpeechClient
with `[process.execPath, resolve('workers/aristotle-kokoro/worker.mjs'), '--model', resolve('.orbit/voice-work/model')]`,
reading samples.json, selecting its first sentence with Intl.Segmenter and awaiting
`speak(sentence)` then `close()`. No model download or audio playback is part of CI.

The initial probe against the unconfigured `workers/aristotle-kokoro/model` path
exited 1 with an ENOENT setup state; discovery and qualification of the existing cached
research installation superseded that refusal. AC4 is qualified, not routed.

Agent decision (2026-10-25, yolo): distribute the optional worker as GPL source and pinned manifests only, with explicit corresponding-source requirements for any future binary bundle. Why: the upstream phonemizer artifact embeds eSpeak NG without complete embedded-build provenance in its npm source package, while this delivery distributes no dependency binaries. Alternatives: bundle dependencies now (rejected: corresponding-source provenance is incomplete); switch away from Kokoro (rejected: contradicts the operator's engine decision).
