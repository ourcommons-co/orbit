# Morse operator surface: implementation checklist

[Documentation index](../README.md) · [Specification](../research/egm-morse.md) ·
[Adversarial review](../research/egm-morse.socrates-claude.md)

Operator authorization (2026-11-16): preserve the plan, create a durable checklist, then implement.
This supersedes the specification's earlier documentation-only boundary. No push, PR, merge, installation
or changes to the running project host are authorized. All runtime verification uses isolated fixtures.

## Scope and resolved contracts

The first release includes the operator panel, safe answering, background setup/start/stop, guidance and
the dedicated conversation. Implementation slices are dependencies, not separate release promises.
EGM comprehension remains advisory; unsupported document-only isolation is explicitly unavailable.
The existing quality-contract tasks remain authoritative; this work creates no competing quality gate.

Implementation decisions under the approved scope:

- Operator activation and effective stage are local durable state. Repository settings are compatibility
  defaults and an authority ceiling when explicitly configured. Setup never edits tracked config, silently
  renews a grant or changes the installed host. The first setup uses observe and records the displayed grant;
  advancing the stage is an explicit operator settings action. Existing foreground hosts remain observable.
- Journal format 2 is independent of the unchanged worker wire version 1. New readers replay v1 records;
  all new writes/checkpoints use v2 so old readers fail explicitly before and after compaction.
- One atomic turn reservation per project covers question reasoning, conversation and selected reviews.
  Reservations count immediately; crashes consume the attempt and retain unknown usage. Active reservations
  expire at the bounded deadline. Unknown dollar usage blocks further inference under a finite dollar limit
  for its rolling window; operator answers and reading remain available. Do not claim unknown means free.
- Conversation uses a tool-free bounded project snapshot: status, task references, recorded decisions,
  active guidance and explicitly attached text. Conversation cannot execute model-proposed actions. Recording
  guidance and answering questions are explicit operator UI actions routed through the same broker.
  Discussion transcripts live outside the frequently loaded journal; recent history/summary are bounded.
- A valid current suggestion matches question, grant and effective guidance revisions and valid options.
  Observe never repeats a valid completed suggestion automatically. UI submissions bind question revision,
  decision and suggestion identity plus options. Validate atomically; changed views refresh without applying.
- Option questions accept only listed choices; free-text items accept text. UI uses item positions; the legacy
  wire format stays text-keyed, rejecting ambiguous duplicate questions/options or comma-bearing multi-choice
  labels rather than silently delivering a different answer. General wire-format expansion is not required.
- Answer/close is allowed for open/proposed/escalated questions and pending unapplied decisions, against the
  reviewed token. Delivered/applied/uncertain answers require explicit correction, a new revision and warning
  that earlier delivery cannot be undone. Closed/cancelled/stale questions refuse ordinary answers and late
  receipts. Deliberate correction preserves prior decisions and receipts.
- Guidance uses a trusted, bounded section with record provenance; worker material stays untrusted data.
  Adding/withdrawing/expiring guidance invalidates pending model proposals and undelivered model decisions.
  Delivered/applied decisions remain history requiring correction. Reuse requires equal applicable guidance.
  Explicit replacement records supersession; potential conflicts are shown for operator review. The complete
  applicable serialized guidance section must fit 4,000 characters within 24,000 total data characters.
- Process health uses PID plus process birth identity, readiness and progress. Heartbeats use an atomic status
  file, not journal ticks. Freshness allows the declared turn deadline plus grace. No unverified PID is killed.
- Activity keeps the last 500 meaningful events across compaction. An idempotent evidence projection/outbox
  retains model/config/context, decisions, receipts, unknown usage and later outcomes before source pruning.
  Router reads this projection without treating receipt, override or silence as correctness or qualification.

## Reference lock

Use the existing Ops design system (docs/STYLE.md), FOR YOU and existing terminal pickers. Shared semantic
colors, concise headers, arrow-key selection, explicit action confirmation, narrow layouts and NO_COLOR
are required. Red means input only. No web interface or new visual language is introduced. Preserve selection
while new activity arrives; show an indicator instead of moving the reader. Validate with terminal fixtures.

## Checklist

- [x] Preserve specification and Socrates review in repository documentation.
- [x] Record implementation amendments and dependency order in this checklist.
- [x] A. Foundation: journal/checkpoint compatibility, bounded activity, evidence retention, atomic turn reservation.
- [x] B. Broker: current suggestion, safe operator submission token, transition rules, validation and late receipts.
- [x] C. Host: owned process identity/health, immediate startup acknowledgment, background duplicate/retry/stop.
- [x] D. Guidance and context: operator records, expiry/withdrawal/replacement, budget and invalidation, valid section assembly.
- [x] E. Conversation: named persistent discussions, bounded inference/context, explicit operator actions, restart continuity.
- [x] F. Operator surface: shared projection, Morse Ops destination, answer picker, activity, sessions, setup and settings.
- [x] G. Review/evidence: two advisory review modes with isolation receipts, Router reporting and compaction-safe export.
- [x] H. Documentation/help/changelog, coverage mappings, affected tests and terminal verification.
- [x] I. Final local commits and evidence summary; no publication or installation.

