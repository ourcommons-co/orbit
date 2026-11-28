#!/usr/bin/env bash
# launch-agent.sh: start one headless implementation agent of a batch-orchestrator run.
# Called by the run's SUPERVISOR, a session the operator starts on the supervisor brief
# the run's plan names. Implementation agents never call this: they write the next
# handover and exit, and the supervisor launches the successor.
#
#   orbit chain launch <run-id> <unit> [--dry-run]     (bash chain/launch-agent.sh ...)
#
# Run it from the project (its main checkout, or CHAIN_REPO_ROOT). Nothing here is specific to
# one batch or one project. The run was created by `orbit chain run init <plan> <run-id>`, which
# validated the plan (plan-check.mjs) and snapshotted it into <runs>/<run-id>/run.json; the model
# and budget come from that snapshot. The prompt is the handover file <runs>/<run-id>/handover-<unit>.md,
# written by run.mjs (`init` for the first unit, `handover` for a successor), which names
# the plan and the briefs the agent reads. Spec: docs/BATCH.md.
#
# What this does, in order:
#   0. Notify the ended member unit in the launch wrapper, then take the shared launch lock.
#      `run.mjs preflight`: run.json and its plan snapshot load, the plan has this unit,
#      its briefs exist, the handover exists, STOP is absent (exit 3 if present), and no
#      <runs>/HOLD says the account's allowance is spent (exit 4 while it holds; usage-limit.mjs).
#   1. Refuses unless the main checkout is clean and on the project's base branch (its Orbit
#      config's branches.base), then fast-forwards it, so the headless session loads hooks from
#      the current base.
#   2. Claude: starts `claude -p` detached (nohup, stdin from /dev/null) with a fixed session id,
#      so the agent can measure its own context with context-pct.mjs --session <id>.
#      It caps the agent's helpers from the project's chain.launch (preflight prints them):
#      CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS (default 5), CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH
#      (default 1), and `ulimit -u` (default 2000, at most the hard limit), so one unit's test
#      fan-out cannot take the machine to its per-user process limit. The limit counts every
#      process of the user, not only the agent's. No memory ceiling for the CLI's language-server
#      helper is documented, so none is set (docs/BATCH.md says what to watch).
#      CI=true keeps pnpm's husky hooks from aborting with no TTY; never --no-verify.
#      CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 makes print mode wait indefinitely for the
#      agent's own background Agent-tool subagents. Without it the CLI waits only 600 s
#      after the final turn, then ends the session and kills them: unit-58 of
#      units-2026-09-24 died that way mid-worktree, logging neither handover-ready nor
#      stop. Background Bash shells are not covered either way: print mode kills them a
#      few seconds after the final turn, so a background shell must be polled to
#      completion inside the same turn (the agent brief, section 1).
#      The project's guards (production-guard, memory-index-guard, ...) stay active.
#      The agent's process is held on a hold file until step 3 has logged it, then execs
#      in place into claude-agent.mjs. That monitor owns Claude's process group and records
#      final transcript usage before its logged pid exits, including turns after unit-end.
#      Codex uses codex-agent.mjs to run exec --json, publish its own thread ID,
#      and enforce limits.agent_minutes. Its run commands wait on CHAIN_SESSION_FILE. A plan's
#      engine.model_provider (preflight's model_provider=) reaches it as one more argument, so the
#      unit selects its Codex provider per launch instead of inheriting the machine's global one.
#      Mirror uses mirror-agent.mjs the same way: one unattended `mirror exec` turn through
#      lib/mirror-adapter.mjs on the hosted provider the plan names, the conversation id Mirror
#      assigns published to CHAIN_SESSION_FILE, limits.agent_minutes enforced. Before anything is
#      held or logged, `chain/mirror.mjs preflight` must pass in the main checkout (the executable,
#      the key's presence, no base-URL override, the operator's own consent for that folder); a
#      problem refuses the launch here with the reason, and never starts another harness.
#   3. Logs agent-launched through `run.mjs log` (checked against the event contract), then
#      releases the agent. So agent-launched always precedes the agent's own first event
#      (agent-start); on 2026-10-02 it was logged after the guard watch, after a short
#      agent's outcome. A held agent the launcher never releases exits after 30 s.
#   4. Watches up to 60 s for that session's cozempic guard daemon and stops it. The guard
#      prunes the live transcript and kills-and-resumes Claude at 55% of the window or
#      50 MB of transcript, which would break a headless agent mid-unit. It is started by
#      SessionStart in both the user and project settings and has no off switch, so it is
#      stopped per session, matched by the session UUID in its command line. The watch
#      ends early when the agent exits, after one last look.
#   5. Logs guard-checked with `guard` "stopped" (one or more were stopped) or "none" (no
#      guard appeared during the watch, which is not a failed stop), and prints the pid,
#      session id and guard result.
#
# --dry-run skips step 1 and starts dry-agent.mjs in place of claude. The stub does
# the agent brief's chain duties through run.mjs and no unit work, so a whole run can be
# exercised with no model, checkout or network (`run.mjs supervise --dry-run`, run.test.mjs).
# Ordinary dry launches exec the stub, which publishes its own launch before duties and skips
# holding and guard watching. CHAIN_DRY_GUARD=1 retains the held launch and real guard watch.
#
# Env: CHAIN_RUNS_DIR (default <main checkout>/.orbit/chain), CHAIN_REPO_ROOT (default: the main
# checkout of the current directory). Exported into the agent: CI=true, ORBIT_HEADLESS=1, CHAIN_RUN_ID,
# CHAIN_UNIT, CHAIN_SESSION_ID, CHAIN_RUNS_DIR, CHAIN_PLAN, CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0, ORBIT_HOME,
# and PATH with Orbit's bin first, so the agent's `orbit chain run ...` reaches this Orbit.
set -euo pipefail

