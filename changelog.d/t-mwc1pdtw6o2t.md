- After the next `orbit update`, `orbit yolo on`, `orbit yolo off` and `orbit yolo status` (the Ops menu's YOLO row)
  read past a `.orbit/config.json` key this Orbit does not know, naming it once on stderr, instead of refusing the
  config as invalid; a malformed known key still refuses. There is nothing to opt out of.
