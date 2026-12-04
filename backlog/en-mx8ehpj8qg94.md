---
id: EN-MX8EHPJ8QG94
title: "YOLO remediation and uplift: say what it grants, close the prompt gaps, and learn whether a worker can be held to its worktree"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
tags: [initiative-closure]
points: 1
depends_on:
  - BF-MX8E6V02BRUD
  - EN-MX8E8MBFNQLP
  - DO-MX8EAF8ZG43Y
  - BF-MX8ECB5CCF9J
  - RS-MX8EDUS1MXK3
  - RS-MX8EF4396HNB
  - RS-MX8EGG5FYP8C
  - T-MW1GF0FHUC94
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own; it closes once every member is closed.
    check:
      command: "for f in bf-mx8e6v02brud en-mx8e8mbfnqlp do-mx8eaf8zg43y bf-mx8ecb5ccf9j rs-mx8edus1mxk3 rs-mx8ef4396hnb rs-mx8egg5fyp8c t-mw1gf0fhuc94; do grep -rqE '^status: (DONE|WONTFIX)$' backlog --include=$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: backlog/t-mw1gf0fhuc94.md }
  outputs:
    - { kind: path, ref: backlog/en-mx8ehpj8qg94.md, ac: [AC1] }
  effects:
    writes: [backlog/en-mx8ehpj8qg94.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2413e-65b3-79a3-b081-0390d93369c4, usage: { input: 30157, cache_read: 150784, output: 872 }, context_pct: 16.8 }
---

YOLO today carries three things under one name and one badge: rules of conduct that let agents land without asking,
a flag per harness that removes prompts, composed differently on each launch path so that some paths keep their limits and others lose them, and a migration ceiling nothing checks. This
initiative makes the status say what yolo grants, fixes the defects found on the way, closes the prompt gaps it can,
and runs the research that decides whether a worker can be held to its worktree and still land its work.

