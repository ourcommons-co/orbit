#!/usr/bin/env bash
# shellcheck disable=SC2088,SC2016  # "~/..." and the Homebrew command are display text
# install.sh: set up what every project on this Mac shares: the machine layer, and Orbit's agent
# workflow (the Ops shell layer, the Claude plugin, the orbit command).
#
# Every step looks before it writes and changes only what differs from this repo, so a second
# run changes nothing. Files it replaces are backed up beside themselves first
# (<file>.orbit-backup-<time>). A project then adopts Orbit with its .orbit/config.json and
# `orbit adopt` (docs/CONFIG.md); its own setup script, if it has one, adds the rest.
#
#   ./install.sh                set up, one line per step
#   ./install.sh --check        report each step and write nothing
#   ./install.sh --no-hygiene   skip the projects step's machine hygiene (with --check too)
#
# Steps:
#   copy            only when this machine already runs Orbit from another checkout (a dev copy is running
#                   this): a real run stops there and changes nothing; --check says so and goes on
#   homebrew        Homebrew is installed (its installer needs you: it asks for your password)
#   brew-bundle     the Brewfile's tools (brew bundle --no-upgrade)
#   npm-globals     npm-globals.txt (Claude Code, Codex, Context7 MCP, ccusage, pnpm, vercel)
#   orbit-deps      this checkout's own npm dependencies (npm ci)
#   ghostty         ~/.config/ghostty/config.ghostty
#   zshrc           the Orbit block in ~/.zshrc (zsh/zshrc.zsh between Orbit's markers): ORBIT_HOME,
#                   bin/ on PATH, and the Ops shell layer (ops/agents.zsh)
#   status-line     ~/.claude/statusline-throttled.sh
#   claude-plugins  the plugins claude/settings.json enables are installed, Orbit's own (orbit@orbit)
#                   from this checkout as a local marketplace
#   claude-settings claude/settings.json merged into ~/.claude/settings.json (plugins with
#                   typescript-lsp off and orbit on, auto mode, status line); other keys are left alone
#   context7-mcp    Claude's user-scope context7 MCP server
#   codex-notifier  ~/.codex/orbit-notify.sh, the Codex session notifier
#   codex-config    ~/.codex/config.toml from codex/config.toml when there is none; then only its
#                   notify line, which must run the notifier (an existing notifier is chained)
#   codex-skills    ~/.agents/skills/orbit-mint links to the plugin's shared skill; conflicts are manual
#   codex-agents    Orbit's operations block in ~/.codex/AGENTS.md (lib/codex-agents.mjs): only the block
#                   between Orbit's markers is written; an AGENTS.override.md is manual
#   codex-hooks     Orbit's user hooks in ~/.codex/hooks.json (lib/codex-hooks.mjs): installed-copy and
#                   rule-bypass guards, worktree claim, yolo rules, pack/checkpoint and inbox delivery
#   agy-plugin      Orbit's Antigravity plugin registered in ~/.gemini/config/plugins.json when agy or
#                   ~/.gemini is present (lib/antigravity-plugin.mjs)
#   personal-sync   shared skills (~/.agents/skills/ -> ~/.claude/skills/ and ~/.gemini/config/skills.json)
#                   and optional personal rules (~/.config/orbit/PERSONAL.md) across providers;
#                   ORBIT_PERSONAL_SYNC=off opts out (lib/personal-sync.mjs)
#   input-theme     palette and Codex theme: ORBIT_INPUT_THEME=off preserves operator choices
#   projects        every adopted project re-applied (orbit adopt --all): the machine hygiene step (Time
#                   Machine and Spotlight kept out of its worktree folders and ~/.cache/wt-trash, git
#                   maintenance off in its main checkout, then a checklist; lib/hygiene.mjs), its auto-mode
#                   rules in ~/.claude/settings.json and, on macOS, Agent Deck for the default project
#
# Then it lists the steps it cannot do (logins, macOS permissions), checking the logins it can, and how
# to start: open Agent Deck.app, or ops in a new zsh.
#
# Each line starts with ok, set (changed now), would (--check: would change), manual (a step it
# cannot do: the line says what to do) or FAIL. Exit: 0 nothing left to do, 2 (--check) something
# would change, 3 a manual step is pending, 1 a step failed or a bad argument.
set -uo pipefail

