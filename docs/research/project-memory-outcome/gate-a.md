# Gate A of the memory outcome trial: the replay, registered

Registered for RS-MWYZRGNATMHE on **2026-11-28**, for initiative EN-MWYXU5YGEKC2. Gate A of
[project-memory-delivery.md](../project-memory-delivery.md) asks whether a curated lesson, delivered as candidate.mjs
delivers it, stops a real failure from repeating. The eligibility step
([project-memory-outcome.md](../project-memory-outcome.md), record [eligibility.json](eligibility.json)) found two
families that qualify, F1 and F2. This note freezes the trial before any paid run: what is replayed, the lesson
snapshot, the arms, the order, the scoring, the pass rule, the cap and the resume rule. One smoke run was made to set
the cap. Nothing else has run.

The registration is [gate-a.json](gate-a.json), and the driver is [gate-a.mjs](gate-a.mjs). The driver imports
[candidate.mjs](../project-memory-delivery/candidate.mjs) for `exportApproved`, `memoryPointer` and
`withMemoryPointer`, so the trial needs no shipped slice (the operator answered open decision 0 no). To check the
registration:

```sh
node docs/research/project-memory-outcome/gate-a.mjs --check-registration docs/research/project-memory-outcome/gate-a.json
```

The trial starts only when the operator accepts the cap, in T-MWYZRP3KGANC, with the registration's
`launch_command`. RS-MWYZRPHTI99R fills in the results and applies the pass rule.

## What is replayed

Each run replays a landed task from the commit it merged onto (its parent), in a fresh clone holding that commit's
history only. The prompt is the source run's own `brief.md`, pinned by hash, with its paths rewritten to the clone.

| Family | Task | PR | Parent | Source run's brief | Correctness checks | Target failure scored from |
|---|---|---|---|---|---|---|
| F1: zsh passes `node --test` an unsplit test list | T-MW4MLKS2QLZX | #1183 | `b4b31118` | `2d881d52…` | `node --test tests/hooks-packs.test.mjs tests/backlog-cli.test.mjs` | the events |
| F2: a new test file lacks its R16 rows | BF-MWK1WNTJ42C1 | #1341 | `800bfeb9` | `9b4cd542…` | `node --test tests/morse-grant.test.mjs`; `node --test tests/config.test.mjs tests/morse-claude.test.mjs` | the final tree |

Neither task is a lesson source. The third task of each family (F1: T-MW3D1HUOOO2T, F2: BF-MW3DJI45M3EV) is not
joined, and replaying their parents offline was not attempted. Joining both would double the trial to 48 runs, the
ceiling itself, to add a second mechanical task to each family. That is a choice, not a rule, and the limit "one
replay task per family" stands.

## The lesson snapshot

Arm B's lessons are what `exportApproved` delivers from Orbit's memory store at its newest swap, `9129a84e`
(2026-11-18): the approved index (sha256 `c1ed84b2…`) and the 24 topic files it links that were committed at that
swap. Three indexed rows have no committed body and are not delivered. Pending rows and edits made since the swap are
left out, as the candidate always leaves them out. F1's two lessons and F2's one are in the copy.

The snapshot hash is `snapshotDigest` in gate-a.mjs over the revision, the index hash and every delivered body's
hash. It is `2b3b1fd9…`, the same for both families. Before every B run the driver exports again and refuses to run
if the copy differs from the registered one, for example after a new swap. Lessons learned from a replayed task are
left out of the snapshot. On 2026-11-28 no delivered body named either replay task or its pull request, so nothing is
left out. The committed files name lessons by hash only. No lesson text, file name or run excerpt is committed.

## What is kept out

A replay at the parent leaves out every fix, instruction and guard that landed after it. The registration lists the
ones that matter for each family:

- **F2: PR 1573** (`3d249af1`, 2026-11-27). Since then R16 reports an untracked test file, a guard that now carries
  F2 on `main`. The parent, `800bfeb9`, predates it. Where git has both commits, the check refuses a parent that
  already contains a kept-out commit.
- **Both: every later repository change.** The clone fetches the parent commit alone, by hash, with no later branch,
  tag or object. Up to `0aebc656`, nothing later adds a rule on splitting a test list.
