# BUGBASH (ops/bugbash.zsh): the WORK entry alongside EINSTEIN and ARISTOTLE (docs/OPS-MENU.md, docs/BUGBASH.md).
# Runs the earlier bugbash tasks directly: hunt (--focus optional), interactive approve (cross-check + review + mint),
# and draining an approved initiative under its policy and operator exception.

_ops_bugbash_hunt() {
  local focus=${1:-} title cmd rc=0
  local -a focus_args
  focus_args=()
  [[ -n $focus ]] && focus_args=(--focus "$focus")
  title="🐛 Bugbash hunt${focus:+ · $focus}"
  if node "$OPS_DIR/bugbash_view.mjs" live --main "$ORBIT_MAIN" >/dev/null 2>&1; then
    print -u2 'Bugbash hunt is already live in this project: wait for it to finish or inspect its lock.'
    (( $+functions[ops_result] )) && ops_result 'already live'
    return 1
  fi
  if (( $+functions[_in_ghostty] )) && _in_ghostty; then
    cmd="cd ${(q)ORBIT_MAIN} && AGENT_LABEL=${(q)title} ${(q)ORBIT_HOME}/bin/orbit bugbash hunt"
    [[ -n $focus ]] && cmd+=" --focus ${(q)focus}"
    _agent_tab bugbash "$ORBIT_MAIN" "$title" "$cmd" || return 1
    print -r -- 'Bugbash hunt opened in a new tab; BUGBASH in Ops shows its run and waiting plan.'
    (( $+functions[ops_result] )) && ops_result 'Bugbash hunt opened in a new tab'
    return 0
  fi
  (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" bugbash hunt ${focus_args[@]+"${focus_args[@]}"}) || rc=$?
  return $rc
}

# Interactive approval keeps direct TTY I/O rather than running behind activity.mjs's line pipe so prompts display cleanly.
_ops_bugbash_approve() {
  local run=$1 rc=0
  (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" bugbash approve "$run") || rc=$?
  if (( rc == 0 )); then
    (( $+functions[ops_result] )) && ops_result "approved $run"
  else
    (( $+functions[ops_result] )) && ops_result "approve exited $rc"
  fi
  return $rc
}

_ops_bugbash_drain() {
  local id=${1:u} rc=0
  if (( $+functions[_in_ghostty] )) && _in_ghostty; then
    _ops_drain_launch "$id" --provider auto
    return $?
  fi
  (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" drain "$id" --provider auto) || rc=$?
  return $rc
}

# _ops_bugbash: the BUGBASH page. Enter on BUGBASH in WORK shows hunts, waiting plans, and live bashes beside the actions.
_ops_bugbash() {
  local action focus='' run='' id='' rows
  action=$(printf '%s\t%s\n' \
    hunt 'Hunt now (optional focus)' \
    approve 'Approve a waiting plan' \
    drain 'Drain an approved bugbash initiative' |
    ops_fzf --title Bugbash --prompt action \
      --header='Hunt bugs, approve a waiting plan, or drain an approved bugbash initiative' \
      --keys='enter choose,esc cancel' --size wide \
      --preview="node ${(q)OPS_DIR}/bugbash_view.mjs preview --main ${(q)ORBIT_MAIN} --width \$FZF_PREVIEW_COLUMNS" -- \
      --delimiter=$'\t' --with-nth=2 --no-sort --bind='every(2):refresh-preview' | cut -f1)
  case $action in
    hunt)
      focus=$(ops_fzf --title 'Bugbash hunt focus' --prompt focus --mode input \
        --header='Optional area focus (path or subsystem); Enter on blank hunts whole repository' \
        --keys='enter hunt,esc cancel' -- --ghost='area or subsystem (blank for repository)') || {
        (( $+functions[ops_result] )) && ops_result cancelled
        return 0
      }
      _ops_run 'BUGBASH Hunt' _ops_bugbash_hunt "$focus" ;;
    approve)
      rows=$(node "$OPS_DIR/bugbash_view.mjs" plans --main "$ORBIT_MAIN") || return 1
      [[ -n $rows ]] || {
        print 'No bugbash plans awaiting approval.'
        (( $+functions[ops_result] )) && ops_result 'none awaiting approval'
        return 0
      }
      run=$(print -r -- "$rows" | ops_fzf --title 'Bugbash plans' --prompt run \
        --header='Choose a waiting plan to cross-check, review, and approve' --keys='enter approve,esc cancel' \
        --size wide --preview="node ${(q)OPS_DIR}/bugbash_view.mjs preview --main ${(q)ORBIT_MAIN} --width \$FZF_PREVIEW_COLUMNS" -- \
        --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
      [[ -n $run ]] || { (( $+functions[ops_result] )) && ops_result cancelled; return 0; }
      _ops_bugbash_approve "$run" ;;
    drain)
      [[ -n $ORBIT_BACKLOG_CLI ]] || {
        print -u2 'Bugbash drain requires the project backlog (docs/CONFIG.md).'
        (( $+functions[ops_result] )) && ops_result 'no backlog'
        return 1
      }
      rows=$(node "$OPS_DIR/bugbash_view.mjs" initiatives --main "$ORBIT_MAIN") || return 1
      [[ -n $rows ]] || {
        print 'No open bugbash initiatives. Approve a plan first.'
        (( $+functions[ops_result] )) && ops_result 'no open bugbash initiative'
        return 0
      }
      id=$(print -r -- "$rows" | ops_fzf --title 'Bugbash initiatives' --prompt initiative \
        --header='Choose an approved bugbash initiative to drain (--provider auto)' --keys='enter drain,esc cancel' \
        --size wide --preview="cd ${(q)ORBIT_MAIN} && ${(q)ORBIT_HOME}/bin/orbit drain {1} --check" -- \
        --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
      [[ -n $id ]] || { (( $+functions[ops_result] )) && ops_result cancelled; return 0; }
      _ops_run "BUGBASH Drain $id" _ops_bugbash_drain "$id" ;;
    *) (( $+functions[ops_result] )) && ops_result cancelled ;;
  esac
}
