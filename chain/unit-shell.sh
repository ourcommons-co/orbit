#!/usr/bin/env bash
# Ordinary BATCH unit transitions. chain/run.mjs supplies the checked run and workspace.
set -euo pipefail
: "${n:?missing current unit}"

die() { echo "unit-shell: $*" >&2; exit 1; }

start() {
  cd "$MAIN_CHECKOUT"
  gate=$(orbit chain run boundary "$RUN" --unit "$n")
  printf '%s\n' "$gate"
  action=$(jq -er '.action' <<<"$gate")
  case "$action" in
    go) ;;
    stop|wait) exit 0 ;;
    *) die "unexpected start boundary: $gate" ;;
  esac
  directives=$(jq -c '.directives // []' <<<"$gate")
  if [ "$directives" != '[]' ]; then exit 0; fi # read before resuming below
  plan_unit=$(jq -er '.plan_unit' <<<"$gate")
  base_rc=0
  verdict=$(orbit chain base-verdict --base "$BASE" --json) || base_rc=$?
  printf '%s\n' "$verdict"
  base_status=$(jq -er '.status' <<<"$verdict")
  case "$base_status" in
    green) test "$base_rc" -eq 0 ;;
    pending|red|unknown) exit 0 ;;
    *) die "unexpected base verdict: $verdict" ;;
  esac
  open_prs=$(gh pr list --state open --json number,headRefName)
  printf '%s\n' "$open_prs"
  open_branches=$(jq -r '.[].headRefName' <<<"$open_prs")
  while IFS= read -r pr_branch; do
    # shellcheck disable=SC2254 # The plan intentionally supplies a glob.
    case "$pr_branch" in
      $RUN_BRANCH_GLOB) exit 0 ;; # inspect the PR before resuming below
    esac
  done <<<"$open_branches"
  if [ -e "$WORKTREE" ]; then
    cd "$WORKTREE"
    git status --short --branch
    exit 0 # inspect and reuse this worktree; continue its recorded progress
  fi
  [[ "$UNIT_RECORDED" == false ]] || die "unit $n already logged progress; inspect its run log"
  git fetch origin "$BASE"
  git worktree add "$WORKTREE" -b "$BRANCH" "origin/$BASE"
  printf 'orbit-worktree-created: %s\n' "$WORKTREE"
  cd "$WORKTREE"
  if [ -f package-lock.json ]; then npm ci; fi
  if [ "$BUILTIN_BACKLOG" != true ]; then
    echo 'Custom backlog: continue step 3 in the unit worktree with its adapter.'
    exit 0
  fi
  backlog=$(orbit config get backlog.cli)
  "./$backlog" list --json
  operator=$(orbit config get backlog.operator)
  tasks='[]'
  for task do
    row=$("./$backlog" show "$task" --json)
    printf '%s\n' "$row"
    if ! jq -e --arg operator "$operator" '.ok == true and
      (.data.status != "DONE" and .data.status != "WONTFIX" and
       .data.status != "BLOCKED" and .data.owner != $operator)' \
      <<<"$row" >/dev/null; then
      printf 'Review drop %s; name it in the cursor before finishing step 3.\n' "$task"
      exit 0
    fi
    dependencies=$(jq -r '.data.depends_on[]' <<<"$row")
    while IFS= read -r dependency; do
      [ -n "$dependency" ] || continue
      dep=$("./$backlog" show "$dependency" --json)
      printf '%s\n' "$dep"
      if ! jq -e '.ok == true and .data.status == "DONE"' <<<"$dep" >/dev/null; then
        printf 'Review drop %s; dependency %s is not DONE.\n' "$task" "$dependency"
        exit 0
      fi
    done <<<"$dependencies"
    ready_rc=0
    ready=$("./$backlog" ready "$task" --json) || ready_rc=$?
    printf '%s\n' "$ready"
    test "$ready_rc" -eq 0
    jq -e '.ok == true and .data.ready == true' <<<"$ready" >/dev/null
    tasks=$(jq -c --arg task "$task" '. + [$task]' <<<"$tasks")
  done
  orbit chain run log "$RUN" backlog-refreshed --json \
    "$(jq -nc --argjson unit "$n" '{unit:$unit,closable:0,unblockable:0,needs_human:0}')"
  orbit chain run log "$RUN" unit-start --json \
    "$(jq -nc --argjson unit "$n" --arg plan_unit "$plan_unit" --argjson tasks "$tasks" \
      '{unit:$unit,plan_unit:$plan_unit,tasks:$tasks}')"
}

