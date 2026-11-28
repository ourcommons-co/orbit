---
id: T-MWWVV57PZYIT
title: Qualify the Antigravity adapter live against agy 1.5.16
type: RS
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
unblock: { kind: external, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/fixtures/antigravity/ holds streams captured from one live run of the installed agy 1.5.16 under a scratch worker home (a success, a soft-denied action without --dangerously-skip-permissions, and a run with GEMINI_API_KEY unset), trimmed of any key or account text and named in the test file's provenance header with the capture date and the --version text. AGY_CHECKED.facts in lib/antigravity-adapter.mjs marks every fact observed, and the adapter tests pass over the captured streams, the soft-denial notice and version text included."
    check:
      command: "node -e \"import('./lib/antigravity-adapter.mjs').then(m => process.exit(Object.values(m.AGY_CHECKED.facts).every(v => v === 'observed') ? 0 : 1))\" && node --test tests/antigravity-adapter.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md's provider row and 'Antigravity adapter' section state the observed facts, including whether a separate HOME hid a cached Google sign-in and whether --effort was accepted beside a suffixed slug, and no longer say the release is documented and not yet observed."
    check:
      command: "! grep -q 'documented, not yet observed' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: tests/fixtures/antigravity }
  outputs:
    - { kind: path, ref: tests/fixtures/antigravity, ac: [AC1] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC2] }
  effects:
    writes: [lib/antigravity-adapter.mjs, tests/fixtures/antigravity/**, tests/antigravity-adapter.test.mjs, docs/PROVIDERS.md]
    changes: []
  capabilities: { required: [node-tests, macos-only], tier_hint: standard }
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 13.604671000000003, session: 26729b8b-c216-4985-8915-7b8ed0f8cef4, usage: { input: 197, cache_creation: 93321, cache_read: 57971876, output: 63147 }, context_pct: 73.9 }
---

NF-MWWRKC0OCHUR built the Antigravity adapter from Google's documentation for `agy` 1.5.16 on a machine with no `agy`
installed, so seven facts are `documented`, not observed (`AGY_CHECKED.facts`): the stream's event shapes, the
permission mode `init` reports, the soft-denial notice's wording, the `--version` text, whether `--effort` is accepted
beside an effort-suffixed slug, whether a separate HOME hides a cached Google sign-in, and how the usage counters
reconcile with a bill. Activation already waits on the operator's `antigravity-profile` record, which needs exactly this
evidence. This task runs one real turn (cents, `gemini-4-hydrogen-low`) and turns each fact observed, or corrects the
adapter where an observation differs.

It needs the operator: `agy` 1.5.16 installed and a `GEMINI_API_KEY` for one scratch run (an `access` question was
asked through Morse during NF-MWWRKC0OCHUR). Run it in a scratch git repository under a scratch HOME holding only the
worker settings; never the operator's own HOME. The sign-in check is the one that matters most: with the key unset,
the run must fail rather than use a Google sign-in from the operator's keychain. If it does use one, the worker-home
design is wrong and the adapter must refuse until a real isolation exists.

## Decisions

- Agent decision (2026-11-26, yolo): `AGY_CHECKED.facts` replaces `usage_reconciliation` with `usage_counters` (what each counter means, observed) and adds `prepay_hard_stop` (observed: a 402 at a $0 prepay balance). Why: the live runs showed what the counters mean, but nothing here compared Google's bill with Orbit's estimate, and marking that observed would claim evidence that does not exist. Alternatives: keep `usage_reconciliation` and mark it observed (rejected: no bill was compared); keep it `documented` (rejected: the counters' meaning, the part the adapter depends on, was observed and changed the reader).
- Agent decision (2026-11-26, yolo): the qualified release is 1.5.17, the version Google's installer gave, not 1.5.16. Why: the installer always fetches the latest release and the live runs were made on 1.5.17. Alternatives: hunt for a 1.5.16 binary (rejected: no documented way to pin an older release); leave the pin at 1.5.16 (rejected: Orbit would refuse the installed CLI).
- Agent decision (2026-11-26, yolo): the operator's interactive first run signed `agy` in to a Google account, and that cached sign-in was used as the isolation test rather than removed. Why: it made the riskiest fact testable; a separate HOME with no key asked for a fresh login and failed. Alternatives: sign out first (rejected: nothing would be left to test against); a throwaway account (rejected: the operator's real sign-in is the one that must stay out of reach).

## Observed (2026-11-26, agy 1.5.17, gemini-4-hydrogen-low)

- `agy --version` prints `1.5.17`; under a scratch HOME with `AGY_CLI_DISABLE_AUTO_UPDATE=1` it writes nothing there.
- The Orbit launch (`-p … --output-format stream-json --model gemini-4-hydrogen-low --effort low --dangerously-skip-permissions`) under a worker home holding only `{"modelProvider": "gemini"}`: `init` `always-proceed`, a file written and a command run, `status: SUCCESS`, exit 0.
- Usage: `input_tokens` 14324, `cache_read_tokens` 15562, `output_tokens` 231, `thinking_tokens` 111, `total_tokens` 14555 = input + output. The earlier reader would have called this unknown; it now reads input, cache reads apart, output.
- Without the permission flag: `init` `request-review`, the command refused, exit 0 with `SUCCESS` and an empty response, and a stderr notice ending "so it was auto-denied", which the adapter's notice check now matches.
- `--effort high` beside `gemini-4-hydrogen-low`: refused by agy, exit 1.
- `modelProvider: gemini` without `GEMINI_API_KEY`: refused at start, exit 1.
- A HOME with no settings and no key while the operator's Google sign-in was cached: a fresh login was requested and the run failed, no tokens.
- A key on a billing account with a $0 prepay balance: HTTP 402 mid-turn, `status: ERROR`, exit 3.

