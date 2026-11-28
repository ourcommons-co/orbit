---
id: BF-MV88PI0MC4L8
title: Brief search pointers recognize the configured e5 embedding prefixes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A current e5 index with query: and passage: prefixes produces the --hybrid brief search pointer; explicit matching custom/empty prefixes work and mismatched prefixes still fall back. The regression fails before the fix and passes after it."
    check:
      command: node --test tests/design-map-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The currentEmbeddings freshness hint rejects every nonempty saved prefix, so current default e5 indexes with query: and passage: prefixes never produce a --hybrid brief pointer. Compare saved prefixes with effective model/config prefixes instead, while continuing to reject stale and incompatible indexes.


## Evidence and hypothesis

Found while integrating NF-MV82KB59S8PV with main at 36e4b35. In lib/design-map-brief.mjs,
currentEmbeddings rejects any saved query_prefix or passage_prefix other than empty/undefined.
Default e5 indexes now require nonempty prefixes. Hypothesis: comparing with the effective configured
prefixes (including the model defaults) restores the hint without changing retrieval or loading a model.
Confirm with a temporary-project fixture containing current metadata and e5 prefixes; refute if another
freshness check is the actual reason the pointer falls back.

## Tests that prove it

Add the smallest prefix-bearing index fixture to tests/design-map-brief.test.mjs, demonstrate its failure
before the fix, and retain the passing regression. Cover mismatched saved/configured prefixes as the failure
mode. Use temporary HOME/projects and withoutOrbitEnv; never the operator's map. Search sibling freshness
checks for the same assumption and record any separate defects as found work.


## Resolution during adoption integration

MiniLM passed the parent task's predeclared adoption gate, so valid e5 brief pointers became necessary to
that task's default rollout. The prefix regression failed on the pre-fix helper, confirming the hypothesis.
The helper now compares saved prefixes against the model defaults or explicit overrides; matching custom
and empty prefixes pass, mismatches remain plain pointers. Sibling production index validators already
compare effective prefixes. This found task is closed with the parent rollout rather than leaving a broken
e5 default for a later dispatch.

The coordinator independently landed the shared prefix fix in PR #327 during this task. Rebase retained
that shared `embeddingPrefixes` helper and the upstream regression cases, plus this task's adoption
regression. The found task records the discovery and closes as resolved by that upstream fix and rollout.