CHECK=0
NO_HYGIENE=''   # --no-hygiene, passed on to the projects step's orbit adopt --all
for arg in "$@"; do
  case "$arg" in
    --check) CHECK=1 ;;
    --no-hygiene) NO_HYGIENE=--no-hygiene ;;
    -h|--help) sed -n '3,51p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "usage: $0 [--check] [--no-hygiene]" >&2; exit 1 ;;
  esac
done

ORBIT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
# shellcheck source=ops/progress.sh
. "$ORBIT/ops/progress.sh"
LIB="$ORBIT/lib/orbit.mjs"
STAMP=$(date +%Y%m%d%H%M%S)
CLAUDE_HOME="$HOME/.claude"
CLAUDE_JSON="$HOME/.claude.json"
CODEX_HOME_DIR="$HOME/.codex"
INSTALL_OUTPUT=''
trap '[ -z "$INSTALL_OUTPUT" ] || rm -f "$INSTALL_OUTPUT"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Homebrew's own PATH, when brew is installed but this shell does not have it yet.
# ORBIT_BREW_PREFIX exists for the tests, which must never reach a real Homebrew.
BREW_PREFIX=${ORBIT_BREW_PREFIX:-/opt/homebrew}
if ! command -v brew >/dev/null 2>&1 && [ -x "$BREW_PREFIX/bin/brew" ]; then
  eval "$("$BREW_PREFIX/bin/brew" shellenv)"
fi
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) PATH="$PATH:$HOME/.local/bin" ;; esac

FAILED=0; MANUAL=0; WOULD=0
report() { # status step detail
  case "$1" in
    FAIL) FAILED=1 ;;
    manual) MANUAL=1 ;;
    would) WOULD=1 ;;
  esac
  printf '  %-6s  %-15s  %s\n' "$1" "$2" "$3"
}
have() { command -v "$1" >/dev/null 2>&1; }
sha() { { shasum -a 256 "$1" 2>/dev/null || sha256sum "$1"; } | cut -d' ' -f1; }
backup() { [ -e "$1" ] && cp -p "$1" "$1.orbit-backup-$STAMP"; }

# Keep the existing reports; on failure put the buffered diagnostics below the FAIL line.
run_install_step() { # step label success failure command...
  local step=$1 label=$2 success=$3 failure=$4 out rc=0
  shift 4
  out=$(mktemp "${TMPDIR:-/tmp}/orbit-install.XXXXXX") || { report FAIL "$step" "could not capture step output"; return 1; }
  INSTALL_OUTPUT=$out
  ops_spin "$label" "$@" >"$out" || rc=$?
  if [ "$rc" -eq 0 ]; then
    cat "$out"
    report set "$step" "$success"
  else
    report FAIL "$step" "$failure"
    cat "$out"
  fi
  rm -f "$out"
  INSTALL_OUTPUT=''
  return "$rc"
}

# Copy a file from this repo into place unless it is already identical.
install_file() { # step source target mode label
  local step=$1 src=$2 dst=$3 mode=$4 label=$5
  if [ -f "$dst" ] && cmp -s "$src" "$dst"; then
    report ok "$step" "$label is current"
  elif [ "$CHECK" = 1 ]; then
    report would "$step" "$([ -e "$dst" ] && echo replace || echo write) $label"
  else
    mkdir -p "$(dirname "$dst")"
    backup "$dst"
    if cp "$src" "$dst" && chmod "$mode" "$dst"; then
      report set "$step" "wrote $label"
    else
      report FAIL "$step" "could not write $label"
    fi
  fi
}

ops_wordmark
printf '\n'
echo "Orbit install$([ "$CHECK" = 1 ] && echo ' (check only, writes nothing)') from $ORBIT"

