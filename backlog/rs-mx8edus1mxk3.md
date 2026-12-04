---
id: RS-MX8EDUS1MXK3
title: Probe whether a Codex Stop hook can send a live turn back, the way Claude's stop guard does
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: [DO-MX8EAF8ZG43Y, BF-MX8ECB5CCF9J, RS-MX8EF4396HNB, RS-MX8EGG5FYP8C]
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/codex-stop-hook-send-back.md exists with the sections Question, Setup, Hook and output, Transcript, Verdict, Follow-on and Adversarial review; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/codex-stop-hook-send-back.md; test -f $f && for s in 'Question' 'Setup' 'Hook and output' 'Transcript' 'Verdict' 'Follow-on' 'Adversarial review'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: Setup names the Codex version (`codex-cli` and its number, from `codex --version`) and the scratch `CODEX_HOME` used, which is a temporary folder and never the operator's own Codex home; it says how many live turns ran. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/codex-stop-hook-send-back.md; s=$(sed -n '/^## Setup/,/^## /p' $f); echo \"$s\" | grep -qE 'codex-cli [0-9]+\\.[0-9]+' && echo \"$s\" | grep -q 'CODEX_HOME' && ! echo \"$s\" | grep -qE 'CODEX_HOME=~/\\.codex|CODEX_HOME=\\$HOME/\\.codex'"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: Hook and output gives the exact hook command and the exact JSON it printed (a `\"decision\"` and a `\"reason\"`, as plugin/hooks/stop-guard.mjs prints), and says whether the second stop carried `stop_hook_active` and was let through. Transcript quotes what the rollout or `--json` events showed after the hook ran: a further agent message or tool call in the same turn, or the turn ending. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/codex-stop-hook-send-back.md; s=$(sed -n '/^## Hook and output/,/^## /p' $f); echo \"$s\" | grep -q '\"decision\"' && echo \"$s\" | grep -q '\"reason\"' && echo \"$s\" | grep -q 'stop_hook_active'"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The Verdict section has one line that is exactly `**Verdict:** yes` or `**Verdict:** no`."
    check:
      command: "sed -n '/^## Verdict/,/^## /p' docs/research/codex-stop-hook-send-back.md | grep -qxE '\\*\\*Verdict:\\*\\* (yes|no)'"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "The 'Asking the operator' row of docs/PROVIDERS.md's side-by-side table states the finding for Codex (whether a Stop hook can send a turn back) with the codex-cli version it was checked against, and links the research note."
    check:
      command: "grep '^| Asking the operator |' docs/PROVIDERS.md | head -1 | grep -q 'codex-stop-hook-send-back' && grep '^| Asking the operator |' docs/PROVIDERS.md | head -1 | grep -qE 'codex-cli [0-9]+\\.[0-9]+\\.[0-9]+'"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-accurate
    text: "Follow-on names, on a yes, a backlog task minted in this pull request for a Codex stop guard (about 3 points) by id, and that id is a file under backlog/; on a no, it says what Codex offers instead, if anything, and that no task is minted."
    check:
      command: "f=docs/research/codex-stop-hook-send-back.md; v=$(sed -n '/^## Verdict/,/^## /p' $f | grep -oE '\\*\\*Verdict:\\*\\* (yes|no)' | awk '{print $2}'); s=$(sed -n '/^## Follow-on/,/^## /p' $f); if [ \"$v\" = yes ]; then ids=$(echo \"$s\" | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | sort -u); test -n \"$ids\" || exit 1; for id in $ids; do x=$(echo $id | tr 'A-Z' 'a-z'); test -f backlog/$x.md || exit 1; done; elif [ \"$v\" = no ]; then test -n \"$(echo \"$s\" | sed 1d | tr -d '[:space:]')\"; else exit 1; fi"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-accurate
    text: "The branch changes only docs/research/, docs/PROVIDERS.md and backlog files: no hook, launcher or test."
    check:
      command: "git fetch -q origin main && git diff --name-only origin/main...HEAD | grep -q '^docs/research/codex-stop-hook-send-back.md$' && ! git diff --name-only origin/main...HEAD | grep -qvE '^(docs/research/|docs/PROVIDERS\\.md$|backlog/)'"
      expected_exit: 0
  - id: AC9
    done: true
    covers: docs-accurate
    text: "Review item: before the pull request is opened, other frontier models attack the findings and the write-up says what survived. The section Adversarial review has a table whose first column names the reviewer, one row each: `antigravity`, which is Gemini 4 Carbon at high effort (model id `gemini-4-carbon-high`) and must have run; and Socrates' reviewers `codex` and `claude` (ops/socrates.mjs), each run or marked `unavailable` with the reason. Each row gives how it was run, what it challenged, and what was `accepted` or `rejected` with the reason. A line beginning `**Synthesis:**` says what changed in the findings and the verdict after weighing all of them, and where the reviewers disagreed. A challenge that would change the verdict is re-tested, not argued away. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/codex-stop-hook-send-back.md; s=$(sed -n '/^## Adversarial review/,/^## /p' $f); c=$(echo \"$s\" | grep -E '^\\| *antigravity *\\|'); echo \"$c\" | grep -q 'gemini-4-carbon-high' && ! echo \"$c\" | grep -qi 'unavailable' && echo \"$s\" | grep -qE '^\\| *codex *\\|' && echo \"$s\" | grep -qE '^\\| *claude *\\|' && echo \"$s\" | grep -qE 'accepted|rejected' && echo \"$s\" | grep -q '^\\*\\*Synthesis:\\*\\*'"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/stop-guard.mjs }
    - { kind: path, ref: lib/codex-hooks.mjs }
    - { kind: path, ref: codex/hooks/inbox.mjs }
    - { kind: path, ref: lib/inbox.mjs }
    - { kind: doc, ref: docs/PROVIDERS.md }
  outputs:
    - { kind: doc, ref: docs/research/codex-stop-hook-send-back.md, ac: [AC1, AC2, AC3, AC4, AC6, AC7, AC9] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC5] }
  effects:
    writes: ["docs/research/codex-stop-hook-send-back.md", "docs/PROVIDERS.md", "backlog/*.md"]
    changes: []
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24097-af49-76c3-aaf3-ca26bf95efaa, usage: { input: 115880, cache_read: 6518144, output: 29047 }, context_pct: 30.5 }
---

