# Shaping Socrates

[Documentation index](README.md)

Socrates gives one read-only critique turn on a Markdown idea or repository document. A named profile supplies
context on every run: the method, worked examples, skills, references and model. This does **not** retrain model
weights. The default profile preserves the existing five-question review.

```sh
orbit socrates --reviewer codex --file <document.md> --context <checkout> --profile careful
orbit socrates --reviewer antigravity --file <document.md> --context <checkout>
orbit socrates panel --file <document.md> --context <checkout> --require-all
orbit socrates panel --file <document.md> --context <checkout> --stances adversarial,constructive
orbit socrates panel check --file <document.md> --context <checkout> --require-all --require-rewrite
orbit socrates panel tally --dir <folder> [--json]
orbit socrates profiles --context <checkout>
orbit socrates profiles --context <checkout> --json
```

`orbit socrates` dispatches directly to `ops/socrates.mjs` (and `orbit help socrates` prints its usage). `--deny-credentials` also denies the reviewer's read tools the login files a seedling's shell cannot read; the
seedling's authenticated review (`ops/socrates_mcp.mjs`, docs/OPS-MENU.md) always passes it.

`review_once.mjs` remains an alias, accepting the same flags. `--profile` overrides `socrates.defaultProfile`, which
defaults to `default`. A profile's `provider` supplies the reviewer when `--reviewer` is omitted; an explicit
`--reviewer` wins. With neither, specify a reviewer. Profile `model` overrides the model for that invocation on Claude
and Codex; without a profile `model` override, each reviewer resolves its high-effort frontier seat from
`FRONTIER_REVIEW_SEATS` (`lib/router/profiles.mjs`, below).
A profile's `provider` is `claude` or `codex`: the antigravity reviewer is chosen only by an explicit `--reviewer`.

## Frontier review seats (`FRONTIER_REVIEW_SEATS`) and runtime quota fallback

Moving frontier review seats are tracked in one Router-backed dependency, `FRONTIER_REVIEW_SEATS` in
`lib/router/profiles.mjs`, ordered best-first per reviewer harness at `high` effort:

| Reviewer | Seat ladder (`FRONTIER_REVIEW_SEATS`) | Models |
| --- | --- | --- |
| `codex` | `astra-62-high` → `astra-high` | `gpt-6.2-astra` → `gpt-6-astra` (effort `high`) |
| `claude` | `fable-high` → `opus-high` | `claude-fable-5-1[1m]` → `claude-opus-5-5[1m]` (effort `high`) |
| `antigravity` | `carbon-sub-high` → `carbon-high` | `gemini-4-carbon-high` subscription (`google-sub`) → API key (`google`, effort `high`) |

Router qualification boundaries remain intact: `fable-high` pins the qualified `claude-fable-5-1[1m]` release and never
implicitly qualifies an unrequalified release (such as `claude-fable-5-2` before `orbit router requalify`).

Before running a turn (whenever no named profile `model` overrides Claude or Codex), Socrates checks each candidate seat
in the vendor ladder:

- **Activation and qualification:** When the project has a current Router activation for that harness, a seat not listed
  in `activation.profiles`, with an expired or missing review qualification, or failing `profileReadiness` (worker home,
  auth, settings, build) is passed over cleanly to the next seat in the ladder.
- **Preflight headroom and paid bounds:** Cached account windows (`claude-rate-limits.json`, `claude-plan-limits.json`,
  `codex-plan-limits.json`, `antigravity-quota.json`) and Router paid bounds are checked before launching. When a primary
  subscription seat's active window is at or above 90% used (`HEADROOM_FALLBACK_PCT`), Socrates steps down to the vendor
  fallback seat (`fable-high` → `opus-high`, `astra-62-high` → `astra-high`); when a subscription window reaches 100%
  (with a future reset) or `antigravity` `google-sub` quota is exhausted, Socrates skips that seat (falling back to
  `carbon-high` on Antigravity, or marking the reviewer unavailable when no seat remains). Unknown headroom never blocks.
- **Runtime quota / 402 / 429 / exhaustion fallback:** If a seat fails at runtime due to period usage/token exhaustion,
  HTTP `402` (`RESOURCE_EXHAUSTED`, depleted prepayment credits), HTTP `429` rate limits, quota errors, or Router paid
  budget limits, Socrates automatically falls back down that same vendor's ladder and records the fallback provenance in
  `How it ran` (for example, `claude -p, read-only, one turn, opus-high (fallback from fable-high: <reason>)`). Non-quota
  failures (such as policy refusals, permission-mode mismatches, or generic CLI crashes) do not trigger fallback.

`orbit pm health` (`lib/pm-health.mjs`) inspects and reports read-only 3-seat readiness across `codex`, `claude`, and
`antigravity` (showing the active seat, any preflight fallback, or unavailability reason). Interactive PM sessions
(`plugin/lib/pm-guard.mjs`) pre-allow `Bash(orbit socrates panel*)`.

## Review with Gemini 4 Carbon through Antigravity

`--reviewer antigravity` gives the critique turn to Gemini 4 Carbon at high effort (`gemini-4-carbon-high`, effort
`high`) through Google's Antigravity CLI, `agy` (T-MX8FD4XGYYB6). It always runs in a dedicated Antigravity worker
home that the project's current Router activation names, never under the operator's own HOME or `~/.gemini`:

- `carbon-sub-high`, the Google subscription seat, when the activation names a `google-sub` worker home that is ready:
  a dedicated home, subscription settings and a sign-in of its own. The operator signs that home in once through agy's
  file-based secret store (`HOME=<home> AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 AGY_CLI_DISABLE_AUTO_UPDATE=true agy`,
  Google OAuth), the one sign-in agy can read inside the wall below; unwalled dispatch on the same home reads it too.
  A home whose `Library/Keychains` is the operator's own keychain, or that holds no sign-in in that store, is passed
  over, and the reason is printed ([docs/PROVIDERS.md](PROVIDERS.md#the-socrates-reviewer-seat)).
- Otherwise `carbon-high`, on the `google` worker home and the project's Gemini key (`GEMINI_API_KEY`, or the
  project's Keychain account). This seat is paid: under an automatic Router it reserves against the activation's
  `google` bound before agy starts, and settles with the turn's priced usage (chain/antigravity.mjs).

Either home comes from `orbit router provider-home --provider google-sub|google` and `orbit router activate`. Socrates
refuses, writing no critique and exiting non-zero, when a named home is the operator's own, when neither seat is
ready, when agy is not the release the adapter was checked against (`agy 1.5.24`, `AGY_CHECKED` in
lib/antigravity-adapter.mjs), and when the stream's `init.permission_mode` is not the review mode's `always-proceed`.

**Containment.** agy has no read-only mode, so this reviewer is held by a wall outside it (`REVIEW_MODE` in
lib/antigravity-adapter.mjs, checked live on `agy 1.5.24`; docs/PROVIDERS.md, "The Socrates reviewer seat"). Socrates
copies the checkout into a scratch directory (a clone sharing its objects, with the tracked and unignored files copied
over it, so `git log` and the working tree read as the checkout does) and runs
`sandbox-exec -p <wall> agy -p <prompt> --output-format stream-json --model gemini-4-carbon-high --effort high
--dangerously-skip-permissions --print-timeout 20m` there, with TMPDIR inside the scratch directory and no GitHub
token, `gh` configuration or git identity. agy approves every tool call; the macOS sandbox refuses every write outside
the scratch directory, `/dev` and the worker home's agy state (its settings file, unpacked built-ins and, once agy's
default project exists, `.gemini/config` stay refused). agy writes its shell launcher under the home's `bin/`; after
the turn Socrates checks that it is only agy's own `agentapi` shim, and otherwise removes it and writes no critique.
The prompt names the scratch copy as the repository, so the critique cites paths relative to it. The scratch directory
is removed when the turn ends, whatever its outcome. The wall is macOS `sandbox-exec`: on any other system this
reviewer refuses before agy starts; review with codex or claude there.

**Credentials.** `--deny-credentials` semantics always hold for this reviewer, flag or not: the wall denies reads of
every path in `CREDENTIAL_FILES` (ops/brainstorm.mjs: `~/.claude.json`, Claude's and Codex's credentials, `~/.ssh`,
`~/.aws`, gh's configuration wherever it lives, `~/.netrc`, every `~/**/.env*` and `~/Library/Keychains`), and denies
running `/usr/bin/security`, which answers for any keychain item that trusts it. A file those denials name is left out
of the scratch copy. What stays open is what Claude and Codex reviewers can also read (any other file the operator's
account can read) plus agy's own web tools: the turn has the network, as agy needs it. In key mode the Gemini key is
in agy's environment, as in every key-mode Antigravity launch; a critique that contains it is refused.

The critique header adds two lines: `Antigravity:` with the model, the profile id (`carbon-sub-high` or
`carbon-high`), the agy version and `init.permission_mode`, and `Denied actions:` with each denial the stream or
stderr reported (`none` when there was none). Profile practices travel in the prompt, as for Codex; skills and MCP
servers are not carried and are named on the Skipped parts line; a corpus is readable at its path. `eval` still
refuses `--reviewer antigravity` (below). Nothing here measures Carbon's review quality; comparing it with planted
flaws is the named follow-on, "Compare the Antigravity Socrates reviewer with planted flaws".

### Carbon-first default and fallback

By default (`socrates.carbonFirst: true` in `.orbit/config.json`), Gemini 4 Carbon (`antigravity`) is tried first on
three surfaces and falls back to the cross-family `codex`/`claude` reviewer when no Carbon seat is ready or Carbon
fails (missing activation or ready worker home, paid budget bound or HTTP 402, non-macOS host, or an unchecked `agy`
release):

- **Seedling authenticated review (`ops/socrates_mcp.mjs`, launched by `ops/brainstorm.mjs`):** launched with
  `--reviewer antigravity --fallback codex|claude` (the session's other provider). When Carbon runs, the critique is
  Carbon's. When Carbon refuses or fails, the same tool call runs one fallback turn and writes
  `**Carbon did not run:** <reason>` as the first line after the critique's `# ...` title. If the fallback also fails,
  no critique is written and both reasons are returned.
- **`orbit pm critique <note.md | initiative-id>` (`ops/pm.mjs`):** with no `--reviewer`, runs the **parallel frontier panel**
  (`ops/socrates.mjs panel`) by default, reporting `mode: "panel"`, `reviewers`, `reviewers_ran`, and `carbon_refusal`
  under `--json`. Pass `--reviewer antigravity|claude|codex` to run only that reviewer with no fallback, or `--single`
  for the single-reviewer Carbon-first-with-cross-family-fallback path (writing `**Carbon did not run:** <reason>` when
  Carbon refuses or fails, unless `socrates.carbonFirst` is `false`).
- **Pre-drain Socrates gate (`lib/socrates-incorporation.mjs`, `ops/drain.mjs`):** `checkSocratesGate` accepts
  `antigravity` as a cross-family reviewer for plans authored by `claude` or `codex`, still refuses a same-family
  reviewer, and sets `recommended_reviewer` to `antigravity` first. PM-started drains run this gate by default (reading
  the review record written by `orbit pm critique <EN-id>` under `.orbit/pm/critique/` and refusing `--skip-socrates`),
  while operator-started drains keep the gate opt-in (`docs/DRAIN.md`).

Set `"socrates": { "carbonFirst": false }` in `.orbit/config.json` to turn Carbon-first off on all three surfaces and
restore the `codex`/`claude` default.

Profiles normally live at `<main checkout>/.orbit/socrates/<name>/`. Create your own by copying
`templates/socrates/default/` (or `templates/socrates/constructive/`) into that location and editing the files. A project
profile named `default` or `constructive` overrides the shipped template of that name. Only those missing shipped profile
folders fall back to Orbit's templates; any other missing named profile is an error. Names contain letters, digits, `_`
and `-`, beginning with a letter or digit. Missing files and directories mean empty parts; a partial or empty profile is
valid. Invalid JSON, unknown settings, special files and symlinks inside a profile are refused before the reviewer runs.

```text
careful/
  practices.md
  examples/
    existing-feature.md
    unsupported-claim.md
  corpus/
    reference.md
  skills/                    # a Claude plugin folder (see below)
    skills/
      evidence/
        SKILL.md
  profile.json
```

- `practices.md` sets the critique's method, questions and tone. Replace the default questions or add specific
  evidence standards. Read-only instructions and the boundary treating the note as data remain in the wrapper.
- `examples/*.md` are worked examples: put a source excerpt beside the critique you want Socrates to give.
  Files load in sorted path order, with filename headings, up to `maxExampleChars` characters (including headings
  and separators). The last example can be truncated; use a larger cap to include it whole. The default cap is
  12,000; zero omits all examples from the prompt. Nested examples and non-Markdown files are hashed but not attached.
- `corpus/` holds reference documents the reviewer can read on demand. Its path is named in the prompt; it is
  not pasted wholesale. An explicit `corpusDir` in `profile.json` takes precedence over this local folder.
  Providing a corpus does not guarantee the reviewer reads every document.
- `skills/` is a trusted, operator-authored Claude plugin directory, containing a nested `skills/<skill>/SKILL.md`
  tree and an optional `.claude-plugin/plugin.json` manifest. Use it for critique procedures, with no write tools. Orbit rejects hooks, servers, agents, custom manifest
  integrations and skill frontmatter that permits executable tools; manifests may contain descriptive metadata only.
- `profile.json` chooses the provider/model, the project's read-only MCP servers, the example cap, and an optional external corpus:

```json
{
  "provider": "claude",
  "model": "opus",
  "mcpServers": ["references"],
  "maxExampleChars": 12000,
  "corpusDir": "~/design-map"
}
```

`corpusDir` references an existing directory using an absolute path or `~/...`, like `socrates.profilesDir`.
Orbit expands `~/` before naming the reference directory in the prompt and passing it as `--add-dir` to Claude.
Codex gets no `--add-dir`, which would make the folder writable beside its review profile: that profile reads it
anyway, and its one writable path stays the turn's temporary folder (BF-MW3FI0Z4GTSO). Its files are read on demand, without copying them into the profile. Invalid paths, missing directories
and file paths are refused before review. The ban on symlinks inside the profile still applies.

Every key is optional. `provider` is `claude` or `codex`; `model` is a nonempty CLI model identifier;
`mcpServers` is a list of names under the project's `brainstorm.mcpServers`. Every named server must itself refuse
writes, exactly as for a brainstorm. Its `deny` list must name every write tool. Use full Claude names such as
`mcp__references__update_document` or bare names such as `update_document`; Orbit supplies the provider's spelling.
Codex requires exact tool names, with letters, digits, `_` and `-`, rather than permission argument patterns.
An explicit empty list enables no servers. If this key is absent, Codex retains `brainstorm.reviewerServers`;
Claude retains its existing no-server default. Unknown server names are refused.

| Part | Claude | Codex | Antigravity |
| --- | --- | --- | --- |
| Practices | `--append-system-prompt-file` | Prompt text | Prompt text |
| Worked examples | Bounded `<worked-examples>` in prompt | Same | Same |
| Corpus | `--add-dir` and reference path in prompt | Reference path in prompt, under the read-only `orbit_review` permission profile (no `--add-dir`, which would make it writable) | Reference path in prompt; the wall allows reads outside the denied credential paths |
| Skills | `--plugin-dir`; `Skill` added to the built-in tool list | Skipped: there is no matching per-run Claude plugin flag | Skipped: the review launch loads none |
| MCP servers | `--mcp-config`, `--strict-mcp-config`, server allow rules and write-tool denies | Per-run `-c mcp_servers.<name>` definitions with `disabled_tools`; unexpected servers disabled and effective transports checked | Skipped: the review launch starts none |
| Model | `--model` | `-m` | Always `gemini-4-carbon-high` at `--effort high`; a profile `model` does not apply |

Codex keeps approval `never`, ephemeral execution and the existing app/browser/subagent feature disables.
Claude keeps only `Read,Grep,Glob` built-in tools, adding `Skill` for a profile plugin, empty setting sources,
strict MCP config and no persisted session. Profile material is trusted operator input; the reviewed note is data.
Orbit validates skills-only plugins and disables hooks for a profile plugin with
`--settings {"disableAllHooks":true}`, since hooks can act outside model tool restrictions.
The reviewer still writes no critique itself: the wrapper writes its final Markdown output atomically.

Every output header names the profile, its SHA-256, and skipped parts (or `none`). The hash covers **all** regular
files beneath the profile, including raw bytes of JSON, corpus, skills, unused files and examples beyond the cap.
Relative paths are sorted and each path/content pair is framed by its UTF-8 path byte length and content byte length
before hashing. Changing a path or byte changes the hash; moving an identical folder does not. Empty directories
are not files and do not contribute. For an external `corpusDir`, the path in `profile.json` is hashed, but the
referenced directory and its contents are not: an intake can change the corpus without changing the profile hash.
The hash identifies the profile material, not the external corpus snapshot, repository snapshot,
resolved external MCP data, CLI version or an explicit reviewer override. The output also names the actual reviewer.
Listings return `name`, `hash`, and `parts`, without printing confidential file contents. The wrapper rechecks the hash before writing an output and refuses a profile that changed during the review.
Keep an experiment's profile fixed until it finishes, since the CLI reads practices and references on demand.

Keep confidential or client material outside Git by setting `socrates.profilesDir` in `.orbit/config.json` to an
absolute private directory or `~/...`. Only the directory setting need be committed; the examples and corpus stay
private. The default is project-local so public profile changes can be reviewed and versioned. Private storage
prevents a Git commit, **not** provider disclosure: practices and examples are sent to the selected model service,
and references may be read and sent too. Choose material suitable for that provider.

CLI mappings were checked against installed help and the official
[Claude CLI reference](https://code.claude.com/docs/en/cli-reference) and
[Codex configuration reference](https://developers.openai.com/codex/config-reference).
The [open-weight research](research/socrates-open-weight.md) defers local providers and adapter training until
paired evaluation earns adoption; those are not profile capabilities today.

## Review with the design map

Render a profile into the configured `socrates.profilesDir` (by default `.orbit/socrates` in the main checkout),
then critique by its name. Run these commands from the project's main checkout; when `socrates.profilesDir`
is private, replace `.orbit/socrates/design` with that directory followed by `/design`. Orbit's shell
sets `ORBIT_HOME` to its installed checkout; outside that shell, replace `$ORBIT_HOME` with that checkout path:

```sh
orbit design-map render profile --out .orbit/socrates/design
node "$ORBIT_HOME/ops/socrates.mjs" --reviewer codex --file docs/proposal.md --context . --profile design
```

The renderer uses the project's `designMap.dir`, or `--dir <map-folder>`, as the absolute `corpusDir` in
`profile.json`. It sets `maxExampleChars` to 12,000 and leaves provider and model unset. Choose the reviewer
when invoking Socrates, or edit the generated metadata to pin it. Use a fresh output directory: rendering
refuses an existing profile so stale examples cannot survive a refresh.

`--domain <domain>` filters the entries before selection. `--max <n>` limits review questions and their
anti-pattern examples, defaulting to 40; zero emits no questions or examples while retaining the corpus reference.
Entries use the same static ranking as [directive snippets](DESIGN-MAP.md): stated confidence,
then distinct citing-book count descending, then code ascending. Questions stay in rank order. The full map
remains available on demand even when the questions are filtered or bounded. For reproducible experiments,
record the map hash separately and keep its contents fixed during the review.

## Compare profiles with planted flaws

An eval runs each profile once over every note in a fixture set, then counts known flaws using deterministic
matches. Copy `templates/socrates/eval/` to an experiment directory to start with three generic notes covering
false premises, unsupported claims, missed alternatives, wrong consequences and existing duplicates.

```sh
node ops/socrates.mjs eval --set <experiment-dir> --profile default --profile careful --reviewer claude --context <checkout>
node ops/socrates.mjs eval --set <experiment-dir> --profile careful --profile strict --context <checkout> --json
```

Supply one or more distinct `--profile` names. A profile's provider selects its reviewer; `--reviewer` overrides
all profiles and is required when any profile has no provider (including the shipped default). `--reviewer
antigravity` exits 64 before any turn: eval reads Claude's and Codex's usage and structured findings only. Model, practices,
examples, corpus, skills and read-only MCP settings follow the usual profile rules. Turns run serially. Fix profile
contents for the whole experiment: edits during any turn refuse the report. Eval writes the comparison report without overwriting ordinary Socrates critique files, and creates temporary
worktrees only when the set names historical context commits.

A retrospective note needs a **context commit**: against today's checkout its first finding may simply be
“already built”, displacing the design critique. Optionally add `eval-manifest.json` beside the notes, mapping
note filenames (including `.md`) to Git commits:

```json
{"n01.md": "a1b2c3d"}
```

Every named revision is resolved to a commit before review starts. Each pinned note is read against a detached
worktree at that commit, inside a temporary directory; notes absent from the manifest use `--context` as before.
The existing checkout and branch are unchanged. Temporary worktrees are removed after success or reviewer failure;
checkout hooks are disabled for these temporary copies. If cleanup fails, eval reports the failure and retains the
location for inspection. The report records each resolved `context_commit` (JSON `null` for an unpinned note).
Profiles and provider configuration still come from the current context, so the method stays fixed across historical
notes. The manifest is a separate object; flaws sidecars remain arrays, including empty arrays for sound notes.

To build a set from real notes, copy suitable Markdown notes into a flat directory.
Use opaque filenames matching `n<digits>.md`, such as `n01.md` and `n02.md`; other names are refused before
review. Assign numbers independently of flaw/control status. Names like `f01.md`, `s01.md`, `offline.md` or
`n01-flawed.md` disclose labels or subject matter and are refused. The starter set already uses opaque names. Remove identifying or sensitive
material before sending it to the provider. Deliberately insert claims whose flaws you can explain: an unsupported
estimate, a premise contradicted by the note, an ignored alternative, a consequence that does not follow, or a
proposal duplicating a feature already present. Give every `n01.md` a `n01.md.flaws.json` sidecar, containing
an array like this:

```json
[
  {"id":"connection-premise","kind":"false premise","match":{"words":["offline","network"]}},
  {"id":"cache-alternative","kind":"missed alternative","match":{"regex":"local\\s+cache","flags":"i"}}
]
```

An empty array (`[]`) marks a sound note: nothing is planted, and every finding a profile makes on it is reported as a
false accusation. Put sound notes in every set meant to compare profiles, or a profile that accuses everything scores
perfect recall. IDs are nonempty and unique within each note. The five allowed `kind` values are `false premise`, `unsupported claim`,
`missed alternative`, `wrong consequence` and `existing duplicate`. A `words` match requires every listed word in
one finding, with case-insensitive whole-word matching. Words begin with a letter and can contain letters, digits,
`_` and `-`; use a regex for phrases or variants. A `regex` uses JavaScript regular-expression syntax, defaults to
case-insensitive matching, and accepts optional `i`, `m`, `s`, `u` flags. Explicit `"flags":""` is case-sensitive.
Empty/malformed matches, duplicate IDs, missing/orphan sidecars, symlinked notes/sidecars and a set without flaws
files are refused before any model turn. Keep only paired input notes in the set root; reports live in `results/`.

Reviewers return a JSON object containing a `findings` array of concrete strings. Eval enforces its envelope through
Claude `--json-schema` (reading `structured_output`) or Codex `--output-schema`, so a profile's prose-format
instructions cannot select the response envelope. See the [Claude CLI reference](https://code.claude.com/docs/en/cli-reference)
and [Codex schema tests](https://github.com/openai/codex/blob/main/codex-rs/exec/tests/suite/output_schema.rs).
The evaluator never asks another model to grade them.
A planted flaw counts once if any finding matches; multiple findings can match the same flaw, and one finding can
match multiple flaws. Matching never combines separate findings. Sidecar answers are not included in prompts,
and reviewers are instructed not to inspect sidecars, the private source manifest, adjudication artifacts or prior results. This is not an isolated blind benchmark:
a reviewer with checkout access could still read them. Keep the set away from profile examples/corpus too.

Every successful run writes `<set>/results/<UTC-date-and-time>-<profiles>.md`. Text output prints its path;
`--json` prints the same report data with `path`, per-profile hashes and scores, per-note matches/misses, all findings,
unmatched findings, and the sound-note count with each profile's false accusations on them. Timestamped reports keep earlier experiments. A reviewer failure or malformed response
aborts without publishing a partial comparison.

Read `found/planted` as planted-flaw recall and the false accusations on sound notes as its counterweight: a profile is
better only when it finds more of what is planted without accusing sound notes more. Inspect matched finding text,
missed flaw IDs and unmatched findings: an unmatched finding on a flawed note could be a useful new concern, an
incidental observation or a false alarm. The report records
actual reviewers/models, profile SHA-256 values and skipped parts. It totals provider-reported token usage and
provider-reported USD cost; missing usage is `null`, and missing cost on any turn makes the profile's cost
`unavailable` (`null` in JSON). Codex normally reports tokens without a dollar price; Orbit does not invent a price
or treat that as free. Per-note usage and cost remain available for inspection.

Matching is a coarse signal for the operator's judgment, not a verdict. Keywords can reward a passing mention or
miss a paraphrase; inspect the critiques and refine matchers before interpreting a difference as an improvement.
The profile hash does not identify the repository snapshot, external references or provider version; control those
inputs when comparing runs. No evaluation automatically adopts a profile or changes any backlog task.

### Profiles from a design map

`orbit design-map render profile --out .orbit/socrates/map` creates a provider-neutral profile from map directives,
checks and anti-patterns. Use `--domain concurrency` to select a domain. Choose an output folder that does not
already exist. See [Design maps](DESIGN-MAP.md) for the format and commands.

### Operator judgments

The matcher's recall is a coarse signal. Under each note the report leaves `judgment: ` blank for every finding;
allowed values are `matched`, `adjacent`, `useful`, `incidental`, and `wrong`. Record adjacent findings when comparing
profiles: a critique can identify a relevant mechanism without using the answer key's matching words. Each profile
also has a blank `Review minutes: ` line for the operator's review effort. No model fills these fields.

`--json` keeps `findings` as strings and adds `judgments: [{"finding": 1, "judgment": ""}, ...]` to each note,
using one-based finding numbers, plus `review_minutes: ""` per profile. Judgment fields are blank for sound and
flawed notes alike; their presence does not change the deterministic scores or the frozen sidecars.


### Blinded adjudication and scoring

Before running either profile, put a private `source-manifest.json` beside the set directory (or beside
`freeze.json` when using `--freeze`). Its `notes` map must cover every note exactly once, with an explicit
`sound` boolean matching the sidecar and a nonempty `check` for each flawed note:

```json
{
  "notes": {
    "n01.md": {"sound": false, "check": "Retrying must have a finite bound."},
    "n02.md": {"sound": true, "rationale": "The proposal already bounds retries."}
  }
}
```

Other provenance fields may record source codes, authoring history and sound-note rationales; they are not
copied into sheets. The manifest is optional for matcher-only runs, but required for adjudication. Eval's
`--json` output includes `frozen_inputs`: the exact note text read before review, its sound status and its
check. Keep that JSON private. Adjudication reads those snapshots, never today's note or manifest files;
older run JSON without snapshots must be rerun with the private manifest before it can be adjudicated.

```sh
node ops/socrates.mjs eval --set experiment/set --profile plain --profile map --json > experiment/run.json
node ops/socrates.mjs eval adjudicate --run experiment/run.json --out experiment/adjudication
node ops/socrates.mjs eval score --labels experiment/adjudication/labels.json --key experiment/adjudication/key.json
```

`--out` must be a new directory under an existing parent. It contains:

- `sheets/n01.json`, etc.: one sheet per note, including notes with no findings. Each has the frozen note,
  its check (or `sound: true`), and every profile's findings shuffled together under independent random UUIDs.
  Identical findings remain separate observations. Sheets contain no profile, provider, model, matcher scores
  or other provenance metadata. Original note/check/finding text is preserved: identity disclosed inside that
  prose cannot be removed automatically without changing the evidence.
- `key.json`: the private UUID-to-profile/note/finding-index mapping, outside `sheets/`.
- `labels.json`: an object mapping every UUID to an empty string, in sheet order. Give the judge only this
  file and `sheets/`; withhold the key and run JSON until judgments are complete.

Replace each empty label with `supported`, `adjacent`, `unsupported` or `irrelevant`. These are the
registered adjudication labels, distinct from the older report's optional `judgment` annotations.
`score` returns JSON and refuses missing, extra or invalid labels and duplicate key IDs. It reports per profile:
flawed-note count, flawed notes with at least one supported finding, label counts overall and separately for
flawed/sound notes, raw sound-note findings and adjudicated unsupported sound-note findings. Adjacent findings
never count as supported, several supported findings on one flawed note count once, and supported sound-note
findings do not contribute to recall.

`paired` compares each later profile with the **first requested profile**: `gains` are flawed notes supported
only by that profile, `losses` only by the baseline, and `net_gain` is gains minus losses. Matcher scores stay
separate. A machine judge's labels remain provisional where the protocol calls for operator adjudication;
the scorer calculates the supplied judgments and makes no adoption decision.

Check headroom when designing the set: a plain critic near the ceiling leaves no headroom to show a profile's
gain. If the baseline already catches 18 of 20 flawed notes, a required net gain of three is impossible.
Use appropriately challenging flaws in a new registration; do not change the set after seeing results.

### Verify a registered freeze

Use `--freeze experiment/freeze.json` to check the registered inputs before review and before and after
**each profile**. The directory containing `freeze.json` is the experiment root; the set must be below it.
Both `<set>/eval-manifest.json` (use `{}` for unpinned contexts) and `source-manifest.json` at the experiment
root are required. With `--study`, the source manifest must also stay beneath the study's `private/` folder;
put the freeze there so both critics remain denied its answers. A registration has this shape (replace the placeholder digest with the actual hash):

```json
{
  "version": 1,
  "algorithm": "sha256-length-framed-v1",
  "files": [
    "set/eval-manifest.json",
    "set/n01.md",
    "set/n01.md.flaws.json",
    "set/n02.md",
    "set/n02.md.flaws.json",
    "source-manifest.json"
  ],
  "sha256": "<64 lowercase hexadecimal characters>"
}
```

Register the digest before exposure. `files` must contain exactly all notes, their sidecars, the eval manifest
and the source manifest, sorted by UTF-8 path bytes. Paths are experiment-relative with `/` separators.
For each file, feed the following directly into one SHA-256 stream, with decimal UTF-8 byte lengths and no
extra delimiter or newline: `pathByteLength:pathBytesfileByteLength:fileBytes`. Lengths count bytes, not
characters. Hash raw contents, including whitespace, rather than parsed/reformatted JSON or per-file digests.
This is the registered measurement format (retired research doc).
`freeze.json`, `SHA256SUMS` and mutable results are excluded from the aggregate. Archive per-file hashes as
`SHA256SUMS` if the protocol requires them; eval verifies the aggregate and exact file coverage.

```sh
node ops/socrates.mjs eval --set experiment/set --freeze experiment/freeze.json --profile plain --profile map --json > experiment/run.json
```

Wrong framing, missing inputs, unexpected note/sidecar files, symlinks, any changed input or a replaced
registration refuse the comparison. A mismatch before review exits 64; one detected during review exits 1
without publishing a report. The successful run JSON records the verified registration in `freeze`.
The flag verifies a registration; it never regenerates a digest to accept changed inputs. Keep profiles and
external corpus snapshots fixed separately, as the aggregate identifies eval inputs only. Without `--freeze`,
no registered aggregate is checked. As with any boundary check, a change restored between checks is not detected;
use immutable files and reviewer read isolation for a registered study.

## Panel

Run all frontier reviewers **in parallel** (`Promise.all`), one blinded critique turn each:

```sh
orbit socrates panel --file findings.md --context "$PWD"
orbit socrates panel --file findings.md --context "$PWD" --require-all
orbit socrates panel --file findings.md --context "$PWD" --require-all --allow-degraded "Carbon billing depleted"
```

The default reviewers are `codex,claude,antigravity`. Narrow them with
`--reviewers codex,claude`; `--profile <name>` and `--deny-credentials` work as in a
single review. Each reviewer resolves its high-effort seat from `FRONTIER_REVIEW_SEATS`
(unless a named profile sets `model`), runs preflight headroom/qualification checks and
runtime quota/402/429/exhaustion fallback down its vendor ladder, and writes its critique
atomically as soon as it completes. Reviewers are blinded to sibling `.socrates-*.md`
critiques and panel records through per-reviewer read denials (`permissions.orbit_review.filesystem`
on Codex, `--settings` `permissions.deny` on Claude, and Seatbelt read denials + scratch copy
exclusions on Antigravity) as well as explicit prompt isolation.

Before a turn, Orbit checks the executable, frontier seat readiness/headroom and login (Codex
and Claude), or macOS `sandbox-exec`, adapter preflight and dedicated Carbon worker homes
(Antigravity). A missing harness, login, headroom or preflight prerequisite is `unavailable`,
with its reason; a failed turn is `failed`. Other reviewers continue in parallel.

- **Default exit semantics:** exits `0` if at least one reviewer ran, `1` if none did, and `64`
  for invalid input or an unauthorised repeat pass.
- **Platform-aware strictness (`--require-all`):** on macOS (`darwin`), requires all three seats
  (`codex,claude,antigravity`, with Antigravity on `gemini-4-carbon-high`); off macOS (such as
  Linux), requires `codex,claude` and records `antigravity` as `unavailable`
  (`non-darwin: Carbon needs macOS sandbox-exec`). Exits `1` (after writing the record) if any
  required seat did not run, unless `--allow-degraded "<reason>"` is supplied (which records
  `Degraded: <reason>` in the panel record and still requires at least one reviewer to have run).

If Carbon was requested and did not run, the first line after the record title is
`**Carbon did not run:** <reason>`.

Each critique goes to `critiquePath(file, reviewer)` as for a single review. One
Markdown record at `critiquePath(file, 'panel')` names the document path, raw `Document SHA-256`,
`Normalized body SHA-256` (excluding `## Adversarial review`), profile and profile hash, pass
number, optional `Degraded` reason, each reviewer's status, model, launch method (including any
fallback provenance in `How it ran`) and critique path, and a `### Pre-review section digests`
table recording normalized SHA-256 digests for every `## <Heading>` in the pre-review document.
For checkout files these live under `.orbit/reviews/`; idea records stay beside the note. The
record includes a ready-to-paste `## Adversarial review` skeleton, with reviewer rows filled in.

The calling author writes the synthesis and rewrites targeted sections of the document. Paste the
skeleton into the write-up and fill the challenge table, one challenge per row:

```markdown
| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | Accepted | ## Architecture, ## Risks | Re-tested and rewrote both sections | codex, antigravity | Claude accepted the original claim | Missing boundary evidence |

**Synthesis:** The boundary test changed the finding and narrowed the verdict.
```

Use `Accepted`, `Rejected` or `Deferred`, a reason, and reviewer names separated by
commas or spaces in Raised by. Record where reviewers disagree. If there were no
challenges, write `No challenges.` instead of challenge rows. Re-test any challenge
that would change the verdict. The first three columns use the existing
`parseDispositions` format, so incorporation readers can read them too.

```sh
orbit socrates panel check --file findings.md --context "$PWD" --require antigravity
orbit socrates panel check --file findings.md --context "$PWD" --require-all --require-rewrite
```

The check reads the panel record and the write-up's section. It requires matching
reviewer statuses and models, valid challenge dispositions and reasons, only reviewers
that ran as raisers, and text after `**Synthesis:**`. `--require antigravity` requires
Carbon to have run on `gemini-4-carbon-high`; `--require-all` applies the platform-aware seat
set (`codex,claude,antigravity` on Darwin, `codex,claude` off Darwin) unless
`--allow-degraded "<reason>"` is passed.

**Per-heading rewrite verification:** To prevent 1-whitespace gaming (such as adding a space,
blank line, or only pasting `## Adversarial review`), section digests normalize content by
collapsing all whitespace runs before SHA-256 hashing. Whenever an `Accepted` finding targets
a `## <Heading>` section (written either as `## <Heading>` or matching a recorded pre-review
heading name), `panel check` verifies that every targeted section's normalized content digest
changed from the pre-review record; any unchanged targeted section fails the check. Passing
`--require-rewrite` additionally requires every `Accepted` finding to name concrete target
headings or file paths and requires pre-review digests to be present and substantively changed.

**Pre-drain gate unification (`checkSocratesGate`):** `lib/socrates-incorporation.mjs`
(`readSocratesReview` and `checkSocratesGate`) accepts a verified `.socrates-panel.md` record
paired with its rewritten document alongside legacy single-reviewer JSON records, enforcing
cross-family coverage (at least one reviewer differing from `plan_author`), panel synthesis
completeness, and per-heading normalized digest rewrites through the same verifier.

A repeat panel refuses before any model turn unless given `--again "what changed"`.
Use it only after a material rewrite. Unchanged document bytes or whitespace-only changes refuse
even with a reason. A new record replaces the previous one and records the incremented pass
number, reason and previous document hash; each reviewer still gets only one turn.

Research tasks (`type: RS`) get the panel step in their dispatch brief, and setting
`kind docs` appends an adversarial-review criterion with `panel check --require
antigravity` for the minter to sharpen to the write-up's path. Existing tasks are not
retrofitted. Set `socrates.researchPanel: false` in `.orbit/config.json` to disable
both defaults. Other task types keep their existing briefs and kind criteria.

### Dual-stance panel (`--stances`) and stance tally

Run adversarial and constructive reviews in the same blinded panel pass with `--stances`:

```sh
orbit socrates panel --file findings.md --context "$PWD" --stances adversarial,constructive
orbit socrates panel check --file findings.md --context "$PWD"
orbit socrates panel tally --dir docs/research
orbit socrates panel tally --dir docs/research --json
```

Leaving `--stances` off keeps today's single-stance panel behaviour and record bytes unchanged.
Passing `--stances` (any non-empty distinct subset of `adversarial,constructive`) runs **one turn
per requested reviewer per stance** in parallel (`Promise.all`), doubling turn count when both
stances are requested; narrow reviewers with `--reviewers` when needed. The repeat-pass rule
(`--again`) still applies per document, not per stance.

- **Profiles per stance:** `adversarial` uses the profile named by `--profile` (or
  `socrates.defaultProfile`, defaulting to `default`). `constructive` uses the shipped
  `constructive` profile (`templates/socrates/constructive/practices.md`), overridable by a
  project profile at `<profilesDir>/constructive/`. The shipped constructive practices ask
  concretely and briefly what would make the work better, a stronger alternative or smaller
  version worth building first, what existing code/tasks/patterns the note under-uses (citing
  files and task ids), and the single change with the largest upside — without hunting for faults
  (the adversarial stance's job).
- **Isolation rule:** every turn sees only the document and its own stance profile, never another
  reviewer's or another stance's critique. Each turn writes to its own per-stance critique path
  (`critiquePath(file, reviewer, { stance })`, `<name>.socrates-<reviewer>-<stance>.md`), every
  sibling `.socrates-*.md` path (including all `<reviewer>-<stance>` paths and the panel record)
  is denied via per-reviewer read denials (`permissions.orbit_review.filesystem` on Codex,
  `--settings` `permissions.deny` on Claude, Seatbelt read denials and scratch exclusions on
  Antigravity), and prompts forbid reading sibling critiques. Reviewers never debate each other
  (debate does not reliably beat independent samples, https://arxiv.org/html/2502.08788v3, and a
  weaker voice can pull a stronger one off course, https://arxiv.org/html/2509.05396v1); the
  author synthesises after the panel finishes.
- **Record format and `panel check`:** the `.socrates-panel.md` record lists `Stances:`, each
  stance's profile name and SHA-256, and a `Stance` column (`| Reviewer | Stance | Status |
  Reason | Model | How it ran | Critique |`). The `## Adversarial review` skeleton instructs
  naming raisers as `<reviewer>/<stance>` (listing the turns that ran, such as
  `codex/adversarial`, `claude/constructive`). `orbit socrates panel check` verifies the
  per-stance reviewer table and accepts `<reviewer>/<stance>` raisers only for turns that ran,
  refusing any reviewer or stance that did not run (or a bare reviewer name without a stance).
- **Stance tally (`panel tally`):** `orbit socrates panel tally --dir <folder> [--json]` scans
  `<folder>` for every write-up whose `.socrates-panel.md` record used stances (matching sibling
  panel records or `<main>/.orbit/reviews/` records for checkout files; ignoring non-stance
  panels) and prints, per stance, the counts of `Accepted`, `Rejected` and `Deferred` challenges
  from the `## Adversarial review` table (`parseDispositions` format) plus how many challenges
  both stances raised. Multiple reviewers in the same stance on one challenge count once for that
  stance; a challenge raised by both stances counts under each stance and under `Both stances`.
  A dual-stance write-up with no completed synthesis is listed as skipped with its path and
  reason, never counted as zero.
- **Not a quality measure:** the tally counts the author's dispositions (`Accepted`, `Rejected`,
  `Deferred`) during synthesis, which is **not** a measure of critique quality. It records what
  the author adopted from each stance rather than grading against ground truth (unlike
  `socrates eval`, which scores planted fault-finding and would penalise constructive feedback by
  construction).

### The `socrates-panel` skill (6-step protocol)

`plugin/skills/socrates-panel/SKILL.md` is Orbit's portable frontier panel synthesis skill across Claude, Codex, and
Antigravity (synced into `~/.agents/skills/socrates-panel` and Router worker homes by `orbit update` and `install.sh`,
and referenced from `plugin/skills/orbit-pm/SKILL.md`, `plugin/skills/orbit-mint/SKILL.md`, `templates/kinds/feature.md`,
and `packs/implement-feature.md`). It codifies the 6-step workflow for specs, designs, schematics, research write-ups,
and wave plans:

1. Author a complete V1 draft grounded in verified `file:line` repository evidence, interfaces, `spec:` blocks, and Mermaid schematics.
2. Run the parallel blinded frontier panel (`orbit socrates panel --file <note.md> --require-all`, or `orbit pm critique <note.md>`, or the host-side `socrates` MCP `review` tool when launched with `--panel`).
3. Read every raw `.socrates-<reviewer>.md` critique and cross-examine **1-of-3 lone catches** and **inter-model disagreements** against repository code (never discarding lone catches or resolving conflicts by vote).
4. Perform a cohesive V2 rewrite of targeted `## <Heading>` sections, `spec:` blocks, acceptance criteria, and Mermaid schematics.
5. Append the `## Adversarial review` audit trail (verbatim reviewer table, 7-column challenge table naming concrete `## <Heading>` targets for every `Accepted` row, and `**Synthesis:**`).
6. Run `orbit socrates panel check --file <note.md> --require-all --require-rewrite` and confirm exit `0` before minting or draining.

### Contained seedling panel mode (`ops/socrates_mcp.mjs --panel`)

Alongside single-reviewer `--reviewer antigravity --fallback codex|claude`, `ops/socrates_mcp.mjs` supports `--panel`
so contained brainstorm seedlings can trigger host-side parallel frontier panel reviews on their designated idea note
without exposing credentials inside the sandbox:

```sh
node ops/socrates_mcp.mjs --note <idea note> --ideas <ideas folder> --panel \
  [--reviewers codex,claude,antigravity] [--require-all] [--allow-degraded <reason>] [--again <reason>] \
  --context <main checkout> [--profile <name>]
```

- Always runs `ops/socrates.mjs panel` with `--deny-credentials` on the host side, confined strictly to the session's
  designated `.md` note inside `--ideas`.
- Accepts `file` (must resolve to the designated note) and optional `again` (single-line material rewrite reason for
  pass 2+); refuses any other tool argument (`reviewer`, `reviewers`, `profile`, `allowDegraded`, `command`, `output`).
- Returns both the `.socrates-panel.md` record and the raw critiques of every reviewer that ran (verified to stay
  inside `--ideas`). When `--require-all` or all reviewers fail, returns an MCP error (`isError: true`) with the reason.

### Spec panel gate on minting (`socrates.specPanelGate`)

Set `"socrates": { "specPanelGate": true }` in `.orbit/config.json` (enabled in Orbit's own config; defaults to `false`
for external adopters) to enforce verified panel synthesis at mint time in both `ops/mint_land.mjs` (`orbit mint --from`)
and `ops/pm_mint.mjs` (`orbit pm mint --plan` and `orbit pm mint --title ... --note`):

- **Triggers:** minting any `RS`, `AR`, `NF`, or `EN` task (including an `EN` initiative umbrella), any multi-task wave
  (`>= 2` drafts, tasks, or initiative members), or any `consequence: high` task (declared or path-derived).
- **Verification:** requires `--note <note.md>` (or `plan.panelNote`, or a draft's `origin.note` in `orbit mint --from`)
  to pass `checkPanel(..., { requireAll: true, requireRewrite: true })` against its `.socrates-panel.md` record before
  cutting a worktree or spawning a background worker.
- **Platform-aware seats and overrides:** enforces `codex,claude,antigravity` on macOS (`darwin`) and `codex,claude`
  off macOS; pass `--allow-degraded "<reason>"` (or `plan.allowDegraded`) only when a required seat is legitimately
  unavailable (for example, Carbon billing depleted). Pass `--skip-panel "<reason>"` (or `plan.skipPanel`) for an
  explicit operator override; verified or skipped provenance is recorded in the mint PR body and job/attempt receipt.