close_unit() {
  [[ "$PWD" -ef "$WORKTREE" && "$(git branch --show-current)" == "$BRANCH" ]] ||
    die "run close-out in $WORKTREE on $BRANCH"
  for draft in "$PR_BODY_DRAFT" "$PR_BODY" "$HANDOVER_BODY" "$UNIT_END_FILE"; do
    git check-ignore -q -- "$draft" || die "expected an ignored scratch path: $draft"
  done
  for input in "$PR_BODY_DRAFT" "$HANDOVER_BODY" "$UNIT_END_FILE"; do
    [[ -f "$input" && ! "$input" -ef "$PR_BODY" ]] || die "missing input or output aliases $input"
  done
  snapshot=$(gh pr view "$PR" --json state,mergeCommit,headRefName,headRefOid,statusCheckRollup)
  [[ "$(jq -er '.headRefName' <<<"$snapshot")" == "$BRANCH" ]] || die "PR #$PR is on another branch"
  head=$(jq -er '.headRefOid' <<<"$snapshot")
  merge_sha=$(jq -r '.mergeCommit.oid // empty' <<<"$snapshot")
  if [ "$MERGE_MODE" != none ]; then
    [[ "$(jq -r '.state' <<<"$snapshot")" == MERGED && -n "$merge_sha" ]] || die "PR #$PR is not merged"
  else
    [[ "$(jq -r '.state' <<<"$snapshot")" == OPEN ]] || die "expected an open PR for merge none"
  fi
  ci_run=$(jq -er '[.statusCheckRollup[] | select(.name == "ci-ok" and .conclusion == "SUCCESS")]
    | if length == 1 then .[0].detailsUrl | capture("/runs/(?<id>[0-9]+)").id
      else error("need one successful ci-ok on the final PR head") end' <<<"$snapshot")
  jq -nr --rawfile body "$PR_BODY_DRAFT" \
    --arg evidence "<!-- final-ci -->ci-ok run $ci_run; final PR head $head; result success.<!-- /final-ci -->" \
    '$body | if test("(?s)<!-- final-ci -->.*?<!-- /final-ci -->")
      then sub("(?s)<!-- final-ci -->.*?<!-- /final-ci -->"; $evidence)
      else error("missing final-ci paragraph") end' > "$PR_BODY"
  gh pr edit "$PR" --body-file "$PR_BODY"
  payload=$(jq -c --argjson unit "$n" --argjson pr "$PR" --arg sha "$merge_sha" \
    '. + {unit:$unit, pr:$pr, merge_sha:(if $sha == "" then null else $sha end)}' "$UNIT_END_FILE")
  if rounds=$(orbit chain ci-rounds --pr "$PR" --json); then
    payload=$(jq -c --argjson r "$rounds" '. + {ci_attempts:$r.ci_attempts}' <<<"$payload")
  fi
  if usage=$(orbit chain usage --session "$CHAIN_SESSION_ID" --log "$CHAIN_RUNS_DIR/$RUN/agent-$CHAIN_UNIT-$CHAIN_SESSION_ID.log" --json); then
    payload=$(jq -c --argjson u "$usage" '. + {usage:$u.tokens, cost_usd:$u.cost_usd}
      + (if $u.throttled == null then {} else {throttled:$u.throttled} end)' <<<"$payload")
  fi
  if [[ "$CHAIN_PROVIDER" != claude ]]; then
    payload=$(jq -c '. + {cost_usd:null}' <<<"$payload")
  fi
  orbit chain run log "$RUN" unit-end --json "$payload"
  cleanup() {
    cd "$MAIN_CHECKOUT"
    git worktree unlock "$WORKTREE" 2>/dev/null || true
    git worktree remove "$WORKTREE"
  }
  if [ "$MERGE_MODE" = none ]; then
    cleanup
    orbit chain run stop "$RUN" --unit "$n" --reason "operator: PR #$PR waits for the operator's merge"
    exit 0
  fi
  if context=$(orbit chain context-pct --session "$CHAIN_SESSION_ID" --json); then
    p=$(jq -er '.pct' <<<"$context")
    orbit chain run log "$RUN" context --json "$(jq -nc --argjson unit "$n" --argjson pct "$p" '{unit:$unit,pct:$pct}')"
  elif [[ "$CHAIN_PROVIDER" == codex || "$CHAIN_PROVIDER" == mirror || "$CHAIN_PROVIDER" == antigravity ]]; then
    p=100 # boundary signal only; no measured context event
  else
    exit 1
  fi
  decision=$(orbit chain run boundary "$RUN" --unit "$n" --pct "$p")
  printf '%s\n' "$decision"
  case "$(jq -er '.action' <<<"$decision")" in
    handover)
      next_unit=$(jq -er '.next_unit' <<<"$decision")
      orbit chain run handover "$RUN" "$next_unit" --body-file "$HANDOVER_BODY"
      cleanup
      orbit chain run log "$RUN" handover-ready --json "$(jq -nc --argjson unit "$n" --argjson next "$next_unit" '{unit:$unit,next_unit:$next}')"
      ;;
    continue) cleanup ;;
    stop)
      reason=$(jq -er '.reason' <<<"$decision")
      cleanup
      orbit chain run stop "$RUN" --unit "$n" --reason "$reason"
      ;;
    *) die "unexpected close-out boundary: $decision" ;;
  esac
}

case "$1" in
  start) shift; start "$@" ;;
  close) close_unit ;;
  *) die "expected start or close" ;;
esac
