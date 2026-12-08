# agents.zsh: worktree + task pickers, one-agent-per-worktree guard, Ghostty tab labels
# Lives in Orbit at ops/; Orbit's block in ~/.zshrc sources it, so pulling Orbit (orbit update)
# updates it in every project (docs/OPS-MENU.md). Bypass the guard for one launch with: AGENT_SHARE=1 claude
#
# Everything project-specific comes from the project's Orbit config (.orbit/config.json, docs/CONFIG.md):
# its base branch, branch types, worktree and ideas folders, backlog CLI and the commands it supplies.
# The project is the adopted repository the shell is in, else the default one (orbit adopt; _orbit_load).
#
#   wt                      arrow-key picker (fzf): every worktree, newest first, with task id,
#                           last-commit age and subject, ● when an agent already runs there;
#                           plus "new from a backlog task" and "new for a branch name"
#   task                    the BACKLOG view (backlog.zsh: ready to dispatch, for me, in flight,
#                           blocked, blocker map, all open), then either dispatch a background Claude session
#                           named after the task (shows in `claude agents`), open its worktree
#                           for Codex, or dispatch it to Beam (Mirror) in a new tab (_mirror_run: one unattended
#                           turn on the brief, then the conversation interactively; ops/mirror_dispatch.mjs);
#                           an in-flight task is continued or pointed at, never dispatched twice
#   wt list                 plain list
#   wt map [--plain]        the WORKTREES view, map and clean up in one: the trunk band, then every
#                           worktree with what keeps it (_wt_view; c cleans up, n is the dry run)
#   wt mint                 ask for a task name and an optional description, mint it (the project's mint
#                           command), open a Claude minting session in a new tab on the project's mint brief,
#                           which starts its interview from the description and collects landing consent
#                           there, once; the tab reads not landed until the task lands
#   wt stranded [--plain]   read-only: every task file on a branch or in a worktree but not on the base
#                           branch, so invisible to dispatch (stranded_tasks.mjs; Ops NOT LANDED)
#   wt brainstorm           ask for a topic and a model, open a read-only idea session in a new tab in
#                           the brainstorm space (_wt_brainstorm; docs/OPS-MENU.md, BRAINSTORM)
#   wt chain [run]          read-only: a chain run's log, one line per event (chain_watch.mjs; the Ops
#                           PROGRAMS pane shows each live run as a tile by itself)
#   wt clean [-n] [--unattended]   remove finished worktrees (-n = dry run); unattended keeps every session
#   wt footprint [--json] [<worktree>...]
#                           read-only: the files under each worktree's node_modules and in all, the file-event
#                           volume an install and a clean-up make (worktree_footprint.mjs; docs/OPS-MENU.md)
#   wt claim <path>         operator recovery: lock a worktree to the current Claude session; refuses another live holder
#   ops                     Ops menu (⌘1): pull the base branch, worktrees (map and clean up), mint or dispatch a task, ...
#                           (ops_menu.zsh beside this file)
#   wt <branch> [base]      cd into <branch>'s worktree, creating <worktrees>/<slug>
#                           from origin/<base> via the project's newWorktree command if needed
#   wt <task-id> [type]     same for a backlog task (T-XXXXXXXXXXXX or D.264 style): reuses a
#                           worktree whose branch carries the id, else creates
#                           <type>/<token>-<title-slug> (type defaults to feat)
#   claude / codex          refuse to start if another interactive claude/codex already
#                           runs in the same worktree (warn only in the main checkout),
#                           then badge, tint and title the Ghostty tab, and keep the agent's
#                           live state in the title (tab_status.mjs: working, waiting, done, failed,
#                           and not landed for a mint tab whose task never reached the base branch)
#
# In Agent Deck panes (AGENT_ROLE=claude|codex), picking a worktree pre-types the agent command.
# Tab titles are pinned with Ghostty's set_tab_title, so claude/codex cannot overwrite them.
# Every picker is fzf in the one shared Ops style: ops_fzf from fzf_style.sh beside this file; long
# actions print their phases through progress.sh beside it.

# OPS_DIR: the folder this file was sourced from; ORBIT_HOME: the Orbit checkout holding it. fzf previews and
# reloads run in a fresh shell that sources the file again from here, and the helpers beside it run from here.
OPS_DIR=${${(%):-%x}:A:h}
ORBIT_HOME=${OPS_DIR:h}

# The installed checkout can be on a branch or detached at a release tag.
_orbit_checkout_head() { git -C "$ORBIT_HOME" rev-parse --verify HEAD 2>/dev/null; }

# _orbit_load [dir] [checkout-head]: load a project's Orbit config into the exported ORBIT_* variables (ORBIT_MAIN, ORBIT_BASE,
# ORBIT_WT, ORBIT_IDEAS, ORBIT_BRAINSTORM, ORBIT_BACKLOG_CLI, ORBIT_CMD_*, ...; plugin/lib/config.mjs env), which
# the helpers beside this file and fzf's shells read: dir's repository, else the shell's own when it has adopted
# Orbit, else the one ORBIT_MAIN names (the tests point it at a fixture), else the default project (orbit adopt).
# Fails, saying why, when there is none.
_orbit_load() {
  local out head=${2-$(_orbit_checkout_head)}
  # Only stdout is evaluated: stderr (a refusal, or the warning for a config key this Orbit does not know) goes to
  # the terminal as it is written, never into the eval.
  out=$(node "$ORBIT_HOME/plugin/lib/config.mjs" env ${1:+"$1"}) || return 1
  eval "$out" || return 1
  export ORBIT_CHECKOUT_HEAD="$head"
}
# _orbit_stale: the ORBIT_* variables need loading: there are none, or they were loaded before ORBIT_MAIN's config
# or the installed checkout last changed. Exports outlive the shell that loaded them: a terminal app
# started from an old shell hands them to every tab it opens. Without that config file, what is set stays.
_orbit_stale() {
  local -a mtime
  [[ -z $ORBIT_BASE || -z $ORBIT_MAIN ]] && return 0
  zmodload -F zsh/stat b:zstat 2>/dev/null
  zstat -A mtime +mtime -- "$ORBIT_MAIN/.orbit/config.json" 2>/dev/null || return 1
  [[ $mtime[1] != "$ORBIT_CONFIG_STAMP" ]] && return 0
  local head=${1-$(_orbit_checkout_head)}
  [[ -n $head && $head != "$ORBIT_CHECKOUT_HEAD" ]]
}
# Share one HEAD read between the check and a reload, including when migrating unstamped exports.
_orbit_refresh() {
  local head=$(_orbit_checkout_head)
  if _orbit_stale "$head"; then _orbit_load "" "$head"; fi
}
# _orbit_here: reload for the shell's own folder when it sits in another adopted repository (ops, wt, task), and
# reload the same project when its config or the installed checkout changed.
_orbit_here() {
  local m
  m=$(git -C "$PWD" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && m=${m:h}
  if [[ -n $m && $m != "$ORBIT_MAIN" && -f $m/.orbit/config.json ]]; then _orbit_load "$m"
  else _orbit_refresh; fi
}
# _orbit_cmd <name> [args...]: run the project's command <name> (ORBIT_CMD_<NAME>, docs/CONFIG.md "commands")
# in its main checkout, with args appended and ORBIT_OPS naming this folder (its shared helpers). Returns 127,
# saying so, when the project names none.
_orbit_cmd() {
  local name=$1 var="ORBIT_CMD_${(U)1}" cmd; cmd=${(P)var}; shift
  [[ -n $cmd ]] || { print -u2 "orbit: the project's config names no $name command (commands in docs/CONFIG.md)"; return 127; }
  (cd "$ORBIT_MAIN" && export ORBIT_OPS=$OPS_DIR && eval "$cmd"' "$@"')
}
# _orbit_has <name>: the project names that command.
_orbit_has() { local var="ORBIT_CMD_${(U)1}"; [[ -n ${(P)var} ]]; }
# _orbit_new_worktree <purpose> <dir> <args...>: the project's newWorktree command, else plain git worktree add.
# The command's environment carries the install hint (docs/CONFIG.md, commands.newWorktree):
# ORBIT_WORKTREE_INSTALL=lean (install only what this worktree needs: its package manager's shared store, never a
# symlinked node_modules) and ORBIT_WORKTREE_PURPOSE, who cuts it: wt, dispatch, resume or program here; mint and
# brainstorm pass theirs to the commands that cut their own worktrees (_orbit_worktree_env).
_orbit_new_worktree() {
  local purpose=$1; shift
  if _orbit_has new_worktree; then _orbit_worktree_env "$purpose" _orbit_cmd new_worktree "$@"
  else
    local dir=$1; shift
    if [[ $1 == --no-track ]]; then shift; fi
    git -C "$ORBIT_MAIN" worktree add "$dir" "$@"
  fi
}

# _orbit_worktree_env <purpose> <command...>: run command with the newWorktree install hint in its environment.
_orbit_worktree_env() {
  local purpose=$1; shift
  ORBIT_WORKTREE_INSTALL=lean ORBIT_WORKTREE_PURPOSE=$purpose "$@"
}

# The menu checks the project immediately after sourcing, once its functions are current.
[[ $1 == --defer-project-load ]] || _orbit_refresh 2>/dev/null
zmodload zsh/datetime 2>/dev/null
source "$OPS_DIR/style.sh"       # shared palette, roles and glyphs
source "$OPS_DIR/fzf_style.sh"   # ops_fzf: every picker's layout, colours, header, keys and preview
source "$OPS_DIR/progress.sh"    # ops_phase, ops_count, ops_spin, ops_result: action progress and results

# ── Ghostty tab labels and pane tints ──
typeset -gA AGENT_BADGE=(codex 🟣 claude 🟠 mirror 🪞 antigravity 🔷 ops 🟢)
typeset -gA AGENT_TINT=(codex '#1d1a2e' claude '#221b17' mirror '#1a2320' antigravity '#161e29' ops '#161f1c')

_in_ghostty() { [[ $TERM_PROGRAM == ghostty ]]; }

# _agent_tint <role>: tint this pane's background (OSC 11).
_agent_tint() {
  _in_ghostty || return 0
  local c=${AGENT_TINT[$1]}
  [[ -n $c ]] && printf '\e]11;%s\e\\' "$c"
}

# _tab_title <text>: pin this tab's title by its captured terminal id. Capture happens
# synchronously, before the background action; a failed handoff never falls back to focus.
_tab_title() {
  _in_ghostty || return 0
  _agent_term || return 0
  osascript -e 'on run argv' -e 'tell application "Ghostty"' \
    -e 'set t to terminal id (item 2 of argv)' \
    -e 'perform action ("set_tab_title:" & item 1 of argv) on t' -e 'end tell' -e 'end run' \
    "$1" "${_AGENT_TERM:-$_TAB_TERM}" >/dev/null 2>&1 &!
}

# _agent_term: in a tab _agent_tab opened, learn its Ghostty terminal id from the file _agent_tab
# writes once the tab exists (normally already there; waits up to 3 s), so titles never land on
# whichever tab has focus by then.
_agent_term() {
  [[ -n $_AGENT_TERM || -n $_TAB_TERM ]] && return 0
  if [[ -n $_AGENT_DECK_ROLE ]]; then
    _in_ghostty || return 1
    _agent_deck_term
    return $?
  fi
  [[ -n $_AGENT_TERM_UNAVAILABLE ]] && return 1
  _in_ghostty || return 1
  if [[ -n $_AGENT_TERM_FILE ]]; then
    local i; for i in {1..30}; do [[ -s $_AGENT_TERM_FILE ]] && break; sleep 0.1; done
    [[ -s $_AGENT_TERM_FILE ]] && typeset -g _AGENT_TERM=$(<"$_AGENT_TERM_FILE")
    rm -f "$_AGENT_TERM_FILE"; typeset -g _AGENT_TERM_FILE=''
  else
    # _AGENT_TERM also grants cleanup permission: focus capture must not make an
    # operator-opened (or persistent role) tab disposable.
    typeset -g _TAB_TERM=$(osascript -e 'tell application "Ghostty" to get id of focused terminal of selected tab of front window' 2>/dev/null)
  fi
  [[ -n $_AGENT_TERM || -n $_TAB_TERM ]] && return 0
  typeset -g _AGENT_TERM_UNAVAILABLE=1
  return 1
}

# The atomic deck state is also the launch handoff. Match this shell's nonce, never focus or
# another incarnation of this role. A delayed publication can be read on a later view return/reopen.
_agent_deck_term() {
  [[ -n $_AGENT_DECK_STATE_FILE && -n $_AGENT_DECK_TOKEN ]] || return 1
  local slot i limit=30 tab_id terminal_id token
  local -a lines
  case $_AGENT_DECK_ROLE in ops) slot=2 ;; claude) slot=3 ;; codex|worktrees) slot=4 ;; *) return 1 ;; esac
  [[ -n $_AGENT_DECK_WAITED ]] && limit=1
  for (( i=1; i<=limit; i++ )); do
    if [[ -f $_AGENT_DECK_STATE_FILE && ! -L $_AGENT_DECK_STATE_FILE ]]; then
      lines=("${(@f)$(<"$_AGENT_DECK_STATE_FILE")}")
      if (( $#lines == 4 )) && [[ $lines[1] == orbit-deck-v1 ]]; then
        IFS='|' read -r tab_id terminal_id token <<< "$lines[$slot]"
        if [[ $token == "$_AGENT_DECK_TOKEN" && $terminal_id =~ '^[A-Za-z0-9_-]+$' ]]; then
          typeset -g _TAB_TERM=$terminal_id   # no task cleanup ownership
          return 0
        fi
      fi
    fi
    (( i < limit )) && sleep 0.1
  done
  typeset -g _AGENT_DECK_WAITED=1
  return 1
}

# _agent_tab_record: as an agent starts in a tab _agent_tab opened (_AGENT_TERM), note that tab's terminal id
# under ~/.cache/ops/tabs/<this shell's pid>, so wt clean can close the tab once it has ended the agent (a
# child of this shell); in any other tab, drop a stale note left under this pid.
_OPS_TABS="$HOME/.cache/ops/tabs"
_agent_tab_record() {
  if [[ -n $_AGENT_TERM ]]; then
    mkdir -p "$_OPS_TABS"
    # The ID file remains compatible with cleanup; the companion pins this shell's birth.
    LC_ALL=C ps -o lstart= -p "$$" > "$_OPS_TABS/$$.start"
    print -r -- "$_AGENT_TERM" > "$_OPS_TABS/$$"
  else rm -f "$_OPS_TABS/$$" "$_OPS_TABS/$$.start"; fi
  return 0
}

# _branch_label <branch>: "BF-<ID> <slug>" for task branches, else the branch minus its type prefix.
_branch_label() {
  if [[ $1 =~ "(^|/)(${(L)_task_codes})-([0-9a-z]{12})(-(.*))?$" ]]; then
    print -r -- "${(U)match[2]}-${(U)match[3]}${match[5]:+ ${match[5][1,24]}}"
  else
    print -r -- "${1#*/}"
  fi
}

# _task_label [dir]: label for the branch checked out in dir.
_task_label() {
  local b
  b=$(git -C "${1:-$PWD}" branch --show-current 2>/dev/null)
  [[ -n $b ]] && _branch_label "$b"
}

# _agent_retitle [tool] [tab-role] [state]: task title by default (including AGENT_LABEL).
# Explicit tab-role opts into persistent role formatting; the deck's return path can pass exited.
_agent_retitle() {
  _in_ghostty || return 0
  local role=${1:-$AGENT_ROLE} label=$AGENT_LABEL tab_role=${2:-$_AGENT_DECK_ROLE}
  if [[ -n $tab_role ]]; then
    label=$(node "$OPS_DIR/tab_status.mjs" title --role="$tab_role" --state="${3:-idle}") || return
    _tab_title "$label"
    return
  fi
  [[ -n $label ]] || label=$(_task_label) || label=${(C)role:-shell}
  _tab_title "${AGENT_BADGE[$role]:-⚪} $label"
}

# _agent_pretype: in an agent pane, put the agent command on the next prompt.
_agent_pretype() { [[ $AGENT_ROLE == (claude|codex) ]] && print -z -- "$AGENT_ROLE"; return 0; }

_agent_ops_hint() {
  [[ -n $_AGENT_DECK_ROLE ]] && printf '%sback to Ops: ⌘1 · ⌘esc%s\n' "$OPS_DIM" "$OPS_RESET"
  return 0
}

# Only the three explicitly marked deck views may be reopened. Task dispatch also uses AGENT_RUN.
# This is one iterative first-prompt hook, removed before the view starts (ops re-sources this file).
_agent_run_once() {
  add-zsh-hook -d precmd _agent_run_once
  local view=$_AGENT_RUN_CMD rc key state
  unset _AGENT_RUN_CMD
  print -s -- "$view"
  if [[ -n $_AGENT_DECK_ROLE ]]; then
    # A signalled foreground child normally unwinds zsh functions before rc=$?. Keep this
    # view boundary alive so Ctrl-C gets its interrupted title and explicit reopen choice.
    setopt localoptions localtraps
    trap ':' INT
  fi
  _agent_ops_hint
  while true; do
    [[ -n $_AGENT_DECK_ROLE ]] && _agent_retitle "$AGENT_ROLE" "$_AGENT_DECK_ROLE" idle
    eval "$view"
    rc=$?
    [[ -n $_AGENT_DECK_ROLE ]] || return $rc
    state=exited
    (( rc == 130 )) && state=interrupted
    (( rc != 0 && rc != 130 )) && state=failed
    _agent_retitle "$AGENT_ROLE" "$_AGENT_DECK_ROLE" "$state"
    _agent_ops_hint
    [[ -t 0 && -t 1 ]] || return $rc
    (( rc == 0 )) || printf '%s%s %s (exit %s)%s\n' "$OPS_FAIL" "$view" "$state" "$rc" "$OPS_RESET"
    printf '%s↩ %s exited · enter reopens %s · esc shell%s\n' "$OPS_DIM" "$view" "$view" "$OPS_RESET"
    while true; do
      # With a terminal, -k handles cbreak mode itself. -u would bypass that and require a newline.
      read -r -s -k 1 key || return 0
      case $key in
        $'\n'|$'\r') break ;;
        $'\e'|$'\x04') return 0 ;;
      esac
    done
  done
}

# AGENT_DECK_ROLE is a launcher-only marker, consumed with the command and terminal handoff.
# Non-exported shell context survives ops/wt re-sourcing, but cannot turn child/task shells persistent.
if [[ -o interactive ]]; then
  [[ -n $AGENT_ROLE ]] && _agent_tint "$AGENT_ROLE"
  [[ -n $AGENT_INPUT ]] && print -z -- "$AGENT_INPUT"
  if [[ -n $AGENT_RUN ]]; then
    case "$AGENT_DECK_ROLE:$AGENT_ROLE:$AGENT_RUN" in
      ops:ops:ops|claude:claude:'claude agents'|worktrees:worktrees:'wt map'|codex:codex:wt)
        typeset -g _AGENT_DECK_ROLE=$AGENT_DECK_ROLE
        typeset -g _AGENT_DECK_STATE_FILE=$AGENT_DECK_STATE_FILE
        typeset -g _AGENT_DECK_TOKEN=$AGENT_DECK_TOKEN
        ;;
    esac
    typeset -g _AGENT_RUN_CMD=$AGENT_RUN
    autoload -Uz add-zsh-hook && add-zsh-hook precmd _agent_run_once
  fi
  [[ -n $AGENT_TERM_FILE ]] && typeset -g _AGENT_TERM_FILE=$AGENT_TERM_FILE
fi
unset AGENT_INPUT AGENT_RUN AGENT_TERM_FILE AGENT_DECK_ROLE AGENT_DECK_STATE_FILE AGENT_DECK_TOKEN

# ── Running agents ──
_agent_root() { git -C "$1" rev-parse --show-toplevel 2>/dev/null; }

# _agent_layers: "layer<TAB>root<TAB>label<TAB>status" for every claude/codex process sitting in a repository,
# from agent_holds.mjs --roots, which sorts them with the hold scan's own classifier (processLayer). layer:
# agent (a session: claude, claude bg or codex; status working, waiting, idle or '' unknown) or infra (Agent
# View, its daemon and warm spares, helper subcommands, the Codex app-server daemon: they host sessions but are
# none). A warm spare can sit in the folder Agent View was opened from before any session claims it.
_agent_layers() {
  local err rc
  local -a scope
  (( preview )) && scope=(--project "$ORBIT_MAIN")
  { err=$(node "$OPS_DIR/agent_holds.mjs" --roots "${scope[@]}" 2>&1 >&3) } 3>&1
  rc=$?
  (( rc == 0 )) && return 0
  print -u2 -r -- "agent roots: exited $rc: ${err:-it printed no reason}"
  return $rc
}

# _agent_roots: "root<TAB>label" for the worktree each running agent session sits in; infra never counts,
# so the one-agent guard, wt clean and the picker's ● see sessions only.
_agent_roots() { _agent_layers | awk -F'\t' '$1 == "agent" {print $2 "\t" $3}'; return $pipestatus[1]; }

# _agent_jobs: one line per live Agent View job (~/.claude/jobs/*/state.json, not done/failed):
# "<project dir><TAB><task ids, space separated><TAB><name><TAB><state>". The project dir is the
# session's folder with every non-alphanumeric turned into "-" (compare ${path//[^A-Za-z0-9]/-});
# a session that cds into a worktree from the main checkout only matches by task id.
# python's stderr is held back and printed only when python fails: a clean gather stays quiet in BACKLOG, and a
# failed one (python3 missing or broken) says why, since its callers refuse on it (REFRESH, the one-agent guard).
_agent_jobs() {
  local err rc
  { err=$(python3 - "$HOME/.claude/jobs" "$_task_codes" 2>&1 >&3 <<'PY'
import glob, json, os, re, sys
ids = re.compile(r'\b(?:' + sys.argv[2] + r')-[0-9A-Z]{12}\b')
for f in glob.glob(os.path.join(sys.argv[1], '*', 'state.json')):
    try: d = json.load(open(f))
    except Exception: continue
    st = d.get('state', '')
    if st in ('done', 'completed', 'failed', 'stopped', 'cancelled', 'canceled', 'error'): continue
    name = d.get('name') or ''
    found = ids.findall(name.upper()) or ids.findall((d.get('intent') or '').split('\n', 1)[0])
    proj = os.path.basename(os.path.dirname(d.get('linkScanPath') or ''))
    print(proj, ' '.join(dict.fromkeys(found)), name.replace('\t', ' '), st, sep='\t')
PY
  ) } 3>&1
  rc=$?
  (( rc == 0 )) && return 0
  print -u2 -r -- "Agent View jobs: python3 exited $rc: ${err:-it printed no reason}"
  return $rc
}

# _bg_sessions: "pid<TAB>id<TAB>state<TAB>cwd<TAB>sessionId" per Agent View background row, completed ones too.
# The pid is empty after exit, otherwise the worker _agent_roots reports as "claude bg (pid N)".
_bg_sessions() {
  local err rc
  # A bounded claude agents --json --all read. Keep the five fields used by cleanup and task continue.
  { err=$(python3 - "$1" 2>&1 >&3 <<'PYTHON'
import json, re, subprocess, sys
view = sys.argv[1] == "--view"
try:
    result = subprocess.run(["claude", "agents", "--json", "--all"], capture_output=True, timeout=5)
    if result.returncode:
        sys.stderr.buffer.write(result.stderr)
        sys.exit(result.returncode)
    rows = json.loads(result.stdout)
    if not isinstance(rows, list): raise ValueError("expected a session array")
    for s in rows:
        if s.get("kind") != "background": continue
        fields = [str(s.get(k) or "") for k in ("pid", "id", "state", "cwd", "sessionId")]
        if any(re.search(r"[\x00-\x1f]", f) for f in fields): raise ValueError("invalid session field")
        if not re.fullmatch(r"[A-Za-z0-9][\w.-]*", fields[1]): raise ValueError("invalid session id")
        if view:
            if not fields[3]: raise ValueError("missing session folder")
            fields[4] = json.dumps(dict(session=s.get("sessionId"), name=s.get("name"),
                waiting=s.get("waitingFor"), reported=s.get("updatedAt") or s.get("lastActivityAt")))
        print(*fields, sep="\t")
except (OSError, ValueError, subprocess.TimeoutExpired) as error:
    sys.exit(str(error))
PYTHON
  ) } 3>&1
  rc=$?
  (( rc == 0 )) && return 0
  print -u2 -r -- "background sessions: exited $rc: ${err:-it printed no reason}"
  return $rc
}

# ── Worktrees ──
_wt_find() {  # _wt_find <awk-regex on branch ref>: path of the first matching worktree
  git -C "$ORBIT_MAIN" worktree list --porcelain |
    awk -v re="$1" '/^worktree /{w=substr($0,10)} /^branch /{if (substr($0,8) ~ re) {print w; exit}}'
}

# A task id is a work type code, -, and 12 letters or digits (BF-ABC…, T-ABC… untyped): _task_codes mirrors TYPES
# in backlog_cli.mjs, which a test pins. The other form is a project's own dotted id (D.264).
_task_codes='AR|DB|BF|NF|EN|CH|DO|RS|T'
_task_id_re="^((${_task_codes})-[0-9A-Z]{12}|(${(L)_task_codes})-[0-9a-z]{12}|[A-Za-z]{1,3}\.[0-9]+[a-z]?)$"

