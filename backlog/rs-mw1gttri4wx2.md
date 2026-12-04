---
id: RS-MW1GTTRI4WX2
title: "Reproduce hidden multiline intake and select a usable Seedling composer"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/seedling-composer.md traces the initial Seedling and MINT topic/description input paths, reports a reproducible visibility failure or explicitly records that reproduction was not obtained, and distinguishes hidden prior lines from dropped submitted bytes. Record terminal/provider/version and fixture context without credentials or personal paths. Include multiline typed and pasted text, navigation/resize, cancellation and an empty submission. Current claims cite code or dated primary documentation; proposed behavior is labelled proposed."
    check:
      command: "f=docs/research/seedling-composer.md; t=tests/seedling-composer-research.test.mjs; grep -Eq '^Reproduction: (obtained|not obtained)' $f && test -f $t && node --test $t"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "Review item: compare existing editor handoff, a lightweight local editor/composer and an Orbit/Ghostty embedded route against visible/editable long text, draft preservation, novice usability, keyboard/multiline behavior, provider compatibility, maintenance, acquisition cost and feedback-after-send. Distinguish Markdown viewing from editing. Choose the smallest supported option or a concrete bounded next probe; no live-typing AI suggestions are required. Provide an input/output contract and failure/recovery cases, with evidence and limitations rather than invented Ghostty capabilities."
    check:
      command: "f=docs/research/seedling-composer.md; t=tests/seedling-composer-research.test.mjs; grep -Eq '^Selected: ' $f && test -f $t && node --test $t"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    text: "Review item: mint the selected implementation/fix follow-up in the same PR, with the approved problem, explicit acceptance scenarios, canonical kind, relative points, exact prerequisites and source provenance. If no option can yet be selected, mint only the bounded evidence-gathering successor and state what it must settle. The report names each new task and the check verifies its file exists; PR review judges scope and source support. No application purchase, editor installation, user configuration mutation or production UI implementation occurs in this task."
    check:
      command: "ids=$(grep -E '^Follow-up: ' docs/research/seedling-composer.md | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | sort -u); test -n \"$ids\" && for i in $ids; do test -f \"backlog/$(echo $i | tr 'A-Z' 'a-z').md\" || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the required ci-ok whole-suite checks, including privacy scan and operator documentation tests. Record CI run id, head SHA and result in the PR body; leave local suite-green unset until that evidence exists. Follow repository affected-test and shell syntax checks; unit agents do not run npm test locally."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/open_file.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs }
  outputs:
    - { kind: doc, ref: docs/research/seedling-composer.md, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/seedling-composer-research.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [docs/research/seedling-composer.md, tests/seedling-composer-research.test.mjs, "tests/fixtures/seedling-composer/**", "tests/fixtures/review-coverage-extra/*.json", "backlog/*.md", docs/README.md]
  capabilities:
    required: [node-tests, shell-zsh, design-map]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2343a-ecfe-7c22-a53f-fb88627f26e3, usage: { input: 103325, cache_read: 1911552, output: 12457 }, context_pct: 44.5 }
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted, and not settled: no composer work has landed. A spec block was added and the three checks, which
shared one command, now each test their own criterion.

**The line references below have drifted.** In ops/agents.zsh, the line editor wrapper and the MINT description
prompt are now near lines 573 to 615, and the Seedling topic input near 773 to 781; find them by name
(`_ops_vared`, `_wt_mint_desc`), not by number.

**There are three input paths now, not two.** A new Seedling topic is a single-line fzf field when fzf is
present, and the line editor otherwise. MINT's description opens the configured editor, or the multi-line line
editor. And since Morse, "Mint it" opens the mint prompt with a draft already filled in, edited in place
(docs/MORSE.md): that is the "recalled" prompt the symptom names, and the trace should include it.

The checks passed on a placeholder. AC1 now requires a line starting `Reproduction:` that says obtained or not
obtained; AC2 a line starting `Selected:`; AC3 a line starting `Follow-up:` whose task id resolves to a file in
`backlog/`. All three fail today. A new test file needs its entry in the coverage map.

A headless agent can prove which bytes were submitted, from a terminal trace; it cannot see whether earlier lines
were readable. So unattended, the honest record is "not obtained", with the operator's own observation (the
decision line below) as the evidence for the symptom. tests/ops-ui.test.mjs takes minutes: run named tests only.
Complex: it selects a composer, which is a design choice.

## Summary

Earlier lines become invisible when the operator advances to a new line in an initial Seedling or MINT description input; Enter still submits the text. Reproduce/localize the usability problem, compare reuse/build/buy choices, and hand off a precise improvement task. Do not assume data loss or blame Ghostty/the model composer without evidence.

## Scope, evidence and tests

