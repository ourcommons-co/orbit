---
id: NF-MV84M45MC0VH
title: Confine query embedding before enabling automatic hybrid search in the design-map MCP server
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: MCP search automatically fuses BM25 and cosine rankings through searchMap when compatible current embeddings and a confined offline query encoder are available; missing or stale embeddings use BM25 without starting an encoder. Domain filtering precedes the result limit, capped at twenty.
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: The MCP query encoder cannot run project-configured shell commands, access source/model paths supplied by untrusted generated metadata outside the selected map, modify the map, or open a network connection. Exercise the encoder subprocess itself, including attempted forbidden I/O, provider failures and subsequent successful requests; document and test any trusted runtime assets needed to launch it.
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: The Local MCP server section documents confined hybrid retrieval, offline model preparation and the exact trusted runtime versus map-data boundary, replacing the BM25-only fallback note. Setup may prepare assets explicitly; retrieval never installs, downloads or writes indexes.
    check:
      command: grep -q 'confined hybrid' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes in the CI color environment.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found while landing NF-MV82KA8XI1TE: the hybrid layer (PR #312) landed after the MCP search seam was
wired and during its full validation. The dispatch brief expressly allowed the MCP's BM25 fallback if
hybrid had not landed at wiring time. Preserve that read-only access feature while resolving this gap.

The CLI's hybrid provider intentionally executes a trusted configurable shell command. Even the built-in
helper takes its model identity from generated metadata, and SentenceTransformer accepts external local
model paths. Calling that path from a server advertised as map-only/read-only would expand its boundary.
A command-hash check alone does not constrain model reads. Node-only filesystem/network monkeypatches
also cannot demonstrate what a Python child does.

Keep ranking, cache validation and fusion in the shared design-map modules. Introduce the smallest explicit
provider policy that the MCP can enforce; keep the CLI's existing operator-configured provider behavior.
Do not silently classify arbitrary metadata-selected model paths as trusted runtime dependencies. Establish
which installed runtime/model assets are trusted and keep data access, network and writes constrained.

Tests that prove it: pure tests over hand-built cache/provider-policy inputs, one per rule; child-process MCP
conversations on scratch adopted repositories using tests/helpers/ops-fixture.mjs, temporary HOME and
withoutOrbitEnv. Include a semantic paraphrase absent from BM25, stale hashes, command injection, external
model paths, failed inference and continued serving. Test the actual encoder subprocess boundary with local
fixture model/provider assets; never use the operator's map, HOME, model cache or network as fixtures.

Agent decision (2026-10-15, yolo): mint confined query embedding as follow-up work while retaining the dispatch-authorized BM25 fallback in the MCP access task. Why: the concurrently landed CLI provider does not enforce the MCP's narrower data and side-effect boundary. Alternatives: invoke arbitrary configured providers from MCP (rejected: permits writes, external reads and network); treat every metadata-selected model path as trusted runtime data (rejected: bypasses the map-only access promise).

Agent decision (2026-10-15, yolo): require an operator-selected runtime manifest and launch the bundled encoder through Seatbelt on macOS or Bubblewrap plus seccomp on Linux. Why: explicit interpreter, package and model grants preserve the map-data boundary while the CLI retains its configured shell provider. Alternatives: derive trusted roots from generated model paths or project commands (rejected: lets map data expand read/execute authority); rely only on offline flags or Node monkeypatches (rejected: neither confines native Python child I/O).

Validation: real cached e5 adapter produced two finite 768-dimensional vectors under Seatbelt (4.6 seconds cold, 36 ms warm). Its shared weights blob needed an explicit exact-file read grant; no operator assets were changed. Automated tests use only scratch repositories, temporary HOME, local fixture packages/models and withoutOrbitEnv.

Additional boundary verification: macOS denies parent process arguments/environment through an explicit other-process information rule while allowing the encoder its own identity. A real e5 run passed with the narrowed hardware/OS sysctl allowlist.

Linux validation: a disposable Debian container reproduced the missing intermediate interpreter alias from CI. Explicit file-alias mounts fix it without granting the binary directory; all 41 MCP tests pass on Linux ARM64 and macOS. The container uses a child subreaper, as the CI host does, for termination checks.

Note (2026-10-15, coordinating session): the session's local, unpushed commit da4817c, which reopened AC4 and routed this task after its CI retry limit, is superseded. PR #332 integrated this branch's confined runtime, fixed the Ubuntu interpreter-alias mount ordering and archived this task with every criterion met; GitHub records #328 as merged through it. The worktree holding da4817c is safe to discard.