step_homebrew() {
  if have brew; then
    report ok homebrew "$(brew --version 2>/dev/null | head -1)"
  else
    report manual homebrew 'install it: /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)", then re-run'
  fi
}

step_brew_bundle() {
  if ! have brew; then report manual brew-bundle "needs Homebrew"; return; fi
  if brew bundle check --no-upgrade --file "$ORBIT/Brewfile" >/dev/null 2>&1; then
    report ok brew-bundle "every Brewfile entry is installed"
  elif [ "$CHECK" = 1 ]; then
    report would brew-bundle "brew bundle install --no-upgrade --file Brewfile"
  else
    run_install_step brew-bundle 'brew bundle install' \
      'installed the missing Brewfile entries' 'brew bundle install failed (its output is above)' \
      brew bundle install --no-upgrade --file "$ORBIT/Brewfile" && hash -r
  fi
}

step_npm_globals() {
  local pkg cmd missing=() total=0
  while read -r pkg cmd; do
    case "$pkg" in ''|'#'*) continue ;; esac
    total=$((total + 1))
    have "$cmd" || missing+=("$pkg")
  done < "$ORBIT/npm-globals.txt"
  if [ ${#missing[@]} -eq 0 ]; then
    report ok npm-globals "all $total commands are on PATH"
  elif [ "$CHECK" = 1 ]; then
    report would npm-globals "npm install -g ${missing[*]}"
  elif ! have npm; then
    report manual npm-globals "npm not found: brew-bundle installs node, then re-run"
  else
    run_install_step npm-globals 'npm install -g' \
      "npm install -g ${missing[*]}" "npm install -g ${missing[*]} failed (its output is above)" \
      npm install -g "${missing[@]}" && hash -r
  fi
}

# ORBIT_NODE_MODULES exists for the tests, whose stub npm installs nothing into the checkout.
install_orbit_dependencies() {
  (cd "$ORBIT" && npm ci --no-audit --no-fund --silent) \
    && mkdir -p "$(dirname "$1")" && printf '%s\n' "$2" > "$1"
}

step_orbit_deps() {
  if ! have node || ! have npm; then report manual orbit-deps "node and npm not found: brew-bundle installs them, then re-run"; return; fi
  local stamp="${ORBIT_NODE_MODULES:-$ORBIT/node_modules}/.orbit-lock.sha256" want
  want=$(sha "$ORBIT/package-lock.json")
  if [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$want" ]; then
    report ok orbit-deps "node_modules matches package-lock.json"
  elif [ "$CHECK" = 1 ]; then
    report would orbit-deps "npm ci in $ORBIT"
  else
    run_install_step orbit-deps 'npm ci' "npm ci in $ORBIT" "npm ci failed in $ORBIT (its output is above)" \
      install_orbit_dependencies "$stamp" "$want"
  fi
}

step_ghostty() {
  if [ "${ORBIT_INPUT_THEME:-}" = off ]; then report ok ghostty "skipped (ORBIT_INPUT_THEME=off): keep the operator's config"; return; fi
  install_file ghostty "$ORBIT/ghostty/config.ghostty" "$HOME/.config/ghostty/config.ghostty" 644 "~/.config/ghostty/config.ghostty"
}

# The block Orbit owns in ~/.zshrc, markers included. It is replaced where it stands, so lines
# other scripts added after it (a project's source line) keep their order.
ZSH_BEGIN="# >>> orbit (install.sh manages this block) >>>"
ZSH_END="# <<< orbit <<<"
zsh_block() { printf '%s\n' "$ZSH_BEGIN"; node "$ORBIT/lib/templates.mjs" zsh "$ORBIT/zsh/zshrc.zsh" "$ORBIT" || return 1; printf '%s\n' "$ZSH_END"; }
marker_count() { if [ -f "$HOME/.zshrc" ]; then grep -cxF "$1" "$HOME/.zshrc" || true; else echo 0; fi; }
current_zsh_block() { awk -v b="$ZSH_BEGIN" -v e="$ZSH_END" '$0==b{on=1} on{print} $0==e{on=0}' "$HOME/.zshrc"; }
step_zshrc() {
  local rc="$HOME/.zshrc" want begins ends
  want=$(zsh_block) || { report FAIL zshrc "could not render shell configuration"; return; }
  begins=$(marker_count "$ZSH_BEGIN"); ends=$(marker_count "$ZSH_END")
  if [ "$begins" -gt 1 ] || [ "$begins" != "$ends" ]; then
    report manual zshrc "~/.zshrc has $begins Orbit begin and $ends end markers: leave one pair (or none), then re-run"
  elif [ "$begins" = 1 ] && [ "$(current_zsh_block)" = "$want" ]; then
    report ok zshrc "the Orbit block in ~/.zshrc is current"
  elif [ "$CHECK" = 1 ]; then
    report would zshrc "$([ "$begins" = 1 ] && echo replace || echo add) the Orbit block in ~/.zshrc"
  else
    touch "$rc"
    backup "$rc"
    local stage tmp blockfile
    stage=$(mktemp -d "${TMPDIR:-/tmp}/orbit-zshrc.XXXXXX") || return 1
    tmp="$stage/rc"; blockfile="$stage/block"
    printf '%s\n' "$want" > "$blockfile"
    if [ "$begins" = 1 ]; then
      awk -v b="$ZSH_BEGIN" -v e="$ZSH_END" -v f="$blockfile" \
        '$0==b { while ((getline l < f) > 0) print l; on=1; next } $0==e { on=0; next } !on { print }' "$rc" > "$tmp"
    else
      { cat "$rc"; [ -s "$rc" ] && printf '\n'; cat "$blockfile"; } > "$tmp"
    fi
    # Written over the file, not renamed onto it, so a symlinked ~/.zshrc and its mode survive.
    if node "$ORBIT/lib/templates.mjs" atomic-stdin "$rc" < "$tmp"; then
      report set zshrc "wrote the Orbit block in ~/.zshrc"
    else
      report FAIL zshrc "could not write ~/.zshrc"
    fi
    rm -rf "$stage"
  fi
}

step_status_line() {
  install_file status-line "$ORBIT/claude/statusline-throttled.sh" "$CLAUDE_HOME/statusline-throttled.sh" 755 "~/.claude/statusline-throttled.sh"
}

step_claude_plugins() {
  if ! have node; then report manual claude-plugins "node not found: brew-bundle installs it, then re-run"; return; fi
  local missing id out failed=""
  missing=$(node "$LIB" missing-plugins "$CLAUDE_HOME/plugins/installed_plugins.json" "$ORBIT/claude/settings.json") || { report FAIL claude-plugins "could not read the plugin list"; return; }
  if [ -z "$missing" ]; then
    report ok claude-plugins "every enabled plugin is installed"
  elif [ "$CHECK" = 1 ]; then
    report would claude-plugins "claude plugin install $(echo "$missing" | tr '\n' ' ')"
  elif ! have claude; then
    report manual claude-plugins "claude not found: npm-globals installs it, then re-run"
  else
    out=$(mktemp "${TMPDIR:-/tmp}/orbit-plugins.XXXXXX") || { report FAIL claude-plugins "could not capture step output"; return; }
    INSTALL_OUTPUT=$out
    if ! grep -q '"claude-plugins-official"' "$CLAUDE_HOME/plugins/known_marketplaces.json" 2>/dev/null; then
      ops_spin 'claude plugin marketplace add anthropics/claude-plugins-official' \
        claude plugin marketplace add anthropics/claude-plugins-official >>"$out" || failed="$failed claude-plugins-official marketplace"
    fi
    # Orbit's own plugin comes from this checkout: a local marketplace, refreshed by orbit update.
    if echo "$missing" | grep -q '@orbit$' && [ "$(node "$LIB" has-marketplace "$CLAUDE_HOME/plugins/known_marketplaces.json" orbit "$ORBIT")" != yes ]; then
      ops_spin "claude plugin marketplace add $ORBIT" \
        claude plugin marketplace add "$ORBIT" >>"$out" || failed="$failed orbit marketplace"
    fi
    for id in $missing; do
      ops_spin "claude plugin install $id" claude plugin install "$id" --scope user >>"$out" || failed="$failed $id"
    done
    if [ -n "$failed" ]; then
      report FAIL claude-plugins "could not install:$failed (log in to Claude first: claude auth login)"
      cat "$out"
    else
      cat "$out"
      report set claude-plugins "installed $(echo "$missing" | tr '\n' ' ')"
    fi
    rm -f "$out"
    INSTALL_OUTPUT=''
  fi
}

step_claude_settings() {
  if ! have node; then report manual claude-settings "node not found: brew-bundle installs it, then re-run"; return; fi
  local file="$CLAUDE_HOME/settings.json" state
  state=$(node "$LIB" settings "$ORBIT/claude/settings.json" "$file" --check) || { report FAIL claude-settings "could not read ~/.claude/settings.json"; return; }
  if [ "$state" = ok ]; then
    report ok claude-settings "~/.claude/settings.json has Orbit's plugins, auto mode and status line"
  elif [ "$CHECK" = 1 ]; then
    report would claude-settings "merge claude/settings.json into ~/.claude/settings.json"
  else
    mkdir -p "$CLAUDE_HOME"
    backup "$file"
    if state=$(node "$LIB" settings "$ORBIT/claude/settings.json" "$file") && [ "$state" = set ]; then
      report set claude-settings "merged claude/settings.json into ~/.claude/settings.json"
    else
      report FAIL claude-settings "could not write ~/.claude/settings.json"
    fi
  fi
}

step_context7() {
  if ! have node; then report manual context7-mcp "node not found: brew-bundle installs it, then re-run"; return; fi
  if [ "$(node "$LIB" has-mcp "$CLAUDE_JSON" context7)" = yes ]; then
    report ok context7-mcp "Claude's user-scope context7 server is registered"
  elif [ "$CHECK" = 1 ]; then
    report would context7-mcp "claude mcp add --scope user context7 -- context7-mcp"
  elif ! have claude || ! have context7-mcp; then
    report manual context7-mcp "claude or context7-mcp not found: npm-globals installs them, then re-run"
  elif claude mcp add --scope user context7 -- "$(command -v context7-mcp)" >/dev/null 2>&1 \
       && [ "$(node "$LIB" has-mcp "$CLAUDE_JSON" context7)" = yes ]; then
    report set context7-mcp "registered Claude's user-scope context7 server"
  else
    report FAIL context7-mcp "claude mcp add --scope user context7 failed"
  fi
}

step_codex_skills() {
  local name src dst label
  local -a names=(orbit-mint orbit-pm)
  local missing='' manual='' pending=0
  for name in "${names[@]}"; do
    src="$ORBIT/plugin/skills/$name"
    dst="$HOME/.agents/skills/$name"
    label="~/.agents/skills/$name"
    if [ ! -f "$src/SKILL.md" ]; then
      missing="$src/SKILL.md"; break
    elif [ -L "$dst" ] && [ "$(readlink "$dst")" = "$src" ]; then
      :
    elif [ -e "$dst" ] || [ -L "$dst" ]; then
      manual="$label"; break
    else
      pending=$((pending + 1))
    fi
  done
  if [ -n "$missing" ]; then
    report FAIL codex-skills "missing $missing"
  elif [ -n "$manual" ]; then
    report manual codex-skills "$manual already exists and is not this Orbit link; move it aside yourself to use Orbit's skill"
  elif [ "$pending" = 0 ]; then
    report ok codex-skills "~/.agents/skills/orbit-mint links to $ORBIT/plugin/skills/orbit-mint and ~/.agents/skills/orbit-pm links to $ORBIT/plugin/skills/orbit-pm"
  elif [ "$CHECK" = 1 ]; then
    report would codex-skills "link ~/.agents/skills/orbit-mint to $ORBIT/plugin/skills/orbit-mint and ~/.agents/skills/orbit-pm to $ORBIT/plugin/skills/orbit-pm"
  else
    mkdir -p "$HOME/.agents/skills" || { report FAIL codex-skills "could not create ~/.agents/skills"; return; }
    for name in "${names[@]}"; do
      src="$ORBIT/plugin/skills/$name"
      dst="$HOME/.agents/skills/$name"
      if [ -L "$dst" ] && [ "$(readlink "$dst")" = "$src" ]; then continue; fi
      ln -s "$src" "$dst" || { report FAIL codex-skills "could not link ~/.agents/skills/$name to $src"; return; }
    done
    report set codex-skills "linked ~/.agents/skills/orbit-mint to $ORBIT/plugin/skills/orbit-mint and ~/.agents/skills/orbit-pm to $ORBIT/plugin/skills/orbit-pm"
  fi
}

step_codex_agents() {
  local out status detail
  if ! have node; then report manual codex-agents "node not found: brew-bundle installs it, then re-run"; return; fi
  if [ "$CHECK" = 1 ]; then out=$(node "$ORBIT/lib/codex-agents.mjs" --check "$ORBIT"); else out=$(node "$ORBIT/lib/codex-agents.mjs" "$ORBIT"); fi
  status=${out%%$'\t'*}; detail=${out#*$'\t'}
  case "$status" in
    ok|set|would|manual) report "$status" codex-agents "$detail" ;;
    *) report FAIL codex-agents "${detail:-could not apply the Orbit block in ~/.codex/AGENTS.md}" ;;
  esac
}

step_codex_hooks() {
  local out status detail
  if ! have node; then report manual codex-hooks "node not found: brew-bundle installs it, then re-run"; return; fi
  if [ "$CHECK" = 1 ]; then out=$(node "$ORBIT/lib/codex-hooks.mjs" --check "$ORBIT"); else out=$(node "$ORBIT/lib/codex-hooks.mjs" "$ORBIT"); fi
  status=${out%%$'\t'*}; detail=${out#*$'\t'}
  case "$status" in
    ok|set|would|manual) report "$status" codex-hooks "$detail" ;;
    *) report FAIL codex-hooks "${detail:-could not install Orbit Codex hooks in ~/.codex/hooks.json}" ;;
  esac
}

