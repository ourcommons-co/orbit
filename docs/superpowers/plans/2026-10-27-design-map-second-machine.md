# Design map on a second machine implementation plan

> **For agentic workers:** Use superpowers:executing-plans. This plan is for NF-MVPWU8SQ5NVB
> (backlog/archive/nf-mvpwu8sq5nvb.md). Read the task first: its "Open choices" section is the decision record this plan
> executes, and its acceptance criteria are the contract. Most phases run on the operator's machines, not in the
> dispatched worktree; the agent's job in those phases is to hand the operator an exact, copy-pasteable step and
> to record the evidence that comes back.

**Goal:** Both live maps (`~/orbit-design-map-live`, `~/orbit-project-map-live`) are git clones of private map
repositories on every machine, the hybrid runtime serves them there, the product repository names the shared design
map and its own history map, and docs/DESIGN-MAP.md says how, so the next corpus repository is set up the same way.

**Architecture:** Plain git as transport, one private repository per corpus. The map format already makes that
safe: every generated file is a pure function of the entry bytes, every read hashes every byte, stale embeddings
demote to BM25. The plan adds only repository hygiene (ignores, attributes, a post-merge rebuild hook, one writer)
and settles two gaps that bite after the first push: `swap` discarding the clone, and Orbit's machine-bound embed
command.

**Tech Stack:** git, GitHub private repositories, the installed Orbit (`orbit design-map ...`), the setup-managed
Python runtime under `~/.orbit/design-map/`, Node tests.

**Spec:** backlog/archive/nf-mvpwu8sq5nvb.md (criteria, operator decisions, open choices 1–5, procedure steps 0–7);
docs/DESIGN-MAP.md "Sharing an outside map between machines", "Runtime setup", "Project-history intake", "Keeping the
project map current"; docs/MEMORY.md "The memory repository" (the precedent for a map-like folder as its own
repository).

## Who does what