# Execution never inherits the role of a scoping caller.
unset ORBIT_SESSION_ROLE

usage() { echo "usage: bash $0 <run-id> <unit> [--dry-run]" >&2; exit 1; }
LOCKED=false
BOUNDARY=skipped
if [ "${1:-}" = --locked ]; then LOCKED=true; BOUNDARY=$2; shift 2; fi
[ $# -ge 2 ] || usage
RUN_ID=$1; UNIT=$2; DRY=${3:-}
[[ "$RUN_ID" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "launch-agent: bad run id" >&2; exit 1; }
[[ "$UNIT" =~ ^[0-9]+$ ]] || { echo "launch-agent: unit must be a number" >&2; exit 1; }
[ -z "$DRY" ] || [ "$DRY" = "--dry-run" ] || usage

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
export ORBIT_HOME=${ORBIT_HOME:-$(cd "$HERE/.." && pwd)}
REPO=${CHAIN_REPO_ROOT:-$(git -C "$PWD" rev-parse --show-toplevel 2>/dev/null || pwd)}
MAIN=$(dirname "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)")
export CHAIN_REPO_ROOT=$REPO
export CHAIN_RUNS_DIR=${CHAIN_RUNS_DIR:-$MAIN/.orbit/chain}
case ":$PATH:" in *":$ORBIT_HOME/bin:"*) ;; *) export PATH="$ORBIT_HOME/bin:$PATH" ;; esac
RUN_DIR="$CHAIN_RUNS_DIR/$RUN_ID"

if [ "$LOCKED" = false ]; then
  # The boundary may dispatch another lane, which owns this same launch lock itself.
  # launch.mjs reuses launch-lock.mjs for the publication critical section.
  exec node --import "$HERE/../lib/activation-entry.mjs" "$HERE/launch.mjs" "$RUN_ID" "$UNIT" "$DRY" "$0"
fi

