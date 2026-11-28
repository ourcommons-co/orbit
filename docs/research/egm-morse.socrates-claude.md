# Socrates (claude) on egm-morse.md

Profile: morse-readiness-20261116. SHA-256: 95de871f1bd75e5e11a6acd56e4b4803a42a1a72e848349bfa8ab26131b61ddb. Skipped parts: none.

One critique turn, 2026-11-16 03:32 UTC, 5.9 min, read-only in <checkout>.

# Morse specification review: is it ready to implement, and is the slice order right?

## Verdicts

**Specification sufficiency: not ready to implement as a whole.**

- **Slices 1–2** (projection, panel, answers) can go to detailed design now. They need amendments M-01 to M-03 before a builder can deliver them without making scope decisions.
- **Slice 3** (setup and lifecycle) is **blocked on a product decision**. The document relies on a config writer that doesn't exist, and on stage authority living in repository config (M-04).
- **Slice 4** (guidance and conversation) is **blocked on product decisions**: which model profile and context the conversation uses, and how it shares the budget (M-06, M-07). Guidance alone can go to detailed design once M-08 is fixed.
- **Slice 5** (EGM review adapter) is **blocked on an isolation/billing decision** (M-10).
- **Slice 6** (Router evidence) is **blocked on a design decision**: Router has no place to send Morse evidence to (M-09).

**Sequencing: the intent is sound but the dependencies are inverted in three places.**

- Journal versioning arrives in slice 6, but slices 1, 3 and 4 add new record types first (M-01).
- Section-based context assembly is in slice 6, but slice 4 needs it (M-08).
- Health evidence is in slice 3, but the slice 1–2 panel already has to display health (M-05).

Section 7 (lines 620–624) partly acknowledges the second and the export ordering. It doesn't move them into the slice contracts. The definition of the first release contradicts itself (M-12).

I checked what the document says about current behavior and it is accurate. The attention projection omits `multiSelect` and uses the latest proposal. The operator branch never checks `expectedRevision`. `promptFor` clips the whole payload. Missing cost defaults to zero. The pruning windows are as described. The gaps below are what the document doesn't specify, not mistakes about what exists.

## Findings

### M-01 · Blocker · Journal versioning comes last but is needed first

**Document:** §2 l.85, §4 l.263, §6.6 (last two paragraphs), §7 table row 6.

**Code:**
- `lib/morse/store.mjs:59,64` rejects any record whose `v` isn't exactly `CONTRACT_VERSION`.
- `:125` throws on unknown record types.
- `:144` checks only the checkpoint's `v`.
- `:216` writes the whole reduced state into the checkpoint.
- `CONTRACT_VERSION` is also the wire version for questions, proposals and sessions (`lib/morse/broker.mjs:27,106`).

**Failure:** Slice 1 adds turn start/finish records, slice 3 adds host identity, slice 4 adds guidance and discussions. Without a version bump, two things break:
- An older reader rejects the whole journal. FOR YOU becomes "journal unreadable" and workers can't ask questions during a rollback.
- Once compaction runs, the new data moves into `checkpoint.json` under the same `v`. An old reader then loads `state.guidance` and ignores it. That is exactly the "silently ignore guidance" outcome l.263 forbids.

With a version bump instead, the current strict-equality reader rejects all existing v1 records, and the worker wire contract changes too.

**Smallest fix:** Put this in a slice 0 that ships before or with slice 1:
- A journal-format version separate from `CONTRACT_VERSION`.
- Readers that accept every known format.
- A checkpoint that carries its format and a list of required features.
- A rule that the first record of a new type atomically raises the format marker.
- Acceptance: an old reader refuses a v2 journal *and* a v2 checkpoint, and a new reader replays v1 unchanged.

### M-02 · High · Which suggestion is "current" is undefined, and observe mode re-runs reasoning

**Document:** §2 l.98, §4 l.225–226, §6.3 l.444–445 and l.459.

