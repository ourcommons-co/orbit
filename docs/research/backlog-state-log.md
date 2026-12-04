# Should backlog lifecycle state leave the branch?

Keep a task's status and locally verified criteria with its work. The interval between committing a close and getting CI evidence is measurable, but a reader can recover the verdict from the merged PR. The one need that local state cannot meet is exclusive dispatch by independent machines before either opens a PR. The available drains show how long that window can be. They give no estimate of how often two machines actually compete for it.

[Documentation index](../README.md)

## Measurements

Orbit baseline `6d3cb71`, 2026-12-02. The historical measurement in the [task brief](../../backlog/t-mw1rbod2u316.md) began October 25. Its 57 backlog-only PRs took a median of 3 minutes from last commit to merge (p90 17 minutes in the November 4 brainstorm). The new sample uses the same clock and classifies by changed paths.

| Population | Count | Median | 90th percentile |
| --- | ---: | ---: | ---: |
| Only paths under `backlog/`, final head commit to merge | 21 PRs | 0.9 min | 2.3 min |
| At least one other path, same clock | 119 PRs | 7.9 min | 45.5 min |
| PRs adding a task's DONE status, final head commit to successful `ci-ok` | 95 PRs | 6.6 min | 26.6 min |
| Folded-in task, first commit adding its file to parent PR merge | 24 tasks | 2.5 min | 10.6 min |
| Folded-in task with a launch, parent PR merge to first recorded launch | 18 tasks | 4.7 min | 113.7 min |

To reproduce the PR population, run the following in Orbit. The 140 results cover four complete UTC days. For each merge compare its tree with its first parent. Count a close when the patch adds a column-zero DONE status line to a top-level task file. Use the committer time of the final PR head and the completion time of its successful `ci-ok` before merge. The median averages the middle pair for even samples, and p90 uses nearest rank. This measures elapsed time for landed work. It omits abandoned PRs and operator labor.

```bash
gh pr list --base main --state merged --search 'merged:2026-11-28..2026-12-01' --limit 500 \
  --json number,headRefName,headRefOid,mergeCommit,createdAt,mergedAt,statusCheckRollup
```

The drain sample is the five completed local reports for initiatives ending in `MX32L31EQGL5`, `MX3WQCEDLU5Q`, `MX43XDHBXGOB`, `MX4LOHG465OM` and `MX4LWR0P734D`, November 30 through December 2 UTC. Exclude the running drain. In each report take `counts.folded_in`, `pending` and the outcome rows whose scope is `folded-in`. Join each task to the commit that added its file on its parent's branch, excluding the merge's first-parent history. The six parent PRs were #52, #62, #65, #69, #85 and #129. Multiple mints in one PR share a landing time. Local attempt rows supply launch times. [Drain records and their meaning](../DRAIN.md#state)

## Closing after CI and marking criteria

Of 95 closing PRs, 91 also changed paths outside the backlog. Across their newly DONE rows, the 95 PRs landed 101 suite-green criteria without a local done mark. All 95 heads had a successful check before merge. For example, #145's final commit was at 22:52:54 UTC on December 1, its check passed at 22:57:25 (run 46764380983), and it merged at 22:57:28. Writing the run result into that commit would change its identity. Leaving the local mark unset costs one evidence lookup and zero additional publications under the current rule. [Closure and evidence contract](../../AGENTS.md)

On the work branch, DONE proposes closure. On the base, one merge publishes the work and its closure together. Separate task files also let two sibling closes merge without editing a shared index. The ledger already reads the first-parent status transition through `statusLandings`, including a later reopen, and can derive CI rounds. A **proposed** acceptance view could join the landing PR, final head and required check when a reader needs the CI-backed criterion. A superseded head, an unmerged PR or missing evidence must leave acceptance unconfirmed. Manual criteria and WONTFIX still need their recorded dispositions. A separate close event would require recovery for both a merge whose event never arrived and an event whose work never landed. [Ledger](../../ops/backlog_cli.mjs) · [Landing tests](../../tests/backlog-landings.test.mjs) · [Sibling-close test](../../tests/delivery-map.test.mjs)

## Seeing a mint before its parent lands

Across the five drains, 24 tasks entered scope after their parent landed. Eighteen landed themselves and six ended blocked. Three additional mints were still pending in worktrees at drain end. The longest observed commit-to-merge delay for a folded-in task was 49.5 minutes. The timer starts at commit, so it misses time spent drafting before commit. It also cannot establish how much sooner a child could have started with a free worker, a reviewed task and its prerequisites on base.

