- After the next `orbit update`, Orbit upgrades managed 3rd-party tools declared in `tools.json` (harnesses `claude`,
  `codex`, `agy`, runtimes `node` and `python`, and Brewfile/npm-globals CLIs) through their detected package manager
  before rebuilding dependencies and refreshing plugins/hooks, adds `orbit tools status|check|upgrade`, and adds opt-in
  unattended updates via `orbit maintain auto-update on`. Pass `--no-tools` or set `ORBIT_TOOLS=off` to skip tool
  upgrades during `orbit update`, or pass `--all-brew` to expand Homebrew upgrades to non-Orbit formulae.