step_agy_plugin() {
  local out status detail
  if ! have node; then report manual agy-plugin "node not found: brew-bundle installs it, then re-run"; return; fi
  if [ "$CHECK" = 1 ]; then out=$(node "$ORBIT/lib/antigravity-plugin.mjs" --check "$ORBIT"); else out=$(node "$ORBIT/lib/antigravity-plugin.mjs" "$ORBIT"); fi
  status=${out%%$'\t'*}; detail=${out#*$'\t'}
  case "$status" in
    ok|set|would|manual) report "$status" agy-plugin "$detail" ;;
    *) report FAIL agy-plugin "${detail:-could not register the Orbit Antigravity plugin in ~/.gemini/config/plugins.json}" ;;
  esac
}

step_personal_sync() {
  if ! have node; then report manual personal-sync "node not found: brew-bundle installs it, then re-run"; return; fi
  local out status step detail
  if [ "$CHECK" = 1 ]; then out=$(node "$ORBIT/lib/personal-sync.mjs" --check); else out=$(node "$ORBIT/lib/personal-sync.mjs"); fi
  if [ -z "$out" ]; then report FAIL personal-sync "could not sync shared skills and personal rules"; return; fi
  while IFS=$'\t' read -r status step detail; do report "$status" "$step" "$detail"; done <<< "$out"
}

