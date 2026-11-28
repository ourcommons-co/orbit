---
id: RS-MVFZNDSK9SZE
title: "Research for Aristotle's voice and brake launch: engine A/B and load, fork safeguards, handback,
  trigger, sandbox audio; then re-cut the Aristotle task"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 8
depends_on: []
blocked_reason: null
created: 2026-10-20
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-10-20-how-to-incorporate-text-to-speech-directly-into.md
  session: dc805bd9-f1d3-43dd-b6ca-89f2f0e7a4e6
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/aristotle-voice-and-brake-launch.md has these sections, each with a verdict. '##
      Requirements' restates the operator decisions below, by date. '## Engine' measures Kokoro-82M (q8, voice
      af_heart, through kokoro-js or sherpa-onnx-node) and a macOS Premium voice through `say`, on two or
      three real brake summaries. For each it gives time to first audio, real-time factor, peak RAM, CPU while
      speaking, and cold start against a warm process. It runs on the operator's Mac outside any sandbox that
      blocks the speech service. It records the operator's by-ear verdict against Speechify, the quality bar.
      '## Licence' covers kokoro-js's phonemizer, which wraps eSpeak NG (GPL-3.0). It says whether that is
      acceptable as an installed dependency of a redistributable Orbit, and names the alternative if not. '##
      Listening rules and pronunciation' gives the rule set in the operator's and agent decisions, the
      respelling-list format, and where the list lives: an Orbit default plus a per-project list under
      `.orbit/`, read through config, per AGENTS.md 'Keep Orbit general'. '## Fork safeguards' records the
      experiment run for each of the six points in the decision below, marked verified or failed. '##
      Handback' compares the existing handovers (/handoff, `orbit chain run handover`, a seedling resuming
      from its note) with Ghostty `input text` while an AskUserQuestion dialog is open, an answer file, and a
      Claude PreToolUse hook answering through `updatedInput.answers`. '## Trigger' covers the spike: whether
      Orbit can open a 1–2 row Ghostty split under an agent tab, whether it keeps its size when Agent Deck
      rebuilds the layout, whether it receives SGR mouse clicks, and how it compares with a per-agent button
      and an Ops-only control. '## Sandbox audio' says exactly what Aristotle's sandbox profile must allow for
      speech to play, measured. '## Voice back' tests macOS Dictation in a Ghostty tab running Claude and
      Codex. '## Session notes' gives a pruning or roll-up rule for `<ideas>/aristotle/` session notes. '##
      Recommendation' closes the doc. Every vendor claim cites its URL and is marked verified or inferred.
      Every measurement names the machine, OS, tool versions and the command run. A proposed interface is
      marked **proposed**."
    check:
      command: f=docs/research/aristotle-voice-and-brake-launch.md; test -f $f && for s in Requirements Engine
        Licence 'Listening rules and pronunciation' 'Fork safeguards' Handback Trigger 'Sandbox audio' 'Voice
        back' 'Session notes' Recommendation; do grep -q "^## $s" $f || exit 1; done
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "'## Fork safeguards' gives each of the six points its own verdict line, from 'Safeguard 1:' to
      'Safeguard 6:'. If any of points 1 to 4 fails, '## Recommendation' says so and names the operator's
      recorded fallback: a fresh Aristotle session fed a digest Orbit builds when the brake fires."
    check:
      command: f=docs/research/aristotle-voice-and-brake-launch.md; for n in 1 2 3 4 5 6; do grep -q "Safeguard $n:"
        $f || exit 1; done
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "As a backlog-only change in the same pull request, NF-MV8RZEJAF8X2's acceptance criteria and points are
      re-cut from '## Recommendation'. They must cover: Aristotle's voice (engine, listening rules,
      pronunciation list); the brake launch (fork, or the digest fallback) with its safeguards pinned by
      tests; Aristotle's own sandbox profile on the shared builder in ops/brainstorm.mjs, with audio allowed
      and no backlog worktree; memory proposals written to the memory inbox by the host on exit; and the brief
      naming the places where unlanded work lives. If the re-cut exceeds 8 points, the task is split, and
      NF-MV8RZEJA9Y3W's depends_on is updated. The re-cut task body names this research doc."
    check:
      command: node ops/backlog_cli.mjs lint && grep -rq 'aristotle-voice-and-brake-launch.md' backlog/
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs
      included.
    check:
      command: npm test
      expected_exit: 0
