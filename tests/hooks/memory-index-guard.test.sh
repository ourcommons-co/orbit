#!/usr/bin/env bash
# shellcheck disable=SC2088  # "~/..." payload paths are literal text the guard must resolve
# Executable spec for the plugin's hooks/memory-index-guard.sh (tests/hooks.test.mjs runs it).
#
# Runs the REAL hook as a process with synthetic PreToolUse payloads and
# asserts its exit code (2 = block, 0 = allow), that a block names the inbox
# CLI on stderr, and that a blocked Bash write left its target byte-identical.
# Run with: npm run test:memory-guard
#
# Background: Orbit H0 (2026-09-19) rebuilt MEMORY.md as a pointer index with a
# 200-line / 25 KB loader cap and a monthly /memory-consolidate ritual that
# writes a PROPOSED index for the operator to swap in; it deliberately ruled out any
# hook that rewrites the index automatically. Nothing gated the write itself,
# so every session kept appending rows straight into MEMORY.md and the index
# was back at 190 lines within three days. This guard closes that gap: the
# index AND the inbox are read-only to agents; new rows enter the inbox only
# through memory-inbox-add.mjs (orbit memory inbox-add: validated, locked, one row per topic)
# and reach the index only through the consolidation proposal.
#
# Hermetic: every path below points into a temp dir shaped like a Claude auto-
# memory directory; the live memory directory is never read or written.
# The hook is located relative to THIS file so a worktree tests its own copy.

set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK="$HERE/../../plugin/hooks/memory-index-guard.sh"
[ -x "$HOOK" ] || { echo "FATAL: $HOOK missing or not executable"; exit 1; }
command -v jq >/dev/null 2>&1 || { echo "FATAL: jq required"; exit 1; }

BASE="$(mktemp -d "${TMPDIR:-/tmp}/orbit-memguard.XXXXXX")"
BASE="$(cd "$BASE" && pwd -P)"
. "$HERE/../helpers/hermetic-git.sh"
trap 'rm -rf "$BASE"' EXIT

# A fake HOME so "~" and literal "$HOME" forms resolve into the fixture, not
# into the real memory directory.
FAKE_HOME="$BASE/home"
MEMDIR="$FAKE_HOME/.claude/projects/-Users-someone-project/memory"
mkdir -p "$MEMDIR/_archive"
INDEX="$MEMDIR/MEMORY.md"
INBOX="$MEMDIR/MEMORY.inbox.md"
printf '# index\n- [a](a.md) - hook\n' > "$INDEX"
printf '' > "$INBOX"
printf 'x' > "$MEMDIR/a.md"
INDEX_SUM="$(cksum < "$INDEX")"
INBOX_SUM="$(cksum < "$INBOX")"

PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ok   - $1"; }
fail() { FAIL=$((FAIL+1)); echo "  FAIL - $1"; [ -n "${2:-}" ] && printf '         %s\n' "$2"; }

# The session's repository: adopted, since the guard acts only where .orbit/config.json exists.
PROJ="$BASE/project"; mkdir -p "$PROJ/.orbit"
git init -q "$PROJ"; hermetic_git "$PROJ"
printf '{"orbit":1,"name":"fixture","branches":{"base":"main","protected":["main"]}}\n' > "$PROJ/.orbit/config.json"

# run <json-payload> -> RC, ERR   (HOME is the fixture home; the session runs in the adopted project)
run() {
  ERR="$(printf '%s' "$1" | HOME="$FAKE_HOME" CLAUDE_PROJECT_DIR="$PROJ" bash "$HOOK" 2>&1 >/dev/null)"
  RC=$?
}
edit_payload()  { jq -cn --arg p "$1" '{tool_name:"Edit",tool_input:{file_path:$p,old_string:"a",new_string:"b"}}'; }
write_payload() { jq -cn --arg p "$1" '{tool_name:"Write",tool_input:{file_path:$p,content:"x"}}'; }
multi_payload() { jq -cn --arg p "$1" '{tool_name:"MultiEdit",tool_input:{file_path:$p,edits:[]}}'; }
bash_payload()  { jq -cn --arg c "$1" '{tool_name:"Bash",tool_input:{command:$c}}'; }

targets_intact() {
  [ "$(cksum < "$INDEX")" = "$INDEX_SUM" ] && [ "$(cksum < "$INBOX")" = "$INBOX_SUM" ]
}
expect_block() { # <label> <payload>
  run "$2"
  if [ "$RC" -eq 2 ] && printf '%s' "$ERR" | grep -q "memory-inbox-add.mjs" \
     && printf '%s' "$ERR" | grep -qi "do not retry" && targets_intact; then ok "$1"
  else fail "$1" "rc=$RC intact=$(targets_intact && echo yes || echo no) err=${ERR:0:160}"; fi
}
expect_allow() { # <label> <payload>
  run "$2"
  if [ "$RC" -eq 0 ]; then ok "$1"; else fail "$1" "rc=$RC err=${ERR:0:160}"; fi
}

