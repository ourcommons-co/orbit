#!/usr/bin/env bash
# shellcheck disable=SC2088,SC2209  # "~/..." forms are matched as literal text; the write verbs are words, not commands
# memory-index-guard.sh: Claude Code PreToolUse hook (Edit|Write|MultiEdit, Bash), the Orbit plugin.
# Spec: tests/hooks/memory-index-guard.test.sh; the memory loop: docs/MEMORY.md.
#
# The Claude auto-memory INDEX (~/.claude/projects/<slug>/memory/MEMORY.md)
# and its INBOX (MEMORY.inbox.md) are read-only to agents, in a repository that has adopted Orbit.
#
# Why: MEMORY.md is a pointer index under a hard 200-line / 25 KB loader cap, curated only by
# /memory-consolidate, which writes MEMORY.proposed.md for the operator to review and swap in from a
# terminal. Nothing gated the write itself, so every session kept appending rows and the index was
# back at the cap within days. This hook is the gate.
#
# What happens instead of a direct write (the message below says so):
#   1. write/update the topic file                     (allowed, unchanged)
#   2. orbit memory inbox-add ...                      (validated, locked upsert
#                                                        into MEMORY.inbox.md)
#   3. inbox-add commits both in the memory repo
# Inbox rows reach MEMORY.md only through the consolidation proposal.
#
# Boundary (documented, tested): built-in Edit/Write/MultiEdit and the Bash
# write forms enumerated below are covered, including a bare "MEMORY.md" after a
# `cd` into a memory directory, and matching is case-insensitive (APFS is).
# A single cat redirect of a quoted heredoc to a non-index/inbox path writes
# literal text: its body is not scanned as commands. Other forms keep matching.
# An interpreter program (python, node, perl or ruby, given by -c/-e/--eval, a
# heredoc or a here-string) that names the index or the inbox and contains a
# write is blocked, wherever the path sits in the program or its arguments.
# That includes a program that only reads the index and writes another file:
# accepted, since the Write tool writes a topic file. In-place edits by sed,
# perl and ruby are blocked with any suffix and any script delimiter.
# Residual bypasses, accepted and NOT covered: a path hidden in a shell variable
# or command substitution, a path built at run time inside a program, a
# script file run by path (python3 fix.py), a program piped to an interpreter, an
# interpreter or a write the program scan does not list, sed's w command,
# rsync / ln -f / git checkout|restore into the memory repo, MCP filesystem
# tools, sessions launched from a checkout that predates this hook. NotebookEdit
# cannot edit Markdown, so it needs no rule. No user-level guard is added.
# Anything this guard cannot parse is ALLOWED (fail-open). There is
# deliberately NO environment-variable escape: the only environment names this
# file expands are HOME, PWD, CLAUDE_PROJECT_DIR and CLAUDE_PLUGIN_ROOT, all for path resolution.
# The operator's swap step runs in a human terminal, not through a tool call, so it
# never meets this hook. This is workflow enforcement, not a security boundary.

input=$(cat 2>/dev/null || true)
command -v jq >/dev/null 2>&1 || exit 0
tool_name=$(printf '%s' "$input" | jq -r '.tool_name // empty' 2>/dev/null) || exit 0
[ -n "$tool_name" ] || exit 0

# macOS APFS is case-insensitive: memory.md IS MEMORY.md. Match accordingly.
shopt -s nocasematch

root="$(git -C "${CLAUDE_PROJECT_DIR:-$PWD}" rev-parse --show-toplevel 2>/dev/null || printf %s "${CLAUDE_PROJECT_DIR:-$PWD}")"
# Only in a repository that has adopted Orbit.
[ -f "$root/.orbit/config.json" ] || exit 0
plugin="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"

# Any Claude Code auto-memory directory, and its index or inbox, absolute or
# ~/$HOME-prefixed.
memdir_re='\.claude/projects/[^/[:space:]"'"'"']+/memory'
prot_tail="${memdir_re}"'/MEMORY(\.inbox)?\.md'