A probe, not a feature. In yolo, Claude's stop guard sends a final message that asks the operator a question back
once: plugin/hooks/stop-guard.mjs prints `{"decision":"block","reason":...}` and exits 0, and the next stop, which
carries `stop_hook_active`, is let through (:12). Codex has no stop guard. The question is whether it could: on a
live Codex turn, does a `Stop` hook that prints the same shape send the turn back to the model, and does the next stop
carry `stop_hook_active`?

Orbit already installs a Codex `Stop` hook, for the run inbox (lib/codex-hooks.mjs:31, `codex/hooks/inbox.mjs`), and
that hook already prints `{ decision: 'block', reason }` on Stop when it has notices to deliver (codex/hooks/inbox.mjs
for PM sessions; `handleInboxHook` in lib/inbox.mjs:178-188 for dispatches, which returns nothing when
`stop_hook_active` is set). Whether Codex honours that output has not been recorded. Start there: if a headless
Codex run's `inbox-read.json` shows a notice delivered at a Stop and the rollout shows the model acting on it, that is
evidence; say what you found, then run the probe anyway so the note has a clean, current observation.

## The probe

1. A scratch fixture: a temporary folder with `git init`, and a scratch `CODEX_HOME` (never the operator's own Codex
   home) holding only the auth Codex needs and a `hooks.json` with one `Stop` hook. The hook is a small script that,
   on the first stop, prints `{"decision":"block","reason":"<a fixed sentence asking the model to reply DONE-2>"}`
   and logs its input; on a stop whose input has `stop_hook_active: true`, it prints nothing.
2. One `codex exec --json` turn with a prompt that ends in a question to the operator. Read the events and the
   rollout: did the model produce a further message (DONE-2) in the same turn after the hook, or did the turn end?
   Did the second stop carry `stop_hook_active`?
3. Repeat once with the interactive TUI only if `exec` gives no answer, and say which mode each observation came from.

Record the Codex version (`codex --version`). Keep spend to a handful of short turns; Codex reports tokens, not
dollars, so give the tokens each turn used.

This needs a live Codex turn with a working login. A headless session may lack access to an authenticated Codex;
if so, write the setup and the hook into the note, mark the transcript `not run` with the reason, leave the verdict
out (AC4 then stays unmet), and route the task to the operator for access rather than guessing.

## After the verdict

- **Yes:** name the follow-on, a stop guard for Codex (about 3 points: the same `askingInProse` judgment and
  once-only send-back as Claude's, logged as `stop-blocked`), and mint it as found work in this pull request under
  the repository's rules (AGENTS.md; the mint skill's found-work path).
