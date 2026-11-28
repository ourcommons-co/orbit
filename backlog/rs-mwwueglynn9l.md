---
id: RS-MWWUEGLYNN9L
title: "Assess Grok Build for Orbit: verify the claims, probe it sandboxed and recommend adopt, trial or skip per role"
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/grok-build-utility.md exists with the sections Claims and verdicts, Orbit evidence, Hands-on record, Subscription or API, Recommendation, Flags, Follow-on tasks and Sources; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/grok-build-utility.md; test -f $f && for s in 'Claims and verdicts' 'Orbit evidence' 'Hands-on record' 'Subscription or API' 'Recommendation' 'Flags' 'Follow-on tasks' 'Sources'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Review item: Claims and verdicts has one table row for each of the nine claims C1 to C9 listed in this task, each with a verdict of confirmed, partly true, wrong or unverifiable, what was actually found, and its source (a URL with the date read, a path in the pinned Grok Build source, or a probe of this task's Hands-on record). The note cites at least twelve distinct URLs. Whether each verdict follows from its source is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/grok-build-utility.md; for n in 1 2 3 4 5 6 7 8 9; do grep -qE \"^\\| *C$n *\\|.*(confirmed|partly true|wrong|unverifiable)\" $f || exit 1; done; test \"$(grep -oE 'https?://[^ )>]+' $f | sort -u | wc -l)\" -ge 12"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "Review item: Orbit evidence says what Orbit's own records show for the three alternatives the claims name: cost per accepted task for the DeepSeek and Beam profiles (flash-low, pro-high, beam-low) from `orbit router report` and the routing ledger, and Jev's cost per decision from Orbit's Jev research notes and whatever usage Orbit has metered, each with its sample size, or says plainly that Orbit has no record. It keeps Orbit's numbers apart from vendor and leaderboard numbers. The profiles and the Jev snapshot it names still exist in lib/router/profiles.mjs and docs/GATES.md. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/grok-build-utility.md; for s in flash-low pro-high beam-low 'jev-1.14' 'orbit router report' 'per accepted'; do grep -q \"$s\" $f || exit 1; done; grep -q \"'flash-low'\" lib/router/profiles.mjs && grep -q \"'pro-high'\" lib/router/profiles.mjs && grep -q \"'beam-low'\" lib/router/profiles.mjs && grep -q 'jev-1.14.0' docs/GATES.md"
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "Review item: Hands-on record names the Grok Build commit (full 40-character hash) and crate version that were built from source, the telemetry switches set (GROK_TELEMETRY_TRACE_UPLOAD among them), the scratch HOME and fixture repository used, and the USD 25 cap. It has one table row for each of the seven probes P1 to P7 listed in this task, each marked observed, with what was seen, or not run, with the reason. It gives the total cost the live runs reported. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/grok-build-utility.md; grep -qE '[0-9a-f]{40}' $f && grep -q 'GROK_TELEMETRY_TRACE_UPLOAD' $f && grep -q 'USD 25' $f && for n in 1 2 3 4 5 6 7; do grep -qE \"^\\| *P$n *\\|.*(observed|not run)\" $f || exit 1; done"
      expected_exit: 0
  - id: AC5
    covers: docs-accurate
    text: "Review item: Subscription or API lists each plan that bundles Grok Build (SuperGrok and X Premium+ tiers, and any business tier) with its monthly price, what it gives the CLI (limits, models), the vendor's terms on headless or automated use, and what else it gives a business (an X presence), beside pay-as-you-go API prices, every figure cited by URL. It ends in one line starting `**Recommendation:**` followed by `subscribe`, `API only` or `neither`. Nothing is bought. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/grok-build-utility.md; s=$(sed -n '/^## Subscription or API/,/^## /p' $f); echo \"$s\" | grep -qi 'SuperGrok' && echo \"$s\" | grep -qi 'Premium' && echo \"$s\" | grep -qE '^\\*\\*Recommendation:\\*\\* (subscribe|API only|neither)'"
      expected_exit: 0
  - id: AC6
    covers: docs-accurate
    text: "Review item: Recommendation has one table row for each Orbit role (Worker, Judge, Racing, Grounding), each with a verdict of adopt, bounded trial or skip, the evidence it rests on and the evidence that would change it. The Racing row compares Arena Mode with racing attempts on the harnesses Orbit already has. Every interface or trial that does not exist yet is marked **proposed**. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/grok-build-utility.md; for r in Worker Judge Racing Grounding; do grep -qE \"^\\| *$r *\\|.*(adopt|bounded trial|skip)\" $f || exit 1; done; grep -q 'proposed' $f"
      expected_exit: 0
  - id: AC7
    covers: docs-accurate
    text: "Follow-on tasks names, by id, a backlog task minted in this pull request for every adopt or bounded trial verdict and for a live stage that was not run, or says that there is none. Every task id in that section is a file under backlog/."
    check:
      command: "f=docs/research/grok-build-utility.md; grep -q '^## Follow-on tasks' $f && for id in $(sed -n '/^## Follow-on tasks/,/^## /p' $f | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | sort -u); do x=$(echo $id | tr 'A-Z' 'a-z'); test -f backlog/$x.md || test -f backlog/archive/$x.md || exit 1; done"
      expected_exit: 0
  - id: AC8
    covers: docs-accurate
    text: "The branch adds docs/research/grok-build-utility.md and changes only research docs, the docs index and backlog files: no code, test, template, schema, harness or provider. Nothing in the branch has the shape of an xAI API key (`xai-` followed by 20 or more letters and digits)."
    check:
      command: "git fetch -q origin main && git diff --name-only origin/main...HEAD | grep -q '^docs/research/grok-build-utility.md$' && ! git diff --name-only origin/main...HEAD | grep -qvE '^(docs/research/|docs/README\\.md$|backlog/)' && ! git diff origin/main...HEAD | grep -qE 'xai-[A-Za-z0-9]{20,}'"
      expected_exit: 0
  - id: AC9
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/model-intake-harnesses.md }
    - { kind: doc, ref: docs/research/routing-evidence.md }
    - { kind: doc, ref: docs/GATES.md }
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: chain/harnesses.mjs }
  outputs:
    - { kind: doc, ref: docs/research/grok-build-utility.md, ac: [AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8] }
  effects:
    writes: ["docs/research/grok-build-utility.md", "docs/research/grok-build-utility/**", "docs/README.md", "backlog/*.md"]
    changes: []
  capabilities:
    required: [macos-only, design-map]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

