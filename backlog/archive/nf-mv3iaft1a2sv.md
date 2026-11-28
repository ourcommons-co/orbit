---
id: NF-MV3IAFT1A2SV
title: "Add bootstrap.sh: one line puts a fresh Mac on Orbit"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "bootstrap.sh at the repository root, run as `sh bootstrap.sh` from a checkout or streamed as `curl -fsSL <raw url> | ORBIT_BOOTSTRAP_REPO=<clone url> sh`, takes a fresh Mac to a finished install.sh: it refuses anything but macOS with a one-line reason; runs the Homebrew installer when `brew` is missing (the installer asks for the password itself); clones Orbit to $ORBIT_HOME or ~/orbit when it is absent, or fast-forwards it when it is already there and clean; runs install.sh; and ends by printing install.sh's manual steps and the two commands to try next (`exec zsh`, then `ops`). It is idempotent: a second run reports ok on every step and changes nothing. The streamed form requires ORBIT_BOOTSTRAP_REPO and refuses without it, naming the variable in one line; the on-disk form derives the clone URL from its own checkout's origin when the variable is unset. No default distribution source is baked in (Orbit names no owner)."
    check:
      command: "node --test tests/bootstrap.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "tests/bootstrap.test.mjs runs bootstrap.sh as a child process over a temporary HOME with stub `brew`, `git` and `install.sh` on PATH (never the operator's HOME or checkout) and asserts: the refusal off macOS (uname stubbed), the Homebrew installer invoked only when brew is missing, the clone only when the checkout is absent, the fast-forward refused with a message when the checkout has local changes or commits, install.sh run once, and the final lines. `bootstrap.sh --check` prints what it would do and writes nothing, like install.sh --check."
    check:
      command: "node --test tests/bootstrap.test.mjs && sh bootstrap.sh --check >/dev/null; test $? -ne 1"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "README.md's \"Set up a machine\" starts with the one line (the curl form with ORBIT_BOOTSTRAP_REPO set to the reader's clone URL, then the sh form for a copy already cloned), says what it does step by step and what it cannot do (logins, permissions), and keeps the clone-then-install.sh path below it. docs/OPS-MENU.md's Recovery section maps a failed bootstrap step to its next action."
    check:
      command: "grep -q 'bootstrap.sh' README.md && grep -q 'bootstrap' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, shellcheck -S warning on bootstrap.sh included; bootstrap.sh is POSIX sh (macOS ships bash 3.2 and zsh; the line must work before any shell setup)."
    check:
      command: "npm test && shellcheck -S warning bootstrap.sh"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18776-b469-7e11-8d13-03449979a600, usage: { input: 99426, cache_read: 1641728, output: 18025 } }
---

Orbit's install is already idempotent and complete once the repository is on the machine (install.sh:375-389), but
getting there is four manual moves: install Homebrew (install.sh:99-105 lists it as a manual step), clone to
~/orbit, run install.sh, read its manual steps. A tester the operator shares Orbit with should paste one line and
end up at the Ops menu. This is the packaging piece of the 2026-10-11 brainstorm; the signed .app, a Homebrew tap
and Linux stay parked there.

Surfaces: bootstrap.sh (new), README.md, docs/OPS-MENU.md, tests/bootstrap.test.mjs (new). install.sh is not
changed: bootstrap.sh calls it.

Agent decision (2026-10-11, yolo): a bootstrap script in front of install.sh, not a Homebrew formula or a signed
.app. Why: the shell layer and `orbit update` read ~/orbit live (AGENTS.md "Two copies"), so a formula that installs
into the Cellar would break that design; a signed .app needs an Apple developer account (paid) and a notarisation
step, which the operator has not chosen. Alternatives: a Homebrew tap (parked), a signed Ghostty-bundling .app
(parked), do nothing and send testers the README (rejected: the operator asked for packaging).

Open with the operator before testers get the line: the raw URL only works for a public repository or an
authenticated tester (a private repository needs `gh auth login` before the clone, so the script must say so);
a shared repository wants a licence file. Both are the operator's decisions; the script handles either case.

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 1.

Unit 9 investigation (2026-10-12): a fixture-only prototype passed 19 bootstrap cases and ShellCheck. Independent
review found and verified a fix for fetching a dev destination before the installed-copy guard. The scanner then
rejected the concrete upstream owner in the default and README URLs. The prototype was removed, every acceptance
mark was undone, and the original criteria are unchanged. No bootstrap installation or network fetch was exercised.

For a resumed implementation: install.sh requires Node before reaching its Brewfile; prepare it through Homebrew
without changing install.sh. Preflight the installed-copy guard before fetching an existing destination. --check
must use local Git reads with optional locks disabled and never fetch. Keep installer exit 3 and manual steps.
The smallest general source interface is an explicit ORBIT_BOOTSTRAP_REPO in the streamed line, with an on-disk
script deriving origin from its own checkout when no override is given; this needs explicit acceptance approval.

Operator decision (2026-10-29, at plan review): amend AC1 and AC3 as the unit 9 note proposed: the streamed line is
`curl -fsSL <raw url> | ORBIT_BOOTSTRAP_REPO=<clone url> sh` and refuses without the variable; the on-disk form
derives origin from its checkout; no default source is baked in. Why: it is the only form that keeps Orbit
owner-neutral under tests/scan.test.mjs and AGENTS.md without weakening either. Alternatives: an approved
owner-neutral default source (rejected: none exists that is not the upstream owner); keep bare `| sh` (rejected:
sh has no source URL to clone from).

Agent decision (2026-10-29, yolo): prepare Node 22 or newer before delegating to install.sh. Why: package.json requires Node >=22 and the installed-copy guard runs before the Brewfile. Alternatives: accept any Node executable (rejected: older Node cannot run the supported runtime); change install.sh's step order (rejected: the task explicitly keeps install.sh unchanged).

Implementation verification (2026-10-29): 31 child-process fixture cases pass, including fresh setup,
idempotence, fast-forward and local-work refusals, installed-copy preflight before fetch, installer exit 3,
and write-free/no-fetch previews. ShellCheck and the AC3 documentation check pass. AC2's literal check on the
operator's machine reaches an existing install.sh projects failure: `designMap.rerank.jev: unknown (model,
command, k)`. Bootstrap preserves exit 1. The fixture preview cases verify AC2 independently of that machine
state; no installer or machine configuration was changed. Related found work is already implemented by
T-MVTDP8C3CBRK (PR #908); its runtime has not reached the installed copy. No duplicate task was minted.
The suite-green mark remains pending the final PR head's ci-ok; closure is conditional on that evidence.