- **No:** say what Codex offers instead, if anything (a notify hook, a turn-end event, app-server's turn control),
  and mint nothing.

Either way, update the "Asking the operator" row of docs/PROVIDERS.md with the finding and the version.

## Adversarial review before it closes

The operator wants research findings attacked before they are trusted, with Gemini 4 Carbon at high effort as a
required reviewer, and the findings of all frontier models synthesised as the norm.

- **Carbon, required.** At least one adversarial pass on the finished write-up by Gemini 4 Carbon at high effort
  through Antigravity: model id `gemini-4-carbon-high`, the `carbon-high` profile on the project's API key or
  `carbon-sub-high` on a subscription login (lib/router/profiles.mjs). Socrates has no Antigravity reviewer today
  (ops/socrates.mjs takes `--reviewer codex|claude`), so run this pass directly with `agy -p`, giving it the
  questions Socrates asks (`reviewPrompt` in ops/socrates.mjs) and the default practices
  (templates/socrates/default/practices.md), over a scratch copy of the write-up and the repository, in a dedicated
  worker home. Prefer running it without the permission-bypass flag, where a headless action that needs approval is
  denied (lib/antigravity-adapter.mjs:17-19); if it cannot read enough that way, use the adapter's unattended mode
  in a scratch copy it may freely change. Record the launch words, the agy version and `init.permission_mode`.
- **Codex and Claude, the norm.** `node ops/socrates.mjs --reviewer codex --file <write-up> --context .` and the
  same with `--reviewer claude`. Mark one `unavailable` only when its harness cannot run on the machine, and say why.
- **Ask for an attack, not a summary:** which result would not reproduce, which test was too weak, which verdict the
  evidence does not support.
- **Synthesise.** One table row per reviewer, what was accepted and rejected with the reason, where they
  disagreed, and what changed. A challenge that would change the verdict is re-tested in the run, not argued away.
- This probe has no numeric spend cap to double; keep each reviewer to one pass.

The session may need the operator for access to the Gemini key or login: route with the `access` tag.

## Decisions

Operator decision (2026-12-04): fix both: the same limits on what an agent may touch in every harness, enforced by Orbit, and the same prompt behaviour in every harness. Why: the operator's answer to the three options offered ("We should fix both 1 & 2"). Alternatives: limits only; prompt behaviour only; neither, fixing just the badge wording and the stale table.

Operator decision (2026-12-04): double all the spend caps; and for any of the research tasks, adversarially test the findings, using Socrates or otherwise, with Gemini 4 Carbon at high effort through Antigravity; synthesising the findings of all frontier models should be the norm. Why: the operator's instruction and its clarification ("Double all the spend caps, and add at least one pass through antigravity at Carbon 4 model, high effort"; then "I mean for any of the research tasks - adversarially test the findings (whether using Socrates or otherwise) using Carbon 4 at high effort. Its a wonderful model that should offer better insights than Codex, but obviously synthesising the findings of all frontier models should be the norm."). Alternatives: keep the first caps (USD 10; fifteen turns and ten minutes a run); review with Socrates' two reviewers only; a qualification run through Antigravity, which the agent first read the instruction as and then withdrew.

Agent decision (2026-12-04, yolo): the Carbon pass is run directly with `agy`, and the Codex and Claude passes through Socrates; each reviewer gets one pass outside the run's spend cap, and a second only after a material rewrite. Why: Socrates takes only `codex` or `claude` as its reviewer today (ops/socrates.mjs), the operator allowed "Socrates or otherwise", and an unbounded review loop is the cost to avoid. Alternatives: wait for a Socrates reviewer on Antigravity (rejected: none is minted, and the research should not wait on it); count the review passes inside the run cap (rejected: a review that eats the cap leaves the negative tests unrun).

## What this task does not do

It builds no stop guard and changes no hook, installer or launcher. It does not promise prompt parity: even Claude's
guard lets the second stop through, so no harness can promise an agent never ends on a question. Antigravity has no
stop event (plugin/antigravity/orbit/hooks.json) and stays a named exception; Mirror runs no Orbit hooks.

Related: T-MW1GF0FHUC94 (the other phase 1 member: a yolo Beam tab without permission prompts), EN-MX8EHPJ8QG94, the initiative that
lists both.

## Execution decisions

Agent decision (2026-12-04, yolo): retain normalized raw exec/hook evidence and selected rollout records alongside the note, and review an independent scratch repository snapshot. Why: the same-turn claim stays inspectable without publishing host prompts or letting reviewers write another session’s checkout. Alternatives: prose-only transcript (rejected: it hides the causal hook prompt and turn IDs); full raw rollout (rejected: it includes unrelated host instructions and local paths).

## Found work

T-MX8UBVNFHWG0 — Add a once-only YOLO stop guard for Codex (3 points), proposed after the positive live exec result; minted in this pull request for this initiative.

## Verification and proposed closure

Local AC1–AC7 and AC9 pass. The live exec probe and untrusted control, three completed adversarial critiques and their dispositions are in docs/research/codex-stop-hook-send-back.md. Closure is proposed conditional on the final PR head's ci-ok and merge; AC8 stays locally unset and CI evidence belongs in the PR body.