Dependencies: A precedes new records; A+B+C+D precede F's complete behavior; D precedes E; G's retention
foundation ships in A, while its report/review consumers finish after E. H runs throughout and after the final
change. Keep boxes unchecked until implementation and relevant checks pass.

## Required deterministic checks

- v1 replay; old-reader refusal of v2 journals and compacted checkpoints; torn tail and transaction integrity.
- Atomic concurrent reservations; interrupted/expired turns; unknown cost; human answering after limits.
- Observe across repeated ticks; changed suggestions with unchanged question revision; every question shape.
- Concurrent operator/host answers, changed options, close races, explicit corrections and late receipts.
- Empty startup; duplicate background starts; failed readiness; stale/reused process identity; foreground attach;
  panel exit versus host stop; workers preserved; revoked/expired grants never renewed by retry.
- Guidance scope/expiry/withdrawal/replacement, contradiction review, exact budget limits and reuse invalidation.
- Chat restart, bounded transcript, no model-attributed operator action, no tool or authority escalation.
- Review receipts distinguish document-only and linked context, malformed/stale/unsupported reviews fail clearly.
- Export retry/deduplication and compaction while export is pending; activity history survives compaction.
- Keyboard-only single/multiple/text answers; explicit review before submit; stable selection, narrow and NO_COLOR.

## Evidence and continuation

Initial documentation checks: 92 tests passed (durable-plan-docs, handoff-docs, operator-docs).
The review identified 14 findings. M-01–M-14 are addressed by the contracts/checks above; their implementation
is tracked by the checked slices above and the remaining final verification below. Conversation budget sharing and first-release
conversation were already approved, so the review's suggestions to reopen/defer those are not adopted.

Run `bin/orbit test affected` and its listed `node --test` files after the final change. Do not run the entire
suite locally. Record actual test results here as slices complete. CI suite-green remains pending until a
future authorized PR; local checks never supply that evidence.


### Implementation evidence

- Core regression run: 116 tests passed across Morse, Router reporting and the runtime coverage inventory.
- Fifteen new deterministic operator tests cover migration/compaction, concurrent reservations, unknown cost,
  repeated observe ticks, stale answers and close races, corrections, scoped guidance, conversation persistence,
  review receipts, local setup, process health, a real isolated background host, keyboard input and provider timeout.
- A real terminal exercise with NO_COLOR completed single-choice, multiple-choice and editable text answers,
  reviewed the combined submission, and saved the exact selected values. Arrow/Space/Enter navigation and raw-mode
  restoration were observed. No live provider was invoked.
- ShellCheck passed for the shell view; zsh syntax validation passed for the menu. The repository scan and
  whitespace checks passed. Coverage mappings include every new runtime module.
- The broader affected run completed 1,908 tests: 1,882 passed and 26 failed initially. Missing lockfile
  dependencies were restored with `npm ci`; menu/glossary expectations were updated for Morse. Every failed
  case (including files that initially could not load) subsequently passed in the focused reruns below.
- Dependency rerun: 111 passed across adopt, colour-rule, freeze, install, maintain-tick and mirror-workers.
  Documentation/help/terminal/repository-scan rerun: 121 passed. Additional selected checks: 77 passed across
  brand, durable-plan capability/initiative/provider docs, Morse operator/attention, operations-list, menu
  sections and coverage inventory. These counts overlap other runs and are not a unique-test total.
- Final menu regression checks passed (6 existing row/preview cases and 2 availability/UNBLOCK cases).
  Final operator/attention checks passed 19 tests; shared output style/keyboard checks passed 10 tests.
- Router's cold-report fixture exposed a missed directory notification on macOS despite successful publication;
  its readiness test now observes the published file directly. The core regression run above includes that fix.
- The final affected selection contains 62 test files, all covered by the broader run and relevant reruns.
  Tests ran with `node --test` from the repository root, with `--test-concurrency=4` for the broader selection
  and `--test-name-pattern` for the final menu/style regressions. No local full-suite run was used.
- The preserved plan/review/checklist is committed locally as `e816d2ec`; the implementation and this evidence
  are recorded in the following local implementation commit. Nothing is pushed, installed or activated in a
  running project. Journal v2 deliberately requires the new reader once written; worker wire v1 is unchanged.

Socrates finding disposition: M-01 storage version precedes new events; M-02 valid suggestions stop repeated turns;
M-03 reviewed tokens and correction/close transitions; M-04 local settings with repository policy ceiling;
M-05 process birth/readiness/progress; M-06 atomic project admission and conservative unknown usage;
M-07 bounded durable conversation; M-08 complete guidance and section assembly; M-09 pinned rubric/receipt hashes;
M-10 explicit bare/API isolation or an unavailable document-only review; M-11 retained activity/evidence outbox;
M-12 one first release including conversation; M-13 discovered versus enrolled sessions without invented history;
M-14 executable fixture tests and terminal exercise. Live-provider qualification and CI suite-green remain unclaimed.