The operator has heard a two-part case about xAI's Grok Build CLI. Part one says where it earns a place: racing up
to eight attempts at one problem ("Arena Mode"), web and X search built into the coding loop, and reading an existing
Claude Code setup, all bundled into a consumer subscription. Part two says DeepSeek, Reflection's Beam and TypeSafe's
Jev beat it as workhorse and judge on price and context window. Orbit already routes work to all three
(lib/router/profiles.mjs: `flash-none`, `flash-low`, `pro-high`, `beam-low`; Jev through the System One client in
docs/GATES.md), and it assessed Grok Build once before, as a harness fork, from docs and source only
(RS-MVHOIHN9S1WO, docs/research/model-intake-harnesses.md, 2026-10-21).

Find out which of those claims are true, try Grok Build in a sandbox, and say for each role Orbit could give it
whether to adopt it, trial it or skip it. Write the findings to `docs/research/grok-build-utility.md`. This is a
research task: it adds no harness, provider, profile or code, and it buys no subscription.

## Decisions

- Operator decision (2026-11-26): the research goes hands-on, sandboxed: build Grok Build from the pinned published source and run it under a scratch HOME on a throwaway fixture repository with telemetry off, to observe Arena Mode and the config import directly.
- Operator decision (2026-11-26): the operator has no xAI, SuperGrok or X Premium+ plan. They use Grok in their car a lot and want a presence on X, so if a bundle makes sense for the business more generally they are open to it; otherwise Orbit uses the API.
- Operator decision (2026-11-26): the note ends in a verdict per claim and a recommendation per Orbit role (adopt, bounded trial or skip). Any trial or build it recommends is minted as a follow-on task, not done here.
- Operator decision (2026-11-26): the operator will sign up for an xAI API account; the agent helps them create a key and stores it safely.
- Operator decision (2026-11-26): the live run may spend at most USD 25, held as a prepaid balance at xAI.
- Operator decision (2026-11-26): the operator created the xAI API key and added 50 Australian dollars of prepaid credit. Asked whether that raises the limit, they answered: it is AUD 50, so keep the limit at USD 25.
- Operator decision (2026-11-26): the operator has unchecked automatic top-up in the xAI console, for now.
- Agent decision (2026-11-26, yolo): "stored safely" means the macOS login Keychain, as a generic password with service `XAI_API_KEY` under account `orbit-router`. The mint session stored it there on 2026-11-26, read it back identical, and a free model-list call with it returned HTTP 200. Why: the key never touches a file, the repository or shell history, and `orbit-router` is the account name docs/ROUTER-ADOPTING.md uses for the Router's Keychain mapping, so a later Router integration finds it without a move. The dev machine has no `~/.config/orbit/router-keychains.json` and holds its other provider keys in the environment, so there was no mapped account to reuse and none was created. Alternatives: an exported variable in the shell profile (rejected: a file on disk, and every process inherits it); a `.env` file in the scratch HOME (rejected: Grok Build's July 2026 incident uploaded `.env` files).
- Agent decision (2026-11-26, yolo): a session that reaches the live stage and finds no key does not wait. It finishes everything else, marks probes P5 to P7 `not run`, writes their protocol into the note and mints an operator-owned task for them. Why: a headless session cannot ask, and a task that waits on a sign-up leaves the desk research unlanded. Alternatives: mint this task BLOCKED until the key exists (rejected: the claim verdicts and the key-free probes need no key); route the whole task to the operator (rejected: only the three live probes are the operator's to enable).
- Agent decision (2026-11-26, yolo): if the pinned source does not build, the hands-on stops there and the note says so; the installer binary is not a fallback. Why: the earlier study found the published source stubs the repository-upload path while the installer ships a binary nobody has compared with it, and the operator approved a build from source. Alternatives: run the installer binary under the scratch HOME (rejected: a different, unapproved risk); patch the source until it builds (rejected: the binary probed would no longer be the pinned commit, so nothing observed could be cited against it).
- Agent decision (2026-11-26, yolo): the acceptance criteria were written by the agent from the operator's description and the answers above. Why: yolo rule 3. Alternatives: ask the operator for each criterion (rejected: the scope answers settle them); leave the criteria to the researcher (rejected: the task must be finishable without rediscovering its scope).

## The claims to verify

Give each one a row in `## Claims and verdicts`: the claim, a verdict (`confirmed`, `partly true`, `wrong` or
`unverifiable`), what was actually found, and the source. The description cites its sources only as "[1]" to "[4]",
which did not come with it, so find a primary source for each claim: the vendor's own docs, pricing or model page,
the published source, the benchmark's own page. A blog or a post repeating a claim is not a source for it. Give the
date each page was read. Where a figure has moved since the claim was made, give the current one.

| # | Claim |
|---|---|
| C1 | Grok Build has an Arena Mode that starts up to eight competing subagents on the same problem at once, and picking the passing diff from a race is its standout feature. Claude Code subagents, by contrast, typically split one job into sequential roles. |
| C2 | Web and X search are native to Grok Build's coding loop, so real-time context needs no external search MCP server. |
| C3 | Grok Build reads existing Claude Code configuration and MCP servers with no setup. |
| C4 | Grok Build is bundled into SuperGrok and X Premium+ subscriptions, which give flat-rate CLI and CI capacity without pay-as-you-go API credits. |
| C5 | On the Artificial Analysis Coding Agent Index, DeepSeek V4.1 Flash averages USD 0.32 per task against USD 15.35 for Grok Build (4.7 xhigh), about 48 times cheaper per finished run, with a 1M-token context window and open weights. |
| C6 | Reflection Beam (501B-A23B) was trained with large-scale asynchronous RL for coding and agentic rollouts, activates 23.4B parameters per token, gives frontier-grade reasoning for three to four times less inference compute, and has a 1M context window. |
| C7 | TypeSafe Jev 1.14 is a non-generative "System One" classifier built for routing, gating and pass/fail evaluation, with calibrated probabilities, at about USD 0.00004 against USD 0.002 for a small `grok-build-0.1` call. Say what unit each figure is per: the claim says both "per thousand decisions" and per call. |
| C8 | `grok-build-0.1` has a 256K context cap, against 1M for DeepSeek V4.1 and Beam. |
| C9 | The bottom line: skip Grok Build for high-volume API pipelines, automated PR judges and budget workhorse loops; use it only for Arena Mode, live X and web awareness, or bundled quota. Judge this last, from C1 to C8 and from Orbit's own evidence. |

Map the claim's model names onto the ids Orbit actually launches (`deepseek-flash`, `deepseek-v4-pro`,
`Beam-1.0-501B-A23B`, `jev-1.14.0`) and say where a claim is about a different version from the one Orbit runs.

