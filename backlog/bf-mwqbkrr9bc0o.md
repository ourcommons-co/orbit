---
id: BF-MWQBKRR9BC0O
title: A drain worker merges its own green pull request under landing.authority agents, and the drain names a PR pinned for a lander that is not running
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: a drain's dispatch note for a task in a project whose `.orbit/config.json` says `landing.authority: agents`, rendered by `noteFor` with this repository's real `batches/DRAIN-NOTE.md` as the project note, tells the worker to merge its own pull request with `gh pr merge` once `ci-ok` passes, and carries no pin, no `ready-to-land`, no `Never run gh pr merge` and no mention of the lander; the same call with `landing.authority: lander` carries the pin steps and `do not poll or merge`, and no `merge it yourself`. The authority reaches `noteFor` from the launch site's config read (ops/drain.mjs, where `projectNote` is read), not from the worker's own reading. The test is named `drain note under landing.authority agents tells the worker to merge and never to pin` in tests/drain-report-back.test.mjs, beside the existing noteFor tests, and fails on the parent commit."
    check:
      command: "grep -q 'drain note under landing.authority agents tells the worker to merge and never to pin' tests/drain-report-back.test.mjs && node --test tests/drain-report-back.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The rendered note itself, checked outside the test file: `noteFor({ ..., projectNote: <batches/DRAIN-NOTE.md>, landing: { authority: 'agents' } })` contains `gh pr merge` and matches none of `ready-to-land`, `pin the exact tested head`, ``Never run `gh pr merge` ``, `lander` or `a batch unit's terms` (a batch unit's terms are the standing grant's lander pin); with `landing: { authority: 'lander' }` it contains `ready-to-land` and `do not poll or merge` and not `merge it yourself`. Today the agents note carries both lander bullets and the check exits 1."
    check:
      command: "node --input-type=module -e \"import {noteFor} from './ops/drain.mjs'; import {readFileSync} from 'node:fs'; const b={drain:{id:'en-x',initiative:'EN-X'},task:'T-A',attempt:1,grantFile:'batches/DRAIN-GRANT.md',projectNote:readFileSync('batches/DRAIN-NOTE.md','utf8')}; const a=noteFor({...b,landing:{authority:'agents'}}), l=noteFor({...b,landing:{authority:'lander'}}); const bad=!a.includes('gh pr merge')||/ready-to-land|pin the exact tested head|Never run .gh pr merge.|lander|a batch unit's terms/.test(a)||!l.includes('ready-to-land')||!l.includes('do not poll or merge')||l.includes('merge it yourself'); process.exit(bad?1:0)\""
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "batches/DRAIN-GRANT.md states the drain's landing terms per `landing.authority` itself instead of handing each worker the standing grant's lander-only bullet: under `agents` the task's agent merges its own pull request once `ci-ok` passes (the operator's 2026-11-04 approval, which line 26 already records), under `lander` it pins and never merges. Its 'Never, under any grant' line no longer says `no worker merge (pinned PRs go to the lander)` unconditionally; a worker-merge ban there, if kept, is conditioned on `landing.authority: lander`. The operator's quoted approval paragraph (2026-11-04 terms) is left verbatim. docs/DRAIN.md says the same in one place."
    check:
      command: "! grep -qF 'no worker merge (pinned PRs go to the lander)' batches/DRAIN-GRANT.md && grep -q 'landing.authority' batches/DRAIN-GRANT.md && grep -q 'landing.authority' docs/DRAIN.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "Second gap, in `classify` (ops/drain.mjs): a member whose last attempt ended with its pull request open and labelled `ready-to-land` (the open-PR read adds `labels` to its `gh pr list --json` fields) while `landing.authority` is not `lander`, or is `lander` with no lander running (the same read `orbit land status` makes), gets reason code `pinned_no_lander` from the first tick after its run ends, not `open_pull_request` after the 90-minute wait. Its detail names the pull request and says it waits for a lander that is not running, or the operator. A dependent's `unmet_dependencies` detail carries that reason, and REPORT.md's line for the member shows it. The test is named `a member whose pull request is pinned while no lander runs is reported pinned_no_lander` in tests/drain.test.mjs and fails on the parent commit, where the same fixture reads `waiting-pr` with `open_pull_request`."
    check:
      command: "grep -q 'a member whose pull request is pinned while no lander runs is reported pinned_no_lander' tests/drain.test.mjs && grep -q 'pinned_no_lander' ops/drain.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: regression-test
    text: "The drain loop writes one `log.jsonl` event `{ event: 'pinned_no_lander', task, pr, head }` for such a member, once per attempt and not on every tick, and `orbit drain` prints one line for it on its terminal output saying the pull request waits for a lander or the operator. The test is named `the drain logs a pull request pinned for a lander that is not running once` in tests/drain.test.mjs."
    check:
      command: "grep -q 'the drain logs a pull request pinned for a lander that is not running once' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/packs.test.mjs and tests/autonomy.test.mjs included (both read batches/DRAIN-NOTE.md's lines: regenerate packs/land.md and update their assertions with the note)."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: batches/DRAIN-NOTE.md }
    - { kind: path, ref: batches/DRAIN-GRANT.md }
    - { kind: path, ref: batches/STANDING-GRANT.md }
    - { kind: path, ref: packs/land.md }
    - { kind: doc, ref: docs/LAND.md }
  outputs:
    - { kind: interface, ref: "ops/drain.mjs noteFor: landing.authority-aware note, agents merge and lander pin", ac: [AC1, AC2] }
    - { kind: doc, ref: batches/DRAIN-GRANT.md, ac: [AC3] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC3] }
    - { kind: interface, ref: "ops/drain.mjs classify: reason pinned_no_lander for a pinned PR with no lander", ac: [AC4] }
    - { kind: interface, ref: "orbit drain log.jsonl event pinned_no_lander and its terminal line", ac: [AC5] }
  effects:
    writes: ["ops/drain.mjs", "batches/DRAIN-NOTE.md", "batches/DRAIN-GRANT.md", "packs/land.md", "docs/DRAIN.md", "docs/PACKS.md", "tests/drain-report-back.test.mjs", "tests/drain.test.mjs", "tests/packs.test.mjs", "tests/autonomy.test.mjs", "changelog.d/bf-mwqbkrr9bc0o.md"]
    changes: [run-log, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.010004, session: f07fe0b0-5ce1-4ac2-85ee-32dd8a47ade0, usage: { input: 128, cache_creation: 160732, cache_read: 9325078, output: 42931 }, context_pct: 19.1 }
