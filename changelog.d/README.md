# Changelog fragments

A pull request with an adopter-visible change adds `changelog.d/<task-id>.md` here instead of editing `CHANGELOG.md`:
one file, lowercase name, one bullet, with continuation lines indented. Say what the next `orbit update` changes and
how to opt out.

```markdown
- After the next `orbit update`, `orbit example` prints the widget count. There is no opt-out for this read-only
  command.
```

`orbit changelog compile` folds every fragment into `[Unreleased]` and deletes it; the change it leaves lands through a
pull request like any other. CI (`orbit changelog check`) fails a pull request that changes `[Unreleased]` any other
way, or adds a malformed fragment. This README keeps the folder, and so that check, after a compile empties it.