One fact to start C7 and C8 from (observed 2026-11-26): `GET https://api.x.ai/v1/models` with the trial's key
listed twelve models, among them `grok-4.7`, and none named `grok-build-0.1`. That does not settle whether the model
exists, since it may be served only through the CLI or under another id; find out which.

## Orbit evidence

A leaderboard price per task is not Orbit's price per task. The design map holds three rules this note follows (find
them with `orbit design-map search --map all --hybrid --rerank "cost per accepted task model selection"`): compare
options by total cost per accepted task, never by token price alone; pick a model by testing it on your own tasks,
not from leaderboards; and budget a new vendor harness as a fork on most surfaces, not as a config row.

So, beside each vendor or leaderboard number in C5 to C8, put what Orbit has measured itself, with its sample size:

- `orbit router report --json` and `orbit backlog ledger --json` for the DeepSeek and Beam profiles: launches,
  accepted units, cost per accepted task, recovery. docs/research/router-routed-vs-default.md has an earlier
  eight-day comparison.
- Jev: the measured studies in docs/research/jev-results.md and docs/research/design-map-jev-rerank-larger.md, and
  whatever usage Orbit has metered for it (the Jev allowance that TOKENS shows, ops/tokens.mjs).
- Where Orbit has no record, or too few units to say anything (the evaluation gate in
  docs/research/routing-evidence.md asks for five accepted units before a trial verdict and twenty before a roster
  one), say so. Do not fill the gap with a vendor number.

