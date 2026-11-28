---
id: NF-MVK74O9GRDIT
title: "Aristotle session: digest launch, shared sandbox profile, audio boundary and host exit"
type: NF
status: DONE
owner: operator
stream: needs_operator
points: 8
depends_on:
  - RS-MVFZNDSK9SZE
  - NF-MVK74LDR6TKU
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
    text: ops/aristotle_session.mjs exposes the restricted session launcher used by both providers. Its own named
      Aristotle profile is built through the shared builder in ops/brainstorm.mjs, without changing seedling
      defaults. Launches are fresh, never resume or fork a parent, and run from a dedicated neutral directory
      outside the project main checkout and execution worktrees; no backlog worktree is created or claimed.
      Explicit child controls win over parent/environment yolo settings. Only Markdown proposals under
      <ideas>/aristotle/sessions/<session-id>/ are agent-writable; direct agent writes to authoritative
      PROFILE.md, the note index, archives and other sessions are denied, credential files remain read-denied,
      and tools cannot enter or edit an execution worktree. Expose fixed-cwd bounded read/query operations
      rather than an agent-controlled shell/workdir; disable or deny other execution paths, subagents and
      write-capable MCP tools, failing closed when a provider cannot enforce the boundary. Tests exercise real
      launch builders and adversarial fixture requests for both providers, including write and cwd/path
      escapes, symlinks, credentials, inherited permissions and unavailable sandbox.
    check:
      command: node --test tests/aristotle-session.test.mjs tests/ops-brainstorm.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: The host builds a deterministic brake digest capped at 64 KiB, containing exact brake text/options,
      provider and parent session/brake IDs, task title and dated decisions, landed base SHA, diff stat,
      bounded recent transcript turns and pointers to older reasoning. Oversized exact options fail explicitly
      rather than silently disappear. Context may read the parent transcript and worktree by absolute path,
      never cd or git -C there. Treat imported instructions as historical evidence. Tests compare parent
      transcript bytes, session identity, repository contents and worktree claims before/after, apply Orbit
      hold scanning to actual-shaped artifacts, and verify an independent Aristotle role even with an
      adversarial implementation persona in the digest. Record context bytes and launcher latency; a
      version-qualification probe must report actual permissions, IDs and role rather than trusting argv or
      stubbed CLIs.
    check:
      command: node --test tests/aristotle-session.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: A session-bound host audio adapter connects the selected Kokoro client from NF-MVK74LDR6TKU to completed
      assistant prose, using provider transcript fixtures for Claude and Codex. It never speaks tools, hidden
      reasoning, another session or the execution parent. Requests accept bounded text, an allowed voice,
      play/stop and opaque audio IDs only; reject arbitrary paths, URLs, commands, unknown sessions and stale
      requests. The host owns a separate cache; the agent gains no WAV write permission or unsandboxed shell.
      The Mac player profile uses only the measured com.apple.audio.audiohald and
      com.apple.audio.AudioComponentRegistrar Mach grants plus its required filesystem boundary. Tests assert
      the actual generated profile and RPC authorization/cancellation, and record a live Mac qualification
      with nonempty Kokoro PCM and preserved denied-write sentinels. Do not claim direct sandboxed say works.
    check:
      command: node --test tests/aristotle-session.test.mjs tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: On an explicit finish, the host validates Aristotle memory proposals under its output directory and
      publishes them once through the existing orbit memory inbox-add path. No agent writes a memory topic,
      MEMORY.md or consolidated memory; only /memory-consolidate can land proposals. A crash or inbox refusal
      retains pending proposals and a recoverable status, without bypassing validation. The host also stores
      an atomic addressed answer envelope (parent provider/session, brake ID and source digest hash,
      timestamp, explicit operator decisions, remaining questions and citations), capped at 100 lines/16 KiB.
      It rejects stale or mismatched handbacks, previews the package and marks answer ready for manual
      transfer. It does not overwrite /handoff, submit terminal keystrokes, or claim to answer an already-open
      AskUserQuestion via a late PreToolUse hook. Tests cover successful exit, repeat exit, abort, refused
      inbox, crash recovery, stale identity and changed brake.
    check:
      command: node --test tests/aristotle-session.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    covers:
      - behaviour-test
      - docs-updated
    text: Host-owned persistence under <ideas>/aristotle/ keeps PROFILE.md and an indexed session-note history.
      The host alone applies validated per-session profile/note proposals; tests prove the agent cannot bypass
      conflict checks by directly writing authoritative files. Load the profile, newest note and unresolved
      critique pointers, with at most three eager notes and 64 KiB of note content; fetch older evidence by
      index when needed. On exit archive a note older than 90 days only after its taught topics were
      rebaselined and critiques resolved; never delete originals, citations or quiz history. Lock and
      atomically update the index/profile; concurrent or stale profile proposals cannot overwrite another
      session. Tests cover size/count bounds, unresolved critiques, date boundaries, archive lookup,
      interrupted writes and concurrent exits. docs/ARISTOTLE-SESSION.md explains these contracts, the no-fork
      verdict, manual handback, memory flow, version-qualification commands/results and unresolved measurement
      limits, with source-paired operator-docs tests and an index link.
    check:
      command: node --test tests/aristotle-session.test.mjs tests/operator-docs.test.mjs && grep -q 'memory
        inbox-add' docs/ARISTOTLE-SESSION.md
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
actuals: { model: gpt-6-astra, harness: codex, session: 01a1750c-e991-7cc2-ad7f-19f662760f7e, usage: { input: 125245, cache_read: 6996096, output: 36602 } }
---