echo "memory-index-guard.sh"

# R11: resolve links before .., including more than one symlink hop.
ln -s "$MEMDIR/_archive" "$BASE/archive-link"
ln -s "$INDEX" "$BASE/alias-first.md"
ln -s "$BASE/alias-first.md" "$BASE/alias-chain.md"
expect_block "R11 symlink then dot-dot" "$(edit_payload "$BASE/archive-link/../MEMORY.md")"
expect_block "R11 chained symlink" "$(edit_payload "$BASE/alias-chain.md")"

expect_block "R11 relative edit uses the hook payload cwd" "$(edit_payload MEMORY.md | jq --arg cwd "$MEMDIR" '.cwd=$cwd')"

# --- Edit / Write / MultiEdit against the index: blocked
expect_block "Edit MEMORY.md (absolute) is blocked"         "$(edit_payload "$INDEX")"
expect_block "Write MEMORY.md (absolute) is blocked"        "$(write_payload "$INDEX")"
expect_block "MultiEdit MEMORY.md is blocked"               "$(multi_payload "$INDEX")"
expect_block "tilde path to MEMORY.md is blocked"           "$(edit_payload "~/.claude/projects/-Users-someone-project/memory/MEMORY.md")"
expect_block "literal \$HOME path to MEMORY.md is blocked"  "$(edit_payload '$HOME/.claude/projects/-Users-someone-project/memory/MEMORY.md')"
expect_block "lexical ../ path to MEMORY.md is blocked"     "$(edit_payload "$MEMDIR/_archive/../MEMORY.md")"
expect_block "doubled-slash path to MEMORY.md is blocked"   "$(edit_payload "$MEMDIR//MEMORY.md")"
expect_block "another project's memory index is blocked"    "$(edit_payload "$FAKE_HOME/.claude/projects/-Users-someone-other/memory/MEMORY.md")"

# --- Raw writes to the inbox: blocked, redirected to the CLI
expect_block "Edit MEMORY.inbox.md is blocked"              "$(edit_payload "$INBOX")"
expect_block "Write MEMORY.inbox.md is blocked"             "$(write_payload "$INBOX")"
expect_block "Bash >> MEMORY.inbox.md is blocked"           "$(bash_payload "echo '- [x](x.md) - y' >> $INBOX")"

# --- Symlink to the index resolves canonically
ln -s "$INDEX" "$BASE/alias.md"
expect_block "symlink that resolves to MEMORY.md is blocked" "$(edit_payload "$BASE/alias.md")"

# --- Everything that must stay allowed (R3, R4)
expect_allow "Write MEMORY.proposed.md is allowed"          "$(write_payload "$MEMDIR/MEMORY.proposed.md")"
expect_allow "Write MEMORY.proposed.summary.md is allowed"  "$(write_payload "$MEMDIR/MEMORY.proposed.summary.md")"
expect_allow "Write _archive/ARCHIVE.proposed.md is allowed" "$(write_payload "$MEMDIR/_archive/ARCHIVE.proposed.md")"
expect_allow "Write a topic file is allowed"                "$(write_payload "$MEMDIR/procedural-new-lesson.md")"
expect_allow "Edit a topic file is allowed"                 "$(edit_payload "$MEMDIR/episodic-something.md")"
expect_allow "Edit a repo file named MEMORY.md is allowed"  "$(edit_payload "/Users/someone/project/docs/MEMORY.md")"
expect_allow "Edit a repo file named MEMORY.inbox.md is allowed" "$(edit_payload "/Users/someone/project/docs/MEMORY.inbox.md")"
expect_allow "Edit an ordinary source file is allowed"      "$(edit_payload "/Users/someone/project/apps/web/src/app/page.tsx")"
expect_allow "Read tool on MEMORY.md is allowed" \
  "$(jq -cn --arg p "$INDEX" '{tool_name:"Read",tool_input:{file_path:$p}}')"

# --- Bash reads pass
expect_allow "Bash cat MEMORY.md"                           "$(bash_payload "cat $INDEX")"
expect_allow "Bash grep MEMORY.md"                          "$(bash_payload "grep -n stale $INDEX | head")"
expect_allow "Bash sed -n on MEMORY.md"                     "$(bash_payload "sed -n 1,40p $INDEX")"
expect_allow "Bash sed (no -i) piped from MEMORY.md"        "$(bash_payload "sed 's/a/b/' $INDEX | wc -l")"
expect_allow "Bash lint of MEMORY.md"                       "$(bash_payload "node scripts/memory-index-lint.mjs --file $INDEX --json")"
expect_allow "Bash git log on MEMORY.md"                    "$(bash_payload "git -C $MEMDIR log --oneline -3 -- MEMORY.md")"
expect_allow "Bash git diff on MEMORY.md"                   "$(bash_payload "git -C $MEMDIR diff -- MEMORY.md MEMORY.inbox.md")"
expect_allow "Bash cat MEMORY.inbox.md"                     "$(bash_payload "cat $INBOX")"
expect_allow "Bash cksum of MEMORY.inbox.md"                "$(bash_payload "shasum -a 256 $INBOX")"
expect_allow "Bash cp FROM MEMORY.md to a backup"           "$(bash_payload "cp $INDEX $BASE/backup.md")"