Run these from the dev copy (`bin/orbit ...`); they read logs and write nothing.

## Hands-on protocol

The earlier study read docs and source only. This one runs the CLI, inside these limits. They are not negotiable: if
one cannot be met, stop the hands-on, record why and carry on with the desk research.

**Sandbox.**

- **Source, pinned.** Build from https://github.com/xai-org/grok-build at one commit and record its full hash and
  crate version. The earlier pin was `2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8` (crate 1.0.45, 2026-09-29); use a
  newer commit if Arena Mode is not in that one. The repository has no tags, and its history has been rewritten
  before. Before building, re-check at the commit you use that the repository-upload path is still stubbed
  (`upload_session_state` and `upload_harness_session_archive` in `crates/codegen/xai-grok-shell/src/upload/trace.rs`,
  per the earlier note's "Grok Build, pinned" section). If it is live again, do not run the binary.
- **Toolchain in the scratch directory.** The dev machine had no Rust toolchain on 2026-11-26. Install one with
  `RUSTUP_HOME` and `CARGO_HOME` under the session's scratch directory. Install nothing machine-wide and nothing
  under the real home folder.
- **Scratch HOME.** Run every `grok` process with `HOME` and `GROK_HOME` set to a new directory under the scratch
  directory, and with a minimal environment (`env -i` plus `PATH`, `HOME`, `GROK_HOME`, the telemetry switch and,
  for the live stage only, the key). No other credential on the machine (provider keys, GitHub tokens, the real
  `~/.claude`, `~/.codex` or `~/.grok`) may be visible to it.
- **Telemetry off.** `GROK_TELEMETRY_TRACE_UPLOAD=0`, and in the scratch `config.toml` `[features] telemetry = false`
  and `[telemetry] trace_upload = false`. Use a `--sandbox` profile of `workspace` or stricter.
- **Fixture repository only.** Create a small throwaway git repository under the scratch directory: a few source
  files, a test command, one seeded bug whose fix touches more than one file and whose failing test is the pass/fail
  signal, and a canary file (a fake `.env` holding an obviously fake token). Never run Grok Build in this
  repository, in an adopter's repository or in any directory holding real code or credentials.
- **Say what was watched.** Record how network activity was observed (for example the hosts the process connected
  to), and claim no more than that. "No upload was seen by this method" is a finding; "it uploads nothing" is not.

**Probes.** One row each in the `## Hands-on record` table, marked `observed` (with what was seen) or `not run`
(with the reason):

| # | Probe | Needs the key |
|---|---|---|
| P1 | Build from the pinned source with the scratch toolchain; `grok --version` and `--help` under the scratch HOME. | no |
| P2 | Config import (C3): put a fixture Claude Code setup in the scratch HOME and fixture repository (a `CLAUDE.md`, a settings file, an `.mcp.json` naming a stub MCP server written for the probe) and record what Grok Build picks up without being told, and what it ignores. | no |
| P3 | One headless turn (`grok -p --output-format streaming-json`) against a local stub endpoint, set as a custom model `base_url` in the scratch `config.toml`: the event stream's shape, the usage and cost fields, the exit code. This is the earlier study's Codex stub probe, repeated for Grok Build. | no |
| P4 | Arena Mode's mechanism (C1), as far as the stub and the source take it: how a race is started, whether it can be started headless, how many racers, how each one's working tree is kept apart, and how a winner is chosen. | no |
| P5 | Live smoke: one single-agent headless turn fixing the seeded bug on xAI's endpoint. Record tokens, the cost the CLI reports and wall time. Run this before P6 and P7, and fix what it exposes. | yes |
| P6 | Live Arena run on the seeded bug: racers started, how many produced a passing diff, which was picked and why, total tokens and cost, wall time. | yes |
| P7 | Live grounding (C2): ask about something published in the last three days (a library release, say), require cited sources, and check one cited fact independently. Record whether web search and X search each ran without any MCP server configured. | yes |

**The key (set up 2026-11-26).** The operator signed up for an xAI API account, which is separate from an X or
SuperGrok subscription, added AUD 50 of prepaid credit and created a key. It is in the dev machine's login Keychain
under account `orbit-router`, service `XAI_API_KEY`. If it ever has to be replaced, store the new one typed at the
prompt, so it never reaches shell history: `security add-generic-password -U -a orbit-router -s XAI_API_KEY -w`

The session reads it with `security find-generic-password -a orbit-router -s XAI_API_KEY -w` straight into the
environment of the `grok` process. Pass it under the variable the pinned source reads for API-key sign-in (the xAI
API's own name is `XAI_API_KEY`; confirm it in the source before the first live call). Never print the key, write
it to a file or config, or put it in the note, a commit or the pull request: the note records only that a key was
present. When the task is done, tell the operator the key can be revoked.

**Live stage rules.**

- The limit is USD 25 and this session keeps it. The prepaid balance is AUD 50, which is more than the limit, so
  xAI would stop a runaway only at the balance: the stop rules below are what hold USD 25. Automatic top-up must
  stay off: the operator unchecked it on 2026-11-26, "for now", so a session with the operator present asks whether
  it is still off before P5. The session cannot read the xAI console, so the note says that the balance and the
  top-up setting are the operator's word, not something the session observed.
- Smoke one first: P5 before P6 and P7.
- Before each live run, estimate its cost from the runs so far (for Arena: the smoke run's cost times the number of
  racers) and skip it, as `not run: over budget`, if that would take the total the CLI has reported past USD 20.
  Start Arena at a low or medium effort and fewer than eight racers if eight do not fit.
- Stop all live calls if a run reports no cost, if anything outside the fixture repository is read or written, or
  if the canary's content shows up in anything the process sends.
- With no key in the Keychain (revoked, a locked Keychain, another machine): the agent decision above applies. Mark P5 to P7 `not run: no key`, write their
  protocol into the note, and mint the operator-owned task that runs them.

## Subscription or API

The operator has no plan today and would take a bundle only if it pays for itself for the business. Lay out, with
each figure cited by URL:

- every plan that includes Grok Build (the SuperGrok and X Premium+ tiers, any business or team tier): monthly
  price, what the CLI gets (models, limits, how limits reset), and what the vendor's terms say about headless,
  scripted or CI use of subscription quota, since "flat-rate CI capacity" (C4) is only real if the terms allow it;
- what else each plan gives a business that wants a presence on X, and whether in-car Grok depends on any of them;
- pay-as-you-go API prices for the models Grok Build uses, and what the live stage's observed cost implies per task;
- how inputs are treated on each route (training on content, retention), from the vendor's terms.

End the section with one line: `**Recommendation:** subscribe to <plan>`, `**Recommendation:** API only` or
`**Recommendation:** neither`, and the reason. This task buys nothing; a purchase is the operator's.

## Recommendation

One table row per role, with `adopt`, `bounded trial` or `skip`, the evidence it rests on and what would change it:

- **Worker.** Grok Build as a Router harness with profiles of its own. Re-cost the harness against Orbit as it is
  now, not as the earlier ten-surface sweep found it: the registry in chain/harnesses.mjs, an adapter beside
  lib/mirror-adapter.mjs, profiles in lib/router/profiles.mjs. NF-MWWRKC0OCHUR (Gemini through an Antigravity
  harness, 8 points) is the current shape of that work.
- **Judge.** Grok Build or an xAI model as a gate or rubric judge, against Jev on the System One client.
- **Racing.** Arena Mode against a race built from what Orbit has: several headless dispatches of a cheap profile
  in separate worktrees, with the task's own check commands picking the winner. Estimate both from observed costs;
  the Orbit-side race is **proposed**, not built.
- **Grounding.** Native web and X search against the search tools the Claude and Codex harnesses already give a
  session.

For each `adopt` or `bounded trial`, mint a follow-on task in this pull request (`orbit backlog new`, filled from
its kind template) and name it in `## Follow-on tasks`. A trial runs under the evaluation gate
(`orbit backlog ledger --gate`, docs/research/routing-evidence.md) with a provider-held dollar cap, as
CH-MVHREO6SD9QN does for Beam. If every role is `skip`, say there are none.

`## Flags` carries what the operator should know whatever the verdicts are: anything new since 2026-10-21 on the
repository-upload incident and whether past uploads were ever independently shown deleted, the licence, the terms
on automated use, and what the sandbox could not rule out.

## The note's shape

The checks read these, so keep them exactly: the eight `## ` headings in AC1; claim rows starting `| C1 |` to
`| C9 |`; probe rows starting `| P1 |` to `| P7 |`; role rows starting `| Worker |`, `| Judge |`, `| Racing |` and
`| Grounding |`. Mark each statement **observed** (a repository path, a probe, or a web page read on a stated date
and cited by URL), **inferred** or **proposed**, as docs/research/model-intake-harnesses.md does. Raw probe output
worth keeping (the stub's event stream, usage records) goes under `docs/research/grok-build-utility/`, with the key
and the scratch paths' home folder removed. Add one line for the note to the research list in docs/README.md.

## Not in scope

- A Grok harness, adapter, Router profile, provider key mapping or any other code. They are follow-on tasks if the
  recommendation asks for them.
- Buying a subscription, or spending past the prepaid USD 25.
- Running Grok Build against Orbit, an adopter's repository or the operator's real home folder.
- Grok Bot: parked by RS-MVHOIHN9S1WO, and nothing here reopens it.

## Related

RS-MVHOIHN9S1WO (DONE: the earlier Grok Build assessment, its pin, its incident record and its headless flags);
NF-MVHOH10JWQDR and NF-MVHPYZ7FAHYF (DONE: the routing ledger and the evaluation gate); EN-MVHPYZ2OF657 (DONE: the
harness registry); NF-MWWRKC0OCHUR (TODO: the Antigravity harness, the template for a new harness's size);
CH-MVHREO6SD9QN (BLOCKED: the Beam trial, the template for a capped trial). None must land first.
