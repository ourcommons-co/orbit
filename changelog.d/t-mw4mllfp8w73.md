- After the next `orbit update`, `orbit land --shadow` is available: it records, in `.orbit/land/`, the batch a
  single-writer lander would land from pull requests labelled `ready-to-land`, and lands nothing. Nothing runs it for
  you and nothing about merging changes; while it runs, its only write to origin is its lease ref
  `refs/orbit/land-lease`. There is nothing to opt out of.
