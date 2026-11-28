#!/bin/sh
# Bootstrap the machine prerequisites and checkout; install.sh owns installation.
# Usage: sh bootstrap.sh [--check]
# Streamed usage requires ORBIT_BOOTSTRAP_REPO=<clone URL> in sh's environment.
# Exit codes match install.sh: 0 current, 1 failure, 2 would change, 3 manual steps.
set -u

report() { printf '  %-6s  %-15s  %s\n' "$1" "$2" "$3"; }
fail() { report FAIL "$1" "$2" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }
would() { report would "$1" "$2"; WOULD=2; }
node_ready() { have node && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1; }

# A pipe carries the bootstrap program, not answers to an installer's prompts.
# Homebrew owns password entry. Without a terminal it supplies its own diagnosis.
interactive() {
  if ( : </dev/tty ) 2>/dev/null; then "$@" </dev/tty; else "$@" </dev/null; fi
}

load_brew() {
  if ! have brew && [ -x "$BREW_PREFIX/bin/brew" ]; then
    brew_env=$("$BREW_PREFIX/bin/brew" shellenv) || fail homebrew 'brew shellenv failed'
    eval "$brew_env"
  fi
}

check_copy() {
  [ -f "$DEST/plugin/lib/installed.mjs" ] || fail copy "missing $DEST/plugin/lib/installed.mjs; check the clone URL and destination"
  if ! node_ready; then
    [ "$CHECK" = 1 ] || fail copy 'Node 22 or newer is required to check the installed copy'
    would copy "check installed-copy registration before fetching $DEST (needs Node)"
    return
  fi
  copy_state=$(node "$DEST/plugin/lib/installed.mjs" where "$DEST") || fail copy 'cannot check installed-copy registration; no fetch or install was attempted'
  case "$copy_state" in
    other\ *)
      if [ "$CHECK" = 1 ]; then
        would copy "a real run refuses: this machine runs Orbit from ${copy_state#other }"
      else
        fail copy "this machine runs Orbit from ${copy_state#other }; $DEST is another copy (AGENTS.md)"
      fi ;;
    installed\ *|none) report ok copy 'installed-copy check passed' ;;
    *) fail copy 'unrecognised installed-copy result; no fetch or install was attempted' ;;
  esac
}

check_checkout() {
  top=$(git -C "$DEST" rev-parse --show-toplevel 2>/dev/null) || fail checkout "$DEST exists but is not a Git checkout; choose ORBIT_HOME or move it aside yourself"
  physical=$(cd "$DEST" && pwd -P) || fail checkout "cannot read $DEST"
  [ "$top" = "$physical" ] || fail checkout "$DEST is inside another checkout; choose its root or a separate ORBIT_HOME"
  dirty=$(git -C "$DEST" status --porcelain --untracked-files=all) || fail checkout 'cannot read checkout status'
  [ -z "$dirty" ] || fail checkout "$DEST has local changes; preserve them before rerunning bootstrap"
  origin=$(git -C "$DEST" remote get-url origin) || fail checkout 'origin is missing; restore the intended clone URL'
  [ "$origin" = "$REPO" ] || fail checkout 'origin differs from ORBIT_BOOTSTRAP_REPO or the source checkout; check the source and ORBIT_HOME'
  branch=$(git -C "$DEST" symbolic-ref --quiet --short HEAD) || fail checkout 'detached HEAD; switch to the installed branch before rerunning bootstrap'
  remote=$(git -C "$DEST" config "branch.$branch.remote") || fail checkout 'branch has no upstream; restore its origin tracking branch'
  [ "$remote" = origin ] || fail checkout 'branch must track origin; restore its intended upstream'
  git -C "$DEST" rev-parse --verify '@{upstream}' >/dev/null 2>&1 || fail checkout 'upstream is missing; restore its origin tracking branch'
  check_commits
}

check_commits() {
  ahead=$(git -C "$DEST" rev-list --count '@{upstream}..HEAD') || fail checkout 'cannot compare local commits with upstream'
  [ "$ahead" = 0 ] || fail checkout "$DEST has local commits or diverged history; preserve and resolve them before rerunning bootstrap"
}