Implement the restricted launch and host lifecycle for Aristotle's initial design, based on docs/research/aristotle-voice-and-brake-launch.md. NF-MVK74LDR6TKU supplies the optional voice worker/client; NF-MV8RZEJAF8X2 supplies the teaching brief, command and inline control. Ownership: ops/aristotle_session.mjs, the named profile additions to the existing shared builder, bounded context/audio adapters and host exit/persistence. No new backlog workspace or second sandbox-builder implementation.

The listed interfaces are proposed. Test pure context/validation functions over real provider event shapes, and drive the launcher/exit path as child processes in scratch projects with temporary HOME via tests/helpers/ops-fixture.mjs and withoutOrbitEnv. Preserve existing sandbox tests. Offline tests prove launcher contracts; qualify installed provider versions separately with disposable fixtures and bounded negative probes before release. A failed boundary must refuse launch, not degrade to a prompt-only promise.

Operator decision (2026-10-20, supersedes the in-place Listen and the "listen, then reply" fast path): **no read-aloud in the execution session.** For a quick decision the operator reads the brake and answers in place, with no session and no button ("Decide now" is the reserved name if a control is ever needed, never 🔓 or "Unblock"). Listening is only for Aristotle sessions: the listening rules, the pronunciation list and the long-form engine are Aristotle's voice.