The drain already lists unmerged mints through `pendingMints`. On a later tick the stamped base file makes the task eligible for fold-in. That distinction lets the operator see work even if its parent fails. Publishing a child early would also need a policy for a rejected or revised parent. A local observation in the drain report covers visibility without making a draft dispatchable. [Fold-in](../DRAIN.md#fold-in) · [Report implementation](../../ops/drain.mjs) · [Pending and folded-in fixture](../../tests/drain-scope.test.mjs)

## Restarting a drain

The five reports' attempt files contained 156 rows, including 49 refusals and 107 distinct runs with end times. Of the started runs, 23 were second attempts. The event logs recorded one resume. No two of the 107 distinct runs for the same task had overlapping recorded attempt intervals. A separate November 5 observation followed live attempts across two restarts, and the kill-at-phase tests exercise the interval between recording launch intent and receiving the dispatch reply. [Earlier restart observation](drain-vs-program.md) · [Recovery tests](../../tests/drain-prelaunch.test.mjs)

Keep operational state under the configured state directory (by default the main checkout's `.orbit/`). The drain appends to `log.jsonl`, updates an attempt's outcome in `attempts.jsonl` and reconciles the phase saved in `drain.json` with the run folder on restart. The attempt table and the append-only history have different jobs. This already recovers a process restart on the same disk. Resuming after losing the disk, or taking over on a different host, would require replicated run identity and evidence that the old worker can no longer act. [Phase stash](../DRAIN.md#the-phase-stash)

## Claims across machines

Local admission serializes cooperating launchers in the same dispatch directory. An open PR is visible across machines. Among the 58 first attempts whose matching branch opened a merged PR during the attempt in the PR window above, the median interval from launch to PR creation was 18.8 minutes (p90 58.1). That is time during which the PR cannot signal a claim. The one-host overlap count cannot establish a cross-host collision rate or the minutes spent doing duplicate work. [Admission lock and live-run test](../../lib/admission.mjs) · [Admission fixture](../../tests/admission.test.mjs)

A **proposed** remote claim would identify the task, holder, unique attempt and expiry. Both launchers read the same old tip, check that the task is available and propose different child commits. A push conditional on that exact old object ID can advance the ref once. The loser fetches, rechecks the winning claim and yields. With a persistent append-only branch, ordinary fast-forward pushes of sibling commits also reject the second writer. In a scratch bare repository, two local expected-old ref updates from the same tip returned 0 and 128, preserving the first value. This tests the comparison locally. [Git push ref and lease semantics](https://git-scm.com/docs/git-push) · [Expected-old ref updates](https://git-scm.com/docs/git-update-ref)

Only agents that acquire before starting participate. Release and renewal must match the holder's attempt. Expiry allows recovery but a partitioned worker may still be acting. A takeover needs a new generation checked at publication to fence stale work. A lost push response requires reading back the attempt ID. CAS orders updates to one ref; it cannot atomically merge the code PR, prove worker death or grant offline exclusivity. One shared branch also makes unrelated tasks retry when its tip moves.

## The other adopter's REFRESH pile

Replayed the adopter's read-only freshness classifier at one fixed version over archived copies of its configured base-branch backlog. Each revision below was the last base commit on or before the end of the UTC day. The adopter controls the classifier, which distinguishes a mechanically closable row from a manual acceptance and a dependency whose blocking reason needs review.

| Base date and revision | Open rows scanned | Closable | Ready for acceptance | Dependencies satisfied, review reason |
| --- | ---: | ---: | ---: | ---: |
| Nov 4, `e2305ec86` | 114 | 0 | 0 | 0 |
| Nov 18, `19ad62079` | 103 | 0 | 0 | 0 |
| Dec 1, `4c66da99e` | 103 | 0 | 0 | 1 |

Source for an adopter operator to repeat the counts: the read-only `fresh --json` query from the adapter at `fdf4a370b`, reading each snapshot's task files, before live PR holds or picker decisions. The three samples show no accumulating automatic closes. They cannot measure peaks between dates. The 11 October closes recorded in the brainstorm describe two days of throughput. On Orbit's own baseline, applying `piles` to the 96 open rows and their blocker edges before live holds gave zero closable, zero unblockable and three unjudged. A new storage location would still need someone or something to resolve a wait expressed in prose. The built-in backlog's **proposed** typed waits and manual audit already have a task. [REFRESH classifier](../../ops/backlog_refresh.mjs) · [Derive-first sibling](../../backlog/t-mw1rbo3dwzx6.md)

## Hosting a shared log

| Question | **Proposed** custom Git ref | **Proposed** sync branch |
| --- | --- | --- |
| Can GitHub store it? | Yes for at least some custom namespaces. A read-only advertisement from the public git-bug remote returned 454 refs under `refs/bugs/`. GitHub reserves some namespaces and the writer still needs permission. | An ordinary branch is a commit ref under `refs/heads/`. The standard clone fetches branch tips. |
| How would readers get it? | Add explicit fetch and push refspecs. Orbit's normal origin fetch maps only branch heads. A fresh clone or mirror used for recovery must include the log namespace. | Fetch the branch normally, read its tree without switching the code checkout, and define one authoritative tip. Competing updates still need conflict handling. |
| What gates a write? | GitHub's branch and tag rulesets target their respective ref types. A custom namespace does not inherit the base branch's required check. Repository permissions and applicable push restrictions still matter. | A branch ruleset can target it and forbid deletion and rewrites. Requiring a PR or check on each claim would put that delay back on dispatch. |
| Does Orbit run CI? | Its test workflow's push filter matches only `main` and `land/**`. No push check for a custom log ref is configured. | A sync branch outside those patterns also misses push CI. Opening a PR triggers the PR workflow. Requiring a check without arranging a producer would block writes. |

The read-only ruleset query on December 2 showed an active default-branch rule requiring `ci-ok` and a separate version-tag rule. The ref advertisement proves GitHub serves a real custom namespace, while its API documents creating fully qualified refs. Neither establishes write access for an arbitrary name in an adopter's repository. A claims-only pilot would be easier to inspect, protect and restore on an ordinary branch. [GitHub refs API](https://docs.github.com/en/rest/git/refs) · [GitHub rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) · [Actions event filters](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) · [Orbit's workflow](../../.github/workflows/test.yml)

Moving all lifecycle fields would change the backlog CLI, hand-out, REFRESH, the observer/index, drain, CI's detection of closed files, and direct readers of Markdown or an adopter's CLI. If both files and events were writable, offline reads could disagree about whether a dependency had landed. A migration would need one authoritative writer, a replayable projection for legacy readers, rules for reopen and WONTFIX, and recovery after a partial write. The earlier in-place close already removed the shared edit that caused sibling-close conflicts. [Lifecycle consumer inventory](../superpowers/specs/2026-11-lifecycle-as-a-field.md) · [Acceptance evidence](../../ops/acceptance_evidence.mjs) · [Index](../../lib/backlog-index.mjs)

## Prior art

- **git-bug.** The supplied model URL redirects and ends in 404. The maintained design describes per-entity operation packs in a commit DAG, a named ref per entity and deterministic reconciliation. This is implementation documentation backed by observable GitHub refs. It demonstrates transport and replay, without measuring the benefit to Orbit. [Maintained data model](https://github.com/git-bug/git-bug/blob/trunk/doc/design/data-model.md)
- **Beads v0.21.9.** The pinned package page resolves. That release keeps issue records in committed JSONL, imports them into a local SQLite cache, uses hash-based IDs and provides a merge driver and optional sync branch for protected repositories. Its JSONL represents issue state and supports deletion. The tagged implementation establishes feasibility; the project's conflict claims supply no independent collision rate. [Pinned package](https://pkg.go.dev/github.com/steveyegge/beads@v0.21.9) · [Tagged sync-branch design](https://github.com/steveyegge/beads/blob/v0.21.9/docs/PROTECTED_BRANCHES.md)
- **grite.** The linked preprint resolves. The authors report duplicate work falling from 78% with independent selection to 0% with leases plus shared state. They used deterministic agents, seeded contention and abstract tasks. Their convergence experiment supports replay under reordered events. Orbit already has shared landed state and local admission, so the independent-selection baseline would exaggerate the expected gain here. [Study, methods and results](https://arxiv.org/pdf/2606.19616)
- **AgentRoom.** The ICML listing resolves and attributes much of the gain to explicit coordination tools over a shared CRDT filesystem. In the full paper's T4 Sonnet experiment, mean scores were 0.575 with the shared workspace alone, 0.588 with the collaboration prompt and 0.669 with the full toolset. The interval for the tool step spans zero. The bundled file claims, status and broadcast motivate testing explicit claims, but do not isolate a task claim or compare lifecycle storage backends. [ICML listing](https://icml.cc/virtual/2026/78012) · [Paper, Table 1 and discussion](https://arxiv.org/pdf/2608.23740)

## Recommendation

Recommendation: Keep lifecycle status and local criterion marks on the task branch, derive acceptance from the landed work and its exact-head CI evidence, and retain drain attempts and pending-mint observations locally. Continue the existing derive-first task. The operator owns the storage decision.

Reopen the claims question after a verified duplicate launch from two hosts, or when unattended cross-host takeover becomes a requirement. Test a claims-only branch first, including a disconnected holder and an ambiguous push result. Reopen early mint publication if two independent drains show a runnable child on the critical path waiting for its parent's merge while a worker is free. Reopen wholesale lifecycle storage only if those smaller measures leave recurring, measured loss across multiple needs and a replay can reproduce every accepted close, reopen and criterion at a pinned code revision. These are proposed decision thresholds. The current evidence calls for no additional implementation task.
