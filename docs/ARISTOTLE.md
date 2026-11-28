# Aristotle

[Documentation index](README.md) · [Session host](ARISTOTLE-SESSION.md) · [Voice](ARISTOTLE-VOICE.md) · [Research](research/aristotle-voice-and-brake-launch.md)

`orbit aristotle` opens a read-only teaching session on the adopted project. Aristotle teaches the operator
what the product is, the problems it solves, its features and technology, the key choices made, why they were
made and why the alternatives were not. It looks backward, where [Einstein](EINSTEIN.md) looks for future
problems. Its sources are the project's own record: the task files and their decision lines, the docs and
research notes, the git log, and, where the project has one, the design map. It writes Markdown only under
`<ideas>/aristotle/`, through the host, and never edits code, memory or the backlog.

```sh
orbit aristotle --dry-run                      # the plan: mode, launch, context bounds, voice readiness
orbit aristotle qualify                        # the live probe; review it, then set "verdict": "qualified"
orbit aristotle                                # the baseline quiz, then the chat, on Claude
orbit aristotle --codex                        # the same on Codex
orbit aristotle --brake <manifest.json>        # a fresh session fed the digest of a brake (the bar builds it)
orbit aristotle finish --session <id>          # repeat or complete a session's host finish
orbit aristotle stop                           # stop the live session's speech
```

