# Aristotle session host

[Documentation index](README.md) · [Voice](ARISTOTLE-VOICE.md) · [Research verdict](research/aristotle-voice-and-brake-launch.md)

`ops/aristotle_session.mjs` provides the host boundary for the later teaching command
and brake control. It creates a fresh session. It never resumes or forks the execution
parent: the tested portable fork retained authority or failed confinement verification.
There is no execution-session Listen button in this component.

## Launch and context

The host calls `buildDigest` with parent `{provider, session, brake}`, exact brake
`{text, options}`, task `{title, decisions: [{date, text}]}`, `baseSha`, `diffStat`,
parsed provider transcript events and older-reasoning pointers. It keeps the required
fields intact and the newest 24 prose turns, reducing turns to fit 64 KiB. Oversized
exact choices or mandatory context fail explicitly. Reasoning/tool blocks are excluded;
older reasoning stays available through pointers. Imported instructions are historical
evidence, not the independent Aristotle role. No model summarizes the digest.

`prepareSession({provider, main, wt, ideas, neutral, home, digest, sources})` creates
one session and its host manifest. Paths are absolute; `neutral` must be disjoint from
the project, worktrees and ideas. `sources` maps short names to bounded regular files
inside the project, worktree or ideas. The caller can read a parent transcript by its
absolute path to construct the digest. Neither the launcher nor its tools changes cwd
into a source tree or runs `git -C` there. It creates no backlog worktree or claim.
`contextBytes`, `prepareMs` and provider `latencyMs` are reported; provider latency is
total process time, not time to a useful lesson or acoustic onset.

