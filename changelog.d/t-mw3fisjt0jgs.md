- After the next `orbit update`, Claude and Codex seedlings (plus Socrates reviewers and Aristotle profiles) also deny
  relocated Claude Code credentials and config files under `CLAUDE_CONFIG_DIR` (`.credentials.json` and `.claude.json`,
  which holds MCP server definitions and their `env` tokens) and `CLAUDE_SECURESTORAGE_CONFIG_DIR` (`.credentials.json`),
  including symlink targets, while keeping default paths (`~/.claude.json`, `~/.claude/.claude.json`, and
  `~/.claude/.credentials.json`) denied. A relative or glob-bearing `CLAUDE_CONFIG_DIR` or
  `CLAUDE_SECURESTORAGE_CONFIG_DIR` (or symlink target) refuses the launch instead of opening an unwalled path. There is
  no opt-out for this security wall; use an absolute path with no glob characters. docs/OPS-MENU.md, "The sandbox".
