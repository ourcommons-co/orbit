---
id: NF-MVX7Z7BN2APZ
title: Decide whether the Hugging Face CLI, skill, MCP server or SDK earns a place in Orbit
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/huggingface-cli.md has a Touchpoints section naming each place Orbit already uses Hugging Face (plugin/lib/config.mjs for retained model-id configuration (distinguishing it from retired design-map runtime), workers/aristotle-kokoro/model-files.json for the Kokoro ONNX files, and the open-weight door in docs/BATCH.md) with what each does today; an Options section that weighs the hf CLI, the hf-cli skill, the Hugging Face MCP server, huggingface_hub and @huggingface/transformers, each with its benefit tied to a named touchpoint or flow, its cost (install footprint and runtime dependency, context cost per session, maintenance and staleness, secret handling, keeping Orbit general) and whether the claim was probed or read from docs; and a Verdict section. Its substance is reviewed in the pull request; the check proves the structure."
    check:
      command: "f=docs/research/huggingface-cli.md; test -f $f && grep -q '^## Touchpoints' $f && grep -q '^## Probe' $f && grep -q '^## Options' $f && grep -q '^## Verdict' $f && for t in plugin/lib/config.mjs model-files.json 'open-weight door' 'hf-cli skill' 'MCP server' huggingface_hub @huggingface/transformers; do grep -qF \"$t\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "The probe is reproducible and confined: docs/research/huggingface-cli/probe.sh installs hf into a scratch directory (HF_HOME and the install prefix under a mktemp directory, the standalone installer run with --exclude-skill or a scratch venv), unsets HF_TOKEN, runs only anonymous read-only commands (hf version, hf models info, hf download of the reranker at a pinned revision, hf papers search, hf skills add into a scratch project directory), and never runs hf auth login, hf upload, hf repos, hf jobs, hf endpoints, hf sandbox or a --global skill install; it passes shellcheck. The report's Probe section records the hf version, each command with its exit status and the observations the Options section relies on."
    check:
      command: "s=docs/research/huggingface-cli/probe.sh; test -f $s && shellcheck -S warning $s && grep -q 'mktemp' $s && grep -q 'HF_HOME' $s && grep -q 'unset HF_TOKEN' $s && grep -Eq -- '--revision[ =][0-9a-f]{40}' $s && ! grep -Eq 'hf (auth login|upload|repos|jobs|endpoints|sandbox)|skills add (-g|--global)' $s && grep -q 'hf version' docs/research/huggingface-cli.md"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "The Verdict section has one table row per option (hf CLI, hf-cli skill, MCP server, huggingface_hub, @huggingface/transformers) marked adopt, defer or reject with its reason, and every adopt row names the ID of a follow-up task minted in this pull request whose file exists in backlog/. No Orbit behaviour changes in this task."
    check:
      command: "node -e \"const fs=require('fs');const t=fs.readFileSync('docs/research/huggingface-cli.md','utf8');const p=t.split(/^## Verdict[ \\t]*$/m);if(p.length<2)process.exit(1);const rows=p[1].split(/^## /m)[0].split('\\n').filter(l=>l.startsWith('|')&&/\\b(adopt|defer|reject)\\b/i.test(l));for(const o of ['hf CLI','hf-cli skill','MCP server','huggingface_hub','@huggingface/transformers'])if(!rows.some(r=>r.includes(o)))process.exit(2);for(const r of rows.filter(r=>/\\|\\s*adopt\\s*\\|/i.test(r))){const id=(r.match(/\\b[A-Z]{1,2}-[A-Z0-9]{12}\\b/)||[])[0];if(!id||!fs.existsSync('backlog/'+id.toLowerCase()+'.md'))process.exit(3)}\""
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "docs/README.md indexes the report with one line under the research list, and neither the report, the probe script nor any committed probe output names a project, person, home folder or token."
    check:
      command: "grep -q 'research/huggingface-cli.md' docs/README.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: path, ref: workers/aristotle-kokoro/model-files.json }
    - { kind: doc, ref: docs/research/model-intake-harnesses.md }
  outputs:
    - { kind: doc, ref: docs/research/huggingface-cli.md, ac: [AC1, AC3] }
    - { kind: path, ref: docs/research/huggingface-cli/probe.sh, ac: [AC2] }
    - { kind: doc, ref: docs/README.md, ac: [AC4] }
  effects:
    writes: [docs/research/huggingface-cli.md, "docs/research/huggingface-cli/**", docs/README.md, "backlog/*.md"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added and two checks tightened.

The note and its probe folder do not exist. Every touchpoint the task names is still as described: the setup and
confined-download code, the config default, the Kokoro model manifest (which still says the resolved commit was
not kept), and the batch documentation.

AC1 named the confined-download file in its text but did not check for it; it does now. AC2 did not require the
pinned revision that "Tests that prove it" asks for; it now requires a `--revision` with a full commit id in the
probe script. All four checks fail today.

A trap in AC2 for whoever writes the probe: the check refuses the script if it contains `hf auth login` and
similar commands anywhere, a comment included. Do not write "this never runs hf auth login" in the script.

It reads plugin/lib/config.mjs, which is on the Router's medium severity list, but writes only the note, the probe
and one backlog file per option it adopts: `consequence: low`. It needs the network to install the CLI into a
scratch folder; whether a sandboxed headless worker can reach the installer is not verified.

The operator asked whether any part of Hugging Face's agent tooling would help Orbit or would only add features. The
tooling is the `hf` CLI that ships with `huggingface_hub`, its `hf-cli` skill for Claude Code and Codex, the Hugging
Face MCP server, and the SDKs (`huggingface_hub` in Python, `@huggingface/transformers` in Node). The starting point
is https://huggingface.co/docs/hub/agents-cli. This task is a spike. It writes a research note with a verdict for each
option and mints a follow-up task for each one it adopts. It changes no Orbit behaviour.

Orbit already depends on Hugging Face in three places, so judge each option against these touchpoints and not in the
abstract:

- **Design-map models.** `ops/design_map_setup.mjs` pip-installs `sentence-transformers` into a venv and fetches its
  models with `HF_HUB_OFFLINE` off only during setup. `ops/design_map_confined.mjs` runs them offline with a scratch
  `HF_HOME`. `plugin/lib/config.mjs` names the reranker `cross-encoder/ms-marco-MiniLM-L-6-v2`. Questions: is `hf` already
  on PATH inside that venv, because `huggingface_hub` comes in with sentence-transformers? Would `hf download --revision
  <sha>` make the model fetch pinned and checkable?
- **Kokoro TTS worker.** `workers/aristotle-kokoro/` loads ONNX files through `@huggingface/transformers` 3.8.1.
  `model-files.json` records that "main was used; resolved commit was not retained". Question: would a pinned `hf
  download` close that gap?
- **The open-weight door.** In docs/BATCH.md and docs/research/model-intake-harnesses.md, a Codex
  `[model_providers]` endpoint must speak the Responses API. Question: do Hugging Face Inference Providers offer such
  an endpoint? This needs a token, so it is answered from the docs only and marked unverified.
- **Agent research flows.** SEEDLING, EINSTEIN and MINT sessions already have web search. Question: does `hf papers
  search` or the MCP server add anything to them?

For every option, set its cost against its benefit. The costs: a Python runtime, or a `curl | bash` installer, or a
Brewfile entry, which adds to the machine footprint that install.sh manages. A global skill or MCP server adds context
to every session. Per the docs, the skill is generated from the CLI version and goes stale when the CLI is upgraded. An
`HF_TOKEN` is a secret, and Orbit names none. Orbit stays general under AGENTS.md: an ML-specific tool belongs in an
adopting project's own setup, not in Orbit, unless an Orbit flow uses it. An option with no touchpoint and no flow that
uses it is a reject. Say so plainly.

The probe uses no account. Every install and cache lives under a mktemp directory. Never touch the operator's
`~/.agents/skills`, `~/.claude`, `~/.cache/huggingface` or global PATH. Never log in, and run nothing that is paid or
that writes to the Hub. A claim that would need a token or a paid tier is marked "from docs, unverified".

Operator decision (2026-11-01): probe with no account. Install `hf` into a scratch HF_HOME and run only anonymous,
read-only commands: models info and download at a pinned revision, papers search, and a skill install into a temp
directory. No token, nothing paid.

Operator decision (2026-11-01): hand back a verdict for each option (hf CLI, hf-cli skill, HF MCP server,
huggingface_hub / transformers.js SDK): adopt, defer or reject, with reasons. Mint each adopt as a follow-up task in
the same pull request. This task changes no Orbit behaviour.

Agent decision (2026-11-01): the verdict note lives at docs/research/huggingface-cli.md, with its probe script beside it in docs/research/huggingface-cli/. This follows the existing research notes, such as design-map-retest.md. Alternatives: a note in docs/PROVIDERS.md (rejected: Hugging Face is not a launched provider, and the verdict covers SDKs and model provisioning as well as agent tooling); a seedling or idea note outside docs (rejected: AC4 needs an indexed, scanned doc that later follow-up tasks can cite).

## Tests that prove it

- The checks above. AC1 and AC3 prove the note's structure and that every adopt row names a minted follow-up. The
  substance of the note is reviewed in the pull request.
- `shellcheck -S warning docs/research/huggingface-cli/probe.sh`. Run the probe once and commit its trimmed output
  beside it (versions, exit statuses, sizes, revision SHAs; no cache paths under a home folder). Name the run and its
  output file in the pull request.
- tests/scan.test.mjs passes on the note, the probe script and its output.
- Every check fails before the work, because none of the files exist yet. AC4's scan half passes on its own, but its
  README grep fails until the index line is added.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Do not recreate retired subsystems to satisfy historical examples.