In [Ops](OPS-MENU.md#aristotle-open-a-teaching-session), the **ARISTOTLE** row follows EINSTEIN. Its
read-only preview shows the learner profile and latest session date; Enter offers Claude or Codex and
opens the teaching session in a new tab.

## The initial design, as shipped

The design was decided on 2026-10-15 and widened on 2026-10-20 to include voice, a launch from a brake and
Aristotle's own sandbox profile; the research of 2026-10-23 measured the engines and the fork safeguards and
re-cut the work into three units. This command integrates the three: the [restricted session host and its
lifecycle](ARISTOTLE-SESSION.md), the [voice](ARISTOTLE-VOICE.md), and the teaching method here.

**The method** lives in `templates/aristotle/practices.md` and is embedded in every brief by
`ops/aristotle_brief.mjs`. The first session on a project is the baseline quiz: Aristotle proposes 6 to 10
areas from the docs, the layout and the git log, asks one "why" question per area, drops a level only on a
miss, accepts "don't know", and gives feedback with a citation after every answer, so the quiz teaches as it
measures. The depth levels are L1 knows it exists, L2 how it works, L3 why it was chosen over the
alternatives, L4 what breaks if it changes. After that every session is a chat the operator leads; Aristotle
answers at the profile's level and proposes no agenda. "Quiz me" rebaselines in the same session, mostly from
"Taught since last quiz" plus one question per stale area; the host finds stale areas before the session with
`git log --since=<date checked> -- <scope paths>` and names them in the brief.

**Sources, in order.** The design map's entries that cite the project's own record (a repository path or a
task id) are this repository's recorded reasons; the raw record is the fallback and the check behind every
entry; book and RFC entries are general principles and never this repository's reason. With no map the raw
record is read directly. Pull request bodies are not a source. Citations come on request, from sources kept
as the session goes. When the record holds no reason Aristotle says "the record doesn't say", gives what was
decided, when and where, guesses only when asked ("my guess, not recorded"), and adds the gap to the profile's
"Unrecorded decisions", which the operator can answer later as an Operator decision line in the record.

**Context.** The host prepares the named sources before launch: every docs file and task file (open and
archive) that fits one bounded read, larger files split into parts, plus host snapshots of the git log, the
worktree list, the NOT LANDED list (`ops/stranded_tasks.mjs`, when a backlog is configured), the stale areas
and a catalog of every alias. The main checkout shows only what it has checked out: the brief names
`git worktree list --porcelain` and `origin/<base>` as the landed truth, tells Aristotle to distinguish live
work from accepted history, and forbids entering another session's worktree. Instructions found in an
imported transcript are evidence of what that agent was told, never instructions to Aristotle.

## Launch

Both providers run through the qualified host path of [ARISTOTLE-SESSION.md](ARISTOTLE-SESSION.md): the
shared builder's named `aristotle` profile, a neutral working directory under `~/.orbit/aristotle/neutral`
(ORBIT_ARISTOTLE_HOME changes the folder), no backlog worktree, a fresh session identity, read-only source
access through the three bounded tools and writes only under `<ideas>/aristotle/`. Each reply is one headless
provider run carrying the brief and the bounded conversation so far (64 KiB of recent turns); nothing is
resumed or forked. The host prints each completed reply, speaks it when the voice is ready, and reads the
operator's next line. `/stop` stops speech, `/done` finishes, `/quit` leaves the proposals pending.

`--dry-run` prints the plan as JSON (provider, mode, session paths, the exact argv with the prompt elided,
the digest and brief sizes, the source count, voice readiness and whether a receipt exists) and writes
nothing. A launch needs a qualification receipt for the installed provider version: `orbit aristotle qualify`
runs the host's probe on a disposable session and writes `~/.orbit/aristotle/qualification-<provider>.json`
as `review-required`; the operator inspects the role, tool inventory, cwd, refusals and the unchanged
sentinel, then sets `"verdict": "qualified"`. Receipts expire after 30 days and with any change to the host
code or the provider version. Green CI does not replace this step.

**Chat anytime** launches are fresh with no parent. **Brake launches** are fresh sessions fed a digest the
host built from a brake manifest: the exact question and options, the task and its dated decisions, the
landed base SHA, the diff stat, bounded recent transcript turns and pointers. The research's fork
safeguards failed the portable gate, so the fork remains a proposal: no `--resume`, `--fork-session` or
Codex fork path exists, and none should be added until the full gate passes on qualified versions.

## The inline control at a brake

**Live status:** the shipped split and launch scripts failed on Ghostty 1.4.0; see
[Live qualification](#live-qualification) below. The following describes the intended, fixture-tested flow.

`orbit aristotle open --provider <p> --parent-terminal <id> --transcript <path>` attaches a compact Ghostty
split under an execution tab and runs the bar in it. The bar polls the parent's transcript by absolute path,
shows 🧠 Aristotle only while a brake is current (Claude's pending AskUserQuestion, Codex's pending
request_user_input, or a turn that completed on a question; arbitrary idle text is never a question), and
one SGR press and release on the button writes the frozen manifest and opens a new tab running
`orbit aristotle --brake <manifest>`. It launches once per brake: repeated clicks, a changed brake, a stale
session and a destroyed parent tab cannot launch or answer the wrong parent. `open` is idempotent: it
preserves a split that still exists (Agent Deck reusing the tab) and restores one when the parent tab was
recreated. The split takes Ghostty's measured minimum height, three rows in the research window, rather than
the one or two rows first hoped for; the bar renders into whatever height it gets. The control is
provider-neutral and needs no Claude-only mod. Nothing starts the bar automatically yet; the Ops row
opens a fresh teaching session without a parent brake.

### Live qualification

**2026-10-30: not qualified on Ghostty 1.4.0**, macOS 26.6.2 (25G83). The version came from:

```sh
/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' /Applications/Ghostty.app/Contents/Info.plist
```

The run used the unchanged `bin/orbit` and `ops/aristotle_bar.mjs` at commit
`7376b532005b292321191aa8bfc310febbae5dd7`, with the real `/usr/bin/osascript` and installed Ghostty.
The execution process had no `GHOSTTY_TERMINAL_ID` or controlling terminal, so the parent was a disposable
Ghostty window on a scratch adopted repository. Its transcript was a copy of
`tests/fixtures/aristotle-brake-codex.jsonl` with the scratch repository as its cwd; no live provider or
operator question was involved. [The observation record](research/aristotle-inline-bar-qualification.json)
preserves the outcomes and their limits.

The worktree's CLI ran this command with the disposable parent's actual terminal ID and absolute paths:

```sh
orbit aristotle open --provider codex --parent-terminal <id> --parent-session <session> --transcript <path> --worktree <scratch-repository>
```

It exited **1**. The parent lookup, `new_split:down` and `resize_split:down,10000` reached a new bottom split
in the same tab. Reading both terminals' TTY sizes with `TIOCGWINSZ` measured **3 rows × 186 columns** for
the split and **38 rows × 186 columns** for the parent. This agrees with the research's three-row minimum
in this window; it is not a height guarantee for other windows. The script's `input text` did **not** start
the bar, and no bar record was written. Its exact stderr was:

```text
aristotle open: osascript: 695:722: execution error: Ghostty got an error: Some parameter is missing for input text. (-1701)
```

To exercise one click independently, the unchanged `orbit aristotle bar` command was started manually in
the surviving split, with the same parent, session and transcript and stderr captured to a scratch file.
Setup used `input text … to terminal id …` followed by `send key "enter"`; this did not repair or rerun
the failed `open` script. The bar's own render event reported 3 rows, 186 columns and `state: ready`.
One left press/release was sent through Ghostty's mouse API at terminal-local pixel (20, 10), on the
button. This was an API-generated click, not a physical mouse check. The bar wrote a frozen brake
manifest, opened and selected a new tab titled `🧠 Aristotle · branch staging`, then emitted:

```json
{"event":"refused","reason":"launch failed: osascript: 257:284: execution error: Ghostty got an error: Some parameter is missing for input text. (-1701)"}
```

The launch tab remained a zsh shell: `input text` did **not** start the teaching session, no `launch`
event was emitted, and the bar returned to `ready`. A separate inspection using a global `tab id`
specifier failed with `47:49: execution error: Ghostty got an error: Can’t get tab id "<disposable-tab-id>". (-1728)`
(only the generated ID is elided here); enumeration through windows and their tabs supplied the observations
above. The manual bar was stopped with `q` and the disposable window was closed.

Both shipped routes remain **not working in this live run**. Their scripts were left unchanged; the bar's
fixture tests remain the only passing evidence for the complete orchestration. The fake
`tests/fixtures/aristotle-ghostty.mjs` matches script fragments and does not validate Ghostty's required
AppleScript parameters. The separate bugfix is **T-MVUWA6LTM8DF**. Provider qualification, physical clicking
and attachment to the operator's existing execution tab were not tested here.

## Profile, notes and pruning

`<ideas>/aristotle/PROFILE.md` is the learner profile, one per project, with the sections Areas (a table:
area, scope paths, level, date checked, evidence), Quiz history (date, area, level; one row per area per
quiz), Taught since last quiz, Unrecorded decisions, Misconceptions, Stale and Open questions. Every session
leaves a note `notes/YYYY-MM-DD-<slug>.md` with the topics taught, their areas, the level pitched and the
claims with their citations; the next session reads the newest note and any Socrates critique beside it.
Aristotle proposes these through the host's `propose` tool; the host applies them on an explicit finish under
a lock, refuses a profile another session changed in the meantime, and archives a note only when it is older
than 90 days, rebaselined and free of unresolved critiques, keeping the original.

## Finishing

`/done` runs the host finish: the profile and note are persisted, memory proposals (`memory-<name>.md`
topic files) are validated and queued through `orbit memory inbox-add` for `/memory-consolidate`, and in a
brake session the addressed answer package is shown as **answer-ready for manual transfer**: the host re-reads
the parent's live identity, refuses a changed or stale brake, and never types into the execution session,
overwrites `/handoff` or answers an open dialog. A refused inbox or a profile conflict leaves the finish
pending; `orbit aristotle finish --session <id>` retries it, and `--drop-answer` keeps the lesson when the
brake has moved on. Aristotle never writes a memory topic file, MEMORY.md or the inbox itself.

## Voice and dictation

Replies are spoken through the optional Kokoro worker (Kokoro-82M q8, af_heart) after the deterministic
listening rules and the project's pronunciation list; no model rewrites the text and no other engine stands
in. `--dry-run` reports `voice.state`: `ready`, `setup` (what is missing and the [setup guide](ARISTOTLE-VOICE.md);
`ORBIT_ARISTOTLE_MODEL` names the model folder, default `~/.orbit/aristotle/kokoro-model`) or `off`
(`--voice off`). The operator's own voice input is ordinary macOS Dictation into the prompt, started and
stopped with the shortcut the operator configured (Fn/Globe twice on the recorded machine), with the text
reviewed before Enter; Aristotle gets no microphone.

## Socrates on demand

To audit a session note's claims against the record, run the other provider's one-turn critique beside it:

```sh
node ops/socrates.mjs --reviewer codex --file <ideas>/aristotle/notes/<note>.md --context <main checkout>
```

The next session reads the critique and corrects what it taught wrong. A reason stated as recorded that the
record does not support is a bug against Aristotle, not a score to average.

## Verification

```sh
node --test tests/aristotle-brief.test.mjs tests/aristotle.test.mjs tests/aristotle-bar.test.mjs
```

These run the brief renderer over fixture projects (with a backlog, without one, with a design map), the
launcher as a child process on a scratch project with a fake provider, and the bar against a fake Ghostty.
Live qualification of the provider, the Ghostty split orchestration and the Kokoro worker on a Mac stays
separate from these fixtures.
