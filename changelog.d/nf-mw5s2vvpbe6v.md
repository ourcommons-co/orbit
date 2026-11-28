- After the next `orbit update`, a project whose `.orbit/config.json` names `diagrams` (a check/render command and its
  diagrams' rules files, docs/DIAGRAMS.md) gets `orbit diagrams` and an Ops MAINTAIN row, DIAGRAMS, with each
  diagram's last model-free check (fresh, stale or could not be checked); Enter opens one in the browser.
  `orbit diagrams schedule daily` adds a daily check. A project without the key sees no change; to opt out, leave it
  unset or run `orbit diagrams schedule off`.