Read ops/agents.zsh:486-545 (_ops_vared and _wt_mint_desc), :644-681 (Seedling input), docs/OPS-MENU.md:466-482, tests/ops-ui.test.mjs and tests/ops-brainstorm.test.mjs. Existing MINT editor handling uses VISUAL/EDITOR. Existing viewer integration is ops/open_file.mjs and NF-MV3IAG1W4DDN; viewing alone is not an input composer.

Primary starting sources: https://learn.chatgpt.com/docs/cli-customization and https://ghostty.org/docs/config/keybind/reference#write_screen_file . Recheck them and compare only a bounded shortlist; a vendor claim is not a live integration test. Inspect the existing design/UI guidance before recommending a UI. No credential/config reads are needed.

Evidence tests should validate recorded submitted bytes, scenario inventory and referenced follow-up task files. A PTY trace may prove preservation but not visual readability: use an isolated terminal reproduction/manual visual observation when possible and clearly name any unverified visual claim. Headless inability to reproduce is a limitation, not permission to mark the defect fixed. Future implementation must cover editing/navigation and failure behavior, not just successful submission.

## Dependencies and related work

Historical BF-MV3FHHWZD479, BF-MV9K6KI91DJR and BF-MV8ZQSODEG3D fixed earlier truncation/newline/ZLE issues; check for regression rather than duplicate them. NF-MV3IAG1W4DDN and EN-MV3IAG6AWQ82 concern viewing. EN-MW1GTTDN5FST removes the normal MINT menu choice but retains compatibility; target the future Seedling experience as well. No unfinished prerequisite is required to investigate.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Seedling is the single operator entry point, with depth scaled to uncertainty: quick qualification for a clear, evidenced fix and fuller brainstorming for an uncertain idea. Chosen over a full interview and research sequence for every idea.

Operator decision (2026-11-04): Ordinary structured conversational feedback after a freestyle reply is sufficient; proactive suggestions while typing are not required. Explore whether Seedling should maintain mandatory fields/stages regardless of reply format, consulting the design map on early specification and idea development. The typing symptom is earlier text becoming invisible on a new line in a recalled Seedling or MINT description prompt, while the full input still submits.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

Agent decision (2026-11-04, yolo): Preserve existing mint CLI and project adapter contracts while removing MINT as an operator menu choice. Why: Seedling becomes the normal operator entry without breaking the shared authoring machinery agents need. Document the changed default and compatibility escape route in CHANGELOG.md. Alternatives: delete the mint CLI and adapters (rejected: conflicts with agent reuse and breaks adopters); retain a separate MINT menu path (rejected: defeats the single-entry decision).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/docs.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks RS-MW1GTTRI4WX2 in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready RS-MW1GTTRI4WX2 --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.

## Composer selection

Agent decision (2026-12-02, yolo): Reuse the synchronous editor handoff for long-form Seedling and MINT, offer installed nano when no editor is configured, and review before Send. Why: both tested editors returned multiline text through the existing shell boundary before provider selection. Alternatives: build a Ghostty-specific composer (rejected: screen export lacks an edited-buffer return and a new UI needs viewport maintenance); require a new editor installation (rejected: adds setup where a configured or installed editor already works).

At the investigated head, Morse is retired. The report traces its former caller at c4051fac and exercises the surviving helper with a prefill. Static ESM coverage discovery maps the captured JSON to the new research test. The repository now checks that Orbit itself carries no optional extra-map directory (tests/test-affected.test.mjs).

Agent decision (2026-12-04, yolo): Record the reproduction as obtained in a headless terminal render, with the Ghostty comparison named as unverified. Why: screen's rendering of the real prompt lost the prompt row and 59 of 70 characters at the first wrap while all 70 bytes were returned, and a byte trace shows the same erase under Ghostty's terminal description. Alternatives: keep "not obtained" because no Ghostty window was watched (rejected: it would hide a deterministic loss that has a traced cause); record the operator's symptom as confirmed (rejected: nobody compared the render with what the operator saw, and the loss comes at a wrap, not at a line break).

Agent decision (2026-12-04, yolo): Mint BF-MX88WSZ3IS4W for the line editor's two display faults and keep EN-MX5EV8RBHH6L as the selected composer. Why: the fix is a few lines in the prompt helper and its callers, and that prompt stays the route for a short answer or a host with no editor. Alternatives: fold the fix into the editor task (rejected: a five-point feature would hold back a small repair); select the fix alone as the composer (rejected: the fzf topic field stays one line and the line editor offers no review before Send).

The 2026-12-04 session rebased the branch onto main at 7bf4b641, re-ran the byte recorder (identical output) and added the rendered-screen and wrap-trace recorders under tests/fixtures/seedling-composer/. Orbit's design-map retrieval is retired (docs/DESIGN-MAP.md), so the spec's design-map capability was met from docs/UI-DESIGN.md instead.