# --- The validated inbox CLI is the sanctioned write path
expect_allow "Bash node scripts/memory-inbox-add.mjs is allowed" \
  "$(bash_payload "node scripts/memory-inbox-add.mjs --section Procedural --file procedural-x.md --name 'x' --hook 'when y'")"
expect_allow "Bash inbox CLI with explicit --memory-dir under the protected pattern is allowed" \
  "$(bash_payload "node scripts/memory-inbox-add.mjs --memory-dir $MEMDIR --section Procedural --file procedural-x.md --name x --hook 'when y'")"
expect_allow "Bash inbox CLI invoked via absolute script path is allowed" \
  "$(bash_payload "node /Users/someone/project/scripts/memory-inbox-add.mjs --memory-dir $MEMDIR --section Feedback --file f.md --name f --hook h")"

# --- BF-MV9K2JO7RYGX: quoted heredocs write source text, not the code it contains.
SOURCE_BODY=$(cat <<'SOURCE'
const dir = join(base, '.claude/projects/-Users-someone-project/memory');
writeFileSync(join(dir, 'MEMORY.md'), '# fixture index');
SOURCE
)
for redirect in '>' '>>'; do
  expect_allow "BF-MV9K2JO7RYGX cat $redirect test source with a quoted heredoc" \
    "$(bash_payload "$(printf "cat %s tests/memory-init.test.mjs <<'EOF'\n%s\nEOF" "$redirect" "$SOURCE_BODY")")"
done
expect_allow "quoted heredoc before a quoted source redirect" \
  "$(bash_payload "$(printf 'cat <<"EOF" > "tests/memory init.test.mjs"\n%s\nEOF' "$SOURCE_BODY")")"
expect_allow "literal shell writes in a quoted cat heredoc are only text" \
  "$(bash_payload "$(printf "cat > tests/fixture.sh <<'EOF'\ncat > %s\nEOF" "$INDEX")")"
expect_allow "quoted heredoc to a repository MEMORY.md is allowed" \
  "$(bash_payload "$(printf "cat > docs/MEMORY.md <<'EOF'\n%s\nEOF" "$SOURCE_BODY")")"
for target in "$INDEX" "$INBOX"; do
  expect_block "quoted heredoc source redirected onto ${target##*/}" \
    "$(bash_payload "$(printf "cat > '%s' <<'EOF'\n%s\nEOF" "$target" "$SOURCE_BODY")")"
done
# The protected spelling still matters when memory itself points outside .claude.
mkdir -p "$BASE/memory-repo" "$FAKE_HOME/.claude/projects/-Users-linked-project"
ln -s "$BASE/memory-repo" "$FAKE_HOME/.claude/projects/-Users-linked-project/memory"
for name in MEMORY.md MEMORY.inbox.md; do
  target="$FAKE_HOME/.claude/projects/-Users-linked-project/memory/$name"
  printf '# linked memory\n' > "$target"
  sum="$(cksum < "$target")"
  expect_block "quoted heredoc onto $name under a symlinked memory directory" \
    "$(bash_payload "$(printf "cat > '%s' <<'EOF'\nreplacement\nEOF" "$target")")"
  if [ "$(cksum < "$target")" = "$sum" ]; then ok "linked $name stays byte-identical"
  else fail "linked $name changed"; fi
done
expect_block "unquoted heredoc source keeps the existing matcher" \
  "$(bash_payload "$(printf 'cat > tests/fixture.mjs <<EOF\n%s\nEOF' "$SOURCE_BODY")")"
expect_block "unquoted heredoc expands a memory write in its body" \
  "$(bash_payload "$(printf 'cat > tests/fixture.sh <<EOF\n$(cat > %s)\nEOF' "$INDEX")")"
expect_block "a shell interpreter executes a quoted heredoc body" \
  "$(bash_payload "$(printf "bash <<'EOF'\ncat > %s\nEOF" "$INDEX")")"
expect_block "a heredoc followed by a memory write keeps matching" \
  "$(bash_payload "$(printf "cat > tests/fixture.mjs <<'EOF'\n%s\nEOF\ncat > %s" "$SOURCE_BODY" "$INDEX")")"
expect_block "an early heredoc terminator cannot hide later commands" \
  "$(bash_payload "$(printf "cat > tests/fixture.sh <<'EOF'\nEOF\ncat > %s\nEOF" "$INDEX")")"
expect_allow "heredoc delimiters are case sensitive" \
  "$(bash_payload "$(printf "cat > tests/fixture.sh <<'EOF'\neof\ncat > %s\nEOF" "$INDEX")")"