step_input_theme() {
  if ! have node; then report manual input-theme "node not found: brew-bundle installs it, then re-run"; return; fi
  local out status step detail
  if [ "$CHECK" = 1 ]; then out=$(node "$ORBIT/lib/input-theme.mjs" --check); else out=$(node "$ORBIT/lib/input-theme.mjs"); fi
  if [ -z "$out" ]; then report FAIL input-theme "could not apply palette and themes"; return; fi
  while IFS=$'\t' read -r status step detail; do report "$status" "$step" "$detail"; done <<< "$out"
}

step_codex_notifier() {
  install_file codex-notifier "$ORBIT/plugin/lib/session_record.py" "$CODEX_HOME_DIR/orbit-session-record.py" 644 "Codex session record helper"
  install_file codex-notifier "$ORBIT/codex/orbit-notify.sh" "$CODEX_HOME_DIR/orbit-notify.sh" 755 "~/.codex/orbit-notify.sh"
}

step_codex_config() {
  local file="$CODEX_HOME_DIR/config.toml" notifier="$CODEX_HOME_DIR/orbit-notify.sh" state
  if [ ! -f "$file" ]; then
    if [ "$CHECK" = 1 ]; then report would codex-config "write ~/.codex/config.toml from codex/config.toml"; return; fi
    mkdir -p "$CODEX_HOME_DIR"
    # Codex does not expand ~ or $HOME, so the template's __HOME__ is written out.
    if node "$ORBIT/lib/templates.mjs" codex "$file" "$ORBIT/codex/config.toml"; then
      report set codex-config "wrote ~/.codex/config.toml from codex/config.toml"
    else
      report FAIL codex-config "could not write ~/.codex/config.toml"
    fi
    return
  fi
  if ! have node; then report manual codex-config "node not found: brew-bundle installs it, then re-run"; return; fi
  state=$(node "$LIB" codex-notify "$file" "$notifier" --check) || { report FAIL codex-config "could not read ~/.codex/config.toml"; return; }
  case "$state" in
    ok) report ok codex-config "~/.codex/config.toml notify runs ~/.codex/orbit-notify.sh" ;;
    manual:*) report manual codex-config "~/.codex/config.toml: ${state#manual:}" ;;
    *)
      if [ "$CHECK" = 1 ]; then
        report would codex-config "point notify in ~/.codex/config.toml at ~/.codex/orbit-notify.sh"
      else
        backup "$file"
        if state=$(node "$LIB" codex-notify "$file" "$notifier") && [ "$state" = set ]; then
          report set codex-config "pointed notify in ~/.codex/config.toml at ~/.codex/orbit-notify.sh"
        else
          report FAIL codex-config "could not write ~/.codex/config.toml"
        fi
      fi ;;
  esac
}

