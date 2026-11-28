- After the next `orbit update`, `orbit design-map check-pr` names a `## Design map` record pasted inside a code fence
  as fenced, by line, instead of reporting no verdicts, and gains `--pr <number> --format-only`, which lints the pull
  request's current body through `gh api`. Orbit's own required check uses it, so a corrected record takes a re-run of
  the same run (`gh run rerun <run id>`) and no new commit. The brief's example now says to paste the record unfenced.
  There is nothing to opt out of.
