- After the next `orbit update`, `task` and `orbit dispatch` write the task kind's pack to `.orbit/pack.md` in its
  worktree. The plugin's new hook re-injects its pinned rules at every Claude session start and, through a new PreCompact
  checkpoint, `.orbit/checkpoint.md`, after compaction; a Codex brief and the managed block in `~/.codex/AGENTS.md` ask
  for a re-read before every push; a Mirror turn starts with the pack. Each launch records its `pack_delivery`. The
  brief keeps its prose. To opt out of it in one worktree, delete `.orbit/pack.md`: the hook does nothing without it.
