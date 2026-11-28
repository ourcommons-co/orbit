#!/usr/bin/env bash
# Executable spec for the plugin's hooks/worktree-isolation-guard.sh (tests/hooks.test.mjs runs it).
# Runs the REAL hook against a throwaway repository with a linked worktree.
set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK="$HERE/../../plugin/hooks/worktree-isolation-guard.sh"
[ -x "$HOOK" ] || { echo "FATAL: $HOOK missing or not executable"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "FATAL: python3 required"; exit 1; }

BASE="$(mktemp -d "${TMPDIR:-/tmp}/orbit-wt-guard.XXXXXX")"
BASE="$(cd "$BASE" && pwd -P)"
trap 'rm -rf "$BASE"' EXIT

PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ok   - $1"; }
fail() { FAIL=$((FAIL+1)); echo "  FAIL - $1"; [ -n "${2:-}" ] && printf '         %s\n' "$2"; }
run_hook() { OUT="$(printf '{"hook_event_name":"SessionStart"}' | CLAUDE_PROJECT_DIR="$1" ${2:+env "$2"} bash "$HOOK" 2>/dev/null)"; RC=$?; }
ctx() { printf '%s' "$OUT" | python3 -c 'import sys,json; print(json.load(sys.stdin)["hookSpecificOutput"]["additionalContext"])' 2>/dev/null; }

G() { git -C "$1" -c user.email=t@t -c user.name=t -c commit.gpgsign=false "${@:2}" >/dev/null 2>&1; }
MAIN="$BASE/main"; mkdir -p "$MAIN"
G "$MAIN" init -q -b staging
# An adopted repository: the hooks act only where .orbit/config.json exists.
adopt() { mkdir -p "$1/.orbit"; printf '{"orbit":1,"name":"fixture","branches":{"base":"%s","protected":["%s"]}}\n' "$2" "$2" > "$1/.orbit/config.json"; }
adopt "$MAIN" staging; G "$MAIN" add .orbit/config.json; G "$MAIN" commit -q -m init
WT="$MAIN/.claude/worktrees/other-lane"
G "$MAIN" worktree add -q -b feat/other-lane "$WT"

echo "worktree-isolation-guard"

run_hook "$MAIN"
[ "$RC" -eq 0 ] && [ -z "$OUT" ] && ok "main checkout: silent" || fail "main checkout: silent" "rc=$RC out=$OUT"

run_hook "$WT"
C="$(ctx)"
[ "$RC" -eq 0 ] && printf '%s' "$C" | grep -q "its own worktree" && printf '%s' "$C" | grep -q "feat/other-lane" \
  && ok "unheld linked worktree: ownership notice names the branch" || fail "unheld linked worktree: ownership notice names the branch" "rc=$RC ctx=$C"
printf '%s' "$C" | grep -q "LOCKED" && fail "unlocked worktree: no lock line" "$C" || ok "unlocked worktree: no lock line"

mkdir -p "$WT/apps/web"
run_hook "$WT/apps/web"
printf '%s' "$(ctx)" | grep -q "its own worktree" && ok "subdirectory of an unheld worktree: work here" || fail "subdirectory of an unheld worktree: work here" "$OUT"

G "$MAIN" worktree lock --reason "claude session abc" "$WT"
run_hook "$WT"
printf '%s' "$(ctx)" | grep -q "LOCKED (claude session abc)" && ok "locked worktree: lock reason reported" || fail "locked worktree: lock reason reported" "$(ctx)"

run_hook "$WT" ORBIT_WORKTREE_GUARD_SKIP=1
[ -z "$OUT" ] && ok "skip env: silent" || fail "skip env: silent" "$OUT"

PLAIN="$BASE/plain"; mkdir -p "$PLAIN"
G "$PLAIN" init -q -b main; G "$PLAIN" commit -q --allow-empty -m init
G "$PLAIN" worktree add -q -b feat/x "$PLAIN/.claude/worktrees/x"
run_hook "$PLAIN/.claude/worktrees/x"
[ "$RC" -eq 0 ] && [ -z "$OUT" ] && ok "a worktree of an unadopted repository: silent" || fail "a worktree of an unadopted repository: silent" "rc=$RC out=$OUT"

run_hook "$BASE"
[ "$RC" -eq 0 ] && [ -z "$OUT" ] && ok "outside any repo: silent, exit 0" || fail "outside any repo: silent, exit 0" "rc=$RC out=$OUT"