expect_block "a mismatched heredoc terminator keeps matching" \
  "$(bash_payload "$(printf "cat > tests/fixture.mjs <<'EOF'\n%s\neof" "$SOURCE_BODY")")"
expect_block "a second heredoc redirect keeps matching" \
  "$(bash_payload "$(printf "cat > tests/fixture.mjs >> %s <<'EOF'\n%s\nEOF" "$INDEX" "$SOURCE_BODY")")"
expect_block "a piped heredoc keeps matching" \
  "$(bash_payload "$(printf "cat > tests/fixture.mjs <<'EOF' | tee %s\n%s\nEOF" "$INDEX" "$SOURCE_BODY")")"
expect_block "a missing heredoc terminator keeps matching" \
  "$(bash_payload "$(printf "cat > tests/fixture.mjs <<'EOF'\n%s" "$SOURCE_BODY")")"
expect_block "a dynamic heredoc output path keeps matching" \
  "$(bash_payload "$(printf 'cat > "$out" <<\x27EOF\x27\n%s\nEOF' "$SOURCE_BODY")")"
expect_block "a command substitution in the output path keeps matching" \
  "$(bash_payload "$(printf 'cat > $(cat > %s) <<\x27EOF\x27\n%s\nEOF' "$INDEX" "$SOURCE_BODY")")"
expect_block "uppercase CAT is not the literal cat command" \
  "$(bash_payload "$(printf "CAT > tests/fixture.mjs <<'EOF'\n%s\nEOF" "$SOURCE_BODY")")"

# --- Bash write forms against the index: blocked
expect_block "Bash >> MEMORY.md"                            "$(bash_payload "echo '- [x](x.md) - y' >> $INDEX")"
expect_block "Bash > MEMORY.md"                             "$(bash_payload "cat new.md > $INDEX")"
expect_block "Bash >| MEMORY.md"                            "$(bash_payload "cat new.md >| $INDEX")"
expect_block "Bash heredoc redirected to MEMORY.md"         "$(bash_payload "$(printf 'cat > %s <<EOF\n- [x](x.md) - y\nEOF' "$INDEX")")"
expect_block "Bash heredoc with redirect after the marker"  "$(bash_payload "$(printf 'cat <<EOF >> %s\n- [x](x.md) - y\nEOF' "$INDEX")")"
expect_block "Bash multiline: write on the second line"     "$(bash_payload "$(printf 'echo start\nprintf x >> %s\necho end' "$INDEX")")"
expect_block "Bash tee MEMORY.md"                           "$(bash_payload "printf x | tee -a $INDEX")"
expect_block "Bash sed -i on MEMORY.md"                     "$(bash_payload "sed -i '' 's/a/b/' $INDEX")"
expect_block "Bash sed -i.bak on MEMORY.md"                 "$(bash_payload "sed -i.bak -e 's/a/b/' $INDEX")"
expect_block "Bash perl -pi on MEMORY.md"                   "$(bash_payload "perl -pi -e 's/a/b/' $INDEX")"
expect_block "Bash mv onto MEMORY.md"                       "$(bash_payload "mv $MEMDIR/MEMORY.proposed.md $INDEX")"
expect_block "Bash cp onto MEMORY.md"                       "$(bash_payload "cp $MEMDIR/MEMORY.proposed.md $INDEX")"
expect_block "Bash cp onto MEMORY.md followed by &&"        "$(bash_payload "cp $MEMDIR/MEMORY.proposed.md $INDEX && echo done")"
expect_block "Bash rm MEMORY.md"                            "$(bash_payload "rm -f $INDEX")"
expect_block "Bash truncate MEMORY.md"                      "$(bash_payload "truncate -s 0 $INDEX")"
expect_block "Bash touch MEMORY.md"                         "$(bash_payload "touch $INDEX")"
expect_block "Bash install onto MEMORY.md"                  "$(bash_payload "install -m 644 new.md $INDEX")"
expect_block "Bash dd of=MEMORY.md"                         "$(bash_payload "dd if=new.md of=$INDEX")"
expect_block "Bash python open(...,'w') on MEMORY.md"       "$(bash_payload "python3 -c \"open('$INDEX','w').write('x')\"")"
expect_block "Bash python open(...,'a') on MEMORY.md"       "$(bash_payload "python3 -c \"open('$INDEX', 'a').write('x')\"")"
expect_block "Bash python open(..., mode='w') keyword form" "$(bash_payload "python3 -c \"open('$INDEX', mode='w').write('x')\"")"
expect_block "Bash node writeFileSync on MEMORY.md"         "$(bash_payload "node -e \"require('fs').writeFileSync('$INDEX','x')\"")"
expect_block "Bash node writeFile on MEMORY.md"             "$(bash_payload "node -e \"require('fs').writeFile('$INDEX','x',()=>{})\"")"
expect_block "Bash node appendFileSync on MEMORY.md"        "$(bash_payload "node -e \"require('fs').appendFileSync('$INDEX','x')\"")"
expect_block "Bash tilde-form redirect"                     "$(bash_payload "echo x >> ~/.claude/projects/-Users-someone-project/memory/MEMORY.md")"
expect_block "Bash literal \$HOME-form redirect"            "$(bash_payload 'echo x >> $HOME/.claude/projects/-Users-someone-project/memory/MEMORY.md')"
expect_block "Bash quoted target path"                      "$(bash_payload "echo x >> \"$INDEX\"")"