**Code:**
- `lib/morse/host.mjs:144` processes `proposed` questions again on every tick.
- In observe stage (`:175`), each question gets a second turn (`:158–165`). The next tick escalates it at `:160` with the misleading reason "2 reasoning attempts without an answer".
- Proposals don't advance the revision (`store.mjs:100`).

This comes from reading the code. `tests/morse-host.test.mjs:101` only exercises one tick.

**Failure:**
- In the default stage every question costs two turns. The suggestion can change between them with the revision unchanged.
- "The picker holds the revision it displayed" therefore can't detect a changed preselection.
- `attention.mjs:12–13` marks `proposed` questions as needing the operator while Morse is about to reason again.

**Smallest fix:**
- Define the current suggestion: the latest proposal whose `question_revision` matches, whose grant revision (and later guidance revision) is current, and that passes `answersFit`.
- The submission carries the proposal's identity when the operator accepts a suggestion.
- Recommended default (a routine builder choice): never re-reason a question that already has a current valid suggestion.

### M-03 · High · Answer, close, correction and late-receipt rules are unspecified

**Document:** §2 l.104–108, §6.3 l.447–453.

**Code:**
- An operator `decide` on a question Morse already decided silently supersedes it (`broker.mjs:186–188`). This includes `delivery: delivered`, where the worker may already have read the inbox notice (`host.mjs:103–106`).
- `close` (`broker.mjs:226–236`) has no revision check and closes decided or delivered questions.
- `recordReceipt` doesn't check question state (`:197–207`). A late `applied` receipt can turn a closed question into `resolved` (`store.mjs:105–111`).
- Operator answers are never checked with `answersFit`. `respond` accepts any text for an item that has options (`ops/morse.mjs:255–260`).
- Answers are keyed by question text, and multi-select answers are joined with `", "` (`reasoning.mjs:101`). Duplicate item text or option labels containing commas collide.

**Failure:** "Atomic stale-view rejection" has no defined set of allowed state transitions. A builder must decide product semantics, such as whether answering after delivery counts as superseding or correcting.

**Smallest fix:**
- A state table: (state × delivery) × {answer, accept suggestion, close, correct} → allowed / refused / new revision.
- A submission token: question id, revision, decision sequence, suggestion identity, and options hash.
- Receipts refused for closed questions and for superseded revisions.
- Operator answers validated; answers keyed by item index or `id` rather than text.
- One **operator decision**: whether free text is allowed on an item that has options.

### M-04 · Blocker (product) · There is no config writer, and stage authority lives in the repository

**Document:** §2 l.121–129, §6.4 (setup and stage paragraphs).

**Code:**
- `plugin/lib/config.mjs` only reads and validates config. The CLI offers `orbit config check|get|env` (`docs/CONFIG.md:489–491`).
- `.orbit/config.json` is tracked in git; `ops/router_severity.mjs:100` reads it at commits.
- `morse.enabled` and `morse.stage` are stored there (`docs/CONFIG.md:105`, `lib/morse/session.mjs:13–17`).
- The setup grant would be `projectLeadGrant`. It allows every action class except transfer and has `valid_until: null` (`lib/morse/grant.mjs:18–25`).

**Failure:**
- "Use the existing project configuration writer" (l.123) has no referent.
- "Start Morse" means editing a tracked main-checkout file: either a dirty `main` or a PR.
- Any merged PR that changes `morse.stage` widens Morse's effective authority under the standing grant. That breaks l.129 ("a deliberate settings change with the changed authority shown").

**Operator decision:** Where do `enabled` and the effective stage live?
- Option A: a machine-local operator switch, following the `orbit yolo on` precedent in `lib/yolo.mjs`.
- Option B: inside the grant record, with repository config acting only as a ceiling.

A second decision: should the setup sheet record a grant limited to suggestions, rather than the broad project-lead grant?

### M-05 · High · Health evidence arrives after the panel that displays it

**Document:** §2 l.89 and mock-up l.55–63, §6.4 state table.

