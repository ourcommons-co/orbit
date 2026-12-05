- After the next `orbit update`, `orbit dispatch --headless --provider auto` and `orbit drain --provider auto` run the
  Codex fixed configuration when the Router chooses Mirror (`beam-low`) and Mirror's build drifted from the
  activation's, cannot be observed, or its `--version` does not answer, instead of refusing the whole dispatch; the
  reason ends "Running fixed". A pinned `--provider mirror` still refuses. To keep the old behaviour, name the
  provider (`--provider codex|mirror`) or set `router.mode` to `fixed`.
