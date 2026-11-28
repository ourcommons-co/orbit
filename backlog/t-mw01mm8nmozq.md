---
id: T-MW01MM8NMOZQ
title: Render initiative delivery maps from the backlog instead of hand-listing sibling tasks
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-03
origin: { by: operator }
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/backlog_cli.mjs delivery-map <EN-id> [--json]` prints, on demand, the initiative's member tasks (from the EN- file's task links and each task's front matter) with id, title, status, points and depends_on, resolving each member from backlog/ or backlog/archive/ by id; it refuses an unknown EN- id with exit 2 and names a member id found in neither folder."
    check:
      command: "node --test tests/delivery-map.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Closing a task does not require editing any shared document: a test closes two sibling tasks of one fixture initiative on two branches cut from the same base and proves (git merge-tree) that the branches merge without conflict and that neither touched the EN- file or any docs/ file; no doc commits a status snapshot of the initiative."
    check:
      command: "node --test tests/delivery-map.test.mjs && ! grep -rl 'delivery-map:' docs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/plans/durable-agent-plans.md and docs/plans/model-routing.md keep membership only as a link to the EN- file, with no per-task status column, the Build tasks tables in docs/research/durable-plan.md and docs/research/model-routing-probes.md are replaced by one link to the EN- file plus the command, and backlog/README.md documents `delivery-map`."
    check:
      command: "grep -q 'delivery-map' backlog/README.md && ! grep -q 'proposed' docs/plans/durable-agent-plans.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 7.866495, session: 8c0fb500-d927-4730-9d71-c342469ed3ba, usage: { input: 1482, cache_creation: 180576, cache_read: 7764419, output: 45981 } }
---

Five sibling tasks of one initiative close within days of each other, and each closing PR edits the same
10-line list of siblings in two or three docs (delivery maps in docs/plans, "Build tasks" tables in
docs/research). Two such edits on adjacent lines made PR #1033 DIRTY against PR #1030 on 2026-11-03. The
lists repeat what the EN- initiative file and the task front matter already hold.

Socrates (2026-11-03, Codex high effort, on the first version of this task) rejected a committed rendered table:
a block that embeds live status must change on every close, so the closing PR edits the shared doc after all and the
hotspot survives. The contract is therefore an on-demand command and stable membership references in docs, with
no committed status snapshot. Status lives in the task files; a reader runs the command, and the BACKLOG view can
show it. Membership changes (a new member task) edit the EN- file once, which is the one shared edit left; AC2 proves
closing alone touches nothing shared.

## Tests that prove it

- The pure renderer over hand-built EN-/task inputs: tests/delivery-map.test.mjs.
- The command as a child process on a fixture backlog (tests/helpers/ops-fixture.mjs), asserting its JSON and
  exit code, including an EN- id that does not exist and a member task present only in archive/.
- The two-branch close: two sibling closures on a fixture repository merge cleanly and touch no shared file.

Agent decision (2026-11-04, yolo): a member is every id in the initiative file's `depends_on` plus every task file its body links to (`[ID](t-x.md)`, `[ID](archive/t-x.md)`), and the command accepts any existing task id as the initiative. Why: the EN- file already says "membership is expressed by links and ordinary dependencies, not a new backlog field", so the map reads both and no file gains a field. Alternatives: a new `members` front-matter field (rejected: a second place to keep in step with depends_on, and every EN- file would need a retrofit); bare id mentions in prose as members (rejected: an EN- body cites found work and research it does not own).

Agent decision (2026-11-04, yolo): a member found in neither folder is reported, not refused: it appears in the map with status `missing`, under `missing` in the JSON, and the command exits 0; only an unknown initiative exits 2. Why: the rest of the map stays readable while one broken reference is named, which is what a reader at a plan page needs. Alternatives: exit 2 on any missing member (rejected: one stale link hides the whole map); drop the missing id silently (rejected: the criterion asks for it to be named).

Agent decision (2026-11-04, yolo): AC3's check forbids the word "proposed" in docs/plans/durable-agent-plans.md, while tests/durable-plan-initiative-docs.test.mjs pinned "activation is **proposed**"; the doc now says the activation is future work, and the test pins the Router gates reference on that line instead of the status word. Why: the project map's decision (pin the release line, not a status value) fits, and the gate line proves the same thing without a word the criterion refuses. Alternatives: leave the word and fail AC3's check (rejected: the criterion is the definition of done); delete the assertion (rejected: EN-MVZ2GQPWX1P7's AC4 wants unshipped work kept labelled, which the gate line still does).

