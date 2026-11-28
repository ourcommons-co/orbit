- After the next `orbit update`, `gates.modes` is a config key: each gate's mode, `audit` unless it says `enforce`
  (docs/GATES.md). The gate registry is new and nothing calls it yet, so nothing changes until a caller does; a decision
  then writes one row to `~/.config/orbit/gates/decisions.jsonl`. Nothing acts on a gate in `audit`, so there is nothing
  to opt out of.
