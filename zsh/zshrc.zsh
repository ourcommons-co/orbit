# Orbit's zsh lines: install.sh copies this file between its markers in ~/.zshrc, with __ORBIT__ as the
# Orbit checkout. Change them in the Orbit repo (zsh/zshrc.zsh) and re-run install.sh, not in ~/.zshrc.
setopt INTERACTIVE_COMMENTS
[ -x /opt/homebrew/bin/brew ] && eval "$(/opt/homebrew/bin/brew shellenv)"
export ORBIT_HOME="__ORBIT__"
export PATH="$ORBIT_HOME/bin:/opt/homebrew/opt/libpq/bin:$HOME/.local/bin:$PATH"
# The Ops layer (ops, wt, task, the claude/codex guard): it finds each project from its .orbit/config.json.
[[ -f $ORBIT_HOME/ops/agents.zsh ]] && source "$ORBIT_HOME/ops/agents.zsh"