# --- T-MWSJQQWRPI0G: interpreter programs that name the index or inbox and write, the path in a variable
heredoc() { printf "%s <<'EOF'\n%s\nEOF" "$1" "$2"; } # <command> <body>
expect_block "session b45025e9: python3 heredoc rewrites MEMORY.md through a variable" "$(bash_payload "$(cat <<CMD
python3 - <<'EOF'
p='$INDEX'; s=open(p).read()
a="- [Test coverage map](new-test-file-coverage-map.md) - adding a tests/*.test.mjs file\n"
assert s.count(a)==1
s=s.replace(a, a+"- [Version tag needs push run](version-tag-needs-push-run.md) - before requesting a full run on main for a tag\n")
open(p,'w').write(s)
EOF
grep -n "Version tag needs" $INDEX
CMD
)")"
expect_block "session 9d1c8043: sed -i '' with a | delimiter rewrites a MEMORY.md row" "$(bash_payload "$(cat <<CMD
sed -i '' 's|^- \\[Morse HOME drains\\](morse-home-drains-pending.md) - when the Morse drain ends <!-- priority: high -->\$|- [Morse stage rollout](morse-stage-rollout.md) - asked where Morse stands or what is left <!-- priority: high -->|' $INDEX
CMD
)")"
for target in "$INDEX" "$INBOX"; do
  name="${target##*/}"
  expect_block "python3 -c open(p,'w') on $name"            "$(bash_payload "python3 -c \"p='$target'; open(p,'w').write('x')\"")"
  expect_block "python heredoc open(p,'a') on $name"        "$(bash_payload "$(heredoc 'python -' "p = '$target'
with open(p, mode='a') as f:
    f.write('x')")")"
  expect_block "python3 Path(p).write_text on $name"        "$(bash_payload "python3 -c \"import pathlib; p=pathlib.Path('$target'); p.write_text('x')\"")"
  expect_block "python3 Path(p).write_bytes on $name"       "$(bash_payload "$(heredoc python3 "from pathlib import Path
Path('$target').write_bytes(b'x')")")"
  expect_block "node -e writeFileSync(p) on $name"          "$(bash_payload "node -e \"const p='$target'; require('fs').writeFileSync(p,'x')\"")"
  expect_block "node --eval appendFileSync(p) on $name"     "$(bash_payload "node --eval \"const p='$target'; require('fs').appendFileSync(p,'x')\"")"
  expect_block "node heredoc writeFileSync(p) on $name"     "$(bash_payload "$(heredoc 'node --input-type=module -' "import fs from 'node:fs';
const p = '$target';
fs.writeFileSync(p, 'x');")")"
  expect_block "perl -e open '>' on $name"                  "$(bash_payload "perl -e 'my \$p=\"$target\"; open(my \$f, \">\", \$p); print \$f \"x\"'")"
  expect_block "perl -e open '>>' without parentheses on $name" "$(bash_payload "perl -e 'my \$p=\"$target\"; open my \$f, \">>\", \$p or die; print \$f \"x\"'")"
  expect_block "perl -e two-argument open '>' on $name"     "$(bash_payload "perl -we 'my \$p=\"$target\"; open(F, \">\$p\"); print F \"x\"'")"
  expect_block "ruby -e File.write on $name"                "$(bash_payload "ruby -e \"p='$target'; File.write(p,'x')\"")"
  expect_block "ruby -e File.open(p,'w') on $name"          "$(bash_payload "ruby -e \"p='$target'; File.open(p,'w') { |f| f << 'x' }\"")"
  expect_block "ruby -e File.open(p,'a') on $name"          "$(bash_payload "ruby -e \"p='$target'; File.open(p, 'a') { |f| f << 'x' }\"")"
done
for mode in a x r+ wb; do
  expect_block "python3 -c open(p,'$mode') on MEMORY.md"    "$(bash_payload "python3 -c \"p='$INDEX'; open(p,'$mode').write('x')\"")"
done
for call in createWriteStream truncateSync unlinkSync rmSync renameSync copyFileSync writeFile; do
  expect_block "node -e $call(p) on MEMORY.md"              "$(bash_payload "node -e \"const p='$INDEX'; require('fs').$call(p,'x')\"")"
