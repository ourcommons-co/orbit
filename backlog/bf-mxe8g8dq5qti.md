---
id: BF-MXE8G8DQ5QTI
title: Fix bugbash-runtime cli-api probe test for Node 22 Undici CONNECT-tunnel 403 on macOS CI
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-08
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In tests/bugbash-runtime.test.mjs ('cli-api probing permits declared target and blocks undeclared endpoint'), proxy-blocking and proxy-allowance assertions handle both plain-HTTP forward-proxying (curl and Node 24+/Undici v7) and CONNECT-tunnel proxying (Node 22/Undici v6 NODE_USE_ENV_PROXY=1 on http:// and Node 22-26 on https://, where startProxy refuses CONNECT with 403, fetch rejects with DOMException wrapping e.cause.cause 'Proxy response (403) !== 200 when HTTP Tunneling', and probe-network.jsonl logs method: 'CONNECT'), probing both http:// and https:// undeclared URLs via Node fetch plus curl so the test exercises both forward and CONNECT 403 paths on every Node version while still failing if any request bypasses startProxy onto Seatbelt EPERM or reaches the undeclared origin."
    check:
      command: node --test --test-name-pattern "cli-api probing permits declared target and blocks undeclared endpoint" tests/bugbash-runtime.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, including test-macos-subset and test-macos-full on GitHub Actions Node 22 macOS runners; final-head ci-ok and the merge commit push run supply the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/bugbash_runtime.mjs
    - kind: path
      ref: tests/bugbash-runtime.test.mjs
  outputs:
    - kind: path
      ref: tests/bugbash-runtime.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/bugbash-runtime.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { harness: antigravity, session: 9ff79f5b-a13b-4353-ae68-9afe5c537319 }
---

Operator decision (2026-12-08): Mint a 1-point BF fixing the Node 22 macOS CI failure in tests/bugbash-runtime.test.mjs ('cli-api probing permits declared target and blocks undeclared endpoint') that blocks version.yml from tagging main for orbit update. Why: GitHub Actions macOS runs (47984692749, 47986476997, 47988704000) run Node 22 whereas local macOS development runs Node 26, and the single failing subtest in test-macos-subset and test-macos-full prevents version.yml from cutting 2026.12.08-1 to ship Ops -> WORK -> BUGBASH to the installed checkout. Alternatives: leave macOS CI red until GitHub Actions upgrades setup-node from Node 22 to Node 24+ (rejected: blocks every Orbit version tag and orbit update across machines); disable or skip the cli-api probe test on Node 22 (rejected: drops macOS CI coverage of Seatbelt and proxy containment).

Agent decision (2026-12-08, yolo): verify root cause via hermetic Seatbelt and CONNECT reproduction before minting, and fix tests/bugbash-runtime.test.mjs:396-412 to test both forward-proxied HTTP (curl + Undici v7) and CONNECT-tunneled proxy 403 rejections (Node 22 Undici v6 http:// and Node 22-26 https://) without weakening proxy-vs-Seatbelt containment assertions. Why: systematic reproduction proved Seatbelt connect denial yields e.cause.code === 'EPERM', whereas 'undeclared-proxied refused 0' in CI job 147202304473 comes from DOMException.code === 0 wrapping e.cause.cause 'Proxy response (403) !== 200 when HTTP Tunneling' because Node 22 Undici v6 EnvHttpProxyAgent defaults to proxyTunnel: true (CONNECT) even for http:// URLs. Alternatives: change NO_PROXY in ops/bugbash_runtime.mjs without updating the test assertion (rejected: NO_PROXY: '' already routed through startProxy; Node 22 sent CONNECT instead of plain GET); accept any fetch error such as EPERM on undeclared-proxied (rejected: would allow a probe that bypassed startProxy onto Seatbelt to pass undetected).

## Verified Root Cause & Exact Fix
1. **Confirmed Evidence (`systematic-debugging` reproduction against job `147202304473` and `147208126096`):**
   - Direct Seatbelt denial under `sandbox-exec` produces `e.cause.code === 'EPERM'`, not `0`.
   - In Node 22 (Undici v6, `[UNDICI-EHPA]`), `NODE_USE_ENV_PROXY=1` (`EnvHttpProxyAgent`) defaults `proxyTunnel: true` even for plain `http://` URLs, sending `CONNECT host:port HTTP/1.1` to `startProxy` instead of `GET http://host:port/path` (which Undici v7 in Node 24/26 sends for `http://`).
   - When `startProxy` (`ops/bugbash_runtime.mjs:139-141`) refuses `CONNECT` to `off.origin` with `HTTP/1.1 403 Forbidden`, Undici rejects `fetch()` with `DOMException [Error]: Request was cancelled` (`e.cause.code === 0`, while `e.cause.cause.message === 'Proxy response (403) !== 200 when HTTP Tunneling'`) and logs `{ method: 'CONNECT', url: new URL(off.origin).host, decision: 'blocked' }` in `probe-network.jsonl` (and for `cli.mjs` against `target`, logs `{ method: 'CONNECT', url: new URL(target).host, decision: 'allowed' }`).
2. **Exact Update to `tests/bugbash-runtime.test.mjs:396-412`:**
   - Update `fetchIt` to print `e.cause?.cause?.message ?? e.cause?.code ?? e.message` on rejection so `CONNECT` 403 rejections print `undeclared-proxied refused Proxy response (403) !== 200 when HTTP Tunneling` (distinct from Seatbelt `EPERM`).
   - Probe **both** `fetchIt(`${off.origin}/via-proxy`, 'undeclared-http-fetch')`, `fetchIt(`https://${new URL(off.origin).host}/via-https`, 'undeclared-https-fetch')` (exercising the `CONNECT` 403 branch on Node 26 as well as Node 22!), and `curl -s -i -m 5 ${off.origin}/via-curl` (exercising the plain HTTP forward-proxy `403 blocked by the bugbash containment` response on Node 22 as well as Node 26!).
   - Assert:
     - `undeclared-http-fetch` matches either `/^undeclared-http-fetch 403 blocked by the bugbash containment/m` (Undici v7+) or `/^undeclared-http-fetch refused Proxy response \(403\) !== 200 when HTTP Tunneling$/m` (Undici v6 / Node 22);
     - `undeclared-https-fetch` matches `/^undeclared-https-fetch refused Proxy response \(403\) !== 200 when HTTP Tunneling$/m`;
     - `via-curl` output contains `403` and `blocked by the bugbash containment`;
     - `decisions` in `probe-network.jsonl` contains `blocked` entries for `${off.origin}/via-curl`, `CONNECT` `${new URL(off.origin).host}`, and (`${off.origin}/via-proxy` or `CONNECT` `${new URL(off.origin).host}`), plus `allowed` entries for `${target}health` (via `curl`) and (`${target}api/notes` or `CONNECT` `${new URL(target).host}`) (via `cli.mjs`), with `off.hits` still `[]`.
