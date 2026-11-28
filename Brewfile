# Orbit's machine tools (install.sh runs `brew bundle --no-upgrade` on this file).
# Project-only tools belong in that project's own setup script, not here. git and jq come with
# macOS (the Command Line Tools Homebrew installs, and /usr/bin/jq since macOS 15).
tap "supabase/tap"

brew "gh"                    # GitHub CLI: PRs, checks, the merge queue
brew "fzf"                   # pickers; the Ops menu needs 0.73 or later
brew "node"                  # agent tooling, hooks and npm globals
brew "python"                # hook helpers and the Codex notifier
brew "ripgrep"               # rg: Codex searches with it
brew "shellcheck"
brew "libpq"                 # psql
brew "supabase/tap/supabase" # Supabase CLI

# A manually installed Ghostty counts: brew refuses to install over an existing app.
cask "ghostty" unless File.exist?("/Applications/Ghostty.app")