# --- lexical + canonical normalisation for a single path -------------------
normalize_path() {
  local p="$1"
  case "$p" in
    '~') p="$HOME" ;;
    '~/'*) p="$HOME/${p#\~/}" ;;
    '$HOME/'*) p="$HOME/${p#\$HOME/}" ;;
    '${HOME}/'*) p="$HOME/${p#\$\{HOME\}/}" ;;
  esac
  local cwd
  cwd=$(printf '%s' "$input" | jq -r 'if (.cwd | type) == "string" then .cwd else empty end') || return 1
  [ -n "$cwd" ] || cwd="$PWD"
  case "$p" in /*) ;; *) p="$cwd/$p" ;; esac
  node --input-type=module - "$plugin/lib/installed.mjs" "$p" <<'JS'
import { pathToFileURL } from 'node:url';
const { resolvePath } = await import(pathToFileURL(process.argv[2]));
process.stdout.write(resolvePath(process.argv[3]));
JS
}

# Called in a command substitution: case sensitivity here must not change the
# path matcher's APFS rule. Recognise only static paths and a complete heredoc;
# never evaluate shell text, expansions, or commands following its terminator.
literal_heredoc_target() {
  shopt -u nocasematch
  local header="${1%%$'\n'*}" rest="${1#*$'\n'}" target marker body
  [ "$header" != "$1" ] || return 1
  local path_re="([[:alnum:]_./~-]+|'[[:alnum:]_./~ -]+'|\"[[:alnum:]_./~ -]+\")"
  local marker_re="<<[[:blank:]]*('[[:alnum:]_]+'|\"[[:alnum:]_]+\")"
  local before="^[[:blank:]]*cat[[:blank:]]+>>?[[:blank:]]*${path_re}[[:blank:]]+${marker_re}[[:blank:]]*$"
  local after="^[[:blank:]]*cat[[:blank:]]+${marker_re}[[:blank:]]+>>?[[:blank:]]*${path_re}[[:blank:]]*$"
  [[ "$header" =~ $before || "$header" =~ $after ]] || return 1
  target="${header#*>}"; target="${target#>}"; target="${target%%<<*}"
  marker="${header#*<<}"; marker="${marker%%>*}"
  read -r target <<< "$target"
  read -r marker <<< "$marker"
  marker="${marker:1:${#marker}-2}"
  [ "${rest##*$'\n'}" = "$marker" ] || return 1
  if [ "$rest" != "$marker" ]; then
    body="${rest%$'\n'*}"
    # An earlier exact terminator would make the remaining text executable.
    [[ $'\n'"$body"$'\n' != *$'\n'"$marker"$'\n'* ]] || return 1
  fi
  case "$target" in
    \"*\"|\'*\') target="${target:1:${#target}-2}" ;;
  esac
  printf '%s' "$target"
}

# Succeeds when the command runs an interpreter program that names the index or
# inbox and writes, or an in-place edit of either. Never evaluates shell text:
# it splits the words after each interpreter or sed name, wherever the name sits.
# The command arrives on fd 3, since one argument is size-limited. Any failure
# here (no node, a command it cannot split) is "no match": fail-open.
program_writes_target() {
  node --input-type=module - 3<<< "$1" 2>/dev/null <<'JS'
import { readFileSync } from 'node:fs';
const cmd = readFileSync(3, 'utf8');
const full = String.raw`\.claude/projects/[^/\s"']+/+memory/+MEMORY(?:\.inbox)?\.md`;
// In a program: the full path, or the bare name (the command has already named a memory directory),
// also after an interpolated folder: f'{d}/…', "$d/…".
const named = new RegExp(`(?:${full}|(?:^|[\\s"'\`=(,:])(?:(?:\\.|[$#]?\\{[^{}]*\\}|\\$\\w+)?/)?MEMORY(?:\\.inbox)?\\.md)(?![\\w-]|\\.\\w)`, 'i');
// In an in-place edit: a whole word that is the path, so a sed script that mentions the name is not it.
const target = new RegExp(`^(?:.*${full}|(?:\\./)?MEMORY(?:\\.inbox)?\\.md)$`, 'is');

// One simple command's words, quotes removed. Stops at an unquoted separator; an unterminated quote
// drops that part. Returns the heredoc body or here-string on its stdin, when there is one.
function simpleCommand(i) {
  const words = [], markers = [];
  let word = null, skip = false, here = null, stdin = null;
  const end = () => {
    if (word === null) return;
    if (here === '<<') markers.push(word);
    else if (here === '<<<') stdin = word;
    else if (!skip) words.push(word);
    word = null; skip = false; here = null;
  };
  for (; i < cmd.length; i++) {
    const c = cmd[i];
    if (c === '\\') {
      i++;
      if (cmd[i] !== '\n') word = (word ?? '') + (cmd[i] ?? '');
    } else if (c === "'") {
      const ansi = word?.endsWith('$');
      let j = i + 1, text = '';
      for (; j < cmd.length && cmd[j] !== "'"; j++) {
        if (ansi && cmd[j] === '\\') { j++; text += cmd[j] === 'n' ? '\n' : cmd[j] ?? ''; } else text += cmd[j];
      }
      if (j >= cmd.length) break;
      word = (ansi ? word.slice(0, -1) : word ?? '') + text;
      i = j;
    } else if (c === '"') {
      let j = i + 1, text = '';
      for (; j < cmd.length && cmd[j] !== '"'; j++) {
        if (cmd[j] === '\\' && /["\\$`\n]/.test(cmd[j + 1] ?? '')) { j++; if (cmd[j] !== '\n') text += cmd[j]; } else text += cmd[j];
      }
      if (j >= cmd.length) break;
      word = (word ?? '') + text;
      i = j;
    } else if (c === ' ' || c === '\t') end();
    else if (c === '#' && word === null) { while (i < cmd.length && cmd[i] !== '\n') i++; break; }
    else if (c === '<' || c === '>' || (c === '&' && cmd[i + 1] === '>')) {
      if (word !== null && /^\d+$/.test(word)) word = null; // a file descriptor number
      end();
      const op = /^(?:<<<|<<-?|<>|<&|<|&>>?|>>|>\||>&|>)/.exec(cmd.slice(i, i + 3))[0];
      if (op.startsWith('<<')) here = op === '<<<' ? '<<<' : '<<'; else skip = true;
      i += op.length - 1;
    } else if (/[\n;&|()`]/.test(c)) break;
    else word = (word ?? '') + c;
  }
  end();
  if (markers.length) {
    const lines = cmd.slice(cmd.indexOf('\n', i) + 1).split('\n');
    const last = lines.findIndex((line) => line.replace(/^\t+/, '') === markers.at(-1));
    stdin = cmd.indexOf('\n', i) < 0 ? null : lines.slice(0, last < 0 ? lines.length : last).join('\n');
  }
  return { words, stdin };
}

const LANGS = {
  python: { code: /^-[bBdEiIOPqsSuvx]*c/, value: /^-[WX]$/, stop: /^-m/ },
  node: { code: /^(?:-e|-p|-pe|--eval|--print)(?:=|$)/, value: /^(?:-r|-C|--require|--import|--loader|--experimental-loader|--conditions)$/ },
  perl: { code: /^-[0-9acfglnpsStTuUvVwWX]*e/i, value: /^-I$/, inplace: /^-[0-9acfglnpsStTuUvVwWX]*i/ },
  ruby: { code: /^-[0-9aclnpsSvwWy]*e/, value: /^-[rICE]$/, inplace: /^-[0-9aclnpsSvwWy]*i/ },
  sed: { inplace: /^(?:-[nErsuz]*[iI]|--in)/ },
};

// An in-place flag. sed reads flags anywhere; perl and ruby only before the first file or script.
function editsInPlace(lang, words) {
  if (!lang.code) return words.some((w) => lang.inplace.test(w));
  for (let i = 0; i < words.length && words[i].startsWith('-'); i++) {
    if (lang.inplace.test(words[i])) return true;
    if (lang.value.test(words[i]) || (lang.code.test(words[i]) && /e$/i.test(words[i]))) i++;
  }
  return false;
}

// The program text (and the arguments after it), or null: a script file, a module, nothing on stdin.
function programText(lang, { words, stdin }) {
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (lang.code.test(w)) return words.slice(i).join('\n');
    if (lang.stop?.test(w)) return null;
    if (lang.value.test(w)) { i++; continue; }
    if (w === '-' || w === '/dev/stdin') return stdin === null ? null : [...words.slice(i), stdin].join('\n');
    if (!w.startsWith('-')) return null;
  }
  return stdin;
}

// The arguments of a call, split at its own commas; without parentheses (perl, ruby) up to the statement's end.
function callArgs(text, i, bare) {
  const args = [''];
  let depth = 0;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
      args[args.length - 1] += text.slice(i, j + 1);
      i = j;
    } else if (depth === 0 && (bare ? /[;\n]/.test(c) : c === ')')) break;
    else if (depth === 0 && c === ',') args.push('');
    else {
      if (/[([{]/.test(c)) depth++; else if (/[)\]}]/.test(c)) depth--;
      args[args.length - 1] += c;
    }
  }
  return args.map((a) => a.trim());
}

const WRITES = [
  /\bwrite_(?:text|bytes)\b/, /\bO_(?:WRONLY|RDWR|CREAT|TRUNC|APPEND)\b/,
  /\b(?:writeFile|appendFile|truncate|unlink|rm|rename|copyFile)(?:Sync)?\s*\(/, /\bcreateWriteStream\b/,
  /\bos\.(?:rename|replace|remove|unlink|truncate)\b/, /\bshutil\.(?:copy\w*|move)\b/, /\binplace\s*=/,
  /\b(?:File|IO)\.(?:bin)?write\b/, /\bFile\.(?:delete|unlink|rename|truncate)\b/, /\bFileUtils\.\w+/, /\bPathname\b[^\n;]*\.(?:bin)?write\b/,
];
const PERL_WRITES = /\b(?:unlink|rename|truncate)\b\s*[$("'\w]/;
const MODE = /^(?:mode\s*[=:]\s*|flags?\s*:\s*|:mode\s*=>\s*)?["'](?=[^"':]*[wax+])[rwaxbts+]+(?::[^"']*)?["'](?=\s|$)/;
const PERL_MODE = /^(?:["']|qq?\W)\s*\+?[>]|^(?:["']|qq?\W)\s*\+</;
function writes(name, text) {
  if (WRITES.some((re) => re.test(text)) || (name === 'perl' && PERL_WRITES.test(text))) return true;
  for (const m of text.matchAll(/(?:\bopen(?:Sync)?|\bFile\.new|\bIO::File->new)\b[ \t]*(\(?)/g)) {
    if (!m[1] && name !== 'perl' && name !== 'ruby') continue;
    const args = callArgs(text, m.index + m[0].length, !m[1]);
    if (args.some((a) => MODE.test(a) || (name === 'perl' && PERL_MODE.test(a)))) return true;
  }
  return false;
}

for (const m of cmd.matchAll(/(?:^|[\s;&|()"'`{=!/])((python|pypy|node|perl|ruby|g?sed)(?:js)?[\d.]*)(?=[\s<"'])["']?/gi)) {
  const name = { pypy: 'python', gsed: 'sed' }[m[2].toLowerCase()] ?? m[2].toLowerCase();
  const lang = LANGS[name];
  const command = simpleCommand(m.index + m[0].length);
  if (lang.inplace && editsInPlace(lang, command.words) && command.words.some((w) => target.test(w))) process.exit(0);
  const text = lang.code ? programText(lang, command) : null;
  if (text === null || !named.test(text)) continue;
  // Run by another shell (bash -c "python3 -c '…'"), the program still carries that shell's escapes.
  if (writes(name, text) || writes(name, text.replace(/\\(["'\\$`])/g, '$1'))) process.exit(0);
}
process.exit(1);
JS
}

block() {
  local memdir="$1" what="$2"
  {
    echo "BLOCKED: $what is curated memory and is read-only to agents. Do not retry this edit."
    echo "Instead:"
    echo "  1. Write or update the topic file in $memdir/ with the Write tool (frontmatter: name, description, metadata.type). A program that names the index or inbox and writes any file is blocked."
    echo "  2. node \"$plugin/scripts/memory-inbox-add.mjs\" --section <Feedback|Procedural|Reference|Episodic|Project> --file <topic.md> --name \"<short name>\" --hook \"<when to open it, max 80 chars; no dates, PRs, SHAs, status words>\""
    echo "  3. inbox-add commits the topic and its row in the memory repository. Only if it warns that the commit failed, run the git -C command it prints."
    echo "Rows reach MEMORY.md only through /memory-consolidate (a proposal the operator swaps in)."
    echo "A repo-wide rule belongs in the repository's own rules (CLAUDE.md, AGENTS.md or a path-scoped .claude/rules/*.md), not in memory."
  } >&2
  exit 2
}

case "$tool_name" in
  Edit|Write|MultiEdit)
    p=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty' 2>/dev/null) || exit 0
    [ -n "$p" ] || exit 0
    np="$(normalize_path "$p")" || { echo "BLOCKED: cannot resolve edit path" >&2; exit 2; }
    if [[ "$np" =~ (^|/)${prot_tail}$ ]]; then
      block "${np%/*}" "${np##*/}"
    fi
    exit 0
    ;;
  Bash)
    cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null) || exit 0
    [ -n "$cmd" ] || exit 0
    # Cheap pre-filter: the command must name an auto-memory directory at all.
    [[ "$cmd" =~ ${memdir_re} ]] || exit 0
    if p="$(literal_heredoc_target "$cmd")" && np="$(normalize_path "$p")"; then
      # A memory directory can itself be a symlink outside the protected tree.
      [[ "$p" =~ (^|/)${prot_tail}$ || "$np" =~ (^|/)${prot_tail}$ ]] || exit 0
    fi
    nl=$'\n'
    q='["'"'"']?'
    seg="[^|;&${nl}]*"
    # Right boundary so MEMORY.md.bak / MEMORY.md-notes are not the index.
    tb="([[:space:]\"'|;&)]|$)"
    # Target: the full index/inbox path, or the bare filename (the command has
    # already named a memory directory, e.g. after `cd <memdir> &&`).
    tgt="((~|\\\$HOME|\\\$\\{HOME\\}|[^[:space:]\"'|;&<>]*)/${prot_tail}|(^|[[:space:]\"'=])MEMORY(\\.inbox)?\\.md)${tb}"
    lead="(^|[[:space:];&|(])"
    tail_end="[[:space:]]*($|[[:space:];&|)])"
    # -i must end the flag cluster (perl -Mstrict is not perl -i).
    iflag="-[a-zA-Z]*i([[:space:].=]|$)"
    matched=""
    if   [[ "$cmd" =~ \>[\>\|\&]?[[:space:]]*${q}${tgt} ]]; then matched=redirect
    elif [[ "$cmd" =~ ${lead}tee[[:space:]]${seg}${tgt} ]]; then matched=tee
    elif [[ "$cmd" =~ ${lead}sed[[:space:]]+(${iflag}|--in-place)${seg}${tgt} ]]; then matched=sed-i
    elif [[ "$cmd" =~ ${lead}perl[[:space:]]+${iflag}${seg}${tgt} ]]; then matched=perl-i
    elif [[ "$cmd" =~ ${lead}(mv|cp|install)[[:space:]]${seg}[[:space:]]${q}${tgt}${q}${tail_end} ]]; then matched=copy-onto
    elif [[ "$cmd" =~ ${lead}(rm|truncate|touch)[[:space:]]${seg}${tgt} ]]; then matched=remove
    elif [[ "$cmd" =~ of=${q}${tgt} ]]; then matched=dd
    elif [[ "$cmd" =~ open\([[:space:]]*${q}${tgt}${q}[[:space:]]*,[[:space:]]*(mode[[:space:]]*=[[:space:]]*)?${q}[wax] ]]; then matched=python-open
    elif node_re="(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|truncateSync|truncate|unlinkSync|unlink|rmSync|renameSync|rename|copyFileSync|copyFile)\\([[:space:]]*${q}[^)]*${tgt}" && [[ "$cmd" =~ $node_re ]]; then matched=node-fs
    elif program_writes_target "$cmd"; then matched=program
    fi
    [ -n "$matched" ] || exit 0
    hit="$(printf '%s' "$cmd" | grep -oiE "[^[:space:]\"'|;&<>]*/${prot_tail}" | head -1)"
    if [ -n "$hit" ]; then
      hitdir="${hit%/*}"
    else
      hitdir="$(printf '%s' "$cmd" | grep -oiE "[^[:space:]\"'|;&<>]*${memdir_re}" | head -1)"
      hit="$(printf '%s' "$cmd" | grep -oiE "MEMORY(\.inbox)?\.md" | head -1)"
    fi
    case "$hitdir" in
      '~') hitdir="$HOME" ;;
      '~/'*) hitdir="$HOME/${hitdir#\~/}" ;;
      '$HOME/'*) hitdir="$HOME/${hitdir#\$HOME/}" ;;
      '${HOME}/'*) hitdir="$HOME/${hitdir#\$\{HOME\}/}" ;;
    esac
    [ -n "$hitdir" ] || hitdir='~/.claude/projects/<slug>/memory'
    block "$hitdir" "${hit##*/}"
    ;;
esac
exit 0