done
expect_block "python3 open(os.path.join(...),'w') on MEMORY.md" "$(bash_payload "python3 -c \"import os; d='$MEMDIR'; open(os.path.join(d,'MEMORY.md'),'w').write('x')\"")"
expect_block "python3 f-string path under a named memory folder" "$(bash_payload "python3 -c \"d='$MEMDIR'; open(f'{d}/MEMORY.md','w').write('x')\"")"
expect_block "python3 Path.open('w') on MEMORY.md"          "$(bash_payload "python3 -c \"from pathlib import Path; Path('$INDEX').open('w').write('x')\"")"
expect_block "python3 -c with escaped double quotes"        "$(bash_payload "python3 -c \"p=\\\"$INDEX\\\"; open(p,\\\"w\\\").write('x')\"")"
expect_block "python3 -Ic keeps the rule"                   "$(bash_payload "python3 -Ic \"p='$INDEX'; open(p,'w')\"")"
expect_block "/usr/bin/env python3 -c keeps the rule"       "$(bash_payload "/usr/bin/env python3 -c \"p='$INDEX'; open(p,'w')\"")"
expect_block "versioned absolute python path keeps the rule" "$(bash_payload "/opt/x/bin/python3.12 -c \"p='$INDEX'; open(p,'w')\"")"
expect_block "python3 -c \$'...' keeps the rule"            "$(bash_payload "python3 -c \$'p=\\'$INDEX\\'\\nopen(p,\\'w\\')'")"
expect_block "python3 here-string keeps the rule"           "$(bash_payload "python3 <<< \"p='$INDEX'; open(p,'w')\"")"
expect_block "python3 in a command substitution keeps the rule" "$(bash_payload "out=\$(python3 -c \"p='$INDEX'; open(p,'w')\")")"
expect_block "python3 heredoc whose line carries on keeps the rule" "$(bash_payload "$(heredoc 'python3 - 2>&1' "p='$INDEX'; open(p,'w')" | sed "1s/\$/ | head/")")"
expect_block "python3 heredoc given the index as an argument" "$(bash_payload "$(heredoc "python3 - $INDEX" "import sys; open(sys.argv[1],'w').write('x')")")"
expect_block "cd <memdir> && python3 -c names bare MEMORY.md" "$(bash_payload "cd $MEMDIR && python3 -c \"p='MEMORY.md'; open(p,'w')\"")"
expect_block "lowercase memory.md in an interpreter program" "$(bash_payload "python3 -c \"p='$MEMDIR/memory.md'; open(p,'w')\"")"
# in-place edits, any suffix and any delimiter
for d in '|' '#' ',' '/' ';' '&'; do
  expect_block "sed -i '' with delimiter $d"                "$(bash_payload "sed -i '' 's${d}a${d}b${d}' $INDEX")"
  expect_block "perl -i -pe with delimiter $d"              "$(bash_payload "perl -i -pe 's${d}a${d}b${d}' $INBOX")"
done
for flag in '-i' '-i.bak' "-i'.bak'" '-i~' '-E -i ""' '--in-place' '--in-place=.bak'; do
  expect_block "sed $flag with delimiter |"                 "$(bash_payload "sed $flag 's|a|b|' $INDEX")"
done
for flag in '-pi -e' '-p -i.bak -e' '-0777 -pi -e' '-i.bak -F, -pe'; do
  expect_block "perl $flag with delimiter |"                "$(bash_payload "perl $flag 's|a|b|' $INBOX")"
done
expect_block "sed -i after the script, double-quoted script and path" "$(bash_payload "sed -e \"s|a|b|\" -i '' \"$INDEX\"")"
expect_block "cd <memdir> && sed -i with | on bare MEMORY.md" "$(bash_payload "cd $MEMDIR && sed -i '' 's|a|b|' MEMORY.md")"
expect_block "perl -i after the script"                     "$(bash_payload "perl -pe 's|a|b|' -i $INDEX")"
expect_allow "read-only perl script given an -input flag"   "$(bash_payload "perl report.pl -input $INDEX")"
expect_block "ruby -pi on MEMORY.md"                        "$(bash_payload "ruby -pi -e 'gsub(/a|b/, \"c\")' $INDEX")"

