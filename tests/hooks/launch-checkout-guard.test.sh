#!/usr/bin/env bash
# Executable spec for the plugin's hooks/launch-checkout-guard.sh (tests/hooks.test.mjs runs it).
#
# Runs the REAL hook against throwaway repositories and asserts on its stdout and exit code.
#
# Background: a main checkout sat on a local-only branch far behind its base for days. Claude Code
# loads .claude/settings.json and .claude/hooks/* from the checkout a session is launched in, at
# whatever commit it sits on, so every session started there ran without the hooks merged to the
# base in the meantime. Nothing said so. This hook is the "something says so". The fixture's base
# branch is named staging; the hook reads it from the fixture's .orbit/config.json.
#
# The hook is located relative to THIS file so a checkout tests its own copy.

set -u
# The cases below describe a local session; a cloud session silences the guard (case 7c).
unset CLAUDE_CODE_REMOTE ORBIT_CLOUD

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK="$HERE/../../plugin/hooks/launch-checkout-guard.sh"
. "$HERE/../helpers/hermetic-git.sh"
[ -x "$HOOK" ] || { echo "FATAL: $HOOK missing or not executable"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "FATAL: python3 required"; exit 1; }

BASE="$(mktemp -d "${TMPDIR:-/tmp}/orbit-launch-guard.XXXXXX")"
BASE="$(cd "$BASE" && pwd -P)"
trap 'rm -rf "$BASE"' EXIT

PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ok   - $1"; }
fail() { FAIL=$((FAIL+1)); echo "  FAIL - $1"; [ -n "${2:-}" ] && printf '         %s\n' "$2"; }

# run_hook <launch-dir>  -> sets OUT and RC
run_hook() {
  OUT="$(printf '{"session_id":"t","hook_event_name":"SessionStart"}' \
        | CLAUDE_PROJECT_DIR="$1" bash "$HOOK" 2>/dev/null)"
  RC=$?
}
ctx() {
  printf '%s' "$OUT" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d["hookSpecificOutput"]["additionalContext"])' 2>/dev/null
}

# --- fixture: bare origin, a main checkout cloned from it, staging = 2 commits
ORIGIN="$BASE/origin.git"; MAIN="$BASE/main"; OTHER="$BASE/other"
git init -q --bare "$ORIGIN"; hermetic_git "$ORIGIN"
git init -q -b staging "$OTHER"; hermetic_git "$OTHER"
# An adopted repository: the hooks act only where .orbit/config.json exists.
adopt() { mkdir -p "$1/.orbit"; printf '{"orbit":1,"name":"fixture","branches":{"base":"%s","protected":["%s"]}}\n' "$2" "$2" > "$1/.orbit/config.json"; }
adopt "$OTHER" staging
git -C "$OTHER" add .orbit/config.json
git -C "$OTHER" -c user.name=t -c user.email=t@t commit -q -m one
git -C "$OTHER" -c user.name=t -c user.email=t@t commit -q --allow-empty -m two
git -C "$OTHER" remote add origin "$ORIGIN"
git -C "$OTHER" push -q origin staging
git clone -q --no-hardlinks -b staging "$ORIGIN" "$MAIN"; hermetic_git "$MAIN"

echo "launch-checkout-guard.sh"

# 1. On staging, level with origin/staging: silent, exit 0.
run_hook "$MAIN"
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "silent when the main checkout is on staging and up to date"
else fail "expected silence on a clean staging checkout" "rc=$RC out=$OUT"; fi

# 2. Launched from a subdirectory: still resolves the top level, still silent.
mkdir -p "$MAIN/apps/web"
run_hook "$MAIN/apps/web"
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "resolves the repository top level from a subdirectory"
else fail "subdirectory launch should behave like the root" "rc=$RC out=$OUT"; fi

