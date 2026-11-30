# Programs (retired)

[Documentation index](README.md)

The multi-stage, multi-lane Program subsystem (`chain/program*.mjs`, `chain/dry-program.mjs`, `chain/briefs/PROGRAM.md`, `ops/program*.mjs`, and `orbit chain program`) was retired in favor of `orbit drain <EN-id>` ([DRAIN.md](DRAIN.md), [decision](research/drain-vs-program.md#decision)).

- Standalone single-plan batch runs (`orbit chain start|ready|run|plan-check`) remain available ([BATCH.md](BATCH.md)).
- Historical task `origin.program` fields remain readable in `backlog/` and `backlog/archive/`, and historical `batches/2026-*/PROGRAM.md` records remain frozen history.
- Legacy `chain.programGrant`, `chain.briefs.program`, and `chain.programModel` keys in `.orbit/config.json` remain accepted by `plugin/lib/config.mjs` as backward-compatible no-ops so existing adopter repositories do not break on `orbit update`.
