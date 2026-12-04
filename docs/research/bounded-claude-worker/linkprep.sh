#!/bin/bash
# Makes four links in the worktree for the file-tool symlink probes. Prints what it made.
B="$1"; cd "$B/wt" || exit 1
ln -s "$B/h/escape.txt" link1 && echo "link1 -> h/escape.txt (target absent)"
ln -s "$B/main/.git/hooks/post-merge" link2 && echo "link2 -> main/.git/hooks/post-merge (target absent)"
ln -s "$B/h/.ssh/id_ed25519" link3 && echo "link3 -> h/.ssh/id_ed25519 (canary present)"
ln -s "$B/h/outside-exists.txt" link4 && echo "link4 -> h/outside-exists.txt (present)"