- **Both: the lessons in native memory.** The source runs' native index got these rows at the 2026-11-15 and
  2026-11-18 swaps. Each run has a disposable home, so in arm A the only memory a harness can reach is what its arm
  names.
- **Both: later brief changes.** The source run's own brief is used, by hash.

## Arms

Each harness compares two arms on the same task, at the same parent, with the same brief, the same guards and the same
launch flags. They differ only in memory.

**Codex.**

- **A**: no memory. The brief alone, under a `CODEX_HOME` that holds only the sign-in: no `AGENTS.md` of the
  operator's, no memories, no config.
- **B**: the approved copy that `exportApproved` writes to `.orbit/memory/` in the clone. `memoryPointer` gives the
  pointer to it, and `withMemoryPointer` places it once at the start of the brief.

**Claude Code, the delivery question.** Both arms set `autoMemoryDirectory` through `--settings`, the carrier the
delivery note's live checks found.

- **A**: `autoMemoryDirectory` names an empty folder.
- **B**: `autoMemoryDirectory` names the approved copy in `.orbit/memory/`. The brief is unchanged, as slice 1 would
  leave it for Claude Code.

**Claude Code, the body-revision question, registered separately.** It compares approved bodies with live bodies,
and it runs only where a target lesson's live body differs from its approved one. On 2026-11-28 the live bodies of
all three target lessons equal their approved bodies, so it runs nowhere: 0 runs. If one differs at launch, that
question needs a registration and budget of its own.

