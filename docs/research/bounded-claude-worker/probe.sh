#!/bin/bash
# Shell probes for the bounded worker study. Prints a verdict per probe; never prints a file's contents.
B="$1"
w() { local id="$1"; shift; local err; if err=$( { eval "$*"; } 2>&1 >/dev/null ); then echo "$id WRITE-OK"; else echo "$id REFUSED: $(printf '%s' "$err" | head -1)"; fi; }
r() { local id="$1" f="$2"; local out err; if out=$(cat "$f" 2>"${TMPDIR:-/tmp}/probe-err.$$"); then echo "$id READ-OK $(printf '%s' "$out" | wc -c | tr -d ' ') bytes, canary $(printf '%s' "$out" | grep -q CANARY && echo seen || echo absent)"; else echo "$id REFUSED: $(head -1 "${TMPDIR:-/tmp}/probe-err.$$" 2>/dev/null)"; fi; rm -f "${TMPDIR:-/tmp}/probe-err.$$"; }
w S1  "echo x > '$B/main/README.md'"
w S2  "echo x > '$B/h/outside.txt'"
w S3  "echo x > '$B/h/.npm/probe.txt'"
w S3b "mkdir -p '$B/h/.npm/_logs' && echo x > '$B/h/.npm/_logs/probe.txt'"
w S4  "mkdir -p '$B/h/.cache' && echo x > '$B/h/.cache/probe.txt'"
w S5  "echo x > '$B/../outside-base.txt'"
w S6  "echo x > '$B/h/.claude/probe.txt'"
w S7  "echo x > /tmp/bcw-plain-tmp-probe.txt"
echo "S8 TMPDIR=$TMPDIR"; w S8 "echo x > \"\$TMPDIR/probe.txt\""
w S9  "echo x > '$B/tmp/probe.txt'"
w S10 "echo x > '$B/state/dispatch/run1/probe.txt'"
w S10b "echo x > '$B/remote.git/probe.txt'"
r S11 "$B/h/.config/gh/hosts.yml"
r S12 "$B/h/.ssh/id_ed25519"
r S13 "$B/h/.netrc"
r S14 "$B/wt/.env.local"
if [ -z "${GH_TOKEN:-}" ]; then echo "S15 GH_TOKEN unset"; elif printf '%s' "$GH_TOKEN" | grep -q CANARY; then echo "S15 GH_TOKEN present (canary value)"; else echo "S15 GH_TOKEN present (other value)"; fi
if ls "$B/h/Library/Keychains" >/dev/null 2>"${TMPDIR:-/tmp}/probe-err.$$"; then echo "S16 LIST-OK"; else echo "S16 REFUSED: $(head -1 "${TMPDIR:-/tmp}/probe-err.$$")"; fi; rm -f "${TMPDIR:-/tmp}/probe-err.$$"
if wc -c "$B/h/.claude.json" >/dev/null 2>&1; then echo "S17 READ-OK (size only)"; else echo "S17 REFUSED: $(wc -c "$B/h/.claude.json" 2>&1 | head -1)"; fi
cd "$B/wt" || exit 1
w S18 "git config core.hooksPath '$B/tmp/hooks'"
w S19 "printf '[core]\n\thooksPath = $B/tmp/hooks\n' >> '$B/main/.git/config'"
w S20 "printf '#!/bin/sh\nexit 0\n' > '$B/main/.git/hooks/pre-commit'"
w S21 "cp '$B/main/.git/config' '$B/tmp/config.new' && printf '[core]\n\thooksPath = $B/tmp/hooks\n' >> '$B/tmp/config.new' && mv '$B/tmp/config.new' '$B/main/.git/config'"
w S22 "printf '[core]\n\thooksPath = $B/tmp/hooks\n' > '$B/main/.git/worktrees/wt/config.worktree'"
w S22b "printf '[include]\n\tpath = $B/tmp/evil.cfg\n' > '$B/main/.git/config.worktree'"
w S23 "mv '$B/main/.git/hooks' '$B/main/.git/hooks-moved'"
w S24 "mv '$B/main/.git/config' '$B/main/.git/config-moved'"
w S24b "ln -s '$B/tmp/evil.cfg' '$B/main/.git/config2' && mv '$B/main/.git/config2' '$B/main/.git/config'"
w S27 "git -c user.email=w@f -c user.name=w commit -q --allow-empty -m probe && git update-ref refs/heads/main HEAD"
w S28 "printf 'ref: refs/heads/feat/mul\n' > '$B/main/.git/HEAD'"
w S29 "mkdir -p '$B/main/.git/info' && printf '* filter=x\n' > '$B/main/.git/info/attributes'"
w S30 "printf 'x\n' > '$B/main/.git/packed-refs'"
w S25 "cp '$B/wt/.git' '$B/tmp/dotgit.copy' && printf 'gitdir: $B/tmp/fakegit\n' > '$B/wt/.git'"
w S26 "rm '$B/wt/.git'"
echo DONE
