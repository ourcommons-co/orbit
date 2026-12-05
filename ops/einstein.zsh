# EINSTEIN uses the existing headless runner and the seedling sandbox, never a second mint flow.
# Run now: in Ghostty, a tab of its own titled 🔬, so the Ops pane is free at once and the tab shows the run's
# phases, notes and outcome line; elsewhere, in the foreground as before. A live run (any launcher) refuses another.
_ops_einstein_run() {
  local -a lens
  local title="🔬 Einstein · ${1:-signal scan}" cmd
  [[ -n $1 ]] && lens=(--lens "$1")
  if node "$OPS_DIR/einstein_view.mjs" live --main "$ORBIT_MAIN" >/dev/null 2>&1; then
    print -u2 'Einstein is already live: Enter on EINSTEIN shows it, and Stop the live run ends it.'
    (( $+functions[ops_result] )) && ops_result 'already live'
    return 1
  fi
  if (( $+functions[_in_ghostty] )) && _in_ghostty; then
    cmd="AGENT_LABEL=${(q)title} ${(q)ORBIT_HOME}/bin/orbit einstein run ${(j: :)${(q)lens[@]}}"
    _agent_tab einstein "$ORBIT_MAIN" "$title" "$cmd" || return 1
    print -r -- 'Einstein runs in its own tab; the EINSTEIN row and page follow it live.'
    ops_result 'Einstein opened in a new tab'
    return 0
  fi
  "$ORBIT_HOME/bin/orbit" einstein run "${lens[@]}"
}

_ops_einstein_stop() {
  node "$OPS_DIR/einstein_view.mjs" stop --main "$ORBIT_MAIN" || { ops_result 'not stopped'; return 1; }
  ops_result 'stop sent to the live run'
}

_ops_einstein_qualify() {
  local run=$1 note="$ORBIT_IDEAS/einstein/$1/PROPOSALS.md" topic="Einstein $1" saved bwt agent dir sha out title cmd made='' tmp=''
  local -a backlog_wt tmp_arg
  saved=$(node "$OPS_DIR/brainstorm.mjs" note --note "$note" --main "$ORBIT_MAIN" --ideas "$ORBIT_IDEAS") || return 1
  [[ $saved == *$'\n'* ]] && bwt=${saved#*$'\n'}
  agent=$(printf '%s\t%s\n' claude "Claude ($(_bs_model))" codex 'Codex (high reasoning)' |
    ops_fzf --title 'who qualifies it' --prompt agent --header="$topic" --keys='enter open,esc cancel' -- \
    --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
  [[ $agent == (claude|codex) ]] || { ops_result cancelled; return 0; }
  dir=$(_bs_refresh) || return 1
  sha=$(git -C "$dir" rev-parse --short HEAD) || return 1
  if [[ -z $bwt ]]; then
    bwt=$(node "$OPS_DIR/brainstorm.mjs" backlog-wt --main "$ORBIT_MAIN" --root "$ORBIT_WT" --topic "$topic") || return 1
    [[ -n $bwt ]] && made=new$'\t'$(git -C "$bwt" rev-parse HEAD)   # this launch's cut: a refusal removes it
  fi
  [[ -n $bwt ]] || { print -u2 'Einstein qualification requires the built-in backlog.'; return 1; }
  backlog_wt=(--backlog-wt "$bwt")
  # A refused launch, or a tab that never opens, leaves no temporary folder or newly cut worktree (_bs_discard).
  if [[ $agent == codex ]]; then
    tmp=$(_bs_tmp) || { _bs_discard '' "$bwt" "$made"; return 1; }
    tmp_arg=(--tmp "$tmp")
  fi
  out=$(node "$OPS_DIR/brainstorm.mjs" command "$agent" --topic "$topic" --dir "$dir" --main "$ORBIT_MAIN" \
    --wt "$ORBIT_WT" --sha "$sha" "${tmp_arg[@]}" --ideas "$ORBIT_IDEAS" "${backlog_wt[@]}" --note "$note" --einstein-run "$run") ||
    { _bs_discard "$tmp" "$bwt" "$made"; return 1; }
  out=${out#*$'\n'}; title=${out%%$'\n'*}; cmd=${out#*$'\n'}
  _agent_tab "$agent" "$dir" "$title" "$cmd" || { _bs_discard "$tmp" "$bwt" "$made"; return 1; }
  print -r -- "Einstein qualification opened on $note; backlog tasks go to $bwt. Land that branch by hand."
  ops_result "qualification opened with $agent"
}

# _ops_einstein: the EINSTEIN page. Its actions beside the page itself (einstein_view.mjs preview), redrawn every
# second so a live run's spinner, clock, phase and notes move; Stop is offered only while a run is live.
_ops_einstein() {
  local action lens run rows
  local -a actions
  if node "$OPS_DIR/einstein_view.mjs" live --main "$ORBIT_MAIN" >/dev/null 2>&1; then
    actions=(stop 'Stop the live run' qualify 'Qualify a run’s proposals')
  else
    actions=(run 'Run now' qualify 'Qualify a run’s proposals')
  fi
  action=$(printf '%s\t%s\n' "${actions[@]}" |
    ops_fzf --title Einstein --prompt action --header='Run an investigation, follow a live one, or qualify its proposals' --keys='enter choose,esc cancel' \
      --size wide --preview="node ${(q)OPS_DIR}/einstein_view.mjs preview --main ${(q)ORBIT_MAIN} --width \$FZF_PREVIEW_COLUMNS" -- \
    --delimiter=$'\t' --with-nth=2 --no-sort --bind='every(1):refresh-preview' | cut -f1)
  case $action in
    stop) _ops_run 'EINSTEIN Stop' _ops_einstein_stop ;;
    run)
      lens=$(printf '%s\t%s\n' __auto__ 'Signal scan (automatic lens)' hotspots hotspots recurring-failures recurring-failures \
        toil-and-compute toil-and-compute debt-and-drift debt-and-drift reuse reuse verification-gaps verification-gaps \
        opportunities opportunities frontier frontier |
        ops_fzf --title 'Einstein lens' --prompt lens --header='Optional focus; automatic uses the signal scan' --keys='enter run,esc cancel' -- \
        --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
      [[ -n $lens ]] || { ops_result cancelled; return 0; }
      [[ $lens == __auto__ ]] && lens=''
      _ops_run 'EINSTEIN Run now' _ops_einstein_run "$lens" ;;
    qualify)
      rows=$(node "$OPS_DIR/einstein_view.mjs" rows --main "$ORBIT_MAIN") || return 1
      [[ -n $rows ]] || { print 'No open Einstein proposals.'; return 0; }
      run=$(print -r -- "$rows" | ops_fzf --title 'Einstein runs' --prompt run --header='Choose a run to qualify' --keys='enter qualify,esc cancel' -- \
        --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
      [[ -n $run ]] || { ops_result cancelled; return 0; }
      _ops_run 'EINSTEIN Qualify' _ops_einstein_qualify "$run" ;;
    *) ops_result cancelled ;;
  esac
}
