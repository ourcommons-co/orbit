---
id: NF-MVFZLFHGDP7F
title: "Speak a tab's state change by its task name, with a Ghostty bell flash: needs your input, finished, merged"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-20-how-to-incorporate-text-to-speech-directly-into.md", session: dc805bd9-f1d3-43dd-b6ca-89f2f0e7a4e6 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A pure, exported spokenName({ branch, label }) in ops/tab_status.mjs (or a module it imports) gives a tab's speakable name. It is never a task code. A task branch `<type>-<12-char code>-<slug>` gives the slug's words with hyphens as spaces and no 24-character cut (`t-mveq1m3r4abc-resident-cleanup-fixture` gives `resident cleanup fixture`). A label set by AGENT_LABEL, such as a brainstorm topic, gives that label with any leading task code removed. The main checkout gives `main checkout`. Any other branch gives its words after the first `/`, with dates and digit runs of 4 or more removed. tests/tab-speech.test.mjs covers each case, plus a code-only branch, which falls back to the tool name."
    check:
      command: node --test tests/tab-speech.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A pure, exported cueFor({ previous, next, seenWorking, name }) returns the sentence to speak, or null. waiting, or idle after the agent was seen working, gives `<name> needs your input`. exited with code 0 gives `<name> has finished`. failed gives `<name> has failed`. merged gives `<name> has been merged`. interrupted, the first state seen after launch, and a repeat of the previous state each give null. tests/tab-speech.test.mjs has one test per rule."
    check:
      command: node --test tests/tab-speech.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The real watcher (`tab_status.mjs watch`), run over fixture session records the way tests/ops-ui.test.mjs already drives it, speaks each cue through the program `OPS_TAB_SPEAKER` names (default `say`; the test points it at a fake that logs its argv and its start and end times). On every cue, spoken or not, it writes one BEL (0x07) to the tab's terminal device, the agent shell's tty, which a test override points at a file. It sends no keystrokes or Ghostty `input text`. The test also proves four more behaviours. (a) `OPS_TAB_SPEAK=off` suppresses speech but keeps the bell. (b) `OPS_TAB_VOICE=<voice>` passes `-v <voice>`. (c) Two watchers that cue at the same moment produce non-overlapping speaker intervals, through a lock shared across processes under the Orbit state folder. (d) With the speaker program missing, the watcher keeps running, rings the bell and writes no error to the tab."
    check:
      command: node --test tests/tab-speech.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "When the tab is the focused terminal of Ghostty's front window, the watcher rings the bell but does not speak. The watcher reads focus as it already does (`focused terminal of selected tab of front window`, through osascript). The test stubs that lookup, so it never calls osascript."
    check:
      command: node --test tests/tab-speech.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Merged cue for a tab that is not a mint tab. Once its agent is done, idle or exited, and its branch has an open pull request, the watcher keeps watching. It asks `gh` for that pull request's state at most once per `OPS_TAB_LANDING_MS`, the interval the mint-landing watch already uses. When the state turns MERGED it cues `<name> has been merged` once, then exits. It stops without a cue when the pull request closes unmerged, when the tab's shell exits, or when a new agent starts in the tab. Mint tabs keep their existing not-landed behaviour unchanged. The test puts a fake `gh` on PATH that answers OPEN, then MERGED, and asserts one merged cue and the number of `gh` calls."
    check:
      command: "node --test tests/tab-speech.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "ghostty/config.ghostty sets `bell-features = attention,title,border`, with a comment saying the tab watcher rings the bell on a cue. It does not enable `system` or `audio`, so the bell makes no sound of its own and the spoken cue is the only audio."
    check:
      command: "grep -qx 'bell-features = attention,title,border' ghostty/config.ghostty && ! grep -qE '^bell-features.*(system|audio)' ghostty/config.ghostty"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Live tab status section has a 'Spoken cues' part. It gives the four sentences and when each fires, how the name is derived, the bell and the Ghostty `bell-features` line, the focused-tab rule, the merged watch and its `gh` interval, and `OPS_TAB_SPEAK`, `OPS_TAB_VOICE` and `OPS_TAB_SPEAKER`. It also says how to install a better macOS voice: System Settings › Accessibility › Spoken Content › Manage Voices, then `say -v '?'` to check, because `say` falls back silently to the default voice. Its 'Behaviour the tests pin' list names tests/tab-speech.test.mjs, and the file table's tab_status.mjs row mentions cues."
    check:
      command: "grep -q 'Spoken cues' docs/OPS-MENU.md && grep -q 'OPS_TAB_SPEAK' docs/OPS-MENU.md && grep -q 'tab-speech.test.mjs' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: The whole suite passes, with zsh -n on any changed zsh file and shellcheck on any changed sh or bash file.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-features-0-1, unit: 6, model: "claude-opus-5-5[1m]", harness: claude, reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)", pr: 683, cost_usd: 7.61, cycle_minutes: 37, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

When a Claude or Codex tab needs the operator, or finishes, Orbit says which one aloud by its task's words, and it
flashes that tab. The operator runs many tabs at once and is often looking elsewhere. Today the tab title glyph (✋, ✅)
only helps once they look. The tab watcher (`ops/tab_status.mjs`) already detects every state change per tab, for
both tools, so this adds a voice and a bell to the change it already sees. It is agent-agnostic: a new agent that gets
tab status gets cues.

Facts, verified on 2026-10-20 (the idea note in origin has the detail and sources):
- `_branch_label` in ops/agents.zsh cuts the slug to 24 characters for the title. The spoken name needs the full slug.
- The watcher already keeps watching a mint tab after exit until its task lands (`mintLanding` / `mintPr`,
  ops/stranded_tasks.mjs). For every other tab it stops at done or failed.
