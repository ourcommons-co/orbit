---
id: NF-MVPWU8SQ5NVB
title: "Serve the live design map on a second machine: clone both map repositories, install the runtime, point every adopted project at the map, build the product's own history map"
type: CH
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 5
depends_on:
  - T-MVQAUW3BAH5W
  - T-MVQAUW6U1FIL
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "`~/orbit-design-map-live`, the folder Orbit's `.orbit/config.json` names as `designMap.dir`, is a git clone of the operator's private design-map repository, not a loose copy: its `entries/` hold the full assembled map, at least 17,072 entries (the live count recorded on 2026-10-26), not the nine-entry starter, and `orbit design-map lint` run from the Orbit checkout passes. The clone carries the repository's committed `.gitignore` and `.gitattributes` (procedure step 1), so generated indexes never enter history and entry bytes are never normalized; review item: the clone survives the next `assemble` + `swap` on the first machine (procedure step 0, option A or B), which the check cannot prove."
    check:
      command: "test -d ~/orbit-design-map-live/.git && [ \"$(find ~/orbit-design-map-live/entries -name '*.md' | wc -l)\" -ge 17072 ] && orbit design-map lint"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-accurate
    text: "`~/orbit-project-map-live`, named as `projectMap.dir`, is a git clone of the operator's private project-map repository holding Orbit's own history: at least 6,053 entries, with the intake's `sources/` snapshot beside them so `orbit design-map refresh --class project` can diff against the built source set, and `orbit design-map lint --dir ~/orbit-project-map-live` passes."
    check:
      command: "test -d ~/orbit-project-map-live/.git && test -d ~/orbit-project-map-live/sources && [ \"$(find ~/orbit-project-map-live/entries -name '*.md' | wc -l)\" -ge 6053 ] && orbit design-map lint --dir ~/orbit-project-map-live"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: docs-accurate
    text: "`orbit design-map setup --check`, run from the Orbit checkout with the installed copy's command, reports ok on all seven rows: environment, embedding model, rerank model, runtime manifest, embeddings, Claude Code and Codex. The runtime was provisioned by `orbit design-map setup --install` (Python venv, both local models, the design map's embeddings, both client registrations with `--dir`, `--project-dir` and the query log). A missing or stale row fails this. The embedding and rerank commands that `setup`, `embed` and hybrid search run must resolve on this machine: either Orbit's `designMap.embed.command` and `designMap.rerank.command` are unset so the setup-managed runtime under `~/.orbit/design-map/` is used (procedure step 0, option C), or the configured custom interpreter path exists here too (option D)."
    check:
      command: "orbit design-map setup --check"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-accurate
    text: "Both maps have current embeddings, so hybrid retrieval runs without fallback and the brief pointer advertises `--hybrid --rerank`: from the Orbit checkout, `orbit design-map search --map design --hybrid --rerank <terms> --json` and the same with `--map project` each return at least one row and write nothing to stderr (a `using BM25 alone` fallback or stale-embedding warning fails this). The project map's embeddings come from `orbit design-map embed --dir ~/orbit-project-map-live`; setup embeds only the design map."
    check:
      command: "e=$(mktemp); for m in design project; do orbit design-map search --map $m --hybrid --rerank 'Prefer one parser at the boundary over scattered checks' --max 3 --json 2>>\"$e\" | node -e 'const r=JSON.parse(require(\"fs\").readFileSync(0,\"utf8\"));process.exit(Array.isArray(r)&&r.length?0:1)' || exit 1; done; test ! -s \"$e\""
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    covers: docs-accurate
    text: "Every adopted project checked out directly under the home folder (each `~/<repo>/.orbit/config.json`) has `designMap.dir` naming a folder whose `entries/` exist. For the product repository that is the shared `~/orbit-design-map-live`, set by a product-repository pull request that also extends its config test's known top-level keys and adds the read-only `design-map` server (`{ops}/design_map.mjs mcp --dir <map>`) to its `brainstorm.mcpServers` and reviewer list, so brainstorm and Socrates sessions there can reach it; the opt-in is reviewed in that pull request, not proven by the check. The product's own project history is AC6."
    check:
      command: "node -e 'const fs=require(\"fs\"),os=require(\"os\"),p=require(\"path\");const home=os.homedir();let bad=0,seen=0;for(const d of fs.readdirSync(home,{withFileTypes:true})){if(!d.isDirectory())continue;const f=p.join(home,d.name,\".orbit\",\"config.json\");if(!fs.existsSync(f))continue;seen++;const c=JSON.parse(fs.readFileSync(f,\"utf8\"));const dir=c.designMap&&c.designMap.dir;const abs=dir?(dir.startsWith(\"~/\")?p.join(home,dir.slice(2)):p.resolve(p.join(home,d.name),dir)):null;const ok=abs&&fs.existsSync(p.join(abs,\"entries\"));console.log(d.name+\": \"+(dir||\"(no designMap.dir)\")+\" \"+(ok?\"ok\":\"MISSING\"));if(!ok)bad++;}process.exit(seen&&!bad?0:1)'"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-accurate
    text: "The product repository has its own project-history map, never Orbit's: its `.orbit/config.json` names a `projectMap.dir` under the home folder outside every checkout, distinct from every other adopted project's, and that folder holds a map built by the project-history intake over the product's committed history (`orbit design-map segment --class project`, `distill`, `merge`, then `lint` and `embed`, run from the product's main checkout with the installed Orbit): `sources/project-sources.json` and `segments.json` are present, `entries/` holds at least 100 entries, and `orbit design-map lint --dir <that folder>` passes. The run's corpus size, provider cost and refused units are recorded in the product repository (its task or runbook) and reviewed in that pull request, not proven by the check. Every adopted project that names a `projectMap.dir` meets the same test, and no two adopted projects with different names share one."
    check:
      command: "node -e 'const fs=require(\"fs\"),os=require(\"os\"),p=require(\"path\"),cp=require(\"child_process\");const home=os.homedir();const dirs=new Map();let bad=0,seen=0;for(const d of fs.readdirSync(home,{withFileTypes:true})){if(!d.isDirectory())continue;const f=p.join(home,d.name,\".orbit\",\"config.json\");if(!fs.existsSync(f))continue;const c=JSON.parse(fs.readFileSync(f,\"utf8\"));const dir=c.projectMap&&c.projectMap.dir;if(!dir){console.log(d.name+\": no projectMap.dir\");continue;}seen++;const abs=dir.startsWith(\"~/\")?p.join(home,dir.slice(2)):p.resolve(p.join(home,d.name),dir);const prev=dirs.get(abs);if(prev&&prev!==c.name){console.log(d.name+\": shares \"+dir+\" with \"+prev);bad++;}dirs.set(abs,c.name);let n=0;try{n=fs.readdirSync(p.join(abs,\"entries\"),{recursive:true}).filter(x=>String(x).endsWith(\".md\")).length;}catch{}const ok=n>=100&&fs.existsSync(p.join(abs,\"sources\",\"project-sources.json\"))&&fs.existsSync(p.join(abs,\"segments.json\"))&&cp.spawnSync(\"orbit\",[\"design-map\",\"lint\",\"--dir\",abs],{stdio:\"ignore\"}).status===0;console.log(d.name+\": \"+dir+\" \"+n+\" entries \"+(ok?\"ok\":\"FAIL\"));if(!ok)bad++;}process.exit(seen>=2&&!bad?0:1)'"
      expected_exit: 0
      timeout_s: 900
  - id: AC7
    done: true
    covers: docs-accurate
    text: "Review item: docs/DESIGN-MAP.md's 'Sharing an outside map between machines' gains a paragraph led by **Orbit's own maps on another machine** saying that the configured `~/orbit-design-map-live` and `~/orbit-project-map-live` are clones of the operator's private map repositories (never named in Orbit's docs: the scan forbids it), and giving the order: clone both; `orbit design-map lint` and `hash` for each; `orbit design-map setup --install` from an adopted checkout, which embeds the design map and registers both clients; `orbit design-map embed --dir ~/orbit-project-map-live` for the project map; then `setup --check` reports seven ok rows. It also says a product project points `designMap.dir` at the shared map and builds its own history into its own `projectMap.dir` with the project-history intake, never sharing Orbit's. The paragraph, or the recipe above it, also carries the repository hygiene of procedure step 1 (what is committed and ignored, `.gitattributes` with `* -text`, one writing machine, the post-merge rebuild hook) so the next corpus repository is set up the same way. Its substance is reviewed in the pull request; the check proves the paragraph exists and names the project-map embed step."
    check:
      command: "grep -q 'own maps on another machine' docs/DESIGN-MAP.md && grep -q 'embed --dir ~/orbit-project-map-live' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific: the task, the docs paragraph and the check commands name no project, person or home folder) and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