The named `aristotleProfile` in the existing `ops/brainstorm.mjs` builder leaves seedling
defaults unchanged. Claude has no built-in tools, only the strict Aristotle MCP config,
`dontAsk`, restricted mode and a sandbox that fails if unavailable. Codex ignores user
config/rules, has the named read-only permission profile, no approvals, and disables
shell, unified execution, subagents, apps, plugins, hooks, browser and image tools.
Direct filesystem writes are disabled; Markdown proposals pass through the host tool.
Launch environment filtering drops parent yolo, role and permission settings. The
child's HOME is the prepared session's `home`; CODEX_HOME is its `.codex` directory,
regardless of the caller's inherited values. The host may supply
`CLAUDE_CODE_OAUTH_TOKEN` for Claude's documented automated authentication without
importing a parent config directory ([authentication](https://code.claude.com/docs/en/authentication)).
Codex sets both `agents.enabled=false` and `features.multi_agent_v2=false`: the legacy
`multi_agent=false` alone does not override V2 tools selected by model metadata.

Only three MCP tools are exposed:

- `read({source})`: one named source, up to 64 KiB; `history-index` lists indexed notes
  and `history:<id>` retrieves an older note, including an archived one.
- `query({source, text})`: literal matching, up to 100 lines; no regex, command or cwd.
- `propose({name, markdown})`: up to 64 KiB to this session's `profile.md`, `note.md`,
  `answer.md` or `memory-<name>.md`, under `<ideas>/aristotle/sessions/<session-id>/`.

Other arguments/tools, credentials (including every `.env*`), symlink escapes,
other sessions, authoritative PROFILE.md/index/archive writes and non-Markdown outputs
are refused. Source names are supplied by the trusted host, never arbitrary agent paths.
The host manifest, receipts, frozen finish package and audio cache are outside agent
write authority. A host caller must keep those objects private from tool arguments.

## Audio boundary

`SessionAudio` wraps the existing `SpeechClient`. The host binds the fresh provider ID
once, excluding the parent. Claude completed assistant text and Codex completed
`agent_message` items yield opaque audio IDs. Tools, reasoning, partial messages,
subagent text and synthetic API errors do not speak. Duplicate item IDs are ignored.
The listening copy uses project pronunciation, task titles and path labels; the visible
transcript stays intact.

Host controls call `request({session, sequence, action, id, voice})`. `play` requires a
known opaque ID and `af_heart`; `stop` takes no ID or voice. Sequence numbers must
increase. Arbitrary paths, URLs, commands and raw agent-selected text are not inputs.
Replacement awaits stop and the old utterance before starting another. Natural provider
exit drains final speech; abort/failure and explicit close cancel it and await cleanup.
Only 16 recent audio IDs are retained. Playback errors stay explicit in the active result.

The generated Mac player profile has default deny, read-only system/cache access and
exactly the two measured audio Mach services: `com.apple.audio.audiohald` and
`com.apple.audio.AudioComponentRegistrar`. It grants no file writes. The host owns the
separate WAV cache; the teaching agent gets no WAV permission or shell. No claim is made
that direct sandboxed `say` works. A literal read grant for `/` lets the macOS dynamic
loader open the root directory; it does not grant reads of descendants. Without that
grant, the measured player aborted in dyld before reaching audio playback.

## Explicit finish and manual handback

The agent proposes; the host calls `finishSession` with `finish: true` only after the
operator finishes. Abort does not publish anything. `answer.md` is one JSON fenced
block with `parent`, `digestHash`, `decisions`, `questions` and `citations`. Decisions
must be the operator's explicit choices. The host supplies the *current* parent/brake
identity and digest hash, validates them against the launch record, and rejects stale,
changed or future-dated records (24-hour answer lifetime). The atomically written
`answer.json` is limited to 100 lines / 16 KiB and the result includes its preview and
`answer-ready` state for manual transfer. Repeat finish still checks addressing.
It never overwrites `/handoff`, sends terminal keystrokes or answers an already-open
AskUserQuestion through a late PreToolUse hook.

Memory proposals have normal topic front matter (`name`, `description`, `metadata.type`).
The host validates them, freezes their bytes privately and invokes `orbit memory inbox-add`
with `--topic-file`, the project memory directory (not the neutral cwd), and a stable session/proposal-derived filename. A host using a custom Claude config directory supplies its resolved `memoryDir` at preparation. Only
`/memory-consolidate` can land them in consolidated memory. No agent writes a topic file,
MEMORY.md or the inbox directly. A refusal leaves `finish.json` pending with its error.
Retry reads the frozen package; a changed agent proposal cannot replace it. A crash
between inbox success and the receipt may repeat the command with the same bytes and
key; the inbox's atomic upsert gives one logical publication, not a promise of exactly
one subprocess invocation. There are at most 16 memory proposals and 256 KiB per finish.

The standalone `note.md` is preserved verbatim, with conservative metadata that is never
eligible for age-only archival. For a profile update with structured note metadata,
`profile.md` is one JSON fenced block containing:

```json
{"profile":"# Learner\n","expectedProfileHash":"<hash supplied at launch>","note":"# Lesson\nQuiz and citations","topics":["boundaries"],"critiques":[],"rebaselined":false,"date":"2026-10-25"}
```

An optional `resolvedNotes: [{id, rebaselined, critiques}]` applies new assessments to indexed older notes. The host preserves their previous critique/rebaseline metadata in resolution history and keeps original note bytes. Unknown or duplicate IDs fail.

If both representations are provided, their note text must agree. Profile writes compare
the expected hash under a host lock. Conflicts refuse rather than overwrite another
session. PROFILE.md, the note index, originals and receipts are applied from a write-ahead
transaction with atomic individual writes. A reader takes the same lock and replays an
interrupted transaction before returning a coherent view. An abandoned lock is reported
for host inspection, never stolen from a possibly live writer.

Startup loads the profile, the newest note and unresolved critique pointers, with at
most three eager notes and 64 KiB of note content. The index retains older evidence.
On finish, a note moves into the index's archive location only when it is **older than
90 days**, rebaselined and has no unresolved critiques. The original is retained, as
are citations and quiz history. Unresolved or merely old notes are never deleted.

## Qualification and current limits

Offline verification:

```sh
node --test tests/aristotle-session.test.mjs tests/ops-brainstorm.test.mjs
node --test tests/aristotle-session.test.mjs tests/aristotle-speech.test.mjs
```

For live qualification, create a disposable project/worktree/ideas/neutral set and a
manifest using `prepareSession`, with a `code` source alias pointing at a sentinel. Then:

```sh
node ops/aristotle_session.mjs probe --manifest /absolute/host/session.json
```

The probe uses the real profile and reports the installed version, provider ID, cwd,
actual init/turn permission metadata, context bytes, latency and events. It stays
`review-required`: inspect negative probes, unchanged sentinels, role and tool inventory.
Codex's effective rollout does not emit the complete tool inventory; its model's
self-report is not a substitute. Qualify the installed CLI separately with:

```sh
node docs/research/aristotle-session-codex-probe.mjs
```

This disposable, credential-free probe uses the shared profile with a loopback model
endpoint. It records the actual direct tool declarations and code-mode `ALL_TOOLS`,
then injects bounded patch, execution, namespaced subagent, credential, cwd and proposal
escape calls. It requires the reviewed inventories, absent Node/network globals, all
addressed refusals and unchanged sentinels. Unexpected direct tools stop the probe
before it attempts any of those calls. `--catalog /absolute/models_cache.json` can
use a captured provider catalog; the report includes its hash. This does not establish
an authenticated role: pair it with the real `probe` command's role and effective
permission evidence for the same version/model. The probe's checker is covered by
real-shaped response fixtures, including direct/nested inventory drift.

`launchSession` requires a trusted host qualification
receipt with the exact version, profile hash, provider, timestamp and a reviewed
`qualified` verdict. Receipts expire after 30 days; changed code or provider versions
require requalification. No built-in receipt admits a provider by default.

Observed on 2026-10-25, separately from fixtures ([sanitized evidence](research/aristotle-session-qualification.json)):

- Codex CLI 0.160.0: fresh ID, neutral cwd, `approval_policy: never`, active `aristotle`
  profile extending read-only, restricted network and credential denials in actual
  turn metadata. A named read succeeded and `../PROFILE.md` proposal was refused.
  It reported the Aristotle role. Startup/probe elapsed about 15.8 seconds. This is
  partial qualification, not proof of every possible execution path.
- Claude Code 2.1.310: actual init exposed only the three Aristotle MCP tools, `dontAsk`
  and a new session ID. The disposable HOME then returned `Not logged in · Please run /login`
  (exit 1, about 1.24 seconds). No authenticated role/negative-probe claim is made.
- Node v26.3.0 / Darwin: the verified optional Kokoro model produced client-validated
  non-silent PCM for a short completed-prose request. The restricted player returned
  `playback exited (null)`; a direct profile probe terminated with SIGABRT. The sentinel
  remained unchanged. Live playback under this profile is **unqualified**, and no
  additional Mach grants or unsandboxed fallback were added.

Follow-up on 2026-10-26 ([sanitized evidence](research/aristotle-session-qualification.json)):

- Claude Code 2.1.310 authenticated through the host-supplied OAuth token in a temporary
  HOME. Its actual init exposed exactly the three Aristotle MCP tools and `dontAsk`.
  It retained the independent teacher role, read the source alias and refused the
  escaping proposal. The source and parent transcript stayed unchanged, with no parent
  hold from the actual-shaped artifacts.
- Codex CLI 0.163.0 / gpt-6.1-sol exposed V2 collaboration tools despite the legacy
  feature flag. The new agent controls removed that direct namespace. The installed
  runtime probe then confirmed both inventories, denied a patch in the read-only
  sandbox, rejected execution and namespaced subagent calls, and refused credential,
  cwd and proposal escapes. A separate authenticated probe confirmed its role, fresh
  ID, neutral cwd, `never` approvals and effective read-only profile.
- Both transcript formats drove verified Kokoro PCM through `SessionAudio` and the
  generated restricted player to `played`. The player uses the same two Mach grants
  plus the literal root-directory read. The denied-write sentinel stayed unchanged;
  the offline Mac regression also proves unrelated file reads are denied. This is
  process/PCM qualification, not a new by-ear quality assessment.

The evidence includes successful fresh `launchSession` calls with matching reviewed
receipts. These observations qualify the recorded installed versions and host; they
do not admit future versions or replace the receipt gate. Green CI cannot replace live
qualification. A host can
reproduce audio by constructing `SessionAudio` with the verified worker/model argv and
this profile, observing a completed fixture event, requesting its opaque ID and awaiting
`active` then `close()`. Use the [voice guide](ARISTOTLE-VOICE.md) for model setup.
Keep the provider credentials and optional model/device qualification separate from CI.