**Code:**
- The host record has only a pid and `state` (`store.mjs:76,87`).
- `startHost` checks liveness by pid alone (`host.mjs:29`).
- A reasoning turn can run up to 5 minutes (`reasoning.mjs:10`).
- The ownership-receipt convention already exists: pid plus `ps -o lstart` (`lib/router/children.mjs:35,78–80`).

**Failure:**
- Slices 1–2 show **Running** from the very field l.89 calls insufficient.
- Writing a progress heartbeat into the append-only, fsynced journal every tick inflates it and triggers compaction (`store.mjs:214`). The document doesn't say where progress is stored.
- "Unresponsive" has no freshness rule, so a 5-minute turn looks hung.

**Fix:**
- Move process identity, readiness and progress into slice 0/1, stored in a host status file outside the journal.
- Specify freshness as a formula, e.g. `max(2 × interval, turn deadline + grace)`, plus a readiness deadline.
- Alternatively, have slices 1–2 label the state "recorded as running (unverified)" and omit Start/Stop until slice 3.

### M-06 · High · Turn admission and budget accounting are not atomic

**Document:** §5 l.284, §6.2 l.403–404.

**Code:**
- `budgetAllows` checks usage outside the lock (`grant.mjs:61–68`).
- Usage is recorded only after the turn finishes (`host.mjs:161–165`).
- Unknown cost is recorded as $0 (`reasoning.mjs:80`).
- Without a grant, the budget falls back to `DEFAULT_LIMITS` while `authorize` fails.

**Failure:**
- A conversation turn in the panel process and a host tick can both pass the check, exceeding 20 turns per hour.
- The $10/day cap never trips when cost is unknown.
- Conversation can use up the allowance that answering questions needs.
- Where chat inference runs (host or panel) is unstated.

**Fix:**
- Make the slice 1 `turn.started` record a reservation written under the journal transaction. It carries purpose (question / conversation / review), a deadline and the executed configuration.
- `turn.finished` settles usage, marking cost as known or unknown.

**Operator decisions:**
- Does conversation share the coordinator's allowance, or have its own share or reserve?
- Does chat require a live grant?
- Does unknown cost count against the dollar cap?

### M-07 · Blocker (product) · Conversation profile, context and storage are undefined

**Document:** §3 l.154–161, §4 l.230–235, §6.2 l.399–404.

**Code:**
- Nothing in `prune` handles transcripts (`store.mjs:166–177`).
- The checkpoint is reloaded on every lock-free surface read (`store.mjs:229–235`; `attention.mjs:37–40`).

**Failure:**
- None of the four isolation profiles is the conversation's.
- "Develop a specification" and "explain existing decisions" need project data. The tool-free profile can't ground a spec in source; a repository-aware profile changes the isolation and data boundary.
- "Selected history" (l.401) and the size of the summary have no limits.
- Transcripts stored in the journal would grow the checkpoint without bound, slowing every FOR YOU refresh.

**Operator decision:** Which profile does the conversation use?
- Recommendation: tool-free, over a deterministic project snapshot (status, decisions, guidance, named task bodies), with an explicit "attach" action for files.

**Routine builder choice, once decided:**
- Transcripts in a per-discussion file outside the journal.
- The journal holds only discussion identity, summary revision and operator action records.
- An explicit budget for recent turns plus summary.

### M-08 · High · Guidance placement and invalidation depend on unscheduled work

**Document:** §3 l.181–185, §6.2 l.418–427, §7 l.621–623.

**Code:**
- `promptFor` tells the model that nothing inside the DATA block is an instruction (`reasoning.mjs:44`), then clips that block at 24,000 characters (`:50`).
- Proposals carry `grant_revision` but no guidance revision (`:84–85`).
- `knownAnswer` reuses an answer keyed only by task and text (`triage.mjs:73–80`).
- `revise` drops an unapplied Morse decision (`store.mjs:116`).