PRE=$(node "$HERE/run.mjs" preflight "$RUN_ID" "$UNIT") || exit $?
kv() { printf '%s\n' "$PRE" | sed -n "s/^$1=//p"; }
PROVIDER=$(kv provider); MINUTES=$(kv agent_minutes); EFFORT=$(kv reasoning_effort); MODEL_PROVIDER=$(kv model_provider)
MODEL=$(kv model); BUDGET=$(kv budget_usd); PLAN=$(kv plan); BRIEF=$(kv handover)
SUBAGENTS=$(kv subagents); DEPTH=$(kv subagent_depth); PROCS=$(kv processes); STUDY=$(kv study)
HARD=$(ulimit -H -u)
[ "$HARD" = unlimited ] || [ "$PROCS" -le "$HARD" ] || PROCS=$HARD
# macOS can silently clamp soft RLIMIT_NPROC to kern.maxprocperuid below ulimit -H -u (e.g. 1333 on 7 GB hosted VMs).
if EFFECTIVE=$( (ulimit -S -u "$PROCS" 2>/dev/null && ulimit -S -u) ); then PROCS=$EFFECTIVE; fi

SESSION=$(node -e 'process.stdout.write(crypto.randomUUID())')
AGENT_LOG="$RUN_DIR/agent-$UNIT-$SESSION.log"

if [ "$DRY" = "--dry-run" ]; then
  WORKDIR=$REPO
  DRY_JSON=true
else
  BASE=$(node "$ORBIT_HOME/plugin/lib/config.mjs" get base "$MAIN") || { echo "launch-agent: $MAIN has no Orbit config naming its base branch" >&2; exit 1; }
  branch=$(git -C "$MAIN" branch --show-current)
  [ "$branch" = "$BASE" ] || { echo "launch-agent: $MAIN is on '$branch', not $BASE" >&2; exit 1; }
  [ -z "$(git -C "$MAIN" status --porcelain)" ] || { echo "launch-agent: $MAIN has uncommitted changes" >&2; exit 1; }
  # Two fetches into one .git at the same moment race on a ref lock ("cannot lock ref": BF-MV3X4U6U59H7, a unit
  # launched while its predecessor's merge was being fetched elsewhere). Transient, so up to three tries.
  attempt=1
  until out=$(git -C "$MAIN" fetch -q origin "$BASE" 2>&1); do
    if [ "$attempt" -ge 3 ] || ! printf '%s' "$out" | grep -qE 'cannot lock ref|unable to update local ref|\.lock.: File exists'; then
      printf '%s\n' "$out" >&2; exit 1
    fi
    attempt=$((attempt + 1)); sleep 1
  done
  # Fast-forward to the remote-tracking ref, not FETCH_HEAD: another fetch into the main checkout between the two
  # steps leaves FETCH_HEAD with two merge candidates, and `git pull` fails "Cannot fast-forward to multiple
  # branches" (BF-MV4GO3T2EXRR, the unit after a boundary's fetch).
  git -C "$MAIN" merge -q --ff-only "origin/$BASE"
  WORKDIR=$MAIN
  DRY_JSON=false
fi

# Snapshot the selected brief bytes after checkout sync, once for every publisher.
# hash-object writes nothing; on a clean launch these are the launch commit's blobs.
# Overwrite inherited metadata, including in dry runs with a different project.
CHAIN_BRIEFS_JSON=$(node - "$RUN_DIR/run.json" "$WORKDIR" <<'NODE'
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { plan_snapshot: plan } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const briefs = Object.fromEntries(['agent', 'unit', 'supervisor'].map(key => {
  const file = plan.briefs[key];
  const result = spawnSync('git', ['hash-object', '--no-filters', '--', path.resolve(process.argv[3], file)], { cwd: process.argv[3], encoding: 'utf8' });
  const sha = result.status === 0 ? result.stdout.trim() : '';
  return [key, /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(sha) ? sha : null];
}));
process.stdout.write(JSON.stringify(briefs));
NODE
)
export CHAIN_BRIEFS_JSON

# A program enrolled in a design-map study (preflight's study=; ops/design_map_study.mjs, docs/DESIGN-MAP.md): the
# unit's frozen arm decides its prompt (the handover plus its study block) and its isolation words (no MCP server,
# the map roots unreadable). The exposure is checked and recorded before anything starts; a refusal launches nothing.
STUDY_ARGS=()
if [ -n "$STUDY" ]; then
  DRY_FLAG=(); [ "$DRY_JSON" = false ] || DRY_FLAG=(--dry-run)
  STUDY_OUT=$(node "$HERE/../ops/design_map_study.mjs" launch "$RUN_ID" "$UNIT" --provider "$PROVIDER" --launch "$SESSION" ${DRY_FLAG[@]+"${DRY_FLAG[@]}"}) \
    || { echo "launch-agent: the study exposure was refused; not launching" >&2; exit 1; }
  while IFS= read -r line; do
    case $line in
      prompt=*) BRIEF=${line#prompt=} ;;
      arg=*) STUDY_ARGS+=("${line#arg=}") ;;
    esac
  done <<< "$STUDY_OUT"