---

Orbit's engineering knowledge is its design map: 17,072 atomic entries distilled from the book library and the
RFC intake (docs/DESIGN-MAP.md; the fourth intake in docs/research/design-map-build-batch4.md), served from
`~/orbit-design-map-live`, beside Orbit's own project-history map (6,053 entries, `~/orbit-project-map-live`), a
confined Python runtime for hybrid search and reranking, and a `design-map` MCP server registered in Claude Code
and Codex. All of that exists on the operator's first machine, where `orbit design-map setup --check` passed its
seven rows on 2026-10-26 (docs/research/design-map-rfc-procedure-repair.md, "Operator adoption on 2026-10-26").

The operator's second machine has none of it, yet Orbit's `.orbit/config.json` already names both folders: there
is no map folder, no runtime manifest under `~/.orbit/design-map/` and no client registration, and `setup --check`
reports every row missing or stale. Sessions there already reach for the map and fail: `.orbit/design-map-queries.jsonl`
in the dev copy logged three CLI searches on 2026-10-26 that ended in `entries: ENOENT ... orbit-design-map-live`.
The product repository adopted on that machine has no `designMap` setting at all, so its mint, task and brainstorm
briefs carry no pointer line and its task briefs no **Design map** consultation step; its config test pins the
allowed top-level keys, so adding one is a small pull request there.