**Failure:**
- Guidance placed inside DATA is explicitly disclaimed; guidance placed there can also be clipped. Either way, l.183 ("never silently omitted") fails until section assembly exists, and that is listed in slice 6.
- Existing resolved answers have no guidance revision, so whether they may be reused is undefined.
- "Invalidate pending proposals" doesn't say whether a decided but undelivered answer, in answer stage, is revoked.

**Fix:**
- Move mandatory-section assembly into slice 4.
- Put guidance in a trusted instruction section, labelled as operator guidance.
- Record a guidance revision on proposals and decisions; reuse an answer only when the effective guidance revision is equal.
- Pre-guidance answers count as revision 0. A builder default is fine: don't reuse them once applicable guidance exists.
- **Operator decision:** does new guidance revoke undelivered Morse decisions?

### M-09 · Medium (blocks slice 6) · Router has nowhere to export to

**Document:** §4 l.245–259, §6.6.

**Code:**
- Router reports come from launch-log rows. Their `site` must be one of interactive, batch, headless, unattended or child (`lib/router/launch-log.mjs:186`).
- Episode keys assume a task or run (`lib/router/report.mjs:27–30`).
- No file in `lib/router` mentions Morse.
- Morse picks its model directly (`ops/morse.mjs:161`), bypassing Router selection and the shared paid ledger.

**Failure:** "Acknowledgment after the destination accepts" assumes a store that accepts events, which doesn't exist.

**Fix (design decision):**
- Either a new Morse evidence log that the Router report reads, or a new launch-log site, with a schema.
- An outbox in Morse state, kept until acknowledged.
- Each new record type declares its pruning rule in the slice that introduces it, not in slice 6.

### M-10 · Medium (blocks slice 5) · Document-only review can't succeed under current isolation

**Document:** §3 l.200–208, §6.1 receipt paragraph, §6.5 first paragraph.

**Code:**
- The isolation flags don't set a working directory (`reasoning.mjs:13,58`).
- Socrates already goes through Router with `role: 'review'` (`ops/socrates.mjs:143`), so that reuse is real.

**Failure:**
- §6.1 says unsupported isolation cannot produce a successful receipt, and §6.5 forbids silently switching to `--bare` billing. So under subscription login, document-only comprehension may never succeed.
- It is uncertain whether an empty working directory plus `--setting-sources ''` excludes user-level memory; I did not verify this.
- No entry point or result surface is specified.
- RS-MW1GTSV1HZL1 (`backlog/rs-mw1gtsv1hzl1.md:17,46`) defines gates for *creating tasks*, not for reviewing documents. "Within existing quality-gate work" assumes a fit that task doesn't declare.

**Operator decision:** Either accept API billing for document-only comprehension, or ship that mode as unavailable until a probe qualifies another isolation method.

### M-11 · Medium · Activity history disappears at compaction

**Document:** §2 l.85–87, §6.3 l.465–468.

**Code:** Compaction truncates the journal (`store.mjs:217–218`), and the reduced state keeps no event history.

**Failure:** Scrollable Activity history and "keep settled events visible" have no data source after compaction.

**Fix:** A bounded activity log in the state, with a declared retention period.

### M-12 · Medium · The first release is defined two ways

**Document:** l.15 ("useful operator surface alongside the conversation") versus l.282 and l.620–622 (slices 1–3 first). The mock-up at l.63 shows Start/Stop in the slice 2 panel, before slice 3 exists.

**Fix:**
- State that Release 1 is slices 0–3 and the conversation comes in a later release.
- Slice 2 hides lifecycle controls until slice 3 ships.

### M-13 · Low · "Started before Morse was enabled" can't be derived

**Document:** l.141, l.476.

**Code:** Nothing records when Morse was enabled.

**Fix:**
- Use "Not connected to Morse" with the generic recovery advice.
- Join discovered sessions to enrollments only on provider session id (`ref.native`, `broker.mjs:27`).

### M-14 · Medium · The acceptance list names topics, not failure boundaries

**Document:** §5 l.288–305.

