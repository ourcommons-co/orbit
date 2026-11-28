- After the next `orbit update`, every adopted project whose `.orbit/config.json` names `diagrams` gets the daily
  model-free diagram check scheduled (launchd or cron) and a first check run, so its Ops DIAGRAMS row shows a badge
  without `orbit diagrams schedule daily`. To opt out, run `orbit diagrams schedule off` in that project: later
  updates leave it off.
