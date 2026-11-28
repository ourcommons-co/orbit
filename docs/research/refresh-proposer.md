# The REFRESH proposer in Orbit

T-MWKHH02TUUCN, 2026-11-17, from issue #1107. An adopting project's REFRESH has a drafting step: a model proposes
summaries, acceptance criteria and dependency edges, and the operator accepts or rejects each in a picker. The
operator's verdict on it: tune it, it is helpful, but the confidence is always in the high 90s, there are too many
items to judge cold, and if a proposal deadlocks rows again the step is rethought completely, not tuned again.

This note records the decisions made before the step was built into Orbit's built-in REFRESH
(`ops/refresh_propose.mjs`, `ops/backlog_refresh.mjs --propose`; docs/OPS-MENU.md, "The proposal step").

## How the proposer comes into Orbit

**Rebuilt, not ported.** The project's copy reads its own backlog CLI's scan envelope, its dependency dispositions
and its redaction layer, none of which Orbit's built-in backlog has. Orbit's step reads what built-in REFRESH already
holds (the `list --json` rows, the `blockers --json` edges and the piles `piles()` sorts them into) and proposes only
what a built-in task file can hold:

| Proposal | Kept | Where it is offered | Why |
| --- | --- | --- | --- |
| A summary | yes | an open row with no summary body (the unjudged pile's "no summary body", and open rows outside the piles) | A summary is prose: a wrong one costs a re-read, never a stuck row. |
| Criteria, each with a check | yes, narrowed | an unfinished row (not IN_REVIEW) that has a `kind` and no criteria yet: one criterion per required tag of its kind, as one proposal | The backlog lint requires an open task with criteria to cover every required tag of its kind with a checked criterion, so a single drafted criterion on a row without criteria could never be written. A row with no kind is not asked: `backlog_cli.mjs kind <id> <kind>` already adds the template's criteria mechanically. A finished row (IN_REVIEW, every criterion done) gains no criterion at all, since a check drafted after the work is written to pass. |
| A check for an existing criterion | no | | Only finished rows carry a criterion with no check in a pile (unjudged), and a finished row gains no criterion. |
| A `depends_on` edge | yes, guarded | an open row whose own summary or blocked reason names another open row it does not yet depend on | The ledger holds an edge; dispositions and dependency review do not exist here, so an edge is only ever proposed from the row's own words, and code (not the model) refuses every edge that could deadlock. |
| Overlap edges (two rows naming the same file) | no | | The project's overlap search produced most of its pairs and none of its accepted edges was ever needed for a shared file alone; it multiplied the items the operator judged cold. |

What the rework changes, fault by fault:

- **Wrong-way edges.** Code refuses, before the operator sees it, an edge from a member to the initiative that lists
  it (in its `depends_on` or by a link in its body, `delivery_map.mjs`'s membership), and any edge that closes a
  cycle through open rows. The 14-child close-out and the row made to wait on its own umbrella are both this case.
  The rule is re-checked at apply against the fresh ledger.
- **Proposals for a closing row.** Nothing is drafted for the closable pile, and the model's answer is filtered again:
  a proposal for a closing row is dropped with its reason. At apply, a proposal on a row picked to close in the same
  run is refused, whether or not the close itself then applies (the 2026-11-17 case: a refused close, then two
  drafted criteria written to the row).
- **Checks that cannot pass.** A drafted check is scored on two questions code can answer: does it fail today (run,
  for a `grep`/`test` check; else because it names a file the row's spec says it writes that does not exist yet),
  and can it pass after the work (every path it names exists or is one the row's spec says it writes). A check that
  already passes, or names a path neither present nor declared, is marked as a failed check. A shell variable or a
  path outside the repository drops it.
- **Confidence that does not discriminate.** The model is never asked for a probability; see below.
- **Re-contextualising.** Each picker item is a card that says what the row is about, what the change does, the
  row's own words it rests on, each check and its result, and what accepting and rejecting do. The mechanical
  changes (close, unblock) are one group, accepted with one keypress as before; proposals are a second picker that
  starts with nothing selected, best evidence first.
- **Redaction.** The project redacts identifiers before the request leaves, so its drafter wrote checks blind. Orbit's
  step sends the task text to the same Claude login every Orbit session already reads the backlog with, in one
  isolated turn with no tools (`CLAUDE_ISOLATION`), so nothing is redacted and nothing new leaves the machine.

## The design map on confidence scoring

Consulted 2026-11-17 (session 636e6b7a). Queries and verdicts:

| Query | Entry | Verdict |
| --- | --- | --- |
| project map: "what broke when REFRESH proposals added dependency edges" | PHF19C2D862383A6350DE6-S1-VERDICT_SCREEN_EVIDENCE_FIRST | **applied**: each card shows the row, the change and its evidence before the accept/reject line. |
| all, hybrid, reranked: "Prefer checkable evidence over an agent's self-reported confidence probability when scoring proposals" | DAI-05A-CONFIDENCE_SCORES_UNINSPECTABLE | **applied**: "do not rely on LLM confidence percentages as the trust signal ... confirm every displayed confidence figure has a documented, user-checkable basis". The score is a tally of named checks, each shown with its result; `unverified` where none could run. |
| same query | LLMF-05B-INDEPENDENT_VERIFIER_NOT_SELF_CRITIQUE | **applied**: "add a verifier only where it has independent checks". Every check consults the ledger, the tree or the check's own exit, never the draft's reasoning; no second model re-reads the draft. |
| architecture-and-boundaries: "Keep an advisory model step outside the write path so a failed call leaves the deterministic flow working" | LLMF-14A-LLM_SEMANTIC_EDGE_DETERMINISTIC_CORE | **applied**: the model proposes; code filters, scores and (after the operator accepts) writes, re-validating at apply. A failed call leaves REFRESH on its plain piles. |
| ai-engineering-and-agents: "Do not trust an LLM judge's verbalized confidence; calibrate it against labelled outcomes" | nothing that fit (belief-updating and routing-cascade mechanisms) | none found |
| interfaces-and-apis: "Present each item for review with enough context to decide without other context" | nothing that fit (protocol rules) | none found |
| testing-and-verification: "Prefer a check that fails before the change and passes after it over one that only checks shape" | nothing that fit | none found |

The map's verdict, then: a self-reported probability is not a trust signal, and a judge earns a place only with
grounds independent of the draft. The project's numbers agree: 74 of 74 offered proposals were accepted across six
close-outs at confidences in the high 90s, and about 5 of its 18 accepted criteria were later ruled wrong, so
neither the number nor the accept rate separated good from bad.

**What confidence is here.** A proposal's confidence is the list of checks code could run on it, each pass, fail or
not run, and a label from them: `checked` (at least one passed, none failed), `N of M checks failed`, or
`unverified` (nothing could be checked, which is honest for most prose summaries). Proposals are ranked by it:
failures sink an item below every unverified one, passes lift it. The checks:

| Proposal | Check | Pass | Fail |
| --- | --- | --- | --- |
| any | the quote is in the row's record | (required: a quote not in the record drops the proposal) | |
| summary | grounded | every task id and path it names is in the row's record | it names one the row never mentions |
| summary | adds to the title | | it only restates the title |
| criteria | fails before the work | the check exits other than expected today (run for `grep`/`test`), or names a declared output not yet present | it already passes, so it cannot tell the work was done |
| criteria | can pass after the work | every path it names exists or is declared in the row's spec | it names a path neither present nor declared |
| edge | the target is open | the prerequisite is TODO, IN_PROGRESS, IN_REVIEW or BLOCKED | it is DEFERRED: the row would wait on parked work |
| edge | the row's words say it waits | the sentence naming the prerequisite says the row needs, waits on, or comes after it | the sentence lists the id with its status, or calls it related, a follow-up or something that comes after this row |

"The quote supports the proposal" is the check code can only approximate: these tests are falsifiable proxies, and
a found quote is required but never counted as support on its own (below).

## Where Jev fits

Evidence, gathered 2026-11-17:

- Jev has never been measured as a dependency judge; the pilot that would have compared it with the default model on
  that question was skipped.
- In its first routing pilot its top confidence bucket was the least accurate.
- docs/plans/target-architecture.md admits a decision model only where "a wrong confident answer costs a wasted call,
  not a hidden regression". A wrong dependency edge is a deadlock: a hidden regression.
- [jev-citations.md](jev-citations.md): on 48 held-out pairs, Jev certified 18 of 20 supported claims and none
  falsely; and "a quote found verbatim is not evidence of support": a found quote certified 46 claims, 28 of which
  the cited section does not support. The project's proposer accepts a proposal on exactly that test (its quote
  appears in the record), so its grounding rule never showed support.

**Where it does not fit.** Not as the dependency judge (unmeasured there, and the question it would answer is the
one a confident wrong answer turns into a deadlock). Not as the confidence score (its own calibration is weak, by
its provider's notes and by the routing pilot). Not as a gate on anything the step writes. The step therefore has no
`--dep-judge jev` option, and the found quote is a precondition, never counted as support.

**Where it may fit.** The one use the citation evidence points at is advisory and is a different question: does a
row's recorded acceptance evidence support the criterion it claims (a claim, a section, a support label, as the
citation probe measured). That would be a column beside the closable pile, not part of the proposer. It is untested
on that task: it needs an audit run on real close-outs (labelled by the operator, thresholds frozen on a development
split, as the probe did) before it is shown, and it gates nothing even then. Not built here.

## The stop condition

From the issue: if a proposal causes another deadlock after this ships, the step is rethought completely, not tuned
again. The edge rules above are the whole defence; a deadlock that gets past them means this design failed, and the
next step is to drop edge proposals or the step, not to add a rule.