---

The research the operator asked for before Aristotle's design is final. On 2026-10-20 the operator folded voice, a
launch from a brake and Aristotle's own sandbox profile into Aristotle's original design (NF-MV8RZEJAF8X2), so that
design rests on everything known about Aristotle's goals. This task settles what that design cannot yet say, then
re-cuts the Aristotle task from the answers. NF-MV8RZEJAF8X2 depends on it.

What is already known, with sources, is in the idea note in origin: the engine surveys, the Claude Code mod and hook
findings, Ghostty's AppleScript commands, the design-map entries, and the seedling sandbox facts. Start there, not
from scratch. Highlights:
- Kokoro-82M is the best commercially usable open voice on the Artificial Analysis arena (1065, against about 1330
  for the closed leaders), is Apache-2.0, about 90 MB at q8, and installs from npm
  (https://artificialanalysis.ai/text-to-speech/leaderboard, https://huggingface.co/hexgrad/Kokoro-82M).
- No published RAM or long-form drift figures exist for any open model: measure them.
- A seedling's sandbox blocks the macOS speech service. `say -o` exited 0 and wrote an empty file there
  (2026-10-20), so the engine measurements must run outside it.
- Both CLIs can fork. Claude Code has `--resume <id> --fork-session`, alongside `--settings`, `--permission-mode` and
  `--disallowedTools`. Codex has `codex fork` with `-s/--sandbox`, `-p/--profile` and `-c` (each CLI's `--help`,
  2026-10-20).
- The seedling launcher already resumes a Claude conversation under its own `--settings` (`claudeArgs` in
  ops/brainstorm.mjs). That proves nothing yet for a looser parent.
- Ghostty 1.3.1's AppleScript has `input text`, `send key`, `split` and `new tab` (`sdef /Applications/Ghostty.app`;
  https://ghostty.org/docs/features/applescript).

Operator decision (2026-10-20): look for free or cheap, high-quality long-form engines first, before any paid
  vendor. Why: Orbit should stay redeployable and not vendor-locked. The operator already uses Speechify (paid),
  which is the quality bar but not the answer.

Operator decision (2026-10-20): when triggered, the text is lightly reformatted for listening by defined rules, not
  rewritten by a model. The rules:
  - Strip the formatting that breaks spoken prose (tables, lists).
  - Drop long numbers.
  - Replace an id with its words: a task name instead of a task id.
  Considered: a brief rewritten for the ear by the agent (not chosen: costs agent writing at every brake and is not
  predictable).

Operator decision (2026-10-20): repo-specific pronunciation is part of it. Engines stumble on acronyms and tech
  terms, so each repo can teach the speaker how to say its own words.

Operator decision (2026-10-20): agent-agnostic, at the Ops level. More agents are coming to Orbit, so speech must
  not be built into one agent's UI. Considered: a Claude Code mod button inside the question dialog (the best Claude
  experience, but Claude-only, with no Codex equivalent). Its place, as one trigger among others or not at all, is
  open.

Operator decision (2026-10-20): the on-demand control is an inline button in the terminal, not a keyboard
  shortcut, and nothing has to be selected first. Why: Speechify's select-all plus four-key shortcut is so awkward the
  operator never uses it.

Operator decision (2026-10-20, supersedes the in-place 🔊 Listen above and the "listen, then reply" fast path):
  **no read-aloud in the execution session.** For a quick decision the operator reads the brake. Listening is only
  for Aristotle sessions. A brake offers one thing beyond answering in place: 🧠 Aristotle. Consequences:
  - The inline control and trigger question is now about launching Aristotle from a brake, not about a Listen
    button.
  - The listening rules and the pronunciation list apply to what Aristotle speaks, including the brake text it
    recaps.
  - The long-form engine choice is Aristotle's voice.
  - Status cues (the short spoken "needs your input / finished / merged" with a flash) are unaffected: they are not
    read-aloud.

Operator decision (2026-10-20): **no separate fast-path session, and no button for it.** The fast path is to
  listen (in place) and then reply in the original session, with the answer or a few brief questions. A brake offers
  only 🔊 Listen and 🧠 Aristotle. If a fast-path control is ever needed, it is called **"Decide now"** with its own
  new emoji, never 🔓 or "Unblock", which belong to the existing `/unblock`. (Its in-place Listen was superseded the
  same day by the decision above.)

