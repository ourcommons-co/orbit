- After the next `orbit update`, a Claude seedling's Edit and Write have a second barrier beside the edit guard: its
  settings pin `disableAllHooks: false` over a project's or user's `true`, the guard refuses on a timeout as well as a
  failed run, and `Edit(...)` deny rules for the sandbox's denied write paths hold with hooks off. The edit tools now
  write only files directly in the ideas folder (and the backlog folder): a note in a folder beneath it is refused,
  so write it in the folder itself or from the shell. Correction: the earlier entry said Edit and Write added no new
  place to write; with hooks off, or through a folder the shell swapped for a link, they could write outside the ideas
  folder. One residual remains, the note swapped for a link between Claude Code's own symlink check and its write
  (docs/research/seedling-sandbox.md). Nothing to opt out of. docs/OPS-MENU.md, "The sandbox".