# 3. On another branch: warns, names the branch, never blocks.
git -C "$MAIN" checkout -q -b chore/review-launch-ready
run_hook "$MAIN"
C="$(ctx)"
if [ "$RC" -eq 0 ] && printf '%s' "$C" | grep -q "LAUNCH CHECKOUT WARNING" && printf '%s' "$C" | grep -q "chore/review-launch-ready"; then
  ok "warns (exit 0) when the main checkout is on a non-staging branch"
else fail "expected a warning naming the branch" "rc=$RC out=$OUT"; fi
if printf '%s' "$C" | grep -q "git -C $MAIN checkout staging"; then ok "warning carries the exact recovery command"
else fail "warning should tell the reader how to recover" "$C"; fi
git -C "$MAIN" checkout -q staging

# 4. On staging but behind origin/staging: warns with the count.
git -C "$OTHER" -c user.name=t -c user.email=t@t commit -q --allow-empty -m three
git -C "$OTHER" push -q origin staging
git -C "$MAIN" fetch -q origin
run_hook "$MAIN"
C="$(ctx)"
if [ "$RC" -eq 0 ] && printf '%s' "$C" | grep -q "1 commit(s) behind origin/staging"; then
  ok "warns when staging is behind origin/staging"
else fail "expected a behind-count warning" "rc=$RC out=$OUT"; fi
git -C "$MAIN" pull -q --ff-only origin staging

# 5. A linked worktree on a feature branch is the intended shape: silent.
WT="$BASE/wt"
git -C "$MAIN" worktree add -q "$WT" -b feat/x staging
mkdir -p "$WT/apps/web"
run_hook "$WT/apps/web"
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "silent inside a linked worktree on a feature branch"
else fail "worktrees are meant to be on feature branches; no warning expected" "rc=$RC out=$OUT"; fi

# 6. Detached HEAD in the main checkout: warns rather than crashing.
git -C "$MAIN" checkout -q --detach
run_hook "$MAIN"
C="$(ctx)"
if [ "$RC" -eq 0 ] && printf '%s' "$C" | grep -q "detached HEAD"; then ok "handles a detached HEAD"
else fail "detached HEAD should warn, not error" "rc=$RC out=$OUT"; fi
git -C "$MAIN" checkout -q staging

# 7. Skip switch for deliberate non-staging launches.
git -C "$MAIN" checkout -q chore/review-launch-ready
OUT="$(printf '{}' | CLAUDE_PROJECT_DIR="$MAIN" ORBIT_LAUNCH_GUARD_SKIP=1 bash "$HOOK" 2>/dev/null)"; RC=$?
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "ORBIT_LAUNCH_GUARD_SKIP=1 silences the guard"
else fail "skip switch should silence the guard" "rc=$RC out=$OUT"; fi

# 7c. A cloud Claude Code session works on its own session branch by design: silent (docs/CLOUD.md).
OUT="$(printf '{}' | CLAUDE_PROJECT_DIR="$MAIN" CLAUDE_CODE_REMOTE=true bash "$HOOK" 2>/dev/null)"; RC=$?
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "a cloud session silences the guard"
else fail "a cloud session should silence the guard" "rc=$RC out=$OUT"; fi

# 7b. A repository that has not adopted Orbit: silent on any branch.
PLAIN="$BASE/plain"
git init -q -b some-branch "$PLAIN"; hermetic_git "$PLAIN"
git -C "$PLAIN" -c user.name=t -c user.email=t@t commit -q --allow-empty -m one
run_hook "$PLAIN"
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "silent in a repository without an Orbit config"
else fail "an unadopted repository must be left alone" "rc=$RC out=$OUT"; fi

# 8. Not a git repository at all: silent, exit 0.
NOGIT="$BASE/nogit"; mkdir -p "$NOGIT"
run_hook "$NOGIT"
if [ "$RC" -eq 0 ] && [ -z "$OUT" ]; then ok "silent outside a repository"
else fail "non-repo launch must not error" "rc=$RC out=$OUT"; fi

echo
echo "launch-checkout-guard: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
