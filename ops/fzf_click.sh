#!/bin/sh
# fzf_click.sh: a clicked key hint does what its key does (docs/OPS-MENU.md, "Keys and glossary"). ops_fzf binds fzf's
# click-footer event to this: the footer is the picker's hints, "key action" pairs joined by " · " (OPS_FZF_HINTS), and
# fzf names the clicked word (FZF_CLICK_FOOTER_WORD). The pair holding that word gives its key, and this prints
# trigger(<key>), so fzf runs whatever that key is bound to, review screens included, exactly as the key would. A hint
# that only describes (↑↓ move, type to filter, click selects) has no key of its own and prints nothing; so does a click
# between hints. No node: a click costs what a key costs.
word=${FZF_CLICK_FOOTER_WORD:-}
[ -n "$word" ] || exit 0
printf '%s\n' "${OPS_FZF_HINTS:-}" | awk -v word="$word" '
  BEGIN { n = split("enter esc tab btab shift-tab space bspace del home end pgup pgdn left right up down", named, " ")
          for (i = 1; i <= n; i++) key[named[i]] = 1 }
  # One of fzf'"'"'s key names: a named key, one printable character, or a ctrl-/alt-/shift- chord, or f1..f12.
  function iskey(k) { return (k in key) || length(k) == 1 || k ~ /^(ctrl|alt|shift)-[a-z0-9]$/ || k ~ /^f([1-9]|1[0-2])$/ }
  {
    count = split($0, hints, " · ")
    for (h = 1; h <= count; h++) {
      words = split(hints[h], w, " ")
      if (words < 2 || !iskey(w[1])) continue
      for (i = 1; i <= words; i++) if (w[i] == word) { print "trigger(" w[1] ")"; exit }
    }
  }'