- Ghostty's `bell-features` (since 1.2.0) gives `attention` (dock bounce), `title` (a bell emoji in the tab title
  until refocus) and `border` (macOS since 1.2.1), all reacting to a BEL in that surface
  (https://ghostty.org/docs/config/reference). ghostty/config.ghostty sets none today.
- In a seedling sandbox `say -o` exits 0 but writes an empty file, because the speech service is blocked. Tests must
  therefore use the `OPS_TAB_SPEAKER` fake, never real audio.
- `say` falls back silently to the default voice when the named one is missing
  (https://playbooks.com/skills/openclaw/skills/macos-local-voice).

Out of scope: reading long text aloud. The operator moved that into Aristotle (NF-MV8RZEJAF8X2, RS-MVFZNDSK9SZE). A
pronunciation list is out too: it belongs to Aristotle's voice.

Operator decision (2026-10-20): status cues as played back:
  - **Triggers:** speak when a tab moves to "needs you" (permission prompt, question, or turn ended waiting on the
    operator) or to finished (exit or failure).
  - **Name:** a speakable name from the full branch slug, never the task code; a brainstorm tab speaks its topic.
  - **Merge:** "completed" and "merged" are two cues, the second when the branch's pull request lands.
  - **Flash:** a terminal bell to that tab, with Ghostty `bell-features = attention,title,border`.
  - **Engine:** macOS `say`, with cues from several tabs queued rather than overlapping.
  Why: the operator works across many tabs, and the watcher already sees these state changes. Considered: reading
  the task code (rejected: unintelligible); one combined "completed and merged" cue (rejected: in yolo the two
  moments can be minutes apart).

Operator decision (2026-10-20): agent-agnostic, at the Ops level. More agents are coming to Orbit, so speech must
  not be built into one agent's UI. Considered: a Claude Code mod button inside the question dialog (the best Claude
  experience, but Claude-only, with no Codex equivalent). Its place, as one trigger among others or not at all, is
  open.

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

Agent decision (2026-10-20, yolo; the operator left the call to the agent): split the idea along its real seams: (A) status cues stay their own Ops-level item in `ops/tab_status.mjs` (this task), serving every agent tab with no Aristotle dependency; (B) the Aristotle items were, the same day, folded by the operator into Aristotle's own design (NF-MV8RZEJAF8X2, RS-MVFZNDSK9SZE). Why: cues need nothing more than `say`, and tying them to an unbuilt Aristotle would hold up the cheap part for no reason. Alternatives: fold the cues into Aristotle (rejected: strands a cheap, agent-agnostic feature behind an unbuilt one); a single TTS task spanning both (rejected: mixes an Ops watcher change with a sandboxed teaching session and two kind templates).

Agent decision (2026-10-20, yolo): status-cue implementation choices: waiting, or idle after the agent was seen working, says "<name> needs your input"; exited 0 says "<name> has finished"; failed says "<name> has failed"; the branch's pull request merged says "<name> has been merged"; no cue on interrupted (the operator caused it), on the first state seen at start, or on a repeated state; the bell is a BEL written to the tab's own terminal device (the agent shell's tty), never typed as input; no speech when the tab is the focused terminal of Ghostty's front window (the bell still rings); `OPS_TAB_SPEAK=off` silences speech only, `OPS_TAB_VOICE` picks a `say` voice, `OPS_TAB_SPEAKER` names the program so tests use a fake; cues from several watchers never overlap (a lock shared across processes); with no speaker (Linux, or `say` missing) the bell only, with no error; no pronunciation list for cues (that belongs to Aristotle's voice). Why: the cheapest version that does what the operator described, testable without sound. Alternatives: a config key for the on/off switch (rejected: an env var matches the watcher's existing `OPS_TAB_*` knobs and needs no config schema change); Ghostty `input text` for the bell (rejected: it types into the agent's input instead of ringing the terminal); speaking even when the operator is looking at the tab (rejected: redundant noise at the moment they are already reading).

Note for the pull request: whether each merged-watch `gh` call, at most one per tab per `OPS_TAB_LANDING_MS`, is
acceptable across many tabs on one GitHub API pool (AGENTS.md, Making a change, step 5), or whether one shared poller
should serve every tab.

Agent decision (2026-10-25, yolo): the merged watch asks `gh` only for a tab whose branch has an upstream (`@{u}`). It asks once at idle or exit, then at most every `OPS_TAB_LANDING_MS` while the pull request is open: one call per tab, with no shared poller. Why: only a pushed branch can have a pull request, so unpushed and main-checkout tabs never spend the GitHub pool; one 30-second call per open-PR tab is the cost the mint watch already pays. Alternatives: a shared poller serving every tab (rejected: a new long-lived process and cache, for a few calls a minute); asking gh for every finished tab (rejected: it spends the pool on tabs that cannot have a pull request, and breaks the pinned rule that a plain tab never asks gh).
Agent decision (2026-10-25, yolo): cues queue per watcher and run outside the poll loop. The speech lock is a folder, `tab-speech.lock`, under `$ORBIT_STATE_DIR`, else `~/.cache/orbit` (machine-wide, like LOAD's slot), and it is taken over when its holder has died or after 60 s. Why: a tab waiting its turn to speak keeps retitling, and tabs of different projects still never talk over each other. Alternatives: a per-project lock under `<main>/.orbit` (rejected: two projects' tabs would talk over each other); the synchronous state lock (rejected: it blocks the watcher and gives up after one second).
