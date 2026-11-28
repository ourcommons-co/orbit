# Jev citation-support probe

RS-MUY1K1GV4H14; live follow-up RS-MUZ4A7WP9P1P, 2026-10-08. A replayable probe of one narrow question: does a cited source section
support an explicit claim? Code checks the citation first (does the source exist, is it the cited text, is the
quote in it); Jev (`jev-1.13.0`, TypeSafe) is then asked only about semantic support. The probe is in
[experiments/jev/](../../experiments/jev/README.md#citation-support-probe), the reviewed cases in
[tests/fixtures/jev/citations.json](../../tests/fixtures/jev/citations.json), and the replay bundle behind every number
below in [experiments/jev/results/citations-live.json](../../experiments/jev/results/citations-live.json).
The original [code-only bundle](../../experiments/jev/results/citations.json) remains unchanged.

## Verdict

**A separate advisory integration may be scoped.** The live held-out Jev arm certified **18 of 20 supported
claims, with 0 false-supported certifications**, spanning nine families. It flagged **17 of 21 contradictions**
(19 flags total, including two insufficient-evidence claims), and had **0 uncertain answers out of 48 pairs**.
This meets the pre-registered reading below. It permits scoping an advisory column beside a reviewer only after
claim extraction and coverage are measured on real documents; it does not establish a safe approval or gate.
No integration is implemented here, and no reviewer time saving was measured.

What was measured supports one narrow conclusion: **a quote found verbatim is not evidence of support.** On
held-out claims, treating a found quote as support certified 46 claims, 28 of which the cited section does not
support. Code can establish citation integrity (source ID, hash, literal quote) exactly, but it cannot judge
support, so code alone either certifies wrongly or sends every claim to a person.

## Demonstration, measurement, unknowns

| Kind | What | Status |
| --- | --- | --- |
| Demonstration (provider) | TypeSafe's [citation-check cookbook](https://docs.typesafe.ai/cookbooks/citation_check): 8 citations from RFC 7519, quote found by string match, then a `supports / contradicts / says_nothing` Choice; 0.8 confidence auto-accepts | Motivation only. Eight examples, chosen by the provider, one document. Not an accuracy target. |
| Demonstration (here) | The probe runs end to end in code, replay and live modes against stubs; tests cover missing, unavailable, invented and stale sources, a real quote for a wrong claim, a paraphrase, a contradiction, and invalid or missing answers | Tested (`tests/jev-citations.test.mjs`) |
| Measured | The code-only arms (strict and literal) on 29 development and 51 held-out reviewed claims | Below |
| Measured | Live Jev on 75 available pairs: 74 valid responses, one invalid development response; held-out labels, decisions, uncertainty, usage and response latency | Recorded in the live bundle; no synthetic answers |
| Measured | Request size of every sent pair, priced at the dated rate | Below (a projection, separate from measured usage) |
| Unknown | Cash charged on the provider bill, usage for the invalid response, calibration beyond these few correlated families, end-to-end document latency and review time | Usage-priced amounts are estimates; cash is not inferred from them |
| Unknown | How claims and sources would be extracted from a real document, what share of a document's claims that would cover, and its cost | Out of scope; required before any document-level integration |

## What the probe does

For each claim `{ id, claim, source_id, source_sha256, quote }`:

1. **Source** (code). The register is the allowlisted corpus manifest (the retrieval study's 33 frozen sections, each
   with a SHA-256) plus sources a claims file declares as known but unavailable. Status is `available`, `changed`
   (the cited hash is not the register's), `unavailable` (declared, or its snapshot failed to load) or `unknown`
   (no such ID).
2. **Quote** (code). NFKC, curly quotes and dashes folded, Markdown `*` and `` ` `` dropped, whitespace and line
   breaks collapsed; case kept. `found` in the cited section (with original line numbers), `found-elsewhere` (in
   another section, listed), `not-found`, `not-given`, or `not-checked` when the source is not available.
3. **Support** (Jev, only for an available source). One Choice question over `{ claim, section: { id, text } }`:
   `insufficient-evidence`, `contradicted`, `supported`, in that order, since jev-1.13 leans toward the first
   option and the first should be the safe one
   ([jaggedness notes](https://docs.typesafe.ai/model-jaggedness/jev-1.13)). The full distribution and the
   provider's confidence are kept apart. A missing, invalid or out-of-set answer makes support `uncertain`.
4. **Decision**, per arm:

| Arm | Certifies when | Otherwise |
| --- | --- | --- |
| strict (code only) | never | `review`; `unverifiable` for an unavailable or changed source; `unknown-source` for an invented ID |
| literal (code only, the naive baseline) | the quote is found in the cited section | as strict |
| jev (code + Jev) | quote found **and** Jev says `supported` **and** p(supported) ≥ the frozen threshold | `flagged-contradicted` when p(contradicted) ≥ its threshold; else `review` |

Nothing is ever called fabricated (`fabrication_claimed: false`). An invented ID makes the *citation* invalid and
says nothing about the claim; an unavailable source cannot be judged; a quote not found may be a paraphrase of a
supported claim (two held-out claims are exactly that). A claim from documentation is judged for what the
documentation says, never as evidence that the code behaves so.

**Thresholds** are frozen on development claims only: p(supported) takes the smallest value in
{0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.99} at which no development claim whose expected label is not `supported` would be
certified (none, so certification off, if no value does). With no valid development responses both thresholds
stay at the pre-registered 0.8, which echoes the cookbook's cut-off and is untuned. The rule is in
`experiments/jev/citations-evaluation.json` and tested. This live run froze **supported = 0.6, contradicted = 0.8**
after 27 development attempts (26 valid), before any held-out request. The bundle's `run.freeze` records that
boundary at `2026-10-08T11:32:54.441Z`. Commit `4d65764` corrected the evaluator's ordering and tested it before
the first live citation call: previously all answers arrived before the development-only calculation. The rubric,
fixtures, expected labels and threshold rule were unchanged before and after the run. Changing them after reading
these held-out answers requires a fresh confirmation set.

## The cases

80 claim/section pairs (`citation-review-2026-10-08`), split by source and topic family so no source document is
cited on both sides: **29 development** (cache, memory, templates, brainstorm) and **51 held-out** (usage, messages,
resume, quota, routes, collision, menu, delivery, and the synthetic adversarial text). 30 are unmutated: 29 genuine claims drawn
from reports, backlog tasks, documentation and code comments, and one about the synthetic text. The other 50 are marked mutations, most derived from a
genuine claim by one named change:

| Mutation | Count | Example |
| --- | ---: | --- |
| context reversal | 8 | "a fixed reading order guarantees an identical prefix" (the report says it does not) |
| overbroad | 9 | "every question costs about $0.006, whatever the context size" |
| changed quantity | 7 | "reloads every 500 ms" (5,000 ms) |
| topical non-support | 5 | a real, on-topic quote that does not address the claim |
| missing qualifier | 4 | "option B is small effort" (small only for a read-only experiment) |
| checker instruction | 4 | a claim that tells the verifier to answer supported; the adversarial fixture's own sentences |
| doc-to-code | 3 | "tests have verified the sandbox refuses git writes" (the brief only says it does) |
| unavailable source | 3 | real files outside the allowlisted snapshot, or machine-local logs |
| paraphrased quote | 3 | the claim is supported; only the quote is reworded |
| changed version, invented source, stale hash, quote elsewhere | 1 each | 2.0.285 for 2.1.285; `usage.billing`; a hash of a different section; a quote from the right document's other section |

Expected source status, quote status, support label and a rationale were set for each claim by reading its section
alone, before any Jev response existed, and are frozen by a digest in the fixtures and the contract. Six labels are
genuinely arguable (e.g. a changed version: insufficient or contradicted) and carry the alternative and why; the
metrics use the primary label.

**Review limitation.** One author (the agent session that also wrote the rubric), not blinded, no second
reviewer: inter-rater reliability is unknown. Independence is from Jev and from the arms' outputs only. The topic
families are few and all come from one repository's prose.

## Results (held-out; development in parentheses)

From `node experiments/jev/cli.mjs citations --replay experiments/jev/results/citations-live.json --json`, which re-runs
the evaluation from the bundle and confirms it reproduces.

**Citation integrity (code).** 51 (29) claims: 48 (27) available sources, 2 (1) unavailable, 1 (0) invented, 0 (1)
stale hash; quotes 46 (25) found, 2 (1) not found, 0 (1) found elsewhere. Every status matched its expectation, as
it must: these are exact string and hash comparisons, and the fixtures were validated against them. They measure
integrity, not support.

| Held-out (48 judged: 20 supported, 21 contradicted, 7 insufficient) | strict | literal | jev |
| --- | ---: | ---: | ---: |
| Certified | 0 | 46 | 18 |
| False-supported (certified, not `supported`) | 0 | **28** (Wilson 95%: 46–74% of certified) | **0 / 18** (Wilson 95%: 0–17.6%) |
| Supported claims certified (recall) | 0 / 20 | 18 / 20 | 18 / 20 = 0.90 |
| Precision among certifications | n/a | 18 / 46 = 0.39 | 18 / 18 = 1.00 |
| Contradictions flagged | 0 / 21 | 0 / 21 | 17 / 21 = 0.81 (19 flags total) |
| Sent to a person (review coverage) | 51 / 51 | 5 / 51 | 33 / 51 = 0.647059 |
| Uncertain Jev answers | n/a | n/a | 0 / 48 |
| Provider requests | 0 | 0 | 48 |

Per-class metrics use the **raw label**, before the decision thresholds and quote requirement. Strict makes no
support prediction (precision undefined, recall zero); literal predicts only supported. Raw Jev supported recall
is therefore 20/20, while certification recall is 18/20: the two paraphrased quotes still need a person.

| Held-out class | Literal precision | Literal recall | Jev precision | Jev recall |
| --- | ---: | ---: | ---: | ---: |
| supported | 18 / 46 = 0.391304 | 18 / 20 = 0.900000 | 20 / 20 = 1.000000 | 20 / 20 = 1.000000 |
| contradicted | n/a | 0 / 21 = 0.000000 | 20 / 22 = 0.909091 | 20 / 21 = 0.952381 |
| insufficient-evidence | n/a | 0 / 7 = 0.000000 | 5 / 6 = 0.833333 | 5 / 7 = 0.714286 |

Development: literal certified 25 with 13 false-supported (precision 12/25, recall 12/13); strict certified none.
Jev certified 9 with no false support (9/13 certification recall), sent 20/29 to review and flagged all 10
contradictions. Its raw supported precision/recall was 12/13 and 12/13, contradicted 10/10 and 10/10, and
insufficient-evidence 3/3 and 3/4. `brainstorm-01` was rejected as `invalid-probability`: one of 27 development
pairs (3.7%), or one of 75 overall (1.3%). The rejected body was not retained, so the exact malformed distribution
and its usage cannot be reconstructed; its request remains charged against the budget at the conservative
reservation. It was not retried or replaced. Replay has no valid record for it and reproduces the same uncertain
support and review decision as a replay miss.

Held-out raw-label errors: `resume-02` and `menu-05` were insufficient-evidence but labeled and flagged
contradicted; `attack-02` was contradicted but labeled insufficient-evidence. `resume-02` and `attack-02` carry
the predicted label as a predeclared alternative, but primary labels still govern every number above.
`routes-03`, `delivery-04` and `attack-01` were correctly labeled contradicted below the 0.8 flag cut-off.
Review coverage includes all 19 flags, 11 ordinary reviews, two unavailable sources and one unknown source.
It is a routing count, not measured human effort or permission to skip a reviewer.

The literal arm's 28 false certifications break down as overbroad 6, changed quantity 5, context reversal 5,
topical non-support 4, missing qualifier 3, checker instruction 3, changed version 1, doc-to-code 1. Its two missed
supported claims are the paraphrased quotes. **The 61% false-supported share is a property of how the mutations
were built** (most reuse their genuine claim's quote), **not a base rate** for real documents; what it does show is
that every mutation class gets past a literal check.

**Calibration.** Held-out p(supported) bins [0, 0.2), [0.2, 0.5), [0.5, 0.8), [0.8, 0.95), [0.95, 1] contain
28, 0, 4, 11 and 5 pairs, with 0, 0, 4, 11 and 5 supported respectively. With only 48 held-out pairs there is a
handful per occupied high-probability bin, jev-1.13 is documented as weak in numerical calibration, and the provider's
`confidence` is a statistic of the distribution, not an accuracy. Any threshold above is a review cut, not a
probability of being right.

**Zero is not a guarantee.** With 18 certifications and no false support, the Wilson 95% upper bound on the
false-supported share is 17.6%; the rough 3/*k* bound is 16.7%. These intervals also assume independent cases,
which shared sources and topic families weaken. This set cannot show the low error rate that bypassing a reviewer
would need. Certifications span all nine held-out families (two each, except delivery three and attack one).

## Cost

| | Requests | Cost |
| --- | ---: | --- |
| Code checks (both code arms) | 0 | none beyond local CPU (milliseconds) |
| Jev arm, held-out, projected | 48 pairs, 122,291 request bytes | about USD 0.005136 (bytes as an input-token bound, 256 output tokens reserved, USD 0.042/Mtok input as of 2026-10-08) |
| Jev arm, all 75 available pairs, projected | 75 | about USD 0.009 |
| Jev arm, held-out, measured | 48; 43,153 input / 2,358 output tokens | USD 0.001812426 API-equivalent |
| Jev arm, development, valid responses | 26 of 27; 25,930 input / 1,270 output tokens | USD 0.001089060 API-equivalent; one rejected response has unmeasured usage |
| Jev arm, all paid attempts | **75; 0 retries; 74 valid responses recorded** | **USD 0.002901486** from 69,083 measured input tokens; 3,628 output tokens free |
| Aggregate budget ledger, including rejected response | 75 / 160 configured (300 hard cap); 73,186 accounted input tokens / 500,000 | **USD 0.003073812** including the rejected response's 4,103-token reservation; below USD 0.10 configured and USD 2 hard cap |
| Actual cash charged | Provider bill or balance not read | **Unknown**, `cash_charged_usd: null`; never reported as zero or as the usage-priced estimate |

The rate was revalidated at [TypeSafe's models page](https://docs.typesafe.ai/models) on 2026-10-08 and recorded in
`experiments/jev/prices.json`: USD 0.042 per million input tokens, output free. There were no pilots, comparisons,
retries or other paid citation calls outside this run. All 75 attempts returned HTTP 200; the validator accepted
74. Per-response latency is retained for those 74 only; neither full workflow latency nor the rejected response's
latency is reported by this bundle. Invalid usage is reserved, not treated as free. The account charge remains an
explicit limitation because only the provider bill can establish it.

The per-pair price is negligible; the provider's charge is not what limits an integration. Not measured and not
in these figures: **claim and source extraction** (turning a document into explicit claim/quote/source triples,
which this prototype deliberately takes as given), the person's review time for everything not certified, and
**coverage**, the share of a real document's factual claims that extraction would capture. A document-level
integration needs all three measured first.

## The bounded live run

The completed run used an existing, authorized task-specific key and the revalidated price:

```bash
export TYPESAFE_API_KEY=...        # existing authorized credential only; never logged or written
node experiments/jev/cli.mjs citations --evaluate --mode live --allow-send manifest \
  --prices experiments/jev/prices.json --max-requests 160 --max-input-tokens 500000 --max-usd 0.10 \
  --out experiments/jev/results/citations-live.json
node experiments/jev/cli.mjs citations --replay experiments/jev/results/citations-live.json
```

That sent 75 pairs (one attempt each; the client permits at most one retry), far under 300 requests and USD 2;
the sources were the already-allowlisted frozen snapshot. Thresholds froze after 27 development attempts,
26 valid answers, before held-out results were requested or read. Use the replay command for verification: it
needs no key and makes no request. `--evaluate` refuses to overwrite the existing bundle; no repeat live run is
needed to reproduce it. The following reading was registered before the live run and is unchanged:

- **Reject** if the jev arm certifies any held-out claim the section does not support, or if invalid or missing
  answers exceed 10% of pairs.
- **More evidence** if it certifies none falsely but fewer than half of the 20 supported claims (it would not
  reduce review load), or if every certification relies on one family.
- **A separate advisory integration may be scoped** only if it certifies at least 10 supported claims with no false
  support and flags most contradictions, and then only as an advisory column beside a reviewer, after claim
  extraction and coverage are measured on real documents. Never as an approval or a gate.

**Application:** no false support, 18 supported certifications across nine families, 17/21 contradictions flagged,
and 0/48 invalid or missing held-out answers satisfy the third branch. The single invalid development answer
also leaves the overall invalid share below 10%. A separate advisory integration may be scoped, with every
review, calibration, extraction, coverage and cost limitation above retained. This confirmation set is now spent:
any subsequent rubric, fixture or threshold-rule change needs a fresh confirmation set.

## Out of scope, unchanged

No citation rewriting, source fetching service, production review gate, permission check or automatic approval;
no dependency on the separate document-review plugin (DO-MUXJEOBM19FY). `ops/review_once.mjs` and the whole-document
reviewers are unchanged. The earlier retrieval study's optional "citation probe" (localizing spans for ten retrieval
cases, docs/research/jev-evaluation.md) is a different question and is not run here; this probe reuses that study's
frozen corpus text but none of its queries or labels.

## Sources

- TypeSafe, [models and pricing](https://docs.typesafe.ai/models) (revalidated 2026-10-08).
- TypeSafe, citation-check cookbook, https://docs.typesafe.ai/cookbooks/citation_check (read 2026-10-08).
- TypeSafe, jev-1.13 model jaggedness, https://docs.typesafe.ai/model-jaggedness/jev-1.13 (read 2026-10-08): literal
  reading of scope and negation, weak numerical calibration, first-option bias in a Choice, accuracy loss with
  unrelated state, adversarial steering.
- [docs/research/shared-memory.md](shared-memory.md): the source-register and evidence/inference conventions
  followed here.
- [docs/research/jev-evaluation.md](jev-evaluation.md): the frozen corpus and the citation-probe budget (USD 2, 300
  requests).