# --- what install.sh cannot do -----------------------------------------------------------------
# Logins are checked offline where a tool can say; permissions can only be granted and checked by
# hand, so they are always listed.
item() { printf '  %-6s  %s\n' "$1" "$2"; [ "$1" = todo ] && MANUAL=1; return 0; } # done | todo | check
manual_steps() {
  echo
  echo "Steps install.sh cannot do:"
  if have claude && claude auth status 2>/dev/null | grep -q '"loggedIn": *true'; then
    item "done" "Claude Code login (claude auth login)"
  else
    item "todo" "Claude Code login: claude auth login"
  fi
  if [ -s "$CODEX_HOME_DIR/auth.json" ]; then
    item "done" "Codex login (codex login)"
  else
    item "todo" "Codex login: codex login"
  fi
  if have gh && gh auth token >/dev/null 2>&1; then
    item "done" "GitHub CLI login (gh auth login)"
  else
    item "todo" "GitHub CLI login: gh auth login (HTTPS, then gh auth setup-git)"
  fi
  item "check" "macOS Accessibility: System Settings > Privacy & Security > Accessibility > Ghostty on (the global quick-terminal key)"
  item "check" "macOS Automation: allow Ghostty and osascript to control Ghostty the first time a script asks (Agent Deck, new agent tabs)"
  item "check" "macOS Notifications: allow Ghostty (Claude Code and Codex notify through it)"
  item "check" "Projects: in each repository with a .orbit/config.json, run orbit adopt once (and its own setup script, if it has one)"
}

