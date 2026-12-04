# backlog.zsh: Ops → BACKLOG, the backlog in six lenses (docs/OPS-MENU.md, "BACKLOG").
# Sourced by agents.zsh. It replaced DISPATCH, one flat list of every actionable row: _task_select is now this
# view, so the Ops BACKLOG row, the task command and the ⌘3 picker's "new worktree from a backlog task" row all
# open it on Ready to dispatch through _task_pick, which keeps the dispatch itself unchanged.
#
# The ledger rows draw first (backlog_view.mjs rows: four read-only backlog.sh queries side by side); the live
# facts (_backlog_live: which agent holds which worktree, which worktree or branch carries which task, the
# stranded tasks) fill in the in-flight tags afterwards, through the view's tick. Everything the view writes
# goes to a cache folder under $TMPDIR, outside the repository, removed when the pick is done.

# _backlog_live <cache>: the live half, for backlog_view.mjs live: one WT record per worktree with the task ids
# _wt_tasks finds there (the mapping wt clean uses), one BR record per local branch, then agent_holds.mjs's
# AGENT and HOLD records (_agent_holds). backlog_view.mjs adds the stranded tasks and, for each worktree that holds
# a task, that task's criterion marks (the backlog CLI's list --json run in the worktree: progress the agent
# committed on its branch, pushed or not), and writes <cache>/live.json.
# The same raw records feed REFRESH; keep task mapping and agent liveness in this one gather.
_backlog_live_records() {
  setopt localoptions pipefail
  local main=$ORBIT_MAIN jobs worktrees branches w b shared rc kind ids enc proj jids jobline line
  jobs=$(_agent_jobs) || return
  local -a freshness holdmode f
  [[ $1 == --observed ]] && holdmode=(--observed)
  [[ $1 == --observed ]] || freshness=(--fresh)
  rc=3
  if [[ ${ORBIT_BACKLOG_BUILTIN-1} == 1 ]]; then
    shared=$(node "$OPS_DIR/backlog_state.mjs" associations --repo "$main" "${freshness[@]}")
    rc=$?
  fi
  if (( rc == 0 )); then
    # Split each record on every tab. A detached worktree's branch field is empty, and a tab-IFS read folds the two
    # tabs around an empty field into one: the task ids then land in the branch field and their holds are lost.
    while IFS= read -r line; do
      f=("${(@ps:\t:)line}"); kind=$f[1] w=$f[2] b=$f[3] ids=$f[4]
      if [[ $kind == WT ]]; then
        enc=${w//[^A-Za-z0-9]/-}
        while IFS= read -r jobline; do
          f=("${(@ps:\t:)jobline}"); proj=$f[1] jids=$f[2]
          [[ $proj == "$enc" ]] && ids+=" $jids"
        done <<< "$jobs"
        print -r -- "WT"$'\t'"$w"$'\t'"$b"$'\t'"$ids"
      else print -r -- "$kind"$'\t'"$w"; fi
    done <<< "$shared"
    _agent_holds "${holdmode[@]}"
    return $?
  fi
  (( rc == 3 )) || return $rc
  worktrees=$(git -C "$main" worktree list --porcelain) || return
  branches=$(git -C "$main" for-each-ref --format='BR%09%(refname:short)' refs/heads) || return
  # Every worktree with a checkout, one "path<TAB>branch" line each: a detached HEAD (mid-rebase, mid-bisect) has
  # no branch line and is emitted with an empty branch, since its tasks are held all the same. Only a bare entry
  # is left out.
  print -r -- "$worktrees" | awk '
        function emit() { if (w != "" && !bare) print w "\t" b; w = ""; b = ""; bare = 0 }
        /^worktree /{emit(); w=substr($0,10)} /^branch refs\/heads\//{b=substr($0,19)} /^bare$/{bare=1} END{emit()}' |
      while IFS= read -r line; do
        f=("${(@ps:\t:)line}"); w=$f[1] b=$f[2]
        [[ -d $w && $w != "$main" ]] || continue
        ids=$(_wt_tasks "$w" "$b" "$jobs") || {
          rc=$?
          [[ -d $w ]] || continue
          exit $rc   # this loop is a pipeline job; fail the gather before its later prints
        }
        [[ -d $w ]] || continue
        print -r -- "WT"$'\t'"$w"$'\t'"$b"$'\t'"$ids"
      done || return $?
  print -r -- "$branches"
  _agent_holds "${holdmode[@]}"
}

_backlog_live() {   # _backlog_live <cache> [--no-stranded]
  setopt localoptions pipefail
  local records errors rc=0
  records=$(mktemp "$1/.records.XXXXXX") || return 1
  errors=$(mktemp "$1/.errors.XXXXXX") || { rm -f "$records"; return 1; }
  # Do not turn a partial/failed collection into a fresh empty live snapshot.
  # The menu serializes its gathers; interactive BACKLOG can also refresh on ctrl-r.
  local mode=--observed
  [[ " ${*:2} " == *" --fresh-holds "* ]] && mode=--fresh
  { _backlog_live_records "$mode" > "$records" || rc=1; } 2> "$errors"
  (( rc == 0 )) && { node "$OPS_DIR/backlog_view.mjs" live --repo "$ORBIT_MAIN" --cache "$1" "${(@)@[2,-1]:#--fresh-holds}" < "$records" || rc=$?; } 2>> "$errors"
  # live.error says why this scan failed, for the guard's refusal; each scan replaces it, empty or not
  if (( rc == 0 )); then mv -f "$records" "$1/records"; rm -f "$errors" "$1/live.error"
  else rm -f "$records" "$1/live.json"; mv -f "$errors" "$1/live.error"; fi
  return $rc
}

# Own the child so closing the picker also stops a healthy subscription. Only a failed exit publishes an
# unavailable marker; stderr remains in the cache, never on fzf's terminal descriptors.
_backlog_subscribe() {
  [[ ${ORBIT_BACKLOG_BUILTIN-1} == 1 ]] || return 0
  local c=$1 main=$2 worker rc gen=0
  # An absent setting keeps subscriptions enabled; only an explicit false opts out.
  [[ $(node "$ORBIT_HOME/plugin/lib/config.mjs" get backlog.liveIndex.enabled "$main" 2>/dev/null) == false ]] && return 0
  trap 'kill $worker 2>/dev/null; wait $worker 2>/dev/null; exit 0' TERM INT
  node "$OPS_DIR/backlog_view.mjs" subscribe --repo "$main" --cache "$c" > /dev/null 2> "$c/subscriber.stderr" </dev/null &
  worker=$!
  wait $worker; rc=$?
  (( rc == 0 )) && return 0
  [[ -s $c/subscriber.stderr ]] || print -r -- "exited with status $rc" > "$c/subscriber.stderr"
  mv -f "$c/subscriber.stderr" "$c/subscriber.error"
  node "$OPS_DIR/backlog_view.mjs" rows --repo "$main" --cache "$c" >/dev/null 2>&1 </dev/null || return
  [[ -r $c/gen ]] && gen=$(<"$c/gen")
  [[ $gen == <-> ]] || gen=0
  print -r -- $(( gen + 1 )) > "$c/.subscriber.gen" && mv -f "$c/.subscriber.gen" "$c/gen"
}

# _task_select [cache] [lens]: the BACKLOG view; prints "id<TAB>title" for the row dispatched from its full view.
# enter opens the row's full view (_backlog_open), where d dispatches it and esc or ← comes back to the list on
# the same lens and row; tab and shift-tab step through the lenses (ready to dispatch, for me, in flight,
# blocked, blocker map, all open) and a click on a lens name in the lens bar goes to it (ops_view.sh lens-at, the
# same transform), ctrl-r re-reads the ledger and rescans the agents, ctrl-u opens /unblock
# (_backlog_unblock), and the preview is backlog_view.mjs preview, at the preview pane's width. Given no cache, it
# makes and removes its own. In Ready to dispatch only, rows can be marked: tab marks (and moves on; shift-tab still
# steps lenses), ctrl-a marks all, a click marks the clicked row, the footer counts the marks, and ctrl-d with marks
# opens one review and dispatches what starts now (_backlog_dispatch_marked). A chord, not d: typed letters filter. Without
# marks, or in another lens, ctrl-d and ctrl-a do what they did.
# It syncs the main checkout before it draws (_main_sync), so the rows are the ledger as
# origin/$ORBIT_BASE holds it whichever agent the pick goes to. One it cannot sync still opens, for inspection: the
# reason goes to <cache>/stale, which the header shows and _task_pick refuses to dispatch from.
# A lens key is a transform: each draw (backlog_view.mjs rows, and the live scan) writes every lens's rows and
# header (rows.<lens>, header.<lens>) and every row's preview (preview.<id>, map.<id>) beside the lens on screen,
# so tab, shift-tab and the preview are ops_view.sh lens and task: sh over those files, no node per key (the
# interaction budgets in docs/OPS-MENU.md; tests/ops-latency.test.mjs), each falling back to backlog_view.mjs when
# the file it wants is not drawn (a resize before the next draw, a row with no detail). The actions show the header
# first (a reload chained before transform-header raced it). No --track: a lens switch drops the row the cursor
# was on, and while fzf hunts for a tracked row it never shows a header change.
_task_select() {
  local -x FORCE_COLOR=${FORCE_COLOR-1}   # rows and previews feed fzf through pipes/cache files
  local -x ORBIT_LINKS=${_ops_pane_links:-0}
  local c=$1 lens=${2:-${OPS_BACKLOG_LENS:-ready}} main=$ORBIT_MAIN own='' rows src="source ${(q)OPS_DIR}/agents.zsh" view="sh ${(q)OPS_DIR}/ops_view.sh"
  [[ -n $c ]] || { c=$(mktemp -d "${TMPDIR:-/tmp}/ops-backlog.XXXXXX") || return 1; own=1; }
  print -r -- "$lens" > "$c/lens"
  rm -f "$c/subscriber.error" "$c/subscriber.stderr"
  rm -f "$c/stale"; _main_sync >&2 || print -r -- "$REPLY" > "$c/stale"
  ( _backlog_live "$c" >/dev/null 2>&1 & )   # the in-flight tags: the tick reloads once it lands
  rm -f "$c/pick"
  rows="node ${(q)OPS_DIR}/backlog_view.mjs rows --repo ${(q)main} --cache ${(q)c}"
  eval "$rows --cols ${COLUMNS:-0}" > /dev/null || { [[ -n $own ]] && rm -rf "$c"; return 1; }   # first draw: the ledger alone
  local subscriber
  ( _backlog_subscribe "$c" "$main" ) &
  subscriber=$!
  # enter opens the full view; only its d writes <cache>/pick, and then the list closes with that row
  cat "$c/rows" | ops_fzf --title backlog --prompt task --mode multi --size wide --header="$(<"$c/header")" \
      --keys="$(node "$OPS_DIR/help_view.mjs" backlog-keys)" \
      --preview="$view task ${(q)c} {1} \$FZF_PREVIEW_COLUMNS || node ${(q)OPS_DIR}/backlog_view.mjs preview {1} --repo ${(q)main} --cache ${(q)c} --width \$FZF_PREVIEW_COLUMNS" -- \
      --delimiter=$'\t' --with-nth=3.. --no-sort --query="${OPS_BACKLOG_QUERY:-}" \
      --bind="enter:execute($src; _backlog_open ${(q)c} {1} {2})+transform([ -s ${(q)c}/pick ] && echo accept || :)" \
      --bind="tab:transform:[ \"\$(cat ${(q)c}/lens)\" = ready ] && echo toggle+down || $view lens ${(q)c} next || $rows --lens next --actions" \
      --bind="ctrl-a:transform:[ \"\$(cat ${(q)c}/lens)\" = ready ] && echo select-all || echo beginning-of-line" \
      --bind="left-click:transform:[ \"\$(cat ${(q)c}/lens)\" = ready ] && echo toggle || :" \
      --bind="ctrl-d:transform:[ \"\$(cat ${(q)c}/lens)\" = ready ] && [ \"\$FZF_SELECT_COUNT\" -gt 0 ] && echo \"execute($src; _backlog_dispatch_marked ${(q)c} {+1})+clear-selection\" || echo delete-char/eof" \
      --bind="multi:transform-footer:[ \"\$FZF_SELECT_COUNT\" -gt 0 ] && echo \"\$FZF_SELECT_COUNT marked · ctrl-d dispatches \$FZF_SELECT_COUNT · tab marks · ctrl-a all\" || :" \
      --bind="shift-tab:transform:$view lens ${(q)c} prev || $rows --lens prev --actions" \
      --bind="click-header:transform:$view lens-at ${(q)c} \"\$FZF_CLICK_HEADER_LINE\" \"\$FZF_CLICK_HEADER_WORD\" \"\$FZF_CLICK_HEADER_COLUMN\"" \
      --bind="resize:transform:$rows --actions" \
      --bind="ctrl-r:execute-silent($src; _backlog_live ${(q)c} >/dev/null 2>&1 &!)+transform($rows --refresh --actions)" \
      --bind="ctrl-y:transform:node ${(q)OPS_DIR}/copy.mjs --fzf value {1} {1}" \
      --bind="ctrl-o:execute($src; _backlog_resume ${(q)c} {1})" \
      --bind="ctrl-f:execute($src; _backlog_resume ${(q)c} {1} --fresh)" \
      --bind="ctrl-u:execute($src; _backlog_unblock)" \
      --bind="?:execute($src; _ops_help BACKLOG)" \
      --bind="every(1):bg-transform:sh ${(q)OPS_DIR}/ops_view.sh regen ${(q)c}" > /dev/null
  local rc=$?
  [[ -n $subscriber ]] && { kill $subscriber 2>/dev/null; wait $subscriber 2>/dev/null; }
  [[ -s $c/pick ]] && cat "$c/pick"
  [[ -n $own ]] && rm -rf "$c"
  (( rc == 2 )) && return 2   # fzf itself failed; esc (130) and no match (1) are an empty pick, as before
  return 0
}

# _backlog_open <cache> <id> <title>: enter on a BACKLOG row, the task's full view: its whole summary and every
# criterion with its check, wrapped to the terminal's width, scrollable. d dispatches it: "id<TAB>title" goes to
# <cache>/pick, which ends the list with that row for _task_pick (the guard and the agent choice, as before);
# o opens the cached task file in the system viewer without dispatching; esc or ← goes back to the list.
_backlog_open() {
  local c=$1 id=$2 title=$3 width
  rm -f "$c/pick"
  [[ -n $id ]] || return 0
  width=$(( ${FZF_COLUMNS:-${COLUMNS:-80}} - 6 ))   # the border, the pointer and the gutter
  # Node restores its startup termios on exit. Neither of the streaming producer's
  # input/error descriptors may own the terminal while fzf switches it to raw mode.
  # Relay errors through a pipe so they remain visible without sharing that ownership.
  { node "$OPS_DIR/backlog_view.mjs" full "$id" --repo "$ORBIT_MAIN" --cache "$c" --width "$width" </dev/null 2> >(cat >&2) |
    ops_fzf --mode view --title "$id" --keys='d dispatch,o open file,esc back' -- --no-sort --bind=d:accept --bind=left:abort \
      --bind="o:transform-header:node ${(q)OPS_DIR}/open_file.mjs --bar --cache ${(q)c} --id ${(q)id}"; } > /dev/null &&
    print -r -- "$id"$'\t'"$title" > "$c/pick"
  return 0
}

# Lane rows use the existing guarded WORKTREES chooser; stranded rows retain their branch chooser.
_backlog_resume() {
  local c=$1 id=$2 fresh=$3 target action=resume
  target=$(node "$OPS_DIR/backlog_view.mjs" resume-target "$id" --repo "$ORBIT_MAIN" --cache "$c") || return 1
  [[ $fresh == --fresh ]] && action=fresh
  if [[ -n $target ]]; then _wt_view_action "$action" "$target"
  else _wt_resume "$id" ${fresh:+$fresh}; fi
}

# _backlog_unblock: the view's ctrl-u key. unblock.mjs cuts the day's chore/refresh-unblock-<date> worktree from
# fresh origin/$ORBIT_BASE (or reuses it), then a new Claude tab opens there on /unblock, the ranked Q&A on what
# holds the backlog back (plugin/commands/unblock.md). It edits only task files, and lands them with consent.
_backlog_unblock() {
  local json branch dir
  print -P "${OPS_MUTED}unblock: the day's worktree from origin/$ORBIT_BASE…${OPS_RESET}"
  json=$(cd "$ORBIT_MAIN" && node "$OPS_DIR/unblock.mjs" --root "$ORBIT_WT") || { print -u2 "unblock: no worktree (see above)"; return 1; }
  IFS=$'\t' read -r branch dir < <(print -r -- "$json" |
    python3 -c 'import json,sys; d=json.load(sys.stdin); print("\t".join((d["branch"], d["worktree"])))')
  [[ -n $branch && -d $dir ]] || { print -u2 "unblock: unexpected output: $json"; return 1; }
  _agent_tab claude "$dir" "🟠 unblock" "ORBIT_SESSION_ROLE=scoping claude /unblock" &&
    print -P "${OPS_WARN}🟠 /unblock opened in a new tab${OPS_RESET} on $branch: answer its questions there"
}

# Keep diagnostics inside one TSV field, using the last nonempty stderr line.
_backlog_error_line() {
  awk 'NF { line=$0 } END { gsub(/[\t\r]+/, " ", line); sub(/^[ ]+/, "", line); sub(/[ ]+$/, "", line); print line }'
}

# _backlog_dispatch_confirm <cache>: the review (<cache>/dispatch.review) with Dispatch and Cancel; prints `dispatch` on
# Dispatch, nothing on Cancel or esc.
_backlog_dispatch_confirm() {
  local c=$1 n
  n=$(grep -c . "$c/dispatch.start" 2>/dev/null) || n=0
  (( n > 0 )) || { print -r -- "$(<"$c/dispatch.review")"; print -r -- 'Nothing to start now.'; return 0; }
  printf '%s\t%s\n' dispatch "Dispatch $n" cancel 'Cancel' | ops_fzf --mode view --title 'DISPATCH' --header="$(<"$c/dispatch.review")" \
    --keys='enter confirm,esc cancel' -- --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1 | grep -x dispatch
}

# _backlog_dispatch_marked <cache> <id>...: BACKLOG's multi-dispatch (Ready lens: tab, ctrl-a or a click marks; ctrl-d with
# marks). One review first (backlog_view.mjs dispatch-review: what starts now under the drain grant's worker ceiling,
# what waits for a slot, what is refused and why); confirming launches each task that starts now through the dispatch
# chooser's own headless path (_task_headless, "Let Orbit decide"), named to the shared admission (ORBIT_ADMISSION_BY,
# with the ceiling), so a task a live run, a drain or Morse holds is refused for it. Cancel or esc launches nothing.
# This is the operator's own dispatch (AGENTS.md), a one-off launch of what was marked, not a drain.
_backlog_dispatch_marked() {
  local c=$1 id ceiling failed=0 started=0; shift
  (( $# )) || return 0
  node "$OPS_DIR/backlog_view.mjs" dispatch-review "$@" --repo "$ORBIT_MAIN" --cache "$c" --width "${COLUMNS:-80}" > "$c/dispatch.review" || {
    print -u2 'BACKLOG: the dispatch review could not be built; nothing dispatched'; return 1; }
  [[ $(_backlog_dispatch_confirm "$c") == dispatch ]] || { print -r -- 'Nothing dispatched.'; return 0; }
  ceiling=$(<"$c/dispatch.ceiling")
  for id in ${(f)"$(<"$c/dispatch.start")"}; do
    if ( export ORBIT_ADMISSION_BY=backlog; [[ -n $ceiling ]] && export ORBIT_ADMISSION_CEILING=$ceiling; _task_headless "$id" codex '' '' decide ); then
      (( started++ ))
    else
      (( failed++ ))
    fi
  done
  if (( failed )); then print -r -- "BACKLOG: $started dispatched, $failed refused at launch"; else print -r -- "BACKLOG: $started dispatched"; fi
  (( failed == 0 ))
}

# _backlog_guard <cache> <id>: the dispatch key's double-dispatch guard, "<action><TAB><why><TAB><where>" from
# backlog_view.mjs guard: dispatch, continue (in flight, no live agent: _task_pick continues the worktree or
# branch named in where), goto (a live agent holds it, in where: never a second dispatch) or refuse. It judges
# by the view's live facts when they are under a minute old, else scans afresh (without the stranded scan,
# which only matters for ids the ledger lacks, and those are refused anyway). A guard that cannot run says so
# and refuses dispatch until the check succeeds; a failed scan's refusal names its cause (<cache>/live.error).
_backlog_guard() {
  local c=$1 id=$2 error
  if ! [[ -s $c/live.json ]] || (( EPOCHSECONDS - $(stat -f %m "$c/live.json") >= 60 )); then
    print -u2 -P "${OPS_MUTED}checking whether a live agent holds $id…${OPS_RESET}"
    _backlog_live "$c" --no-stranded --fresh-holds >/dev/null 2>&1
  fi
  # Preserve the guard's stdout protocol while capturing only stderr.
  error=$(node "$OPS_DIR/backlog_view.mjs" guard --repo "$ORBIT_MAIN" --cache "$c" "$id" "${@:3}" 2>&1 >&3) 3>&1 || {
    error=$(print -r -- "$error" | _backlog_error_line)
    print -r -- "refuse"$'\t'"the double-dispatch guard could not run${error:+: $error}"$'\t'
  }
}

# _backlog_pane [menu cache]: the Ops menu's BACKLOG pane (the counts, then who is waiting on you and the
# first rows of Ready to dispatch and For me); given the menu's cache, the counts also go to backlog.count
# for the BACKLOG row. Built in the menu's background build, never by fzf.
_backlog_pane() {
  local bc error live_error reason rc=0
  if [[ -n $1 ]]; then bc=$1/backlog; mkdir -p "$bc" || return 1
  else bc=$(mktemp -d "${TMPDIR:-/tmp}/ops-backlog.XXXXXX") || return 1; fi
  # Refresh the ledger before live, since --refresh deliberately invalidates the old live data.
  # --reuse: this pane is the menu's display, rebuilt every few seconds; a custom adapter's answers are kept while what
  # they were read from is unchanged (backlog_view.mjs, "Reused answers"). Dispatch and the BACKLOG view never pass it.
  error=$(node "$OPS_DIR/backlog_view.mjs" rows --refresh --reuse --repo "$ORBIT_MAIN" --cache "$bc" 2>&1 >/dev/null) || {
    rc=1
    error=$(print -r -- "$error" | _backlog_error_line)
    reason="rows refresh${error:+: $error}"
  }
  live_error=$(_backlog_live "$bc" --no-stranded --reuse 2>&1 >/dev/null) || {
    rc=1
    [[ -s $bc/live.error ]] && live_error=$(<"$bc/live.error")
    live_error=$(print -r -- "$live_error" | _backlog_error_line)
    reason+="${reason:+; }live scan${live_error:+: $live_error}"
  }
  if (( rc == 0 )); then
    node "$OPS_DIR/backlog_view.mjs" pane --repo "$ORBIT_MAIN" --cache "$bc" ${1:+--count-file=$1/backlog.count} || rc=1
  else print -r -- "Backlog snapshot unavailable: $reason"; fi
  [[ -n $1 ]] || rm -rf "$bc"
  return $rc
}