# Reads of the same shapes pass, and so does what the guard cannot parse.
expect_allow "read-only python3 heredoc, path in a variable" "$(bash_payload "$(heredoc 'python3 -' "p='$INDEX'
s=open(p).read(); print(s)")")"
expect_allow "read-only python3 -c, path in a variable"     "$(bash_payload "python3 -c \"p='$INDEX'; s=open(p).read(); print(s)\"")"
expect_allow "read-only python3 -c with an explicit 'r' mode" "$(bash_payload "python3 -c \"import sys; p='$INDEX'; sys.stdout.write(open(p,'r').read().replace('a','w'))\"")"
expect_allow "read-only node -e readFileSync"               "$(bash_payload "node -e \"const p='$INDEX'; process.stdout.write(require('fs').readFileSync(p,'utf8').replace('a','w'))\"")"
expect_allow "read-only perl -ne"                           "$(bash_payload "perl -Ilib -ne 'print if /a|b/' $INDEX")"
expect_allow "read-only perl -e open '<'"                   "$(bash_payload "perl -e 'open(my \$f, \"<\", \"$INDEX\"); print <\$f>'")"
expect_allow "read-only ruby -e File.read"                  "$(bash_payload "ruby -e \"p='$INDEX'; puts File.read(p), File.open(p,'r').read\"")"
expect_allow "read-only cat of MEMORY.md"                   "$(bash_payload "cat $INDEX | head -5")"
expect_allow "read-only grep of MEMORY.md"                  "$(bash_payload "grep -nE 'a|b' $INDEX")"
expect_allow "read-only sed -n of MEMORY.md"                "$(bash_payload "sed -n '/a/p' $INDEX")"
expect_allow "read-only sed without -i, | delimiter, piped to wc" "$(bash_payload "sed 's|a|b|' $INDEX | wc -l")"
expect_allow "read-only for the index: a program writes a topic file only" "$(bash_payload "python3 -c \"p='$MEMDIR/a.md'; open(p,'w').write('x')\"")"
expect_allow "read-only for the index: sed -i of a topic file that mentions it" "$(bash_payload "sed -i '' 's|see MEMORY.md here|b|' $MEMDIR/a.md")"
expect_allow "read-only for the index: piped to a program that names neither" "$(bash_payload "cat $INDEX | python3 -c \"import sys; open('/tmp/x','w').write(sys.stdin.read())\"")"
expect_allow "read-only for the index: a repository docs/MEMORY.md is another file" "$(bash_payload "python3 -c \"s=open('$MEMDIR/a.md').read(); open('docs/MEMORY.md','w').write(s)\"")"
expect_allow "read-only for the index: heredoc data for a script file" "$(bash_payload "$(heredoc 'python3 report.py' "$INDEX open(p,'w')")")"
expect_block "a python3 -c run by bash -c"                  "$(bash_payload "bash -c \"python3 -c 'p=\\\"$INDEX\\\"; open(p,\\\"w\\\")'\"")"
expect_block "a python3 -c inside a shell condition"        "$(bash_payload "if ! python3 -c \"p='$INDEX'; open(p,'w')\"; then echo no; fi")"
expect_block "uv run python with an unquoted heredoc marker" "$(bash_payload "$(printf "cd %s; uv run python - <<EOF\nopen('MEMORY.md','w')\nEOF" "$MEMDIR")")"
expect_block "sed -i with two -e scripts and an environment prefix" "$(bash_payload "echo a; LC_ALL=C sed -i -e 's|a|b|' -e 's#c#d#' $INDEX")"
expect_allow "read-only: node --test before a cat of MEMORY.md" "$(bash_payload "node --test tests/x.test.mjs; cat $INDEX")"
expect_allow "read-only: git log piped to sed with a | delimiter" "$(bash_payload "git -C $MEMDIR log -p -- MEMORY.md | sed -n 's|^+||p'")"
expect_allow "read-only: prose that mentions a program"     "$(bash_payload "git log --grep \"guard: python3 -c with $INDEX and open(p,'w') is blocked\"")"
expect_allow "read-only: piped to a program that prints"    "$(bash_payload "grep -c x $INDEX | python3 -c \"import sys; print(sys.stdin.read())\"")"
expect_allow "an unterminated quote is allowed (fail-open)" "$(bash_payload "python3 -c \"p='$INDEX'; open(p,'w')")"
expect_allow "a script file run by path is a documented residual (allowed)" "$(bash_payload "python3 fix.py $INDEX")"
expect_allow "a path built at run time is a documented residual (allowed)" "$(bash_payload "python3 -c \"p='$MEMDIR/MEM'+'ORY.md'; open(p,'w')\"")"
expect_block "the block names the Write tool for the topic file" "$(edit_payload "$INDEX")"
if printf '%s' "$ERR" | grep -q "Write tool" && printf '%s' "$ERR" | grep -q "inbox-add commits"; then ok "block message names the Write tool and who commits"
else fail "block message should name the Write tool and who commits" "${ERR:0:300}"; fi

