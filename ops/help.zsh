# Nested read-only help. The caller's fzf remains alive, preserving its lens, query and selection.
# Only this picker owns its temporary lens/rows; the view module never collects or writes anything.
_ops_help_draw() {
  local c=$1 switch=${2:-no} lens=$(<"$1/lens") width=${FZF_COLUMNS:-${COLUMNS:-80}}
  [[ $switch == yes ]] && { if [[ $lens == keys ]]; then lens=glossary; else lens=keys; fi; }
  width=$(node "$OPS_DIR/help_view.mjs" width "$width" half)
  node "$OPS_DIR/help_view.mjs" rows "$lens" "$width" > "$c/rows" || return
  print -r -- "$lens" > "$c/lens"
  # Fixed header copy and a shell-quoted temporary path, never a query interpolated into action syntax.
  print -r -- "change-header@$(node "$OPS_DIR/help_view.mjs" header "$lens" "$width")@+reload-sync(cat ${(q)c}/rows)"
}

_ops_help() {
  local target=${1:-BACKLOG}
  if [[ ! -t 1 ]]; then node "$OPS_DIR/help_view.mjs" plain; return $?; fi
  local -x FORCE_COLOR=${FORCE_COLOR-1}
  local c pos width=${FZF_COLUMNS:-${COLUMNS:-80}} src="OPS_DIR=${(q)OPS_DIR}; source ${(q)OPS_DIR}/help.zsh"
  c=$(mktemp -d "${TMPDIR:-/tmp}/ops-help.XXXXXX") || return 1
  {
    print keys > "$c/lens"
    _ops_help_draw "$c" > /dev/null || return 1
    pos=$(node "$OPS_DIR/help_view.mjs" position "$target")
    width=$(node "$OPS_DIR/help_view.mjs" width "$width" half)
    ops_fzf --title 'keys & glossary' --prompt find --size half \
      --header="$(node "$OPS_DIR/help_view.mjs" header keys "$width")" --keys='tab keys/glossary,esc back' \
      --preview="node ${(q)OPS_DIR}/help_view.mjs preview {1} \$FZF_PREVIEW_COLUMNS" -- \
      --delimiter=$'\t' --with-nth=2.. --no-sort \
      --bind="load:pos($pos)+unbind(load)" --bind='enter:ignore' \
      --bind="tab:transform:$src; _ops_help_draw ${(q)c} yes" \
      --bind="resize:transform:$src; _ops_help_draw ${(q)c}" < "$c/rows" > /dev/null
    local rc=$?
    (( rc == 2 )) && return 2
    return 0
  } always { rm -rf "$c"; }
}
