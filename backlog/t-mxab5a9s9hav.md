---
id: T-MXAB5A9S9HAV
title: "Bugbash: a systematic hunt-to-fix process in the control plane"
type: EN
status: TODO
owner: agent
stream: implement
points: 2
depends_on:
  - T-MXAB57HOVOLK
  - T-MXAB580TM4RP
  - T-MXAB58FTR9JT
  - T-MXAB58WCQHLK
  - T-MXAB597NJB5K
  - T-MXAB59JRSQSG
  - T-MXAB59TZHMU8
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria: []
---

A control-plane feature that turns bug hunting and bug bashing into a systematic Orbit process. A **hunt** runs on demand with a defined method over four sources: a static repo scan, records and signals with open BF tasks re-triaged, a web app driven in a browser, and CLI/API probing. It writes a triaged plan whose reproducers a second provider has cross-checked. The operator approves the plan as a whole, and it is minted as a bug-only initiative. The **bash** drains that initiative under its own policy: more attempts per bug, an escalation ladder up to the frontier model (a scoped operator exception logged `excepted`), early stops for infrastructure, budget and challenged reproducers, and the operator once the top rung fails or an early stop applies.

Socrates (Codex, 2026-12-05) advised a measured pilot before the ladder and runtime tasks; the operator declined the gate (decision below). The critique sits beside the source note.

## Members

- [T-MXAB57HOVOLK](t-mxab57hovolk.md): RS, bug-hunt and triage method
- [T-MXAB580TM4RP](t-mxab580tm4rp.md): bughunt pack and skill, plan and finding formats
- [T-MXAB58FTR9JT](t-mxab58ftr9jt.md): `orbit bugbash hunt` with the static and records sources
- [T-MXAB58WCQHLK](t-mxab58wcqhlk.md): runtime sources (browser, CLI/API)
- [T-MXAB597NJB5K](t-mxab597njb5k.md): `orbit bugbash approve`, cross-check and mint
- [T-MXAB59JRSQSG](t-mxab59jrsqsg.md): bugbash drain policy and escalation ladder
- [T-MXAB59TZHMU8](t-mxab59tzhmu8.md): Ops BUGBASH entry

Related, not members: EN-MXAA9Z5OQAJ3 and BF-MXAA9YWXINZK (fix-side skill and its sync, prerequisites of T-MXAB59JRSQSG); EN-MW1GTT08VOEV (Seedling bug intake, one bug at a time); T-MWY27TYFKW29 (headless routes have no browser); T-MW4MLM2IOHZU (general recovery routing, not reopened here).

## Decisions carried from the seedling

Operator decision (2026-12-05): "bugbash" means agents hunt for bugs (chosen over rapid operator bug capture, burning down open BF tasks, and dogfooding Orbit itself). Refined below: it is a systematic hunt-and-bash process in the control plane, not only agents hunting.
Operator decision (2026-12-05): "rather than just asking an agent to find and kill bugs, I want a feature in the control plane that brings a systematic approach to the whole bughunt and bugbash process - skills to load, practices to adopt (scanning the repo, triage, how to apply fixes, retry attempts, and router controls). The output of the bughunt should be a drain plan which becomes the 'bash'."
Operator decision (2026-12-05): the bash is a bug-only EN initiative (fix BFs plus investigation tasks where the cause is unknown), drained under its own bugbash policy for skills, retries and routing (chosen over mixing in the project tasks the bugs touch, and over a staged reproduce→fix→verify chain per bug).
Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): v1 hunt sources are all four: static repo scan, records and signals, runtime browser on a web app, and runtime CLI/API probing.
Operator decision (2026-12-05): runtime hunting may drive a local app that Orbit starts, or a staging URL the project declares; never any other URL (chosen over local-only and over any operator-supplied URL).
Operator decision (2026-12-05): a hunt starts on demand, with an optional focus (an area, or changes since a ref); no schedule or post-merge trigger in v1.
Operator decision (2026-12-05): "We need more attempts per problem being permitted, and a clear escalation ladder that takes it up the chain in terms of agent sophistication/frontier grade until our best model can't crack it, then it surfaces to operator."
Operator decision (2026-12-05): the ladder is a scoped operator exception for bugbash drains only, recorded with an expiry and logged as `excepted`, never `pass`. A hunt-written failing reproducer gates every rung, and a per-bug and per-bash budget sits inside the machine envelope. Other drains keep the two-attempt allowance and 'cascades stay off' (chosen over starting every bug on the frontier, and over lifting the cap for every drain).
Operator decision (2026-12-05): the hunt re-triages the project's already-open BF tasks as findings: it re-checks that they reproduce, dedupes new findings against them and proposes the eligible ones. DEFERRED, BLOCKED or operator-owned tasks are listed but excluded unless the operator includes them at approval (chosen over new findings only, and over including TODO BFs unchecked).
Operator decision (2026-12-05): build the full seven-task initiative with dependencies as proposed and no pilot gate before the ladder or runtime tasks (chosen over gating tasks 4 and 6 on a measured pilot, and over minting only the pilot tasks). Socrates' pilot-first advice is recorded and declined; ladder outcomes are measured as it runs (logged `excepted`).
Operator decision (2026-12-05): reproducer validation = cross-check + approval + challenge stop. The hunter writes each reproducer and its expectation source; a second agent on the other provider confirms during triage that it fails for the stated reason; the operator sees both at plan approval; at mint, reproducers land as pending tests (e.g. node --test `todo`); any rung may challenge a reproducer with evidence, which stops the climb and routes to the operator instead of escalating (chosen over operator approval alone, and over rung 1 writing the test under review).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).
