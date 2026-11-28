---
id: T-MVRY5OMOTYJ1
title: Confined design-map runtime misses dylibs the venv's extension modules load, so MCP search silently drops to BM25
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a runtime whose interpreter's stdlib extension module links a library outside the interpreter prefix and base (macOS: Homebrew Python's _ssl linking /opt/homebrew/opt/openssl@3), `orbit design-map setup` either writes a manifest whose confined embed and rerank launches import sentence-transformers and score one text, or refuses with the missing grant named; `setup --check` reports the same fault on an existing manifest. A test reproduces it with a fixture interpreter or a stubbed probe and fails on the code before the fix."
    check:
      command: node --test tests/design-map-setup.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "A confined searcher that falls back to BM25 (createMapSearcher's fallback) makes the fallback visible to the agent reading MCP results, not only as a once-only stderr warning, or the task records why stderr is the intended channel."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by RS-MVROX0P4GQBJ on 2026-10-28. `orbit design-map setup` rebuilt the runtime venv on 2026-10-27 and wrote
`~/.orbit/design-map/runtime.json` with `readOnly` grants for the interpreter prefix and base only
(`ops/design_map_setup.mjs`, `expectedPolicy`). The new venv's `huggingface_hub` imports `httpcore2`, which imports
`ssl`; Homebrew Python's `_ssl` extension links `/opt/homebrew/opt/openssl@3/lib/libssl.3.dylib`, which the Seatbelt
profile from `prepareConfinedLaunch` (`ops/design_map_confined.mjs`) then blocks. Every confined encoder exits with
"local embedding failed ...: [Errno 1] Operation not permitted" (the traceback shows "blocked by sandbox" on
libssl). The MCP server's resident searchers are confined, so they fall back to BM25 alone with one stderr warning;
the one-shot CLI search is unconfined and keeps working, which hides the fault.

Evidence: running the adapter's imports under the generated profile fails on `import _ssl`; the same launch with
`/opt/homebrew/opt/openssl@3` added to `readOnly` loads E5 and encodes a text. The research study ran on a copy of
the manifest with that one grant; the machine's manifest was left unchanged.

Root-cause hypothesis to test: setup derives grants from the interpreter's prefix and base and never proves the
confined launch end to end, so a dependency outside those roots passes setup. A fix can grant the resolved
dynamic-library dependencies of the interpreter's loaded extension modules, or run one confined embed and rerank at
setup and refuse with the blocked path; either way, `setup --check` must catch an existing broken manifest.

## Tests that prove it

- A named regression in tests/design-map-setup.test.mjs for the reported inputs (an extension module linking a
  library outside the granted roots), failing before the fix.
- A failure mode: `setup --check` on an existing manifest whose confined launch cannot import reports it rather than
  passing.

## Root cause (2026-10-28)

Hypothesis: `expectedPolicy` (ops/design_map_setup.mjs) grants only the interpreter's prefix and base, and setup
never runs a confined launch, so a native library that a loaded extension module references from outside those
roots passes setup and `--check`, then fails every confined embed and rerank. Confirmed if the machine's manifest
fails a one-shot confined embed with dyld naming the referenced path "(blocked by sandbox)"; refuted if the confined
launch fails for another reason.

Evidence: a one-shot `prepareConfinedLaunch` embed and rerank with `~/.orbit/design-map/runtime.json` (python@3.12
venv) both exit 1: `Library not loaded: /opt/homebrew/opt/openssl@3/lib/libssl.3.dylib ... '/opt/homebrew/opt/openssl@3/lib/libssl.3.dylib' (blocked by sandbox)`.
The unconfined interpreter's loaded images outside its roots are libssl, libcrypto and libmpdec, reported by
realpath (`/opt/homebrew/Cellar/...`). Granting those realpaths as literals still fails: dyld checks the install name
the referencing image records (`/opt/homebrew/opt/openssl@3/...`), so a grant must name that path.

Fix: the setup helper (ops/design_map_setup.py, `native_libraries`) lists on macOS every loaded image and the absolute
install names those images' Mach-O load commands record; `expectedPolicy` grants each one outside the prefix, base,
`/usr/lib` and `/System/Library` as a single file, so the grant names the path dyld checks. A previous grant whose
path is gone drops out (versioned Cellar paths move on upgrade). Setup and `--check` add a `confined launch` row: one
confined embed and one confined rerank through `prepareConfinedLaunch`, which must each score one text; a failure
names what the sandbox blocked, and setup refuses before embedding or registering clients. With these grants the
machine's runtime (python@3.12 venv, a copy of its manifest) embeds with E5 and reranks with MiniLM under Seatbelt.
The MCP server also attaches a `Degraded retrieval (<map> map): ...` text block to every search result while its
searcher is on BM25 alone or fused order (AC2), so the agent reading results sees what stderr showed only once.
Linux derivation is out of scope: T-MVS12VPX6VIZ.

Agent decision (2026-10-28, yolo): derive grants from loaded images' Mach-O install names and also prove the manifest with a confined embed and rerank. Why: derivation makes setup repair the reported runtime itself, and the probe catches any dependency derivation misses (data files, Linux). Alternatives: probe only and refuse with the blocked path (rejected: the reported runtime needs libssl, libcrypto, libmpdec and liblzma, one manual grant and rerun each); grant each library's containing directory or package tree (rejected: wider read access than the files dyld loads).
Agent decision (2026-10-28, yolo): show degradation as a second MCP text block, keeping the first block's JSON array unchanged. Why: agents and tests parse content[0] as the rows; a separate block is visible without breaking them. Alternatives: wrap rows in an object with a `degraded` field (rejected: changes the search result shape every client parses); keep stderr only and record why (rejected: the agent reading results never sees stderr, which is how this fault stayed hidden).