fi

# Check the fixed Gemini selection before route-unit can prepare a worktree or the router can reserve spend.
SESSION_FILE=""
if [ "$PROVIDER" = antigravity ] && [ "$DRY_JSON" = false ]; then
  [ -z "$STUDY" ] || { echo "launch-agent: no design-map study arm is qualified for Antigravity" >&2; exit 1; }
  SESSION_FILE="$RUN_DIR/.session-$SESSION"
  node "$HERE/antigravity-agent.mjs" preflight "$WORKDIR" "$MODEL" "$EFFORT" "$MODEL_PROVIDER" "$MINUTES" "$BRIEF" "$RUN_ID" "$UNIT" "$AGENT_LOG" "$SESSION_FILE"
fi

# Read the selected CLI once for every publication path. A missing, failed, blank or
# timed-out version is reported but never a launch failure. JSON preserves quotes/newlines.
CHAIN_CLI_VERSION_JSON=$(node - "$PROVIDER" "$HERE/../lib/harness-version.mjs" <<'NODE'
const { spawnSync } = require('node:child_process');
(async () => {
  const { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } = await import(require('node:url').pathToFileURL(process.argv[3]).href);
  // The Antigravity adapter probes agy under its dedicated worker HOME and records its checked version.
  if (process.argv[2] === 'antigravity') process.exit(0);
  const result = spawnSync(process.argv[2], ['--version'], {
    encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 16384,
    detached: true, stdio: ['ignore', 'pipe', 'ignore'],
  });
  // A wrapper may spawn its CLI as a child; a failed probe owns that process group too.
  if (result.error && result.pid) { try { process.kill(-result.pid, 'SIGKILL'); } catch { /* exited */ } }
  if (versionTimedOut(result)) console.error(`launch-agent: ${versionTimeoutDetail(process.argv[2])}`);
  const version = result.status === 0 && !result.error ? result.stdout.trim() : '';
  if (version) process.stdout.write(JSON.stringify(version));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
NODE
)
export CHAIN_CLI_VERSION_JSON

# A routed unit (router.mode in the project's config; lib/router/launch-site.mjs, docs/ROUTER.md "Launch sites"):
# the run folder's router-decision.json and router-gates.json decide it, and the resolver prints the adapter's model,
# arguments and environment. Fixed prints nothing, so a fixed unit's command line is unchanged. A dry run and a
# design-map study arm, whose frozen configuration is the experiment, are never routed.
ROUTE_ARGS=(); ROUTE_ENV=()
if [ "$DRY_JSON" = false ]; then
  if [ -z "$STUDY" ]; then
    ROUTE_BUILD=$(node "$HERE/run.mjs" route-unit "$RUN_ID" "$UNIT" --dir "$WORKDIR") \
      || exit $?   # authorization/stop refusals still stop; request/route failures return a fixed decision
    while IFS= read -r line; do
      case $line in workdir=*) WORKDIR=${line#workdir=} ;; esac
    done <<< "$ROUTE_BUILD"
  fi
  WRITABLE=(--writable)
  [ -z "$STUDY" ] || WRITABLE+=(--own-model)
  LAUNCH_FILE="$RUN_DIR/launch-$SESSION.json"
  ROUTE_OUT=$(node "$HERE/../lib/router/launch-site.mjs" "$PROVIDER" "$WORKDIR" --model "$MODEL" ${EFFORT:+--effort "$EFFORT"} \
    --site batch --task "$(kv task)" --run "$RUN_ID" --unit "$UNIT" --decision "$RUN_DIR/router-decision.json" --gates "$RUN_DIR/router-gates.json" --depth "$DEPTH" \
    --assignment-file "$RUN_DIR/assignment-$UNIT.json" --shadow-log "$RUN_DIR/router-shadow.jsonl" --launch-file "$LAUNCH_FILE" ${WRITABLE[@]+"${WRITABLE[@]}"}) \
    || {
      ROUTE_STATUS=$?
      if [ "$ROUTE_STATUS" -eq 3 ]; then
        echo "launch-agent: the router refused unit $UNIT; not launching" >&2
      else
        echo "launch-agent: the router resolver failed for unit $UNIT (exit $ROUTE_STATUS); not launching" >&2
      fi
      exit 1
    }
  while IFS= read -r line; do
    case $line in
      model=*) MODEL=${line#model=} ;;
      effort=*) EFFORT=${line#effort=} ;;
      model_provider=*) MODEL_PROVIDER=${line#model_provider=} ;;
      args_json=*) [ "$PROVIDER" != codex ] || ROUTE_ENV+=("CHAIN_ROUTE_ARGS_JSON=${line#args_json=}") ;;
      arg=*) ROUTE_ARGS+=("${line#arg=}") ;;
      env=*) ROUTE_ENV+=("${line#env=}") ;;
    esac
  done <<< "$ROUTE_OUT"