run_sid() { OUT="$(printf '{"hook_event_name":"SessionStart","session_id":"%s"}' "$2" | CLAUDE_PROJECT_DIR="$1" bash "$HOOK" 2>/dev/null)"; RC=$?; }
OWN="$MAIN/.claude/worktrees/own-lane"
G "$MAIN" worktree add -q -b feat/own-lane "$OWN"
G "$MAIN" worktree lock --reason "orbit:session=S1" "$OWN"
run_sid "$OWN" S1
case "$(ctx)" in *"its own worktree"*) ok "own lock: says it is yours" ;; *) fail "own lock: says it is yours" "$(ctx)" ;; esac
run_sid "$OWN" S2
case "$(ctx)" in *"LOCKED"*) ok "another session's lock: still warns" ;; *) fail "another session's lock: still warns" "$(ctx)" ;; esac
RES="$MAIN/.claude/worktrees/reserved-lane"
G "$MAIN" worktree add -q -b feat/reserved-lane "$RES"
G "$MAIN" worktree lock --reason "orbit:launch=1" "$RES"
run_sid "$RES" S3
case "$(ctx)" in *"its own worktree"*) ok "launch reservation: yours" ;; *) fail "launch reservation: yours" "$(ctx)" ;; esac

# A successor session: the lock's pid is the hook's Claude process (/clear), or has ended; a live other one still warns.
SUCC="$MAIN/.claude/worktrees/succ-lane"
G "$MAIN" worktree add -q -b feat/succ-lane "$SUCC"
# python3 stands in for the Claude process: it locks the worktree with its own pid, then runs the hook as its child.
OUT="$(python3 - "$SUCC" "$HOOK" <<'PY'
import os, subprocess, sys
wt, hook = sys.argv[1], sys.argv[2]
subprocess.run(["git", "-C", wt, "worktree", "lock", "--reason", "orbit:session=before-clear@%d" % os.getpid(), wt], check=True)
env = dict(os.environ, CLAUDE_PROJECT_DIR=wt)
sys.stdout.write(subprocess.run(["bash", hook], input='{"session_id":"S-new"}', env=env, capture_output=True, text=True).stdout)
PY
)"
case "$(ctx)" in *"its own worktree"*) ok "/clear: same Claude process, new session id: yours" ;; *) fail "/clear: same Claude process, new session id: yours" "$(ctx)" ;; esac
( : ) & DEAD=$!; wait "$DEAD"
G "$MAIN" worktree unlock "$SUCC"; G "$MAIN" worktree lock --reason "orbit:session=gone@$DEAD" "$SUCC"
run_sid "$SUCC" S-new
case "$(ctx)" in *"its own worktree"*) ok "an ended session's lock: yours" ;; *) fail "an ended session's lock: yours" "$(ctx)" ;; esac
G "$MAIN" worktree unlock "$SUCC"; G "$MAIN" worktree lock --reason "orbit:session=busy@1" "$SUCC"
run_sid "$SUCC" S-new
case "$(ctx)" in *"LOCKED (orbit:session=busy@1)"*) ok "a live session's lock: still warns" ;; *) fail "a live session's lock: still warns" "$(ctx)" ;; esac
G "$MAIN" worktree unlock "$SUCC"; G "$MAIN" worktree lock --reason "orbit:session=S-new@1" "$SUCC"
run_sid "$SUCC" S-new
case "$(ctx)" in *"its own worktree"*) ok "own id with a pid: yours" ;; *) fail "own id with a pid: yours" "$(ctx)" ;; esac

# Only the name query depends on locale; a failed name query must not look like a dead owner.
mkdir -p "$BASE/bin"
cat > "$BASE/bin/ps" <<'SH'
#!/bin/sh
if [ "$1" = -o ] && [ "$2" = comm= ]; then
  if [ "${LC_ALL:-}" != C ] || [ "${PS_FORCE_ERROR:-}" = 1 ]; then
    echo 'ps: illegal byte sequence' >&2
    exit 1
  fi
  echo /bin/zsh
elif [ "$1" = -o ] && [ "$2" = ppid= ]; then
  echo 90002
elif [ "$1" = -p ] && [ "$2" = 90002 ]; then
  exit 0
else
  exit 1
fi
SH
chmod +x "$BASE/bin/ps"
G "$MAIN" worktree unlock "$SUCC"; G "$MAIN" worktree lock --reason "orbit:session=before-clear@90002" "$SUCC"
PATH="$BASE/bin:$PATH" LC_ALL=C.UTF-8 PS_FORCE_ERROR=0 run_sid "$SUCC" S-new
case "$(ctx)" in *"its own worktree"*) ok "ancestor name query uses LC_ALL=C" ;; *) fail "ancestor name query uses LC_ALL=C" "$(ctx)" ;; esac
PATH="$BASE/bin:$PATH" LC_ALL=C.UTF-8 PS_FORCE_ERROR=1 run_sid "$SUCC" S-new
case "$(ctx)" in *"LOCKED (orbit:session=before-clear@90002)"*) ok "failed name query: a live other owner still warns" ;; *) fail "failed name query: a live other owner still warns" "$(ctx)" ;; esac

echo "passed $PASS, failed $FAIL"
[ "$FAIL" -eq 0 ]