| Phase | Runs where | Done by | Agent's deliverable |
|---|---|---|---|
| 0 Prerequisites | Orbit dev copy, CI | agent (own tasks) or operator decision | the decision recorded; the prerequisite PRs or a note that they landed |
| 1 Repositories | first machine | operator | the exact files and commands, pasted from this plan; evidence back |
| 2 Clones | second machine | operator | the commands; both machines' `hash` values recorded |
| 3 Runtime | second machine | operator | the commands; `setup --check` output and embed timings recorded |
| 4 Product config | product repository | operator (that repository's rules) | the config diff and test change, reviewed there |
| 5 Product history | product main checkout | operator | the intake commands; corpus size, cost, refused units recorded there |
| 6 Orbit docs | Orbit dev copy, CI | agent | the docs paragraph, test extensions, README index line, one PR |
| 7 Round trip and closure | both machines, Orbit PR | operator runs, agent records | `--run-checks` output, round-trip evidence, task closed in the docs PR |

The dispatched agent owns phases 0 (as mints or a decision request), 6 and 7's recording, and prepares every
operator step as a numbered block the operator can paste. It never runs machine steps itself: the worktree is
not the operator's home folder, and a clone, an install or a registration there proves nothing.

## Constraints and decisions

- Orbit stays general: the plan, the docs paragraph and the task name no project, person, organisation or home
  folder (tests/scan.test.mjs). The map repositories' names stay out of Orbit; `~/` paths as the task uses them
  are fine.
- The task is docs-only unless the operator widens it (task, "Agent assessment ... in tension"). Default: the two
  prerequisites of phase 0 are their own tasks in `depends_on`; this plan does not implement them inline.
- Commit named paths in the map repositories, never `git add -A` (docs/MEMORY.md precedent).
- One writing machine for builds; others pull (task, open choice 5).
- Embeddings are rebuilt per machine, not committed, unless the recorded embed timing on the second machine
  overturns that (task, open choice 3).
- Operator-run steps are evidence, not assumptions: every phase ends with what to paste back and where it is
  recorded. A step the operator has not reported is not done.
- Unit agents do not run `npm test` locally; the docs PR's `ci-ok` is suite-green (AGENTS.md). Run
  `orbit test affected` and the listed files.
- Never `cd` into or run `git -C` against another session's worktree (AGENTS.md).
- The figures this plan repeats (17,072 and 6,053 entries, seven `setup --check` rows, USD 9.62) are the task's,
  recorded from the first machine on 2026-10-26; phase 1 re-records the counts and hashes from live output and
  the PR body carries those, not the task's.
- Sequencing option: phases 1–3 may be run for the design map alone first (the smallest version that gets the
  second machine's sessions a map), with the project-map clone following; the operator put phases 4 and 5 in
  scope, so they are not dropped, only ordered after.

## Review focus

- Does the docs paragraph match what was actually done (option A or B, C or D), not what was recommended?
- Does the `.gitignore` cover everything a build writes into the map folder (`refresh/`, the lock, the
  validation record) so `git status` after a build shows only content?
- Is `.gitattributes` `* -text` present before the first commit, so no entry byte is ever normalized?
- Does the post-merge hook run the same `hash` and `embed` the docs name, from a folder where the configured model
  applies, and does a failing hook leave the clone usable (BM25) rather than half-indexed?
- Are both machines' `hash` values recorded and equal after the clone?
- Does the product repository get its own `projectMap.dir` and never Orbit's (AC6)?
- Is every claim in the docs paragraph exercised by a criterion or a test, and is every "proposed" interface
  marked so?

## Subagent utilisation

Use subagents where reads fan out or an independent view is worth its tokens; do the rest inline.

1. **Verify (phase 0, read-only):** one short read, inline or one `Explore` agent, confirms the two claims the
   task makes from code before anything is minted or pushed: (a) `swap` in ops/design_map_assemble.mjs renames
   folders whole and carries no `.git`, and refuses a candidate whose embeddings do not match the configured model
   and command; (b) `commandHash` in ops/design_map_provider.mjs gives only the default command the
   location-independent identity, `preparedProvider` substitutes the runtime only for that command, and `setup`
   in ops/design_map_setup.mjs runs a custom command as configured. The Socrates review of this plan (2026-10-27)
   confirmed (a) and most of (b) by reading those files; what remains is `preparedProvider`'s substitution, a few
   lines. If a claim is wrong, the corresponding open choice collapses and the task text is corrected before
   phase 1.
2. **Draft (phase 6, `general-purpose`):** one agent drafts the docs paragraph and the recipe edits from the
   task's step 1 and the recorded choices, with the tests/operator-docs.test.mjs extension, in the worktree. Brief it
   with the task's open choices as decided, the paragraph's required lead (**Orbit's own maps on another machine**)
   and the AC7 grep strings, and the scan rule.
3. **Fresh review (phase 6, read-only, `general-purpose`):** a reviewer that has not seen the draft reads the
   branch diff against the task's AC7 text and the review focus above, and returns findings with file and line.
   Give it the diff and the criteria, not the drafter's reasoning. Fix significant findings with a regression
   check where one is possible (a grep in the test), then re-run the affected tests.
4. **Socrates (once, before the PR):** `node ops/socrates.mjs --reviewer claude --file <this plan or the docs
   change> --context <main checkout>` for one independent critique; apply what improves the work and record what
   was declined and why in the PR body.

No subagent runs operator steps, pushes, merges, or edits the installed copy.

## Phase 0: Prerequisites and the decision gate

Settle open choices 1 and 2 before any map data is pushed. Both bite only after the push.

- [ ] Run the two verify subagents (above). Record their verdicts in the task's "Open choices" if they change
      anything.
- [ ] Open choice 1 (`swap` discards the clone). Default option A: mint a prerequisite task, kind `bugfix`,
      "`swap` carries `.git`, `.gitignore` and `.gitattributes` from the live folder into the new one, refusing a
      new folder that already has a `.git`; the rollback swap carries them back", with a test in
      tests/design-map-assemble.test.mjs (temp live folder with the three, swap, assert they moved with the live
      name and the `-prev-` folder has none; swap back). The test's candidate folder needs current embeddings
      matching the test's configured model and command, because `swap` refuses one without them before it reaches
      the rename (ops/design_map_assemble.mjs, `currentEmbeddings`); build them the way the existing swap tests
      there do. Add its id to this task's `depends_on`. Option B instead:
      no mint; phase 6's paragraph says the clone is never swapped and gives the copy-in recipe
      (`rsync --delete` of `entries/`, `trade-offs/`, `map.json`, `dropped-by-repair.json` from the assembled
      folder into the clone, then `hash`, `embed`, review, commit), and the recipe's "put in place by `swap`"
      sentence changes.
- [ ] Open choice 2 (machine-bound embed command). Default option C: mint a prerequisite task, kind `bugfix`,
      "remove `designMap.embed.command` and `designMap.rerank.command` from Orbit's `.orbit/config.json`; keep
      `model`; update the 'Orbit's own config names' sentence in docs/DESIGN-MAP.md; the first machine re-runs
      `orbit design-map embed` and `setup --check`". Add its id to `depends_on`. Option D instead: phase 2 clones
      the frozen build folder too and phase 3 recreates its `.venv-embeddings`; record that the embeddings keep a
      machine-coupled identity.
- [ ] Gate: `ops/backlog_cli.mjs ready NF-MVPWU8SQ5NVB` is ready and every `depends_on` task is DONE, and the
      operator has run `orbit update` on both machines. Only then phase 1.

**AC coverage:** AC1 (clone survives swap: review item), AC3 (commands resolve: the option C config or option D path).

## Phase 1: The two map repositories (first machine, operator)

Hand the operator this block with `<design-map-remote>` and `<project-map-remote>` filled by them (the names stay
out of Orbit). The files first, then the commands.

`.gitignore` in each map repository:

```gitignore
index.json
index-terms.json
index-validation.json
index-embeddings.json
index-vectors.f32
dedup-review.json
.design-map.lock
refresh/
.DS_Store
```

`.gitattributes` in each:

```gitattributes
* -text
```

`.githooks/post-merge` in each (executable):

```sh
#!/bin/sh
# After a pull changes entries, rebuild the generated indexes and embeddings
# so hybrid search never silently demotes to BM25 on this machine.
# Runs from the installed Orbit checkout so the configured model and command
# apply (both open-choice-2 options); embed also refreshes the term index and
# the validation record. It never runs `hash`: that rewrites the committed
# map.json, and a reading machine must not dirty it.
set -e
map="$(git rev-parse --show-toplevel)"
cd "${ORBIT_CHECKOUT:-$HOME/orbit}"
orbit design-map lint --dir "$map"
orbit design-map embed --dir "$map"
```

`ORBIT_CHECKOUT` names the installed copy when it is not `~/orbit`. A hook that fails leaves the clone usable:
lint refuses nothing a pull brought from a linted repository, and a failed `embed` leaves the previous embeddings
file intact (docs/DESIGN-MAP.md, "Optional local embeddings"), so search warns once and uses BM25 until the next
successful run. Say both in the docs paragraph.

- [ ] For each live map folder: `git init`, add the three files above, `chmod +x .githooks/post-merge`,
      `git config core.hooksPath .githooks`. Optional: `git config core.fsmonitor true` and
      `git config core.untrackedCache true`.
- [ ] Design map: `git add .gitignore .gitattributes .githooks entries trade-offs map.json` and
      `dropped-by-repair.json` if present; commit "Design map, assembled <date>"; `git remote add origin
      <design-map-remote>`; `git push -u origin main`.
- [ ] Project map: the same paths plus `sources segments.json raw`; commit; push to `<project-map-remote>`.
- [ ] `git status` in each must show nothing: a generated file that shows means the ignore list missed it; add
      it here and in the task before continuing.
- [ ] Record: both remotes exist and are private; `orbit design-map hash` and `hash --dir ~/orbit-project-map-live`
      output on the first machine (two SHA-256 values, pasted into the PR body).

**AC coverage:** AC1 and AC2 (the clone's `.git`, the committed ignore and attributes), AC7 (the hygiene the
paragraph documents is what was done).

## Phase 2: Clones (second machine, operator)

- [ ] `git clone <design-map-remote> ~/orbit-design-map-live` and
      `git clone <project-map-remote> ~/orbit-project-map-live`; in each, `git config core.hooksPath .githooks`
      (and the optional speed settings).
- [ ] Option D only: also clone the frozen build folder to `~/orbit-design-map`.
- [ ] From the installed Orbit checkout: `orbit design-map lint`, `orbit design-map hash`,
      `orbit design-map lint --dir ~/orbit-project-map-live`, `orbit design-map hash --dir ~/orbit-project-map-live`.
- [ ] Both machines run the same Orbit commit (`git -C ~/orbit rev-parse HEAD` on each; `orbit update` first).
- [ ] Record: the two `hash` values; they must equal the first machine's. A difference means a differing entry
      set or Orbit version: `git status` in the clone says which; stop and report rather than re-hashing. `hash`
      rewrites `map.json`, so a dirty `map.json` after it is that same signal; never commit it from the reading
      machine (open choice 5, one writer).

**AC coverage:** AC1 sub-criteria: `.git` present, entry count ≥ 17,072, lint passes. AC2: `.git`, `sources/`,
count ≥ 6,053, lint passes.

## Phase 3: Runtime (second machine, operator)

- [ ] From an adopted checkout with the installed copy's `orbit` (never a dev copy's): `orbit design-map setup
      --install`. Expect: venv under `~/.orbit/design-map/`, both models, the design map embedded, both clients
      registered. Time it.
- [ ] `time orbit design-map embed --dir ~/orbit-project-map-live`. Record the wall time.
- [ ] `orbit design-map setup --check`: seven ok rows. Paste the output.
- [ ] If `setup` or `embed` reports an interpreter it cannot find: phase 0 was not done (open choice 2). Stop and
      report; do not patch the path by hand.
- [ ] Restart open Claude Code and Codex sessions.
- [ ] Record the two embed timings in the task under open choice 3. Tens of minutes: option E stands. Hours:
      reopen option F before phase 7.

**AC coverage:** AC3 (seven rows), AC4 (both `search --hybrid --rerank` calls return rows with empty stderr; run
the AC4 check command verbatim and paste it).

## Phase 4: Product repository config (operator, that repository's rules)

The task's procedure step 4 is the specification; this plan does not restate it.

- [ ] Do step 4 on a branch in the product repository; land it by that repository's rules.
- [ ] Record the PR link in this task's PR body.

**AC coverage:** AC5 (every adopted project's `designMap.dir` has `entries/`; run the AC5 check and paste it),
AC6's config half.

## Phase 5: Product history map (operator, product main checkout, installed Orbit)

The task's procedure step 5 is the specification; this plan adds two things.

- [ ] Do step 5 (segment, distill under the cap, merge, lint, embed; `setup` last from the chosen checkout).
- [ ] Make `<map>` its own repository exactly as phase 1 (same three files), commit named paths, push to a third
      private remote. This is the first reuse of the channel and the proof it generalises.
- [ ] Record in the product repository: corpus size, provider cost, refused units; link it from this task's PR
      body.

**AC coverage:** AC6 (run its check and paste it: ≥ 100 entries, `sources/project-sources.json`, `segments.json`,
lint passes, no two projects share a folder).

## Phase 6: Orbit docs (agent, dev copy worktree)

- [ ] Branch from latest `main` in the worktree (`npm ci` there first).
- [ ] Draft subagent: in docs/DESIGN-MAP.md "Sharing an outside map between machines", add the paragraph led by
      **Orbit's own maps on another machine** with the order the task's AC7 gives (clone both; `lint` and `hash`
      for each; `setup --install`; `embed --dir ~/orbit-project-map-live`; `setup --check` seven ok rows), the
      hygiene of phase 1 (the three files, named-path commits, one writer, the hook and its model caveat), the
      side taken on open choices 1 and 2, and that a product project points `designMap.dir` at the shared map and
      builds its own `projectMap.dir`. Keep the recipe above it accurate to the chosen options.
- [ ] Extend tests/operator-docs.test.mjs: the existing "outside-map sharing recipe" test for any recipe sentence
      that changed, plus asserts for the new paragraph's lead, the `embed --dir ~/orbit-project-map-live` step and
      the hook's two commands paired with their CLI presence (`hash`, `embed` in ops/design_map.mjs).
- [ ] Run the AC7 check verbatim; `orbit test affected`; `node --test` on the listed files;
      `node ops/backlog_cli.mjs lint`.
- [ ] Fresh-review subagent on the diff; fix significant findings; re-run.
- [ ] Socrates once (subagent 4); apply or decline with reasons in the PR body.
- [ ] Mark AC7 (`ops/backlog_cli.mjs ac NF-MVPWU8SQ5NVB AC7`) and commit the mark with the docs change.

**AC coverage:** AC7 wholly; AC8 by this PR's `ci-ok` (do not run `npm test` locally).

## Phase 7: Round trip, run-checks, closure

- [ ] Operator, first machine: one trivial entry edit (or a scheduled refresh), commit named paths, push.
      Second machine: `git pull` in the clone; the post-merge hook runs; `orbit design-map setup --check` still
      seven ok rows; `hash` equal on both. Paste both.
- [ ] Operator, second machine, Orbit checkout: `orbit backlog lint --run-checks NF-MVPWU8SQ5NVB`. AC1 to AC7
      pass there. Paste the output into the PR body.
- [ ] Agent: mark AC1 to AC6 from that output (`ops/backlog_cli.mjs ac ...`), stage closure
      (`ops/backlog_cli.mjs done NF-MVPWU8SQ5NVB`) in the docs PR, leaving AC8 to `ci-ok`; name the run id, head
      SHA and result in the PR body once it is green.
- [ ] Push and open the PR when the operator asks; merge when the operator says so (AGENTS.md).

## Evidence record (PR body template)

```text
Prerequisites: <task ids> DONE; orbit update on both machines at <commit>
Open choices taken: 1=<A|B> 2=<C|D> 3=<E|F> 4=<G> 
Design map hash: first <sha256> / second <sha256>
Project map hash: first <sha256> / second <sha256>
setup --install wall time: <m:ss>; embed project map: <m:ss>
setup --check: <seven rows pasted>
AC4 check output: <pasted>
Product repository PR: <link>; product history intake: <entries> entries, USD <cost>, <refused> refused
Round trip: <date>, hook ran, setup --check ok, hashes equal
--run-checks: <pasted>
Socrates: applied <n>, declined <n> (<why>)
ci-ok: run <id>, head <sha>, <result>
Lesson: <one or none>
```

## Socrates review of this plan (2026-10-27, claude, default profile)

Applied: the post-merge hook no longer runs `hash` (it rewrote the committed `map.json`) and runs from the
installed checkout so the configured command applies under either side of open choice 2; option A's prerequisite
names `swap`'s embeddings precondition for its test; the README index step is gone (done with this plan); the
verify step is one read, not two agents; phases 4 and 5 reference the task's steps instead of restating them; the
figures are attributed; the design-map-first sequencing is recorded as an option.

Declined: splitting phases 4 and 5 out of the task. The operator put the product's history intake in scope
(task, operator decisions); sequencing them last covers the review's "smallest version" without changing scope.

## AC decomposition

| AC | Sub-criterion | Phase | Proof |
|---|---|---|---|
| AC1 | `~/orbit-design-map-live/.git` exists | 2 | check command |
| AC1 | ≥ 17,072 entries | 2 | check command |
| AC1 | `orbit design-map lint` passes | 2 | check command |
| AC1 | `.gitignore`, `.gitattributes` committed | 1 | review: `git ls-files` in the clone |
| AC1 | clone survives `swap` | 0 | review: prerequisite DONE (A) or docs say never swapped (B) |
| AC2 | `.git`, `sources/`, ≥ 6,053 entries, lint | 2 | check command |
| AC3 | seven ok rows | 3 | check command, pasted |
| AC3 | commands resolve on this machine | 0, 3 | option C config in Orbit, or option D path present |
| AC4 | design and project hybrid search return rows, empty stderr | 3 | check command, pasted |
| AC5 | every adopted project's `designMap.dir` has `entries/` | 4 | check command, pasted |
| AC5 | product config PR extends test keys and MCP servers | 4 | review: PR link |
| AC6 | own `projectMap.dir`, ≥ 100 entries, sources, segments, lint, no sharing | 5 | check command, pasted |
| AC6 | corpus size, cost, refused recorded | 5 | review: product repository record |
| AC7 | paragraph lead and embed step present | 6 | check command |
| AC7 | hygiene, options taken, product pointer in the paragraph | 6 | review, operator-docs test |
| AC8 | suite green | 6 | `ci-ok` on the final head |