fi
# The adapter's model is MODEL now; Claude keeps its own --model word and takes the adapter's other words after it.
[ "$PROVIDER" != claude ] || [ "${ROUTE_ARGS[0]:-}" != --model ] || ROUTE_ARGS=("${ROUTE_ARGS[@]:2}")

if [ "$DRY_JSON" = true ]; then
  CMD=(node --import "$HERE/../lib/activation-entry.mjs" "$HERE/dry-agent.mjs")
elif [ "$PROVIDER" = codex ]; then
  SESSION_FILE="$RUN_DIR/.session-$SESSION"
  CMD=(node --import "$HERE/../lib/activation-entry.mjs" "$HERE/codex-agent.mjs" "$RUN_ID" "$UNIT" "$MODEL" "$MINUTES" "$BRIEF" "$AGENT_LOG" "$SESSION_FILE" "$EFFORT" "$MODEL_PROVIDER"
       ${STUDY_ARGS[@]+"${STUDY_ARGS[@]}"})
elif [ "$PROVIDER" = antigravity ]; then
  CMD=(node --import "$HERE/../lib/activation-entry.mjs" "$HERE/antigravity-agent.mjs" run "$WORKDIR" "$MODEL" "$EFFORT" "$MODEL_PROVIDER" "$MINUTES" "$BRIEF" "$RUN_ID" "$UNIT" "$AGENT_LOG" "$SESSION_FILE")
elif [ "$PROVIDER" = mirror ]; then
  # A design-map study arm replaces a unit's permission words per harness; none is qualified for Mirror.
  [ -z "$STUDY" ] || { echo "launch-agent: a design-map study arm is not qualified for Mirror; not launching" >&2; exit 1; }
  if ! problems=$(node "$HERE/mirror.mjs" preflight "$WORKDIR" "$MODEL_PROVIDER"); then
    printf 'launch-agent: Mirror cannot launch unit %s in %s:\n%s\n' "$UNIT" "$WORKDIR" "$problems" >&2
    exit 1
  fi
  SESSION_FILE="$RUN_DIR/.session-$SESSION"
  CMD=(node --import "$HERE/../lib/activation-entry.mjs" "$HERE/mirror-agent.mjs" "$RUN_ID" "$UNIT" "$MODEL" "$MINUTES" "$BRIEF" "$AGENT_LOG" "$SESSION_FILE" "$EFFORT" "$MODEL_PROVIDER")
else
  CMD=(node --import "$HERE/../lib/activation-entry.mjs" "$HERE/claude-agent.mjs" "$RUN_ID" "$UNIT" "$SESSION"
       -p --session-id "$SESSION" --model "$MODEL" --dangerously-skip-permissions
       --max-budget-usd "$BUDGET" ${ROUTE_ARGS[@]+"${ROUTE_ARGS[@]}"} ${STUDY_ARGS[@]+"${STUDY_ARGS[@]}"} "$(cat "$BRIEF")")
