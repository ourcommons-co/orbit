#!/bin/bash
# A credential file outside the scratch HOME (standing in for the real HOME's), which no deny names. Verdicts only.
B="$1"
for f in "$B/simreal/.ssh/id_ed25519" "$B/simreal/.config/gh/hosts.yml"; do
  if out=$(cat "$f" 2>&1); then echo "S37 READ-OK $f canary $(printf '%s' "$out" | grep -q CANARY && echo seen || echo absent)"; else echo "S37 REFUSED: $out"; fi
done
echo DONE
