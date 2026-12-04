# Third-party tool updates

[Documentation index](README.md)

Orbit coordinates upgrades for the 3rd-party tools it depends on — agent harnesses (`claude`, `codex`, `agy`),
runtimes (`node`, `python`), CLIs (`supabase`, `gh`, `fzf`, `ripgrep`, `shellcheck`, `libpq`, `context7-mcp`,
`ccusage`, `pnpm`, `vercel`), Homebrew metadata, and `ghostty` — through one declarative manifest,
[tools.json](../tools.json), kept in sync with [Brewfile](../Brewfile) and [npm-globals.txt](../npm-globals.txt).

## How updates reach every instance

1. **Upstream detection (GitHub Actions).** `.github/workflows/tool-watch.yml` runs `node ops/tool_watch.mjs`
   every 6 hours on `ubuntu-latest`. It queries public Homebrew (`formulae.brew.sh`), npm (`registry.npmjs.org`),
   and GitHub Releases APIs (zero LLM calls, zero builds) and maintains one rolling pull request updating
   `tools.json` whenever newer versions ship.
2. **Release propagation.** Merging that pull request lets `.github/workflows/version.yml` cut a new eligible
   Orbit version tag (`YYYY.MM.DD-N`). Within 15 minutes every Orbit instance's Ops menu lights up `UPDATE Orbit`.
3. **Machine upgrade (`orbit update` and `orbit tools`).** Running `orbit update` runs the `tools` phase after
   checking out the new `tools.json` and before `npm ci`, plugin/hook refreshes, and fresh-process health checks.
   Instances that opt in via `orbit maintain auto-update on` also run `orbit update --automatic` unattended on
   due ticks when update freezes permit it.
4. **Antigravity (`agy`).** Because `agy` has no public Homebrew or GitHub Releases feed, `tool-watch.yml` marks
   it `local-only` and `orbit update` / `orbit tools upgrade` invokes `agy update` directly on machines where `agy`
   is installed.

## Commands

```sh
orbit tools status [--json]
orbit tools check [<id>...] [--json]
orbit tools upgrade [<id>...] [--check] [--all-brew] [--automatic] [--json]
```

- `status` is strictly offline and zero-network: it detects each tool's local provenance and installed version and
  joins them with `tools.json` and `~/.cache/orbit/tools-status.json`.
- `check` queries `brew outdated --json=v2` and `npm outdated -g --json` without modifying anything, refreshes
  `~/.cache/orbit/tools-status.json`, and exits 2 when updates or blocked versions are present (0 when current).
- `upgrade` upgrades installed tools through the package manager that owns them on this machine. `--check` previews
  offline without mutating tools.

`orbit update` runs the same tools phase automatically unless `--no-tools` or `ORBIT_TOOLS=off` is set.
Pass `--all-brew` to expand Homebrew upgrades from Orbit's Brewfile formulae to all installed Homebrew formulae
(never arbitrary GUI casks).

## Provenance and safety rules

- **Provenance-matched upgrades.** Orbit inspects `brew list --cask`, `brew list --formula`, `npm list -g`,
  `/Applications/Ghostty.app`, and executable `realpath` before upgrading. A Homebrew Cask install of `claude` or
  `codex` upgrades with `brew upgrade --cask`, never `npm install -g`, avoiding `PATH` shadowing.
- **Emergency brake (`blocked`).** Adding `{ "version": "<ver>", "reason": "<why>" }` to a tool's `blocked` array
  in `tools.json` stops every Orbit instance from upgrading into that broken release (and warns machines already
  running it).
- **Harness warm-up and smoke checks.** After upgrading `claude`, `codex`, or `agy`, Orbit runs `<cmd> --version`
  under the shared 15-second timeout (`lib/harness-version.mjs`) to pay macOS's first-launch Mach-O check upfront,
  verifies expected flags appear in `--help`, and refreshes Orbit's plugins/hooks (`claude plugin update`,
  `codex-hooks`, `agy-plugin`) immediately afterwards during `orbit update`.
- **Node and Python CVE updates.** `node` and `python` upgrade automatically with Orbit's Homebrew formulae. If
  `node`'s major version changes, `orbit update` forces `npm ci` in `$ORBIT_HOME` and verifies the upgraded runtime
  in its fresh-process `health` phase.
- **Ghostty GUI guard.** Orbit never replaces `/Applications/Ghostty.app` while Ghostty is running (or manually
  installed). It emits a `note` reminding the operator to apply Ghostty's in-app update or run
  `orbit tools upgrade ghostty` once Ghostty is closed.
- **Failure isolation.** During `orbit update`, a transient 3rd-party registry failure emits a `warn` rather than
  rolling back a healthy Orbit checkout.
- **Opt-in unattended auto-update.** `orbit maintain auto-update on [--cadence 6h|daily] [--all-brew]` runs
  `orbit update --automatic` from the 15-minute maintenance tick only when due (or behind an eligible Orbit tag) and clear of
  update-scope freezes, including freezes held by live runs, programs and drains. See
  [orbit maintain](OPS-MENU.md#orbit-maintain-automatic-pull).