# Keep the streamed program together before any child can read stdin.
main() {
  CHECK=0; WOULD=0
  for arg in "$@"; do
    case "$arg" in
      --check) CHECK=1 ;;
      -h|--help) printf '%s\n' 'Usage: sh bootstrap.sh [--check]' 'Streamed scripts require ORBIT_BOOTSTRAP_REPO=<clone URL>; ORBIT_HOME defaults to ~/orbit.'; exit 0 ;;
      *) fail usage 'usage: sh bootstrap.sh [--check]' ;;
    esac
  done
  [ "$(uname -s)" = Darwin ] || fail platform 'bootstrap requires macOS'
  # Even git status may otherwise refresh the index during a read-only preview.
  export GIT_OPTIONAL_LOCKS=0
  REPO=${ORBIT_BOOTSTRAP_REPO:-}
  if [ -z "$REPO" ]; then
    # In a pipe, $0 can be an existing /bin/sh; it is not this script's checkout.
    case "$0" in
      bootstrap.sh|*/bootstrap.sh)
        source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P) || fail source 'cannot locate the source checkout'
        REPO=$(git -C "$source_dir" remote get-url origin 2>/dev/null) || fail source 'cannot derive origin; set ORBIT_BOOTSTRAP_REPO to the clone URL' ;;
    esac
  fi
  [ -n "$REPO" ] || fail source 'set ORBIT_BOOTSTRAP_REPO to the clone URL when streaming bootstrap.sh'
  DEST=${ORBIT_HOME:-$HOME/orbit}
  case "$DEST" in /*) ;; *) fail checkout 'ORBIT_HOME must be an absolute path' ;; esac
  case "$(uname -m)" in arm64) BREW_PREFIX=${ORBIT_BREW_PREFIX:-/opt/homebrew} ;; *) BREW_PREFIX=${ORBIT_BREW_PREFIX:-/usr/local} ;; esac
  load_brew

  # If prerequisites already exist, refuse unsafe destinations before any writes.
  if [ -e "$DEST" ] || [ -L "$DEST" ]; then
    if node_ready || [ "$CHECK" = 1 ]; then check_copy; fi
    if git --version >/dev/null 2>&1; then check_checkout; fi
  fi

  if have brew; then
    report ok homebrew 'brew is available'
  elif [ "$CHECK" = 1 ]; then
    would homebrew 'run the Homebrew installer (it asks for your password)'
  else
    brew_installer=$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh) || fail homebrew 'could not download the Homebrew installer; check the connection and rerun'
    interactive /bin/bash -c "$brew_installer" || fail homebrew 'Homebrew installation failed; read its output above and rerun'
    load_brew
    have brew || fail homebrew 'Homebrew finished but brew is not on PATH; follow its shellenv instructions and rerun'
    report set homebrew 'installed Homebrew'
  fi

  if node_ready && have npm; then
    report ok node 'Node 22 or newer and npm are available'
  elif [ "$CHECK" = 1 ]; then
    would node 'brew install node (install.sh needs Node before its Brewfile step)'
  else
    brew install node || fail node 'brew install node failed; read its output and rerun'
    brew_env=$(brew shellenv) || fail node 'brew shellenv failed'
    eval "$brew_env"
    node_ready && have npm || fail node 'put Homebrew Node 22 or newer and npm on PATH, then rerun'
    report set node 'prepared Node and npm'
  fi
  if git --version >/dev/null 2>&1; then
    report ok git 'git is available'
  elif [ "$CHECK" = 1 ]; then
    would git 'brew install git'
  else
    brew install git || fail git 'brew install git failed; read its output and rerun'
    git --version >/dev/null 2>&1 || fail git 'put Git on PATH, then rerun'
    report set git 'prepared Git'
  fi

  if [ -e "$DEST" ] || [ -L "$DEST" ]; then
    if [ "$CHECK" = 1 ]; then
      would checkout "fetch origin and fast-forward $DEST if needed (preview uses local refs only)"
    else
      # Recheck after preparing prerequisites and before touching remote refs.
      check_copy
      check_checkout
      git -C "$DEST" fetch origin || fail checkout 'fetch failed; check access (private repositories: gh auth login, then gh auth setup-git) and rerun'
      check_commits
      head=$(git -C "$DEST" rev-parse HEAD) || fail checkout 'cannot read HEAD'
      upstream=$(git -C "$DEST" rev-parse '@{upstream}') || fail checkout 'cannot read upstream'
      if [ "$head" = "$upstream" ]; then
        report ok checkout "$DEST is current"
      else
        git -C "$DEST" merge --ff-only '@{upstream}' || fail checkout 'fast-forward failed; preserve local work and resolve checkout state'
        report set checkout "fast-forwarded $DEST"
      fi
    fi
  elif [ "$CHECK" = 1 ]; then
    would checkout "clone the configured repository to $DEST"
  else
    git clone -- "$REPO" "$DEST" || fail checkout 'clone failed; check the URL and access (private repositories: gh auth login, then gh auth setup-git) and rerun'
    report set checkout "cloned Orbit to $DEST"
    check_copy
  fi

  result=0
  if [ "$CHECK" = 1 ] && { [ ! -f "$DEST/install.sh" ] || ! node_ready; }; then
    would install "run $DEST/install.sh and print its manual steps once the checkout and Node are available"
  else
    [ -f "$DEST/install.sh" ] || fail install "missing $DEST/install.sh; check the repository URL"
    if [ "$CHECK" = 1 ]; then
      bash "$DEST/install.sh" --check || result=$?
    else
      interactive bash "$DEST/install.sh" || result=$?
    fi
    case "$result" in
      0|2|3) ;; # Keep install.sh's manual steps and status intact.
      *) fail install "install.sh exited $result; resolve its FAIL lines above and rerun" ;;
    esac
  fi
  printf '%s\n' '' 'After completing the manual steps above, try:' '  exec zsh' '  ops'
  [ "$result" -ne 0 ] || result=$WOULD
  exit "$result"
}

main "$@"
