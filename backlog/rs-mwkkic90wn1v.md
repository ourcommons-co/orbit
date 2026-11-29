---
id: RS-MWKKIC90WN1V
title: Audit Jev on whether a closable row's recorded evidence supports the criterion it claims
type: RS
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/refresh-proposer.md gains a section \"The Jev support audit\" that records the audit's pre-registered reading, the labelled cases (real closable rows: a criterion and the evidence recorded for it), the frozen threshold from a development split, the held-out result and the verdict (advisory column, more evidence, or reject); its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "s=$(awk '/^## The Jev support audit/{on=1;next} /^## /{on=0} on' docs/research/refresh-proposer.md); printf '%s\\n' \"$s\" | grep -Eq '^Verdict: (advisory column|more evidence|reject)' && printf '%s\\n' \"$s\" | grep -Eq '^Held-out: [0-9]+ cases'"
      expected_exit: 0
      timeout_s: 60
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/refresh-proposer.md }
    - { kind: doc, ref: docs/research/jev-citations.md }
    - { kind: path, ref: experiments/jev/cli.mjs }
    - { kind: path, ref: ops/backlog_refresh.mjs }
  outputs:
    - { kind: doc, ref: docs/research/refresh-proposer.md, ac: [AC1] }
  effects:
    writes: [docs/research/refresh-proposer.md, "experiments/jev/**"]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added, AC1's check tightened, and the points raised to 5: cases,
a pre-registered reading, a live run and a verdict.

**An unattended agent cannot finish this as written.** Three steps are the operator's: the support labels (the
text below and the source paragraph both say the operator labels the cases), the Jev credential, and approval for
the paid held-out run. What an agent can do first: build the cases, pre-register the reading and the threshold
rule, and prove the offline replay. Then route the task (`route RS-MWKKIC90WN1V ops --detail "access: the
operator's labels, the Jev key and approval for the live run"`) with the pull request open, and do not attempt
the live run. Register a resume rule before any live run, so a provider throttle stops it cleanly.

**Two things the task leaves undefined, to settle in the note first.** "The evidence recorded for it" has no home
in a task file: no criterion carries an evidence field, and evidence lives in pull request bodies. And closable
rows are rare (one task is IN_REVIEW today), so the cases must come from closed tasks and their merged pull
requests.

AC1's check was a grep for a heading, which an empty section satisfies. It now requires, inside the section, a
line starting `Verdict:` with one of the three verdicts and a line starting `Held-out:` with a case count. It
fails today. A paid call with a credential: `consequence: high`.

Found while building REFRESH's proposal step (T-MWKHH02TUUCN). docs/research/refresh-proposer.md ("Where Jev fits")
rules Jev out as the step's dependency judge and as its confidence score, and names the one use the citation probe's
evidence (docs/research/jev-citations.md) points at: an advisory column beside REFRESH's closable pile saying whether
a row's recorded acceptance evidence supports the criterion it claims. It is untested on that question.

Run the audit the way the citation probe ran: build labelled cases from real close-outs (criterion text, the evidence
recorded for it, the operator's support label), split by source into development and held-out, freeze the threshold
on development only, pre-register the reading (reject on any false support or more than 10% invalid answers;
advisory column only with no false support and most supported cases certified), then run held-out once and record
the verdict and cost. Build nothing that gates a close; an implementation, if the verdict allows one, is a separate
task.
