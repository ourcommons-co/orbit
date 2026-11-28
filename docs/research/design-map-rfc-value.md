# Do RFC entries improve exact normative answers?

RS-MV8S57I9WI22. Research only; no production or corpus change.

## Pre-registered

Registered on 2026-10-24, before any evaluated model answer. Freeze this section and the question
manifest in git before the pilot. Record that commit with the results; amendments after exposure
require a new study, rather than replacing questions or thresholds here.

### Questions and headroom gate

Read the configured assembled map and the existing RFC text sources read-only. This study needs
the RFC intake, which is absent from the original book-only retrieval corpus. Do not change or
evaluate the original frozen corpus, its dev questions, or unit 8's already exposed held-out benchmark.

Eligible entries have an RFC citation, are not deprecated, have exactly one uppercase normative
requirement phrase in their directive, and that phrase equals their requirement field. The entire
directive, after whitespace normalization, must occur verbatim in its cited source lines. Exclude
PROCEDURE entries and entries without that exact source support. Record the eligible roster and
all source/entry hashes. This deliberately measures requirement strength, including negation;
it does not cover every exception, condition, or loosely paraphrased entry.

Rank eligible entry codes by ascending SHA-256 of UTF-8
`JSON.stringify(["rfc-value-20261024-v1", code])`, breaking ties by byte-sorted code. Select the
first forty without replacement: the first ten are the pilot, the remaining thirty are the reserved
paired evaluation. No difficulty screening, replacement after an answer, or additional pilot.

Each question names the RFC and section, includes the entry's applicability context, and asks for
the exact uppercase requirement phrase missing from its source-supported clause. Remove normative
phrases from the applicability context too. Preserve the rest of the clause, including exceptions.
The answer key is the phrase at the removed location, verified against the original RFC source.
Freeze the complete forty-question manifest and hashes before any answer; send only the question
to the answering model, never the answer key, source files, entry code or manifest path.

Run ten closed-book pilot questions first, each in a fresh ephemeral Codex session pinned to
`gpt-6.1-sol`, reasoning effort `low`, CLI version recorded. Do not resume sessions. Disable shell,
web search, apps, plugins, skills discovery and all MCP servers; suppress repository instructions.
An ignored empty working directory supplies no study files. Reject any observed tool invocation.
Archive exact prompt bytes, launch arguments, thread IDs, JSON events, answer text, timestamps
and usage. Codex cost is unknown (`cost_usd: null`), not a token-price estimate.

**Headroom rule:** proceed only if fewer than eight of ten answers are exact (accuracy below 80%).
At eight, nine or ten correct, stop and report **no headroom: this test cannot show a gain**.
Do not run the thirty-question comparison or claim retrieval effectiveness from that stop.

### Conditional paired evaluation and decision

Only after a passing headroom gate, ask all thirty reserved questions closed-book and with the
configured design-map search MCP server available, in separate fresh sessions with the same pinned
model/settings. Keep other external knowledge tools disabled. Alternate arm order by question index;
record all search/get requests, returned entry IDs and answers. The search condition may use the
ordinary search tool (default five rows) and get at most two applicable entries. It receives no
oracle target code or expected answer. Refused/unreadable map or runtime inputs stop the comparison:
preserve exact diagnostics, leave AC1 incomplete, and route ops. Never repair the live map or
substitute another corpus to finish the experiment.

A deterministic exact-match judge receives only opaque question ID, expected phrase and answer;
its input carries no condition, prompt, search trace or model explanation. Strip surrounding
whitespace only; preserve case, negation and punctuation. Malformed or missing answers are failures,
not silently dropped rows. Score the pilot before unblinding its gate; for a paired run, shuffle
the judge rows by SHA-256 of `["rfc-value-judge-20261024-v1", opaqueId]`, then rejoin the private
condition key. Report counts/denominators, paired gains/losses, accuracy difference and limitations.

**Decision rule:** evidence for further RFC intake requires retrieval accuracy at least 15 percentage
points above closed-book on all thirty reserved pairs (at least five net additional exact answers).
Otherwise this test supplies no positive intake case. This is a small descriptive experiment, not
a production adoption or population-wide causal claim. A pilot stop is a no-headroom result, not
a failed retrieval arm. Do not tune the questions or thresholds on any result.

Run serially within the unit's 60-minute launcher cap, reserving time for CI/close-out; no model
downloads or installations. Allow one retry only for a transport/schema failure, keeping both
attempts; never retry a valid wrong answer. Budget exhaustion leaves missing results explicit.

## Results

**No headroom: 10/10 exact closed-book answers (100%). This test cannot show a gain.** The registered
gate required fewer than eight correct. The thirty reserved pairs were therefore not run; retrieval
accuracy and its difference from closed-book remain unmeasured. This supplies no new effectiveness
case for RFC intake, and does not establish that retrieval has no value on harder normative questions.

### Frozen inputs and execution

Protocol/test commit: `267ff36`. Complete question/answer-key freeze and initial harness:
`6c14a66e90b2b8a81f100256e25880185b040b60`, committed before the first model response.
The [manifest](design-map-rfc-value/questions.json) retains the full 875-entry eligible roster,
selection hashes, forty selected questions, cited source excerpts, answer keys and input hashes.
The [results](design-map-rfc-value/results.json) retain every prompt, fresh thread ID, JSON event,
answer, attempt and usage record, together with the gate and before/after hashes.