**Missing cases:**
- A crash between `turn.started` and `turn.finished`.
- An operator submission racing a host `decide` in the same tick.
- A late receipt after close or supersession.
- A downgrade against a v2 checkpoint.
- Compaction while evidence is unexported.
- Two panels pressing Start at the same time.
- An observe-stage question across two ticks.

**Fix:** Add these as deterministic fixture scenarios under the slice that owns each boundary.

## Slice readiness and dependencies

| Slice | Readiness | Hidden prerequisites | Blocking decision |
|---|---|---|---|
| 0 (new): format version, turn reservation, host status | Detailed design | — | Unknown-cost rule (M-06) |
| 1: Projection and activity | Detailed design | 0; current-suggestion rule (M-02); activity retention (M-11) | — |
| 2: Panel, answers, sessions | Detailed design | 1; broker transition table (M-03) | Free text on items with options |
| 3: Setup and lifecycle | Blocked | 0 (identity/progress); no config writer | Where stage/enabled live; scope of the setup grant (M-04) |
| 4a: Guidance | Detailed design | 0; section assembly moved from 6; guidance revision on proposals | Revoking undelivered decisions (M-08) |
| 4b: Conversation | Blocked | 0 (reservation); 4a; store outside the journal | Profile/context; budget share; grant requirement (M-06, M-07) |
| 5: EGM adapter | Blocked | Router review role (exists); independent of 1–4 | Isolation vs. billing; entry point (M-10) |
| 6: Router evidence | Blocked | 0; per-record retention rules declared earlier | Export destination and schema (M-09) |

Corrected order:

```text
0 format/version + turn reservation + host status file
├─► 1 projection/activity ─► 2 panel/picker/sessions ─┐
├─► 3 setup/lifecycle  [after M-04 decision] ─────────┴─► Release 1
├─► 4a guidance + section-assembled context ─► 4b conversation [after M-07] ─► Release 2
├─► 6 Router export [after M-09; outbox before any exported record is prunable]
5 EGM adapter: parallel track after M-10; advisory until RS-MW1GTSV1HZL1 lands
```

Guidance and conversation should be split. Guidance is smaller and needed by the conversation's "record guidance" action. The conversation carries most of the open product decisions.

## Minimum amendments before implementation

**Operator decisions:**
1. Where `morse.enabled` and the effective stage live, and whether setup records a grant limited to suggestions (M-04).
2. Whether conversation shares the reasoning allowance, whether it requires a grant, and how unknown cost counts against the dollar cap (M-06).
3. The conversation's model profile and context source (M-07).
4. Free text on items that have options, and whether new guidance revokes undelivered Morse decisions (M-03, M-08).
5. Billing versus isolation for document-only review (M-10).
6. Release boundaries (M-12).

**Specification to add (builder-level once the decisions are made):**
- The journal and checkpoint versioning contract, as slice 0 (M-01).
- The answer/close/receipt transition table and the submission token (M-03).
- The definition of the current suggestion, and observe-stage re-reasoning (M-02).
- Where host status is stored, and the readiness and freshness formulas (M-05).
- Turn reservation records (M-06).
- Where guidance goes in the prompt, and its revision fields (M-08).
- Activity retention (M-11).
- The Router export destination and schema (M-09).
- Boundary acceptance fixtures (M-14).

**Routine builder choices:** function names, panel layout details, the exact transcript budget, the file format for host status, and how to word the plain-language labels.

## Parts that are already sound

- Keeping the decision and its delivery separate, and fencing writes from a superseded host generation (`broker.mjs:118–121`).
- Stop returns waiting questions to the operator without killing workers (`host.mjs:40–49`).
- An unreadable journal is never shown as an empty queue (`attention.mjs:36–41`).
- The four-profile isolation framing, and refusing to call Socrates zero-context.
- The document's own diagnosis of existing gaps (§6.3 and §6.5), which matches the code.
- Not proposing model trials or automatic promotion.
- Keeping the EGM plugin out of Socrates profiles.