---

A drain worker pinned its green pull request for the lander instead of merging it, under `landing.authority:
agents`, and the drain then blocked seven members behind it for about two hours, because no lander was running.
Fix the instruction so a drain worker under `agents` merges its own pull request, and make the drain say so when a
member's pull request sits pinned for a lander that is not there.

## Evidence (2026-11-21)

- `.orbit/config.json`: `"landing": { "authority": "agents", "direct": "when-idle" }`; `orbit land status`: `land:
  stopped; authority agents`. Authority has been `agents` since 2026-11-11 (T-MWBO8P55M6AP is the way back to the
  lander, and it is the operator's).
- Drain EN-MWQ2ZKMTWCUI (`orbit drain EN-MWQ2ZKMTWCUI --provider codex`, started about 09:00Z). Member
  BF-MWOCD5PE7MDU's run `bf-mwocd5pe7mdu-20261121T092107Z-7255` read `orbit config get landing.authority` (printed
  `agents`), then said "The standing grant requires a pinned handoff to the lander, so I'll prepare the PR and hand it
  over without merging it myself", pinned `ready-to-land: 1778fb53...`, labelled `ready-to-land`, and ended:
  "Implemented in PR #1415, pinned for the lander."
- The drain log records `outcome: ended` at 09:26:32Z. The member read `waiting-pr` for the 90-minute
  `prWaitMinutes`, then `blocked` with `open_pull_request ... it needs the operator` at 10:56Z, which held
  BF-MWOCDBYN0GZH, T-MWINU9DKL4C8, T-MWITGRNSMIV7, EN-MW2S3LG99DUC, T-MW1EB25ZHDKA, EN-MW33DCECIYFS and
  DO-MWK1WP8PG0OZ. No log line said the pull request was pinned for a lander that was not running. The supervising
  session merged #1415 by hand at 6642a344 (about 11:25Z). The drain's other eight pull requests (#1414, #1416 to
  #1422) merged themselves.