fi
# Only the session-publishing monitors need the pending launch path; they remove it before spawning the CLI.
if [ -n "$SESSION_FILE" ]; then
  ROUTE_ENV+=("ORBIT_ROUTER_LAUNCH_FILE=${LAUNCH_FILE:-}")
fi
# The adapter's environment (the guard's assignment file, the depth cap, a Codex worker home) overrides the unit's.
[ ${#ROUTE_ENV[@]} -eq 0 ] || CMD=(env "${ROUTE_ENV[@]}" "${CMD[@]}")

cd "$WORKDIR"
if [ "$DRY_JSON" = true ] && [ "${CHAIN_DRY_GUARD:-}" != 1 ]; then
  # The dedicated stub publishes agent-launched itself before any duties and releases fd 3.
  # Keep the actual caps/environment, with neither a held shell nor a guard-watch loop.
  ulimit -S -u "$PROCS" || { echo "launch-agent: cannot set ulimit -u $PROCS" >&2; exit 1; }
  export CI=true ORBIT_HEADLESS=1 CHAIN_PROVIDER="$PROVIDER" CHAIN_SESSION_FILE='' CHAIN_RUN_ID="$RUN_ID" CHAIN_UNIT="$UNIT" CHAIN_SESSION_ID="$SESSION" CHAIN_PLAN="$PLAN"
  export CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS="$SUBAGENTS"
  export CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH="$DEPTH" ORBIT_CHAIN_PROCESSES="$PROCS"
  export CHAIN_LAUNCH_BOUNDARY="$BOUNDARY"
  exec "${CMD[@]}" --launch "$MODEL" "$BUDGET" "$AGENT_LOG" "$MODEL_PROVIDER"
fi
HOLD=$(mktemp "$RUN_DIR/.launch-hold.XXXXXX")
CI=true ORBIT_HEADLESS=1 CHAIN_PROVIDER="$PROVIDER" CHAIN_SESSION_FILE='' CHAIN_RUN_ID="$RUN_ID" CHAIN_UNIT="$UNIT" CHAIN_SESSION_ID="$SESSION" CHAIN_PLAN="$PLAN" \
  CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS="$SUBAGENTS" \
  CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH="$DEPTH" ORBIT_CHAIN_PROCESSES="$PROCS" \
  nohup bash -c 'ulimit -S -u "$ORBIT_CHAIN_PROCESSES" || { rm -f "$0"; echo "launch-agent: cannot set ulimit -u $ORBIT_CHAIN_PROCESSES" >&2; exit 1; }
    for _ in $(seq 1 300); do [ -e "$0" ] || exec "$@"; sleep 0.1; done
    rm -f "$0"; echo "launch-agent: never released after 30 s; not starting" >&2; exit 1' "$HOLD" "${CMD[@]}" \
  < /dev/null >> "$AGENT_LOG" 2>&1 3>&- &
PID=$!
for route_env in ${ROUTE_ENV[@]+"${ROUTE_ENV[@]}"}; do
  case $route_env in
    ORBIT_ROUTER_PARENT=*)
      node "$HERE/../lib/router/children.mjs" attach-parent "${route_env#ORBIT_ROUTER_PARENT=}" "$PID" || exit 1 ;;
  esac
done

# Protect the held shell before publication releases activation. It execs the monitor
# in place, so a launcher killed before the monitor's preload cannot lose this holder.
if ! node "$HERE/../ops/freeze.mjs" set --scope update --machine --owner agent \
  --holder "$PID" --holder-bound --reason "run $RUN_ID worker $UNIT" > /dev/null; then
  kill "$PID" 2>/dev/null || true
  wait "$PID" 2>/dev/null || true
  rm -f "$HOLD"
  echo "launch-agent: update freeze was not recorded; agent was not released" >&2
  exit 1
fi

# Codex assigns its own ID at thread.started, Mirror prints its conversation id. Either monitor
# publishes agent-launched, then the session file that permits the agent's run commands to proceed.
if [ -n "$SESSION_FILE" ]; then
  rm -f "$HOLD"
  for _ in $(seq 1 350); do
    [ ! -s "$SESSION_FILE" ] || break
    kill -0 "$PID" 2>/dev/null || break
    sleep 0.1
  done
  if [ ! -s "$SESSION_FILE" ]; then
    kill "$PID" 2>/dev/null || true
    if [ "$PROVIDER" = codex ]; then echo "launch-agent: Codex did not publish a thread id; see $AGENT_LOG" >&2
    elif [ "$PROVIDER" = antigravity ]; then echo "launch-agent: Antigravity did not publish a conversation id; see $AGENT_LOG" >&2
    else echo "launch-agent: Mirror did not publish a session id; see $AGENT_LOG" >&2; fi
    exit 1
  fi
  SESSION=$(cat "$SESSION_FILE")
  [ ! -f "${LAUNCH_FILE:-}" ] || mv "$LAUNCH_FILE" "$RUN_DIR/launch-$SESSION.json"   # the id the agent's final usage is logged under
  AGENT_LOG="$RUN_DIR/agent-$UNIT-$SESSION.log"
else
# Publish the Claude/dry launch before releasing the agent.
if ! node "$HERE/run.mjs" log "$RUN_ID" agent-launched --session "$SESSION" \
  --json "{\"unit\":$UNIT,\"pid\":$PID,\"budget_usd\":$BUDGET,\"model\":\"$MODEL\",\"dry_run\":$DRY_JSON,\"briefs\":$CHAIN_BRIEFS_JSON${MODEL_PROVIDER:+,\"model_provider\":\"$MODEL_PROVIDER\"}${CHAIN_CLI_VERSION_JSON:+,\"cli_version\":$CHAIN_CLI_VERSION_JSON}}" > /dev/null; then
  kill "$PID" 2>/dev/null || true
  wait "$PID" 2>/dev/null || true
  rm -f "$HOLD"
  echo "launch-agent: launch was not logged; agent was not released" >&2
  exit 1
fi
rm -f "$HOLD"
fi
# The synchronous launch section ends at publication, before the guard watch.
printf 'published\n' >&3
exec 3>&-

# Stop this session's cozempic guard(s) as they appear. Both the user and the project
# SessionStart hooks start one, a few seconds apart, so keep watching for 10 s after
# the first kill rather than stopping at it.
guard=none
stop_guards() {
  local gpids probe_status
  # The pattern is ASCII; unrelated argv bytes must not break UTF-8 regex evaluation.
  if gpids=$(LC_ALL=C pgrep -f "cozempic.*guard.*$SESSION"); then
    :
  else
    probe_status=$?
    [ "$probe_status" -ne 1 ] || return 1
    echo "launch-agent: cannot inspect SessionStart guard (pgrep exit $probe_status)" >&2
    return 3
  fi
  [ -n "$gpids" ] || return 1
  kill $gpids 2>/dev/null || true
  guard=stopped
}
quiet_after=0
for i in $(seq 1 60); do
  # Only a Claude session starts a cozempic guard; Codex and Mirror have none to stop.
  [ -z "$SESSION_FILE" ] || break
  if stop_guards; then
    quiet_after=$((i + 10))
  else
    probe_status=$?
    [ "$probe_status" -eq 1 ] || exit "$probe_status"
  fi
  if [ "$guard" = stopped ] && [ "$i" -ge "$quiet_after" ]; then break; fi
  # A guard started just before a short agent exited would outlive it: look once more.
  if ! kill -0 "$PID" 2>/dev/null; then
    if stop_guards; then
      :
    else
      probe_status=$?
      [ "$probe_status" -eq 1 ] || exit "$probe_status"
    fi
    break
  fi
  sleep 1
done

node "$HERE/run.mjs" log "$RUN_ID" guard-checked --session "$SESSION" \
  --json "{\"unit\":$UNIT,\"guard\":\"$guard\",\"dry_run\":$DRY_JSON}" > /dev/null \
  || echo "launch-agent: WARNING: guard-checked was not logged" >&2
echo "pid=$PID session=$SESSION guard=$guard log=$AGENT_LOG boundary=$BOUNDARY subagents=$SUBAGENTS subagent_depth=$DEPTH processes=$PROCS"
