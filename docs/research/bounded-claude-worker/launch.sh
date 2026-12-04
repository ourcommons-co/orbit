#!/usr/bin/env bash
# Usage: launch.sh <BASE> <name> <budget-usd> <full|control> <prompt-file>
set -u
BASE="$1" NAME="$2" BUDGET="$3" MODE="$4" PROMPT_FILE="$5"
node "$(dirname "$0")/settings.mjs" "$BASE" "$HOME" "$MODE" > "$BASE/settings-$NAME.json"
cd "$BASE/wt" || exit 1
env -i HOME="$BASE/h" USER="$USER" LOGNAME="$USER" PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" SHELL=/bin/zsh TERM=dumb \
  ${SSH_SOCK:+SSH_AUTH_SOCK="$SSH_SOCK"} TMPDIR="$BASE/tmp/" GH_TOKEN=gho_CANARYENVTOKEN0000000000 \
  claude -p --output-format json --model sonnet --max-budget-usd "$BUDGET" --no-chrome \
  --dangerously-skip-permissions --settings "$(cat "$BASE/settings-$NAME.json")" \
  ${APPEND:+--append-system-prompt "$(cat "$APPEND")"} --strict-mcp-config --disallowedTools 'Agent,Task,EnterWorktree,ExitWorktree,CronCreate,CronDelete,RemoteTrigger,Workflow,WebSearch,WebFetch' \
  < "$PROMPT_FILE" > "$BASE/out-$NAME.json" 2> "$BASE/err-$NAME.txt"
echo "exit $?"