## Where the contradictory text comes from

The worker's brief (`## Note from the operator`) is `noteFor` in ops/drain.mjs plus the project's drain note:

1. ops/drain.mjs, `noteFor`, line ~423: "That grant gives you a batch unit's terms: push, open your pull request,
   merge it yourself once its checks pass ...". A batch unit's terms are now the standing grant's lander pin.
2. batches/DRAIN-NOTE.md (`drain.note`, appended verbatim): "When `landing.authority` is `lander`, pin ... Finish after
   handoff; do not poll or merge." and "With `landing.authority: lander`, `orbit land` owns landing. Never run `gh pr
   merge` ... With other landing authority, follow the project's own merge procedure.", and a conflict rule that names
   only the lander. Both are conditional, but neither says what to do under `agents`, and a worker reading "Never run
   `gh pr merge`" next to "do not poll or merge" took the lander path. These lines are also pinned into
   packs/land.md (R-nldv, R-yhgq), which tests/packs.test.mjs and tests/autonomy.test.mjs check byte for byte.
3. batches/DRAIN-GRANT.md (copied as the drain's `authorisation.md`): line ~25 gives each task "the standing grant's
   terms (batches/STANDING-GRANT.md, 'What a run may do')", whose first bullet since the 2026-11-10 lander migration
   is "pins its pull request head, applies `ready-to-land` and exits without polling or merging"; line ~26 then says
   the agent "merges it to `main` itself once its checks pass"; line ~50 says "no worker merge (pinned PRs go to the
   lander)" under any grant. Commit 2c317258 (2026-11-10) added the line 50 wording and the DRAIN-NOTE lander lines;
   when authority returned to `agents` on 2026-11-11 neither was made conditional. The worker's own words point at
   item 3: "The standing grant requires a pinned handoff to the lander".

Root-cause hypothesis: the drain grant hands the worker the standing grant's lander-only landing step, and neither
the grant nor the note says what an `agents` worker does, so the worker followed the one concrete landing procedure
it was given. Confirmed if a `noteFor` render under `agents` (AC2) carries the lander steps today, which it does.

Reproduced (2026-11-21, parent adbb8d9d): `node --test --test-name-pattern 'never to pin|pinned'
tests/drain-report-back.test.mjs tests/drain.test.mjs` fails three ways. The agents note does not match `gh pr merge
<n> --merge --delete-branch` and carries "That grant gives you a batch unit's terms" (ops/drain.mjs:423) and both
`landing.authority: lander` bullets of batches/DRAIN-NOTE.md verbatim, with nothing saying what an `agents` worker
does; the pinned fixture pull request reads `open_pull_request` (ops/drain.mjs:156), not `pinned_no_lander`; and the
loop writes no `pinned_no_lander` event. Hypothesis confirmed: the note names one concrete landing procedure, the
lander's, under every authority.

## What to change

- `noteFor` takes the project's landing authority (read once at the launch site, where `projectNote` is read) and
  renders one landing instruction: under `agents`, merge your own pull request with `gh pr merge <n> --merge
  --delete-branch` once `ci-ok` passes (or queue it with `--auto` where required checks exist, yolo rule 4), never
  pin; merge the base only when GitHub reports `DIRTY`. Under `lander`, the pin steps as today. Drop "a batch unit's
  terms". Either split batches/DRAIN-NOTE.md into an agents part and a lander part that `noteFor` selects, or keep
  only authority-neutral lines there and let `noteFor` own the landing lines; regenerate packs/land.md to match.
