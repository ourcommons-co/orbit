- After the next `orbit update`, each headless run has an inbox, `inbox.jsonl` in its run folder. `orbit drain` appends a
  notice when main moves under a live task's files and when its pull request's CI finishes; a Claude worker gets unread
  notices at its next turn boundary through a new plugin hook, a Codex worker's brief asks it to run `orbit inbox read`,
  and Mirror gets none. Workers send help and confidence with `orbit inbox send`. A notice is never an approval. The hook
  does nothing outside a dispatched run, and there is nothing to opt out of.
