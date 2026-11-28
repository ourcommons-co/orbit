---
id: NF-MWLRX3HQYQ5Z
title: "Assess an always-on home Orbit server with a local model: feasibility and its tests, then Orbit's design changes, then hardware near AUD 1,000"
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/home-server.md exists with the sections Question and decisions, Feasibility, Feasibility tests, Probes run, Orbit design, Hardware, Remote access, Sources and Repository claim checks, in that order of argument (feasibility, then design, then hardware); its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/home-server.md; test -f $f && for s in 'Question and decisions' 'Feasibility' 'Feasibility tests' 'Probes run' 'Orbit design' 'Hardware' 'Remote access' 'Sources' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Review item: Feasibility walks each Orbit surface an always-on headless server touches and marks each works, needs change or blocked, citing the file it read: where sessions run and how a laptop attaches (ssh with tmux and the Ops menu, Claude Code's own remote sessions); staying awake with no screen or lid (ops/keep_awake.mjs is macOS-only today); the installed copy and orbit update on a box nobody sits at (install.sh, plugin/lib/installed.mjs); worktree holds when sessions start from two machines (ops/agent_holds.mjs); signing claude, codex and gh in on a headless box; memory headroom with a model loaded beside agent sessions (ops/load.mjs, chain/headroom.mjs); and the local-model door (chain/codex-agent.mjs passes engine.model_provider; Codex speaks only the Responses wire API, so the note says which local servers serve it). The cited files still exist and codex-agent.mjs still passes model_provider. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; for s in ops/keep_awake.mjs install.sh plugin/lib/installed.mjs ops/agent_holds.mjs ops/load.mjs chain/headroom.mjs chain/codex-agent.mjs; do grep -q \"$s\" $f && test -f $s || exit 1; done && grep -qi 'tmux' $f && grep -qi 'responses' $f && grep -qi 'needs change' $f && grep -q 'model_provider' chain/codex-agent.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "Review item: Feasibility tests is a table with one row per test: what it proves, the command, the pass condition, and either 'run here' with its result or 'deferred to the hardware'. It has at least: Orbit and the Ops menu driven over ssh inside tmux; a session that survives the laptop disconnecting; the box staying awake with no display; a local model completing a tool-call round trip through the Codex door (the continuation that failed for Beam through OpenRouter, RS-MVU7LQEKURME); memory headroom with the model loaded and two or more agent sessions running; reaching the box from outside the home network; and recovery after a power cut. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; s=$(sed -n '/^## Feasibility tests/,/^## /p' $f) && test \"$(printf '%s\\n' \"$s\" | grep -c '^|')\" -ge 9 && printf '%s\\n' \"$s\" | grep -q 'RS-MVU7LQEKURME' && printf '%s\\n' \"$s\" | grep -qi 'deferred to the hardware' && printf '%s\\n' \"$s\" | grep -qi 'run here' && printf '%s\\n' \"$s\" | grep -qi 'power'"
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "Review item: Probes run records the local probes the operator allowed, run on this 16 GB laptop: the model server and its version (Ollama, MLX-LM or llama.cpp, installed through Homebrew), the model id and its size (8B parameters or fewer, about 5 GB or less), that it was bound to 127.0.0.1, the codex-cli version and the provider block (no key in it), whether codex exec --json with -c model_provider completed a tool call, measured tokens per second and peak memory, Orbit run headless over ssh to localhost inside tmux under a temporary HOME, and the clean-up commands that removed the server and model afterwards with their output. A probe that could not run says why. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; s=$(sed -n '/^## Probes run/,/^## /p' $f) && printf '%s\\n' \"$s\" | grep -q '127.0.0.1' && printf '%s\\n' \"$s\" | grep -qi 'codex-cli' && printf '%s\\n' \"$s\" | grep -qiE 'tokens/s|tok/s|tokens per second' && printf '%s\\n' \"$s\" | grep -qi 'peak memory' && printf '%s\\n' \"$s\" | grep -qi 'clean-up'"
      expected_exit: 0
  - id: AC5
    covers: docs-accurate
    text: "Review item: Orbit design is marked **proposed**. For every surface Feasibility marks needs change, it names the files to change, the interface (config key, command or flag) and the test that would prove it, and each piece of build work is minted as its own backlog task in this pull request and named by id in that section; none of it is implemented here. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; s=$(sed -n '/^## Orbit design/,/^## /p' $f) && printf '%s\\n' \"$s\" | grep -q '\\*\\*proposed\\*\\*' && ids=$(printf '%s\\n' \"$s\" | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | grep -v NF-MWLRX3HQYQ5Z | sort -u) && test -n \"$ids\" && for i in $ids; do test -f \"backlog/$(echo $i | tr 'A-Z' 'a-z').md\" || exit 1; done"
      expected_exit: 0
  - id: AC6
    covers: docs-accurate
    text: "Review item: Hardware compares at least: repurposing the second 16 GB M1 Pro laptop (lid closed, always on charge, battery wear, the 16 GB ceiling); a Mac mini at its memory tiers; a used Mac Studio or other used Apple silicon; and a Linux box (a unified-memory mini PC or one with a used GPU). Each row has a dated AUD price with its source, memory, the largest models that fit with weights plus context cache plus OS and Orbit headroom computed, tokens per second measured or cited, idle power and AUD per year of electricity. It says plainly whether AUD 1,000 is enough, what the next tier costs and what it buys, and why full DeepSeek does not fit any of them. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; s=$(sed -n '/^## Hardware/,/^## /p' $f) && for w in 'AUD' 'M1 Pro' 'Mac mini' 'Mac Studio' 'Linux' 'DeepSeek' 'idle'; do printf '%s\\n' \"$s\" | grep -qi \"$w\" || exit 1; done && printf '%s\\n' \"$s\" | grep -qiE 'tokens/s|tok/s|tokens per second' && printf '%s\\n' \"$s\" | grep -qE 'AUD ?1,?000'"
      expected_exit: 0
  - id: AC7
    covers: docs-accurate
    text: "Review item: Remote access covers LAN at home and reaching the box while travelling, compares Tailscale, self-hosted WireGuard and a tunnel or exposed ssh port on security, setup and cost, recommends one with no public port open by default, and says how the box comes back on its own after a power cut or update. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; s=$(sed -n '/^## Remote access/,/^## /p' $f) && printf '%s\\n' \"$s\" | grep -qi 'tailscale' && printf '%s\\n' \"$s\" | grep -qi 'wireguard' && printf '%s\\n' \"$s\" | grep -qi 'LAN' && printf '%s\\n' \"$s\" | grep -qi 'power'"
      expected_exit: 0
  - id: AC8
    covers: docs-accurate
    text: "Review item: the note rests on online research. Every statement is marked observed (a repository path, a probe run here, or a page read and cited by URL with its date), inferred or proposed. Sources ranks vendor docs, published benchmarks and any paper or textbook found above community reports (forums such as r/LocalLLaMA, blog posts), labels community reports as such, and records the design-map search (orbit design-map search --map all --hybrid --rerank) with what it returned, or that it returned nothing relevant. At least 15 distinct URLs are cited. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/home-server.md; grep -qi 'observed' $f && grep -qi 'inferred' $f && grep -qi 'community' $f && grep -qi 'design-map search' $f && test \"$(grep -oE 'https?://[^ )>]+' $f | sort -u | wc -l)\" -ge 15"
      expected_exit: 0
  - id: AC9
    covers: docs-accurate
    text: "The branch changes research docs and backlog files only: no code, test, template, schema or config. The build work the design proposes is minted as backlog rows, not done here."
    check:
      command: "test -f docs/research/home-server.md && git fetch -q origin main && ! git diff --name-only origin/main...HEAD | grep -qvE '^(docs/research/|backlog/)'"
      expected_exit: 0
  - id: AC10
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific, no person or home folder in the note) and tests/operator-docs.test.mjs included; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/model-intake-harnesses.md }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/research/ghostty-fork-decision.md }
    - { kind: path, ref: ops/keep_awake.mjs }
    - { kind: path, ref: install.sh }
    - { kind: path, ref: ops/agent_holds.mjs }
    - { kind: path, ref: chain/codex-agent.mjs }
  outputs:
    - { kind: doc, ref: docs/research/home-server.md, ac: [AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9] }
  effects:
    writes: [docs/research/home-server.md, "backlog/*.md"]
  capabilities:
    required: [design-map]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added, one check fixed, and the points raised to 8: nine