# _task_token <id>: branch token for a task id (BF-ABC… -> bf-abc…, D.264 -> d264).
_task_token() { [[ ${(U)1} =~ "^(${_task_codes})-[0-9A-Z]{12}$" ]] && print -r -- ${(L)1} || print -r -- ${(L)1//./}; }

# _age <epoch seconds>: how long ago, as 5m, 3h or 2d. - for an empty or non-numeric reading (a lookup that
# found nothing, a worktree that vanished under the scan), never a math error.
_age() {
  [[ $1 == <-> ]] || { print -r -- -; return; }
  local s=$(( EPOCHSECONDS - $1 ))
  if (( s < 3600 )); then print "$(( s / 60 ))m"
  elif (( s < 86400 )); then print "$(( s / 3600 ))h"
  else print "$(( s / 86400 ))d"; fi
}

# _wt_origin <path>: recorded headless provider first; bg = background worktree, provider unknown.
# The shared .claude/worktrees path alone cannot identify the provider.
_wt_origin() {
  local origin
  if [[ $1 == "$ORBIT_MAIN" ]]; then print main; return; fi
  origin=$(node "$OPS_DIR/agent_labels.mjs" origin "${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}" "$1")
  if [[ -n $origin ]]; then print -r -- "$origin"
  elif [[ $1 == */.claude/worktrees/* ]]; then print bg
  elif [[ $1 == "$ORBIT_WT"/* ]]; then print wt
  else print other; fi
}

# _wt_active <path> <commit-epoch>: last activity = newest of the last commit, the index
# (touched by git add/status) and HEAD's reflog (checkouts, commits, resets).
_wt_active() {
  local gd t
  gd=$(git -C "$1" rev-parse --absolute-git-dir 2>/dev/null)
  t=$(stat -f %m "$gd/index" "$gd/logs/HEAD" 2>/dev/null | sort -n | tail -1)
  print $(( ${t:-0} > ${2:-0} ? ${t:-0} : ${2:-0} ))
}

_WT_COLS="%s${OPS_BOLD}%-44.44s${OPS_RESET} ${OPS_ACCENT}%6s${OPS_RESET}  ${OPS_SPINNER_COLOR}%-16s${OPS_RESET}  ${OPS_DIM}%.64s${OPS_RESET}"

# _wt_rows: picker rows "path<TAB>display", most recently active first.
_wt_rows() {  # (wpath, never path: zsh ties $path to $PATH)
  local main=$ORBIT_MAIN wpath branch ct subj label mark root tool act orig orig_label
  local -A busy origins
  while IFS=$'\t' read -r root tool; do busy[$root]=$tool; done < <(_agent_roots)
  while IFS=$'\t' read -r root orig; do origins[$root]=$orig; done < <(node "$OPS_DIR/agent_labels.mjs" origins "${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}" 2>/dev/null)
  git -C "$main" worktree list --porcelain |
    awk '/^worktree /{w=substr($0,10)} /^branch refs\/heads\//{print w "\t" substr($0,19)}' |
  while IFS=$'\t' read -r wpath branch; do
    [[ -d $wpath && $wpath != "$ORBIT_BRAINSTORM" ]] || continue   # the brainstorm space is no worktree to pick
    IFS=$'\x1f' read -r ct subj < <(git -C "$wpath" log -1 --format='%ct%x1f%s' 2>/dev/null)
    act=$(_wt_active "$wpath" "${ct:-0}")
    label=$(_branch_label "$branch")
    [[ $wpath == "$main" ]] && label="main checkout ($branch)"
    mark='  '; [[ -n ${busy[$wpath]} ]] && mark="${OPS_WARN}●${OPS_RESET} "
    if [[ $wpath == "$main" ]]; then orig_label=main
    elif [[ -n ${origins[$wpath]} ]]; then orig_label=${origins[$wpath]}
    elif [[ $wpath == */.claude/worktrees/* ]]; then orig_label=bg
    elif [[ $wpath == "$ORBIT_WT"/* ]]; then orig_label=wt
    else orig_label=other; fi
    printf "%s\t%s\t$_WT_COLS\n" "$act" "$wpath" "$mark" "$label" "$(_age "$act")" "$orig_label" "$subj"
  done | sort -t$'\t' -k1,1nr | cut -f2-
}

# _wt_preview <row-key>: right-hand pane of the picker (runs in a fresh zsh via fzf).
_wt_preview() {
  local layer root who st
  local -a infra
  case $1 in
    __task__)
      print "Opens the BACKLOG view on Ready to dispatch (tab steps through the lenses). Enter"
      print "creates or continues its worktree and pre-types Codex with the full task brief."
      print "\nFor Claude, use the task command instead: it dispatches a named background"
      print "session into claude agents." ;;
    *)
      # agents first (● running, or idle between turns), then the infra sitting here on one dim line
      while IFS=$'\t' read -r layer root who st; do
        [[ $root == "$1" ]] || continue
        if [[ $layer == infra ]]; then infra+=("$who")
        elif [[ $st == idle ]]; then print "${OPS_DIM}○ $who is idle here${OPS_RESET}"
        else print "${OPS_WARN}● $who is running here${OPS_RESET}"; fi
      done < <(_agent_layers)
      (( ${#infra} )) && print "${OPS_DIM}infra: ${(j:, :)infra}${OPS_RESET}"
      print "${OPS_DIM}${1/#$HOME/~}  ·  origin: $(_wt_origin "$1")${OPS_RESET}\n"
      git -C "$1" log --oneline --color="$OPS_GIT_COLOR" -8; print; git --no-optional-locks -C "$1" status -sb ;;
  esac
}

# _wt_list: every picker row, the "new from a backlog task" row first.
_wt_list() {
  print -r -- "__task__	${OPS_OK}＋ new worktree from a backlog task${OPS_RESET}"
  _wt_rows
}

# The ⌘3 Codex tab opens this picker once, when the tab opens, and it can sit there for hours. So it
# rebuilds its list every _WT_PICK_REFRESH seconds while the keyboard has been idle for 3 (a reload
# blocks input while tracking a row), and on ctrl-r. --track --id-nth=1 keeps the cursor on the same
# worktree path across reloads, so a row that disappears never shifts the cursor onto another one.
_WT_PICK_REFRESH=10

_wt_pick() {
  if ! command -v fzf >/dev/null; then git -C "$ORBIT_MAIN" worktree list; return; fi
  local sel cols reload pause
  cols=$(printf "$_WT_COLS" '  ' 'TASK / BRANCH' 'ACTIVE' 'FROM' 'LAST COMMIT')
  # With no matching row, tracking cannot block another tick from cancelling a slow producer.
  # Cancel an already-running timer callback too; unbinding only stops future ticks.
  # Give each load sole ownership of refresh until fzf has received its complete list.
  # Escape untracks first because fzf otherwise consumes abort to release pending tracking.
  pause="unbind(every($_WT_PICK_REFRESH))+unbind(ctrl-r)+bg-cancel"
  reload="$pause+reload-sync(source ${(q)OPS_DIR}/agents.zsh; _wt_list)"
  sel=$(_wt_list |
    ops_fzf --title worktrees --prompt worktree --size narrow \
        --header=$'● = agent running · FROM: <provider> headless = recorded run, bg = background (provider unknown), wt = made with wt\n'"$cols" \
        --keys='enter open,ctrl-r refresh,esc cancel' \
        --preview="source ${(q)OPS_DIR}/agents.zsh; _wt_preview {1}" -- \
        --delimiter=$'\t' --with-nth=2.. --track --id-nth=1 \
        --bind="start:$pause" --bind="load:rebind(every($_WT_PICK_REFRESH))+rebind(ctrl-r)" \
        --bind='esc:untrack-current+abort' \
        --bind="ctrl-r:$reload" \
        --bind="every($_WT_PICK_REFRESH):bg-transform:(( \${FZF_IDLE_TIME:-0} >= 3 )) && print -r -- ${(qq)reload}" |
    cut -f1) || return 0
  case $sel in
    '') return 0 ;;
    __task__) _task_pick codex ;;
    *) [[ -d $sel ]] || { print -u2 "wt: ${sel/#$HOME/~} is gone (cleaned up after the list was drawn); run wt again"; return 1; }
       cd "$sel" && print -P "${OPS_INFO}→ $sel${OPS_RESET}" && _agent_retitle && _agent_pretype ;;
  esac
}

# _ops_vared <plain-label> [draft] [hint]: a vared prompt on the terminal, its answer in REPLY, wherever the shell runs. Every Ops menu
# action runs in _ops_run's pipeline, a subshell, where zsh turns its line editor off and vared refuses with "ZLE not
# enabled" (setopt zle is refused there too): on 2026-10-14 MINT's description prompt failed that way, its failure
# was ignored and the task was minted without a description (BF-MV8ZQSODEG3D). Without ZLE a non-interactive zsh
# child asks instead: a shell with no terminal of its own skips that check and its vared opens /dev/tty itself
# (zsh's zle_main.c, bin_vared), so a paste keeps its line breaks and alt-enter starts a new line, as in the shell's
# own. Returns 2 when there is no terminal to ask on (a pipe, CI) and 1 when vared fails, REPLY empty either way:
# the caller says what happens then, never a silent empty answer.
_ops_vared() {
  local prompt=$1 text=${2:-} hint=${3:-}
  # vared expands prompt percent sequences. Escape the label, then mark our SGR bytes as zero-width.
  prompt="%{${OPS_BOLD}%}${prompt//\%/%%}%{${OPS_RESET}%}"
  REPLY=''
  { : </dev/tty } 2>/dev/null || return 2
  # The hint and ZLE share the terminal: the activity recorder must not echo a late hint over the editor.
  if [[ -n $hint ]]; then print -r -- "$hint" >/dev/tty || return 2; fi
  if [[ -o zle ]]; then
    vared -p "$prompt" text || return 1
  else
    text=$(zsh -f -c 'text=$2; vared -p "$1" text || exit 1; print -rn -- "$text"' zsh "$prompt" "$text" </dev/tty) || return 1
  fi
  REPLY=$text
}

# _wt_mint_desc <title> [draft]: read MINT's optional description into REPLY, whole, starting from draft (a mint
# proposal's) when given. With $VISUAL or $EDITOR set, it opens
# that editor on a temp file, the way git and gh take long text: everything above the scissors line is the
# description, byte for byte (a file without the line is taken whole), and an editor that fails cancels. Without
# one, a multi-line vared through _ops_vared (the Ops menu runs it where the shell has no line editor): a paste keeps
# its line breaks, alt-enter or ctrl-v then ctrl-j starts a new line, and a prompt that cannot be asked cancels
# the mint and names the editor route. Never a one-line fzf box: on 2026-10-11 one cut a 1 KB paste mid-word and
# the minting session built a criterion from the fragment (BF-MV3FHHWZD479). The editor gets the terminal itself:
# under the Ops menu stdout is the activity log's pipe.
_WT_MINT_SCISSORS='# ------------------------ >8 ------------------------'
_wt_mint_desc() {
  local title=$1 draft=${2:-} ed=${VISUAL:-$EDITOR} tmp file text rc
  REPLY=''
  if [[ -z ${ed//[[:space:]]/} ]]; then
    local hint="Describe it (optional): what is wrong or wanted, and what done looks like. A paste keeps its line breaks;"$'\n'"alt-enter or ctrl-v, then ctrl-j starts a new line, enter mints, enter on an empty line skips it. (Set \$EDITOR to write it in your editor.)"
    _ops_vared "description: " "$draft" "$hint"; rc=$?
    (( rc == 0 )) && return 0
    if (( rc == 2 )); then print -u2 "wt mint: no terminal to ask for the description on (set \$VISUAL or \$EDITOR to write it in your editor): cancelled"
    else print -u2 "wt mint: the description prompt ended without an answer (set \$VISUAL or \$EDITOR to write it in your editor): cancelled"; fi
    return 1
  fi
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/orbit-mint.XXXXXX") || return 1
  file=$tmp/description.md
  print -r -- "$draft"$'\n'"$_WT_MINT_SCISSORS"$'\n'"# Do not change or remove the line above: everything below it is ignored.
# Describe \"$title\": what is wrong or wanted, and what done looks like. The minting session starts
# its interview from it. Save and quit to mint; an empty description skips it; quit with an error
# (:cq in vim) to cancel." > $file
  print -P "${OPS_MUTED}describe it in ${ed//\%/%%}: save and quit to mint…${OPS_RESET}"
  if { : </dev/tty } 2>/dev/null; then eval "$ed \"\$file\"" </dev/tty >/dev/tty
  else eval "$ed \"\$file\""; fi
  rc=$?
  (( rc == 0 )) && text=$(<$file)
  rm -rf -- "$tmp"
  (( rc == 0 )) || { print -u2 "wt mint: $ed exited $rc: cancelled"; return 1; }
  text=$'\n'$text
  text=${text%%$'\n'"$_WT_MINT_SCISSORS"*}
  REPLY=${text#$'\n'}
}

# _wt_mint: ask for a task name, then an optional description, mint it through the project's mint command,
# then open a Claude minting session on the project's mint brief. The project's mint command takes
# --root <worktrees> <title>, cuts the task's worktree from origin/<base> and prints {id, branch, worktree}
# as JSON; its mintBrief command renders the session's brief from <id> <branch> <worktree> <title>
# [description], and given the description, the session starts its interview there (docs/CONFIG.md).
# Landing consent: the session asks once, in its interview, whether to land the task; it never promises to
# land it unasked, and its tab reads not landed until the task is on origin/<base>.
_wt_mint() {
  local main=$ORBIT_MAIN title desc type='' json id branch dir brief header
  local d_title='' d_desc='' d_type='' d_unreviewed='' d_origin=''
  local -a flags
  _orbit_has mint && _orbit_has mint_brief || { print -u2 "wt mint: the project's config names no mint and mintBrief commands (docs/CONFIG.md)"; return 1; }
  header="Name the task, then add an optional description. The project's mint interview opens in a new worktree and asks whether to land the task."
  if command -v fzf >/dev/null; then
    title=$(ops_fzf --title 'mint a backlog task' --prompt 'task name' --mode input \
      --header="$header" --keys='enter next,esc cancel' -- \
      --ghost='the task in a few words' ${d_title:+--query=$d_title}) || { ops_result cancelled; return 0; }
  else
    _ops_vared "new task name: " "$d_title" || { ops_result cancelled; return 0; }
    title=$REPLY
  fi
  [[ -z ${title//[[:space:]]/} ]] && { ops_result cancelled; return 0; }
  _wt_mint_desc "$title" "$d_desc" || { ops_result cancelled; return 0; }
  desc=$REPLY
  [[ -z ${desc//[[:space:]]/} ]] && desc=''   # blank = no description (the brief trims the rest)
  # Orbit's own mint command takes a work type (backlog_cli.mjs TYPES), so the id starts with its code: ask for
  # it, untyped first. A project's own mint command takes no --type, so it is not asked there.
  if [[ $ORBIT_CMD_MINT == *backlog_mint.mjs* ]] && command -v fzf >/dev/null; then
    # Like BACKLOG's producer: no Node-owned terminal modes while fzf is raw; relay diagnostics.
    type=$(node "$OPS_DIR/backlog_mint.mjs" --types </dev/null 2> >(cat >&2) | ops_fzf --title 'work type' --prompt type \
      --header="＋ $title"$'\n\n'"The id starts with its code. Enter on untyped (T) skips it." \
      --keys='enter mint,esc cancel' -- --delimiter=$'\t' ${d_type:+--query=$d_type}) || { ops_result cancelled; return 0; }
    type=${type%%$'\t'*}   # extract only after checking fzf's status; cut would hide Escape
    [[ $type == T ]] && type=''
  fi
  # The flags as separate words (zsh never splits ${type:+--type "$type"}: it would pass "--type BF" as one unknown
  # option). Orbit's mint command parses flags, so -- ends them and a title that starts with - stays the title; a
  # project's own mint command takes just --root <worktrees> <title>.
  [[ -n $type ]] && flags=(--type "$type")
  [[ $ORBIT_CMD_MINT == *backlog_mint.mjs* ]] && flags+=(--)
  print -P "${OPS_MUTED}minting: a worktree from origin/$ORBIT_BASE, its dependencies, then the backlog task…${OPS_RESET}"
  # A proposal's origin goes to the mint command (backlog_cli.mjs originOf), refused unless it is a Morse proposal's.
  json=$(ORBIT_MINT_ORIGIN=$d_origin _orbit_worktree_env mint _orbit_cmd mint --root "$ORBIT_WT" $flags "$title") || { print -u2 "wt: mint failed (see above)"; return 1; }
  [[ -n $ORBIT_MINT_DRAFT ]] && rm -f -- "$ORBIT_MINT_DRAFT"   # minted: the draft is spent
  IFS=$'\t' read -r id branch dir < <(print -r -- "$json" |
    python3 -c 'import json,sys; d=json.load(sys.stdin); print("\t".join((d["id"], d["branch"], d["worktree"])))')
  [[ -n $id && -d $dir ]] || { print -u2 "wt: unexpected mint command output: $json"; return 1; }
  print -P "${OPS_OK}✓ minted $id${OPS_RESET}  $title  ${OPS_MUTED}(${dir/#$HOME/~} on $branch)${OPS_RESET}"
  brief=$(_orbit_cmd mint_brief "$id" "$branch" "$dir" "$title" ${desc:+"$desc"}) || return 1
  _agent_tab claude "$dir" "🟠 mint $id" "ORBIT_SESSION_ROLE=scoping claude ${(q)brief}" &&
    print -P "${OPS_WARN}🟠 a minting session opened in a new tab${OPS_RESET}: answer its questions there. It asks once, in its interview, whether to land the task (landing consent: push, PR, merge queue); until it lands, the tab reads 📤 not landed" &&
    ops_result "minted $id"
}

# _wt_orphan <folder> [git common dir]: succeeds when folder is an orphaned worktree of ORBIT_MAIN, as after the main
# checkout is cloned again while its worktrees folder is kept: its .git is a file whose gitdir names
# <common dir>/worktrees/<name>, and that admin folder is missing or its own gitdir file does not point back at this
# folder's .git (git names an admin folder after the worktree's basename, so a worktree made later at the same path
# reuses the name). The admin folder held the worktree's HEAD and index, so git cannot say what an orphan's branch,
# commits or uncommitted changes were. A .git that is a folder, a link, unreadable, malformed or names another
# repository is no orphan.
_wt_orphan() {
  local dir=${1:A} common=$2 line='' target back=''
  [[ -d $dir && -f $dir/.git && ! -L $dir/.git && -r $dir/.git ]] || return 1
  [[ -n $common ]] || common=$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
  [[ -n $common ]] || return 1
  { IFS= read -r line || [[ -n $line ]] } 2>/dev/null < "$dir/.git" || return 1
  [[ $line == 'gitdir: '?* ]] || return 1
  target=${line#gitdir: }
  [[ $target == /* ]] || target=$dir/$target
  target=${target:a}
  [[ ${target:h:t} == worktrees && -n ${target:t} && ${target:h:h:A} == ${common:A} ]] || return 1
  [[ -d $target && -f $target/gitdir && -r $target/gitdir ]] || return 0
  { IFS= read -r back || [[ -n $back ]] } 2>/dev/null < "$target/gitdir"
  [[ $back == /* ]] || back=$target/$back
  [[ ${back:A} != "$dir/.git" ]]
}

# _wt_orphan_aside <orphan>: seal the orphan's .git so it names an admin folder that does not exist, then rename the
# folder to a timestamped sibling, <path>.orphaned-<YYYYMMDD-HHMMSS>, and print that path. Every file stays. The seal
# matters: a worktree made again at the old path recreates <common dir>/worktrees/<name>, and git run in the old folder
# would then read and write the new one's HEAD and index. Sealed, it is still an orphan (_wt_orphan), so WORKTREES
# lists it and `orbit wt drop` can remove it.
_wt_orphan_aside() {
  local dir=${1:A} stamp aside line target i=1
  zmodload zsh/datetime || return 1
  stamp=$(strftime '%Y%m%d-%H%M%S' $EPOCHSECONDS)
  aside=$dir.orphaned-$stamp
  while [[ -e $aside || -L $aside ]]; do aside=$dir.orphaned-$stamp-$(( i++ )); done
  { IFS= read -r line || [[ -n $line ]] } 2>/dev/null < "$dir/.git" || return 1
  target=${line#gitdir: }
  [[ $target == /* ]] || target=$dir/$target
  target=${target:a}
  { print -r -- "gitdir: ${target:h}/${target:t}.orphaned-$stamp" > "$dir/.git.sealing" &&
    mv -f -- "$dir/.git.sealing" "$dir/.git" } 2>/dev/null || { rm -f -- "$dir/.git.sealing"; return 1; }
  mv -- "$dir" "$aside" || return 1
  print -r -- "$aside"
}

# _wt_orphan_refuse <caller> <dir>: when dir is an orphaned worktree folder (_wt_orphan), say so in one line naming the
# removal command and fail, before a worktree is cut there; never moves or deletes it (removal stays the operator's).
# A path held by anything else is left to git's own error.
_wt_orphan_refuse() {
  [[ -e $2 ]] && _wt_orphan "$2" || return 0
  print -u2 "$1: ${2/#$HOME/~} is an orphaned worktree folder (its registration in ${ORBIT_MAIN/#$HOME/~} is gone); remove it with: orbit wt drop ${(q)2} (listed under WORKTREES ORPHANED)"
  return 1
}

# _wt_orphans: the orphaned worktree folders (_wt_orphan) directly under the worktrees root, one path per line. The
# brainstorm path itself is left to _bs_refresh, which moves an orphan there aside on its next open.
_wt_orphans() {
  local common d
  [[ -n $ORBIT_WT && -d $ORBIT_WT ]] || return 0
  common=$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 1
  for d in "$ORBIT_WT"/*(DN/); do
    [[ ${d:A} == ${ORBIT_BRAINSTORM:A} || ${d:A} == ${ORBIT_MAIN:A} ]] && continue
    _wt_orphan "$d" "$common" && print -r -- "${d:A}"
  done
  return 0
}

# _bs_refresh: bring the brainstorm space to origin/$ORBIT_BASE and print its path. It is one permanent
# checkout with no branch (detached HEAD), made with a plain `git worktree add`: no dependency install,
# no env links and no git hooks, because nothing is built, run or committed there. It is created
# locked with the reason in _BS_MARK, and only a worktree carrying that mark is ever reset: never the
# main checkout, a worktree made there by hand, or a folder from somewhere else. Every open fetches
# origin/$ORBIT_BASE, moves HEAD onto it (detached again even if a branch was checked out by hand) and
# discards every stray file, ignored ones included, so a session starts on exactly origin/$ORBIT_BASE
# with a clean tree. Git runs with hooks off: the space's own .husky/_ must never run. Sessions
# already open there see the newer snapshot.
# A space whose registration is gone (an orphan, _wt_orphan: the main checkout was cloned again while the worktrees
# folder was kept) is sealed and moved aside to a timestamped sibling (_wt_orphan_aside), never deleted, and the space
# is made again; a foreign folder or an unmarked worktree at the path is still refused.
_BS_MARK='ops brainstorm space'
_bs_refresh() {
  local main=$ORBIT_MAIN dir=$ORBIT_BRAINSTORM mark aside
  local -a g; g=(git -c core.hooksPath=/dev/null)
  if [[ ${dir:A} == ${main:A} || ${main:A} == ${dir:A}/* ]]; then
    print -u2 "brainstorm: the space ${dir/#$HOME/~} cannot be the main checkout or contain it"; return 1
  fi
  git -C "$main" fetch -q origin "$ORBIT_BASE" ||
    print -u2 "brainstorm: could not fetch origin/$ORBIT_BASE; using the copy fetched last"
  if [[ -e $dir ]] && _wt_orphan "$dir"; then
    aside=$(_wt_orphan_aside "$dir") || { print -u2 "brainstorm: ${dir/#$HOME/~} is an orphaned worktree but could not be moved aside"; return 1; }
    print -u2 "brainstorm: ${dir/#$HOME/~} was an orphaned worktree (its registration in ${main/#$HOME/~} is gone); moved aside to ${aside/#$HOME/~}, rebuilding the space"
  fi
  if [[ ! -e $dir ]]; then
    git -C "$main" worktree unlock "$dir" 2>/dev/null   # a space deleted by hand: free its registration
    git -C "$main" worktree prune
    mkdir -p "${dir:h}" &&
      $g -C "$main" worktree add -q --detach --lock --reason "$_BS_MARK" "$dir" origin/$ORBIT_BASE >&2 || return 1
  fi
  mark=$(git -C "$main" worktree list --porcelain | awk -v wt="${dir:A}" '
    $1 == "worktree" { cur = substr($0, 10) } $1 == "locked" && cur == wt { print substr($0, 8); exit }')
  if [[ $mark != "$_BS_MARK" || $(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) != "${dir:A}" ]]; then
    print -u2 "brainstorm: ${dir/#$HOME/~} is not the brainstorm space (a worktree of ${main/#$HOME/~} locked \"$_BS_MARK\"); move it aside and retry"
    return 1
  fi
  $g -C "$dir" checkout -q -f --detach origin/$ORBIT_BASE && $g -C "$dir" reset -q --hard &&
    $g -C "$dir" clean -q -ffdx || return 1
  print -r -- "$dir"
}

# _bs_tmp: a new temporary folder for a Codex seedling (the kind brainstorm.mjs seedlingTmp makes: a private
# orbit-seedling-* folder), made here and passed as --tmp, so the launcher can remove it (_bs_discard) when the launch
# is refused or its tab never opens. Once the tab runs, the tab removes it as soon as Codex exits.
_bs_tmp() { mktemp -d "${TMPDIR:-/tmp}/orbit-seedling-XXXXXXXX"; }

# _bs_discard <tmp> <backlog worktree> <mark>: a seedling launch refused, or whose tab never opened, leaves nothing
# behind: its temporary folder goes (command rm: an alias or a function named rm does not stand in), and so does the
# backlog worktree this launch cut (mark "new<TAB><commit>", from the cut; empty for a reused one) while untouched,
# with its new branch (_task_uncut). It is unlocked first, since git keeps a locked worktree; one with work stays locked.
_bs_discard() {
  local tmp=$1 bwt=$2 mark=$3 branch sha
  [[ -n $tmp ]] && command rm -rf -- "$tmp"
  [[ -n $mark && -n $bwt && -d $bwt ]] || return 0
  sha=${mark#*$'\t'}
  branch=$(git -C "$bwt" symbolic-ref -q --short HEAD) || return 0
  [[ $(git -C "$bwt" rev-parse HEAD 2>/dev/null) == "$sha" && -z $(git -C "$bwt" status --porcelain 2>/dev/null) ]] || return 0
  git -C "$ORBIT_MAIN" worktree unlock "$bwt" 2>/dev/null
  _task_uncut "$bwt" "$branch" "$mark"
}

# _bs_model: the Claude model a brainstorm runs on (brainstorm.model in the project's config; brainstorm.mjs).
_bs_model() { node "$OPS_DIR/brainstorm.mjs" model --main "$ORBIT_MAIN" 2>/dev/null || print opus; }

# _bs_engine_preview <claude|codex>: the model-choice pane of BRAINSTORM.
_bs_engine_preview() {
  case $1 in
    claude) print "${OPS_WARN}🟠 Claude on $(_bs_model)${OPS_RESET}" ;;
    codex) print "${OPS_SPINNER_COLOR}🟣 Codex at high reasoning${OPS_RESET}" ;;
  esac
  print "The session can write Markdown in the ideas folder."
  if [[ $ORBIT_BACKLOG_BUILTIN == 1 ]]; then
    print "It can also write tasks in its assigned backlog worktree."
  fi
  case $1 in
    codex) print "Its shell writes scratch files of any kind in a temporary folder of its own (TMPDIR),\nremoved when Codex exits." ;;
    claude) print "Its shell writes scratch files of any kind in the sandbox's temporary folder (TMPDIR)." ;;
  esac
  print "\nBoth have the open web and context7, read everything but credential files, get the"
  print "project's MCP servers read-only (brainstorm.mcpServers in its Orbit config), and the"
  print "other model gives Socrates on request."
}

# _wt_pm: Ops → PM (single front door). Pick a harness (Claude, Codex or Antigravity)
# and open a temporal Project Manager session in a Ghostty tab (or current shell outside Ghostty).
_wt_pm() {
  local provider out title cmd
  if [[ -n $1 && $1 == (claude|codex|antigravity) ]]; then
    provider=$1; shift
  elif command -v fzf >/dev/null; then
    provider=$(printf '%s\t%s\n' \
      claude "${OPS_WARN}🟠 Claude (""$(_bs_model)"")${OPS_RESET}" \
      codex "${OPS_SPINNER_COLOR}🟣 Codex${OPS_RESET}" \
      antigravity "${OPS_INFO}🔷 Antigravity (agy)${OPS_RESET}" |
      ops_fzf --title 'PM front door · choose harness' --prompt harness \
        --header="🧭 PM · $ORBIT_PROJECT (temporal fresh session, no yolo bypass, full view + web/browser)" \
        --keys='enter open,esc cancel' -- --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
  else
    _ops_vared "claude, codex or antigravity: " || { ops_result cancelled; return 0; }
    provider=$REPLY
  fi
  [[ $provider == (claude|codex|antigravity) ]] || { ops_result cancelled; return 0; }
  if _in_ghostty; then
    out=$(node "$OPS_DIR/pm.mjs" --provider "$provider" --print-cmd --record-session "$@") || return 1
    title=${out%%$'\n'*}; cmd=${out#*$'\n'}
    _agent_tab "$provider" "$ORBIT_MAIN" "$title" "$cmd" &&
      print -P "${OPS_WARN}🧭 PM front door opened in a new tab${OPS_RESET} ($provider)" &&
      ops_result "opened PM with $provider in a new tab"
  elif [[ -r /dev/tty && -w /dev/tty ]]; then
    node "$OPS_DIR/pm.mjs" --provider "$provider" "$@" </dev/tty >/dev/tty 2>&1
  else
    node "$OPS_DIR/pm.mjs" --provider "$provider" "$@"
  fi
}

# _wt_brainstorm: Ops → BRAINSTORM. Ask for a topic and a model, refresh the
# brainstorm space, then open the session in a new tab on the command brainstorm.mjs builds:
# a sandbox with the open web that writes .md files in the ideas folder (and, on the built-in backlog, in its backlog
# worktree's backlog folder) and, for Codex, any file in its own temporary folder, on the brief brainstorm_brief.mjs
# renders. A refused launch, or a tab that never opens, removes the folder and the worktree it cut (_bs_discard). Several brainstorm tabs share the space (AGENT_SHARE in that command); the
# one-agent-per-worktree guard holds everywhere else.
_wt_brainstorm() {
  local topic agent dir sha out note title cmd bwt rows selected saved made='' tmp=''
  local -a backlog_wt note_arg tmp_arg
  if command -v fzf >/dev/null; then
    rows=$(node "$OPS_DIR/brainstorm.mjs" rows --main "$ORBIT_MAIN" --dir "$ORBIT_BRAINSTORM" --ideas "$ORBIT_IDEAS") || return 1
    if [[ $rows == *$'\n'* ]]; then
      # The picker filters on typed text, so its opener is a chord (a bare o fired on every o typed). Typing a
      # topic no row matches and pressing enter prints the query (no tab, --exact so an old topic is only a
      # substring match): that names the new seedling and skips the topic box.
      selected=$(print -r -- "$rows" | ops_fzf --title 'recent seedlings' --prompt seedling \
        --header='SEEDLING (brainstorm): resume a recent idea, or type a new topic and press enter' --keys='enter continue,ctrl-o open file,esc cancel,ctrl-r review split,ctrl-l launch split,ctrl-e child results' -- \
        --bind="ctrl-o:transform-header:node ${(q)OPS_DIR}/open_file.mjs --bar {1}" --bind=enter:accept-or-print-query --exact \
        --bind='ctrl-r:print(review-split)+accept' --bind='ctrl-l:print(launch-split)+accept' --bind='ctrl-e:print(review-results)+accept' \
        --delimiter=$'\t' --with-nth=2 --no-sort)
      [[ -n $selected ]] || { ops_result cancelled; return 0; }
      if [[ $selected == review-results$'\n'* ]]; then
        selected=${selected#*$'\n'}; selected=${selected%%$'\t'*}
        [[ $selected != __new__ ]] || { ops_result 'select a saved parent to review its children'; return 0; }
        node "$OPS_DIR/seedling_split_results.mjs" show "$ORBIT_MAIN" "$selected"
        return
      fi
      if [[ $selected == launch-split$'\n'* ]]; then
        selected=${selected#*$'\n'}; selected=${selected%%$'\t'*}
        [[ $selected != __new__ ]] || { ops_result 'select a saved parent to launch its approved split'; return 0; }
        _wt_seedling_split_launch "$selected"
        return
      fi
      if [[ $selected == review-split$'\n'* ]]; then
        selected=${selected#*$'\n'}; selected=${selected%%$'\t'*}
        [[ $selected != __new__ ]] || { ops_result 'select a saved parent to review'; return 0; }
        local result
        result=$(node "$OPS_DIR/seedling_split_review.mjs" "$ORBIT_MAIN" "$selected") || return 1
        print -r -- "$result"
        ops_result "$result"
        return 0
      fi
      if [[ $selected != *$'\t'* ]]; then
        topic=$selected
      elif [[ ${selected%%$'\t'*} != __new__ ]]; then
        selected=${selected%%$'\t'*}
        saved=$(node "$OPS_DIR/brainstorm.mjs" note --note "$selected" --main "$ORBIT_MAIN" --ideas "$ORBIT_IDEAS") || return 1
        topic=${saved%%$'\n'*}; bwt=''
        [[ $saved == *$'\n'* ]] && bwt=${saved#*$'\n'}
        note_arg=(--note "$selected")
      fi
    fi
  fi
  if [[ -n $topic ]]; then
    : # the recent note supplied its topic
  elif command -v fzf >/dev/null; then
    topic=$(ops_fzf --title 'brainstorm an idea' --prompt topic --mode input \
      --header="$(_ops_preview __brainstorm__)" --keys='enter next,esc cancel' -- \
      --ghost='the idea in a few words') || { ops_result cancelled; return 0; }
  else
    _ops_vared "brainstorm topic: " || { ops_result cancelled; return 0; }
    topic=$REPLY
  fi
  [[ -z ${topic//[[:space:]]/} ]] && { ops_result cancelled; return 0; }
  if command -v fzf >/dev/null; then
    agent=$(printf '%s\t%s\n' claude "${OPS_WARN}🟠 Claude (""$(_bs_model)"")${OPS_RESET}" codex "${OPS_SPINNER_COLOR}🟣 Codex (high reasoning)${OPS_RESET}" |
      ops_fzf --title 'who thinks it through' --prompt agent --header="💡 $topic" --keys='enter open,esc cancel' \
          --preview="source ${(q)OPS_DIR}/agents.zsh; _bs_engine_preview {1}" -- \
          --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
  else
    _ops_vared "claude or codex: " || { ops_result cancelled; return 0; }
    agent=$REPLY
  fi
  [[ $agent == (claude|codex) ]] || { ops_result cancelled; return 0; }
  print -P "${OPS_MUTED}refreshing the brainstorm space to origin/$ORBIT_BASE…${OPS_RESET}"
  dir=$(_bs_refresh) || { print -u2 "brainstorm: could not prepare ${ORBIT_BRAINSTORM/#$HOME/~}"; return 1; }
  sha=$(git -C "$dir" rev-parse --short HEAD)
  # On Orbit's built-in backlog: a chore/mint-brainstorm-<slug> worktree whose backlog dir the session may write,
  # cut here, outside the sandbox, locked orbit:brainstorm=<slug> (foreign to the yolo guard; _wt_clean releases
  # it once its seedling has exited). brainstorm.mjs backlog-wt prints nothing for any other backlog.
  if [[ -z $bwt ]]; then
    bwt=$(_orbit_worktree_env brainstorm node "$OPS_DIR/brainstorm.mjs" backlog-wt --main "$ORBIT_MAIN" --root "$ORBIT_WT" --topic "$topic") ||
      { print -u2 "brainstorm: could not cut the backlog worktree"; return 1; }
    [[ -n $bwt ]] && made=new$'\t'$(git -C "$bwt" rev-parse HEAD)   # this launch's cut: a refusal removes it
  fi
  [[ -n $bwt ]] && backlog_wt=(--backlog-wt "$bwt")
  if [[ $agent == codex ]]; then
    tmp=$(_bs_tmp) || { print -u2 "brainstorm: could not make a temporary folder"; _bs_discard '' "$bwt" "$made"; return 1; }
    tmp_arg=(--tmp "$tmp")
  fi
  out=$(node "$OPS_DIR/brainstorm.mjs" command "$agent" --topic "$topic" --dir "$dir" --main "$ORBIT_MAIN" \
    --wt "$ORBIT_WT" --sha "$sha" "${tmp_arg[@]}" --ideas "$ORBIT_IDEAS" "${backlog_wt[@]}" "${note_arg[@]}") ||
    { _bs_discard "$tmp" "$bwt" "$made"; return 1; }
  note=${out%%$'\n'*}; out=${out#*$'\n'}; title=${out%%$'\n'*}; cmd=${out#*$'\n'}
  _agent_tab "$agent" "$dir" "$title" "$cmd" || { _bs_discard "$tmp" "$bwt" "$made"; return 1; }
  print -P "${OPS_WARN}💡 a seedling opened in a new tab${OPS_RESET} on $sha; its idea note: ${note/#$HOME/~}" &&
    { [[ -z $bwt ]] || print -P "${OPS_MUTED}its backlog changes go to ${bwt/#$HOME/~}; on exit the host lints, commits and pushes them (yolo: merge when checks pass; otherwise one question, then a pull request to $ORBIT_BASE); NOT LANDED warns if landing fails, is declined or is refused${OPS_RESET}"; } &&
    ops_result "opened with $agent in a new tab"
}

# _wt_seedling_split_launch <note>: Ops → SEEDLING ctrl-l. Admit the saved root parent's approved split
# (seedling_split_launch.mjs: the project's brainstorm.splitMaxChildren, capacity and headroom), then for each
# reserved child: claim it (saved as starting before any tab), open its tab and record the result. A child runs in
# a checkout pinned at the approved SHA and writes only its private result folder: no backlog worktree or landing.
# A Codex child's temporary folder is made at the claim and recorded there: a refused claim, or open-failed, removes it.
# A held split prints its reason and starts nothing; pressing ctrl-l again replays the admission and recovers by
# launch identity, never opening a claimed child twice.
_wt_seedling_split_launch() {
  local note=$1 split=$OPS_DIR/seedling_split_launch.mjs out child provider dir title term launch
  if ! _in_ghostty; then
    print -u2 'seedling split: children open as Ghostty tabs; run Ops in Ghostty to launch them'
    ops_result 'split not launched: not in Ghostty'; return 1
  fi
  out=$(node "$split" admit "$ORBIT_MAIN" "$note") || { ops_result 'split held: zero children started'; return 1; }
  [[ $out == *'already admitted'* ]] && print -r -- "${out%%$'\n'*}"
  for child in ${(f)"$(node "$split" waiting "$ORBIT_MAIN" "$note")"}; do
    out=$(node "$split" claim "$ORBIT_MAIN" "$note" "$child") || continue
    provider=${out%%$'\n'*}; out=${out#*$'\n'}; dir=${out%%$'\n'*}; out=${out#*$'\n'}
    title=${out%%$'\n'*}; out=${out#*$'\n'}; term=${out%%$'\n'*}; out=${out#*$'\n'}
    launch=${out%%$'\n'*}; out=${out#*$'\n'}
    if _agent_tab "$provider" "$dir" "$title" "$out" "$term"; then
      node "$split" opened "$ORBIT_MAIN" "$note" "$child" "$launch" >/dev/null
    else
      node "$split" open-failed "$ORBIT_MAIN" "$note" "$child" "$launch" >/dev/null
    fi
  done
  out=$(node "$split" status "$ORBIT_MAIN" "$note") || return 1
  print -r -- "$out"
  ops_result "${${(f)out}[2]}"
}

# Scroll bindings for views that manage their own fzf preview viewport.
_wt_preview_scroll_bindings() {
  local state=$1 only=$2 key move out='' cmd
  cmd="node ${(q)OPS_DIR}/preview_scroll.mjs move ${(q)state} {1}"
  for key move in shift-up up shift-down down preview-scroll-up wheel-up preview-scroll-down wheel-down \
      shift-page-up page-up shift-page-down page-down ctrl-home top ctrl-end bottom; do
    out+="${out:+,}${key}:transform($cmd $move ${(q)only})"
  done
  print -r -- "$out"
}

# _wt_batch_status: one read-only run browser, also wt chain --browse. Its tick reloads only
# when a run's log or run.json changed (chain_watch.mjs --changed); load rearms refresh after publication.
_wt_batch_status() {
  local runs=${CHAIN_RUNS_DIR:-$ORBIT_MAIN/.orbit/chain} draw rows row probe stamp pause
  local -a first rest
  draw="node ${(q)OPS_DIR}/chain_watch.mjs --runs ${(q)runs}"
  if [[ ! -t 1 && $OPS_ASSUME_TTY != 1 ]] || ! command -v fzf >/dev/null; then
    eval "$draw --rows" | cut -f2-
  else
    local -x FORCE_COLOR=${FORCE_COLOR-1}
    stamp=$(mktemp "${TMPDIR:-/tmp}/orbit-run-history.XXXXXX") || return 1
    probe="$draw --changed --stamp ${(q)stamp}"
    pause='unbind(every(3))+unbind(ctrl-r)+bg-cancel'
    {
      eval "$probe" >/dev/null   # the rows below are as new as this stamp
      rows=$(eval "$draw --rows") || return 1
      for row in ${(f)rows}; do
        if [[ -n $1 && ${row%%$'\t'*} == "$1" ]]; then first+=("$row"); else rest+=("$row"); fi
      done
      { print -rl -- "${first[@]}" "${rest[@]}" | ops_fzf --title 'run history' --mode view --size wide \
        --keys='ctrl-r refresh,esc q enter or ← back' \
        --preview="$draw --detail {1} | node ${(q)OPS_DIR}/preview_scroll.mjs render ${(q)stamp}.scroll {1}" -- \
        --delimiter=$'\t' --with-nth=2.. --no-sort --track --id-nth=1 \
        --bind="$(_wt_preview_scroll_bindings "$stamp.scroll")" \
        --bind="start:$pause" --bind='load:rebind(every(3))+rebind(ctrl-r)' \
        --bind='esc:untrack-current+abort' \
        --bind="ctrl-r:$pause+reload-sync($draw --rows)+refresh-preview" --bind="every(3):bg-transform:$probe" \
        --bind='enter:abort,q:abort,left:abort'; } >/dev/null
    } always { rm -f -- "$stamp" "$stamp.scroll" "$stamp.scroll.tmp" "$stamp.scroll.lock"; }
  fi
  ops_result viewed
}

# _wt_dirty <path>: a dirty blocker (<modified> <untracked> <matching> <total> <reason>),
# or nothing when every changed file is on the base in both the index and working tree.
# Node preserves NUL-delimited paths; Git applies this worktree's attributes and filters.
# Any unreadable input fails closed. Bounds also cover blobs that a diff would otherwise read.
_wt_dirty() {
  node --input-type=module - "$1" "origin/$ORBIT_BASE" <<'NODE'
import { spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
const [dir, ref] = process.argv.slice(2);
const run = (...args) => {
  const r = spawnSync('git', ['--no-optional-locks', '--literal-pathspecs', '-c', 'core.fileMode=true', '--git-dir', join(dir, '.git'), '--work-tree', dir, ...args],
    { encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024 });
  if (r.error || r.status === null) throw Error('git failed');
  return r;
};
const git = (...args) => { const r = run(...args); if (r.status !== 0) throw Error('git failed'); return r.stdout; };
try {
  const base = git('rev-parse', '--verify', `${ref}^{commit}`).trim();
  const status = git('status', '--porcelain=v2', '-z', '--untracked-files=all', '--no-renames');
  if (status.includes('\ufffd')) throw Error('path encoding cannot be verified');
  const paths = status.split('\0').filter(Boolean).map(row => {
    if (row.startsWith('? ')) return { path: row.slice(2), untracked: true };
    const m = /^1 (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (.*)$/s.exec(row);
    if (!m) throw Error('unmerged or malformed status');
    return { path: m[8], submodule: m[2] !== 'N...' };
  });
  const unt = paths.filter(p => p.untracked).length, mod = paths.length - unt;
  let matching = 0;
  const keep = reason => console.log(`dirty\x1f${mod} ${unt} ${matching} ${paths.length} ${reason}`);
  const flags = git('ls-files', '-v', '-z');
  if (flags.split('\0').some(row => /^[a-zS] /.test(row))) {
    keep('assume-unchanged or skip-worktree flag');
  } else if (paths.length > 256) {
    keep('over 256 changed paths');
  } else {
    let bytes = 0;
    const entries = paths.map(p => {
      let stat;
      try { stat = lstatSync(join(dir, p.path)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      const tree = git('ls-tree', '-z', base, '--', p.path).split('\0').filter(Boolean);
      const entry = tree.length === 1 ? /^(\d+) (\w+) ([0-9a-f]+)\t/.exec(tree[0]) : null;
      const index = git('ls-files', '--stage', '-z', '--', p.path).split('\0').filter(Boolean);
      bytes += stat?.size ?? 0;
      const blobs = new Set(entry?.[2] === 'blob' ? [entry[3]] : []);
      for (const row of index) {
        const m = /^(\d+) ([0-9a-f]+) 0\t/.exec(row);
        if (!m) throw Error('unmerged index');
        if (m[1] !== '160000') blobs.add(m[2]);
      }
      for (const blob of blobs) bytes += Number(git('cat-file', '-s', blob).trim());
      return { ...p, stat, entry };
    });
    if (bytes > 16 * 1024 * 1024) keep('over 16 MiB of changed content');
    else {
      for (const p of entries) {
        if (p.submodule) continue;
        if (p.untracked) {
          if (!p.stat?.isFile() || p.entry?.[2] !== 'blob') continue;
          const mode = p.stat.mode & 0o100 ? '100755' : '100644';
          if (p.entry[1] !== mode) continue;
          if (git('hash-object', '--path', p.path, '--', join(dir, p.path)).trim() === p.entry[3]) matching++;
        } else {
          const work = run('diff', '--no-ext-diff', '--no-textconv', '--quiet', base, '--', p.path);
          const index = run('diff', '--cached', '--no-ext-diff', '--no-textconv', '--quiet', base, '--', p.path);
          if (work.status > 1 || index.status > 1) throw Error('diff failed');
          if (work.status === 0 && index.status === 0) matching++;
        }
      }
      if (matching !== paths.length) keep('content or mode differs');
    }
  }
} catch { process.exitCode = 1; }
NODE
}

# Read a registered tree from the viewer's own directory. Its .git file identifies
# the linked index and HEAD; Git must never take the viewer into the agent's cwd.
_wt_read_git() {
  local dir=$1; shift
  if (( preview )); then git --no-optional-locks --git-dir="$dir/.git" --work-tree="$dir" "$@"
  else GIT_OPTIONAL_LOCKS=0 git -C "$dir" "$@"; fi
}

# _wt_landed <dir> <branch> <merged PR records>: ancestry, exact merged PR head, or
# identical changed paths since one merge-base. The caller supplies no PR records unattended.
# Compare trees (including modes), with literal NUL-delimited paths and no external diff.
_wt_landed() {
  local dir=$1 branch=$2 prs=$3 head base bases paths p k seen=0
  head=$(_wt_read_git "$dir" rev-parse --verify HEAD^{commit} 2>/dev/null) || return 1
  base=$(_wt_read_git "$dir" rev-parse --verify "origin/$ORBIT_BASE^{commit}" 2>/dev/null) || return 1
  _wt_read_git "$dir" merge-base --is-ancestor "$head" "$base" 2>/dev/null && return 0
  [[ -n $branch ]] || return 1
  for k in ${=prs}; do [[ ${k#*:} == "$head" ]] && return 0; done
  [[ $(_wt_read_git "$dir" rev-parse --is-shallow-repository 2>/dev/null) == false ]] || return 1
  bases=$(_wt_read_git "$dir" merge-base --all "$head" "$base" 2>/dev/null) || return 1
  [[ -n $bases && $bases != *$'\n'* ]] || return 1
  paths=$(mktemp "${TMPDIR:-/tmp}/wt-landed.XXXXXX") || return 1
  {
    _wt_read_git "$dir" diff --no-ext-diff --no-textconv --ignore-submodules=none --no-renames --name-only -z "$bases" "$head" -- > "$paths" 2>/dev/null || return 1
    while IFS= read -r -d '' p; do
      seen=1
      _wt_read_git "$dir" --literal-pathspecs diff --no-ext-diff --no-textconv --ignore-submodules=none --quiet "$head" "$base" -- "$p" 2>/dev/null || return 1
    done < "$paths"
    (( seen ))
  } always { rm -f "$paths"; }
}

# Keep commits reachable before retiring a branch whose HEAD is not on the base.
# Compare-and-swap never replaces unrelated saved history; collisions get a commit suffix.
_wt_keep_landed() {
  local dir=$1 branch=$2 head=$3 ref old rc suffix
  for suffix in '' "-${head[1,12]}" "-$head"; do
    ref="refs/orbit/landed/$branch$suffix"
    git -C "$dir" show-ref --verify --quiet "$ref"; rc=$?
    old=''
    if (( rc == 0 )); then
      old=$(git -C "$dir" rev-parse --verify "$ref" 2>/dev/null) || return 1
      git -C "$dir" merge-base --is-ancestor "$old" "$head" 2>/dev/null || continue
    elif (( rc != 1 )); then return 1; fi
    # A symbolic saved ref must never redirect this write into another branch.
    git -C "$dir" update-ref --no-deref "$ref" "$head" "$old" 2>/dev/null && return 0
    return 1
  done
  return 1
}

# Detached HEADs have no branch to preserve their history. Only remote refs and tags may
# vouch for it: --all would let disposable per-worktree refs (or another detached HEAD) do so.
_wt_detached() {
  local dir=$1 admin marker log orig unique st; local -a commits
  [[ ${dir:A} == ${ORBIT_WT:A}/* || ${dir:A} == ${ORBIT_MAIN:A}/.claude/worktrees/* ]] ||
    { print 'outside Orbit worktree roots'; return; }
  admin=$(_wt_read_git "$dir" rev-parse --absolute-git-dir 2>/dev/null) || { print 'cannot read git directory'; return; }
  for marker in rebase-merge rebase-apply sequencer MERGE_HEAD BISECT_LOG modules; do
    [[ -e $admin/$marker || -L $admin/$marker ]] && { print -r -- "in-progress or preserved state: $marker"; return; }
  done
  _wt_read_git "$dir" merge-base --is-ancestor HEAD "origin/$ORBIT_BASE" 2>/dev/null ||
    { print 'HEAD is not on the base'; return; }
  st=$(_wt_read_git "$dir" status --porcelain=v2 -z --untracked-files=all --no-renames 2>/dev/null) ||
    { print 'cannot read git status'; return; }
  [[ -z $st ]] || { print 'tree is not clean'; return; }
  [[ -s $admin/logs/HEAD ]] || { print 'HEAD reflog is missing or empty'; return; }
  # Include both ends of each reflog entry, including the old side of its oldest entry.
  log=$(awk 'NF < 2 {exit 1} {for (i=1; i<=2; i++) {if ($i !~ /^[0-9a-f]+$/ || (length($i) != 40 && length($i) != 64)) exit 1; if ($i !~ /^0+$/) print $i}}' "$admin/logs/HEAD") ||
    { print 'cannot read HEAD reflog'; return; }
  commits=("${(@f)log}")
  [[ -n $log ]] || { print 'HEAD reflog is missing or empty'; return; }
  if [[ -e $admin/ORIG_HEAD || -L $admin/ORIG_HEAD ]]; then
    orig=$(_wt_read_git "$dir" rev-parse --verify ORIG_HEAD^{commit} 2>/dev/null) || { print 'cannot read ORIG_HEAD'; return; }
    commits+=("$orig")
  fi
  unique=$(_wt_read_git "$dir" rev-list ${(u)commits} --not --remotes --tags 2>/dev/null) ||
    { print 'cannot verify reflog reachability'; return; }
  [[ -z $unique ]] || { print 'HEAD reflog or ORIG_HEAD holds commits on no remote or tag'; return; }
  return 0
}

# _wt_times <path>: "edited<TAB>commit<TAB>merged" ages for the clean-up preview.
#   edited = newest of the uncommitted files and the index; commit = last commit;
#   merged = when the merge that brought HEAD into origin/$ORBIT_BASE landed, plus its PR number.
# A field it cannot read is -: CLEAN UP renames worktrees into the trash while the view's preview still scans
# them, so every call here is silent and a reading that fails part-way prints no error.
_wt_times() {
  local w=$1 head ct f t newest mc sub edited merged rc
  local -a mtimes
  zmodload -F zsh/stat b:zstat 2>/dev/null
  head=$(_wt_read_git "$w" rev-parse HEAD 2>/dev/null) || { print -r -- "-"$'\t'"-"$'\t'"-"; return; }
  ct=$(_wt_read_git "$w" log -1 --format=%ct 2>/dev/null)
  zstat -A mtimes +mtime -- "$(_wt_read_git "$w" rev-parse --absolute-git-dir 2>/dev/null)/index" 2>/dev/null
  newest=$mtimes[1]
  for f in ${(f)"$(_wt_read_git "$w" status --porcelain 2>/dev/null | cut -c4- | grep -v '^\.husky/_')"}; do
    if zstat -A mtimes +mtime -- "$w/${f%/}" 2>/dev/null; then
      t=$mtimes[1]; (( t > newest )) && newest=$t
    fi
  done
  edited=$(_age "$newest")
  _wt_read_git "$w" merge-base --is-ancestor HEAD origin/$ORBIT_BASE 2>/dev/null; rc=$?
  if (( rc == 1 )); then merged='not yet'
  elif (( rc )); then merged='-'   # the worktree is gone (or unreadable): neither answer
  elif _wt_read_git "$w" rev-list --first-parent -n 4000 origin/$ORBIT_BASE 2>/dev/null | grep -qx "$head"; then merged='no own work'
  else
    mc=$(_wt_read_git "$w" log origin/$ORBIT_BASE --merges --ancestry-path --reverse --format='%ct%x1f%s' "$head"..origin/$ORBIT_BASE 2>/dev/null | head -1)
    sub=${mc#*$'\x1f'}
    merged="$(_age "${mc%%$'\x1f'*}")"   # - when the lookup found nothing
    [[ $sub =~ 'pull request #([0-9]+)' ]] && merged+=" #$match[1]"
  fi
  print -r -- "$edited"$'\t'"$(_age "$ct")"$'\t'"$merged"
}

# _wt_tasks <path> <branch> [jobs]: the backlog task ids worked on in a worktree, space separated:
# the id in the branch or folder name, ids its unmerged commits claim, and the ids of any live
# Agent View job whose session folder is this worktree (jobs = _agent_jobs output). A commit that changes
# at least one file, and only task files ($ORBIT_BACKLOG_DIR/<type>-<id>.md, archive included), claims the
# ids its message names whose files it changes: a commit that only mentions a task gives no hold on it.
# Every other commit (any other file changed, an empty or a merge commit) claims every id its message
# names. The same rule as commitClaims in lib/backlog-index.mjs (BF-MWYBSBJVBYLC).
_wt_tasks() {
  local w=$1 b=$2 jobs=$3 enc=${1//[^A-Za-z0-9]/-} proj jids line commits gitdir backend rebased original tip
  local claimed msg file dir=${ORBIT_BACKLOG_DIR:-} id
  local -a ids f tips=(HEAD) toks files
  integer i
  [[ $b =~ "(^|/)(${(L)_task_codes})-([0-9a-z]{12})(-|$)" ]] && ids+=("${(U)match[2]}-${(U)match[3]}")
  [[ ${w:t} =~ "^(${(L)_task_codes})-([0-9a-z]{12})(-|$)" ]] && ids+=("${(U)match[1]}-${(U)match[2]}")
  gitdir=$(_wt_read_git "$w" rev-parse --absolute-git-dir) || return $?
  for backend in rebase-merge rebase-apply; do
    [[ -e $gitdir/$backend/head-name ]] || continue   # git am is not a rebase
    rebased=$(cat "$gitdir/$backend/head-name") || return $?
    original=$(cat "$gitdir/$backend/orig-head") || return $?
    [[ -n $original ]] || { print -u2 -r -- "cannot read commits in $w: empty rebase original tip"; return 1; }
    if [[ $rebased == refs/heads/* ]]; then
      rebased=${rebased#refs/heads/}
      [[ $rebased =~ "(^|/)(${(L)_task_codes})-([0-9a-z]{12})(-|$)" ]] && ids+=("${(U)match[2]}-${(U)match[3]}")
    fi
    tips+=("$original")
    break
  done
  # Check git separately: grep finding no task ids is a successful empty read.
  commits=$(
    local err rc
    for tip in "${tips[@]}"; do
      { err=$(_wt_read_git "$w" log -z --no-renames --name-only --format='%x00%s%n%b' "origin/$ORBIT_BASE..$tip" 2>&1 >&3) } 3>&1
      rc=$?
      if (( rc != 0 )); then
        [[ -d $w ]] && print -u2 -r -- "cannot read commits in $w: ${err:-git exited $rc without a reason}"
        return $rc
      fi
    done
    return 0
  ) || return $?
  # Per commit: an empty token (the format's leading NUL), the message, then each changed file. What each commit
  # claims goes to one grep, in log order: its whole message, or only the ids of the task files it changes that
  # its message names.
  toks=("${(@ps:\0:)commits}")
  for (( i = 1; i < $#toks; )); do
    [[ -z ${toks[i]} ]] || { (( i++ )); continue; }
    msg=${toks[i+1]} files=() file=x
    for (( i += 2; i <= $#toks && ${#toks[i]}; i++ )); do files+=("${toks[i]#$'\n'}"); done
    for file in "${files[@]}"; do
      [[ -n $dir && ${file:t} =~ '^[a-z]{1,3}-[0-9a-z]{12}\.md$' && ( ${file:h} == "$dir" || ${file:h} == "$dir/archive" ) ]] || { file=; break; }
    done
    if (( $#files )) && [[ -n $file ]]; then
      for file in "${files[@]}"; do
        id=${(U)${file:t}%.md}
        [[ $msg =~ "(^|[^A-Za-z0-9_])$id([^A-Za-z0-9_]|\$)" ]] && claimed+="$id"$'\n'
      done
    else claimed+="$msg"$'\n'; fi
  done
  ids+=(${(f)"$(print -r -- "$claimed" | grep -oE "\b(${_task_codes})-[0-9A-Z]{12}\b")"})
  while IFS= read -r line; do
    f=("${(@ps:\t:)line}"); proj=$f[1] jids=$f[2]
    [[ -n $proj && $proj == "$enc" ]] && ids+=(${=jids})
  done <<< "$jobs"
  print -r -- ${(u)ids}
}

# _wt_stop <session id...>: stop finished Agent View sessions before their worktree is removed.
_wt_stop() { local id; for id; do command claude stop "$id" >/dev/null 2>&1 || return 1; done; }

# _wt_signal <signal> <pid> and _wt_alive <pid>: the only places wt clean signals or probes a process. The
# tests replace both, and OPS_NO_SIGNAL (set in every test fixture) makes _wt_signal refuse outright.
_wt_signal() { [[ -z $OPS_NO_SIGNAL ]] && kill -s "$1" "$2" 2>/dev/null; }
_wt_alive() { kill -0 "$1" 2>/dev/null; }

# _wt_whois <pid>: "<parent pid><TAB><command><TAB><working folder>" of a live process (_wt_end's checks).
_wt_whois() {
  local ppid comm cwd utf8=C.UTF-8
  [[ $OSTYPE == darwin* ]] && utf8=en_US.UTF-8
  read -r ppid comm <<< "$(ps -o ppid=,comm= -p "$1" 2>/dev/null)"
  [[ -n $ppid ]] || return 1
  # C escapes non-ASCII paths; a failed query supplies no identity, even if it printed partial rows.
  cwd=$(LC_ALL=$utf8 lsof -a -p "$1" -d cwd -Fn 2>/dev/null) || cwd=''
  print -r -- "$ppid"$'\t'"${comm:t}"$'\t'"$(print -r -- "$cwd" | sed -n 's/^n//p')"
}

# _ghostty_close <terminal id> <folder>: close that Ghostty terminal (and so its tab, when it is the tab's only
# one), but only while its shell's working directory is the folder or inside it. Succeeds when it closed it.
_ghostty_close() {
  osascript -e 'on run argv' -e 'tell application "Ghostty"' -e 'set t to terminal id (item 1 of argv)' \
    -e 'set d to working directory of t' \
    -e 'if d is not (item 2 of argv) and d does not start with ((item 2 of argv) & "/") then return "kept"' \
    -e 'with timeout of 10 seconds' -e 'close t' -e 'end timeout' -e 'end tell' -e 'return "closed"' -e 'end run' \
    "$1" "$2" 2>/dev/null | grep -qx closed
}

# _wt_end <worktree> <tool:pid...>: end the idle interactive agents sitting in a worktree, just before it goes,
# gracefully so each conversation stays resumable (claude --resume, codex resume): SIGINT, then SIGTERM, never
# SIGKILL, each followed by up to OPS_END_TRIES tenths of a second (default 40) for the process to exit. A pid
# that is no longer that agent in that worktree is left alone. Once an agent has exited, the Ghostty tab Ops
# opened for it (_agent_tab_record, by the shell it ran in) is closed. Fails while any agent is still alive,
# or alive where its folder cannot be read, so the worktree is never removed under it.
_wt_end() {
  local w=$1 k pid sig i ppid comm cwd term; shift
  for k; do
    pid=${k#*:}
    IFS=$'\t' read -r ppid comm cwd <<< "$(_wt_whois "$pid")"
    if [[ -z $ppid ]]; then _wt_alive "$pid" && return 1; continue; fi
    [[ $comm == "${k%%:*}" ]] || continue   # gone, or the pid is another program now
    [[ -n $cwd ]] || return 1                           # alive, but where it runs is unknown: keep the worktree
    [[ $(_agent_root "$cwd") == "$w" ]] || continue     # the pid is another agent, elsewhere
    term=''; [[ -s $_OPS_TABS/$ppid ]] && term=$(<"$_OPS_TABS/$ppid")
    for sig in INT TERM; do
      _wt_signal "$sig" "$pid"
      for (( i = 0; i < ${OPS_END_TRIES:-40}; i++ )); do _wt_alive "$pid" || break; sleep 0.1; done
      _wt_alive "$pid" || break
    done
    _wt_alive "$pid" && return 1
    # the shell needs a moment to reach its prompt, or Ghostty asks before closing
    [[ -n $term ]] && { sleep 0.5; _ghostty_close "$term" "$w" && rm -f "$_OPS_TABS/$ppid"; }
  done
  return 0
}

# _agent_holds: agent_holds.mjs's AGENT and HOLD records for every worktree: which live agent
# runs in each one, or works in it by path for an orchestrator (see that file).
# --also <folder> adds a folder git does not list (an orphan, for wt drop).
_agent_holds() {
  setopt localoptions pipefail
  local -a also
  while [[ $1 == --also ]]; do also+=("$2"); shift 2; done
  { git -C "$ORBIT_MAIN" worktree list --porcelain | awk '/^worktree /{print substr($0,10)}' &&
    { (( ${#also} == 0 )) || print -rl -- $also; }; } |
    node "$OPS_DIR/agent_holds.mjs" "$ORBIT_MAIN" "$@"
}

# _ops_prs_refresh: open PRs (number, head branch, draft, merge state, checks) as gh JSON in
# $_OPS_PRS, fetched at most once a minute, for the clean-up view's commit lines.
_OPS_PR_CACHE=$(mktemp -d "${TMPDIR:-/tmp}/orbit-prs.XXXXXX") || return 1
_OPS_PRS="$_OPS_PR_CACHE/open.json"
_ops_prs_refresh() {
  command -v gh >/dev/null || return 0
  (cd "$ORBIT_MAIN" && gh pr list --state open --limit 100 \
    --json number,headRefName,isDraft,mergeStateStatus,statusCheckRollup > "$_OPS_PRS.$$" 2>/dev/null) &&
    mv "$_OPS_PRS.$$" "$_OPS_PRS" || rm -f "$_OPS_PRS.$$"
  return 0
}

# _ops_merged_file: repository-keyed path, resolved only after _orbit_load sets ORBIT_MAIN.
# Shared across shells and separate from the disposable open-PR cache.
_ops_merged_file() {
  local key
  key=$(node -e 'process.stdout.write(require("crypto").createHash("sha256").update(process.argv[1]).digest("hex"))' "$ORBIT_MAIN") || return 1
  print -r -- "$HOME/.cache/orbit/merged-prs/$key.json"
}

# _ops_merged_refresh: merged PRs (number, head branch, head commit) as gh JSON, fetched at most
# once a minute, for wt clean's merged-PR guard: it ends a session only in a worktree whose HEAD a merged PR of
# its branch carried. When gh fails the file goes, so no merged PR is known and nothing is ended.
_ops_merged_refresh() {
  local file tmp age
  local -a mtime
  file=$(_ops_merged_file) || return 0
  zmodload -F zsh/stat b:zstat 2>/dev/null
  if zstat -A mtime +mtime -- "$file" 2>/dev/null; then
    age=$(( EPOCHSECONDS - mtime[1] ))
    if (( age >= 0 && age < 60 )) &&
        node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$file" 2>/dev/null; then return 0; fi
  fi
  mkdir -p "${file:h}" 2>/dev/null || { rm -f "$file"; return 0; }
  tmp=$(mktemp "$file.XXXXXX") || { rm -f "$file"; return 0; }
  if command -v gh >/dev/null && (cd "$ORBIT_MAIN" && gh pr list --state merged --limit 200 \
      --json number,headRefName,headRefOid > "$tmp" 2>/dev/null) &&
      node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$tmp" 2>/dev/null; then
    mv -f "$tmp" "$file" || rm -f "$tmp" "$file"
  else rm -f "$tmp" "$file"; fi
  return 0
}

# _wt_why <kind\x1fdetail>...: a worktree's blockers in words, "; " between them (wt clean's log).
_wt_why() {
  local b k d; local -a out
  for b; do
    k=${b%%$'\x1f'*}; d=''; [[ $b == *$'\x1f'* ]] && d=${b#*$'\x1f'}
    case $k in
      process)  out+=("process in worktree: $d") ;;
      new)      out+=("new worktree: $d") ;;
      session)  out+=("session stays: $d") ;;
      detached) out+=("detached HEAD${d:+: $d}") ;;
      locked)   out+=("locked${d:+ ($d)}") ;;
      agent)    out+=("agent running: $d") ;;
      job)      out+=("agent running: Agent View job $d") ;;
      held)     out+=("held by $d (works here by path)") ;;
      unmerged) out+=("unmerged: $d commit(s) not in origin/$ORBIT_BASE") ;;
      nopr)     out+=("no merged PR, so its finished session stays: $d") ;;
      nested)   out+=("contains another worktree") ;;
      dirty)    local mod unt matching total detail
                read -r mod unt matching total detail <<< "$d"
                if (( mod && unt )); then out+=("uncommitted changes ($mod files) + untracked files ($unt)")
                elif (( mod )); then out+=("uncommitted changes ($mod files)")
                elif (( unt )); then out+=("untracked files ($unt)")
                else out+=("hidden index paths"); fi
                [[ -n $matching ]] && out[-1]+="; $matching/$total already on the base${detail:+ ($detail)}" ;;
    esac
  done
  print -r -- "${(j:; :)out}"
}

# _wt_sweep <dir>: release each Claude session lock whose process ended without SessionEnd (a crash), so Agent View
# can remove its row (plugin/hooks/worktree-release.mjs --sweep). Receipts go to <dir>/released, refusals to
# <dir>/sweep-errors. A lock it cannot judge stays, and a busy transition is waited on for at most a second; neither
# fails the probe.
_wt_sweep() {
  node "$ORBIT_HOME/plugin/hooks/worktree-release.mjs" --sweep "$ORBIT_MAIN" > "$1/released" 2> "$1/sweep-errors"
  return 0
}

# _wt_probe <dir>: the live-agent facts wt clean judges by, gathered side by side into files there
# (sessions, roots, holds, jobs), since each probe waits on other programs (claude, lsof, node), and the
# merged PRs (_ops_merged_refresh). Manual cleanup also sweeps ended Claude sessions' locks, even in a dry run; views and archive do not.
_wt_probe() {
  setopt localoptions nomonitor nonotify
  local -a pids
  if (( ! unattended && ! preview && ! summary && ! decision_count && ! _wt_archive )); then _wt_sweep "$1" & pids+=($!); fi
  local dir=$1
  if (( preview )); then
    # Keep independent evidence when a source fails. Every affected cleanup verdict stays kept.
    { _bg_sessions --view > "$dir/sessions" || print claude >> "$dir/unavailable"; print -r -- "$EPOCHSECONDS" > "$dir/captured"; } & pids+=($!)
    { _agent_roots > "$dir/roots" || print 'agent roots' >> "$dir/unavailable"; } & pids+=($!)
    { _agent_holds > "$dir/holds" || print 'agent holds' >> "$dir/unavailable"; } & pids+=($!)
    { _agent_jobs > "$dir/jobs" || print 'claude jobs' >> "$dir/unavailable"; } & pids+=($!)
  else
    _bg_sessions > "$1/sessions" & pids+=($!)
    _agent_roots > "$1/roots" & pids+=($!)
    _agent_holds > "$1/holds" & pids+=($!)
    _agent_jobs > "$1/jobs" & pids+=($!)
  fi
  if (( ! unattended && ! decision_count )); then _ops_merged_refresh & pids+=($!); fi
  local pid failed=0
  for pid in $pids; do wait "$pid" || failed=1; done
  return $failed
}

# Print deepest worktrees first; callers keep the snapshot in a private file.
_wt_candidates() {
  setopt localoptions pipefail
  # deepest paths first, so nested worktrees are judged before the worktree that contains them
  git -C "$1" worktree list --porcelain | awk '
      /^worktree /{ if (w) print w "\037" b "\037" l "\037" r; w=substr($0,10); b=""; l=0; r="" }
      /^branch refs\/heads\//{ b=substr($0,19) }
      /^locked/{ l=1; r=substr($0,8) }
      END{ if (w) print w "\037" b "\037" l "\037" r }' |
    awk -F'\037' '{print length($1) "\t" $0}' | sort -rn | cut -f2-
}

# _wt_clean_alone <command...>: run the command holding this repository's clean-up lock, so two clean-ups never
# judge and remove the same worktrees at once. The lock is a flock on a file in the repository's git folder: it
# goes with its holder, however that dies, so there is never a stale one to reclaim. A run that finds it held
# waits ORBIT_CLEAN_WAIT seconds (default 30), then refuses with status 75, naming the holder (the .holder file
# beside the lock; the lock file itself is never reopened, since closing any descriptor on it would drop the lock).
_wt_clean_alone() {
  local lock holder='' wait=${ORBIT_CLEAN_WAIT:-30} rc _wt_clean_lock=''
  zmodload zsh/system zsh/datetime || return 1
  lock=$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && [[ -d $lock ]] ||
    { print -u2 -r -- "cleanup refused: ${ORBIT_MAIN/#$HOME/~} is not a git repository"; return 1; }
  lock+=/orbit-wt-clean.lock
  : >> "$lock" || return 1
  # A zero timeout reports contention as a generic error on macOS; a tiny positive timeout returns 2.
  (( unattended )) && wait=0.01
  zsystem flock -t "$wait" -i 0.1 -f _wt_clean_lock "$lock"; rc=$?
  if (( rc )); then
    _wt_clean_lock=''
    (( rc == 2 )) || { print -u2 -r -- "cleanup refused: cannot lock ${lock/#$HOME/~}"; return 1; }
    if (( unattended )); then _wt_auto_reason="another clean-up holds the lock; skipped"; return 0; fi
    [[ -r $lock.holder ]] && IFS= read -r holder < "$lock.holder"
    print -u2 -r -- "cleanup refused: another clean-up of ${ORBIT_MAIN/#$HOME/~} is still running after ${wait}s (${holder:-holder unknown}); try again when it finishes"
    return 75
  fi
  {
    print -r -- "pid $sysparams[pid], since $(strftime %H:%M:%S $EPOCHSECONDS)" > "$lock.holder.next" &&
      mv -f -- "$lock.holder.next" "$lock.holder" || return 1
    "$@"
  } always { [[ -n $_wt_clean_lock ]] && zsystem flock -u "$_wt_clean_lock"; }
}

# _wt_recheck <dir> [agent key...]: the last look for agents before clean-up removes dir (_wt_retire).
# Reads the live agents again and fails when one holds dir that is none of the given keys (the finished sessions
# this run saw there, or ended), by the rule a dispatch uses (_binding_holds). A failure prints why dir stays; a
# reading that cannot be made keeps it. Uses _wt_clean's captured judged_head, wbranch and merged snapshot.
_wt_recheck() {
  local dir=$1 facts; local -a new; shift
  facts=$(_agent_holds) || { print -r -- 'cannot verify live agents'; return 1; }
  if (( unattended )); then
    new=(${(f)"$(print -r -- "$facts" | awk -F'\t' -v d="$dir" '$1 == "HOLD" && $2 == d { print $3 }')"})
    (( ${#new} )) && { print -r -- "an agent holds it (${(j:, :)new})"; return 1; }
    local procs stay
    procs=$(_wt_procs --strict "$_wt_auto_pid") || { print 'cannot verify cwd processes'; return 1; }
    stay=$(print -r -- "$procs" | _wt_cwd_in "$dir")
    [[ -n $stay ]] && { print -r -- "process in worktree: $stay"; return 1; }
  fi
  new=(${(f)"$(print -r -- "$facts" | _binding_holds "$dir")"}); new=(${(u)new:|argv})
  (( ${#new} )) && { print -r -- "an agent started here after it was judged (${(j:, :)new})"; return 1; }
  if (( _wt_archive )); then
    new=(${(f)"$(print -r -- "$facts" | awk -F'\t' -v d="$dir" '$1 == "HOLD" && $2 == d { print $3 }')"})
    (( ${#new} )) && { print -r -- "an agent holds it (${(j:, :)new})"; return 1; }
    node "$OPS_DIR/wt_snapshot.mjs" verify "$dir" "$wbranch" "$judged_head" "$archive_ref" 2>&1
    return
  fi
  # The same proof is needed after ending sessions: files, HEAD or the base may have changed.
  local branch proof rc
  [[ $(git -C "$dir" rev-parse HEAD 2>/dev/null) == "$judged_head" ]] ||
    { print 'HEAD changed after it was judged'; return 1; }
  _wt_landed "$dir" "$wbranch" "${merged[${wbranch:-/}]}" ||
    { print 'HEAD is no longer landed on the base'; return 1; }
  branch=$(git -C "$dir" symbolic-ref -q HEAD 2>/dev/null); rc=$?
  [[ ${branch#refs/heads/} == "$wbranch" ]] || { print 'branch changed after it was judged'; return 1; }
  if (( rc == 1 )); then
    proof=$(_wt_detached "$dir")
    [[ -n $proof ]] && { print -r -- "detached HEAD: $proof"; return 1; }
  elif (( rc != 0 )); then print 'cannot read HEAD'; return 1; fi
  proof=$(_wt_dirty "$dir") || { print 'cannot verify git status or base content'; return 1; }
  [[ -n $proof ]] && { _wt_why "$proof"; return 1; }
  return 0
}

# _wt_transition <command...>: run the command holding the repository's lock-transition lock (T-MWER8SVF7PY4): the
# folder orbit-owner.lock in its git common folder, which every reservation and claim takes too
# (plugin/lib/worktree-owner.mjs withTransition), so a worktree lock read inside it cannot change before the command
# acts on it. git has no compare-and-unlock; this makes the read, the unlock and the move one step for every other
# writer. The helper takes it for this shell's pid, so a holder that dies is taken over by the next taker; this shell
# releases it, only while it is still its own. A live holder is waited on for ORBIT_OWNER_WAIT seconds (default 5);
# then the command does not run, the refusal (naming the holder) goes to stdout and the status is 75. Hold it for a
# few git commands only: a launch waits on it, where clean-up's whole-run lock (_wt_clean_alone) would make it wait
# on a long clean-up.
_wt_transition() {
  local me out lock token; local -a held
  zmodload zsh/system || return 1
  me=$sysparams[pid]   # this shell, not the command substitution below
  out=$(node "$ORBIT_HOME/plugin/lib/worktree-owner.mjs" transition-take "$ORBIT_MAIN" --holder "$me" 2>&1) ||
    { print -r -- "cannot take the lock-transition lock (${out//$'\n'/ })"; return 75; }
  held=("${(@f)out}"); lock=$held[1] token=$held[2]
  { "$@" } always {
    [[ -f $lock/holder.json && $(<"$lock/holder.json") == *"\"token\":\"$token\""* ]] && rm -rf -- "$lock"
  }
}

# _wt_retire <dir> <judged lock reason> <trash path>: clean-up's removal, run inside _wt_transition: release dir's
# Orbit lock while it is still the judged one (_wt_unlock_orbit), rename the folder into the trash (instant and
# atomic, so Ctrl+C can never leave a half-deleted worktree) and prune its registration, so a reservation waiting on
# the transition finds the worktree gone, never reserved and then trashed. A failure prints why dir stays; a folder
# that cannot be moved gets its judged lock back.
_wt_retire() {
  _wt_unlock_orbit "$1" "$2" >/dev/null
  case $? in
    0) ;;
    2) print -r -- 'its lock changed after it was judged'; return 1 ;;
    3) print -r -- 'cannot read its lock'; return 1 ;;
    *) print -r -- 'could not release its lock'; return 1 ;;
  esac
  # claude rm can already have deleted a worktree it created. Still compare its lock before pruning.
  if [[ -d $1 ]] && ! mv "$1" "$3" 2>/dev/null; then
    [[ -n $2 ]] && git -C "$ORBIT_MAIN" worktree lock --reason "$2" "$1" 2>/dev/null
    print -r -- 'could not move the folder'; return 1
  fi
  git -C "$ORBIT_MAIN" worktree prune
}

# Remove rows outside the transition: Claude can wait, while every launch needs that lock.
# Retire compares against no lock, so a reservation made during rm keeps the folder.
_wt_remove_rows() {
  local dir=$1 judged=$2 trashpath=$3 id stay; shift 3
  if ! _wt_transition _wt_unlock_orbit "$dir" "$judged"; then
    print -r -- 'could not release its judged lock'; return 1
  fi
  for id; do
    if ! command claude rm "$id" >/dev/null 2>&1; then
      [[ -n $judged ]] && git -C "$ORBIT_MAIN" worktree lock --reason "$judged" "$dir" 2>/dev/null
      print -r -- "could not remove session row $id"; return 1
    fi
  done
  if ! stay=$(_wt_transition _wt_retire "$dir" '' "$trashpath"); then
    [[ -n $judged ]] && git -C "$ORBIT_MAIN" worktree lock --reason "$judged" "$dir" 2>/dev/null
    print -r -- "$stay"; return 1
  fi
}

# _wt_forget <dir>: a worktree folder deleted by hand, run inside _wt_transition: release its Orbit lock, so prune
# drops the registration.
_wt_forget() {
  _wt_unlock_orbit "$1" >/dev/null && git -C "$ORBIT_MAIN" worktree prune
  return 0
}

# Creation time comes from commondir: index writes change the admin directory's mtime.
_wt_created() {
  local admin; local -a stamp
  admin=$(git -C "$1" rev-parse --absolute-git-dir 2>/dev/null) || return 1
  zmodload -F zsh/stat b:zstat || return 1
  zstat -A stamp +mtime -- "$admin/commondir" 2>/dev/null || return 1
  print -r -- "$stamp[1]"
}

_wt_cwd_in() {
  awk -F'\t' -v d="$1" '$1 == "PROC" && ($4 == d || index($4, d "/") == 1) { print $3 " (pid " $2 ")" }'
}

# The helper serializes only the ten-minute stamp, then detaches the sweep outside launch.lock.
_wt_auto_trigger() {
  [[ -n $ORBIT_MAIN && ${ORBIT_WT_AUTO_CLEAN:-1} != 0 ]] || return 0
  node "$OPS_DIR/wt_autoclean.mjs" "$ORBIT_MAIN" >/dev/null 2>&1 || true
  return 0
}

# Dynamic counters span the recursive whole-run lock. Exactly one plain activity record, even on refusal.
_wt_unattended() {
  local _wt_unattended_run=1 _wt_auto_removed=0 _wt_auto_kept=0 _wt_auto_left=0
  local _wt_auto_reason='' _wt_auto_pid rc log=${OPS_ACTIVITY_LOG:-$HOME/.cache/ops/activity.log}
  zmodload zsh/system || return 1
  _wt_auto_pid=$sysparams[pid]
  _wt_clean "$@"; rc=$?
  (( rc )) && _wt_auto_reason="refused: ${_wt_auto_reason:-cleanup checks failed}"
  local line="CLEAN UP (unattended): removed $_wt_auto_removed, kept $_wt_auto_kept, eligible remaining $_wt_auto_left; ${_wt_auto_reason:-complete}"
  line=${line//$'\n'/; }; line=${line//$'\t'/ }
  print -r -- "$line"
  if (( rc || _wt_auto_removed || _wt_auto_kept )); then
    mkdir -p "${log:h}" && print -r -- "$(date '+%Y-%m-%dT%H:%M:%S') $line" >> "$log"
  fi
  return $rc
}

_wt_auto_preflight() {
  local enabled fetchhead; local -a stamp
  enabled=$(node "$ORBIT_HOME/plugin/lib/config.mjs" get worktrees.autoClean "$ORBIT_MAIN") ||
    { _wt_auto_reason='cannot read worktrees.autoClean'; return 1; }
  if [[ $enabled == false ]]; then _wt_auto_reason='project turned it off (worktrees.autoClean: false)'; return 2; fi
  if ! "$ORBIT_HOME/bin/orbit" load check >/dev/null 2>&1; then
    _wt_auto_reason='load check refused; skipped'; return 2
  fi
  fetchhead=$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-path FETCH_HEAD) || return 1
  zmodload zsh/datetime
  zmodload -F zsh/stat b:zstat
  if ! zstat -A stamp +mtime -- "$fetchhead" 2>/dev/null || (( EPOCHSECONDS - stamp[1] >= 600 || EPOCHSECONDS < stamp[1] )); then
    git -C "$ORBIT_MAIN" fetch -q origin "$ORBIT_BASE" || { _wt_auto_reason='base fetch failed'; return 1; }
  fi
  return 0
}

# _wt_trash_open: make this run's trash folder under ~/.cache/wt-trash and publish its owner (this shell's pid) there,
# setting the caller's trash and trash_owner. The removals rename folders into it; _wt_sweep_trash deletes them later.
_wt_trash_open() {
  local trash_lock trash_rc
  mkdir -p "$HOME/.cache/wt-trash" || return 1
  zmodload zsh/system || return 1
  : >> "$HOME/.cache/wt-trash/.sweep.lock" || return 1
  zsystem flock -t 2 -i 0.05 -f trash_lock "$HOME/.cache/wt-trash/.sweep.lock"; trash_rc=$?
  if (( trash_rc )); then
    (( trash_rc == 2 )) || { print -u2 -r -- "cleanup refused: cannot lock ~/.cache/wt-trash/.sweep.lock"; return 1; }
    print -u2 -r -- "cleanup refused: ~/.cache/wt-trash/.sweep.lock is still held after 2s; a previous clean-up's background delete may be stopped; try again when it finishes"
    return 75
  fi
  {
    trash=$(mktemp -d "$HOME/.cache/wt-trash/run.XXXXXX") || return 1
    # Publish the cleaner's actual PID before another sweeper can claim this still-filling run.
    trash_owner=$sysparams[pid]
    print -r -- "$trash_owner" > "$trash.pid.next" && mv -f -- "$trash.pid.next" "$trash.pid" || return 1
  } always { zsystem flock -u "$trash_lock"; }
}

# _wt_drop_orphan <orphan>: `wt drop` on an orphaned worktree folder (_wt_orphan), run holding the clean-up lock
# (_wt_clean_alone). Git cannot check it, so it says so. It refuses, leaving the folder as it is, while a process has
# its working folder inside it, the process scan cannot see this shell, or a live agent runs in it or holds it by path
# (agent_holds.mjs, given the folder, since git no longer lists it); otherwise it renames the folder into the trash
# and sweeps it in the background, as clean-up does.
_wt_drop_orphan() {
  local dir=$1 me procs who holds trash trash_owner
  print -r -- "wt drop: ${dir/#$HOME/~} is an orphaned worktree folder: its registration in ${ORBIT_MAIN/#$HOME/~} is gone, so git cannot check its branch, commits or uncommitted changes; it goes as it is"
  zmodload zsh/system || return 1
  me=$sysparams[pid]
  procs=$(_wt_procs)
  print -r -- "$procs" | awk -F'\t' -v me="$me" '$1 == "PROC" && $2 == me { found = 1 } END { exit !found }' ||
    { print -u2 -r -- "wt drop refused: cannot read the processes' working folders; ${dir/#$HOME/~} stays"; return 1; }
  who=$(print -r -- "$procs" | _wt_cwd_in "$dir")
  [[ -z $who ]] || { print -u2 -r -- "wt drop refused: a process works inside it: ${who//$'\n'/, }; ${dir/#$HOME/~} stays"; return 1; }
  holds=$(_agent_holds --also "$dir") || { print -u2 -r -- "wt drop refused: live-agent checks failed; ${dir/#$HOME/~} stays"; return 1; }
  who=$(print -r -- "$holds" | awk -F'\t' -v d="$dir" '
    $1 == "HOLD" && ($2 == d || index($2, d "/") == 1) { print $3 " (" $4 ")" }
    $1 == "AGENT" && ($9 == d || index($9, d "/") == 1) { print $2 " (runs in it)" }' | sort -u)
  [[ -z $who ]] || { print -u2 -r -- "wt drop refused: a live agent holds it: ${who//$'\n'/, }; ${dir/#$HOME/~} stays"; return 1; }
  _wt_trash_open || return
  if ! mv -- "$dir" "$trash/0-${dir:t}" 2>/dev/null; then
    rmdir "$trash" 2>/dev/null && rm -f -- "$trash.pid"
    print -u2 -r -- "wt drop refused: could not move ${dir/#$HOME/~} into the trash; it stays"; return 1
  fi
  ( trap '' HUP; _wt_sweep_trash "$trash" "$trash_owner" >/dev/null 2>&1 & )
  print -r -- "removed ${dir/#$HOME/~}; freeing disk space in the background (~/.cache/wt-trash/sweep.log)"
}

# Explicit single-worktree actions share cleanup's judge, locks and retirement path.
_wt_one() {
  local verb=$1 dir=$2 _wt_target _wt_archive=0
  [[ $# == 2 && -n $dir ]] || { print -u2 'usage: wt drop <path> | archive <path> | archive list'; return 2; }
  if [[ $verb == archive && $dir == list ]]; then node "$OPS_DIR/wt_snapshot.mjs" list "$ORBIT_MAIN"; return; fi
  _wt_target=${dir:A}
  [[ $_wt_target != ${ORBIT_MAIN:A} && $_wt_target != ${ORBIT_BRAINSTORM:A} ]] || { print -u2 'cannot remove a permanent checkout'; return 1; }
  # An orphaned folder (_wt_orphans: directly under the worktrees root) has no registration for the judge to read.
  if [[ ${_wt_target:h} == ${ORBIT_WT:A} ]] && _wt_orphan "$_wt_target"; then
    if [[ $verb == archive ]]; then
      print -u2 -r -- "wt archive: ${_wt_target/#$HOME/~} is an orphaned worktree folder: its registration is gone, so there is no HEAD to snapshot; orbit wt drop ${(q)_wt_target} removes it as it is"
      return 1
    fi
    _wt_clean_alone _wt_drop_orphan "$_wt_target"; return
  fi
  [[ $verb == archive ]] && _wt_archive=1
  _wt_clean
}

# Called inside the transition: a new reservation cannot slip between verification and retirement.
_wt_archive_retire() {
  _wt_recheck "$1" || return 1
  _wt_retire "$@"
}

# _wt_clean [-n] [--unattended]: remove finished worktrees without asking. A worktree goes only when NONE of these
# blocks it: detached HEAD, a lock, a claude/codex running in it, a live agent holding it by path
# while that agent's turn runs (an orchestrator whose sub-agents work there, a session that cds into
# it or edits its files: agent_holds.mjs; once the turn is done such a hold only groups the worktree
# in the view, unless a process the agent started still runs there), an Agent View job on its task,
# commits not proved landed by ancestry, content or a merged PR head, a worktree nested inside it,
# modified or untracked files not on the base. Non-ancestor branch heads are preserved in refs/orbit/landed/.
# Every blocker is collected, not just the first, so the clean-up
# view can say everything that keeps a worktree.
# Its local branch is deleted with it. A finished session sitting in the worktree does not count as
# running: a background one (done, idle, ...) is stopped with `claude stop`, and an interactive claude or
# codex whose turn is done (idle; not working, not waiting on you) is ended by _wt_end, which also closes
# the Ghostty tab Ops opened for it. Either way the conversation is kept, and it happens just before the
# worktree goes, so no session sits on a deleted folder. The merged-PR guard: a session is ended only when
# a merged PR of the worktree's branch carried its HEAD (_ops_merged_refresh; none known when gh fails);
# otherwise the session stays and keeps the worktree, with that reason. A worktree with no agent keeps the
# rules above. A working or blocked session (waiting on a question) keeps the worktree.
# The brainstorm space is permanent: never judged and never removed; the preview lists it apart (SPACE).
# -n = dry run. --preview = the WORKTREES view: the records, with _wt_facts's plain facts (trunk band,
# open tabs, processes) beside them, for clean_view.mjs, which lays them out and judges nothing.
# --summary = the Ops menu's WORKTREES pane: the same judgement, printed as counts and eligible names.
# A run prints its phases (progress.sh): fetch, the live-agent probes, then one line per worktree.
# --unattended keeps every holder and cwd process, launch reservations of any age and new worktrees;
# no session termination, GitHub calls or progress, with a five-removal cap and one activity summary.
_wt_clean() {
  local dry=0 preview=0 summary=0 decision_count=0 quiet=0 unattended=0 main=$ORBIT_MAIN arg
  for arg; do
    case $arg in
      -n) dry=1 ;;
      --unattended) unattended=1; quiet=1 ;;
      --preview|--summary|--decision-count) ;;
      *) print -u2 -- "usage: wt clean [-n] [--unattended]"; return 2 ;;
    esac
  done
  if (( unattended )) && [[ -z $_wt_unattended_run ]]; then _wt_unattended "$@"; return; fi
  if (( unattended )) && [[ " $* " == *' --preview '* || " $* " == *' --summary '* ]]; then
    print -u2 -- 'wt clean: --unattended cannot be combined with view flags'; return 2
  fi
  [[ $1 == --preview ]] && { dry=1; preview=1; quiet=1; }   # no fetch; clean_view.mjs renders
  [[ $1 == --summary ]] && { dry=1; summary=1; quiet=1; }   # no fetch (the menu fetched); counts only
  [[ $1 == --decision-count ]] && { dry=1; decision_count=1; quiet=1; }
  # A run that removes holds the repository's clean-up lock from here to its last removal; the dry forms take none.
  if (( ! dry )) && [[ -z $_wt_clean_lock ]]; then _wt_clean_alone _wt_clean "$@"; return; fi
  local cwdprocs='' preflight_rc
  if (( unattended )); then
    _wt_auto_preflight; preflight_rc=$?
    (( preflight_rc == 2 )) && return 0
    (( preflight_rc )) && return 1
    cwdprocs=$(_wt_procs --strict "$_wt_auto_pid") || { _wt_auto_reason='cwd process probe failed (missing self row or unreadable processes)'; return 1; }
  fi
  local trash trash_owner
  if (( ! dry )); then _wt_trash_open || return; fi
  if (( ! quiet )); then
    ops_phase 1 3 "fetching origin/$ORBIT_BASE"
    ops_spin "git fetch origin $ORBIT_BASE" git -C "$main" fetch -q origin "$ORBIT_BASE" || return 1
  fi
  (( dry )) || git -C "$main" worktree prune
  # gh, and the view's plain facts (_wt_facts: trunk band, tabs, processes), run while the checks do
  local prpid='' factfile='' factpid=''
  if (( preview )); then
    # Defer background job notifications while judging worktrees, including after _wt_probe returns.
    setopt localoptions nonotify
    _ops_prs_refresh & prpid=$!
    if factfile=$(mktemp "${TMPDIR:-/tmp}/wt-facts.XXXXXX"); then
      _wt_facts > "$factfile" & factpid=$!
    fi
  fi

  local probe; probe=$(mktemp -d "${TMPDIR:-/tmp}/wt-probe.XXXXXX") || return 1
  local probe_ok=0
  if (( quiet )); then _wt_probe "$probe" && probe_ok=1
  else
    ops_phase 2 3 'looking for live agents'
    ops_spin 'sessions, agent folders and what they work in' _wt_probe "$probe" && probe_ok=1
  fi
  if (( ! probe_ok )); then
    _wt_auto_reason="live-agent checks failed"
    print -u2 "cleanup refused: live-agent checks failed"
    rm -rf "$probe"
    return 1
  fi
  (( quiet )) || [[ ! -s $probe/released ]] || print -r -- "${OPS_DIM}$(<"$probe/released")${OPS_RESET}"
  local -A bgdone busy bgstop bgpid bgremove istop; local root tool bpid bid bst bcwd line   # bgstop: worktree -> session ids
  local sessions; sessions=$(<"$probe/sessions")
  local -a f
  while IFS= read -r line; do
    f=("${(@ps:\t:)line}"); bpid=$f[1] bid=$f[2] bst=$f[3]
    [[ -n $bpid ]] || continue
    [[ $bst == (done|completed|idle|failed|stopped|cancelled|canceled|error) ]] && bgdone[$bpid]=$bid
  done < "$probe/sessions"
  # finished: live agents whose turn is done (agent_holds.mjs status done or idle). nostop: finished ones never
  # ended, a chain supervisor (another live agent's parent) or one whose process still runs outside its folder.
  local -A held rest; local -a finished nostop; local holds rtype hwt hkey hhow
  holds=$(<"$probe/holds")
  finished=(${(f)"$(print -r -- "$holds" | awk -F'\t' '$1 == "AGENT" && ($7 == "done" || $7 == "idle") {print $2}')"})
  nostop=(${(f)"$(print -r -- "$holds" | awk -F'\t' '$1 == "AGENT" && $5 != "" {print $5}
      $1 == "HOLD" && $4 == "folder" {own[$3] = $2} $1 == "HOLD" && $4 == "child" {kid[$3 "\t" $2] = 1}
      END {for (x in kid) {split(x, p, "\t"); if (p[2] != own[p[1]]) print p[1]}}')"})
  # istop: worktree -> keys of the finished interactive claude/codex sitting in it, ended there (_wt_end) when
  # nothing else keeps it and its branch has a merged PR; a working or waiting one is busy like any agent.
  while IFS=$'\t' read -r root tool; do
    if [[ $tool =~ '^claude bg \(pid ([0-9]+)\)$' && -n ${bgdone[$match[1]]} ]]; then
      bgstop[$root]+="${bgdone[$match[1]]} "; bgpid[$root]+="$match[1] "
    elif [[ $tool =~ '^(claude|codex) \(pid ([0-9]+)\)$' ]] && (( ${finished[(Ie)$match[1]:$match[2]]} && ! ${nostop[(Ie)$match[1]:$match[2]]} )); then
      istop[$root]+="$match[1]:$match[2] "
    else busy[$root]=$tool; fi
  done < "$probe/roots"
  # held: worktree -> keys of live agents working in it from another folder (their own folder is
  # busy above), while their turn runs. An agent whose turn is done (agent_holds.mjs status done or
  # idle, or a finished background session) blocks nothing there: rest keeps it only so the view can
  # group the worktree under it. A process it started that still runs there (child) always blocks,
  # except in the folder of an agent ended with it (its own MCP servers and tools).
  while IFS=$'\t' read -r rtype hwt hkey hhow _; do
    [[ $rtype == HOLD ]] || continue
    [[ $hhow == folder && -n ${busy[$hwt]}${istop[$hwt]}${bgstop[$hwt]} ]] && continue
    if [[ " ${istop[$hwt]}" == *" $hkey "* ]]; then rest[$hwt]+="$hkey "
    elif [[ $hhow != child ]] && { (( ${finished[(Ie)$hkey]} )) || [[ $hkey =~ '^claude:([0-9]+)$' && -n ${bgdone[$match[1]]} ]]; }; then
      rest[$hwt]+="$hkey "
    else held[$hwt]+="$hkey "; fi
  done <<< "$holds"
  # A named live seedling in the shared space holds its topic's backlog trees, even between turns.
  local -A seedlings; local sslug skey seedling_facts
  seedling_facts=$(print -r -- "$holds" | node "$OPS_DIR/brainstorm.mjs" live-topics --dir "$ORBIT_BRAINSTORM") ||
    { print -u2 'cleanup refused: seedling ownership checks failed'; rm -rf "$probe"; return 1; }
  while IFS=$'\t' read -r sslug skey; do
    [[ -n $sslug && -n $skey ]] && seedlings[$sslug]+="$skey "
  done <<< "$seedling_facts"
  local unavailable='' captured=''
  [[ -s $probe/unavailable ]] && unavailable=$(<"$probe/unavailable")
  [[ -s $probe/captured ]] && captured=$(<"$probe/captured")
  local jobs; jobs=$(<"$probe/jobs"); rm -rf "$probe"
  local -A merged; local mb mn mo   # branch -> "<number>:<head commit> ..." of its merged PRs (_ops_merged_refresh)
  if (( ! unattended )); then
    while IFS=$'\t' read -r mb mn mo; do [[ -n $mb && -n $mo ]] && merged[$mb]+="$mn:$mo "; done < <(node -e '
      try { for (const p of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))) console.log([p.headRefName, p.number, p.headRefOid].join("\t")); } catch {}' "$(_ops_merged_file)" 2>/dev/null)
  fi
  local -A jobtask; local jproj jids jname jst jid   # task id -> "job name (state)"
  while IFS= read -r line; do
    f=("${(@ps:\t:)line}"); jproj=$f[1] jids=$f[2] jname=$f[3] jst=$f[4]
    for jid in ${=jids}; do jobtask[$jid]="$jname ($jst)"; done
  done <<< "$jobs"

  local -a remaining removed kept records why notes facts ids iw bi bp; local jhit stopnote times k pr i; local -A tally
  local candidates; candidates=$(mktemp "${TMPDIR:-/tmp}/wt-clean.XXXXXX") || return 1
  local wpath wbranch wlocked wlockwhy reason stay p nested dirty taskids judged_head archive_ref detail_record
  remaining=(${(f)"$(git -C "$main" worktree list --porcelain | awk '/^worktree /{print substr($0,10)}')"})
  _wt_candidates "$main" > "$candidates" || { rm -f "$candidates"; return 1; }

  if (( unattended )); then
    while IFS=$'\x1f' read -r wpath wbranch wlocked wlockwhy; do
      print -r -- "$(_wt_created "$wpath" || print 0)"$'\t'"$wpath"$'\x1f'"$wbranch"$'\x1f'"$wlocked"$'\x1f'"$wlockwhy"
    done < "$candidates" | sort -n | cut -f2- > "$candidates.sorted"
    mv "$candidates.sorted" "$candidates"
  fi
  local created processes auto_refused=0
  local n=0 t0=$EPOCHSECONDS total
  total=$(grep -cv -e "^$main"$'\x1f' -e "^$ORBIT_BRAINSTORM"$'\x1f' "$candidates")
  (( quiet )) || ops_phase 3 3 "checking $total worktrees (landed in $ORBIT_BASE? clean? agent-free?)"
  while IFS=$'\x1f' read -r wpath wbranch wlocked wlockwhy; do
    [[ -n $_wt_target && $wpath != $_wt_target ]] && continue
    [[ $wpath == "$main" ]] && continue
    if [[ $wpath == "$ORBIT_BRAINSTORM" ]]; then   # SPACE <path> <name> <short sha>: shown, never judged
      (( preview )) && records+=("SPACE"$'\t'"$wpath"$'\t'"brainstorm"$'\t'"$(_wt_read_git "$wpath" rev-parse --short HEAD 2>/dev/null)")
      continue
    fi
    # progress: "[ 3/31  9%] branch …" is printed before the slow checks, the verdict finishes the line
    (( ++n ))
    (( quiet )) || { ops_count $n "$total"; printf '%-52.52s ' "${wbranch:-${wpath:t} (detached)}"; }
    if [[ ! -d $wpath ]]; then   # deleted by hand: free an Orbit lock, so prune drops the registration
      stay=''; (( dry )) || stay=$(_wt_transition _wt_forget "$wpath")
      (( quiet )) || printf "${OPS_DIM}· gone already%s${OPS_RESET}\n" "${stay:+; kept: $stay}"
      continue
    fi
    why=()
    [[ -n $unavailable ]] && why+=("unavailable"$'\x1f'"live-agent checks incomplete")
    if (( unattended )); then
      created=$(_wt_created "$wpath")
      if [[ -z $created ]]; then why+=("new"$'\x1f'"cannot read creation time")
      elif (( EPOCHSECONDS - created < 900 )); then why+=("new"$'\x1f'"less than 15 minutes old"); fi
      processes=$(print -r -- "$cwdprocs" | _wt_cwd_in "$wpath")
      [[ -n $processes ]] && why+=("process"$'\x1f'"${processes//$'\n'/, }")
      for k in ${(u)=istop[$wpath]} ${(u)=bgstop[$wpath]}; do why+=("session"$'\x1f'"$k"); done
      for k in ${(u)=rest[$wpath]}; do why+=("held"$'\x1f'"$k"); done
    fi
    # Only cwd binds a row to this worktree. Preserve empty pids and reject legacy records without cwd.
    while IFS= read -r line; do
      f=("${(@ps:\t:)line}"); bpid=$f[1] bid=$f[2] bst=$f[3] bcwd=$f[4]
      [[ -n $bid && -n $bcwd && ( $bcwd == "$wpath" || $bcwd == "$wpath"/* ) ]] || continue
      if (( unattended )); then
        why+=("session"$'\x1f'"claude session $bid ($bst)")
      elif [[ $bst == (working|blocked) ]]; then
        why+=("agent"$'\x1f'"claude session $bid ($bst)")
      elif [[ $wlockwhy != orbit:brainstorm=* ]] && { [[ $bst == (done|failed|stopped) ]] || [[ " ${bgstop[$wpath]}" == *" $bid "* ]]; }; then
        bgremove[$wpath]+="$bid "
      fi
    done <<< "$sessions"
    taskids=$(_wt_tasks "$wpath" "$wbranch" "$jobs") || {
      [[ -d $wpath ]] || continue
      why+=("locked"$'\x1f'"cannot read its commits")
    }
    [[ -d $wpath ]] || continue
    ids=(${=taskids})
    jhit=''   # a task of this worktree that a live Agent View job is working on
    for jid in $ids; do [[ -n ${jobtask[$jid]} ]] && { jhit=$jid; break; }; done
    if [[ -z $wbranch ]]; then
      reason=$(_wt_detached "$wpath")
      [[ -n $reason ]] && why+=("detached"$'\x1f'"$reason")
    fi
    # An Orbit session lock (or an expired launch's) is released below; a launch still starting keeps its folder.
    if (( wlocked )) && [[ $wlockwhy != orbit:* ]]; then why+=("locked"$'\x1f'"$wlockwhy")
    elif (( unattended )) && [[ $wlockwhy == orbit:launch=* ]]; then why+=("locked"$'\x1f'"launch reservation (any age)")
    elif (( preview )) && [[ $wlockwhy == orbit:launch=* ]]; then
      [[ $(node "$OPS_DIR/wt_snapshot.mjs" lock-kind "$wlockwhy") == unlocked ]] || why+=("locked"$'\x1f'"launching")
    elif [[ $wlockwhy == orbit:launch=* && $(_wt_owner "$wpath") == (launch|) ]]; then why+=("locked"$'\x1f'"launching")   # a failed owner query keeps it
    fi
    [[ -n ${busy[$wpath]} ]] && why+=("agent"$'\x1f'"${busy[$wpath]}")
    [[ -n $jhit ]] && why+=("job"$'\x1f'"${jobtask[$jhit]}")
    for k in ${(u)=held[$wpath]}; do why+=("held"$'\x1f'"$k"); done
    if [[ $wlockwhy == orbit:brainstorm=?* ]]; then
      if [[ -d $ORBIT_MAIN/.orbit/seedling-splits ]]; then
        local split_hold
        split_hold=$(node "$OPS_DIR/seedling_split_results.mjs" holds-tree "$ORBIT_MAIN" "$wpath") || split_hold='cannot verify split review'
        [[ -z $split_hold ]] || why+=("held"$'\x1f'"$split_hold")
      fi
      for k in ${(u)=seedlings[${wlockwhy#orbit:brainstorm=}]}; do
        why+=("held"$'\x1f'"$k")
        holds+=$'\n'"HOLD"$'\t'"$wpath"$'\t'"$k"$'\t'"seedling"$'\t'"$EPOCHSECONDS"$'\t'
      done
    fi
    judged_head=$(_wt_read_git "$wpath" rev-parse --verify HEAD^{commit} 2>/dev/null)
    _wt_landed "$wpath" "$wbranch" "${merged[${wbranch:-/}]}" ||
      why+=("unmerged"$'\x1f'"$(_wt_read_git "$wpath" rev-list --count origin/$ORBIT_BASE..HEAD 2>/dev/null)")
    nested=''
    for p in $remaining; do [[ $p == "$wpath"/* ]] && { nested=$p; break; }; done
    [[ -n $nested ]] && why+=("nested"$'\x1f'"$nested")
    dirty=$(_wt_dirty "$wpath") || { why+=("locked"$'\x1f'"cannot verify git status or base content"); dirty=''; }
    [[ -n $dirty ]] && why+=("$dirty")
    # The merged-PR guard: a finished session here (idle interactive or background) is ended only when a
    # merged PR of this branch carried its HEAD; without one each session is a blocker (nopr) and stays.
    iw=(); for k in ${=istop[$wpath]}; do iw+=("${k%%:*} ${k#*:}"); done
    if (( ! unattended )); then
      if [[ -n ${istop[$wpath]}${bgstop[$wpath]}${bgremove[$wpath]} ]]; then
        pr=''
        for k in ${=merged[${wbranch:-/}]}; do _wt_read_git "$wpath" merge-base --is-ancestor HEAD "${k#*:}" 2>/dev/null && { pr=${k%%:*}; break; }; done
        if [[ -n $pr ]]; then for k in ${=istop[$wpath]}; do rest[$wpath]+="$k "; done   # groups, never blocks
        else
          for k in ${=istop[$wpath]}; do why+=("nopr"$'\x1f'"${k%%:*} (pid ${k#*:})"); done
          bi=(${=bgstop[$wpath]}); bp=(${=bgpid[$wpath]})
          for (( i = 1; i <= ${#bi}; i++ )); do why+=("nopr"$'\x1f'"claude bg (pid $bp[i]) session $bi[i]"); done
          for k in ${=bgremove[$wpath]}; do why+=("nopr"$'\x1f'"claude session $k"); done
        fi
      fi
    fi
    stopnote=${bgstop[$wpath]:+stops finished session ${bgstop[$wpath]% }}
    bp=(${=bgpid[$wpath]})
    (( ${#iw} )) && stopnote="${stopnote:+$stopnote; }ends idle session ${(j:, :)iw}"
    if (( dry && ! unattended )); then   # WT <path> <branch> <eligible> <tasks> <edited> <commit> <merged> <note> <blocker>...
      times=$'\t\t'
      (( preview )) && times=$(_wt_times "$wpath")
      notes=(); for k in ${(u)=rest[$wpath]}; do notes+=("rest"$'\x1f'"$k"); done   # groups, never blocks
      records+=("WT"$'\t'"$wpath"$'\t'"$wbranch"$'\t'"$(( ${#why} == 0 ))"$'\t'"$ids"$'\t'"$times"$'\t'"$stopnote")
      facts=($why $notes)
      (( ${#facts} )) && records[-1]+=$'\t'"${(pj:\t:)facts}"
      # Only unique work needs decision facts; eligible/held-only rows need no additional Git scan.
      if (( ! summary )); then
        for k in $why; do
          if [[ $k == (unmerged|dirty)$'\x1f'* ]]; then
            detail_record=$(node "$OPS_DIR/wt_snapshot.mjs" facts "$wpath" "$wbranch" "origin/$ORBIT_BASE" 2>/dev/null)
            [[ -n $detail_record ]] && records+=("$detail_record")
            break
          fi
        done
      fi
    fi

    if (( _wt_archive )); then
      # Archiving never ends a session, including an idle holder whose path hold is advisory to clean.
      [[ -n ${rest[$wpath]} ]] && why+=("held"$'\x1f'"${rest[$wpath]}")
      [[ -n $wbranch ]] || why+=("detached"$'\x1f'"archive requires a branch")
      for p in $remaining; do
        [[ $p != "$main" && $wpath == "$p"/* ]] && why+=("nested"$'\x1f'"inside $p")
      done
      why=( ${why:#unmerged$'\x1f'*} )
      why=( ${why:#dirty$'\x1f'*} )
    fi
    if (( ${#why} )); then
      reason=$(_wt_why $why)
      kept+=("${wbranch:-${wpath:t} (detached)}"$'\t'"$reason"$'\t'"$wpath")
      for k in ${(u)${why%%$'\x1f'*}}; do tally[$k]=$(( ${tally[$k]:-0} + 1 )); done
      (( quiet )) || printf "${OPS_DIM}· keep: %s${OPS_RESET}\n" "$reason"
      if [[ -n $_wt_target ]]; then
        print -r -- "Resume: wt ${(q)wbranch} (or WORKTREES, r); preserve and remove: orbit wt archive ${(q)wpath}"
        print -r -- "For an ended owner's lock: orbit wt claim ${(q)wpath}; a live holder must finish first."
      fi
      continue
    fi
    if (( unattended && ${#removed} >= 5 )); then
      (( ++_wt_auto_left )); continue
    fi
    if (( dry )); then
      removed+=("$wbranch"$'\t'"$wpath")
      (( quiet )) || printf "${OPS_OK}✓ would remove%s${OPS_RESET}\n" "${stopnote:+ ($stopnote)}"
    elif (( _wt_archive )); then
      archive_ref=$(node "$OPS_DIR/wt_snapshot.mjs" archive "$wpath" "$wbranch" "$judged_head")
      if [[ -z $archive_ref ]] || ! stay=$(_wt_transition _wt_archive_retire "$wpath" "$wlockwhy" "$trash/${#removed}-${wpath:t}"); then
        kept+=("$wbranch"$'\t'"archive refused: $stay"$'\t'"$wpath")
        print -r -- "archive refused; worktree kept: $stay"
        [[ -n $archive_ref ]] && print -r -- "Snapshot retained: $archive_ref"
        continue
      fi
      removed+=("$wbranch"$'\t'"$wpath")
      print -r -- "archived and removed: $archive_ref (local branch kept)"
    elif (( ! unattended )) && [[ -n ${bgstop[$wpath]} ]] && ! _wt_stop ${=bgstop[$wpath]}; then
      kept+=("$wbranch"$'\t'"could not stop session ${bgstop[$wpath]% }"$'\t'"$wpath")
      printf "${OPS_FAIL}· keep: could not stop session %s${OPS_RESET}\n" "${bgstop[$wpath]% }"
      continue
    elif (( ! unattended && ${#iw} )) && ! _wt_end "$wpath" ${=istop[$wpath]}; then   # never removed under a live agent
      kept+=("$wbranch"$'\t'"could not stop session ${(j:, :)iw}"$'\t'"$wpath")
      printf "${OPS_FAIL}· keep: could not stop session %s${OPS_RESET}\n" "${(j:, :)iw}"
      continue
    # The last look (_wt_recheck): the judgement above is seconds old by now, and an agent may have started in it.
    elif ! stay=$(_wt_recheck "$wpath" ${=rest[$wpath]} ${=istop[$wpath]} claude:$^bp); then
      kept+=("$wbranch"$'\t'"$stay"$'\t'"$wpath")
      (( quiet )) || printf "${OPS_FAIL}· keep: %s${OPS_RESET}\n" "$stay"
      if (( unattended )) && [[ $stay == 'cannot verify '* ]]; then auto_refused=1; break; fi
      continue
    elif [[ -n $wbranch ]] && ! git -C "$wpath" merge-base --is-ancestor "$judged_head" "origin/$ORBIT_BASE" 2>/dev/null &&
        ! _wt_keep_landed "$wpath" "$wbranch" "$judged_head"; then
      stay='cannot preserve commits under refs/orbit/landed/'
      kept+=("$wbranch"$'\t'"$stay"$'\t'"$wpath")
      (( quiet )) || printf "${OPS_FAIL}· keep: %s${OPS_RESET}\n" "$stay"
      continue
    # Under the transition lock, so no launch reserves it meanwhile (_wt_retire): release the lock that was judged,
    # if it is still the one there, move the folder into the trash and prune it. Then drop the branch; the bytes are
    # deleted afterwards.
    elif (( ! unattended )) && [[ -n ${bgremove[$wpath]} ]] && ! stay=$(_wt_remove_rows "$wpath" "$wlockwhy" "$trash/${#removed}-${wpath:t}" ${(u)=bgremove[$wpath]}); then
      kept+=("$wbranch"$'\t'"$stay"$'\t'"$wpath")
      printf "${OPS_FAIL}· keep: %s${OPS_RESET}\n" "$stay"
      continue
    elif { (( unattended )) || [[ -z ${bgremove[$wpath]} ]]; } && ! stay=$(_wt_transition _wt_retire "$wpath" "$wlockwhy" "$trash/${#removed}-${wpath:t}"); then
      kept+=("$wbranch"$'\t'"$stay"$'\t'"$wpath")
      (( quiet )) || printf "${OPS_FAIL}· keep: %s${OPS_RESET}\n" "$stay"
      continue
    else
      git -C "$main" branch -D -q "$wbranch" 2>/dev/null
      removed+=("$wbranch"$'\t'"$wpath")
      (( quiet )) || printf "${OPS_OK}✓ removed%s${OPS_RESET}\n" "${stopnote:+ (${${stopnote/stops/stopped}/ends/ended})}"
    fi
    remaining=(${remaining:#$wpath})
  done < "$candidates"
  rm -f "$candidates"
  # Orphaned folders (_wt_orphans): listed apart (ORPHAN records, the ORPHANED group), never judged, counted with the
  # eligible or kept, or removed here, attended or not: git cannot say whether their work landed. wt drop removes one.
  local -a orphans
  if (( ! unattended && ! decision_count )) && [[ -z $_wt_target ]]; then
    orphans=(${(f)"$(_wt_orphans)"})
    for p in $orphans; do records+=("ORPHAN"$'\t'"$p"); done
  fi

  if (( decision_count )); then
    { print -r -- "$holds"; print -rl -- $records; } | node "$OPS_DIR/clean_view.mjs" --decision-count
    return
  fi
  if (( dry && ! preview && ! summary && ! unattended )); then
    { print -r -- "$holds"; print -rl -- $records; } | node "$OPS_DIR/clean_view.mjs" --decisions
  fi
  if (( preview )); then
    [[ -n $prpid ]] && wait $prpid 2>/dev/null
    [[ -n $factpid ]] && wait $factpid 2>/dev/null
    { [[ -s $factfile ]] && cat "$factfile"
      print -r -- "$holds"
      print -rl -- $records
      [[ -n $captured ]] && printf 'CAPTURED\t%s\n' "$captured"
      for line in ${(f)unavailable}; do printf 'UNAVAILABLE\t%s\n' "$line"; done
      for line in ${(f)sessions}; do printf 'SESSION\t%s\n' "$line"; done
      node "$OPS_DIR/agent_rows.mjs" runs "$main" "${ORBIT_STATE_DIR:-$main/.orbit}"
    } |
      OPS_VIEW_SELF=${OPS_VIEW_SELF:-$$} OPS_PRS_FILE=$_OPS_PRS node "$OPS_DIR/clean_view.mjs"
    rm -f "$factfile"
    return
  fi
  if (( summary )); then   # counts, why the kept stay (a worktree counts once per kind), eligible names
    local -A word=(agent 'agent in it' job 'agent job' held 'held by an agent' unmerged "not in $ORBIT_BASE"
      dirty 'local changes' locked locked detached detached nested 'holds a worktree' nopr 'no merged PR')
    local -a parts; for k in ${(ko)tally}; do parts+=("${word[$k]:-$k} ${tally[$k]}"); done
    print "${OPS_BOLD_OK}${#removed} eligible now${OPS_RESET} · ${OPS_BOLD}${#kept} kept${OPS_RESET}${parts:+  ${OPS_DIM}(${(j: · :)parts})${OPS_RESET}}${orphans:+ · ${OPS_WARN}${#orphans} orphaned${OPS_RESET}}"
    (( ${#removed} )) && print "\n${OPS_BOLD}Would be removed${OPS_RESET}"
    for k in $removed; do print "  ${OPS_OK}✓${OPS_RESET} ${k%%$'\t'*}"; done
    return 0
  fi
  if (( unattended )); then
    _wt_auto_kept=${#kept}
    for k in $kept; do
      f=("${(@ps:\t:)k}"); _wt_auto_reason+="$f[1]: $f[2]; "
    done
    if (( dry )); then _wt_auto_reason="dry run: would remove ${#removed}; $_wt_auto_reason"
    else _wt_auto_removed=${#removed}; fi
    [[ -n $_wt_clean_lock ]] && { zsystem flock -u "$_wt_clean_lock"; _wt_clean_lock=''; }
    (( dry )) || ( trap '' HUP; _wt_sweep_trash "$trash" "$trash_owner" >/dev/null 2>&1 & )
    return $auto_refused
  fi
  print -P "${OPS_OK}${${dry/1/would remove}/0/removed} ${#removed}${OPS_RESET} · ${OPS_MUTED}kept ${#kept} · $(( EPOCHSECONDS - t0 ))s${OPS_RESET}"
  (( dry || ! ${#orphans} )) || print -r -- "${#orphans} orphaned worktree folder(s) left as they are: wt clean -n lists them; orbit wt drop <path> removes one"
  ops_result "${${dry/1/would remove}/0/removed} ${#removed}, kept ${#kept}"
  # Nothing is removed past this point: the next clean-up need not wait for the sweep.
  [[ -n $_wt_clean_lock ]] && { zsystem flock -u "$_wt_clean_lock"; _wt_clean_lock=''; }
  # Free the disk space (node_modules can be GBs per worktree) in a detached background job that survives the
  # terminal (SIGHUP ignored), deleting gently (_wt_sweep_trash).
  (( dry )) || { ( trap '' HUP; _wt_sweep_trash "$trash" "$trash_owner" >/dev/null 2>&1 & ); print -P "${OPS_MUTED}freeing disk space in the background, gently (~/.cache/wt-trash/sweep.log)${OPS_RESET}"; }
  if [[ -n $_wt_target ]]; then
    (( ${#removed} == 1 )) && return 0
    (( ${#kept} )) || print -r -- "No removable registered worktree at $_wt_target"
    return 1
  fi
  return 0
}

# _wt_sweep_trash <trash run folder> [cleaner pid]: delete the worktrees _wt_clean moved there, one at a time, at the lowest CPU
# priority (nice -n 19) under the background CPU and I/O policy where there is one (taskpolicy -b on macOS, ionice
# -c3 on Linux), so the deletes of their node_modules (hundreds of thousands of files each, every one a file event
# fseventsd, Spotlight and Time Machine consume) trickle out instead of arriving at full speed. A line per worktree
# goes to ~/.cache/wt-trash/sweep.log; then the emptied run folder goes. What fails to delete stays, logged.
# After its own run, recover abandoned runs (including old runs without PID records). The short shared lock
# makes publishing/claiming a run atomic; the live owner PID protects it throughout filling and deletion.
_wt_sweep_trash() {
  local trash item log="$HOME/.cache/wt-trash/sweep.log" t0 rc owner trash_lock
  local -aU runs; runs=("$1" "$HOME/.cache/wt-trash"/run.*(N/))
  local -a gentle; gentle=(nice -n 19)
  if command -v taskpolicy >/dev/null; then gentle+=(taskpolicy -b)
  elif command -v ionice >/dev/null; then gentle+=(ionice -c3); fi
  zmodload zsh/system || return 1
  : >> "$HOME/.cache/wt-trash/.sweep.lock" || return 1
  for trash in "${runs[@]}"; do
    # A stopped publisher can hold this otherwise short lock indefinitely. Leave every unclaimed run
    # alone on refusal; a later clean can retry once the publisher releases it.
    if ! zsystem flock -t 2 -i 0.05 -f trash_lock "$HOME/.cache/wt-trash/.sweep.lock"; then
      print -r -- "$(strftime '%Y-%m-%dT%H:%M:%S' $EPOCHSECONDS) cannot claim trash $trash within 2s; it stays; retry wt clean after the current sweep exits" >> "$log"
      return 1
    fi
    {
      [[ -d $trash && ! -L $trash ]] || continue
      # Accept the caller's handoff only while it is still the recorded owner: another sweeper may have
      # recovered this run if the cleaner exited before its detached child got scheduled.
      if [[ -e $trash.pid || -L $trash.pid ]]; then
        owner=''
        if [[ -L $trash.pid ]] || ! IFS= read -r owner < "$trash.pid" || [[ $owner != <1-> ]]; then
          print -r -- "$(strftime '%Y-%m-%dT%H:%M:%S' $EPOCHSECONDS) cannot read owner for $trash; it stays" >> "$log"
          continue
        fi
        if [[ $trash != $1 || $owner != $2 ]]; then
          kill -0 "$owner" 2>/dev/null && continue
        fi
      fi
      # Never truncate the last complete owner record if the process dies while writing its replacement.
      print -r -- "$sysparams[pid]" > "$trash.pid.next" && mv -f -- "$trash.pid.next" "$trash.pid" || return 1
    } always { zsystem flock -u "$trash_lock"; }
    for item in "$trash"/*(DN); do
      t0=$EPOCHSECONDS
      "${gentle[@]}" rm -rf -- "$item"; rc=$?
      if (( rc == 0 )) && [[ ! -e $item ]]; then
        print -r -- "$(strftime '%Y-%m-%dT%H:%M:%S' $EPOCHSECONDS) swept ${item:t} in $(( EPOCHSECONDS - t0 ))s" >> "$log"
      else
        print -r -- "$(strftime '%Y-%m-%dT%H:%M:%S' $EPOCHSECONDS) could not delete ${item:t} (rm exit $rc); it stays in $trash" >> "$log"
      fi
    done
    rmdir "$trash" 2>/dev/null && rm -f -- "$trash.pid" "$trash.pid.next"
  done
  return 0
}

# _ghostty_tabs: TAB title folder terminal-id tab-index tab-count. Identity never comes from title.
_ghostty_tabs() {
  _in_ghostty || return 0
  osascript -e 'on run argv
  tell application "Ghostty"
    set out to ""
    set opsWindow to ""
    if item 2 of argv is not "" then
      repeat with w in windows
        repeat with term in terminals of w
          if (id of term) is (item 2 of argv) then set opsWindow to id of w
        end repeat
      end repeat
    end if
    repeat with w in windows
      repeat with t in tabs of w
        repeat with term in terminals of t
          if item 1 of argv is "--identities" then
            set sameWindow to ((id of w) is opsWindow)
            set out to out & "TERMINAL" & (ASCII character 9) & (id of term) & (ASCII character 9) & (index of t) & (ASCII character 9) & (count of tabs of w) & (ASCII character 9) & sameWindow & linefeed
          else
            set out to out & "TAB" & (ASCII character 9) & (name of t) & (ASCII character 9) & (working directory of term) & linefeed
          end if
        end repeat
      end repeat
    end repeat
    return out
  end tell
  end run' "${1:-}" "${_AGENT_TERM:-}" 2>/dev/null
}

# _wt_procs: "PROC<TAB>pid<TAB>command<TAB>folder<TAB>parent pid<TAB>arguments" for every process: each
# one's working folder from one lsof (~0.2 s), its arguments from one ps.
_wt_procs() {
  local utf8=C.UTF-8
  [[ $OSTYPE == darwin* ]] && utf8=en_US.UTF-8   # lsof names must match the worktree's own path bytes
  if [[ $1 == --strict ]]; then
    local raw errors rc
    errors=$(mktemp "${TMPDIR:-/tmp}/wt-lsof.XXXXXX") || return 1
    # -w suppresses benign mount-table stat warnings on Linux (tracefs/fuse/overlay) while keeping real errors and nonzero exits fail-closed.
    raw=$(LC_ALL=$utf8 lsof -w -n -P -a -u "$UID" -d cwd -F pRcn 2> "$errors"); rc=$?
    if (( rc )) || [[ -s $errors ]]; then rm -f "$errors"; return 1; fi
    rm -f "$errors"
    # Refuse incomplete visibility within this UID: missing self row or unreadable cwd pseudo-names.
    print -r -- "$raw" | awk -v self="$2" '
      /^p/ { p=substr($0,2) } /^n/ { if (substr($0,2,1) != "/" || $0 ~ /Permission denied|readlink:|stat:/) bad=1; seen[p]=1 }
      END { exit (bad || !seen[self]) }' || return 1
    print -r -- "$raw" | awk '/^p/{p=substr($0,2)} /^R/{r=substr($0,2)} /^c/{c=substr($0,2)} /^n/{print "PROC\t" p "\t" c "\t" substr($0,2) "\t" r}'
    return
  fi
  { ps -axo pid=,args= 2>/dev/null | awk '{ gsub(/\t/, " "); p = $1; sub(/^ *[0-9]+ /, ""); print "ARGS\t" p "\t" substr($0, 1, 120) }'
    LC_ALL=$utf8 lsof -n -P -a -d cwd -F pRcn 2>/dev/null |
      awk '/^p/{p=substr($0,2)} /^R/{r=substr($0,2)} /^c/{c=substr($0,2)} /^n/{print "PROC\t" p "\t" c "\t" substr($0,2) "\t" r}'
  } | awk -F'\t' '$1 == "ARGS" { a[$2] = $3; next } { print $0 "\t" a[$2] }'
  return 0
}

# _wt_facts [--trunk]: the plain facts the WORKTREES view draws beside _wt_clean's verdicts, one record per
# line (clean_view.mjs). Nothing here judges a worktree. TRUNK: origin/$ORBIT_BASE's newest commit; MAIN: the
# main checkout's branch, behind and ahead counts; BRANCH: every branch with commits not in
# origin/$ORBIT_BASE, with its worktree, or none when parked (a detached worktree has no branch name). Without
# --trunk also TAB (open Ghostty tabs) and PROC (every process's folder): who has each worktree open.
_wt_facts() {
  setopt localoptions nomonitor nonotify
  local main=$ORBIT_MAIN wpath b ahead behind tabs='' tpid=''
  local -A out   # branches checked out in some worktree
  if [[ $1 != --trunk ]]; then   # the Ghostty tabs are the slowest step: start them first
    tabs=$(mktemp "${TMPDIR:-/tmp}/wt-tabs.XXXXXX") && { _ghostty_tabs > "$tabs" & tpid=$!; }
  fi
  print -r -- "TRUNK"$'\t'"$(git -C "$main" log -1 --format='%h%x09%s' origin/$ORBIT_BASE 2>/dev/null)"
  print -r -- "MAIN"$'\t'"$main"$'\t'"$(git -C "$main" branch --show-current 2>/dev/null)"$'\t'"$(git -C "$main" rev-list --count HEAD..origin/$ORBIT_BASE 2>/dev/null)"$'\t'"$(git -C "$main" rev-list --count origin/$ORBIT_BASE..HEAD 2>/dev/null)"
  while IFS=$'\t' read -r wpath b; do
    [[ -n $b ]] && out[$b]=1
    [[ $wpath == "$main" || $wpath == "$ORBIT_BRAINSTORM" || ! -d $wpath ]] && continue
    ahead=$(_wt_read_git "$wpath" rev-list --count origin/$ORBIT_BASE..HEAD 2>/dev/null)
    (( ${ahead:-0} )) || continue
    behind=$(_wt_read_git "$wpath" rev-list --count HEAD..origin/$ORBIT_BASE 2>/dev/null)
    print -r -- "BRANCH"$'\t'"$b"$'\t'"$ahead"$'\t'"${behind:-0}"$'\t'"$wpath"
  done < <(git -C "$main" worktree list --porcelain | awk '
      /^worktree /{ if (w) print w "\t" b; w=substr($0,10); b="" }
      /^branch refs\/heads\//{ b=substr($0,19) }
      END{ if (w) print w "\t" b }')
  for b in ${(f)"$(git -C "$main" for-each-ref --format='%(refname:short)' refs/heads/ --no-merged origin/$ORBIT_BASE 2>/dev/null)"}; do
    (( ${${=ORBIT_PROTECTED}[(Ie)$b]} )) || [[ -n ${out[$b]} ]] && continue   # protected branches; checked-out ones are above
    print -r -- "BRANCH"$'\t'"$b"$'\t'"$(git -C "$main" rev-list --count origin/$ORBIT_BASE.."$b")"$'\t'"$(git -C "$main" rev-list --count "$b"..origin/$ORBIT_BASE)"$'\t'
  done
  [[ $1 == --trunk ]] && return 0
  _wt_procs
  [[ -n $tpid ]] && wait $tpid 2>/dev/null
  [[ -s $tabs ]] && cat "$tabs"
  rm -f "$tabs"
  return 0
}

# _wt_view_rows [self]: the WORKTREES view's rows, "<tip><TAB><line>": _wt_clean --preview's judgement and
# the plain facts beside it, laid out by clean_view.mjs at the list's width. self = the pid of the shell
# that opened the view, whose own processes (fzf, lsof, node) the view never shows.
_wt_view_rows() {
  OPS_VIEW_TIPS=1 OPS_VIEW_ACTIONS=1 OPS_VIEW_SELF=${1:-$$} OPS_VIEW_WIDTH=$(( ${FZF_COLUMNS:-${COLUMNS:-100}} - 4 )) _wt_clean --preview
}

# _wt_view_key <clean|dry>: the WORKTREES view's c and n keys, which fzf runs on the terminal (execute)
# before it reloads the rows. c is CLEAN UP: the unchanged _wt_clean, which fetches origin/$ORBIT_BASE and
# judges every worktree afresh, never from the rows on screen, run through _ops_run so it prints its
# phases, goes into the activity log and ends in the completion toast. n is the dry run (_wt_clean -n),
# which waits for a key so its list stays readable.
_wt_view_key() {
  local k
  case $1 in
    clean) _ops_run 'CLEAN UP' _wt_clean ;;
    dry) _wt_clean -n; print -n -- "
  ${OPS_DIM}press any key for the view${OPS_RESET}"; read -s -k 1 k; print; _ops_drain ;;
  esac
}

# Locate only the selected live agent's recorded terminal, with a fresh agent/process lookup.
_wt_agent_go() {
  local key=$1 facts row tool pid kind dir term='' parent comm cwd i
  facts=$(_agent_holds) || return 1
  if [[ -n $2 ]]; then
    # FOR YOU supplies the recorded identity, never a mutable title. Use the same fresh
    # AGENT/process scan and shell map as WORKTREES, and focus only that exact terminal.
    term=$(print -r -- "$facts" | node "$OPS_DIR/for_you.mjs" verify "$2" "$_OPS_TABS")
    if [[ -z $term ]]; then print 'The recorded agent or terminal is unavailable; refresh and use its existing terminal.'; return 1; fi
    if _in_ghostty && osascript -e 'on run argv' -e 'tell application "Ghostty" to focus terminal id (item 1 of argv)' -e 'end run' "$term"; then return 0; fi
    print 'The recorded Ghostty terminal is unavailable.'; return 1
  fi
  row=$(print -r -- "$facts" | awk -F '\t' -v k="$key" '$1 == "AGENT" && $2 == k {print $3 "\x1f" $4 "\x1f" $6 "\x1f" $9; exit}')
  [[ -n $row ]] || { print 'Agent is no longer live; ctrl-r reloads.'; return 0; }
  IFS=$'\x1f' read -r tool pid kind dir <<< "$row"
  if [[ $kind != bg && $tool != chain ]]; then
    for i in {1..32}; do
      [[ $pid == <-> && $pid -gt 1 ]] || break
      IFS=$'\t' read -r parent comm cwd <<< "$(_wt_whois "$pid")"
      [[ -n $parent ]] || break
      if [[ -s $_OPS_TABS/$pid ]]; then term=$(<"$_OPS_TABS/$pid"); break; fi
      [[ $parent == $pid ]] && break
      pid=$parent
    done
  fi
  if [[ -n $term ]] && _in_ghostty; then
    osascript -e 'on run argv' -e 'tell application "Ghostty" to focus terminal id (item 1 of argv)' -e 'end run' "$term" && return 0
    print 'The recorded Ghostty tab is no longer available.'
  fi
  if [[ $kind == bg || $tool == chain ]]; then print -r -- "$key runs in $(node "$OPS_DIR/agent_labels.mjs" background "$tool"), $dir"
  else print -r -- "$key runs in $dir; its Ghostty tab is unknown. Use its existing terminal."; fi
}

# Read only the identities and capabilities required by the selected action. Reusing the
# row builder prevents a stale stop/remove key from acquiring a different meaning.
_wt_pair_action() {
  setopt localoptions pipefail
  local action=$1 token=$2 result verb provider id dir key pid run line folder branch
  result=$({
    printf 'MAIN\t%s\n' "$ORBIT_MAIN"
    while IFS=$'\x1f' read -r folder branch _; do
      [[ $folder == "$ORBIT_MAIN" ]] && continue
      if [[ $folder == "$ORBIT_BRAINSTORM" ]]; then printf 'SPACE\t%s\n' "$folder"
      else printf 'WT\t%s\t%s\n' "$folder" "$branch"; fi
    done < <(_wt_candidates "$ORBIT_MAIN")
    _agent_holds || printf 'UNAVAILABLE\tagent holds\n'
    _wt_procs
    local listed
    if listed=$(_bg_sessions --view); then
      for line in ${(f)listed}; do printf 'SESSION\t%s\n' "$line"; done
    else printf 'UNAVAILABLE\tclaude\n'; fi
    node "$OPS_DIR/agent_rows.mjs" runs "$ORBIT_MAIN" "${ORBIT_STATE_DIR:-$ORBIT_MAIN/.orbit}"
  } | node "$OPS_DIR/clean_view.mjs" --pair-action "$action" "$token") || return 1
  IFS=$'\x1f' read -r verb provider id dir key pid run <<< "$result"
  case $verb in
    attach) command claude attach "$id" ;;
    'codex agents') command codex agents ;;
    'focus tab') _wt_agent_go "$key" ;;
    'dispatch status') orbit dispatch status --json | node "$OPS_DIR/agent_rows.mjs" status "$id" ;;
    'run status') orbit chain run status "$run" ;;
    stop)
      [[ -n $dir && $dir != "$ORBIT_MAIN" ]] || return 1
      case $provider in
        claude) command claude stop "$id" ;;
        codex) _wt_end "$dir" "$key" ;;
        mirror) [[ $pid == <-> && $pid -gt 1 ]] && _wt_signal INT "$pid" ;;
      esac ;;
    remove)
      [[ -n $dir && $dir != "$ORBIT_MAIN" ]] || return 1
      command claude rm "$id" || return $?
      # Some CLI versions report a refusal on stdout with a successful exit.
      local remaining
      remaining=$(_bg_sessions --view) || return 1
      if print -r -- "$remaining" | awk -F'\t' -v id="$id" '$2==id { found=1 } END {exit !found}'; then
        print -u2 'Claude still lists the selected row.'; return 1
      fi ;;
  esac
}

# _wt_view_drop_orphan <folder>: d on an ORPHANED row of WORKTREES. It asks first (a key read from stdin, the
# terminal under fzf), then runs wt drop, which rechecks that the folder is an orphan, for processes and holders.
_wt_view_drop_orphan() {
  local dir=$1 answer='' rc=1
  print -r -- "Remove the orphaned folder ${dir/#$HOME/~} and every file in it? Git cannot check its work. [y/N]"
  read -r -k 1 -u 0 answer; print
  if [[ $answer == [yY] ]]; then _wt_one drop "$dir"; rc=$?
  else print -r -- "Kept ${dir/#$HOME/~}."; fi
  if [[ -t 0 ]]; then print -n 'Press a key for WORKTREES'; read -sk 1; print; fi
  return $rc
}

# fzf's hidden base64 target is data, never shell source. Recheck work and holders after the provider choice.
_wt_view_action() {
  local action=$1 token=$2 dir key facts engine launch session brief command
  [[ $token != _ && -n $token ]] || { print 'Cannot resume: select a worktree with uncommitted or unpushed work.'; return 0; }
  IFS=$'\x1f' read -r dir key < <(node -e 'const t=JSON.parse(Buffer.from(process.argv[1],"base64url")); console.log([t.path||"",t.pair?"@pair":t.agent||""].join("\x1f"))' "$token")
  if [[ $key == @pair ]]; then
    local rc
    _wt_pair_action "$action" "$token"; rc=$?
    if [[ -t 0 ]]; then print -n 'Press a key for WORKTREES'; read -sk 1; print; fi
    return $rc
  fi
  if [[ $action == remove ]] && node -e 'const t=JSON.parse(Buffer.from(process.argv[1],"base64url")); process.exit(t.orphan && t.path ? 0 : 1)' "$token"; then
    _wt_view_drop_orphan "$dir"; return
  fi
  [[ $action == (stop|remove) ]] && { print 'Select an agent row offering this action.'; return 1; }
  if [[ $action == archive ]]; then
    node -e 'const t=JSON.parse(Buffer.from(process.argv[1],"base64url")); process.exit(t.archive && t.path ? 0 : 1)' "$token" ||
      { print 'Select a NEEDS A DECISION worktree to archive.'; return 1; }
    _wt_one archive "$dir"; return
  fi
  if [[ $action == goto ]]; then
    if [[ -z $key && -n $dir ]]; then
      facts=$(_agent_holds) || return 1
      key=$(print -r -- "$facts" | node "$OPS_DIR/clean_view.mjs" --holder "$dir") || return 1
    fi
    if [[ -n $key ]]; then _wt_agent_go "$key"
    else print -r -- "No live agent tab is known for $dir. Refresh to identify its provider and background session."; fi
    return
  fi
  [[ -n $dir && -d $dir ]] || { print 'Cannot resume: this row is a live agent or the worktree disappeared.'; return 0; }
  engine=$(printf '%s\n' claude codex mirror antigravity | ops_fzf --title 'resume with' --header="$dir · landing consent is still required" \
    --keys='enter open,esc cancel' -- --no-sort)
  [[ $engine == (claude|codex|mirror|antigravity) ]] || return 0
  _wt_take "$dir" --check || return 1
  if [[ -z $(git --no-optional-locks -C "$dir" status --porcelain) && $(git -C "$dir" rev-list --count HEAD --not --remotes) == 0 ]]; then
    print 'Cannot resume: no uncommitted or unpushed work remains; ctrl-r reloads.'; return 0
  fi
  if [[ $engine == antigravity ]]; then _gemini_resume "$dir" "${dir:t} · resume" "$dir" || return 1; ops_result "resumed ${dir:t}"; return 0; fi
  launch=$(mktemp "${TMPDIR:-/tmp}/ops-wt-resume.XXXXXX") || return 1
  {
    node "$OPS_DIR/stranded_resume.mjs" worktree-launch "$dir" "$engine" ${${(M)action:#fresh}:+--fresh} > "$launch" || return 1
    session=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).session||"")' "$launch") || return 1
    brief=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).args.at(-1))' "$launch") || return 1
    if [[ $engine == mirror ]]; then _mirror_resume "$dir" "${dir:t} · resume" "$brief" "$session" '' || return 1; ops_result "resumed ${dir:t}"; return 0; fi
    command="$engine"
    if [[ -n $session ]]; then
      if [[ $engine == claude ]]; then command+=" --resume ${(q)session}"
      else command+=" resume ${(q)session}"; fi
    fi
    _agent_tab "$engine" "$dir" "${dir:t} · resume" "$command ${(q)brief}" || return 1
    ops_result "resumed ${dir:t}"
  } always { rm -f "$launch"; }
}

# _wt_view [--plain]: Ops → WORKTREES, and wt map: map and clean up in one view. The trunk
# band (origin/$ORBIT_BASE, every branch not in it, parked ones as display only, the main checkout's behind
# count) above every worktree with what keeps it, the folder it sits inside and who has it open, as
# _wt_clean --preview judges it: there is no second verdict. Opening it removes nothing. In the view, c
# runs CLEAN UP and n the dry run (_wt_view_key), then the rows reload; enter locates a live agent;
# r resumes idle work, R starts fresh, ctrl-r reloads; esc, q and ← go back. The bar explains the row's
# restore source or why it cannot resume. --plain, no fzf, or no terminal on stdout
# (an agent's shell, a pipe) prints the view instead; OPS_ASSUME_TTY=1 skips that last check for the
# tests, whose fake fzf needs no terminal. The plain view runs in a subshell, so its background probes
# print no job notices. The braces matter: zsh abandons the whole command line (here the ops loop, which would drop to the
# shell) when the last stage of a pipeline is a function with its own redirect and fzf exits 130 (esc).
_wt_view() {
  if [[ $1 == --plain ]] || { [[ ! -t 1 ]] && [[ $OPS_ASSUME_TTY != 1 ]]; } || ! command -v fzf >/dev/null; then
    ( OPS_VIEW_SELF=$$ _wt_clean --preview ); return
  fi
  local -x FORCE_COLOR=${FORCE_COLOR-1}
  local src="source ${(q)OPS_DIR}/agents.zsh" reload
  reload="reload-sync($src; _wt_view_rows $$)"
  # One viewer owns this handoff; standalone wt map leaves no result for a later Ops invocation.
  local -x OPS_LAST_FILE; OPS_LAST_FILE=$(mktemp "${TMPDIR:-/tmp}/ops-last.XXXXXX") || return 1
  local field
  local -a last
  {
  { _wt_view_rows $$ |
    ops_fzf --title 'worktrees: map and clean up' --mode view --size tip \
        --header='✓ eligible · ✗ keeps it · ! warns only (tabs and shells never block) · c cleans · a archives selected decision' \
        --keys='enter open,x stop,d remove,r resume,R fresh,a archive,c clean now,n dry run,ctrl-r reload,esc q back' --preview='printf "%b\n" {1}' -- \
        --delimiter=$'\t' --with-nth=2 --no-sort \
        --bind="c:execute($src; _wt_view_key clean)+$reload" \
        --bind="n:execute($src; _wt_view_key dry)+$reload" \
        --bind="enter:execute($src; _wt_view_action goto {3})" \
        --bind="x:execute($src; _wt_view_action stop {3})+$reload" \
        --bind="d:execute($src; _wt_view_action remove {3})+$reload" \
        --bind="r:execute($src; _wt_view_action resume {3})+$reload" \
        --bind="R:execute($src; _wt_view_action fresh {3})+$reload" \
        --bind="a:execute($src; _wt_view_action archive {3})+$reload" \
        --bind="ctrl-r:$reload" --bind='q:abort,left:abort'; } >/dev/null
    while IFS= read -r -d $'\0' field; do last+=("$field"); done < "$OPS_LAST_FILE"
    if (( $#last == 6 )); then typeset -ga _OPS_LAST; _OPS_LAST=("${last[@]}"); fi
  } always { rm -f "$OPS_LAST_FILE"; }
  return 0
}

# _wt_stranded [--plain]: the read-only list of stranded tasks: every task file on a
# branch or in a worktree that origin/$ORBIT_BASE lacks, with its status, branches, pushed or not and open
# PR (stranded_tasks.mjs). In a terminal with fzf it opens as a viewer like the map: the bar under the
# list names the highlighted task's file and branches, then the task file itself, its Markdown drawn by
# markdown_view.mjs (a task only on a branch has no local file to draw). Ops shows the same list as row 10, NOT LANDED.
_wt_stranded() {
  if [[ $1 == --plain || ! -t 1 ]] || ! command -v fzf >/dev/null; then
    node "$OPS_DIR/stranded_tasks.mjs" --repo "$ORBIT_MAIN"; return
  fi
  local -x FORCE_COLOR=${FORCE_COLOR-1}
  local picked key id
  # Keep the streaming Node producer from restoring terminal modes beneath fzf.
  picked=$({ node "$OPS_DIR/stranded_resume.mjs" rows "$ORBIT_MAIN" </dev/null 2> >(cat >&2) |
    ops_fzf --title 'tasks not landed' --mode view --size tip \
        --header="task files on a branch or in a worktree, not on origin/$ORBIT_BASE" \
        --keys='r resume,R fresh,o open file,esc q enter or ← back' \
        --preview="printf '%s\n\n' {2}; [ {3} = __no_file__ ] || node ${(q)OPS_DIR}/markdown_view.mjs {3} --width \$FZF_PREVIEW_COLUMNS" -- \
        --delimiter=$'\t' --with-nth=1,2 --no-sort --expect=r,R \
        --bind="o:transform-header:node ${(q)OPS_DIR}/open_file.mjs --bar {3}" --bind='enter:abort,q:abort,left:abort'; })
  key=${picked%%$'\n'*}; picked=${picked#*$'\n'}; id=${picked%%$'\t'*}
  if [[ -n $id && $id != __empty__ ]]; then
    if [[ $key == R ]]; then _wt_resume "$id" --fresh
    elif [[ $key == r ]]; then _wt_resume "$id"; fi
  fi
  return 0
}

# Resolve again after the choices; never infer landing permission from opening a session.
_wt_resume() {
  local id=$1 fresh=$2 rows branch engine record launch dir pr file brief session held facts command
  rows=$(node "$OPS_DIR/stranded_resume.mjs" candidates "$ORBIT_MAIN" "$id") || return 1
  if [[ $rows == *$'\n'* ]]; then
    branch=$(print -r -- "$rows" | ops_fzf --title 'which stranded branch' --keys='enter choose,esc cancel' -- \
      --delimiter=$'\t' --no-sort | cut -f1)
  else branch=${rows%%$'\t'*}; fi
  [[ -n $branch ]] || return 0
  engine=$(printf '%s\n' claude codex mirror antigravity | ops_fzf --title 'resume with' --header="$id · $branch · landing consent is still required" \
    --keys='enter open,esc cancel' -- --no-sort)
  [[ $engine == (claude|codex|mirror|antigravity) ]] || return 0
  record=$(mktemp "${TMPDIR:-/tmp}/ops-resume.XXXXXX") || return 1
  launch=$(mktemp "${TMPDIR:-/tmp}/ops-resume-launch.XXXXXX") || { rm -f "$record"; return 1; }
  {
    node "$OPS_DIR/stranded_resume.mjs" resolve "$ORBIT_MAIN" "$id" "$branch" > "$record" || return 1
    IFS=$'\x1f' read -r dir pr file < <(node -e 'const t=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log([t.worktree||"",t.pr||"",t.path].join("\x1f"))' "$record")
    if [[ -z $dir ]]; then
      git check-ref-format --branch "$branch" >/dev/null || return 1
      dir="$ORBIT_WT/${branch//\//-}"
      _wt_orphan_refuse resume "$dir" || return 1
      if git -C "$ORBIT_MAIN" show-ref -q --verify "refs/heads/$branch"; then _orbit_new_worktree resume "$dir" "$branch" || return 1
      elif git -C "$ORBIT_MAIN" show-ref -q --verify "refs/remotes/origin/$branch"; then _orbit_new_worktree resume "$dir" --no-track -b "$branch" "origin/$branch" || return 1
      else print -u2 'resume: branch disappeared; rescan'; return 1; fi
    fi
    [[ -d $dir ]] || { print -u2 'resume: worktree disappeared; rescan'; return 1; }
    [[ $(git -C "$dir" branch --show-current) == "$branch" || $branch == '(detached '* ]] || { print -u2 'resume: worktree changed branch; rescan'; return 1; }
    facts=$(_agent_holds) || { print -u2 'resume: cannot verify live agents; rescan'; return 1; }
    held=$(print -r -- "$facts" | _binding_holds "$dir")
    if [[ -n $held ]]; then
      print -r -- "$id already has an agent ($held) in $dir. Use its existing tab or claude agents."
      ops_result --outcome not-performed 'existing agent located'; return 0
    fi
    _agent_guard "$engine" "$dir" || return 1
    node "$OPS_DIR/stranded_resume.mjs" launch "$record" "$dir" "$engine" ${fresh:+$fresh} > "$launch" || return 1
    session=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).session||"")' "$launch") || return 1
    brief=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).args.at(-1))' "$launch") || return 1
    if [[ $engine == mirror ]]; then _mirror_resume "$dir" "$id · resume" "$brief" "$session" "$id" || return 1; ops_result "resumed $id"; return 0; fi
    if [[ $engine == antigravity ]]; then _gemini_resume "$dir" "$id · resume" "$dir" || return 1; ops_result "resumed $id"; return 0; fi
    command="$engine"
    if [[ -n $session ]]; then
      if [[ $engine == claude ]]; then command+=" --resume ${(q)session}"
      else command+=" resume ${(q)session}"; fi
    fi
    # The tab's claude/codex wrapper reserves the worktree (_agent_reserve): it takes the stranded session's lock
    # over once no live agent holds it (checked above too), and gives Codex, which runs no claim hook, a lasting lock.
    _agent_tab "$engine" "$dir" "$id · resume" "$command ${(q)brief}" || return 1
    ops_result "resumed $id"
  } always { rm -f "$record" "$launch"; }
}

# ── Ops: housekeeping for the main checkout (on the base branch) that every other worktree builds on ──
# ops, its preview cache, the completion toast and the activity log: ops_menu.zsh beside this file.
source "$OPS_DIR/einstein.zsh"
source "$OPS_DIR/bugbash.zsh"
source "$OPS_DIR/ops_menu.zsh"

# BACKLOG (the view _task_select opens, its live facts and the double-dispatch guard): backlog.zsh beside this file.
source "$OPS_DIR/backlog.zsh"
source "$OPS_DIR/help.zsh"

# _main_sync: bring the main checkout level with origin/$ORBIT_BASE (fetch, then fast-forward only), before the
# BACKLOG pick (_task_select, whichever agent it goes to) and again before a Claude launch, because the pick
# lists the ledger it holds and background sessions start from it (they load its hooks). It never dispatches
# from a stale checkout: a failed fetch, another branch, local changes or local commits (which
# cannot fast-forward) return 1 with the reason in $REPLY. Ops PULL, or tidying the checkout, brings it level.
_main_sync() {
  local result
  REPLY=''
  if result=$(node "$ORBIT_HOME/plugin/lib/launch-lock.mjs" "${CHAIN_RUNS_DIR:-$ORBIT_MAIN/.orbit/chain}" --sync "$ORBIT_MAIN" "$ORBIT_BASE" 2>&1); then
    if [[ -n $result ]]; then print -r -- "$result"; _ops_badge 0; fi
    return 0
  fi
  REPLY=$result
  print -r -- "$REPLY: nothing is dispatched from a stale checkout (Ops PULL brings it level)"
  return 1
}

# _engine_preview <engine> <task id>: the agent-choice pane: what the choice does, then the task.
_engine_preview() {
  case $1 in
    orbit-auto) print "${OPS_ACCENT}Let Orbit decide${OPS_RESET}\nRuns this task headless: no new tab and no questions to answer.\nOrbit rechecks the recommendation at launch; the model can change.\nUses the same routing, permissions and budget checks as orbit dispatch --headless.\nInspect progress with orbit dispatch status and orbit router report." ;;
    gemini) node "$OPS_DIR/router_dispatch_choice.mjs" "$ORBIT_MAIN" "$2" --gemini-preview ;;
    claude) print "${OPS_WARN}🟠 Claude, background${OPS_RESET}\nPulls $ORBIT_BASE, cuts the task worktree under .claude/worktrees and starts a named\nbackground session inside it. It shows in claude agents (⌘2)." ;;
    codex-tab) print "${OPS_SPINNER_COLOR}🟣 Codex, new tab${OPS_RESET}\nCuts the task worktree from fresh origin/$ORBIT_BASE and starts codex there in its own\ntab, whose title then shows Codex's live state." ;;
    mirror-tab) print "${OPS_ACCENT}🪞 Beam (Mirror), new tab${OPS_RESET}\nCuts the task worktree from fresh origin/$ORBIT_BASE and runs Reflection's mirror there in its\nown tab: the brief as one unattended turn on hosted Beam (Reflection by default), then the same conversation\ninteractively. Needs mirror on PATH and REFLECTION_API_KEY; task mirror-tab --host openrouter uses OPENROUTER_API_KEY; missing setup refuses, never Claude or Codex." ;;
  esac
  print; cd "$ORBIT_MAIN" && $ORBIT_BACKLOG_CLI show "$2"
}

# Keep the CLI's stdout separate from diagnostics; successful reads stay quiet.
_task_backlog_read() {
  local failure=$1 err rc; shift
  { err=$({ cd "$ORBIT_MAIN" && $ORBIT_BACKLOG_CLI "$@"; } 2>&1 >&3) } 3>&1
  rc=$?
  (( rc == 0 )) && return 0
  err=${err##*$'\n'}
  print -u2 -r -- "$failure${err:+: $err}"
  return $rc
}

# _task_claude_bg <action> <reserved worktree> <launch directory> <name> <brief> [flags...]
# Fixed and routed dispatch both hold the worktree reservation while resolving its conversation.
_task_claude_bg() {
  local action=$1 dir=$2 launch=$3 name=$4 brief=$5 sessions line session='' ended=''
  shift 5
  if [[ $action == continue ]]; then
    sessions=$(_bg_sessions) || { print -u2 -r -- "not dispatched: cannot verify background sessions for $dir"; return 1; }
    local -a row
    for line in "${(@f)sessions}"; do
      row=("${(@ps:\t:)line}")
      [[ $row[4] == "$dir" ]] || continue
      case $row[3] in
        done|completed|stopped|failed|cancelled|canceled|error)
          ended=${row[2]:-unknown}
          [[ -n $session ]] || session=$row[5] ;;
        *) print -u2 -r -- "not dispatched: $dir has background row $row[2] ($row[3]). Use claude agents."; return 1 ;;
      esac
    done
    if [[ -n $ended && -z $session ]]; then
      print -u2 -r -- "not dispatched: background row $ended in $dir has no sessionId. Use claude agents."
      return 1
    fi
  fi
  if [[ -n $session ]]; then
    launch=$dir
    set -- --resume "$session" "$@"
  else
    set -- "$@" -n "$name"
  fi
  (local _agent_reserved_dir=$dir; cd "$launch" && unset ORBIT_SESSION_ROLE && _agent_launch claude "$dir" --bg "$@" "$brief") || {
    print -u2 -r -- "not dispatched: $id (claude --bg failed; ${dir/#$HOME/~} released, so you can retry at once)"
    return 1
  }
}

# _task_pick [engine]: pick a task in the BACKLOG view, then Claude (background), Codex (worktree here or a new tab)
# or Beam (Mirror) (a new tab, or prepared in this shell).
# The guard comes first (_backlog_guard): a task a live agent holds is pointed at (the ⌘3 picker goes to its
# worktree) and a closed, blocked or stranded one is refused, so the key never starts a second dispatch. A
# view that could not sync the main checkout (<cache>/stale, from _task_select) was for inspection only, so
# nothing is dispatched or continued from it, for Claude or Codex.
_task_pick() {
  local picked id title engine=$1 mirror_host='' name ewt ebr dir brief rows c act why where stale outside_program='' confirmation line
  local -a f mirror_args
  if [[ -n $2 ]]; then
    [[ $engine == (mirror|mirror-tab) && $2 == --host && $3 == (reflection|openrouter) && $# == 3 ]] || { print -u2 'task: use task mirror|mirror-tab --host reflection|openrouter'; return 2; }
    mirror_host=$3; mirror_args=(--host "$mirror_host")
  fi
  c=$(mktemp -d "${TMPDIR:-/tmp}/ops-backlog.XXXXXX") || return 1
  picked=$(_task_select "$c") || { rm -rf "$c"; ops_result cancelled; return 0; }
  [[ -z $picked ]] && { rm -rf "$c"; ops_result cancelled; return 0; }
  IFS=$'\t' read -r id title <<< "$picked"
  line=$(_backlog_guard "$c" "$id")
  f=("${(@ps:\t:)line}"); act=$f[1] why=$f[2] where=$f[3]
  if [[ $act == refuse && $why == *'planned in program '* && $why == *'--outside-program'* ]]; then
    print -r -- "$why"
    read -r "confirmation?Type outside-program $id to hand this task outside its program: " </dev/tty
    if [[ $confirmation == "outside-program $id" ]]; then
      outside_program=--outside-program
      line=$(_backlog_guard "$c" "$id" --outside-program)
      f=("${(@ps:\t:)line}"); act=$f[1] why=$f[2] where=$f[3]
    fi
  fi
  [[ -s $c/stale ]] && stale=$(<"$c/stale")
  rm -rf "$c"
  case $act in
    goto) print -P "${OPS_WARN}$id is already in flight: ${why//\%/%%}${OPS_RESET}"
          # the ⌘3 picker goes to the existing work, with no second agent
          [[ $engine == (codex|mirror) && -d $where ]] && cd "$where" && print -P "${OPS_INFO}→ $where${OPS_RESET}" && _agent_retitle
          ops_result --outcome not-performed "$id already in flight"; return 0 ;;
    dispatch|continue) ;;
    refuse) print -P "${OPS_WARN}$id not dispatched: ${why//\%/%%}${OPS_RESET}"; ops_result --outcome not-performed "not dispatched: $id"; return 0 ;;
    *) print -u2 "task: no valid dispatch verdict; nothing dispatched"; return 1 ;;
  esac
  if [[ -n $stale ]]; then
    print -P "${OPS_WARN}$id not dispatched: ${stale//\%/%%}${OPS_RESET}"; ops_result --outcome not-performed "not dispatched: $id"; return 0
  fi
  case $act in
    continue) print -P "${OPS_ACCENT}$id is in flight with no live agent (${why//\%/%%}): continuing it${OPS_RESET}" ;;
    *) [[ -n $why ]] && print -P "${OPS_MUTED}$id: ${why//\%/%%}${OPS_RESET}" ;;
  esac
  if [[ -z $engine ]]; then
    local recommendation
    recommendation=$(node "$OPS_DIR/router_dispatch_choice.mjs" "$ORBIT_MAIN" "$id")
    engine=$(printf '%s\t%s\n' orbit-auto "${OPS_ACCENT}Let Orbit decide (${recommendation:-recommendation unavailable})${OPS_RESET}" \
      gemini "${OPS_ACCENT}Gemini (via Antigravity), headless${OPS_RESET}" \
      claude "${OPS_WARN}🟠 Claude, background${OPS_RESET}" codex-tab "${OPS_SPINNER_COLOR}🟣 Codex, new tab${OPS_RESET}" mirror-tab "${OPS_ACCENT}🪞 Beam (Mirror), new tab${OPS_RESET}" |
      ops_fzf --title 'who works on it' --prompt agent --header="$id  $title" --keys='enter dispatch,esc cancel' \
          --preview="source ${(q)OPS_DIR}/agents.zsh; _engine_preview {1} ${(q)id}" -- \
          --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
  fi
  [[ -n $engine ]] || { ops_result cancelled; return 0; }

  if [[ $engine == gemini ]]; then
    local gprofile
    gprofile=$(node "$OPS_DIR/router_dispatch_choice.mjs" "$ORBIT_MAIN" "$id" --gemini-profiles |
      ops_fzf --title 'which Gemini profile' --prompt profile --header="$id  $title" --keys='enter dispatch,esc cancel' \
          --preview="node ${(q)OPS_DIR}/router_dispatch_choice.mjs ${(q)ORBIT_MAIN} ${(q)id} --gemini-preview {1}" -- \
          --delimiter=$'\t' --with-nth=2 --no-sort | cut -f1)
    [[ -n $gprofile ]] || { ops_result cancelled; return 0; }
    _task_headless "$id" antigravity '' "$outside_program" '' "$gprofile" || return 1
    ops_result "dispatched $id with Gemini (via Antigravity, $gprofile), headless"
    return 0
  fi

  if [[ $engine == orbit-auto ]]; then
    node "$OPS_DIR/router_dispatch_choice.mjs" "$ORBIT_MAIN" "$id" --check || { ops_result --outcome not-performed "routing unavailable: $id"; return 0; }
    _task_headless "$id" codex '' "$outside_program" decide || return 1
    ops_result "dispatched $id with Orbit routing (headless)"
    return 0
  fi

  _task_existing "$id" "$where"
  rows=$(_task_backlog_read "$id not dispatched: cannot read the backlog" list --json) || return 1
  _brief() { _task_brief "$rows" "$id" "$@"; }

  case $engine in
    claude)
      _main_sync || { ops_result --outcome not-performed "not dispatched: $id"; return 0; }   # the base may have moved while you chose
      # Start the session INSIDE its worktree. A background session launched in a linked worktree
      # is isolated from its first turn and never calls EnterWorktree, whose approval prompt for a
      # path outside .claude/worktrees/ nothing but bypassPermissions can pre-approve (Claude Code
      # >= 2.1.206). New worktrees go under the main checkout's .claude/worktrees/, which inherits
      # the main checkout's workspace trust (ORBIT_WT has none). Work already sitting in an
      # ORBIT_WT worktree still starts from the main checkout and enters it: one prompt.
      local fresh='' inside='' launch=$ORBIT_MAIN made=''
      if [[ -n $ewt ]]; then dir=$ewt
      else
        [[ -z $ebr ]] && { ebr=$(_brief --branch "$ORBIT_MAIN") || return 1; fresh=1; }
        made=$(_task_cut_mark "$ebr" "$ORBIT_MAIN/.claude/worktrees/${ebr//\//-}")
        dir=$(_bg_wt "$ebr") || { print -u2 "could not create a worktree for $id"; return 1; }
        [[ -n $made ]] && made+=$'\t'$(git -C "$dir" rev-parse HEAD)
      fi
      [[ $dir == "$ORBIT_MAIN"/.claude/worktrees/* ]] && { launch=$dir; inside=1; }
      _task_route_dispatch "$engine"; local route_rc=$?
      (( route_rc == 2 )) && { _wt_untake "$dir"; _task_uncut "$dir" "$ebr" "$made"; }
      (( route_rc != 1 )) && return $route_rc
      _agent_guard claude "$dir" || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      _task_pack "$rows" "$id" "$dir" claude
      brief=$(_brief claude "$ORBIT_MAIN" "$ebr" "$dir" "$fresh" "$inside") || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      name="$id-$(print -r -- "$title" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//' | cut -c1-30 | sed -E 's/-+$//')"
      local -a yolo; yolo=(${(f)"$(_yolo_flags claude "$dir")"})
      # A launch that never started (claude --bg refused: an unaccepted bypass disclaimer, a bad flag) would
      # otherwise hold the reservation for LAUNCH_WINDOW_MS, and the retry be refused as "being launched into".
      _wt_take "$dir" || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      _wt_auto_trigger
      _task_claude_bg "$act" "$dir" "$launch" "$name" "$brief" "${yolo[@]}" || { _wt_untake "$dir"; return 1; }
      print -P "${OPS_WARN}🟠 dispatched $name${OPS_RESET} in ${dir/#$HOME/~}: open it from claude agents (⌘2)"
      ops_result "dispatched $id to Claude"
      ;;
    codex|codex-tab)
      local fresh='' made=''
      if [[ -z $ewt ]]; then   # no folder yet: open (or create) one on the existing or Orbit-named branch
        [[ -z $ebr ]] && { ebr=$(_brief --branch "$ORBIT_MAIN") || return 1; fresh=1; }
      fi
      if [[ -n $ewt ]]; then dir=$ewt
      else
        made=$(_task_cut_mark "$ebr" "$ORBIT_WT/${ebr//\//-}")
        dir=$(wt "$ebr" >/dev/null && pwd) || { print -u2 "could not open a worktree for $id"; return 1; }
        [[ -n $made ]] && made+=$'\t'$(git -C "$dir" rev-parse HEAD)
      fi
      _task_route_dispatch "$engine"; local route_rc=$?
      (( route_rc == 2 )) && { _wt_untake "$dir"; _task_uncut "$dir" "$ebr" "$made"; }
      (( route_rc != 1 )) && return $route_rc
      _task_pack "$rows" "$id" "$dir" codex
      brief=$(_brief codex "$ORBIT_MAIN" "$ebr" "$dir" "$fresh") || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      _wt_take "$dir" --codex || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      _wt_auto_trigger
      if [[ $engine == codex ]]; then   # same brief, submitted by the operator in this shell
        AGENT_ROLE=${AGENT_ROLE:-codex}
        cd "$dir" || return 1
        _agent_retitle
        unset ORBIT_SESSION_ROLE
        print -rz -- "codex ${(q)brief}"
        _agent_ops_hint
        return
      fi
      _codex_tab "$dir" "🟣 $(_task_label "$dir")" "codex ${(q)brief}" || return 1
      print -P "${OPS_SPINNER_COLOR}🟣 dispatched $id to Codex${OPS_RESET} in a new tab (${dir/#$HOME/~})"
      ops_result "dispatched $id to Codex"
      ;;
    mirror|mirror-tab)
      # Beam (Mirror): the same worktree, brief, reservation and program handoff as Codex, then ops/mirror_dispatch.mjs
      # (prepare here, run in the tab: one unattended exec turn on the brief, then the conversation interactively).
      # Setup comes first, before anything is cut or reserved: a shell Mirror cannot start from dispatches nothing,
      # and never another provider.
      local fresh='' made='' why_not
      if ! why_not=$(node "$OPS_DIR/mirror_dispatch.mjs" ready "${mirror_args[@]}" 2>&1); then
        print -P "${OPS_WARN}$id not dispatched to Beam (Mirror): ${why_not//\%/%%}${OPS_RESET}"; ops_result --outcome not-performed "not dispatched: $id"; return 0
      fi
      if [[ -z $ewt ]]; then
        [[ -z $ebr ]] && { ebr=$(_brief --branch "$ORBIT_MAIN") || return 1; fresh=1; }
      fi
      if [[ -n $ewt ]]; then dir=$ewt
      else
        made=$(_task_cut_mark "$ebr" "$ORBIT_WT/${ebr//\//-}")
        dir=$(wt "$ebr" >/dev/null && pwd) || { print -u2 "could not open a worktree for $id"; return 1; }
        [[ -n $made ]] && made+=$'\t'$(git -C "$dir" rev-parse HEAD)
      fi
      local route_rc=1
      if [[ -z $mirror_host ]]; then _task_route_dispatch "$engine"; route_rc=$?; fi
      (( route_rc == 2 )) && { _wt_untake "$dir"; _task_uncut "$dir" "$ebr" "$made"; }
      (( route_rc != 1 )) && return $route_rc
      _task_pack "$rows" "$id" "$dir" mirror
      brief=$(_brief mirror "$ORBIT_MAIN" "$ebr" "$dir" "$fresh") || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      print -r -- "$brief" | node "$OPS_DIR/mirror_dispatch.mjs" prepare --task "$id" --dir "$dir" "${mirror_args[@]}" >/dev/null || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      # Mirror's lasting lock, as Codex's (no claim hook runs in a Mirror session); the tab's _mirror_run takes it over.
      # A handoff refusal here drops it again: nothing has started, so nothing holds the worktree.
      _wt_take "$dir" --mirror || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
      _wt_auto_trigger
      if [[ $engine == mirror ]]; then   # the same run, started by the operator in this shell
        AGENT_ROLE=${AGENT_ROLE:-mirror}
        cd "$dir" || return 1
        _agent_retitle
        unset ORBIT_SESSION_ROLE
        print -rz -- "_mirror_run ${(q)dir}"
        _agent_ops_hint
        return
      fi
      _mirror_tab "$dir" "🪞 $(_task_label "$dir")" "_mirror_run ${(q)dir}" || return 1
      print -P "${OPS_ACCENT}🪞 dispatched $id to Beam (Mirror)${OPS_RESET} in a new tab (${dir/#$HOME/~})"
      ops_result "dispatched $id to Beam (Mirror)"
      ;;
  esac
  _agent_ops_hint
}

# Called inside _task_pick after cutting dir: routing shares that dispatch's guard, brief and handoff.
# Return 1 only when fixed (the existing launch continues); a routed launch failure returns 2.
_task_route_dispatch() {
  # The row names the harness, so it is pinned: the decision is asked for within it and only chooses the model.
  local requested=$1 routed line decision='' provider=${1%-tab} command brief rc route_inside=1 route_launch=$dir route_name=$id
  routed=$(node "$ORBIT_HOME/lib/router/dispatch.mjs" "$dir" "$id" "$provider")
  [[ -n $routed ]] || return 1
  for line in "${(@f)routed}"; do
    case $line in
      decision=*) decision=${line#decision=} ;;
    esac
  done
  _agent_guard "$provider" "$dir" || return 2
  if [[ $requested == claude ]]; then
    route_inside=$inside; route_launch=$launch
    route_name="$id-$(print -r -- "$title" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//' | cut -c1-30 | sed -E 's/-+$//')"
  fi
  _task_pack "$rows" "$id" "$dir" "$provider"
  brief=$(_brief "$provider" "$ORBIT_MAIN" "$ebr" "$dir" "$fresh" "$route_inside") || return 2
  _wt_take "$dir" ${${(M)provider:#codex}:+--codex} ${${(M)provider:#mirror}:+--mirror} || return 2
  _wt_auto_trigger
  if [[ $provider == mirror ]]; then
    _route_flags mirror "$dir" --task "$id" --decision "$decision" >/dev/null; rc=$?
    (( rc != 3 )) || { _wt_untake "$dir"; return 2; }
    print -r -- "$brief" | node "$OPS_DIR/mirror_dispatch.mjs" prepare --task "$id" --dir "$dir" >/dev/null || return 2
    _mirror_tab "$dir" "$id" "_mirror_run ${(q)dir}" || return 2
  elif [[ $provider == claude ]]; then
    # The dispatcher owns this reservation and its failure cleanup. Hand it to the wrapper only in this subshell.
    ORBIT_ROUTER_DECISION="$decision" _task_claude_bg "$act" "$dir" "$route_launch" "$route_name" "$brief"; rc=$?
    (( rc == 0 )) || { _wt_untake "$dir"; return 2; }
  else
    command="ORBIT_ROUTER_DECISION=${(q)decision} codex ${(q)brief}"
    if [[ $requested == codex ]]; then
      cd "$dir" || return 2
      unset ORBIT_SESSION_ROLE
      print -rz -- "$command"
    else
      _codex_tab "$dir" "$id" "$command" || return 2
    fi
  fi
  ops_result "dispatched $id to ${(C)provider}"
  return 0
}

# _mirror_run <dir> [--resume]: the command a Beam (Mirror) tab runs, after _task_pick or a resume prepared the record
# (ops/mirror_dispatch.mjs prepare). The one-agent guard and the worktree reservation first, as the claude and codex
# wrappers do (_agent_launch), then mirror_dispatch.mjs run: the brief as one unattended `mirror exec` turn, then the
# same conversation in Mirror's interactive view; --resume opens the recorded conversation. Yolo's flag
# (--approval-mode auto, plugin/lib/autonomy.mjs) goes to the exec turn only. No tab watcher: Mirror has no session
# status source Orbit has qualified, so the title stays "🪞 <task>". A refusal before Mirror starts releases the
# reservation this run took, so the next dispatch is not refused as held.
_mirror_run() {
  local dir=$1 rc; shift
  [[ -d $dir ]] || { print -u2 "mirror: $dir is not a folder"; return 1; }
  _agent_guard mirror "$dir" || return 1
  _agent_reserve mirror "$dir" || return 1
  _agent_term
  _agent_tab_record
  AGENT_ROLE=mirror
  _agent_tint mirror
  (cd "$dir" && _agent_retitle mirror)
  _plan_companion "$dir"
  local -a yolo; yolo=(${(f)"$(_yolo_flags mirror "$dir")"})
  (cd "$dir" && unset ORBIT_SESSION_ROLE && node "$OPS_DIR/mirror_dispatch.mjs" run --dir "$dir" "$@" -- "${yolo[@]}"); rc=$?
  if (( rc != 0 )) && [[ -z $(node "$OPS_DIR/mirror_dispatch.mjs" status --dir "$dir" --json 2>/dev/null | node -e 'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(s.session||"")') ]]; then
    _wt_untake "$dir"   # nothing started: the reservation this run took goes with it
  fi
  _agent_ops_hint
  return $rc
}
_mirror_tab() { _agent_tab mirror "$@"; }

# _mirror_resume <dir> <title> <brief> <session> <task id>: the Mirror half of a resume (_wt_resume, _wt_view_action):
# with the exact recorded conversation (stranded_resume.mjs found and checked it), the resume brief is saved beside
# the record and the tab opens that conversation; without one (fresh, or the worktree never had a Mirror session),
# the brief runs as a new dispatch: one unattended turn, then the interactive view.
_mirror_resume() {
  local dir=$1 title=$2 brief=$3 session=$4 id=$5
  local -a opts
  [[ -n $id ]] && opts+=(--task "$id")
  [[ -n $session ]] && opts+=(--resume "$session")
  print -r -- "$brief" | node "$OPS_DIR/mirror_dispatch.mjs" prepare --dir "$dir" "${opts[@]}" >/dev/null || return 1
  _mirror_tab "$dir" "🪞 $title" "_mirror_run ${(q)dir}${session:+ --resume}"
}

# _gemini_resume <dir> <title> <run-id-or-dir>: resume a recorded idle Gemini conversation in an interactive agy tab
# (T-MWXIVW7VC0S2). Checks live holders and validates the recorded session and dedicated Google worker home first;
# omits --dangerously-skip-permissions so the interactive tab never runs unattended bypass flags.
_gemini_resume() {
  local dir=$1 title=$2 target=${3:-$1} plan_json session worktree worker_home file_store facts held
  facts=$(_agent_holds) || { print -u2 'resume: cannot verify live agents'; return 1; }
  held=$(print -r -- "$facts" | _binding_holds "$dir")
  if [[ -n $held ]]; then
    print -u2 -r -- "resume: $dir already has a live agent ($held)"
    return 1
  fi
  _agent_guard antigravity "$dir" || return 1
  plan_json=$(node "$OPS_DIR/router_dispatch_choice.mjs" "$ORBIT_MAIN" "$target" --gemini-resume-plan "$target") || return 1
  IFS=$'\x1f' read -r session worktree worker_home file_store < <(node -e 'const p=JSON.parse(process.argv[1]); console.log([p.session||"", p.worktree||"", p.workerHome||"", p.forceFileTokenStorage===true?"1":""].join("\x1f"))' "$plan_json") || return 1
  [[ -n $session && -n $worktree && -n $worker_home ]] || { print -u2 'resume: incomplete Gemini resume plan'; return 1; }
  # A subscription home signed in through agy's file store keeps refreshing its token there (the plan's
  # forceFileTokenStorage), as its headless turns do; other homes get no switch.
  _agent_tab antigravity "$worktree" "$title" "HOME=${(q)worker_home}${file_store:+ AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1} AGY_CLI_DISABLE_AUTO_UPDATE=true ORBIT_INTERACTIVE_NO_YOLO=1 agy --resume ${(q)session}" || return 1
}

# _task_existing <id> <guard's where>: existing work for the task (a worktree or a branch carrying its id), so the
# brief continues it, in the caller's ewt and ebr. The guard's own finding comes first: it also knows worktrees that
# carry the id only in their commits.
_task_existing() {
  local id=$1 where=$2
  ewt=$(_wt_find "/$(_task_token "$id")(-|$)")
  [[ -n $where && -d $where ]] && ewt=$where
  [[ -n $ewt ]] && ebr=$(git -C "$ewt" branch --show-current)
  # A crashed lane can still name a worktree directory that cleanup has removed.
  [[ -z $ebr && -n $where && $where != /* && ! -d $where ]] &&
    git -C "$ORBIT_MAIN" check-ref-format --branch "$where" >/dev/null 2>&1 && ebr=$where
  # The token is matched here, not in a ref glob: git's star stops at a slash, so refs/heads/*<token>* would miss
  # feat/<token>-… (T-MX8KUIOXUM5A).
  local tok=$(_task_token "$id")
  [[ -z $ebr ]] && ebr=${${(M)${(f)"$(git -C "$ORBIT_MAIN" for-each-ref --format='%(refname:short)' refs/heads/)"}:#*${tok}*}[1]}
  return 0
}

# _task_headless <id> <claude|codex|mirror|antigravity> [note file] [--outside-program] [decide] [profile]: orbit dispatch <id> --headless
# (bin/orbit). The provider is the harness that runs, pinned: under automatic routing the Router chooses a model within
# it and never another harness. `decide` is the chooser's "Let Orbit decide": the Router may choose the harness, and the
# provider only runs when no decision can be applied. The harness is then unknown until the launch has routed, so the
# worktree is reserved as a launch (orbit:launch=<ms>, which the Claude, Codex and Antigravity SessionStart claims take;
# the launch re-keys it for Mirror) and the brief is rendered once per harness, the launch sending the form of the one
# that runs (BF-MX4KRPE43MX2). The dispatched line names what the launch recorded. Ops' dispatch with
# no terminal: the main checkout pulled, the same double-dispatch guard (a task a live agent holds, or a closed, blocked
# or stranded one, is refused, with exit 1), the work continued where it already is, else a worktree cut on the
# task's branch under .claude/worktrees for any provider, then npm ci there when it has a lockfile and no current
# install. The brief is the task brief's headless form (no operator to ask: route, never wait; the Claude and Mirror
# forms say it was launched inside its worktree), with the note appended. dispatch_headless.mjs starts claude -p, codex
# exec or one unattended mirror exec turn in the worktree, detached in a session of its own, and logs it under the
# state folder (orbit dispatch status reads it back). Mirror's setup (ops/mirror_dispatch.mjs ready: the executable,
# the key, the usage notice) is checked first, before anything is cut or reserved; a missing piece refuses and never
# starts another provider. Antigravity runs only a pinned Gemini profile (profile-ready checks it before anything is cut).
_task_headless() {
  local id=$1 engine=$2 note=$3 outside_program=$4 decide=$5 profile=$6 mirror_host=$7 c act why where ewt='' ebr='' dir brief rows fresh='' made='' why_not out line launched='' forms='' h form
  local -a f hold brief_args mirror_args
  if [[ -n $mirror_host ]]; then
    [[ $engine == mirror && -z $decide && $mirror_host == (reflection|openrouter) ]] || { print -u2 'orbit dispatch: --host requires --provider mirror and reflection|openrouter'; return 2; }
    mirror_args=(--host "$mirror_host")
  fi
  [[ $engine == (claude|codex|mirror|antigravity) ]] || { print -u2 'orbit dispatch: --provider must be claude, codex, mirror or antigravity'; return 2; }
  [[ $engine == antigravity && -z $profile ]] && { print -u2 'orbit dispatch: --provider antigravity needs --profile (e.g. neon-xhigh, neon-sub-xhigh, carbon-medium, hydrogen-low)'; return 2; }
  [[ -z $note || -r $note ]] || { print -u2 -r -- "orbit dispatch: cannot read the note $note"; return 2; }
  # An interactive PM session (ORBIT_SESSION_ROLE=pm) dispatches as the launcher `pm` where the main checkout's config
  # grants pm.allowDispatch (read there whatever checkout this is, so a worktree cannot grant it; any doubt is a no).
  # The launch then goes through the shared admission, and the worker it starts never inherits the role or the launcher
  # (dispatch_headless.mjs NOT_INHERITED). Any other agent session above this shell is refused, as before.
  if [[ -z ${ORBIT_ADMISSION_BY:-} ]]; then
    if [[ ${ORBIT_SESSION_ROLE:-} == pm ]] && [[ $(node "$ORBIT_HOME/plugin/lib/config.mjs" get pm.allowDispatch "$ORBIT_MAIN" 2>/dev/null) == true ]]; then
      local -x ORBIT_ADMISSION_BY=pm
    else
      local launcher
      launcher=$(node "$OPS_DIR/agent_holds.mjs" --agent-ancestor) || return 1
      if [[ -n $launcher ]]; then
        print -u2 -r -- "$id not dispatched: an agent session cannot launch a headless dispatch: hand the operator the list (orbit backlog ready)"
        [[ ${ORBIT_SESSION_ROLE:-} == pm ]] && print -u2 -r -- "a PM session may dispatch only where the main checkout's .orbit/config.json sets pm.allowDispatch: true"
        return 1
      fi
    fi
  fi
  if [[ $engine == mirror ]] && ! why_not=$(node "$OPS_DIR/mirror_dispatch.mjs" ready "${mirror_args[@]}" 2>&1); then
    print -u2 -r -- "$id not dispatched to Beam (Mirror): ${why_not}"; return 1
  fi
  if [[ ${ORBIT_ADMISSION_BY:-} != drain ]]; then
    _main_sync >&2 || return 1
  fi
  c=$(mktemp -d "${TMPDIR:-/tmp}/ops-backlog.XXXXXX") || return 1
  line=$(_backlog_guard "$c" "$id" 2>/dev/null)
  f=("${(@ps:\t:)line}"); act=$f[1] why=$f[2] where=$f[3]
  rm -rf "$c"
  case $act in
    dispatch) ;;
    continue) print -u2 -r -- "$id is in flight with no live agent ($why): continuing it" ;;
    goto) print -u2 -r -- "$id not dispatched: it is already in flight: $why"; return 1 ;;
    refuse) print -u2 -r -- "$id not dispatched: $why"; return 1 ;;
    *) print -u2 "orbit dispatch: no valid dispatch verdict; nothing dispatched"; return 1 ;;
  esac
  if [[ -n $profile ]]; then
    node "$ORBIT_HOME/lib/router/check-upgrades.mjs" "$ORBIT_MAIN" || return 1
    node "$OPS_DIR/dispatch_headless.mjs" profile-ready --dir "$ORBIT_MAIN" --provider "$engine" --profile "$profile" || return 1
  fi
  _task_existing "$id" "$where"
  rows=$(_task_backlog_read "$id not dispatched: cannot read the backlog" list --json) || return 1
  if [[ -n $ewt ]]; then dir=$ewt
  else
    [[ -z $ebr ]] && { ebr=$(_task_brief "$rows" "$id" --branch "$ORBIT_MAIN") || return 1; fresh=1; }
    made=$(_task_cut_mark "$ebr" "$ORBIT_MAIN/.claude/worktrees/${ebr//\//-}")
    dir=$(_bg_wt "$ebr") || { print -u2 "could not create a worktree for $id"; return 1; }
    [[ -n $made ]] && made+=$'\t'$(git -C "$dir" rev-parse HEAD)
  fi
  _agent_guard "$engine" "$dir" >&2 || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
  brief=$(_task_headless_brief "$rows" "$id" "$engine" "$ebr" "$dir" "$fresh" "$note") || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
  # "Let Orbit decide": the brief in the form of every other harness the Router may choose. The launch reads these
  # before it returns and keeps them with the run, so the folder goes when the launch has answered.
  if [[ -n $decide ]]; then
    forms=$(mktemp -d "${TMPDIR:-/tmp}/ops-briefs.XXXXXX") || { _task_uncut "$dir" "$ebr" "$made"; return 1; }
    for h in claude codex mirror antigravity; do
      [[ $h == $engine ]] && continue
      form=$(_task_headless_brief "$rows" "$id" "$h" "$ebr" "$dir" "$fresh" "$note") || { rm -rf "$forms"; _task_uncut "$dir" "$ebr" "$made"; return 1; }
      print -r -- "$form" > "$forms/$h.md" || { rm -rf "$forms"; _task_uncut "$dir" "$ebr" "$made"; return 1; }
      brief_args+=(--brief-for "$h=$forms/$h.md")
    done
  fi
  _task_pack "$rows" "$id" "$dir"   # no harness: dispatch_headless.mjs records the delivery once routing has settled it
  # npm ci deletes node_modules and writes it again: hundreds of thousands of file events. A worktree whose install
  # is current (npm's own record, node_modules/.package-lock.json, no older than package-lock.json: a continued
  # worktree, or one the project's newWorktree command installed) keeps it.
  if [[ -f $dir/package-lock.json ]] && { [[ ! -f $dir/node_modules/.package-lock.json ]] || [[ $dir/package-lock.json -nt $dir/node_modules/.package-lock.json ]]; }; then
    (cd "$dir" && npm ci --prefer-offline --no-audit --no-fund) >&2 || { print -u2 -r -- "not dispatched: $id (npm ci failed in ${dir/#$HOME/~})"; [[ -n $forms ]] && rm -rf "$forms"; _task_uncut "$dir" "$ebr" "$made"; return 1; }
  fi
  local -a yolo profile_args; yolo=(${(f)"$(_yolo_flags "$engine" "$dir")"})
  [[ -n $profile ]] && profile_args=(--profile "$profile")
  # A pinned Codex, Mirror or Antigravity is reserved under its own lasting lock (orbit:session=<tool>:<ms>): Mirror runs
  # no claim hook, and the other two claim only their own provider's reservation or a launch's. Under `decide` the
  # harness is not known yet, and a Codex lock is one no Claude or Antigravity session can claim: reserve as a launch.
  [[ -z $decide ]] && hold=(${${(M)engine:#codex}:+--codex} ${${(M)engine:#mirror}:+--mirror} ${${(M)engine:#antigravity}:+--antigravity})
  _wt_take "$dir" "${hold[@]}" || { [[ -n $forms ]] && rm -rf "$forms"; _task_uncut "$dir" "$ebr" "$made"; return 1; }
  _wt_auto_trigger
  out=$(print -r -- "$brief" | node --import "$ORBIT_HOME/lib/activation-entry.mjs" "$OPS_DIR/dispatch_headless.mjs" launch --task "$id" --provider "$engine" --dir "$dir" ${decide:+--router-harness} "${brief_args[@]}" "${profile_args[@]}" "${mirror_args[@]}" -- "${yolo[@]}") ||
    { [[ -n $forms ]] && rm -rf "$forms"; _wt_untake "$dir"; print -u2 -r -- "not dispatched: $id (the headless launch failed; ${dir/#$HOME/~} released, so you can retry at once)"; return 1; }
  [[ -n $forms ]] && rm -rf "$forms"
  # launched= is what run.json says started, which under "Let Orbit decide" may not be the provider asked for.
  for line in "${(@f)out}"; do
    if [[ $line == launched=* ]]; then launched=${line#launched=}; else print -r -- "$line"; fi
  done
  print -r -- "dispatched $id headless${launched:+ to $launched} in ${dir/#$HOME/~}: orbit dispatch status"
}

# _task_headless_brief <rows> <id> <harness> <branch> <dir> <fresh> [note file]: the headless task brief in <harness>'s
# form, the operator's note appended. Claude, Mirror and Antigravity are told they were launched inside the worktree.
_task_headless_brief() {
  local rows=$1 id=$2 harness=$3 branch=$4 dir=$5 fresh=$6 note=$7 inside='' brief
  [[ $harness == (claude|mirror|antigravity) ]] && inside=1   # started in dir, so already isolated there
  brief=$(_task_brief "$rows" "$id" "$harness" "$ORBIT_MAIN" "$branch" "$dir" "$fresh" "$inside" headless) || return 1
  [[ -n $note ]] && brief+=$'\n\n## Note from the operator\n'$(<"$note")
  print -r -- "$brief"
}

# _agent_tab <claude|codex> <dir> <title> <command> [term file]: open a Ghostty tab in dir that runs <command>
# at its first prompt (through the claude/codex wrapper, so the worktree guard, tint and title
# apply), and switch to it. The new tab's terminal id goes to the term file (a fresh temporary one by default),
# also named in its AGENT_TERM_FILE: a Seedling split child names a host file, so recovery sees a created tab.
_agent_tab() {
  if ! _in_ghostty; then print -u2 "not in Ghostty: run this yourself in $2: $4"; return 1; fi
  # Tabs inherit the caller's environment. Clear its role; a scoping command declares its own.
  local cmd="unset ORBIT_SESSION_ROLE; $4"
  local tf=${5:-"${TMPDIR:-/tmp}/ops-term.$$.${EPOCHREALTIME/./}"}
  osascript -e 'on run argv' -e 'tell application "Ghostty"
    set t to new tab in front window with configuration {initial working directory:(item 2 of argv), environment variables:{"AGENT_ROLE=" & (item 1 of argv), "AGENT_RUN=" & (item 4 of argv), "AGENT_TERM_FILE=" & (item 5 of argv)}}
    perform action ("set_tab_title:" & (item 3 of argv)) on focused terminal of t
    select tab t
    return id of focused terminal of t
  end tell' -e 'end run' "$1" "$2" "$3" "$cmd" "$tf" > "$tf.tmp" && mv -f "$tf.tmp" "$tf"
}
_codex_tab() { _agent_tab codex "$@"; }

task() {
  local -x PATH="$PATH"
  if [[ -d $HOME/.config/orbit/cli-bin && ${path[1]} != $HOME/.config/orbit/cli-bin ]]; then
    path=("$HOME/.config/orbit/cli-bin" "${path[@]}")
  fi
  local arg
  for arg in "$@"; do [[ $arg == (--help|-h) ]] && { node "$ORBIT_HOME/lib/operator-help.mjs" task; return; }; done
  [[ $1 == (--help|-h|help) ]] && { node "$ORBIT_HOME/lib/operator-help.mjs" task; return; }
  [[ -z $1 || $1 == (claude|codex|codex-tab|mirror|mirror-tab) ]] || { print -u2 'task: expected claude, codex, codex-tab, mirror or mirror-tab; see task --help'; return 2; }
  _orbit_here || return 1; _task_pick "$@"
}

# _task_pack <rows json> <id> <dir> [harness]: the task kind's pack in its worktree, with the launch's pack_delivery
# recorded when the harness is named (ops/pack_delivery.mjs; docs/PACKS.md). It runs beside the brief: it never stops a dispatch.
_task_pack() {
  print -r -- "$1" | node "$OPS_DIR/pack_delivery.mjs" write --task "$2" --dir "$3" ${4:+--provider} ${4:+$4}
}

# _task_brief <rows json> <id> <args...>: the project's taskBrief command (docs/CONFIG.md), else Orbit's generic
# task_brief.mjs; either reads the backlog rows on stdin. --branch <main> prints the branch for a new worktree.
_task_brief() {
  local rows=$1; shift
  if _orbit_has task_brief; then print -r -- "$rows" | _orbit_cmd task_brief "$@"
  else print -r -- "$rows" | ORBIT_BASE=$ORBIT_BASE ORBIT_PROJECT=$ORBIT_PROJECT node "$OPS_DIR/task_brief.mjs" "$@"; fi
}

# _bg_wt <branch>: the worktree an Ops-dispatched background Claude session starts in, at
# <main>/.claude/worktrees/<branch with / as ->, made like wt makes one (the project's newWorktree
# command): a new branch from origin/<base>, or an existing branch
# checked out. Prints the path; progress goes to stderr.
_bg_wt() {
  local main=$ORBIT_MAIN branch=$1 dir="$ORBIT_MAIN/.claude/worktrees/${1//\//-}"
  if [[ ${ORBIT_ADMISSION_BY:-} != drain ]]; then
    git -C "$main" fetch -q origin "$ORBIT_BASE" || return 1
  fi
  _wt_orphan_refuse dispatch "$dir" >&2 || return 1
  if git -C "$main" show-ref -q --verify "refs/heads/$branch"; then
    _orbit_new_worktree dispatch "$dir" "$branch" >&2 || return 1
  else
    _orbit_new_worktree dispatch "$dir" --no-track -b "$branch" "origin/$ORBIT_BASE" >&2 || return 1
  fi
  print -r -- "$dir"
}

# _binding_holds <dir>: from agent_holds.mjs records on stdin, the agent keys whose hold on dir stops a launch
# there. A done or idle agent's by-path hold (edit, workdir, cd, cwd) stops nothing, as wt clean and the dispatch
# guard read it (backlog_view.mjs holdBinds); its own folder, or a process it started that runs there, always holds.
_binding_holds() {
  awk -F '\t' -v w="$1" '$1 == "AGENT" {st[$2] = $7}
    $1 == "HOLD" && $2 == w && !($4 ~ /^(edit|workdir|cd|cwd)$/ && (st[$3] == "done" || st[$3] == "idle")) {print $3}'
}
# _task_cut_mark <branch> <dir>: before a dispatch makes a task worktree at dir, whether it will cut a new one:
# nothing (a worktree already has the branch checked out, or dir exists: that one is reused, never this
# dispatch's to remove), else new or old for whether the branch is there yet.
_task_cut_mark() {
  [[ -z $(_wt_find "^refs/heads/${1//./\\.}$") && ! -e $2 ]] || return 0
  git -C "$ORBIT_MAIN" show-ref -q --verify "refs/heads/$1" && print old || print new
}
# _task_uncut <dir> <branch> <mark>: a dispatch refused after cutting dir (mark: _task_cut_mark's word, a tab, the
# commit dir was cut at) removes it while untouched: HEAD still at that commit and no changes. The branch goes
# too when the cut made it and it is still at that commit. An empty mark or any work in the worktree keeps both.
_task_uncut() {
  local dir=$1 branch=$2 kind sha gone=''
  [[ -n $3 ]] || return 0
  IFS=$'\t' read -r kind sha <<< "$3"
  [[ $kind == (new|old) && -n $sha && -d $dir ]] || return 0
  [[ $(git -C "$dir" rev-parse HEAD 2>/dev/null) == "$sha" && -z $(git -C "$dir" status --porcelain 2>/dev/null) ]] || return 0
  git -C "$ORBIT_MAIN" worktree remove "$dir" 2>/dev/null || return 0
  [[ $kind == new ]] && git -C "$ORBIT_MAIN" update-ref -d "refs/heads/$branch" "$sha" 2>/dev/null && gone=1
  print -u2 -r -- "removed the untouched worktree ${dir/#$HOME/~}${gone:+ and its new branch $branch}, so the next dispatch starts clean"
  return 0
}

wt() {
  local arg
  for arg in "$@"; do [[ $arg == (--help|-h) ]] && { node "$ORBIT_HOME/lib/operator-help.mjs" wt; return; }; done
  [[ $1 == (--help|-h|help) ]] && { node "$ORBIT_HOME/lib/operator-help.mjs" wt; return; }
  if [[ -z $1 ]]; then source "$OPS_DIR/agents.zsh"; _orbit_here || return 1; _wt_pick; return; fi   # reload edits first
  _orbit_here || return 1
  local main=$ORBIT_MAIN branch=$1 base=${2:-origin/$ORBIT_BASE} existing dir
  if [[ $branch == (list|ls) ]]; then git -C "$main" worktree list; return; fi
  if [[ $branch == clean ]]; then _wt_clean "${@:2}"; return; fi
  if [[ $branch == (archive|drop) ]]; then _wt_one "$@"; return; fi
  if [[ $branch == claim ]]; then _wt_claim "${@:2}"; return; fi
  if [[ $branch == mint ]]; then _wt_mint; return; fi
  if [[ $branch == pm ]]; then _wt_pm "${@:2}"; return; fi
  if [[ $branch == (brainstorm|seedling) ]]; then _wt_brainstorm; return; fi
  if [[ $branch == map ]]; then _wt_view "${@:2}"; return; fi
  if [[ $branch == stranded ]]; then _wt_stranded "${@:2}"; return; fi
  if [[ $branch == footprint ]]; then node "$OPS_DIR/worktree_footprint.mjs" --repo "$main" "${@:2}"; return; fi
  if [[ $branch == plan ]]; then _plan_tab "${2:-$PWD}"; return; fi
  if [[ $branch == chain ]]; then
    if [[ $2 == --browse ]]; then _wt_batch_status
    else node "$OPS_DIR/chain_watch.mjs" --runs "${CHAIN_RUNS_DIR:-$main/.orbit/chain}" "${@:2}"; fi
    return
  fi

  if [[ $branch =~ $_task_id_re ]]; then
    local id token json title ledger_branch task_status slug
    [[ $branch == *-* ]] && id=${(U)branch} || id=$branch   # a typed id; a dotted one keeps its case
    token=$(_task_token "$id")
    existing=$(_wt_find "/${token}(-|$)")
    if [[ -n $existing ]]; then cd "$existing" && print -P "${OPS_INFO}→ $existing${OPS_RESET}"; _agent_retitle; return; fi
    json=$(_task_backlog_read "wt: $id not found in the backlog" show "$id" --json) || return 1
    IFS=$'\t' read -r title task_status ledger_branch < <(print -r -- "$json" | python3 -c '
import json,sys; d=json.load(sys.stdin)["data"]
print(d.get("title",""), d.get("status",""), d.get("branch") or "", sep="\t")')
    print -P "${OPS_INFO}$id${OPS_RESET} [$task_status] $title"
    if [[ -n $ledger_branch ]]; then
      branch=$ledger_branch
    else
      slug=$(print -r -- "$title" | tr '[:upper:]' '[:lower:]' |
        sed -E 's/[^a-z0-9]+/-/g; s/^-+//' | cut -c1-40 | sed -E 's/-+$//')
      if [[ -n $2 ]]; then branch="$2/${token}-$slug"
      else branch=$(_task_brief "$(cd "$main" && $ORBIT_BACKLOG_CLI list --json 2>/dev/null)" "$id" --branch "$main") || branch="feat/${token}-$slug"; fi
    fi
    base=origin/$ORBIT_BASE
  fi

  existing=$(_wt_find "^refs/heads/${branch//./\\.}$")
  if [[ -n $existing ]]; then cd "$existing" && print -P "${OPS_INFO}→ $existing${OPS_RESET}"; _agent_retitle; return; fi

  if ! (( ${${=ORBIT_PREFIXES}[(Ie)${branch%%/*}]} )) || [[ $branch != */* ]]; then
    print -u2 "wt: branch must start with one of the project's branch types: ${(j:/ :)${=ORBIT_PREFIXES}}/ (branches.prefixes)"
    return 1
  fi
  dir="$ORBIT_WT/${branch//\//-}"
  git -C "$main" fetch -q origin "$ORBIT_BASE" || return 1
  if git -C "$main" show-ref -q --verify "refs/heads/$branch"; then
    _orbit_new_worktree wt "$dir" "$branch" || return 1
  else
    _orbit_new_worktree wt "$dir" --no-track -b "$branch" "$base" || return 1
  fi
  cd "$dir" && print -P "${OPS_INFO}→ $dir (new $branch, from $base)${OPS_RESET}"
  _agent_retitle
}

# ── The durable plan companion tab ──
# _plan_tab [dir]: the worktree's durable plan view (orbit plan view --watch; docs/OPS-MENU.md, "PLAN: the agent
# tab's durable plan") in a Ghostty tab beside this one, titled 📋 plan <label>, this tab kept focused; the view
# ends with q and the tab closes with it. Outside Ghostty, or when the tab cannot be opened, the plain fallback:
# one bounded frame printed here and the command named. Never an ANSI write over the agent's own screen.
_plan_tab() {
  local dir=${1:-$PWD} root label t
  root=$(_agent_root "$dir") && dir=$root
  label=$(_task_label "$dir") || label=${dir:t}
  if _in_ghostty && [[ -z $ORBIT_PLAN_PANE_FALLBACK ]]; then
    t=$(osascript -e 'on run argv' -e 'tell application "Ghostty"
      set w to front window
      set previous to selected tab of w
      set t to new tab in w with configuration {initial working directory:(item 1 of argv), environment variables:{"AGENT_ROLE=plan", "AGENT_RUN=" & (item 3 of argv)}}
      perform action ("set_tab_title:" & (item 2 of argv)) on focused terminal of t
      select tab previous
      return id of focused terminal of t
    end tell' -e 'end run' "$dir" "📋 plan $label" "exec ${(q)ORBIT_HOME}/bin/orbit plan view --watch" 2>/dev/null) && [[ -n $t ]] && return 0
  fi
  "$ORBIT_HOME/bin/orbit" plan view --once --full --cwd "$dir"
  print -P "${OPS_DIM}no companion tab here: live view with  orbit plan view --watch  (q quits)${OPS_RESET}"
}
# _plan_companion <dir>: the opt-in companion at an agent launch (ORBIT_PLAN_PANE=1), only when a plan record exists
# for that worktree; the Claude status line already shows the compact segment without a tab.
_plan_companion() {
  [[ $ORBIT_PLAN_PANE == 1 && -d $HOME/.local/state/orbit/plans ]] || return 0
  (cd "$1" && "$ORBIT_HOME/bin/orbit" plan show --json >/dev/null 2>&1) || return 0
  _plan_tab "$1"
}

# ── One agent per worktree ──
# _agent_guard <tool> <target-dir>: 0 = ok to launch, 1 = blocked.
_agent_guard() {
  local tool=$1 here root who roots
  [[ -n $AGENT_SHARE ]] && return 0
  here=$(_agent_root "$2") || return 0          # not in a git repo: nothing to guard
  roots=$(_agent_roots) || {
    if [[ $here == "$ORBIT_MAIN" ]]; then
      print -u2 -r -- "note: cannot verify live agents in the main checkout; do feature work via 'wt'."
      return 0
    fi
    print -u2 -r -- "$tool not started: cannot verify live agents in $here (AGENT_SHARE=1 skips this guard)"
    return 1
  }
  local -a clash
  while IFS=$'\t' read -r root who; do
    [[ $root == "$here" ]] && clash+=("$who")
  done <<< "$roots"

  (( ${#clash} == 0 )) && return 0
  if [[ $here == "$ORBIT_MAIN" ]]; then
    print -P "${OPS_WARN}note: ${#clash} other agent(s) running in the main checkout; do feature work via 'wt'.${OPS_RESET}"
    return 0
  fi
  print -P "${OPS_FAIL}✗ $tool not started: this worktree already has ${(j:, :)clash}.${OPS_RESET}"
  print -P "  ${OPS_FAIL}$here${OPS_RESET}"
  print "  Run 'wt' to pick a different worktree, or AGENT_SHARE=1 $tool to override."
  return 1
}

# Subcommands that never start an interactive session skip the guard and labelling.
_agent_passthrough() { [[ $1 == (-v|--version|-h|--help|agents|attach|mcp|doctor|update|install|login|logout|completion|plugin|config) ]]; }

# _tab_watch <tool> <target-dir> <exit-file> [tab-role]: live tab status. Starts tab_status.mjs in the background,
# which pins this tab's Ghostty terminal, polls the agent's own session record and retitles the tab
# "<badge> <state> <label>" (⏳ working, ✋ waiting on you, ✅ done, ✗ failed) as the state changes.
# _agent_launch writes the agent's exit code to <exit-file>; the watcher then shows done or failed. It also speaks
# the change and rings the bell on this shell's terminal ($TTY), naming the tab by AGENT_LABEL or its branch.
_tab_watch() {
  _in_ghostty && command -v node >/dev/null || return 1
  _agent_term || return 1
  local label=$AGENT_LABEL; [[ -n $label ]] || label=$(_task_label "$2") || label=${(C)1}
  local tab_role=${4:-$_AGENT_DECK_ROLE}
  node "$OPS_DIR/tab_status.mjs" watch --tool="$1" --shell="$$" --cwd="$2" --term="${_AGENT_TERM:-$_TAB_TERM}" ${tab_role:+--role=$tab_role} \
    ${AGENT_LANDING_FILE:+--landing-file=$AGENT_LANDING_FILE} ${AGENT_LANDING_WORKTREE:+--landing-worktree=$AGENT_LANDING_WORKTREE} \
    --badge="${AGENT_BADGE[$1]}" --label="$label" --exit-file="$3" ${TTY:+--tty=$TTY} ${AGENT_LABEL:+--agent-label=$AGENT_LABEL} >/dev/null 2>&1 &!
  typeset -g _TAB_WATCH_PID=$!
}

# _yolo_flags <tool> <dir>: the launch flags yolo adds for that tool there (plugin/lib/autonomy.mjs), one per line;
# nothing when yolo is off or the resolver cannot say.
_yolo_flags() { node "$ORBIT_HOME/plugin/lib/autonomy.mjs" flags "$1" "$2" 2>/dev/null; }
# _yolo_own_flag <tool> <args...>: the operator already chose a permission mode on this command line. For Codex a
# named permission profile is one (-c default_permissions=...: a seedling, ops/brainstorm.mjs): yolo's flag replaces it.
_yolo_own_flag() {
  local tool=$1 a prev word; shift
  if [[ $tool == claude ]]; then
    (( ${argv[(I)(--dangerously-skip-permissions|--allow-dangerously-skip-permissions|--permission-mode|--permission-mode=*)]} ))
  elif [[ $tool == antigravity ]]; then
    (( ${argv[(I)(--dangerously-skip-permissions|--mode|--mode=*|--sandbox)]} ))
  else
    (( ${argv[(I)(-s|--sandbox|--sandbox=*|-a|--ask-for-approval|--ask-for-approval=*|--full-auto|--yolo|--dangerously-bypass-approvals-and-sandbox)]} )) && return 0
    for a in "$@"; do
      word=''
      [[ $prev == (-c|--config) ]] && word=$a
      [[ $a == --config=* ]] && word=${a#--config=}
      [[ $a == -c?* ]] && word=${a#-c}
      [[ $word =~ '^[[:space:]]*default_permissions[[:space:]]*=' ]] && return 0
      prev=$a
    done
    return 1
  fi
}
# _route_flags <tool> <dir>: a routed launch's resolver lines (lib/router/launch-site.mjs) from ORBIT_ROUTER_DECISION
# and ORBIT_ROUTER_GATES; nothing in fixed mode. Codex launches here are writable, so a routed one needs router.workerHome.
_route_flags() {
  node "$ORBIT_HOME/lib/router/launch-site.mjs" "$1" "$2" ${${(M)1:#codex}:+--writable} \
    --assignment-file "${TMPDIR:-/tmp}/orbit-route.$$.${EPOCHREALTIME/./}.json" --site interactive "${@:3}"
}
# _route_own_model <args...>: the operator already chose a model on this command line.
_route_own_model() { (( ${argv[(I)(-m|--model|--model=*)]} )); }
# _wt_reserve <dir> [--takeover] [--codex|--mirror]: lock dir for the session about to start in it (plugin/lib/worktree-owner.mjs).
# Silent when it succeeds; a refusal says why on stderr. The reason it wrote is kept in _wt_reserved, by dir, so this
# shell's _wt_untake releases that reservation and no other lock.
typeset -gA _wt_reserved
_wt_reserve() {
  local out; out=$(node "$ORBIT_HOME/plugin/lib/worktree-owner.mjs" reserve "$@") || return
  _wt_reserved[$1]=${${(M)${(f)out}:#reason=*}#reason=}
}
# _wt_owner <dir>: the kind of hold on dir (worktree-owner.mjs owner): session, launch (a launch still inside
# its window, whose session may not have touched the folder yet), unlocked, foreign, main or outside.
_wt_owner() { node "$ORBIT_HOME/plugin/lib/worktree-owner.mjs" owner "$1"; }
# The operator's `! orbit wt claim <path>` recovers even a clean worktree, without a new launch.
_wt_claim() { node "$ORBIT_HOME/plugin/lib/worktree-owner.mjs" claim "$@"; }
# _wt_take <dir> [--started] [--codex|--mirror]: reserve dir for a dispatched session. An Orbit lock left by a session that
# has finished is taken over; a worktree a live agent holds (_agent_holds) or a launch is starting in is refused.
# --started: the refusal says "not started" (a claude/codex launch) instead of "not dispatched".
_wt_take() {
  local dir=$1 facts held verb='not dispatched' check=0 ownership jobs branch task jid jproj jids jname jstate line; shift
  [[ $1 == --started ]] && { verb='not started'; shift; }
  [[ $1 == --check ]] && { check=1; shift; }
  (( check )) || _wt_reserved[$dir]=''   # an earlier reservation of dir is not this one's to release
  ownership=$(_wt_owner "$dir") || return   # unreadable ownership cannot authorize a takeover
  if [[ $ownership == launch ]]; then
    print -u2 -r -- "$verb: ${dir/#$HOME/~} is being launched into; try again in a few minutes"
    return 1
  fi
  facts=$(_agent_holds) || { print -u2 "$verb: cannot verify live agents in ${dir/#$HOME/~}"; return 1; }
  held=$(print -r -- "$facts" | _binding_holds "$dir")
  if [[ -n $held ]]; then
    print -u2 -r -- "$verb: ${dir/#$HOME/~} already has an agent ($held). Use its existing tab or claude agents."
    return 1
  fi
  jobs=$(_agent_jobs) || { print -u2 "$verb: cannot verify Agent View jobs in ${dir/#$HOME/~}"; return 1; }
  branch=$(git -C "$dir" branch --show-current)
  task=$(_wt_tasks "$dir" "$branch" "$jobs") || { print -u2 -r -- "$verb: cannot read its commits: $dir"; return 1; }
  local -a tasks f; tasks=(${=task})
  while IFS= read -r line; do
    f=("${(@ps:\t:)line}"); jproj=$f[1] jids=$f[2] jname=$f[3] jstate=$f[4]
    for jid in ${=jids}; do
      if (( ${tasks[(Ie)$jid]} )); then
        print -u2 -r -- "$verb: $dir already has an Agent View job ($jname, $jstate). Use claude agents."; return 1
      fi
    done
  done <<< "$jobs"
  if (( check )); then
    [[ $ownership == (unlocked|session) ]] && return 0
    print -u2 -r -- "$verb: $dir is not an available linked worktree ($ownership)"; return 1
  fi
  _wt_reserve "$dir" "$@" 2>/dev/null && return 0
  _wt_reserve "$dir" --takeover "$@"
}
# _wt_untake <dir>: drop the reservation this shell's _wt_take made, when the launch it was for never started: only
# the lock with the reason it wrote, compared and unlocked inside the transition lock (worktree-owner.mjs release).
# A session's lock (the launch did start, and claimed it), another launch's, a Morse transfer's or a foreign lock
# stays. Always succeeds; a release that cannot take the transition says so on stderr.
_wt_untake() {
  local reason=${_wt_reserved[$1]}
  [[ -n $reason ]] || return 0
  _wt_reserved[$1]=''
  node "$ORBIT_HOME/plugin/lib/worktree-owner.mjs" release "$1" "$reason" >/dev/null
  return 0
}
# _agent_reserve <tool> <dir>: before claude, codex or mirror starts in a linked worktree of an adopted repository, reserve
# it for that session (_wt_take), so the claim hook locks it to the session at SessionStart (Codex and Mirror, which
# run no claim hook, get a lasting lock).
# A worktree a live agent holds, or one a launch is starting in, refuses the launch. Skipped: the main checkout, a
# folder outside any adopted repository, a lock not Orbit's (the brainstorm space's), and AGENT_SHARE=1.
_agent_reserve() {
  local tool=$1 dir m ownership
  # A routed dispatch already reserved this exact target; consume its shell-local handoff once.
  if [[ -n $_agent_reserved_dir && $2 == $_agent_reserved_dir ]]; then
    _agent_reserved_dir=''
    return 0
  fi
  [[ -n $AGENT_SHARE ]] && return 0
  dir=$(_agent_root "$2") || return 0
  m=$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 0
  m=${m:h}
  [[ -f $m/.orbit/config.json ]] || return 0
  ownership=$(_wt_owner "$dir") || return   # a failed read is not an intentional skip
  [[ $ownership == (unlocked|session|launch) ]] || return 0
  local ORBIT_MAIN=$m   # _agent_holds reads this repository's worktrees
  _wt_take "$dir" --started ${${(M)tool:#codex}:+--codex} ${${(M)tool:#mirror}:+--mirror} ${${(M)tool:#antigravity}:+--antigravity}
}
# _wt_unlock_orbit <dir> [judged reason]: drop an Orbit lock (orbit:*) before cleanup moves or prunes the folder;
# other locks stay. The unlock's status for an Orbit lock; 0 when there is no lock or another kind.
# With the reason clean-up judged ('' for no lock), compare and unlock: a lock that is no longer that one stays
# (status 2: a launch or another session took the worktree since), and so does one that cannot be read (status 3).
# A lock that has gone since is no lock (0). Clean-up runs it inside _wt_transition, so no reservation lands between
# its read and its unlock.
_wt_unlock_orbit() {
  local list reason
  list=$(git -C "$ORBIT_MAIN" worktree list --porcelain 2>/dev/null) || { (( $# > 1 )) && return 3; }
  reason=$(print -r -- "$list" | awk -v wt="$1" '$1 == "worktree" { cur = substr($0, 10) } $1 == "locked" && cur == wt { print "=" substr($0, 8); exit }')
  [[ -n $reason ]] || return 0
  reason=${reason#=}
  if (( $# > 1 )); then [[ $reason == orbit:* && $reason == "$2" ]] || return 2
  else [[ $reason == orbit:* ]] || return 0; fi
  git -C "$ORBIT_MAIN" worktree unlock "$1" 2>/dev/null
}

# _agent_exit_plan <tool> <dir> <args...>: for a launch in a task worktree of an adopted repository,
# the arguments of its interactive exit or background launch record, one per line: the state folder, the task, the
# worktree, the provider, the start time and, where the command line names one, the session. Nothing otherwise.
_agent_exit_plan() {
  local tool=$1 dir m task a prev session; shift
  dir=$(_agent_root "$1") || return 0; shift
  m=$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 0
  m=${m:h}
  [[ -f $m/.orbit/config.json ]] || return 0
  task=$(_task_label "$dir"); task=${task%% *}
  [[ $task =~ "^(${_task_codes})-[0-9A-Z]{12}$" ]] || return 0
  for a in "$@"; do
    [[ $prev == (--session-id|-r|--resume) && $a != -* ]] && session=$a
    [[ $a == (--session-id|--resume)=* ]] && session=${a#*=}
    prev=$a
  done
  print -rl -- --state "${ORBIT_STATE_DIR:-$m/.orbit}" --task "$task" --worktree "$dir" --provider "$tool" \
    --started "$EPOCHSECONDS" --shell "$$" ${session:+--session} ${session:+$session}
}

_agent_launch() {  # _agent_launch <tool> <target-dir> <args...>
  local tool=$1 target=$2 label exitf='' rc name_slot='' sname='' sref='' snative='' shooks='' sline; shift 2
  local -i lead=0   # how many leading arguments the yolo and route flags take: naming flags go after them
  local -a sflags
  local -a exitrec bgrec
  local receipt='' receipt_session=''
  # Each launch names its own session (lib/session-names.mjs): an inherited reference or name is the parent's.
  local ORBIT_SESSION_LAUNCH_REF ORBIT_SESSION_NAME; unset ORBIT_SESSION_LAUNCH_REF ORBIT_SESSION_NAME
  # Read and validate before reserving a worktree. Pass-through commands receive no added argv or environment.
  if ! _agent_passthrough "$1"; then
    local caps capline _target_main; local -a capargs
    caps=$(node "$ORBIT_HOME/lib/launch-caps.mjs" "$tool" "$target" "$@") || return 1
    for capline in "${(@f)caps}"; do
      case $capline in
        arg=*) capargs+=("${capline#arg=}") ;;
        env=*) local -x "${capline#env=}" ;;
      esac
    done
    # Hold the release the Antigravity adapter was checked on (AGY_CHECKED), as headless workers and _gemini_resume do;
    # a caller's own value, such as AGY_CLI_DISABLE_AUTO_UPDATE=false, is kept. Pass-through commands (agy update) are not held.
    [[ $tool == antigravity ]] && local -x AGY_CLI_DISABLE_AUTO_UPDATE=${AGY_CLI_DISABLE_AUTO_UPDATE:-true}
    # Reload Orbit's project config for $target when it sits in another adopted repository (or ORBIT_BASE is unset),
    # so _agent_guard and _agent_reserve use its ORBIT_MAIN and ORBIT_BASE rather than a previous repository's.
    _target_main=$(git -C "$target" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && _target_main=${_target_main:h}
    if [[ -n $_target_main && -f $_target_main/.orbit/config.json && ( $_target_main != "$ORBIT_MAIN" || -z $ORBIT_BASE ) ]]; then
      _orbit_load "$_target_main" || return 1
    fi
  fi
  if ! _agent_passthrough "$1" && (( ! ${argv[(I)(--bg|--background)]} )); then
    _agent_guard "$tool" "$target" || return 1
    _agent_reserve "$tool" "$target" || return 1
    _wt_auto_trigger
    _agent_term   # before any retitle, so every title targets this tab
    _agent_tab_record
    AGENT_ROLE=$tool
    _agent_tint "$tool"
    (cd "$target" && _agent_retitle "$tool")
    # Name new Claude sessions with their spoken session name and the task, so agent view and /resume show both
    # (the name is added below, once reserved). An operator's own -n/--name is kept as given.
    if [[ $tool == claude ]] &&
       (( ! ${argv[(I)(-n|--name|--name=*|-r|--resume|--resume=*|-c|--continue|-p|--print)]} )); then
      label=$(_task_label "$target"); name_slot=1
    fi
    exitrec=(${(f)"$(_agent_exit_plan "$tool" "$target" "$@")"})
    exitf="${TMPDIR:-/tmp}/ops-tab.$$.${EPOCHREALTIME/./}"
    _tab_watch "$tool" "$target" "$exitf" || exitf=''
    _plan_companion "$target"
  elif ! _agent_passthrough "$1"; then   # a background session needs its worktree reserved too
    _agent_reserve "$tool" "$target" || return 1
    _wt_auto_trigger
  fi
  if ! _agent_passthrough "$1" && [[ -z $ORBIT_INTERACTIVE_NO_YOLO ]] && ! _yolo_own_flag "$tool" "$@"; then
    local -a yolo; yolo=(${(f)"$(_yolo_flags "$tool" "$target")"})
    (( $#yolo )) && set -- "${yolo[@]}" "$@" && lead+=$#yolo
  fi
  # A routed launch (router.mode; lib/router/launch-site.mjs): the adapter's arguments come first and its environment
  # is this command's. Fixed prints nothing, so the command line is unchanged; an operator's own -m or --model is kept.
  if ! _agent_passthrough "$1" && [[ $tool == (claude|codex) ]]; then
    local routed line rrc a previous model route_parent='' bg_parent='' bg_assignment='' codex_bin=''; local -a route route_meta
    label=${label:-$(_task_label "$target")}
    # Any backlog type's task id (T-, BF-, EN-, CH-, …), not only T-: the launch is logged against it and may be a parent.
    [[ $label =~ '^[A-Z]+-[A-Z0-9]+( |$)' ]] && route_meta+=(--task "${label%% *}")
    # Non-task background sessions leave no lane record. Reuse the label this launch already read before planning.
    if [[ $tool == claude && $label =~ "^(${_task_codes})-[0-9A-Z]{12}( |$)" ]] && (( ${argv[(I)(--bg|--background)]} )); then
      bgrec=(${(f)"$(_agent_exit_plan "$tool" "$target" "$@")"})
    fi
    if [[ $tool == codex ]]; then
      for a in "$@"; do [[ $a == -* ]] && route_meta+=(--client-flag "$a"); done
    fi
    if _route_own_model "$@"; then
      for a in "$@"; do
        [[ $previous == (-m|--model) ]] && model=$a
        [[ $a == --model=* ]] && model=${a#--model=}
        previous=$a
      done
      route_meta+=(--own-model)
      [[ -n $model ]] && route_meta+=(--model "$model")
    fi
    # Claude keeps only the last --settings: with the operator's own, the router adds no hooks of its own.
    (( ${argv[(I)(--settings|--settings=*)]} )) && route_meta+=(--operator-settings)
    # A background session is hosted by Claude Code's daemon, often in a process it started earlier without this
    # command's environment, and this command returns as it starts: its parent is owned by the session's job, bound
    # below once the command returns, and its guard finds its files through its own hook arguments
    # (lib/router/launch-site.mjs). An inherited parent variable would name another session's grant, so it is hidden.
    if (( ${argv[(I)(--bg|--background)]} )); then
      route_meta+=(--background)
      local ORBIT_ROUTER_PARENT ORBIT_ROUTER_ASSIGNMENT; unset ORBIT_ROUTER_PARENT ORBIT_ROUTER_ASSIGNMENT
    fi
    # 3 is a refusal: nothing launches. Any other failure (an unreadable config or decision) runs the fixed command.
    routed=$(_route_flags "$tool" "$target" "${route_meta[@]}"); rrc=$?
    (( rrc == 3 )) && { print -u2 -r -- "not started: the router refused this launch"; return 1; }
    (( rrc )) && routed=''
    for line in "${(@f)routed}"; do
      case $line in
        receipt=*) receipt=${line#receipt=} ;;
        background_parent=*) bg_parent=${line#background_parent=} ;;
        background_assignment=*) bg_assignment=${line#background_assignment=} ;;
        arg=*) route+=("${line#arg=}") ;;
        env=ORBIT_ROUTER_PARENT=*) route_parent=${line#env=ORBIT_ROUTER_PARENT=}; local -x "${line#env=}" ;;
        # The Codex file launch-site.mjs inspected for this protected start: the one that runs (BF-MWUB8O0GFVBJ).
        env=ORBIT_CODEX_EXECUTABLE=*) codex_bin=${line#env=ORBIT_CODEX_EXECUTABLE=} ;;
        env=*) local -x "${line#env=}" ;;
      esac
    done
    if [[ -n $receipt && $tool == codex ]]; then
      for a in "$@"; do
        [[ $previous == resume && $a != -* ]] && receipt_session=$a
        previous=$a
      done
    elif [[ -n $receipt && $tool == claude ]]; then
      if (( ! ${argv[(I)(--session-id|--session-id=*|-r|--resume|--resume=*|-c|--continue|--fork-session|--bg|--background)]} )); then
        receipt_session=$ORBIT_ROUTER_INTERACTIVE_LAUNCH
        route+=(--session-id "$receipt_session")
      else
        for a in "$@"; do
          # A fork writes a new session. Its resume argument names the parent.
          if (( ! ${argv[(I)--fork-session]} )); then
            [[ $previous == (-r|--resume) && $a != -* ]] && receipt_session=$a
            [[ $a == --resume=* ]] && receipt_session=${a#*=}
          fi
          [[ $previous == --session-id ]] && receipt_session=$a
          [[ $a == --session-id=* ]] && receipt_session=${a#*=}
          previous=$a
        done
      fi
    fi
    (( $#route )) && set -- "${route[@]}" "$@" && lead+=$#route
    # An interactive task session registered as a Router parent: this shell owns it until the session ends (always,
    # below). If it cannot be attached, the session starts without children rather than not at all.
    if [[ -n $route_parent ]] && ! node "$ORBIT_HOME/lib/router/children.mjs" attach-parent "$route_parent" $$; then
      unset ORBIT_ROUTER_PARENT; route_parent=''
    fi
  fi
  # A fresh managed session gets a pending spoken name before it starts (lib/session-names.mjs reserve). Its startup
  # hook joins its native ID through ORBIT_SESSION_LAUNCH_REF; a fresh Claude launch also gets its UUID up front
  # (--session-id, or the router's), so absent hooks still bind at exit. A background launch is joined through the job
  # it returns (dispatch_bg.mjs), since Claude's daemon may lack this shell's environment. Outside an adopted project,
  # or when the reservation fails, the launch goes ahead unnamed.
  # ORBIT_NO_SESSION_NAME=1 launches unnamed (and without the added --session-id and -n).
  if ! _agent_passthrough "$1" && [[ $tool == (claude|codex|antigravity) && -z ${ORBIT_NO_SESSION_NAME:-} ]]; then
    local -a sargs=(--provider "$tool" --cwd "$target") fresh=()
    [[ ${label%% *} =~ "^(${_task_codes})-[0-9A-Z]{12}$" ]] && sargs+=(--task "${label%% *}")
    case $tool in
      claude)
        if (( ${argv[(I)(--bg|--background)]} )); then
          (( $#bgrec && ! ${argv[(I)(-r|--resume|--resume=*|-c|--continue)]} )) && fresh=(1)
        elif (( ! ${argv[(I)(-r|--resume|--resume=*|-c|--continue|-p|--print)]} )); then
          fresh=(1)
          local sarg='' sprev='' given=''
          for sarg in "$@"; do
            [[ $sprev == --session-id ]] && given=$sarg
            [[ $sarg == --session-id=* ]] && given=${sarg#*=}
            sprev=$sarg
          done
          if [[ -n $given ]]; then sargs+=(--native-id "$given"); else sargs+=(--preallocate); fi
        fi ;;
      codex) (( ! ${argv[(I)(resume|exec|e|fork)]} )) && fresh=(1) ;;
      antigravity) (( ! ${argv[(I)(-r|--resume|--resume=*|-p|--print)]} )) && fresh=(1) ;;
    esac
    if (( $#fresh )) && [[ -n $_target_main && -f $_target_main/.orbit/config.json ]]; then
      for sline in "${(@f)$(node "$ORBIT_HOME/lib/session-names.mjs" reserve "${sargs[@]}" 2>/dev/null)}"; do
        case $sline in
          name=*) sname=${sline#name=} ;;
          launch_ref=*) sref=${sline#launch_ref=} ;;
          native_id=*) snative=${sline#native_id=} ;;
          hooks=*) shooks=${sline#hooks=} ;;
        esac
      done
      [[ -n $sname && -n $sref ]] || { sname=''; sref=''; snative=''; }
    fi
    if [[ -n $sref ]]; then
      if (( $#bgrec )); then
        bgrec+=(--session-launch-ref "$sref" --session-name "$sname")
      else
        local -x ORBIT_SESSION_LAUNCH_REF=$sref ORBIT_SESSION_NAME=$sname
        if [[ $tool == claude && -n $snative ]] && (( ! ${argv[(I)(--session-id|--session-id=*)]} )); then
          sflags+=(--session-id "$snative")
        fi
        # A Codex home without Orbit's startup hook never shows the name in-session: the operator's prompt carries it.
        if [[ $tool == codex && $shooks == absent ]] && (( $# > lead )) && [[ ${@[-1]} != -* ]] &&
           { (( $# == lead + 1 )) || [[ ${@[-2]} != (-m|--model|-c|--config|-C|--cd|-s|--sandbox|-a|--ask-for-approval|-p|--profile|-i|--image|--add-dir|--enable|--disable|--local-provider) ]]; }; then
          set -- "${@[1,-2]}" "Your Orbit session name is $sname (pending until Codex records this thread); peers look it up with \`orbit session show $sname\`."$'\n\n'"${@[-1]}"
        fi
        print -u2 -r -- "session: $sname (pending until its first turn); look it up with: orbit session show $sname"
      fi
    fi
  fi
  if [[ -n $name_slot ]]; then
    local display=$sname
    [[ $label == T-* ]] && display="${sname:+$sname }${label// /-}"
    [[ -n $display ]] && sflags=(-n "$display" "${sflags[@]}")
  fi
  # After the yolo and route flags, so a permission flag stays first and the prompt stays last.
  (( $#sflags )) && set -- "${@[1,lead]}" "${sflags[@]}" "${@[lead+1,-1]}"
  # always: zsh abandons the function when the agent dies of SIGINT (Ctrl-C before its TUI is up),
  # and the watcher still needs a final state then (130 = done). No watcher left, no file.
  # The durable exit record comes first, watcher or none: nothing else keeps an interactive dispatch's exit code.
  # A routed Codex adapter already owns its delegation contract. Fixed launches use the cap adapter.
  (( $#capargs && ! $#route )) && set -- "${capargs[@]}" "$@"
  {
    if [[ $tool == codex && -n $ORBIT_SEEDLING_CHECK ]]; then
      local checked
      checked=$(node "$ORBIT_HOME/ops/brainstorm.mjs" check-codex "$target" "$@") || { rc=$?; return $rc; }
      set -- "${(@0)checked}"
    fi
    local bin=$tool
    [[ $tool == codex && -n ${codex_bin:-} ]] && bin=$codex_bin
    [[ $tool == antigravity ]] && bin=agy
    if (( $#bgrec )); then
      node "$OPS_DIR/dispatch_bg.mjs" launch "${bgrec[@]}" -- "$bin" "$@"; rc=$?
    else
      command "$bin" "$@"; rc=$?
    fi
  } always {
    [[ -n $route_parent ]] && node "$ORBIT_HOME/lib/router/children.mjs" revoke-parent "$route_parent" >/dev/null 2>&1
    # A background parent outlives this command: bind it to the job `claude --bg` started, which owns it from now on.
    # A launch that failed, or a job that cannot be found, leaves nothing to own it: revoke it now.
    if [[ -n $bg_parent ]] && { (( ${rc:-130} )) || ! node "$ORBIT_HOME/lib/router/children.mjs" bind-job "$bg_parent" "$bg_assignment"; }; then
      node "$ORBIT_HOME/lib/router/children.mjs" revoke-parent "$bg_parent" >/dev/null 2>&1
      (( ${rc:-130} )) || print -u2 -r -- "router: background-parent-unbound: the session runs without Router children"
    fi
    (( $#exitrec )) && node "$OPS_DIR/dispatch_tab.mjs" record "${exitrec[@]}" --code ${rc:-130} >/dev/null 2>&1
    [[ -n $receipt ]] && node "$ORBIT_HOME/lib/router/launch-site.mjs" end-interactive "$receipt" "$receipt_session"
    # Bind what this launch named (or withdraw a name no session ever reported); a background job binds on its own.
    [[ -n $sref ]] && (( ! $#bgrec )) && node "$ORBIT_HOME/lib/session-names.mjs" finish --launch-ref "$sref" --cwd "$target" >&2 2>/dev/null
    [[ -n $exitf ]] && kill -0 $_TAB_WATCH_PID 2>/dev/null && print -r -- ${rc:-130} > "$exitf"
  }
  _agent_passthrough "$1" || _agent_ops_hint
  return $rc
}

claude() { _agent_launch claude "$PWD" "$@"; }

codex() {
  local target=$PWD a prev
  for a in "$@"; do                               # honour codex -C/--cd <dir>
    [[ $prev == (-C|--cd) ]] && target=$a
    [[ $a == --cd=* ]] && target=${a#--cd=}
    prev=$a
  done
  _agent_launch codex "$target" "$@"
}

agy() { _agent_launch antigravity "$PWD" "$@"; }

# OPS_TEST_STUBS: a test's zsh file of stub helpers, sourced last so every re-source (ops's loop, fzf previews and
# bindings, the menu's builders) keeps them (tests/ops-ui.test.mjs zshFixture). Unset outside the tests.
if [[ -n $OPS_TEST_STUBS ]]; then source "$OPS_TEST_STUBS"; fi