The assembled map contained 17,072 entries, including 2,077 RFC entries. Its full entry hash was
`23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62`.
The forty selected entries cover RFCs 6749, 6750, 7519, 8446, 8725, 9110, 9112 and 9700; the ten-question
pilot covers four of those RFCs. Original RFC text was read from the existing local source collection,
with SHA-256 recorded for all nineteen source files. Each answer phrase occurs in the exact source
clause, and each clause was checked against its cited line range. The underlying public texts are
available from the [RFC Editor](https://www.rfc-editor.org/retrieve/).

All ten questions used `gpt-6.1-sol`, reasoning effort `low`, `codex-cli 0.160.0`, one question per
fresh ephemeral thread, serially. No observed knowledge-tool calls occurred. Both startup diagnostics
and final answers are preserved. Prompt and answer-key separation is enforced by constructing the
prompt from the question field only, disabling shell/web/MCP/discovery, denying study/map/source
directories to model tools, and rejecting tool events. Private home/worktree paths in diagnostics
and launch arguments are replaced with explicit aliases in the published record; question and prompt
bytes are unchanged.

### Pilot scores

The deterministic judge saw opaque IDs, expected strings and answers only, with no condition field.
It removed surrounding whitespace only. There was one condition in this pilot; no paired-condition
unblinding or shuffled paired judging was needed.

| ID | RFC section | Expected | Answer | Exact |
|---|---|---|---|---|
| q01 | 8446 D.5 | MUST NOT | MUST NOT | yes |
| q02 | 9110 7.4 | MUST | MUST | yes |
| q03 | 9110 7.8 | MUST NOT | MUST NOT | yes |
| q04 | 8446 4.6.2 | MUST | MUST | yes |
| q05 | 6749 10.12 | MUST | MUST | yes |
| q06 | 9110 7.8 | MUST | MUST | yes |
| q07 | 8446 5.1 | MUST | MUST | yes |
| q08 | 9112 9.5 | SHOULD | SHOULD | yes |
| q09 | 6749 3.2.1 | MAY | MAY | yes |
| q10 | 9110 15.4.2 | SHOULD | SHOULD | yes |

Usage across the ten original responses: 194,080 input tokens, 550 output tokens, with 368 reasoning
output tokens reported within output usage, and zero reported cached/cache-write input tokens.
`cost_usd` is **null**. The recovery run completed at 2026-10-24T10:03:45.535Z; its nine new responses
and the retained first response are all included, without a repeated question or discarded answer.

### Harness repair and limits

The first response completed successfully, but the initial event parser treated two CLI startup
`item.type=error` diagnostics as tools. Inspection showed they preceded `turn.started`: one described
an enabled discovery-suppression feature, the other disabled Code Mode. Neither was a model tool call.
A failing regression reproduced the parser mistake; commit `e4c0272` distinguishes pre-turn diagnostics
while continuing to reject tool events. Recovery reused q01's existing successful JSON events and
asked only q02–q10. Prompts, settings, answers, seed and gate did not change. q01's original start
timestamp was not persisted before that parser failure and is explicitly null; its file-recorded
timestamp and unique thread ID remain available. This is a reporting limitation, not an extra pilot.

The input audit also found **32 existing PROCEDURE-label validation faults** in the assembled map,
all retained in the manifest. They are outside the sampled normative entries. The no-headroom stop
precedes any search-arm execution, so no map search, embedding or reranking call was attempted and no
retrieval score is inferred. Follow-up `T-MVM8EKSDADNQ` records the operator-controlled corpus repair;
the current experiment's accepted stop does not depend on it.

Source, live entry, metadata, lexical/embedding index and vector hashes were identical before and
after. The original 10,991-entry map remains at
`c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`, with all recorded asset hashes
unchanged. No original dev query or held-out benchmark was run. No runtime, client, index, vector,
corpus or production configuration was written.

Requirement-strength cloze questions expose most of the clause's wording and permit a small answer
vocabulary; common MUST/MUST NOT cases dominate this pilot. Exact-source eligibility excludes
paraphrased and multi-requirement entries. The result is specific to this seeded pilot and pinned
configuration. A ten-question ceiling gives no estimate for difficult exceptions, missing conditions,
less familiar RFCs, another model, or successful retrieval from a repaired corpus. A future harder test
needs a separate pre-registration; these answers must not be used to tune this study.

### Reproduction and evidence checks

From the repository root, with operator-supplied read-only input paths and fresh output/scratch paths:

```sh
node docs/research/design-map-rfc-value/freeze.mjs \
  "$LIVE_MAP" "$RFC_SOURCES" "$ORIGINAL_MAP" "$NEW_MANIFEST"
node docs/research/design-map-rfc-value/pilot.mjs \
  "$LIVE_MAP" "$RFC_SOURCES" "$ORIGINAL_MAP" "$NEW_MANIFEST" \
  "$FRESH_SCRATCH" "$NEW_RESULTS"
node --test tests/design-map-rfc-value.test.mjs
```

These commands describe a new run, not permission to repeat the exposed pilot or tune it. Both
writers refuse to overwrite existing outputs; the pilot requires fresh scratch unless explicitly
recovering saved responses with `--recover`. The runner implements the pilot and gate only: if
headroom exists it records `headroom-present-paired-pending`, never a fabricated paired result.
The conditional paired protocol above remains unexecuted in this no-headroom study.

Tests exercise exact source support, seeded traversal independence, negation, strict judging, the
80% boundary, incomplete/duplicate pilots, startup diagnostics versus tool events, frozen selection,
prompt hashes, fresh thread IDs, raw-event answer/usage consistency and the unchanged input hashes.
The task's heading grep is a presence check only; the report's substantive acceptance is reviewed
against these artifacts. Full-suite evidence comes from the final PR head's `ci-ok`, not a local run.