criteria, probes and the minting of build tasks.

Every file AC2 names exists, and the keep-awake code is still macOS-only. Two things have appeared since this was
written and belong among its inputs: the Morse host, which is what an always-on machine would run
(docs/MORSE.md), and the phone channel for Morse questions (NF-MWU26X3R2TV3, NF-MWU26XEE22IT, both open). The
Ghostty fork decision already weighs reaching the Mac from away, Tailscale included.

AC9 passed with nothing done: with no changes on the branch, its "nothing outside these folders" test is
vacuously true. It now also requires the note to exist. Eight of the other nine fail today on the missing file.
AC9 also forbids a line in docs/README.md, and no criterion asks for one: this note is not indexed there. AC3 to
AC8 are keyword greps inside sections, which placeholder rows would satisfy; their substance is reviewed in the
pull request.

**Probes need this machine, and some need the operator.** `tmux` and the local model servers are not installed
here, and nothing listens for SSH on the loopback address, so the "ssh to localhost inside tmux" probe needs remote
login switched on, which the operator's "no network or router changes" does not clearly cover. AC4 lets the note
record that a probe could not run and why: do that, and do not change system settings. The hardware choice and any
purchase are the operator's. It reads install.sh, which is on a severity list, but writes only the note and
backlog files: `consequence: low`. Complex: it spans sessions, the installer, holds, load and the Codex door, and
includes a design.

