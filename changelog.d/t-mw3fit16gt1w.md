- After the next `orbit update`, Claude and Codex seedlings (plus Socrates reviewers and Aristotle profiles) also deny
  git's plain-text credential store (`~/.git-credentials`, `~/.config/git/credentials`, and
  `$XDG_CONFIG_HOME/git/credentials`, including symlink targets) and Codex's `config.toml` (`~/.codex/config.toml`,
  `$CODEX_HOME/config.toml`, and routed worker configs), and Codex launches refuse fail-closed (naming the variable and
  file) when `shell_environment_policy.set` in a user, routed worker, or repository Codex config sets a scrubbed
  credential variable (`GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN`, `GITHUB_ENTERPRISE_TOKEN`, or
  `SUPABASE_ACCESS_TOKEN`) or cannot be parsed. There is no opt-out for these walls; remove credential variables from
  `shell_environment_policy.set` before opening a seedling (on Linux, where Secret Service over D-Bus is untested,
  prefer `gh auth login --insecure-storage` or host-exported `GH_TOKEN`). docs/OPS-MENU.md, "The sandbox", and
  docs/research/seedling-sandbox.md.