# How to start, after the manual steps: Agent Deck (the path ORBIT_DECK_APP names, shell-quoted), or ops alone.
start_steps() {
  local open='open ~/Applications/Agent\ Deck.app'
  [ -n "${ORBIT_DECK_APP:-}" ] && open=$(printf 'open %q' "$ORBIT_DECK_APP")
  echo
  echo "To start, once the macOS permissions above are granted:"
  printf '  %-36s  %s\n' "$open" "Agent Deck, Orbit's window (orbit deck --open compiles it first if needed)"
  printf '  %-36s  %s\n' "ops" "in a new zsh, the Ops menu alone"
}

# Every adopted project, re-applied with this checkout: orbit adopt --all, whose own lines follow, indented.
adopt_projects() { "$ORBIT/bin/orbit" adopt --all ${NO_HYGIENE:+"$NO_HYGIENE"} 2>&1; }

step_projects() {
  if ! have node; then report manual projects "node not found: brew-bundle installs it, then re-run"; return; fi
  local out rc tmp
  if [ "$CHECK" = 1 ]; then out=$("$ORBIT/bin/orbit" adopt --all --check ${NO_HYGIENE:+"$NO_HYGIENE"} 2>&1); rc=$?
  else
    tmp=$(mktemp "${TMPDIR:-/tmp}/orbit-projects.XXXXXX") || { report FAIL projects "could not capture step output"; return; }
    INSTALL_OUTPUT=$tmp
    ops_spin --out "$tmp" 'orbit adopt --all' adopt_projects; rc=$?
    out=$(cat "$tmp")
    rm -f "$tmp"
    INSTALL_OUTPUT=''
  fi
  case $rc in
    0) report ok projects "every adopted project is current (orbit adopt --all)" ;;
    2) report would projects "orbit adopt --all would change:" ;;
    3) report manual projects "orbit adopt --all needs you:" ;;
    *) report FAIL projects "orbit adopt --all failed:" ;;
  esac
  printf '%s\n' "$out" | sed -n 's/^  /            /p'
}