# --- Review fixes: case-insensitive FS, cd-then-bare-name, >&, right boundary, ${HOME}
expect_block "Edit lowercase memory.md is blocked (APFS is case-insensitive)" "$(edit_payload "$MEMDIR/memory.md")"
expect_block "Bash >> lowercase memory.md is blocked"                          "$(bash_payload "echo x >> $MEMDIR/memory.md")"
expect_block "Bash cd <memdir> && >> bare MEMORY.md is blocked"               "$(bash_payload "cd $MEMDIR && echo x >> MEMORY.md")"
expect_block "Bash cd <memdir>; sed -i bare MEMORY.inbox.md is blocked"       "$(bash_payload "cd $MEMDIR; sed -i '' 's/a/b/' MEMORY.inbox.md")"
expect_block "Bash cd <memdir> then multiline write is blocked"               "$(bash_payload "$(printf 'cd %s\nprintf x > MEMORY.md' "$MEMDIR")")"
expect_allow "Bash cd <memdir> && cat bare MEMORY.md is allowed"              "$(bash_payload "cd $MEMDIR && cat MEMORY.md")"
expect_allow "Bash cd <memdir> && git status is allowed"                      "$(bash_payload "cd $MEMDIR && git status --short && git log -1 -- MEMORY.md")"
expect_block "Bash >& MEMORY.md is blocked"                                   "$(bash_payload "cmd >& $INDEX")"
expect_allow "Bash write to MEMORY.md.bak is allowed (right boundary)"        "$(bash_payload "echo x >> $INDEX.bak")"
expect_allow "Bash write to MEMORY.md-notes is allowed (right boundary)"      "$(bash_payload "echo x >> ${INDEX}-notes")"
expect_allow "Bash perl -Mstrict reading MEMORY.md is allowed"                "$(bash_payload "perl -Mstrict -ne 'print' $INDEX")"
expect_block "Edit \${HOME}-form path is blocked"                             "$(edit_payload '${HOME}/.claude/projects/-Users-someone-project/memory/MEMORY.md')"
expect_block "Bash \${HOME}-form redirect is blocked"                         "$(bash_payload 'echo x >> ${HOME}/.claude/projects/-Users-someone-project/memory/MEMORY.md')"
# Documented residuals stay allowed on purpose; the header names them (R14).
expect_allow "Bash rsync onto MEMORY.md is a documented residual (allowed)"   "$(bash_payload "rsync new.md $INDEX")"
expect_allow "Bash git restore in the memory repo is a documented residual (allowed)" "$(bash_payload "git -C $MEMDIR restore -- MEMORY.md")"
for phrase in "rsync" "ln -f" "git checkout|restore" "shell variable" "interpreter" "built at run time" "script file run by path" "MCP" "NotebookEdit" "No user-level guard" "predates this hook"; do
  if grep -qF "$phrase" "$HOOK"; then ok "header documents residual: $phrase"; else fail "header should document residual: $phrase"; fi
done

# --- Fail-open on anything the guard cannot parse (R4, R14)
ERR="$(printf 'not json' | HOME="$FAKE_HOME" bash "$HOOK" 2>&1 >/dev/null)"; RC=$?
if [ "$RC" -eq 0 ]; then ok "malformed payload is allowed (fail-open)"; else fail "malformed payload must not block" "rc=$RC"; fi
ERR="$(printf '' | HOME="$FAKE_HOME" bash "$HOOK" 2>&1 >/dev/null)"; RC=$?
if [ "$RC" -eq 0 ]; then ok "empty payload is allowed (fail-open)"; else fail "empty payload must not block" "rc=$RC"; fi
expect_allow "Bash write through a shell variable is not classified (documented residual)" \
  "$(bash_payload "F=$INDEX; echo x >> \$F")"

# --- No environment-controlled switch (R2, R14): setting any *MEMORY* env var changes nothing
ERR="$(printf '%s' "$(edit_payload "$INDEX")" | HOME="$FAKE_HOME" CLAUDE_PROJECT_DIR="$PROJ" ORBIT_MEMORY_INDEX_EDIT=1 MEMORY_GUARD_SKIP=1 bash "$HOOK" 2>&1 >/dev/null)"; RC=$?
if [ "$RC" -eq 2 ]; then ok "no environment variable lifts the block"; else fail "an env var lifted the block" "rc=$RC"; fi
if ! grep -qE '\$\{?(ORBIT|MEMORY|SKIP|ALLOW|BYPASS)[A-Z_]*' "$HOOK"; then ok "guard source reads no bypass-style environment variables"
else fail "guard source references a bypass-style env var" "$(grep -nE '\$\{?(ORBIT|MEMORY|SKIP|ALLOW|BYPASS)[A-Z_]*' "$HOOK" | head -3)"; fi
ENV_NAMES="$(grep -oE '\$\{?[A-Z_][A-Z0-9_]*' "$HOOK" | sed -E 's/^\$\{?//' | sort -u | tr '\n' ' ')"
if [ "$ENV_NAMES" = "CLAUDE_PLUGIN_ROOT CLAUDE_PROJECT_DIR HOME PWD " ]; then ok "guard source expands only HOME, CLAUDE_PROJECT_DIR, CLAUDE_PLUGIN_ROOT and PWD"
else fail "guard source expands unexpected environment names" "found: $ENV_NAMES"; fi

# --- The block message is emitted exactly once and says what to do
run "$(edit_payload "$INDEX")"
N="$(printf '%s\n' "$ERR" | grep -c "BLOCKED")"
if [ "$N" -eq 1 ] && printf '%s' "$ERR" | grep -q "topic file" && printf '%s' "$ERR" | grep -q "git -C"; then
  ok "block message is emitted once and names topic file, inbox CLI and the memory-repo commit"
else fail "block message shape" "blocked-lines=$N err=${ERR:0:200}"; fi

echo
echo "memory-index-guard: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