The operator wants a cheap, always-on box at home with no screen that runs Orbit and a local model, with at least
the memory of the current laptop (a 16 GB M1 Pro). Both of the operator's laptops connect to it: over the home LAN,
and somehow while travelling. Cloud agents (Claude, Codex) keep calling their vendors; "local" means the operator's
own machine, data and always-on home base, plus a local model for the roles it can handle. The operator's
instinct was about AUD 1,000, and asks whether that undershoots.

The order of the work is the operator's: **feasibility, then design, then hardware**. Hardware is moot if Orbit
cannot work this way, so first establish what in Orbit works on a headless always-on host, what needs to change and
what is blocked, and write the tests that would prove it; then design the Orbit changes; then choose hardware.
Write it all in `docs/research/home-server.md`. Nothing is bought, no router or network setting is changed, no paid
API is called and no Orbit code changes: build work the design needs is minted as backlog tasks in the same pull
request.

Online research is expected to carry most of this. Self-hosted setups are often written up by hobbyists
(r/LocalLLaMA and similar forums, blog posts): use them, label them as community reports, and weigh them below
vendor docs, published benchmarks and any paper or textbook on home or edge LLM serving. Also search the design map
(`orbit design-map search --map all --hybrid --rerank <terms>`) and record what it returned, even if nothing.

Start from what Orbit already has, so the note does not rediscover it:

- docs/research/model-intake-harnesses.md (RS-MVHOIHN9S1WO): an open-weight model gets in through the Codex
  harness's custom provider door, and Codex speaks only the Responses wire API. EN-MVHRENGU7JFE built the door:
  chain/codex-agent.mjs passes a plan's `engine.model_provider` as `-c model_provider="<id>"`.
- docs/research/socrates-open-weight.md (RS-MV3HHV8ZFTH5): the local servers (Ollama, llama.cpp, MLX-LM, vLLM), the
  4-bit weight sizes (DeepSeek 284B is about 142 GB of weights alone) and the inference that a busy 16 GB machine
  fits only a small quantised model.
- CH-MVHREO6SD9QN is BLOCKED because OpenRouter rejects the tool-result continuation Codex sends for Beam
  (RS-MVU7LQEKURME). The same round trip against a local server is a feasibility test here; whether a local endpoint
  could unblock that trial is worth a line.
- NF-MVPWU8SQ5NVB served the live design map on a second machine: reuse what it learned about a second host.
- NF-MVUDMJGZH1XQ added keep-awake from Ops (ops/keep_awake.mjs), macOS only.
- docs/ROUTER.md and docs/GATES.md: where a local model could sit as a route tier or a gate backend.
- The prior decision that a shared cloud instance as Orbit's state layer is off the cards
  (docs/research/model-intake-harnesses.md). A home box the operator owns is a different thing; the note says how
  it stays inside that decision (the rails stay project-owned in the repo and machine-owned under HOME).

Local probes (operator decision below): on this laptop, install one model server through Homebrew, pull one model
of 8B parameters or fewer (about 5 GB or less), bind it to 127.0.0.1, point a temporary-HOME Codex config at it and
try one `codex exec --json` tool call; measure tokens per second and peak memory; drive Orbit over `ssh localhost`
inside tmux under a temporary HOME; then remove the server and the model and record the commands. Before each
probe run `orbit load check`. No Tailscale install or account, no paid endpoint, no purchase.

Operator decision (2026-11-18): the task is feasibility first (including the tests that would show whether Orbit
can work on such a setup), then prospective design of the Orbit code changes, then hardware; the design is part of
this task, the build is minted as follow-on tasks.
Operator decision (2026-11-18): the server runs Orbit sessions and hosts a local model; Claude and Codex agents keep
calling their cloud APIs.
Operator decision (2026-11-18): budget instinct about AUD 1,000, open to being told it undershoots; compare
repurposing the second laptop, also a 16 GB M1 Pro, against a headless box.
Operator decision (2026-11-18): small local probes are allowed: one Homebrew model server and one model of 8B or
fewer (about 5 GB or less), loopback only, temporary HOMEs, removed afterwards; no paid APIs, purchases, network or
router changes, and no Tailscale account.
Operator decision (2026-11-18): online research leads, community reports included and labelled; the design map and
any papers or textbooks are used where they bear.

AC9 passes before any work: it is a scope guard (only research docs and backlog files may change), so passing early
is expected. The other checks fail until the note exists.
