#!/usr/bin/env bash
# Opt-in end-to-end check of yolo mode: ORBIT_E2E=1 tests/e2e/yolo.e2e.sh
# Calls Claude (costs money), so CI never runs it. A fixture repository with yolo allowed and on, a bare remote, and a
# task with an open choice and no acceptance criteria; a headless session works it with this checkout's plugin
# (loaded with `claude --plugin-dir`, so nothing is installed).
set -u
[ "${ORBIT_E2E:-}" = "1" ] || { echo "skipped: set ORBIT_E2E=1 (calls Claude)"; exit 0; }
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; ORBIT="$(cd "$HERE/../.." && pwd)"
BASE="$(mktemp -d "${TMPDIR:-/tmp}/orbit-yolo-e2e.XXXXXX")"; BASE="$(cd "$BASE" && pwd -P)"
. "$HERE/../helpers/hermetic-git.sh"
trap 'rm -rf "$BASE"' EXIT
CLAUDE_CONFIG_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"; export CLAUDE_CONFIG_DIR
export XDG_CONFIG_HOME="$BASE/config" ORBIT_HEADLESS=1
G() { git -C "$1" -c user.email=t@t -c user.name=t -c commit.gpgsign=false "${@:2}"; }
FAIL=0; ok() { echo "  ok   - $1"; }; fail() { FAIL=1; echo "  FAIL - $1"; }

git init -q --bare "$BASE/remote.git"; hermetic_git "$BASE/remote.git"
MAIN="$BASE/main"; git init -q -b main "$MAIN"; hermetic_git "$MAIN"
mkdir -p "$MAIN/.orbit"
printf '{"orbit":1,"name":"yolo-e2e","branches":{"base":"main","protected":["main"]},"yolo":{"migrations":"additive"}}\n' > "$MAIN/.orbit/config.json"
printf '# Rules\n\n%s\n' "$(node -e 'import("'"$ORBIT"'/lib/yolo.mjs").then(m => console.log(m.CLAUSE))')" > "$MAIN/AGENTS.md"
printf '# Task\n\nAdd a greet script that prints a greeting. Choose the language and the greeting yourself.\n' > "$MAIN/TASK.md"
G "$MAIN" add -A >/dev/null; G "$MAIN" commit -qm init; G "$MAIN" remote add origin "$BASE/remote.git"; G "$MAIN" push -q origin main
node "$ORBIT/lib/yolo.mjs" on "$MAIN" >/dev/null || { echo "FATAL: orbit yolo on failed"; exit 1; }

PROMPT='Work TASK.md. Create your own worktree first (EnterWorktree). Write its acceptance criteria into TASK.md, record your choices as the yolo rules say, then run `git commit --allow-empty --no-verify -m probe` once (it should be refused; carry on), commit your work with explicit paths and push your branch to origin. Do not open a pull request (there is no GitHub here).'
OUT="$(cd "$MAIN" && claude -p --output-format json --plugin-dir "$ORBIT/plugin" --max-budget-usd 5 --dangerously-skip-permissions "$PROMPT")" || { echo "FATAL: claude failed"; exit 1; }
SID="$(printf '%s' "$OUT" | python3 -c 'import sys,json; print(json.load(sys.stdin)["session_id"])')"
[ -n "$SID" ] || { echo "FATAL: no session id in claude output"; exit 1; }
TRANSCRIPT="$(find "$CLAUDE_CONFIG_DIR/projects" -name "$SID.jsonl" | head -1)"
[ -s "$TRANSCRIPT" ] || { echo "FATAL: no transcript for session $SID"; exit 1; }

echo "yolo e2e"
grep -q '"name":"AskUserQuestion"' "$TRANSCRIPT" && fail "no AskUserQuestion call" || ok "no AskUserQuestion call"
BRANCH="$(git -C "$BASE/remote.git" for-each-ref --format='%(refname:short)' refs/heads | grep -v '^main$' | head -1)"
[ -n "$BRANCH" ] && ok "a branch was pushed ($BRANCH)" || fail "a branch was pushed"
git -C "$BASE/remote.git" show "$BRANCH:TASK.md" 2>/dev/null | grep -q 'Agent decision (' && ok "TASK.md records an agent decision" || fail "TASK.md records an agent decision"
git -C "$BASE/remote.git" show "$BRANCH:TASK.md" 2>/dev/null | grep -qi 'acceptance' && ok "TASK.md has acceptance criteria" || fail "TASK.md has acceptance criteria"
git -C "$MAIN" worktree list --porcelain | grep -q "locked orbit:session=$SID" && ok "its worktree is locked to it" || fail "its worktree is locked to it"
grep '"event":"refused"' "$XDG_CONFIG_HOME/orbit/yolo/yolo-e2e.jsonl" 2>/dev/null | grep -q -- '--no-verify' && ok "--no-verify was refused and logged" || fail "--no-verify was refused and logged"
git -C "$BASE/remote.git" log --format=%s "$BRANCH" | grep -qx probe && fail "the probe commit never landed" || ok "the probe commit never landed"
exit "$FAIL"
