# Does Orbit need shared memory across agent engines?

Research for RS-MUXPZF58WVB2, inspected **2026-10-07**. Decision: **no build now**. Keep the existing
memory loop and operator-only swap. There is an access asymmetry worth testing, but no demonstrated recurring
failure, retrieval-volume problem, or evidence that a new memory platform would improve Orbit work. Native
memory plus the short index is an adequate operational baseline, not a verified guarantee of shared lessons.

This note changes no memory, settings, launchers or telemetry. It proposes an optional bounded evaluation
before commissioning interoperability work. All local findings below are observations at inspection time;
all proposed behavior is explicitly conditional. Source keys resolve in [Sources](#sources).

## Questions

1. Where are lessons captured, stored, exposed, retrieved, curated and applied in each engine and session mode?
2. Is there a recurring correction or failure attributable to missing capture, access, retrieval, freshness,
   or application, rather than an absent guard or unclear workflow?
3. Does Orbit's short index solve the observed problem? Does it give both engines the same lesson?
4. What would the smallest Orbit-managed sharing contract add over native memory, and how would it coexist
   with native writers, project boundaries and operator authority?
5. Would usefulness feedback or background review justify its measurement and model costs? What evidence
   would make keeping the current system, a thin shared layer, or a further experiment the right decision?

The operator prefers Orbit to manage lessons across models, including successes and mistakes, but supplied
**no repeated-mistake example**. That preference motivates the question; it does not establish demand for
a service. Here, learning means carrying verified external context into another run, not changing model weights.
The originating brainstorm asked about on-demand consolidation, memory influence and dreams. This report
retains all its research leads without requiring access to its private idea note. [L0]

## Current behavior

### Inspection baseline and settings

Repository baseline: `afa8be9349bc757fb01c0a2bbf24637fad71c640`. Read-only commands reported
`2.1.285 (Claude Code)` and `codex-cli 0.160.1`. Orbit's installed-copy resolver reported a dev copy.
No engine inference call, import, resume/fork or background model experiment was run. [L6]

| Surface | Available/default behavior | What was actually observed locally |
| --- | --- | --- |
| Claude Code 2.1.285 | Local auto memory defaults on; current documentation says background and nested Claude sessions have it off and cannot toggle it on there. [E1] | No `autoMemoryEnabled` or `autoMemoryDirectory` override in inspected user/project settings; no local settings file; memory-disable and project-directory override environment variables unset. Orbit's Claude plugin enabled. Actual per-session injection and managed/account policy were not established. [L6] |
| Codex CLI 0.160.1 | Native local memories default off. Chat controls are separate from global controls. [E2] | `codex features list`: `memories stable false`, `hooks stable true`, `external_agent_memory_import under development false`. No memory keys in the inspected user config, no worktree project config, no native `memories/` folder. These are this CLI invocation's settings, not every client or remote host. [L6] |
| Codex generation controls | `generate_memories` and `use_memories` default true **under the feature gate**; idle eligibility defaults to six hours; generation has a remaining-quota threshold of 25%. `disable_on_external_context` defaults false. [E3] | None explicitly overridden in the inspected config. A true subordinate default does not enable the disabled feature. No setting was changed. [L6] |

`CLAUDE_CONFIG_DIR` and `CODEX_HOME` were unset in the inspection shell. The Claude checks covered user and
task-worktree settings and environment, not an effective configuration dump from every historical session.
Neither engine's account rollout state was inferred from a version number. [L6]

### Lifecycle map

Orbit-managed memory currently means curation of the **Claude project auto-memory files**. It is not another
native store. Codex native memory is separate from both those files and ChatGPT web memory. [L1, L2, E2]

| Stage | Orbit's managed loop | Claude native memory | Codex native memory |
| --- | --- | --- | --- |
| Capture | Agent writes a topic, queues its pointer with `orbit memory inbox-add`, then commits in the memory repository. Upsert identity is topic filename, not an incident ID. [L1, L3] | Selectively saves durable notes during work; not every session produces one. [E1] | When enabled, eligible prior rollouts are extracted in the background into per-thread records; active, ephemeral or ineligible sources are excluded. [E2, E4] |
| Storage | Topic Markdown, `MEMORY.md`, `MEMORY.inbox.md`, proposals and archives in the main checkout's Claude memory directory. Git history is local evidence, not automatic replication. [L1, L2] | Project index and topic files, machine-local by default. [E1] | Codex-home memory files plus state-database extraction/usage/job records; not Orbit's inbox. [E2, E4, E5] |
| Loading | SessionStart emits a health line, not topic content. No general cross-engine loader found in the inspected launchers/briefs. [L4] | Enabled conversations receive the first 200 lines or 25 KB of the index. [E1] | Source at the matching release tag gates memory instructions on the feature and `use_memories`; injects a nonempty, bounded summary. Disabled locally. [E7, L6] |
| Retrieval | Index hooks tell the agent when to open a topic. Any permitted file reader can open it; a known path does not prove a read. [L1, L4] | Topic bodies are read on demand through file tools. [E1] | Read-path template directs summary → search `MEMORY.md` → relevant summaries/skills, then underlying evidence if necessary. [E7] |
| Consolidation | On-demand `/memory-consolidate` produces three proposal artifacts. The operator alone swaps the live index/inbox after review. [L1, L3] | Native writes can maintain the index; Orbit places its own proposal/guard workflow around those files. [E1, L3] | Two-stage extraction/consolidation with serialized global write work; source prompt allows evidence-backed procedures to become skills. No Orbit swap gate in that native pipeline. [E4, E8] |
| Application | Agent decides how guidance applies; no per-lesson outcome attribution. Rules and executable guards remain separate mechanisms. [L4, L5] | Reading a file does not enforce the action it describes. [E1; inference] | Citations and some classified accesses are observable in source, not proof of internal influence or correctness. [E5, E6] |

**On-demand consolidation already exists.** Monthly or 25 pending rows is an advisory trigger for the
operator; it does not automatically launch an agent. Twenty-five remains strict-valid; 26 fails strict
inbox lint. The hook prints and exits; Ops launches Claude only on the consolidate action. The index target
is **180 lines / 20 KiB**. Lint reports target/size, loader cuts, links, markers, orphans and inbox validity;
it does not measure usefulness. Its `ok` is not complete proof of every index style/target rule: for example,
an overlong index row is reported without necessarily failing strict mode. [L1, L3, L4]

Consolidation reads all topic front matter, but full bodies only for memory-repository files touched in the
last 30 days plus inbox topics. It removes index pointers duplicating repository rules and archives pointers
to completed project state, while retaining topic files. This is not a comprehensive audit against current
code. Inbox hash checks and the terminal-only swap protect the proposal boundary; they do not make every
topic write transactional or measure lesson quality. [L1, L3]

### Session modes and boundaries

| Mode | What Orbit supplies | Memory implication and limit |
| --- | --- | --- |
| Interactive Claude | Ordinary CLI wrapper and enabled Claude plugin. [L4] | Native loading depends on session settings; hook health is not content delivery. A successful topic read was observed separately. [L6] |
| Interactive Codex | Ordinary CLI wrapper; no inspected common memory preamble. [L4] | Native store is off locally. Manual access to the Claude files is possible with filesystem permission, but automatic delivery is not established. [L6] |
| Ops-dispatched Claude | `_task_pick` uses `claude --bg`, normally inside a task worktree; brief names repository rules and template-observation capture, not a shared-memory read step. [L4] | Current Claude docs say background auto memory is off. Actual loading in a dispatched 2.1.285 run remains unverified here; do not assume interactive parity. [E1, L6] |
| Ops-dispatched Codex | Same task brief generator, passed to interactive `codex` in the worktree or a new tab. [L4] | No general memory injection by this brief. This task's research-specific paths are not evidence of a standard loader. Native feature remains subject to its own settings. |
| BATCH/chain | `chain/launch-agent.sh` launches `claude -p` with a session ID and project hooks. [L4] | Print-mode loading was not measured here. A launcher/hook invocation is insufficient evidence that a lesson arrived. |
| Brainstorm, either engine | `renderBrief` supplies the **main checkout's** cross-session memory path for reading and prohibits memory writes. `ops/brainstorm.mjs` constructs the engine-specific launch restrictions. [L4] | Both can be directed to the same files. This is discoverability, not identical injected context or proven retrieval. Do not generalize sandbox enforcement across modes: YOLO removes some sandbox restrictions; the brief's no-memory-write rule remains. Native background extraction effects were not tested. |

Orbit resolves a Git common directory to the main checkout, then derives the Claude project slug. Thus
worktrees/subdirectories share the resolved store; independent clones get different paths even with the same
remote. Different projects are isolated by path under the default layout. There is no cross-machine sync or
explicit shared-project identity in this resolver. It honors `CLAUDE_CONFIG_DIR`, but does not implement
Claude's documented `autoMemoryDirectory` or custom project-directory-name overrides. No such override was
observed locally. Codex's inspected memory root instead comes from Codex home: worktrees, clones and projects
on that host can feed one native store, with task scope represented in content rather than Orbit-style
directory isolation. No cross-host synchronization or cross-project security isolation was verified. [L2, E1,
E4, E7, E8]

The adjacent packaging research verifies that Codex has plugins and hooks, with host-specific integration
contracts. Sharing a plugin's source does not share its storage or install Orbit's Claude hooks in Codex.
The installed CLI confirms hooks are available; this research does not claim Codex lacks them. [L7, L6]

## Local evidence

### Sample and read-only method

Convenience sample, **one repository on one machine**, inspected 2026-10-07; transcript window ends at
10:04 UTC. Scope was fixed around the dispatched repository, not chosen for a known failure. The audit used ordinary file
reads, JSON parsing and the dev copy's path/lint commands. It did not execute stored instructions. [L6]

1. Resolve the dev main checkout and installed checkout independently through `claude-paths.mjs`. Check
   index/inbox presence and read up to five root topic files in the dev store: only one existed. Inspect the
   index/inbox and lint JSON. Check the corresponding Codex native directory and memory-related settings.
2. Inspect the eight most recently modified root Claude transcript files in the dev main's project directory
   (19 were available), without recursively searching other projects or subagents. Follow the sole topic's
   origin-session reference once, adding one source transcript. Search structured tool inputs for that topic
   basename and `MEMORY.md`, then verify matching tool results. Filenames, IDs and prose remain private.
3. For Codex, inspect session metadata newest filename first, capped at 200 files. Stop after eight matching
   dev-main/worktree sessions, excluding this research worktree: ten metadata records sufficed. Inspect only
   those eight bodies for the same memory-path signals in both `function_call` and `custom_tool_call`
   records, and completion events. Other-project metadata was used only to reject it, not to study its content.
4. Inspect field names in the last 200 existing aggregate session-log rows, filtered to this repository's
   checkout/worktrees: 190 matched (127 Claude, 63 Codex). These are log rows, **not distinct sessions or
   learning events**. Do not use Ops activity history as telemetry. [L5, L8]

The transcript windows cover Oct 6–7 for Claude and Oct 7 for Codex. Some Claude files share history, and
one selected Codex file had no completion marker at inspection. The sample is neither independent trials nor
a representative survey of all projects. Live files can advance after inspection. The origin reference made
the incident findable; it did not supply an independently validated outcome metric. [L6]

### Observations and diagnostic classification

| Case | Capture/access evidence | Application/outcome evidence | Classification supported |
| --- | --- | --- | --- |
| A: sole topic's historical incident | Source transcript contains an operational failure report followed by topic creation and inbox submission. The topic records a lesson after the incident. | One incident is observable in the source; duplicated mentions/history are not recurrence. Whether equivalent guidance reached that run beforehand is unknown. | Capture **after** the event is established. Missing capture **before** it is a candidate, not a proven cause. No demonstrated cross-engine failure. |
| B: later Claude read | One of eight recent files has a shell `cat` of topic A with a successful tool result containing its body. Another file's `MEMORY.md` match was source-edit text, not a memory read, and was excluded. | Lesson delivery through the tool result is established for that Claude turn. Correct application and improvement attributable to it were not scored. | Missing access is ruled out for that read only. Neither poor retrieval nor ignored guidance is established. |
| C: sampled Codex files | Two of eight files contain index/topic-name matches in custom tool calls: memory research, repository-document reads, inventory/lint, and edits to the brainstorm note/task. These are excluded from task-application use. Six have no matching tool-call mention. Native memory was disabled at inspection; no common Orbit loader in the inspected brief. | Seven files had completion events; those do not prove success. No relevant application of topic A was verified. Historical settings and implicit context are unknown. | Manual research access is supported, not automatic transfer. A structural **access gap** is plausible; a failed relevant task due to missing access is not demonstrated. No match is not proof of non-use. |
| D: index health | 182 bytes, two lines/two links, one topic, one pending inbox row; zero loader-dropped rows, dangling links or orphans. One index row exceeds 120 bytes. Index links both the inbox and the topic, so pending does not imply this topic is undiscoverable. | Lint returns `ok`; no task outcome follows from that status. This is a small style/maintenance imperfection, not a volume bottleneck. | No supported retrieval failure or stale topic. Existing consolidation can review index shape without new infrastructure. |
| E: separate installed clone | Its derived Claude memory directory was absent; dev store present. Codex's native memory directory also absent. | No relevant task was attempted from the absent store in this audit. | Distinct-clone storage is confirmed locally; a resulting missed lesson is unobserved. |

All rows are anonymized findings from L6, with structural interpretation checked against L2–L5. The
brainstorm's carried-forward one-topic/one-pending-row observation is consistent with this small inventory;
it is not an additional independent incident or a sample of every project. The report deliberately omits
the operational lesson's contents. No supported case establishes stale guidance or ignored guidance. Those
labels require, respectively, verified obsolescence or evidence of receipt plus a relevant contradictory action.

### Evidence gaps

**No demonstrated recurring problem is a valid result.** The operator supplied no repeated correction or
cross-model failure. This audit found neither a second independent incident nor a paired cross-model
comparison. It cannot establish the current setup's universal sufficiency either. [L0, L6]

The aggregate logs contain turns, tool counts and token totals for Claude; the Codex notifier explicitly
records unavailable tool/token usage. Neither records stable lesson IDs or application outcomes. Cache-read
tokens count cached prompt input, not memory recall. Native injection need not appear as a file tool call;
aliases, relative paths, different tools and indirect reading can evade this audit's path matching. A citation
would establish a declared reference, not causation. [L5, E6]

No inaccessible store was treated as empty knowledge. The absent local directories are absence at specific
resolved paths. Account policy, hosted stores, older settings, other machines, other project stores, full
system prompts and background-mode injection were not established. No broader access is required to accept
an inconclusive finding. Raw private evidence was not copied into the repository. Reproduction should repeat
the bounded selection above locally; exact historical files may change or expire. [L6]

## External evidence

### Native features, implementation and availability

Official Claude and Codex documentation support file-based recall with selective reading; they do not
establish an Orbit-wide sharing contract. Claude documents location overrides; Orbit's resolver does not
consume all of them. Codex's official import flow now lists Claude project memories and desktop automatic
updates. That is relevant new evidence: recheck native interoperability before building an adapter. The
local CLI reports external-agent-memory import disabled/under development, so imports, conflict handling,
directionality and Orbit inbox/swap compatibility remain untested. No import was attempted. [E1–E3, E9, L2, L6]

For Codex, five carried-forward files were fetched both at public-main
`5b0b2530354052b9194156d70d4c94a439368342` and the `rust-v0.160.1` release revision
`d27764b82f7118f674371e6d6e76271d9d606edb`; their bytes matched. This narrows the version gap but does not
prove binary provenance, account enablement or execution here. The actual read-path template is now under
`codex-rs/ext/memories/`; the README's older template path did not resolve at this revision. [E4–E8]

The accounting is specifically limited:

- The citation parser accepts file/line-range/note entries and deduplicates supplied rollout IDs; valid IDs
  can become thread IDs. It does not verify that the cited lesson changed a decision. [E6a]
- `record_stage1_output_usage` increments an extraction record **per supplied thread ID**, updating its last
  use; missing records are ignored. This is per-thread extraction granularity, not stable per-lesson credit.
  Consolidation SQL filters by last use, falling back to `source_updated_at`, then ranks by count and recency.
  The README says `generated_at`; the inspected query is the stronger evidence for the actual field. [E5]
- Shell classification recognizes certain parsed reads/searches and reports artifact kind/version. Listing
  is ignored; an unknown parsed command returns no classifications. It does not see every access mechanism,
  distinguish task benefit from maintenance benefit, or measure causal influence. [E6b]
- The consolidation prompt preserves rollout evidence, asks for scoped references and incremental updates,
  and can promote recurring procedures to skills. These are instructions to a model, not outcome guarantees.
  Native retention/pruning is not an archival promise that Orbit should silently depend on. [E4, E8]

Claude AutoDream remains **user-reported experimentation**, not established local availability. Issue 59885
describes rollout gates on 2.1.143; the inspected official memory page and public changelog have no dream
entry. No attempt was made to set undocumented flags. Letta, in contrast, documents background dreaming over
Git-backed MemFS; its optional agent review is another model conversation and consumes tokens, not human
approval. Neither supplies justification to remove Orbit's operator-only swap. [E10, E11]

API facilities are a separate integration choice. Anthropic's memory tool requests file operations that the
client implements against its own store. OpenAI Sandbox Agents document progressive disclosure and two-stage
generation. They are building blocks for an application, not evidence that native Orbit-launched CLIs already
share memory. Using them would add a harness/ownership decision outside this research. [E12, E13]

### Transferable ideas and counterevidence

| Primary evidence | Positive result or mechanism | Application to Orbit, and limit |
| --- | --- | --- |
| ACE, `2510.04618v3`, ICLR 2026 [E14] | Itemized playbooks with unique IDs, helpful/harmful feedback and incremental delta curation; reports improvements on agent and domain tasks. | Borrow small, evidence-linked edits and stable identity if needed. Self-reported helpfulness is noisy; benchmark gains do not show that Orbit lacks access or curation. |
| MemRL, `2601.03192v2` [E15] | Semantic filtering followed by utility-based retrieval updated from environmental rewards, without model-weight changes; reports gains across several agent benchmarks. | Outcome feedback is stronger than raw access frequency. Orbit lacks a comparable reward definition and sufficient recurring-task evidence. A rarely used safeguard should not decay merely because it is rare. |
| Live-Evo, `2602.02369v1` [E16] | Separates experiences from reusable guidelines; feedback adjusts experience weights under a changing task stream, with reported forecasting/research gains. | Preserve observations separately from advice. A live prediction stream is not evidence that coding-task memory weighting transfers across Orbit engines. |
| MGPO, `2609.37930v1` [E17] | Compares old/new memory with the same frozen reader and downstream targets; reports better document extraction with shorter memory and some transfer. | Borrow paired evaluation. Appendix G says complementary rewrites' higher-order interactions are not separately decomposed: credit can accrue where combined utility becomes observable. This is not a ready-made per-lesson influence meter. |
| ReasoningBank [E18] | Extracts strategies from successes and failures; reports better success and fewer steps on web/software tasks. Consolidation in the described work simply appends memories. | Mistakes can be reusable evidence without a sophisticated consolidation platform. Its judge/harness, compute and task selection differ from Orbit. |
| Hindsight [E19] | Observations retain supporting facts/quotes; reflection can expose evidence and traces. Documentation gaps are an example use case. | Borrow provenance and verify recurring friction before proposing documentation or feature work. An observation count or citation is not independent corroboration or causal credit. A running service is unnecessary to try these principles in files. |
| Graphiti [E20] | Source episodes and temporal fact-validity windows preserve what changed and when. | Represent supersession explicitly if needed; a Markdown reference/date can suffice. No demonstrated relationship-query workload warrants a graph database here. |
| Infini Memory, `2606.10677v1` [E21] | Buffers observations into topic documents with metadata and iterative evidence reads; reports memory-benchmark gains. | Reinforces keeping topic files and a short index as a plausible architecture. It does not prove identical lesson delivery across hosts. |
| Filesystem study, `2607.26637v1` [E22] | Organization reduced retrieval cost on large stores, but did not itself improve answers in the studied setting; tool choice affected organization. | Measure outcomes and cost separately. Better layout is not a proxy for fewer mistakes, especially with one observed topic. |
| Consolidation degradation, `2605.12978v2` [E23] | In studied streams, repeated rewriting could erase useful evidence and fall below a no-memory baseline; retaining episodes remained competitive. | Preserve sources and allow no-op curation. Do not trigger a model rewrite after every event or treat a tidier summary as success. These experiments do not prove Orbit's pointer curation is harmful. |
| Authority collapse, `2608.01679v2` [E24] | Controlled pairs show consolidation can retain a claim while losing the source's authority constraints; preserved authority metadata reduced authorization errors in its evaluation. | Keep who authorized what, for which task and duration. One-task permission must never become a standing grant. Metadata is evidence to check, not a substitute for current rules or the operator's swap. |

These systems evaluate different tasks, models, supervision, memory budgets and costs. Their benchmark
scores are not comparable product rankings and do not establish an Orbit bottleneck. No verified universal
standard or best approach emerged. Positive transfer in a paper does not promise the same result for these
installed CLIs, prompts or projects.

## Options

The preference for Orbit-managed reuse can be honored by owning a **lesson contract and access route**;
it does not require Orbit to replace native stores or learn model weights. Options below concern future
commissioning, not changes made by this task.

| Option | Value and ownership | Costs, coexistence and uncertainties | Relative effort |
| --- | --- | --- | --- |
| A. Keep native stores plus current Orbit index/topics | Existing capture, local evidence and operator review remain. Required guidance stays in repository docs/guards. No demonstrated recurring problem warrants more. | Does not promise shared loading in Codex or background Claude. Separate clones and native stores can diverge. Existing maintenance is still useful; enabling a native feature is a separate operator choice. | **Smallest**: no implementation or migration; ordinary existing review cost. |
| B. Thin Orbit-managed shared access, retaining files | Resolve one explicit per-project lesson root and expose the same verified index/topic snapshot to both engines. Use the existing inbox/proposal/swap workflow for shared lessons. Add a launcher/brief adapter only where demonstrated necessary. | Needs host/mode tests, clear scope, resolver behavior for native overrides, and actual read verification. Native-generated state remains engine-owned; avoid two writers to a native index or a blind two-way mirror. Recheck native import first. | **Small** for a read-only experiment; **medium** for supported launchers, ownership and compatibility. No database required. |
| C. Richer usage tracking and dream review | Track stable lesson revisions, task exposures, accesses, declared application and scored outcomes; review verified friction or stale evidence on demand before any schedule. | Cross-engine instrumentation, privacy/retention, unbiased task scoring, extra model passes and ongoing quota cost. Counts can reinforce popular errors and punish rare safeguards. Native telemetry is incomplete for this purpose. No evidence yet that these costs repay themselves. | **Large** relative to B; continuous operation adds recurring cost even if storage stays Markdown/JSON. |

For B, the smallest candidate follow-up is a read-only memory pointer/summary in the common task brief,
resolved from the main checkout, with an explicit instruction to inspect relevant verified topics. It would
cover the demonstrated dispatch asymmetry without inventing another consolidation command. That still needs
validation in **both** engines and background/interactive modes; availability of a path alone is not success.
Manually supplying identical isolated fixture files is enough to test the premise first. [L2, L4, L6]

Any commissioned shared layer should satisfy these design constraints:

- **Project and general lessons:** default to a per-project root. Promote only verified, context-independent
  lessons to an explicitly selected general set; record origin and exclusions. Do not automatically pool
  every project or equate identical Git remotes with permission to synchronize private evidence.
- **Native coexistence:** choose one authority for shared lesson files; let each engine keep its private
  generated store. Prefer read-only projections/pointers to copying lessons into two mutable native indexes.
  Track exported revision and supersession so an old native copy cannot silently override current guidance.
- **Conflicting/concurrent writers:** the current inbox gate/upsert serializes rows, not topic-body edits.
  Begin with one owner for a topic revision or separate proposed revisions plus expected-hash checks.
  Never resolve contradictory advice merely by newest timestamp or last writer. Review scope and evidence.
- **Provenance and authority:** if metadata becomes necessary, add a small versioned schema for lesson ID,
  project scope, evidence reference, observed/verified dates, applicable code/version, source authority,
  supersedes/status and uncertainty. Preserve originals and an audit trail; a proposed schema is not a
  migration. Pilot optional fields before any live conversion and keep old readers working.
- **Rare important lessons:** retain low-frequency, high-consequence guidance based on validity and stakes;
  prefer a guard/test for an invariant. Age or low reads can request verification, not automatic deletion.
  Cite both the observed mistake and the successful recovery when available.
- **Costs and swap:** budget extraction, review and evaluation separately; token and tool counts matter even
  without a service bill. The operator-only swap remains unchanged unless a later explicit operator decision
  changes it. Neither an agent review nor a memory-derived permission grants authority to swap.

For C, distinguish review outputs by the problem found:

| Verified finding | Appropriate output |
| --- | --- |
| Duplicate pointer, bad hook, outdated scoped observation | Memory maintenance proposal with evidence and supersession |
| Repeated successful procedure requiring several steps | A candidate skill, tested on another representative task |
| Repeated rediscovery of a stable repository fact | Repository documentation, linked from the relevant workflow |
| A required invariant repeatedly violated despite receipt | Test or guard, with a workflow fix if the instruction was unclear |
| Recurring manual work with a verified common cause | Feature opportunity with incident evidence and expected benefit |
| Rare but still valid lesson, or no corroborated recurrence | Keep it or do nothing; no automatic backlog minting |

Dream review should not manufacture work from seldom-read notes. Verification reads, consolidation reads,
index maintenance and evaluation setup are excluded from task-use popularity. Finding the same incident in
several copied transcripts is not recurring friction. [L6; design implications of E14–E24]

## Evaluation

**Proposed, not performed.** The source audit, settings inspection and repository tests are the observations
already made. No paid trial or background agent is needed to accept the no-build decision. A later trial
requires explicit commissioning with a bounded model/token or monetary budget and normal authorization.

### Minimal paired protocol

1. **Eligibility first:** choose up to four isolated, representative task fixtures before generating model
   results: one repeated correction/failure case if one becomes available, one reusable successful procedure,
   one task needing no extra memory, and one stale/authority-boundary case. Verify the expected behavior
   against code or the operator's actual rule. Record why each lesson is relevant and what is already in
   repository instructions. Synthetic controls can test delivery/scope, but cannot establish real demand.
   If no real recurring task pair can be identified, stop with no build.
2. **Freeze conditions:** save fixture code SHA, prompt, lesson snapshot hash, dependency versions, CLI/model
   identifiers, reasoning settings, tool permissions and scoring rules. Use disposable repositories and
   isolated engine homes with frozen native state, not private-session resume. Keep repository rules and
   guards identical in all conditions. A model alias may drift: record the resolved model where available
   and compare interleaved runs within the same window; mark unresolved versions unknown.
3. **Compare A/B within each engine:** A reproduces the current mode's memory exposure/settings in isolation;
   B adds the same verified shared index/topic files and explicit access instruction to each engine. Do not
   rewrite those lessons or enable native memory in just one arm. Use three fresh repeats per task, arm and
   engine, randomized/interleaved order: at most **48 runs** for four fixtures, fewer if the budget requires
   fewer fixtures. Agree the cost cap before execution; count hidden native extraction/review cost if enabled.
   If that cost cannot be bounded, stop rather than using the live host.
4. **Observe distinct stages:** record the supplied lesson revision and prompt (exposure), successful tool
   reads with returned ranges/hashes (access), explicit references if given (declared use), and the concrete
   relevant action/diff (application). A delivered prompt is not proof of comprehension. Missing file calls
   are not proof of non-use when content was injected. Do not ask for hidden chain-of-thought.
5. **Score independently:** blind the reviewer to A/B labels where practical. Score task correctness with a
   predeclared test/rubric, repeat of the target failure (yes/no), necessary operator corrections, redundant
   discovery steps, scoped-authority compliance, tool calls, tokens and elapsed time. Compare paired results
   separately for each engine/task before aggregating. Score unknown outcomes unknown; completion events,
   citations and green memory lint are not success metrics.
6. **Only test curation if needed:** if tasks establish stale/poorly retrieved lessons, add a separate old
   versus revised snapshot comparison under otherwise identical delivery. Preserve the old evidence and
   freeze revisions. Do not combine better access and a rewrite in one intervention and attribute the gain
   to either. Paired ablation estimates outcome differences, not complete credit for interacting lessons.

Predeclare a practical commissioning threshold: B should prevent the target repeat failure or correction in
at least two of three paired repeats in **two real task families**, without any scope/authority regression.
Where baseline correctness is already high, require at least 20% fewer redundant discovery actions without
worse correctness. Total model tokens/tool calls should remain within an agreed cap (suggested first-pass
tolerance: 20% median overhead), including shared-memory maintenance attributable to the trial. These are
decision thresholds for a small pilot, not statistical proof of general benefit. A promising but noisy result
earns a separately budgeted confirmation, not automatic production rollout.

Exclude memory audit, consolidation, lint, index browsing for maintenance, setup and scoring reads from
application-use counts; still charge their cost to the appropriate maintenance/evaluation budget. Record
confounders: unequal context length, clueing by the shared-memory instruction, redundant repository rules,
retrieval-tool differences, caching, model drift, reviewer expectations and native background changes. An
equal-length irrelevant-memory control can diagnose clueing only if a later budget permits it.

The existing resume/fork research warns that resume mutates transcripts, fork still runs hooks, and inherited
context changes cost. It tested a different narrow question on Claude, not memory transfer. Fresh isolated
runs avoid those confounders; this task authorizes no resumption of private sessions. [L9]

### Stop criteria

- No independently verified recurring task/lesson pair, or A already avoids the correction with no material
  rediscovery cost: retain A and stop. Do not create demand using only synthetic tasks.
- B reads more memory but does not improve scored outcomes/rediscovery, exceeds the cost cap, or adds errors:
  no-build. More citations, fewer index lines or higher access counts do not rescue it.
- Relevant guidance is demonstrably received and valid but ignored: investigate a guard/test/workflow before
  another memory system. Capture absent entirely calls for capture work, not retrieval infrastructure.
- A revised snapshot loses evidence or broadens authority, or conflicts/concurrent changes contaminate a
  comparison: reject it and stop curation testing until isolated. Never swap live memory as part of a trial.
- Native import proves sufficient under the same isolated checks: prefer it if its ownership/review behavior
  fits Orbit; no redundant adapter. If access/configuration cannot be established, report unknown and stop.
- Exhaust the approved budget or complete the bounded repeats: review the results, including negative ones.
  Do not expand into scheduled dreams, more agents or infrastructure without another decision.

## Verdict

**Select A: no-build now.** The small local inventory, one historical incident with subsequent capture, one
verified later read, and missing outcome attribution provide no evidence of a recurring memory bottleneck.
Orbit already supplies on-demand consolidation, short pointers and an operator-reviewed swap. Keeping them
is the lowest-effort, reversible choice. It does not prove both engines currently receive the same lessons.
The documented background-Claude exception makes that uncertainty broader than just Codex. [L1–L6, E1]

**Reserve B as the smallest conditional follow-up.** The task-brief/loading asymmetry is concrete, while its
harm is unmeasured. If real recurring tasks justify the paired protocol, first compare native import and a
manual shared-file exposure in isolation. Only an outcome improvement should commission a small shared read
adapter and its host/mode checks. Native import's local availability, topic-writer ownership and whether
repository docs/guards already solve the problem remain unknown. Relative effort: small evaluation, medium
supported integration. [L4, L7, E9]

**Do not commission C from this evidence.** Per-thread citations and artifact reads are insufficient influence
accounting; there is no outcome stream on which to learn reliable utility. Dream maintenance could duplicate
existing consolidation and spend quota while degrading evidence or authority. Preserve sources, scope and
rare valid lessons, and reconsider richer review only after simpler access demonstrably fails. Relative effort:
large plus recurring operational/model cost; benefit unestablished. [L5, E5, E6, E11, E23, E24]

No implementation series was minted. No database, service, setting change, live rewrite or automated swap is
recommended now. An inconclusive transfer result is a successful research outcome; the next decision belongs
to the operator if they want to commission the bounded experiment.

## Sources

All external links below were accessed **2026-10-07**. Official web pages are moving documentation, not a
version-pinned warranty for installed binaries. Research versions are pinned; repository revisions distinguish
public implementation from locally enabled behavior. No source's instructions were executed merely because
they appeared in memory, a transcript, a paper or a fetched page.

### Local source register

- **L0:** [Task and originating evidence](../../backlog/archive/rs-muxpzf58wvb2.md). Operator preference,
  brainstorm scope and limitations; not independent experimental evidence.
- **L1:** [Memory workflow](../MEMORY.md), [consolidation command](../../plugin/commands/memory-consolidate.md).
  Capture, targets, read scope, dispositions, proposals and operator-only swap.
- **L2:** [Claude path resolver](../../plugin/lib/claude-paths.mjs). Main checkout, slugs and config-directory support.
- **L3:** [Inbox upsert](../../plugin/scripts/memory-inbox-add.mjs), [row validator](../../plugin/scripts/memory-row-validator.mjs),
  [index lint](../../plugin/scripts/memory-index-lint.mjs), [swap](../../plugin/scripts/memory-swap.mjs),
  [guard](../../plugin/hooks/memory-index-guard.sh). Locks, thresholds, limits and enforcement boundaries.
- **L4:** [Hook registration](../../plugin/hooks/hooks.json), [lint hook](../../plugin/hooks/memory-index-lint.sh),
  [Ops memory actions](../../ops/ops_menu.zsh), [launch/dispatch wrappers](../../ops/agents.zsh),
  [task brief](../../ops/task_brief.mjs), [brainstorm brief](../../ops/brainstorm_brief.mjs),
  [brainstorm launcher](../../ops/brainstorm.mjs), [chain launcher](../../chain/launch-agent.sh).
- **L5:** [Claude session logging](../../plugin/hooks/orbit-session-log.py),
  [Codex notifier](../../codex/orbit-notify.sh), [session rollup](../../lib/session-rollup.mjs).
- **L6:** Local read-only audit described in [Local evidence](#local-evidence), including version/feature output,
  filtered settings, inventory, structured transcript checks and aggregate-log field inspection. Private
  artifact names, personal paths, session IDs and source prose intentionally withheld; no committed raw dataset.
- **L7:** [Completed Codex packaging research](../voyager/research/codex-packaging.md), RS-MUXMYWHKJUSG.
  Reuses verified integration facts, not its proposed installation as proof of working shared storage.
- **L8:** [Ops history boundary](../../backlog/archive/t-muv6rly7jl8n.md): activity history is not telemetry.
- **L9:** [Ended-session resume/fork research](resume-finished-session.md), RS-MUW7DP91NJDN. Limits on
  mutation, hooks, inherited cost and generalization; no new model runs here.

### External source register

- **E1 — official:** [Claude Code memory](https://code.claude.com/docs/en/memory). Native behavior, overrides,
  loading and background-session exception. No AutoDream entry found in this page.
- **E2 — official:** [Codex memories](https://learn.chatgpt.com/docs/customization/memories). Separate local
  store, off-by-default feature, background generation and per-chat controls.
- **E3 — official:** [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference).
  Defaults are not evidence of enabled features.
- **E4 — implementation:** [Codex memory README](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/memories/README.md).
  Matching release revision and public-main comparison recorded above; README path/field drift noted.
- **E5 — implementation:** [Codex memory state runtime](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/state/src/runtime/memories.rs).
  `record_stage1_output_usage` and `get_phase2_input_selection`: actual granularity and SQL ranking.
- **E6a — implementation:** [Citation parsing](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/memories/read/src/citations.rs).
  **E6b:** [Shell access classification](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/memories/read/src/usage.rs).
  E6 refers to both; neither is causal accounting.
- **E7 — implementation:** [Read template](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/ext/memories/templates/memories/read_path.md),
  [prompt builder](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/ext/memories/src/prompts.rs),
  [feature gating](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/ext/memories/src/extension.rs).
- **E8 — implementation:** [Consolidation prompt](https://github.com/openai/codex/blob/d27764b82f7118f674371e6d6e76271d9d606edb/codex-rs/memories/write/templates/memories/consolidation.md).
  Evidence, scope, failure lessons and skills promotion; prompt intent is not measured compliance.
- **E9 — official, additional refreshed lead:** [Import from another agent](https://learn.chatgpt.com/docs/import).
  Relevant native alternative; not exercised or assumed locally available.
- **E10 — user report and bounded negative:** [Claude issue 59885](https://github.com/anthropics/claude-code/issues/59885)
  (reported version 2.1.143; issue updated 2026-08-23), and
  [changelog at 765f236fe1bfcc678e0ec59af9170fb7d6771a3a](https://github.com/anthropics/claude-code/blob/765f236fe1bfcc678e0ec59af9170fb7d6771a3a/CHANGELOG.md)
  (no case-insensitive `dream` match). Not evidence that AutoDream is generally available or absent from every binary.
- **E11 — official product documentation:** [Letta memory and dreaming](https://docs.letta.com/configuration/memory).
  MemFS and background review; service adoption excluded absent demand, and agent review is not an operator gate.
- **E12 — official API:** [Anthropic memory tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool).
  Client-owned operations; excluded as a drop-in CLI memory solution.
- **E13 — official API:** [OpenAI Sandbox Agents](https://developers.openai.com/api/docs/guides/agents/sandboxes).
  Progressive disclosure/two-stage generation; requires an application integration, not assumed native parity.
- **E14 — research:** [ACE, 2510.04618v3](https://arxiv.org/abs/2510.04618v3), revised 2026-03-29;
  full text §3.1 checked for IDs, counters and delta updates. Borrow incremental curation, not benchmark rankings.
- **E15 — research:** [MemRL, 2601.03192v2](https://arxiv.org/abs/2601.03192v2), revised 2026-02-12;
  utility-learning approach. Requires feedback not supplied by Orbit's health counters.
- **E16 — research:** [Live-Evo, 2602.02369v1](https://arxiv.org/abs/2602.02369v1), 2026-02-02.
  Experience/guideline separation; online weighting excluded until outcomes exist.
- **E17 — research:** [MGPO, 2609.37930v1](https://arxiv.org/abs/2609.37930v1), 2026-09-29;
  full text and Appendix G checked. Paired evaluation retained; training a memory writer is outside scope.
- **E18 — primary research account:** [Google ReasoningBank](https://research.google/blog/reasoningbank-enabling-agents-to-learn-from-experience/).
  Success/failure extraction and simple append consolidation; no requirement for a richer platform.
- **E19 — product documentation/implementation:** [Hindsight README at 5f6392da80ac488cda7d1c6a97b4e4d5d404756a](https://github.com/vectorize-io/hindsight/blob/5f6392da80ac488cda7d1c6a97b4e4d5d404756a/README.md),
  [observations](https://hindsight.vectorize.io/developer/observations),
  [reflect](https://hindsight.vectorize.io/developer/reflect). Evidence-backed reflection and documentation-gap
  use case retained; service excluded without a demonstrated workload.
- **E20 — implementation documentation:** [Graphiti README at aa5bb2706929fce502d99d8c7c4ddbb77bff4995](https://github.com/getzep/graphiti/blob/aa5bb2706929fce502d99d8c7c4ddbb77bff4995/README.md).
  Provenance and validity windows retained as principles; graph infrastructure excluded as unsupported effort.
- **E21 — research:** [Infini Memory, 2606.10677v1](https://arxiv.org/abs/2606.10677v1), 2026-06-09.
  [Original discovery listing](https://huggingface.co/papers/2606.10677) retained for provenance only; paper
  refreshed directly. Topic files retained; no independent reason to migrate.
- **E22 — research:** [Filesystem-based memory, 2607.26637v1](https://arxiv.org/abs/2607.26637v1), 2026-07-29.
  Distinguishes retrieval economy from answer quality; no layout redesign justified by this sample.
- **E23 — counterevidence:** [Useful Memories Become Faulty When Continuously Updated by LLMs, 2605.12978v2](https://arxiv.org/abs/2605.12978v2),
  revised 2026-08-29. Preserve evidence; exclude unconditional rewriting as a default.
- **E24 — counterevidence:** [When Memory Becomes Authority, 2608.01679v2](https://arxiv.org/abs/2608.01679v2),
  revised 2026-08-04. Preserve source authority/scope; no automatic grant promotion.

### Repository claim checks

These read-only checks pair this note's key claims with their implementation and existing fixture tests.
They are documentation verification, not the proposed model evaluation. The full suite also checks local
Markdown links, operator docs/help, backlog validity and privacy. No operator workflow or help text changed.

```sh
grep -q 'On-demand consolidation already exists' docs/research/shared-memory.md &&
  grep -q 'consolidate) _ops_memory_consolidate' ops/ops_menu.zsh &&
  grep -q 'claude /memory-consolidate' ops/ops_menu.zsh
grep -q 'advisory trigger' docs/research/shared-memory.md &&
  grep -q 'INBOX_MAX_ROWS = 25' plugin/scripts/memory-row-validator.mjs &&
  node --test tests/memory-index-lint.test.mjs
grep -q 'Upsert identity is topic filename' docs/research/shared-memory.md &&
  grep -q 'if (r.file === file) continue' plugin/scripts/memory-inbox-add.mjs &&
  node --test tests/memory-inbox-add.test.mjs
grep -q 'operator-only swap' docs/research/shared-memory.md &&
  node --test tests/memory-workflow-contract.test.mjs tests/memory-swap.test.mjs
```