Operator decision (2026-10-20): the handback to the original agent is marked for investigation, not designed now.
  The operator notes Orbit already does some limited handovers and handbacks. Verified:
  - `/handoff` writes a session's handoff file for the session after /clear (`plugin/commands/handoff.md`).
  - BATCH units read a handover file and write `orbit chain run handover … --body-file` for the next unit
    (`chain/briefs/AGENT.md` sections 1 and 5).
  - A seedling resumes from its idea note in place of a worktree handoff (`ops/seedling.mjs:43-52`).
  Investigate reusing these before adding a new channel (Ghostty `input text`, an answer file, a Claude hook).

Operator decision (2026-10-20): **design Aristotle's brake launch around forking the parent session**, the fastest,
  most efficient and richest-context route. Then verify that correct controls and safeguards can be built around the
  fork, instead of defaulting to the existing seedling sandbox's fresh, risk-averse session and "paying the cost
  forever". The seedling sandbox is the reference for which safeguards are needed, not the required launch route.
  Considered: a fresh session in the seedling sandbox (not chosen as the default: slow, a costly context build, and
  thinner context); a digest-fed fresh session (the fallback if the fork's safeguards fail verification).

Agent decision (2026-10-20, yolo): what "verified safeguards" has to prove for a forked Aristotle before it ships, the six points of AC2: (1) read-only holds on the fork, whose own launch flags win over a parent in yolo or bypassPermissions (Claude `--permission-mode`, `--settings` with the seedling's write allowlist, `--disallowedTools`; Codex `codex fork -s/-p/-c`), unverified that they apply to a resumed or forked session; (2) it never enters the parent's worktree, though Claude stores sessions per project folder and Codex filters forks by folder unless `--all`; (3) the parent's transcript, session id and worktree claim (plugin/hooks/worktree-claim.mjs) stay untouched, and Orbit's guards treat the fork as a different session; (4) Aristotle's brief overrides the parent's persona, and its writes go only to `<ideas>/aristotle/` plus memory-inbox proposals applied by the host; (5) cost and delay are measured against the digest-fed fallback (tokens, cache hits, time to first useful answer, a parent near its context limit); (6) tests pin every point, in the style of the existing sandbox tests. Alternatives: trust the CLI flags without an experiment (rejected: a fork of a bypassPermissions parent that kept its permissions would let a teaching session edit an execution worktree); default to the fresh seedling-sandbox session (rejected: the operator chose not to pay its slow, costly start forever).

Operator decision (2026-10-20): the sidecar contextualises itself as fully as it can. It reads the spawning
  worktree, the parent session's transcript, the task and its decisions, the backlog, and Aristotle's profile and
  past session notes. But it never enters the worktree (it is not its working folder) and never writes or edits
  there. Why: understanding needs the parent's reasoning, not just its files, and the execution session must stay
  untouched. The seedling sandbox already gives this shape: read anywhere, write only the ideas folder
  (`ops/brainstorm.mjs` `claudeSettings` / `codexArgs`).

Operator decision (2026-10-20): the sidecar's "memories" are proposed memories for Orbit's existing memory flow,
  which must be respected. They go to the memory inbox, written by the host on exit, and /memory-consolidate decides
  what lands. The sidecar never writes a memory topic file or MEMORY.md itself. Why: seedlings may not write memory,
  and the inbox and consolidation flow is the agreed integration.

Operator decision (2026-10-20, supersedes part (B) and the "NF-MV8RZEJAF8X2 keeps its scope" line of the split
  decision; part (A) stands): **incorporate the Aristotle items into Aristotle's original design, not as follow-ons.**
  The items are its voice, the brake launch by fork, its own sandbox profile, memory proposals, the unlanded sources,
  and the research points. Why: the initial design should rest on everything known about Aristotle's goals.

Agent decision (2026-10-20, yolo): one research task (this one) settles the engine A/B and load, the eSpeak NG licence, the six fork safeguards, the handback, the brake trigger, Dictation in Ghostty, the sandbox's audio opening and the session-note pruning rule, and as its last step re-cuts NF-MV8RZEJAF8X2's criteria and points (AC3); NF-MV8RZEJAF8X2 depends on it, so Aristotle v1 waits on the research, the consequence of the operator's choice of one design. Alternatives: re-cut NF-MV8RZEJAF8X2's criteria now (rejected: voice and fork criteria cannot be written before the safeguards and the engine are known); follow-on tasks after v1 (rejected: the operator wants one initial design built on all the information).

Note: the engine A/B and the licence question need the operator, for the by-ear verdict and the licence call. Ask
them, and record each answer as an Operator decision line in the research doc and in NF-MV8RZEJAF8X2.

Research completed (2026-10-23): measurements, probe archives, operator verdicts and recommendations are in docs/research/aristotle-voice-and-brake-launch.md. Kokoro is selected; the operator confirmed Dictation in both providers. The final backlog re-cut is NF-MVK74LDR6TKU (8), NF-MVK74O9GRDIT (8) and NF-MV8RZEJAF8X2 (8), with NF-MV8RZEJA9Y3W depending on the set. Computer Use refused Ghostty access; automated UI work stopped, and physical Dictation evidence came from the operator. Reported measurement and handback limitations remain explicit.

Operator decision (2026-10-23): download Ava (Premium) for the comparison. The operator started the download after automated System Settings clicks did not start it.

Operator decision (2026-10-23): allow Kokoro only as a separate, GPL-compliant optional worker.

Operator decision (2026-10-23): choose Kokoro for Aristotle's voice and stop exploring Ava Premium. By-ear verdict: "Kokoro is immeasurably better. Ava premium is not even worth exploring". Speechify remains the quality bar.

Agent decision (2026-10-23, yolo): recommend the operator's recorded fresh-session digest fallback. Why: the tested portable fork fails its role and confinement verification gate, and write restrictions alone do not enforce no-entry. Alternatives: ship the fork on the strength of argv (rejected: actual effective permissions and retained roles contradicted them); ship a Claude-only fork (rejected: Aristotle must support both providers and Claude's filesystem probe did not complete).

Agent decision (2026-10-23, yolo): propose a bounded host speech adapter and a player with the two measured Mach grants. Why: the player succeeded with those grants while direct sandboxed say produced empty audio even with eight grants. Alternatives: allow all Mach services (rejected: no evidence establishes the necessary boundary); give Aristotle an unsandboxed shell (rejected: defeats its read-only role).

Agent decision (2026-10-23, yolo): propose an inline Aristotle split that accepts Ghostty's measured minimum height and restores itself with its parent tab. Why: clicks worked but the tested split stopped at three rows, and a new deck has no bar restoration. Alternatives: promise one or two rows (rejected: contradicted by the measured clamp); use only Ops or a per-agent button (rejected: each misses the operator's inline agent-agnostic requirement).