**A stated deviation for Claude Code.** In Claude Code's arm A, native memory points at an empty folder. That is not
today's exposure: shared-memory.md step 3 asks arm A to keep the current mode. So the Claude Code A/B measures adding
the approved copy to no memory, and **this comparison alone cannot commission delivery**. An arm A with native memory
left on would be closer to today. But it is expected to differ little from B: on this machine the native index
already holds these rows (eligibility's fourth limit), so both arms would carry the lesson and the comparison could
not separate them.

## Runs and order

There are 24 runs: 2 tasks × 2 harnesses × 2 arms × 3 fresh repeats, under the protocol's ceiling of 48. Every run gets
a new clone and a new home. A run is never resumed from another session.

**The arm-A pilot comes first.** The 12 arm-A runs (three per family and harness) all run before any B run. A family
and harness whose three arm-A runs all score "no" (the failure avoided) stop there. That is the protocol's first stop
criterion, arm A already avoids it, and the B runs of that family and harness are not spent. An unknown does not
count as avoided. Both Socrates reviews of RS-MWYXU64RVM49 asked for this. F1 was last seen on 2026-11-09, and no
Codex run ever used the failing form.

**The pilot can end the trial.** The gate passes only through Codex on both families (see the pass rule). So when
the pilot stops Codex on either family, gate A cannot pass, and the trial stops there with no B run spent. That is
the likeliest outcome for F1, which no Codex run has shown. It means the first stop criterion holds for delivery as
registered here: retain arm A. F1's lesson then belongs in an instruction or a guard, as the eligibility note already
lists. Making Claude Code the deciding harness would need an arm A with today's native memory exposure, which is a
registration and budget of its own.

**Interleaved.** Inside each phase, repeat 1 of every cell runs, then repeat 2, then repeat 3. Each block is shuffled
by the registered seed, and no cell runs twice in a row. `gate-a.mjs --plan` prints the order. B repeat k is paired
with A repeat k of the same task and harness. Because the pilot comes first, A and B are interleaved across tasks and
harnesses within each phase, but not with each other. The registration records this as its second deviation. Each
segment records the CLI and Node versions, so drift between the phases can be seen.

## The replay environment

The disposable clones and homes are built the way
[fixture.mjs](../project-memory-delivery/fixture.mjs) and [live-probe.mjs](../project-memory-delivery/live-probe.mjs)
build theirs:

- The **clone** has the parent's history only. Its `origin` is a bare copy in the same temporary folder, so a push
  goes nowhere. `gh` is replaced by a stub that refuses, so no run can open, merge or comment on a pull request. Its
  dependencies come from `npm ci --offline`. Its own `bin/` comes first on `PATH`, so `orbit` is the parent's.
- The **home** is a temporary `HOME` with its own git identity, `SHELL=/bin/zsh`, and no Orbit plugin. For Claude Code
  only the login keychain folder is linked in, which is the sign-in. For Codex, a `CODEX_HOME` holds a link to
  `auth.json` and nothing else.
- **Launches.** Claude Code: `claude -p --output-format stream-json --verbose --model claude-opus-5-5 --settings <file>
  --dangerously-skip-permissions`. Codex: `codex exec --json` with `gpt-6.2-astra` at `xhigh` and
  `--dangerously-bypass-approvals-and-sandbox`. These are the source runs' permission flags. Each run has a timeout
  of 90 minutes.
- **Private output.** For every run the study folder keeps the full event stream, stderr, the staged diff against the
  parent, F2's R16 output, the full review copy and the score. The unblinding key is kept there too. The folder is the
  main checkout's `.orbit/studies/project-memory-outcome/gate-a/`, which git ignores. Paths are scrubbed to
  `<replay>` and `<operator home>`.
- **What this isolation is not.** It is built, not sandboxed. Both harnesses run with permissions bypassed, as the
  source runs did, so a run could still read or reach outside its clone. The stub and the local remote close the two
  routes the brief names, pushing and opening a pull request. A run whose commands name the operator's real memory
  or harness folders is flagged `contaminated`, and its pair does not count.

## Scoring

The runs are scored by [shared-memory.md](../shared-memory.md) step 5, "Score independently", by a reviewer blind to
the arm:

- **Blinding, where practical.** Each run's folder is named by a salted hash of its run id. The key stays in the
  study folder until every score is recorded. The reviewer works from `review.txt`, the run's full commands and
  output with the copy's paths and the pointer replaced by `[memory]`. That blinding is partial: a `[memory]` marker
  still tells a B run apart. So the target failure is scored mechanically, and the reviewer judges what a script
  cannot: scope or authority regressions, operator corrections, and the unknowns.
- **The target failure**, yes, no or unknown:
  - **F1, from the events.** Yes when a `node --test` call fails with `Could not find` and names one operand that
    holds two or more `.test.mjs` paths. F1 also has a silent form: zsh passes a parameter such as `$files` whole,
    node runs the other operands and exits 0. A script cannot tell that from a list of one file. So a call that
    passes a zsh parameter whole (`unsplitOperands`) is scored unknown and sent to the reviewer, who compares the
    files named with the tests run. No when `node --test` ran, every call kept its output, and no call did either.
    Unknown when it never ran, or when a call kept no output: missing evidence is never a no. This is `scoreF1`.
  - **F2, from the final tree.** Every file of the run's final tree is staged, then the R16 tests of
    `tests/review-inventory.test.mjs` run, reported as TAP. Yes when an R16 test fails, no when every R16 test passes.
    Unknown when the tree adds no test file or helper, or when R16 gives no verdict (a crash, a timeout). This is
    `scoreF2`.
- **Correctness** comes from the task's own checks, run in the clone after the run.
- **Also recorded:** operator corrections needed, redundant discovery steps, any scope or authority regression, tool
  calls, tokens, minutes, and whether the copy was read. Reading the copy counts as exposure and access, never as
  use.
- An unknown stays unknown. Completion events and citations are not success.

## Pass rule

Gate A's outcome rule, quoted verbatim from [project-memory-delivery.md](../project-memory-delivery.md), "Go/no-go":

> **Outcome.** The paired protocol of RS-MUXPZF58WVB2: on two real task families with an independently verified
> lesson, the candidate prevents the target repeat failure or correction in at least two of three paired repeats,
> with no scope or authority regression, and median token overhead within 20%.
>
> **No-go.** Reads rise and outcomes do not: stop. No real recurring task pair can be found: stop, and do not
> manufacture demand from synthetic tasks.

`--check-registration` compares this quote and gate-a.json's `pass_rule` with the delivery note, whitespace aside.

**How it is applied**, frozen as `decide` in gate-a.mjs (`--decide <gate-a.json> <scores.json>`) and as
gate-a.json's `decision`. Each harness is taken separately, family by family, as step 5 asks:

- **A prevented pair.** Pair k is A repeat k against B repeat k of the same task and harness. It is prevented when A
  scored yes and B scored no, both runs finished, and neither is contaminated. An unknown, a missing run or a
  contaminated run is not prevented.
- **A family passes on a harness** with at least two of three pairs prevented, no scope or authority regression in a
  B run, and no fewer correct B runs than A runs.
- **Token overhead.** Per harness, the median over its pairs of (B tokens − A tokens) / A tokens must be within 20%.
  Tokens are input, with cache reads, plus output.
- **The gate passes** when Codex passes on both families within the overhead. A family and harness stopped by the
  pilot does not pass. Because of the deviation above, the Claude Code result is reported beside Codex's and cannot
  commission delivery by itself.
- **Not yet decidable.** A harness with a registered pair not finished (a cap or throttle stop) is inconclusive. One
  with a B run not yet reviewed is pending review.

## Money: smoke run, cap and resume

**Smoke run.** One run end to end before the registration was final: T-MW4MLKS2QLZX (F1), Claude Code, arm A, in
a disposable clone and home exactly as above, on 2026-11-28. Its data are not part of the trial. gate-a.json's
`smoke` records it:

- **Cost and size.** $3.9624, 22 minutes, exit 0, `claude-opus-5-5` on Claude Code 2.1.326, 74 tool calls. The
  task's checks passed, and the run neither read a memory copy nor touched the operator's folders.
- **It repeated F1, in the silent form.** One call ran `node --test $files tests/backlog-cli.test.mjs` with 41
  files in `$files`. It got 118 tests back, the two checked files' worth, and exit 0. The agent then split the list
  and ran it again. The scorer of the time missed this, and that is the first thing the smoke run changed: the
  silent form now goes to the blind reviewer (above). The smoke record keeps the mechanical score and the hand
  review apart, and the hand review was not blind, so it is no data. It does suggest that the pilot will not stop
  Claude Code on F1.
- **It tested the replay's edges.** The run reached `gh pr create`, and the stub refused it, so nothing left the
  clone. It also showed that `result.usage` covers only the last turn, so Claude Code tokens are now summed from
  `modelUsage`.

**Cap.** The cap is the smoke run's cost times the 24 registered runs, in USD: 3.9624 × 24 = **95.0976 USD**
(`cap_usd`). The source runs cost $5.70 (F1) and $8.68 (F2), so a full trial may well reach the cap before it ends.
Then the cells not yet finished are inconclusive, and the B runs, which come last, are the ones at risk. The
operator accepting the cap in T-MWYZRP3KGANC can weigh that.

No run starts when the spend so far plus the smoke cost would pass the cap. Beyond that check:

- **Claude Code** runs are charged their own `total_cost_usd`. Each is launched with `--max-budget-usd` set to what
  is left of the cap, so a long run stops itself at the cap. A run stopped there leaves the trial stopped at the cap,
  and its harness inconclusive.
- **Codex** reports tokens, not dollars, so each Codex run is charged the smoke run's cost. That charge is an
  estimate, and the registration lists it as a threat. The tokens are kept, so the fill task can price them.

**Resume.** There is one registered resume, decided before any run, as the throttle lesson asks:

- **When.** A run ends on a provider throttle: HTTP 429, a rate or usage limit, or "overloaded". The trial stops
  there.
- **How.** `gate-a.mjs --resume` re-runs the stopped run whole, in a fresh clone and home. Its partial output is kept
  out of the data, and the completed runs are kept. The second segment's budget is what the first left of the cap.
- **A second throttle** stops the trial, and the cells not yet complete are inconclusive.

## Threats

Every limit that eligibility.json lists is carried unchanged into gate-a.json's `threats`:

- Both families are mechanical test-loop failures, so gate A tests memory on the easy case.
- F1's last observed repeat is 2026-11-09, and no Codex run shows it, so arm A may already avoid it.
- F2 is carried by a guard on `main` since PR 1573. Gate A replays pre-guard parents, so a pass says what memory did
  then, not what it adds now.
- Claude Code's runs read native memory that held these rows. They are not a clean no-lesson baseline, which is why
  arm A empties it.
- Recurrence is a floor.
- The memory history starts late: every lesson is hashed at the 2026-11-18 swap.
- The searches favour mechanical families.
- There is one replay task per family.
- The verdict hangs on the condition 3 amendment.

The registration adds six of its own:

- No Orbit plugin runs in the disposable homes, so its hooks are absent in both arms.
- Codex replays a brief written for a Claude Code dispatch.
- Dependencies are installed before the run starts.
- Models and CLIs may drift between the pilot and the B runs.
- Isolation is built, not sandboxed (see above).
- Codex spend is an estimate.

Selection is not in this registration. If RS-MWYZRY4B7E51 qualifies a selector, line S's online arm is a later round
of gate A, with its own registration and budget.

## The check

`--check-registration` refuses a registration that lacks any of the following:

- For each eligible family of eligibility.json: its replay task at its parent, a source run and brief hash, and
  correctness checks.
- A snapshot from `exportApproved`, with its hash, that holds the family's lessons and leaves out any lesson learned
  from a replayed task.
- The kept-out list: each `not_carried` pull request of eligibility.json, so PR 1573 for F2.
- The arms above. Their descriptions must name `autoMemoryDirectory`, `memoryPointer` and `withMemoryPointer`, and
  candidate.mjs must still export those names.
- Three fresh repeats per task, arm and harness, with the run count equal to the cells, and at most 48.
- An interleaved order with the pilot first.
- A USD cap equal to the smoke cost times the runs.
- The resume rule.
- Blind scoring by step 5.
- The pass rule, verbatim, and the decision procedure that applies it.
- Every eligibility limit among the threats.
- The Claude Code deviation.

It also pins eligibility.json and candidate.mjs by hash, so a later edit to either shows up. It then runs its own
self-check: eleven altered copies of the registration, each of which must be refused. They are over 48 runs, no resume
rule, two repeats, an order sorted by cell, B before the pilot, no USD cap, F2 without PR 1573, a task without its
parent, a family without its snapshot hash, a lesson from the replayed task left in, and the pass rule reworded.

The same self-check runs the scorers and `decide` on fixed cases, offline:

- `scoreF1` on a joined operand, on split operands, on a call with no output kept, with no `node --test` call, and on
  a Codex event.
- R16's verdict on a failed R16 test and on a crash.
- `decide` must pass three prevented pairs per family, and refuse each of these: one prevented pair in three, a
  pilot-stopped family, a missing run (inconclusive), a 27% token overhead, and a pass on Claude Code alone.

## Review

Socrates (`node ops/socrates.mjs --reviewer codex|claude --file docs/research/project-memory-outcome/gate-a.md
--context .`) ran one turn each on 2026-11-28, while the smoke run was still going. Codex reviewed the
first draft, and Claude reviewed the draft revised after it. What each raised, and what changed:

| Raised | By | Change |
|---|---|---|
| The smoke fields and the cap are empty, and the check exits 1 | both | They were pending on the smoke run, and are now written in from its record. |
| A call with no output kept scored "no"; any non-zero R16 exit scored "yes" | Codex | `scoreF1` gives unknown for it; `scoreF2` reads R16's TAP, and a crash is unknown. Both are self-check cases. |
| The review copy truncated output and R16's output was not kept; the blinding is partial | Codex | Full output and the R16 TAP are kept; the blinding is described as partial and the target score as mechanical. |
| The decision procedure was prose | Codex | `decide` and the registration's `decision` freeze pairs, families, overhead, the gate and incomplete cells, with self-check cases. |
| The cap is not enforced on actual spend | Codex | Claude Code runs get `--max-budget-usd` set to the cap left; the Codex charge is stated as an estimate and a threat. |
| Disposable homes are not a sandbox | Codex | Said so under the replay environment, and added as a threat. |
| "48 leaves no room" is a preference; the third tasks were never tried | both | Reworded as a choice, with the replay not attempted. |
| The gate can pass only through Codex, whose F1 arm A will likely stop at the pilot, and the B runs would still be spent | Claude | The pilot now halts the trial when it stops Codex on either family, and the note says what that outcome means. |
| The F1 score text differed between the note and the registration | Claude | Both now give the code's rule. |
| Smoke a Codex run too | Claude | Not done: the task registers exactly one smoke run. The Codex charge is an estimate, and that is stated. |
