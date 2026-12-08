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

_ops_bugbash_approve_exec() {
  local run=$1; shift
  (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" bugbash approve "$run" "$@")
}

_ops_bugbash_policy_edit() {
  local run=$1 edits_file=$2 field val current err=''
  REPLY=''
  field=$(printf '%s\t%s\n' \
    maxAttempts 'maxAttempts (integer 1..8)' \
    budgetUsdPerBug 'budgetUsdPerBug (USD per bug)' \
    budgetUsdPerBash 'budgetUsdPerBash (USD per bash)' \
    ladder 'ladder (YAML/JSON profile list)' \
    rungReserveUsd 'rungReserveUsd (YAML/JSON profile map)' \
    exceptionExpires 'exceptionExpires (ISO-8601 future date/time)' \
    __reset__ 'Reset policy edits to plan defaults' |
    ops_fzf --title "policy · $run" --prompt field --mode view \
      --header='Choose a policy field to edit (or reset policy edits)' \
      --keys='enter edit,esc back' -- \
      --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1) || return 0
  [[ -n $field ]] || return 0
  if [[ $field == __reset__ ]]; then
    err=$(node "$OPS_DIR/bugbash_view.mjs" review-edit reset-policy --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" 2>&1 >/dev/null) || {
      REPLY=${err#BUGBASH: }
      return 1
    }
    return 0
  fi
  current=$(node "$OPS_DIR/bugbash_view.mjs" review-state --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" |
    node -e 'const s = JSON.parse(require("fs").readFileSync(0, "utf8")); const v = s.policy?.[process.argv[1]]; console.log(v === undefined ? "" : (typeof v === "string" ? v : JSON.stringify(v)));' "$field" 2>/dev/null) || current=''
  val=$(ops_fzf --title "policy · $field" --prompt "$field" --mode input \
    --header="Current: ${current:-unset} — enter YAML/JSON value" \
    --keys='enter apply,esc cancel' -- \
    --ghost='YAML or JSON value' ${current:+--query=$current}) || return 0
  [[ -n ${val//[[:space:]]/} ]] || { REPLY="policy $field: empty value ignored"; return 1; }
  if ! err=$(node "$OPS_DIR/bugbash_view.mjs" review-edit policy "$field" "$val" --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" 2>&1 >/dev/null); then
    REPLY=${err#BUGBASH: }
    return 1
  fi
  return 0
}

# Interactive approval drives an ops_fzf review screen when fzf is present, falling back to direct CLI REPL otherwise.
_ops_bugbash_approve() {
  local run=$1 rc=0
  (( $+functions[_ops_tty_sane] )) && _ops_tty_sane
  if ! command -v fzf >/dev/null; then
    (cd "$ORBIT_MAIN" && "$ORBIT_HOME/bin/orbit" bugbash approve "$run") || rc=$?
    if (( rc == 0 )); then
      (( $+functions[ops_result] )) && ops_result "approved $run"
    else
      (( $+functions[ops_result] )) && ops_result "approve exited $rc"
    fi
    return $rc
  fi

  local state_json meta_out meta_head resume_pending='' cross_checked='' plan_sha='' existing_csv='' raw_resume_args=''
  local -a resume_args existing_ids
  resume_args=(); existing_ids=()
  state_json=$(node "$OPS_DIR/bugbash_view.mjs" review-state --main "$ORBIT_MAIN" --run "$run") || {
    rc=$?
    (( $+functions[ops_result] )) && ops_result "approve exited $rc"
    return $rc
  }
  meta_out=$(node -e '
    const s = JSON.parse(require("fs").readFileSync(0, "utf8"));
    console.log([s.resumePending ? "1" : "0", s.crossChecked ? "1" : "0", s.planSha256 || "", (s.existingIds || []).join(",")].join("\t"));
    for (const a of s.editArgs || []) console.log(a);
  ' <<< "$state_json") || return 1
  meta_head=${meta_out%%$'\n'*}
  IFS=$'\t' read -r resume_pending cross_checked plan_sha existing_csv <<< "$meta_head"
  [[ -n $existing_csv ]] && existing_ids=("${(@s:,:)existing_csv}")
  if [[ $meta_out == *$'\n'* ]]; then
    raw_resume_args=${meta_out#*$'\n'}
    [[ -n $raw_resume_args ]] && resume_args=("${(@f)raw_resume_args}")
  fi

  if [[ $resume_pending == 1 ]]; then
    _ops_run "BUGBASH Resume $run" _ops_bugbash_approve_exec "$run" --approve ${resume_args[@]+"${resume_args[@]}"} || rc=$?
    if (( rc == 0 )); then
      (( $+functions[ops_result] )) && ops_result "approved $run"
    else
      (( $+functions[ops_result] )) && ops_result "approve exited $rc"
    fi
    return $rc
  fi

  if [[ $cross_checked != 1 ]]; then
    _ops_run "BUGBASH Cross-check $run" _ops_bugbash_approve_exec "$run" --cross-check || rc=$?
    if (( rc != 0 )); then
      (( $+functions[ops_result] )) && ops_result "cross-check exited $rc"
      return $rc
    fi
    state_json=$(node "$OPS_DIR/bugbash_view.mjs" review-state --main "$ORBIT_MAIN" --run "$run") || {
      rc=$?
      (( $+functions[ops_result] )) && ops_result "approve exited $rc"
      return $rc
    }
    plan_sha=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(0, "utf8")).planSha256 || "")' <<< "$state_json") || return 1
  fi

  local tmp edits_file
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/ops-bugbash-approve.XXXXXX") || return 1
  edits_file="$tmp/edits.json"
  {
    local notice='' header out='' key='' row_id='' pt='' can_err='' raw_args=''
    local -a edit_args
    while true; do
      header="space toggle · p points · e policy · ctrl-y approve · esc cancel"
      [[ -n $notice ]] && header="${OPS_WARN:-}${notice}${OPS_RESET:-}"$'\n'"$header"
      notice=''
      out='' rc=0
      out=$(node "$OPS_DIR/bugbash_view.mjs" review-rows --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" </dev/null 2> >(cat >&2) |
        ops_fzf --title "bugbash approve · $run" --prompt review --mode view --size wide --wrap no \
          --header="$header" \
          --keys='space toggle,p points,e policy,ctrl-y approve,esc cancel' \
          --preview="node ${(q)OPS_DIR}/bugbash_view.mjs review-detail {1} --main ${(q)ORBIT_MAIN} --run ${(q)run} --edits ${(q)edits_file} --width \$FZF_PREVIEW_COLUMNS" -- \
          --delimiter=$'\t' --with-nth=2.. --no-sort --track --id-nth=1 \
          --bind="space:execute-silent(node ${(q)OPS_DIR}/bugbash_view.mjs review-edit toggle {1} --main ${(q)ORBIT_MAIN} --run ${(q)run} --edits ${(q)edits_file} </dev/null)+reload-sync(node ${(q)OPS_DIR}/bugbash_view.mjs review-rows --main ${(q)ORBIT_MAIN} --run ${(q)run} --edits ${(q)edits_file} </dev/null)+refresh-preview" \
          --bind='p:print(p)+accept' \
          --bind='e:print(e)+accept' \
          --bind='ctrl-y:print(ctrl-y)+accept' \
          --bind='enter:transform:case {1} in __approve__) echo "print(ctrl-y)+accept" ;; __policy__) echo "print(e)+accept" ;; *) echo "trigger(space)" ;; esac' \
          --bind='q:abort') || rc=$?
      if (( rc != 0 )); then
        if (( rc == 130 || rc == 1 )); then
          (( $+functions[ops_result] )) && ops_result cancelled
          return 0
        fi
        (( $+functions[ops_result] )) && ops_result "approve exited $rc"
        return $rc
      fi
      if [[ $out == *$'\n'* ]]; then
        key=${out%%$'\n'*}
        row_id=${${out#*$'\n'}%%$'\t'*}
      else
        key=''
        row_id=${out%%$'\t'*}
      fi
      [[ -n $key || -n $row_id ]] || { (( $+functions[ops_result] )) && ops_result cancelled; return 0; }
      if [[ $key == ctrl-y ]] || [[ ( -z $key || $key == enter ) && $row_id == __approve__ ]]; then
        if ! can_err=$(node "$OPS_DIR/bugbash_view.mjs" review-edit can-approve --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" 2>&1 >/dev/null); then
          notice=${can_err#BUGBASH: }
          continue
        fi
        edit_args=()
        raw_args=$(node "$OPS_DIR/bugbash_view.mjs" review-edit args --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file") || return 1
        [[ -n $raw_args ]] && edit_args=("${(@f)raw_args}")
        rc=0
        _ops_run "BUGBASH Approve $run" _ops_bugbash_approve_exec "$run" --approve --plan-sha256 "$plan_sha" ${edit_args[@]+"${edit_args[@]}"} || rc=$?
        if (( rc == 0 )); then
          (( $+functions[ops_result] )) && ops_result "approved $run"
        else
          (( $+functions[ops_result] )) && ops_result "approve exited $rc"
        fi
        return $rc
      elif [[ $key == e ]] || [[ ( -z $key || $key == enter ) && $row_id == __policy__ ]]; then
        _ops_bugbash_policy_edit "$run" "$edits_file" || notice=$REPLY
      elif [[ $key == p ]]; then
        [[ -n $row_id && $row_id != __policy__ && $row_id != __approve__ ]] || continue
        if (( ${existing_ids[(Ie)$row_id]} )); then
          notice="$row_id is an existing BF task: edit points in its own file"
          continue
        fi
        pt=$(printf '%s\t%s\n' 1 '1 point' 2 '2 points' 3 '3 points' 5 '5 points' 8 '8 points' default 'default (plan value)' |
          ops_fzf --title "points · $row_id" --prompt points --mode view \
            --header="Choose story points for $row_id" --keys='enter choose,esc back' -- \
            --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1) || pt=''
        [[ -n $pt ]] || continue
        if ! can_err=$(node "$OPS_DIR/bugbash_view.mjs" review-edit points "$row_id" "$pt" --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" 2>&1 >/dev/null); then
          notice=${can_err#BUGBASH: }
        fi
      else
        node "$OPS_DIR/bugbash_view.mjs" review-edit toggle "$row_id" --main "$ORBIT_MAIN" --run "$run" --edits "$edits_file" >/dev/null 2>&1 || true
      fi
    done
  } always {
    rm -rf "$tmp"
  }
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