Agent decision (2026-10-23, yolo): propose bounded startup notes with archival rather than deletion, using three eagerly loaded notes and 64 KiB, with resolved and rebaselined notes eligible to archive after 90 days. Why: startup context stays bounded without losing citations or quiz history. Alternatives: load all notes forever (rejected: unbounded context and cost); delete old notes solely by age (rejected: can discard unresolved decisions and evidence).

Operator decision (2026-10-23): macOS Dictation works in the requested Claude and Codex Ghostty prompt check. The configured shortcut is Fn/Globe twice to start and twice to stop. Use OS Dictation with text review before submission.

Agent decision (2026-10-23, yolo): re-cut Aristotle v1 into three required eight-point units: voice NF-MVK74LDR6TKU, restricted session and host lifecycle NF-MVK74O9GRDIT, and teaching plus brake-control integration NF-MV8RZEJAF8X2; the Ops row NF-MV8RZEJA9Y3W waits on the set. Why: the combined voice, sandbox, lifecycle and teaching scope exceeds eight points, while each unit has an independently testable boundary. Alternatives: keep the old five-point task unchanged (rejected: it omits the operator's initial-design requirements); ship teaching first with voice and safeguards as follow-ons (rejected: the operator requires them in Aristotle v1).

Agent decision (2026-10-23, yolo): permit only the config work needed for speech.pronunciationFile, defaulting to .orbit/pronunciation.json; keep an aristotle provider/model key and the other frozen files out of scope. Why: the later explicit pronunciation-through-config requirement establishes the real need that the earlier freeze lacked. Alternatives: hard-code project terms in Orbit (rejected: violates Keep Orbit general); add a general Aristotle config namespace now (rejected: no additional need is established).
