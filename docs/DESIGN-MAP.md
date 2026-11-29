# Design map & project map (retired)

[Documentation index](README.md)

Both the generic design-map PR ceremony (`PR-5a`) and the `project-map` / `design-map` retrieval engine (`PR-5b`, `ops/design_map*.mjs`) have been retired.

Experiment 2 evaluated `project-map` top-8 retrieval against a plain `Read`/`Grep`/`Glob` baseline across 30 frozen Orbit questions (15 pre-index historical + 15 current):
- Overall accuracy: `29/30` (`96.7%`) vs `28/30` (`93.3%`) baseline (`+3.3 pp`, below the `>= +10.0 pp` ship bar)
- Standalone top-8 retrieval hit rate: `5/30` (`16.7%`)
- Current-code split: `14/15` (`93.3%`) vs `15/15` (`100%`) baseline (`-6.7 pp` stale-data regression)
- Latency overhead: `+39.5%` slower on average (`24.4s` vs `17.5s`)

Legacy `designMap` and `projectMap` keys in `.orbit/config.json` remain accepted by `plugin/lib/config.mjs` as backward-compatible no-ops so existing adopter repositories do not break on `orbit update`.