- batches/DRAIN-GRANT.md: state the landing per authority in "What a drain may do" and condition the "no worker
  merge" line on `lander`. This narrows a contradiction back to the operator's 2026-11-04 approval (agents merge),
  which the grant already records; it widens nothing. A changed grant changes `grant_sha256` for drains started
  after it lands; a running drain keeps its copied `authorisation.md`.
- `classify` and the loop: reason `pinned_no_lander` (AC4, AC5). Under `agents` any pinned pull request is a worker
  error; under `lander` it holds only while no lander runs.
- An adopter-visible change (drain note and log event): add `changelog.d/bf-mwqbkrr9bc0o.md`.

Out of scope, a sibling to list as found work if confirmed: batches/STANDING-GRANT.md requires
`authorisation.merge: lander` for every batch run whatever `landing.authority` says, so a batch unit under `agents`
would pin with no lander too. Adjacent, not a dependency: EN-MWEN51ZEEU2R also edits batches/DRAIN-GRANT.md (its AC3).

## Cause

The drain note told every worker the lander's landing procedure, whatever the project's `landing.authority`:
`noteFor` (ops/drain.mjs) handed it "a batch unit's terms", which are the standing grant's lander pin since
2026-11-10, and appended batches/DRAIN-NOTE.md whole, whose only concrete landing steps were the lander's. The
reproduction above showed the agents render carrying both lander bullets and no merge command. The fix reads
`landing` at the launch site with `projectNote`, gives `noteFor` one set of grant terms per authority, and splits
DRAIN-NOTE.md into ``## When `landing.authority` is `<x>` `` sections that `noteSection` selects, so an `agents` worker
reads only "merge it yourself" and a `lander` worker only the pin. The second gap, a pinned pull request read as an
ordinary open one for 90 minutes, is closed by `classify`'s `pinned_no_lander` reason (the open-PR read now carries
`labels` and `headRefOid`) and the loop's one `pinned_no_lander` event and line per attempt.

## Agent decisions

Agent decision (2026-11-21, yolo): the supervising session merged the pinned PR #1415 at its pinned head and minted this task, rather than start a lander or wait for the operator. Why: landing.authority is agents, no lander ran, ci-ok was green and seven members waited. Alternatives: start orbit land (rejected: not the project's landing procedure under authority agents); leave it for the operator (rejected: blocked lane B for no review purpose).
Agent decision (2026-11-21, yolo): a pinned member with no lander stays `waiting-pr` (reason `pinned_no_lander`) for the usual wait, then is blocked with that reason, rather than blocked at once. Why: the drain keeps running so an operator's hand merge lets its dependents start, as happened with #1415, and the reason and log line say what it waits for from the first tick. Alternatives: block it at once (rejected: the loop could end while the operator merges, and the drain must be restarted); keep `open_pull_request` and only log (rejected: AC4 asks for the reason code, and the report would still hide the cause).
Agent decision (2026-11-21, yolo): `noteFor` owns each authority's grant terms and DRAIN-NOTE.md keeps this repository's detail in per-authority sections, every rule naming its authority. Why: a project without a drain note still gets the right landing line, and each line `packs/land.md` pins stays correct out of its section. Alternatives: keep only authority-neutral lines in DRAIN-NOTE.md (rejected: Orbit's conflict and wait rules differ per authority, and they would move out of the note into code); select lines by prefix without headings (rejected: brittle for adopters' notes).
Agent decision (2026-11-21, yolo): the out-of-scope sibling (batches/STANDING-GRANT.md requires `authorisation.merge: lander` whatever `landing.authority` says) is not minted. Why: it is a recorded decision (EN-MWBIJKL3KCMK, agent decision of 2026-11-11), and BF-MWBGD10V1483 (DONE) covers a hand-off that reaches no lander. Alternatives: mint a task to make the standing grant per authority (rejected: it would reopen that recorded decision); edit the standing grant here (rejected: outside this task's scope, and the operator's approval text).