The plan, its evidence and its review are in the idea note named in `origin` ("The plan: YOLO remediation and uplift
(revision 3)", "What already exists", "Socrates").

## Three dimensions

| Dimension | Question it answers | Today |
|---|---|---|
| Asks | may the agent stop to ask? | off for execution, kept for scoping; ask and stop guards on Claude only |
| Limits | what may the agent's process touch? | `unrestricted` everywhere; composed differently on each launch path |
| Powers | which dangerous capabilities are granted? | the migration ceiling, a sentence the agent is told |

## Members by phase

- **Phase 0, say what is true and fix what is broken:** BF-MX8E6V02BRUD (a state record written with a file tool is
  refused and lost; record it through `orbit dispatch record`), EN-MX8E8MBFNQLP (`orbit yolo status --json` and a
  badge that says what is granted), DO-MX8EAF8ZG43Y (one definition of YOLO, stale hook claims, the PROVIDERS launch
  table; after EN-MX8E8MBFNQLP), BF-MX8ECB5CCF9J (an `agy` permission flag under yolo, and Antigravity's yolo log
  events).
- **Phase 1, the same prompt behaviour:** T-MW1GF0FHUC94 (a yolo Beam tab opens in auto approval; joins unchanged),
  RS-MX8EDUS1MXK3 (can a Codex Stop hook send a turn back; a Codex stop guard is minted only on a yes).
- **Phase 2, the research gate for limits:** RS-MX8EF4396HNB (a bounded Claude worker) and RS-MX8EGG5FYP8C (a bounded
  Codex worker with the network on), each ending in yes, no, or "only with the host doing the push".

Each of the three research tasks (RS-MX8EDUS1MXK3, RS-MX8EF4396HNB, RS-MX8EGG5FYP8C) has its findings attacked
before it closes: at least one pass by Gemini 4 Carbon at high effort through Antigravity, the Socrates reviewers
Codex and Claude beside it, and a synthesis of all three in the write-up. The operator asked for that as the norm.

The smallest useful release is phase 0 alone. Each phase 1 and phase 2 member is separate and optional; the two
phase 2 research tasks are what keep the limits goal alive.

## Parked, not minted

- **Phase 3, one permissions table and enforced limits.** One function gives every launch site its permission words
  from the harness, the seat, attended or not, and the repository's limits; a site with no qualified bounded row
  refuses before the worktree; the guard refuses file-tool edits outside a session's roots; a `yolo.limits` key,
  `unrestricted` unless stated. Waits on RS-MX8EF4396HNB and RS-MX8EGG5FYP8C, and lands after BF-MX8ECB5CCF9J and
  BF-MWUB8O0GFVBJ, which edit the same launch sites.
- **Phase 4, a checked migration power.** The guard refuses a migration edit or a declared apply command the grant
  does not cover, and the project's CI re-runs the check; a new key beside `yolo.migrations`, since an older installed
  copy rejects a new value form. Waits on the operator naming a project with a database and its toolchain.

## Open operator questions

From the idea note's list, shortened; none blocks a member.

2. Do limits apply only with YOLO on? The plan assumes yes.
3. With YOLO on, do BATCH units follow the repository's limits? Today they bypass everything.
4. With YOLO off, do BATCH units stay as they are, under their own grant?
5. Under `workspace`, are Mirror and Antigravity refused the work until they can be bounded?
6. Does the wrapper candidate for Mirror and Antigravity go to T-MWMZ7FFU5VJK and T-MWWVV68MWYOZ, or get its own probe?
7. Is a checked migration power wanted before a project with a database is named? If yes, which project and toolchain?
8. Does the Mirror tab decision of 2026-11-04 stand now that limits are a goal?
9. Should a `yolo` block that names no ceiling come to mean `none`? Today it means `additive`.
10. Keep the name YOLO? A rename touches about 63 runtime files and several contracts.
11. Mint a small bugfix for the review server's stale Node path?

## Decisions

Operator decision (2026-12-04): fix both: the same limits on what an agent may touch in every harness, enforced by Orbit, and the same prompt behaviour in every harness. Why: the operator's answer to the three options offered ("We should fix both 1 & 2"). Alternatives: limits only; prompt behaviour only; neither, fixing just the badge wording and the stale table.

Operator decision (2026-12-04): write a full YOLO remediation and uplift plan before anything is minted, verify the current code with scanner agents instead of assuming, and run a Socrates review on the finished plan. Why: the operator asked for it in those terms. Alternatives: none offered.

Operator decision (2026-12-04): double all the spend caps; and for any of the research tasks, adversarially test the findings, using Socrates or otherwise, with Gemini 4 Carbon at high effort through Antigravity; synthesising the findings of all frontier models should be the norm. Why: the operator's instruction and its clarification ("Double all the spend caps, and add at least one pass through antigravity at Carbon 4 model, high effort"; then "I mean for any of the research tasks - adversarially test the findings (whether using Socrates or otherwise) using Carbon 4 at high effort. Its a wonderful model that should offer better insights than Codex, but obviously synthesising the findings of all frontier models should be the norm."). Alternatives: keep the first caps (USD 10; fifteen turns and ten minutes a run); review with Socrates' two reviewers only; a qualification run through Antigravity, which the agent first read the instruction as and then withdrew.

Operator decision (2026-12-04): Socrates first, then mint: restart the review server, run the review on revision 2, fold it in, then mint the ready tasks. Why: the operator chose the first of three options and reconnected the server ("1. tried reconnect did it work?"). Alternatives: mint the ready tasks now and review later; change the plan first.

## Related

T-MWMZ7FFU5VJK and T-MWWVV68MWYOZ own the next bounded candidate for Mirror and Antigravity (the second also owns
whether Antigravity can take a read-only seat such as a Socrates reviewer); BF-MWUB8O0GFVBJ edits the
launch sites phase 3 would; T-MWBO8P55M6AP owns the landing rule and bears on whether push moves to the host;
EN-MW1GTUWDR4DW edits the grant terms phase 4 would read.