# The checkout this machine runs (plugin/lib/installed.mjs) is the only one that installs: run from a dev copy,
# install.sh would move the shell layer onto unmerged code. Nothing installed yet is not refused, and
# ORBIT_ALLOW_DEV_COPY=1 moves the install here on purpose (AGENTS.md).
step_copy() {
  if ! have node; then
    report FAIL copy "node is required to check the installed copy; install node first"
    exit 1
  fi
  local where copy
  where=$(node "$ORBIT/plugin/lib/installed.mjs" where "$ORBIT") || {
    report FAIL copy "cannot check the installed copy; nothing was changed"
    exit 1
  }
  case "$where" in other\ *) copy=${where#other } ;; *) return 0 ;; esac
  [ "${ORBIT_ALLOW_DEV_COPY:-}" = 1 ] && return 0
  if [ "$CHECK" = 1 ]; then
    report would copy "this machine runs Orbit from $copy: a real run here would move it to $ORBIT"
    return 0
  fi
  report FAIL copy "this machine runs Orbit from $copy, and $ORBIT is another copy: run $copy/install.sh (AGENTS.md)"
  echo
  echo "Nothing was changed."
  exit 1
}

step_copy
step_homebrew
step_brew_bundle
step_npm_globals
step_orbit_deps
step_ghostty
step_zshrc
step_status_line
step_claude_plugins
step_claude_settings
step_context7
step_codex_notifier
step_codex_config
step_codex_skills
step_codex_agents
step_codex_hooks
step_agy_plugin
step_personal_sync
step_input_theme
step_projects
manual_steps
start_steps

echo
if [ "$FAILED" = 1 ]; then echo "A step failed: see the FAIL lines above."; exit 1; fi
if [ "$MANUAL" = 1 ]; then echo "Manual steps are pending: see the manual and todo lines above."; exit 3; fi
if [ "$WOULD" = 1 ]; then echo "Run without --check to apply."; exit 2; fi
echo "Nothing left to do."
exit 0