The operator wants the map available to Orbit sessions on that machine in both repositories, and wants this landed
before the product's own knowledge base (legislation, property law, best-practice guides and other collateral that
should inform both building the platform and, later, its in-app assistant) is built, so that knowledge base reuses
the same channel: a private map repository per corpus, cloned per machine, read by the same tooling.

**What the sharing channel is today (agent assessment, 2026-10-27).** The "sharing infra" is the 35-line recipe at
docs/DESIGN-MAP.md "Sharing an outside map between machines", the test that pins its wording
(tests/operator-docs.test.mjs, "outside-map sharing recipe"), and this task. No Orbit code commits, pushes, pulls or
syncs a map. What makes plain git a safe transport is the map format itself, built for other reasons: every file
except `entries/`, `trade-offs/` and `map.json` is a pure function of the entry bytes plus configuration
(`index.json`, the BM25 term index, the seeded held-out split, `index-validation.json`, the embeddings keyed by map
hash and command identity), every read hashes every entry byte against `map.json` and the validation record, stale
embeddings are detected and demoted to BM25 rather than served, and lint refuses links and special files. So the
source of truth is roughly 23,000 small Markdown files, everything derived is checked against them, and a clone
that is behind or half-pulled cannot be mistaken for current. The gaps the assessment found are folded into the
decisions, the open choices and the procedure below; the two that must be settled before the data is pushed are
`swap` discarding the clone (open choice 1) and Orbit's machine-bound embed command (open choice 2).

## Operator decisions (2026-10-27)

- Operator decision (2026-10-27): transport is a private git repository per map, pushed from the first machine and
  cloned on the second to the configured paths; indexes and embeddings are rebuilt on each machine
  (docs/DESIGN-MAP.md, "Sharing an outside map between machines"). Not a one-off copy of the folders.
  Agent assessment (2026-10-27) supporting it: for this data git is the right transport. The corpus is ~17k + ~6k
  text files of a few KB each (tens of MB of Markdown, a clone of perhaps 20–30 MB), curated content the operator
  will want to roll back, read by tooling that assumes a consistent entry set. Git gives history, an atomic
  checkout state, per-file merges and private hosting the organisation already has. Rejected alternatives: a
  file-sync service or rsync (no history, and a folder mid-sync is a half state the tools would rescan and could
  serve inconsistently), an object bucket (no diff or history story), a database or service (the format is
  designed to need none). One repository per corpus rather than one "maps" repository, because the lifecycles
  differ: the design map changes rarely by `assemble` + `swap`, Orbit's project map daily by `refresh`, and the
  product knowledge base will be a third.
- Operator decision (2026-10-27): the second machine gets the full hybrid runtime through `orbit design-map setup
  --install`, not BM25 alone. `setup` registers the MCP server only once the Python environment is ok
  (ops/design_map_setup.mjs), and briefs advertise `--hybrid --rerank` only when both maps have current embeddings.
- Operator decision (2026-10-27): the task includes the product repository's Orbit config, so its briefs carry the
  pointer and consultation step; user MCP registration alone would give only interactive sessions the tools.
- Operator decision (2026-10-27): each project keeps its own project-history map; Orbit ships the framework and
  schema with each instance. The product repository gets the shared design map and a separate project history of
  its own. Orbit's own history map therefore comes to the second machine for Orbit sessions (AC2); the product's
  history is a `--class project` intake into its own `projectMap.dir` (AC6).
- Operator decision (2026-10-27): the product's own project-history intake is part of this task, not a follow-on
  (added after the first landing of this task, which had left it to the product backlog).

Agent decision (2026-10-27): kind `docs`, owner operator, one task across both repositories, because Orbit's code does not change: the deliverable is the machine state the docs already describe plus one docs paragraph, and every criterion proves a path or command the docs name works as written. Alternatives: kind `feature` adding a `map: missing` row to `setup --check` (rejected: the operator asked for availability, not tooling, and a code change widens the scope and the CI run); two tasks, one for the machine and one for the product repository (rejected: the operator chose one task covering both, and the product change is a config edit the operator lands by that repository's rules).

Agent assessment (2026-10-27), in tension with the decision above: two things the assessment found are not
machine state but Orbit changes, and the task should say which way they go before the data is pushed, because
both bite only after the push (open choices 1 and 2 below). Two ways to hold them:

- **Keep this task docs-only** and land the Orbit changes first as their own small tasks (a `bugfix` for the
  machine-bound embed command, a `feature` or `bugfix` for `swap`), adding them to `depends_on`. Pros: this task
  keeps its kind and its promise that every criterion proves a documented path; each Orbit change gets its own CI
  run, tests and review; the dispatched agent for this task runs commands, not code. Cons: two more tasks to mint
  and land before step 1 can start; the operator sequences three things instead of one.
- **Widen this task** to carry the Orbit changes (kind becomes `feature`, points rise). Pros: one task, one
  sequence, nothing waits on a mint. Cons: a config and code change ride in a docs task whose checks run on a
  machine, not in CI; the `swap` change needs a test in tests/design-map-assemble.test.mjs that this task's
  criteria do not name; a wider PR is slower to review.

The assessment recommends the first (keep docs-only, mint the two prerequisites), and the procedure below is
written for either: step 0 names the prerequisites with their options so whichever task carries them, the agent
or operator running steps 1–7 can see whether they are in place.

Points 5: two repositories to create and push from the first machine, two clones, a model download and the
embedding of about 23,000 entries, one product-repository pull request and one docs pull request, all mechanical,
plus the product's history intake: provider turns over its committed history under the pipeline's cumulative cap
(Orbit's own 1,028-source intake cost USD 9.62 on Haiku after a Sonnet pilot, NF-MV8S9J43MM98), then lint and embed.
Step 0's prerequisites are not in these points: as separate tasks they carry their own; if the operator widens this
task to include them, add 2 (the `swap` change with its test, the config change with its docs line).
`unblock: build/easy` because the product knowledge base and the product history intake wait on it.

## Open choices (agent assessment, 2026-10-27)

Each is a real fork the operator or the dispatched agent must take; both sides are kept here with their costs.
The recommendation is marked, not decided.

1. **`swap` discards the clone.** `orbit design-map swap <new> <live>` (ops/design_map_assemble.mjs, `swap`)
   renames the live folder to `<live>-prev-<stamp>` and renames the assembled folder into its place. The
   assembled folder has no `.git`, so the first `assemble` + `swap` after AC1 holds turns `~/orbit-design-map-live`
   back into a loose copy, and the `-prev-` folder walks off with the clone. AC1 as written cannot see this.
   - **Option A (recommended): `swap` carries the clone.** Before the final rename, `swap` moves `.git`,
     `.gitignore` and `.gitattributes` from the old live folder into the new one (refusing if the new folder
     already has a `.git`). Pros: the "served folder is the clone" model AC1 asks for keeps holding; a swap then
     shows up as a large working-tree diff to commit, which is exactly the review the operator wants on a rebuild;
     one small change in one function, testable in tests/design-map-assemble.test.mjs with a temp repository.
     Cons: an Orbit code change; after a swap the old `.git` no longer matches the `-prev-` folder, so a rollback
     by swapping back must carry it back the same way (the same code path does).
   - **Option B: the clone is the source of truth, `swap` is not used on it.** `assemble --out` produces a
     candidate beside the clone; the operator copies its `entries/`, `trade-offs/`, `map.json` and
     `dropped-by-repair.json` into the clone (`rsync --delete` of those paths), runs `hash` and `embed` there,
     reviews `git status`, commits and pushes. Pros: no Orbit change; the clone is never renamed, so nothing
     can lose it; the commit is the publication step. Cons: loses `swap`'s guarantee that a reader sees the old
     map or the new one, never a mix (a copy into the live folder is not atomic, so do it when no session is
     reading, or copy into a second clone and `swap` that: which brings option A back); the docs sentence "put
     in place by `orbit design-map swap`" and the follow-on's `assemble`, then `swap` recipe change to match.
2. **Orbit's embed and rerank commands are machine-bound.** Orbit's `.orbit/config.json` sets
   `designMap.embed.command` and `designMap.rerank.command` to a Python under the frozen build folder
   (`~/orbit-design-map/.venv-embeddings/`), which this task does not bring to the second machine. Reading
   ops/design_map_provider.mjs `preparedProvider` and ops/design_map_setup.mjs: the setup-managed runtime under
   `~/.orbit/design-map/` is substituted only when the command is the built-in default; a custom command is run
   as written. So on the second machine `setup --install` would build its runtime and then `embed`, hybrid search
   and `setup`'s own embedding step would exec a Python that does not exist, failing AC3 and AC4.
   - **Option C (recommended): drop both `command` keys from Orbit's config** (keep `model`). Pros: the setup
     runtime is used on every machine with no per-machine config; the embeddings' `command_hash` becomes the
     location-independent built-in identity (`orbit:sentence-transformers-v1`), which docs/DESIGN-MAP.md names as
     the precondition for ever committing embeddings (open choice 3); `swap`'s and the brief pointer's "same
     model and command" checks pass on both machines. Cons: a one-line config change in Orbit, and the first
     machine must re-embed once (the saved `command_hash` changes) and re-run `setup --check`; the research
     evaluations pinned to the frozen build folder keep their own venv and are untouched.
   - **Option D: keep the custom command and recreate its path on the second machine** (clone the frozen build
     folder too, create its `.venv-embeddings`). Pros: no Orbit change; the first machine stays as it is. Cons: a
     third clone and a second Python environment per machine, both undocumented; the `~` in the command only
     makes it portable while every machine lays out its home folder the same way; the embeddings keep a
     machine-coupled identity, so open choice 3 stays closed.
3. **Embeddings: rebuild per machine or commit them.** The design map's `index-vectors.f32` is about 52 MB
   (17,072 × 768 × 4 bytes) and the project map's about 18 MB; both change wholesale on every `embed`.
   - **Option E (recommended now): rebuild on each machine**, as the recipe says. Pros: no binary in history, no
     Git LFS, no identity coupling; `embed` is deterministic for the same model files. Cons: a CPU embed of
     ~23,000 entries on every fresh machine and after every pull that changes entries (time it on the second
     machine and record it here; a figure in the tens of minutes is acceptable, hours is not).
   - **Option F: commit the pair `index-embeddings.json` + `index-vectors.f32` through Git LFS.** Pros: a clone
     is immediately hybrid-ready; one embed per change instead of one per machine. Cons: 52 MB is above
     GitHub's 50 MB per-file warning (100 MB is the hard limit), so LFS is required, with its quota; every
     re-embed adds the full file to history; only valid once the identity is location-independent (option C),
     and still only while model files and prefixes match on every machine. Revisit if option E's timing is bad.
4. **Who commits after a build.** `refresh --class project` publishes entries into `~/orbit-project-map-live`
   on a schedule but nothing commits or pushes them, and `orbit memory` is the precedent for Orbit committing
   its own writes (docs/MEMORY.md, "The memory repository": named paths, never `-A`).
   - **Option G (this task): manual.** After a refresh or an assemble on the first machine, the operator commits
     the named paths and pushes; the second machine pulls. Pros: nothing to build; the operator reviews each
     publication. Cons: the second machine drifts until someone remembers; a daily scheduled refresh makes that
     the normal state.
   - **Option H (follow-on mint): `refresh` commits after publication**, named paths under the map lock, and
     optionally pushes. Pros: the clone is current whenever the schedule ran. Cons: an Orbit change with a
     test; a push from a scheduled job needs credentials the job can reach; a failed push must not undo the
     publication. Recorded under "Related and follow-on".
5. **One writer.** Builds (`assemble`, `refresh`, `repair`, `hash` when it changes `map.json`) run on one
   machine; every other machine only pulls. Entries merge per file, but `raw/`, `sources/` and `segments.json`
   are a catalog with one next generation and will not merge if two machines refresh. This is a rule, not a
   mechanism: record it in the docs paragraph (AC7). Two machines that both need to build take turns through
   a push and a pull, as with any repository.

## Procedure for the operator

**Plan: docs/superpowers/plans/2026-10-27-design-map-second-machine.md.** The dispatched agent follows it: it
breaks the steps below into phases with who runs each (agent in the worktree, operator on a machine), the exact
files for step 1, the subagents to use, an evidence template for the PR body and a table mapping every criterion to
its sub-criteria and proof. Read it before the first command; a step the plan assigns to the operator is handed
over as a pasteable block and its reported output recorded, never run from the worktree.

Surfaces: two new private map repositories under the organisation (their names stay out of Orbit's docs and this
backlog; tests/scan.test.mjs forbids the organisation's name), `~/orbit-design-map-live` and
`~/orbit-project-map-live` on the second machine, `~/.orbit/design-map/` (runtime manifest, venv, models), the
Claude Code and Codex user MCP registrations, the product repository's `.orbit/config.json` and its config test,
docs/DESIGN-MAP.md (AC7), and, depending on open choices 1 and 2, Orbit's `.orbit/config.json` (the embed and
rerank `command` keys) and `swap` in ops/design_map_assemble.mjs.

0. Before any data is pushed, settle open choices 1 and 2 and confirm they are in place: either the prerequisite
   tasks in `depends_on` have landed and `orbit update` has run on both machines, or this task was widened to
   carry them. Concretely: `swap` carries `.git` (option A) or the docs and follow-on say the clone is never
   swapped (option B); Orbit's config has no `designMap.embed.command` and no `designMap.rerank.command`
   (option C), in which case the first machine runs `orbit design-map embed` once more and `setup --check` before
   step 1, or the custom path is recreated on the second machine (option D). A dispatched agent that finds
   neither side of a choice in place stops and reports rather than picking one.
1. On the first machine, make each live map folder a git repository and push it to a new private remote: commit
   `entries/`, `trade-offs/`, `map.json` and `dropped-by-repair.json` when present; for the project map also
   `sources/`, `segments.json` and `raw/`, since `refresh --class project` diffs against the built source set and
   re-distilling them costs provider turns. Commit a `.gitignore` naming `index.json`, `index-terms.json`,
   `index-validation.json`, `index-embeddings.json`, `index-vectors.f32`, `dedup-review.json`,
   `.design-map.lock`, `refresh/` (the project map's scratch, journal and `publish-next/` live there) and
   `.DS_Store`; each machine regenerates the indexes (open choice 3 says why the embeddings are not committed
   now). Commit a `.gitattributes` with `* -text`: the map hash is over exact entry bytes, so any line-ending
   normalization between clones would change it silently. Commit `.githooks/post-merge` running
   `orbit design-map hash --dir "$PWD" && orbit design-map embed --dir "$PWD"` (both read the installed Orbit)
   and set `git config core.hooksPath .githooks` in each clone, as Orbit's own repository does; without it a
   pull that changes entries leaves BM25 self-healing in memory but embeddings stale, and search demotes to
   BM25 with one stderr line that nobody reads. Use `git add` with the named paths above, never `-A`, so a
   stray lock or scratch file never lands. The corpus is book-derived: the repositories stay private, under the
   organisation, and their names stay out of Orbit's docs and this backlog. Optional in each clone, for 17k
   files on APFS: `git config core.fsmonitor true` and `git config core.untrackedCache true`.
2. On the second machine, clone each to its configured path, set `core.hooksPath` as in step 1, then from the
   installed Orbit checkout run `orbit design-map lint` and `orbit design-map hash`, and the same with
   `--dir ~/orbit-project-map-live`. Both machines must run the same Orbit commit when they run `hash`: it
   rewrites the hash in `map.json`, which is deterministic over the entry bytes, so a differing value means a
   differing entry set or a differing Orbit, and `git status` in the clone will show which. Record the `hash`
   output here or in the PR body alongside the first machine's.
3. Run `orbit design-map setup --install` from an adopted checkout (the installed copy's `orbit`, never a dev copy's:
   setup registers the absolute `bin/orbit` it discovers). It creates the venv under `~/.orbit/design-map/`,
   downloads the configured embedding and rerank models, embeds the design map and registers both clients. Then
   `orbit design-map embed --dir ~/orbit-project-map-live`, then `orbit design-map setup --check`: seven ok rows.
   Time the two embeds and record them here (open choice 3 turns on that figure). If `setup` or `embed` reports
   an interpreter it cannot find, step 0 was not done: open choice 2 is the cause, not the runtime.
   Restart open Claude Code and Codex sessions so they pick up the registration.
4. In the product repository, on a branch: set `"designMap": { "dir": "~/orbit-design-map-live" }`, add
   `designMap` to the config test's known keys, add a read-only `design-map` entry to `brainstorm.mcpServers`
   (`node {ops}/design_map.mjs mcp --dir <absolute map path>`, as docs/DESIGN-MAP.md "Restricted sessions" shows)
   and to `reviewerServers`; in the same change set `projectMap.dir` to a folder of its own under the home folder,
   outside every checkout (its history, never Orbit's `~/orbit-project-map-live`); land it by that repository's
   rules.
5. Build the product's history map from its main checkout with the installed Orbit, as docs/DESIGN-MAP.md
   "Project-history intake" shows: `segment --class project . --out <map>/segments.json --report` (the first run
   needs `gh` for the merged pull-request list), `distill --class project . --raw <map>/raw` under the pipeline's
   cumulative cost cap (choose the model as Orbit's intake did: a Sonnet pilot, then Haiku if the corpus is large),
   `merge --raw <map>/raw --out <map>`, then `lint --dir <map>` and `embed --dir <map>`. Record corpus size, cost
   and refused units in the product repository. The user-level MCP registration carries one `--project-dir`: run
   `orbit design-map setup` last from the checkout whose history the `design-map` MCP tool should serve (briefs
   and CLI search use each project's own configured map regardless), and record the choice in the product task.
6. In Orbit, on a branch from the dev copy: the docs paragraph of AC7, in a pull request of its own. It carries
   the step 1 hygiene (committed and ignored paths, `.gitattributes`, the post-merge hook, one writer, named-path
   commits) so the product knowledge base repository is set up the same way without rediscovering it, and it
   states which side of open choices 1 and 2 was taken, since the recipe's sentence "put in place by
   `orbit design-map swap`" and the embed-command paragraph depend on them. Also the "Orbit's own config names"
   sentence under "Folder and configuration" if option C removed the command keys.
7. Run `orbit backlog lint --run-checks NF-MVPWU8SQ5NVB` from the Orbit checkout on the second machine: AC1 to AC7
   pass there; AC8 is the docs pull request's `ci-ok`. Then, as a last proof that the channel round-trips, make
   one trivial entry change on the first machine (or let a scheduled refresh make one), commit the named paths,
   push, pull on the second machine, and confirm the post-merge hook left `setup --check` at seven ok rows and
   `hash` equal on both. Record that round trip in the PR body.

## Tests that prove it

If this task stays docs-only (the recommended side of the agent assessment): no Orbit code changes, so no new
test file. AC1 to AC6 are run on the second machine by `orbit backlog lint
--run-checks`, each against a real path or command the docs name (AC6 lints every adopted project's own history
map and refuses a shared one); AC7 pairs the docs grep with the commands the paragraph names (AC3, AC4, AC6); AC8
is the suite, with tests/scan.test.mjs keeping the task and docs free of the
product's, the operator's and the organisation's names and of home folders, and tests/operator-docs.test.mjs
pinning the operator-facing docs. If the docs paragraph names a new command form, extend tests/operator-docs.test.mjs
as that test's header says; the "outside-map sharing recipe" test there pins the recipe's wording, so a changed
recipe sentence (option B's, or option C's config line) changes that test in the same PR.

If the task is widened to carry step 0: option A needs a case in tests/design-map-assemble.test.mjs that builds a
temporary live folder with a `.git` directory, `.gitignore` and `.gitattributes`, swaps a new folder in and asserts
the three moved with the live name and the `-prev-` folder has none, plus the rollback swap carrying them back;
option C needs tests/config.test.mjs (or wherever Orbit's own config is pinned) to accept the absent keys and
tests/operator-docs.test.mjs for the docs line. Neither check runs on a machine: both are CI.

What no test proves, and review must: that the first machine's `hash` equals the second's after the clone (step 2
records both); that the round trip of step 7 happened; that the `-prev-` folder after a swap is the one without
`.git` and not the clone (option A) or that no swap touched the clone (option B).

## Related and follow-on

- RS-MVNGQRVXFXTJ registers a real-world re-test of the design map in a product repository with required
  consultation: it needs the product repository to name the map (AC5), so this task lands first.
- BF-MVOJTWXUUT3B tracks the cold first-query cost (68.5 s on the first machine); `setup` writes Codex's
  `tool_timeout_sec = 120` as the mitigation. Expect the same cold start here.
- NF-MV3IAFT1A2SV (bootstrap.sh) is the adjacent machine-provisioning task; it does not cover maps.
- Follow-on, to mint in the product backlog after this lands: the product knowledge base (legislation, property
  law, best-practice guides) as a further private map repository or an assembled map joining builds
  (`orbit design-map assemble`, then `swap`), served through the same `designMap.dir`; and the product's
  `refresh --class project` schedule once its map exists (docs/DESIGN-MAP.md "Keeping the project map current").
- Observed while minting, for a later Orbit mint: `orbit design-map setup` writes one user-level MCP registration
  with one `--project-dir`, so with two adopted projects on a machine the `design-map` MCP tool serves one
  project's history in every repository; a project-scoped registration would serve each project its own.
- Observed while minting, for a later Orbit mint: `setup --check` reports a missing map folder as
  `embeddings: stale — entries: ENOENT ...`; a `map: missing — <dir>` row would name the real fault on a fresh
  machine.
- Prerequisite to mint if the task stays docs-only (open choice 1, option A): `swap` carries `.git`,
  `.gitignore` and `.gitattributes` from the live folder into the new one, with a test in
  tests/design-map-assemble.test.mjs; kind `bugfix` or `feature`, one function. Add it to `depends_on` here.
- Prerequisite to mint if the task stays docs-only (open choice 2, option C): remove `designMap.embed.command`
  and `designMap.rerank.command` from Orbit's `.orbit/config.json` so the setup-managed runtime applies on every
  machine, update the "Orbit's own config names" sentence in docs/DESIGN-MAP.md, re-embed and `setup --check` on
  the first machine; kind `bugfix`. Add it to `depends_on` here. The frozen build folder and its venv stay for
  the retrieval evaluations that pin them.
- Follow-on for Orbit (open choice 4, option H): `refresh --class project` commits its publication (named paths,
  never `-A`, as `orbit memory` does) and optionally pushes, so a scheduled refresh reaches the other machines
  without an operator remembering to commit. Until then step 1's commit after each build is manual.
- Follow-on for Orbit: a `setup --check` row that names the configured embed and rerank commands and whether
  their interpreters resolve on this machine, so open choice 2's failure mode (`setup` succeeds, `embed` then
  execs a missing Python) is reported by name instead of as a failed embed.
- Follow-on if open choice 3 flips to option F: Git LFS for the `index-embeddings.json` + `index-vectors.f32`
  pair, valid only with the built-in command identity (option C) and matching model files on every machine.

## Execution record (2026-10-27)

Open choices taken: 1=A (T-MVQAUW3BAH5W, landed), 2=C (T-MVQAUW6U1FIL, landed), 3=E (rebuild per machine: the
second machine embedded the design map in 4:26 and the project map in 3:39 on CPU, well inside "tens of minutes"),
5=one writer (the first machine).

- Phase 1, first machine: both live folders became repositories with the plan's `.gitignore`, `.gitattributes`
  (`* -text`) and `.githooks/post-merge`; named-path commits; pushed to two new private remotes; `git status`
  clean in each. Hashes: design `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`, project
  `2d06589ef85e363f8712240e04da90f98d97f46caa5c65766bc81eab4c8b26ff`; `setup --check` seven ok rows.
- Phase 2, second machine: both cloned to the configured paths with `core.hooksPath` set, both Orbit installs
  at `8ed4d49c`; lint 17,072 and 6,053 entries; both hashes equal the first machine's; `git status` clean.
- Phase 3, second machine: `setup --install` and the project-map embed; `setup --check` seven ok rows; the AC4
  query returns three rows on each map with empty stderr.
- Phase 4: the product repository's config PR landed through its merge queue with staging CI green; it sets
  `designMap.dir` and the read-only brainstorm and reviewer server, and leaves `projectMap.dir` to phase 5.
- Phase 5 build (2026-10-28, second machine, the dev copy's commands at `300e8b27`, before the installed copies
  were updated): the product repository's history snapshotted into its own folder outside every checkout, 3,206
  segments (1,154 archived tasks, 1,640 merged pull requests, 92 research notes, 320 memory topics); distilled
  with Haiku under a USD 45 cap for USD 21.73 (one resume after an unreadable usage reading); 16,286 candidate
  units, 236 sources with none, 11 sources failing after their repair turn (a required detail missing); merge
  published 16,253 entries and set aside 33, all for directives over 40 words; lint valid on all 16,253; embedded
  in 9:45; a hybrid-plus-rerank query returns that repository's own decisions with empty stderr. Found work:
  T-MVRHF8ZAA0AI audits a sample against its sources before any stronger-model rerun.
- Phase 5 publication: the history map became its own repository with the same three files, named-path commit
  `43bd41f6`, pushed to a third private remote; the second machine is its one writer. The product repository's
  second config PR landed through its merge queue with staging green: `projectMap.dir` names that map, the
  brainstorm and reviewer server passes `--project-dir` for it, and the product's own task and mint brief commands
  now carry the design-map pointer and consultation step through Orbit's `lib/design-map-brief.mjs`. From its main
  checkout, a project-history search returns that repository's own entries.
- Phase 7 round trip (2026-10-28): the first machine committed and pushed a README to the design-map repository
  (`a8752392..e23adfe6`); the second machine pulled it, the post-merge hook re-linted 17,072 entries and re-embedded
  them, `setup --check` reported seven ok rows, `hash` stayed `92c315dd…cba12` on both machines and `git status`
  stayed clean. AC1 to AC7 checks run verbatim on the second machine all exit 0 (AC5 and AC6 list Orbit's installed
  copy, its dev copy and the product repository, each project's history in its own folder); AC8 rests on ci-ok.

Agent decision (2026-10-27, yolo): commit the project map's `merged/`, `merge-refused.json`, `acceptance.json` and `refresh-log.jsonl` with its entries. Why: `refresh --class project` publishes `merged/` and `merge-refused.json` as one generation with the entries, sources and segments (ops/design_map_refresh.mjs, `GENERATION`), the acceptance record is the intake's provenance, and only the one writer appends the refresh ledger. Alternatives: ignore all four (rejected: a clone would hold half a generation); ignore only the ledger (rejected: it is the map's refresh history and cannot conflict with one writer).
Agent decision (2026-10-27, yolo): set the product repository's `projectMap.dir` in phase 5's change, not phase 4's. Why: the folder does not exist until the intake builds it, and a configured missing map logs a diagnostic in every brief. Alternatives: set it in phase 4 as procedure step 4 says (rejected: points at a missing folder for the whole intake); leave it unset after phase 5 (rejected: AC6 requires it).

Found work: T-MVQLMIA31EJQ (the project-history intake refused the product repository's 282 dotted task IDs such
as `D.100`; it blocked phase 5) and T-MVQLW4I7WRSL (the user-scope MCP registration serves Orbit's own project
history in every repository). Product-repository follow-up: its own task and mint brief commands
(`commands.taskBrief`, `commands.mintBrief`) do not carry the design-map pointer or consultation step, so the config
alone reaches brainstorm and review sessions but not dispatched tasks; that change belongs in the product
repository with phase 5's config change.