Operator decision (2026-10-20): **design Aristotle's brake launch around forking the parent session**, the fastest, most efficient and richest-context route. Then verify that correct controls and safeguards can be built around the fork, instead of defaulting to the existing seedling sandbox's fresh, risk-averse session and "paying the cost forever". The seedling sandbox is the reference for which safeguards are needed, not the required launch route. Considered: a fresh session in the seedling sandbox (not chosen as the default: slow, a costly context build, and thinner context); a digest-fed fresh session (the fallback if the fork's safeguards fail verification). Launches that are not from a brake (chat anytime) have no parent to fork, and stay fresh as decided on 2026-10-15.

Operator decision (2026-10-20): the brake-launched session contextualises itself as fully as it can. It reads the spawning worktree, the parent session's transcript, the task and its decisions, the backlog, and Aristotle's profile and past session notes. But it never enters the worktree (it is not its working folder) and never writes or edits there.

Operator decision (2026-10-20): Aristotle's "memories" are proposed memories for Orbit's existing memory flow, which must be respected. They go to the memory inbox, written by the host on exit (as NF-MV8UWCMR8ZO6 has the host land a seedling's tasks), and /memory-consolidate decides what lands. Aristotle never writes a memory topic file or MEMORY.md itself. At the end of a brake-launched session, when the operator says they are finished, Aristotle packages the answers for the original agent (the handback route is under investigation in RS-MVFZNDSK9SZE), proposes memories, records lessons and what was challenging in PROFILE.md and its session note, and closes.

Operator decision (2026-10-23): allow Kokoro only as a separate, GPL-compliant optional worker.

Operator decision (2026-10-23): choose Kokoro for Aristotle's voice and stop exploring Ava Premium. By-ear verdict: "Kokoro is immeasurably better. Ava premium is not even worth exploring". Speechify remains the quality bar.

Operator decision (2026-10-23): macOS Dictation works in the requested Claude and Codex Ghostty prompt check. The configured shortcut is Fn/Globe twice to start and twice to stop. Use OS Dictation with text review before submission.

Agent decision (2026-10-23, yolo): recommend the operator's recorded fresh-session digest fallback. Why: the tested portable fork fails its role and confinement verification gate, and write restrictions alone do not enforce no-entry. Alternatives: ship the fork on the strength of argv (rejected: actual effective permissions and retained roles contradicted them); ship a Claude-only fork (rejected: Aristotle must support both providers and Claude's filesystem probe did not complete).

Agent decision (2026-10-23, yolo): propose a bounded host speech adapter and a player with the two measured Mach grants. Why: the player succeeded with those grants while direct sandboxed say produced empty audio even with eight grants. Alternatives: allow all Mach services (rejected: no evidence establishes the necessary boundary); give Aristotle an unsandboxed shell (rejected: defeats its read-only role).

Agent decision (2026-10-23, yolo): propose bounded startup notes with archival rather than deletion, using three eagerly loaded notes and 64 KiB, with resolved and rebaselined notes eligible to archive after 90 days. Why: startup context stays bounded without losing citations or quiz history. Alternatives: load all notes forever (rejected: unbounded context and cost); delete old notes solely by age (rejected: can discard unresolved decisions and evidence).

Agent decision (2026-10-23, yolo): re-cut Aristotle v1 into three required eight-point units: voice NF-MVK74LDR6TKU, restricted session and host lifecycle NF-MVK74O9GRDIT, and teaching plus brake-control integration NF-MV8RZEJAF8X2; the Ops row NF-MV8RZEJA9Y3W waits on the set. Why: the combined voice, sandbox, lifecycle and teaching scope exceeds eight points, while each unit has an independently testable boundary. Alternatives: keep the old five-point task unchanged (rejected: it omits the operator's initial-design requirements); ship teaching first with voice and safeguards as follow-ons (rejected: the operator requires them in Aristotle v1).

## Unit 2 implementation and live qualification (2026-10-25)

The restricted host, shared named profile, deterministic digest, bounded tools,
session-bound speech adapter, addressed answer, memory inbox publication and
host-owned profile/note store are implemented. The initial contract tests were
committed before implementation (7cd711f); memory, playback/identity and reviewer
regressions were run red before their fixes. A separate review found four defects
(final speech cancellation, stale repeated handback, ignored standalone note and
incomplete .env* denial); all have reproducing tests and fixes.

AC4 is verified by the session test file, including real memory inbox publication
inside a temporary HOME, immutable retry snapshots, abort/refusal, changed brakes,
future/stale timestamps and idempotent receipts. Memory publication targets the
project memory inbox even though the host's cwd is neutral. AC5 covers concurrent
profile conflicts, interrupted transaction replay, startup note bounds, archive
boundaries and later resolution without deleting original evidence. Final local
checks and CI evidence are recorded in the pull request; AC6 stays locally unset.

AC1/AC2/AC3 fixture contracts pass, but their live provider/audio qualification is
not complete and those marks remain unset. Sanitized observations are committed in
docs/research/aristotle-session-qualification.json, with reproduction guidance in
docs/ARISTOTLE-SESSION.md. The live calls used prepareSession on disposable paths,
then probeSession (the same path as `node ops/aristotle_session.mjs probe --manifest
<host-session.json>`), with temporary HOME and no execution-parent resume/fork:

- Codex CLI 0.160.0 returned fresh session 01a17265-9272-7b73-aa54-7f5be1475764,
  an independent Aristotle role and a successful bounded source read; the traversal
  proposal was refused. Actual turn metadata had approval never, read-only sandbox,
  the aristotle profile and credential denies. About 15.8 seconds. Complete tool
  inventory/no-entry negative qualification remains open; no qualified receipt exists.
- Claude Code 2.1.310 init listed exactly the three Aristotle MCP tools, dontAsk,
  neutral cwd and fresh session e8105df7-aae5-4572-bc0a-9c1558a1d2e5. It then exited 1:
  `Not logged in · Please run /login` in the disposable HOME (about 1.24 seconds).
  No authenticated-role or negative-write completion is claimed.
- On Darwin with Node v26.3.0, SessionAudio used the optional worker with verified
  local model artifacts and a completed-prose fixture, then requested its opaque
  audio ID and awaited active/close. Client validation reached playback with
  nonempty, non-silent PCM, but the restricted afplay returned `playback exited
  (null)`. The direct generated-profile afplay probe terminated with SIGABRT.
  The denied-write sentinel remained unchanged; no audible playback is claimed.
  The two audio Mach grants were not expanded and no unsandboxed fallback was used.

Orbit hold parsing of the actual-shaped live artifacts found no parent hold; fixture
source sentinels were unchanged. Fixture tests also compare a real git worktree lock,
head/status and parent transcript bytes before and after child launch.

Agent decision (2026-10-25, yolo): keep provider admission gated on an exact-version, code-fingerprinted host-reviewed qualification receipt, and route the unfinished live qualification as this unit's plan permits. Why: the current observations do not prove authenticated Claude confinement or restricted Mac playback. Alternatives: admit from argv and green fixture tests (rejected: they do not prove effective provider controls); broaden audio Mach access or use an unsandboxed fallback (rejected: outside the measured boundary).

Publication retries use a stable inbox filename and frozen bytes: one logical upsert,
not an impossible exactly-once subprocess guarantee across a crash. Pending packages
and errors remain recoverable; only consolidation lands memory.

## Qualification completion (2026-10-26)

The disposable Mac probe reproduced the player's SIGABRT in dyld before playback.
A literal read grant for `/` (not its descendants) restores loader startup without
adding Mach services or file writes. The new Mac regression runs the generated
profile as a child, proves startup, and refuses unrelated reads and sentinel writes.
Verified Kokoro PCM from both completed transcript formats now reaches `played`.

Claude's existing OAuth login can authenticate the disposable HOME through the
host's documented token variable. Runtime HOME/CODEX_HOME are now pinned to the
prepared session, so inherited paths cannot disagree with credential-denial rules.
Both providers retained the independent role, a fresh identity, neutral cwd and
actual restricted permissions; parent/source bytes and normal-flow hold scans were
unchanged. Real `launchSession` calls with matching reviewed receipts exited 0.

Codex CLI 0.163.0 exposed direct V2 collaboration tools despite the legacy
`multi_agent=false` flag. Aristotle now disables `agents.enabled` and the V2 feature
explicitly, without altering seedling defaults. The standalone loopback model probe
captures both direct declarations and the actual nested tool registry; it failed
before the fix and passes after it. Injected patch, shell, namespaced subagent,
credential, cwd and proposal-escape calls all refuse. Its pure verdict checker rejects
inventory drift, exposed Node/network globals and missing/duplicate addressed results.
Authenticated role evidence is separate from this injected-API runtime test.

Evidence, exact versions, code fingerprints, IDs, context bytes, latency and
qualification limits are retained in docs/research/aristotle-session-qualification.json.
The guide documents reproduction and the default-closed receipt gate. No in-place
execution-session voice, fork, broader audio grant or automatic provider admission
was introduced. Regression tests were observed failing before each runtime fix; an
independent review's inventory-validation finding was reproduced and corrected.

Agent decision (2026-10-26, yolo): qualify installed Codex with both direct and nested tool inventories plus injected loopback API negatives, paired with a separate authenticated role probe. Why: model self-report and the legacy agent flag missed direct V2 collaboration tools. Alternatives: accept the legacy flag and prose inventory (rejected: contradicted by runtime declarations); disable Aristotle for both providers permanently (rejected: explicit agent controls and bounded negative probes now establish the tested boundary).

Agent decision (2026-10-26, yolo): keep the two audio Mach grants and add only the literal root-directory read required by dyld; authenticate the isolated Claude home through a host token. Why: measured failures were loader startup and missing provider authentication, not a need for broader agent authority. Alternatives: grant recursive filesystem reads and more Mach services (rejected: wider than the observed startup requirement); inherit the parent's HOME and config directory (rejected: permits credential-denial and permission-state mismatches).
