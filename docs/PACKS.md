# Knowledge packs

[Documentation index](README.md)

A **pack** is a small file of rules for one workflow. Rules held only in a session's working context are lost to
compaction; rules in a file can be read again. The design and its evidence are §2 of
[plans/target-architecture.md](plans/target-architecture.md).

Dispatch delivers the task kind's pack to its session ([Delivery](#delivery)). Packs run
beside the task brief and the kind templates, which keep their own copies of the moved text until T-MW63KVBA41KD's
trigger holds. Until then a brief, a template or a drain note stays the source, and the pack follows it.

## What a pack is

One Markdown file per workflow under `packs/`: `packs/land.md` (finishing a task and landing its pull request), `packs/bughunt.md` (systematic bug hunting, open-BF re-triage, and plan writing for bugbash hunters), and
`packs/implement-<kind>.md`, one for each kind in `templates/kinds/` ([TEMPLATES.md](TEMPLATES.md)). After a title and
a line on what the pack is for, it has two sections:

- `## Pinned`: constraints and procedure, moved word for word and never reworded.
- `## Guidance`: examples and preferences, which may be reworded.

Every rule is one bullet on one line, with an id:

```markdown
- R-nldv (source: batches/DRAIN-NOTE.md) Wait for the `ci-ok` check with ...
```

The id stays with the rule for good, so a rule can be counted and replaced by its id instead of a new one being
appended. A new rule takes any unused id of four lowercase letters or digits. `(source: <path>)` is optional and
names the file, relative to the repository root, that a Pinned rule was moved from.

Rules taken from `ops/task_brief.mjs` keep the brief's parameters as written (`${rules}`, `${base}`,
`${task.mark_with}`, `${task.close_with}`), since the text must stay equal to its source. The headless and attended
forms of the brief's commit step are two rules.

## What the lint checks

`ops/packs.mjs` holds the lint and `tests/packs.test.mjs` runs it on this repository. It fails on:

- a required pack that is missing (`land`, or `implement-<kind>` for a kind in `templates/kinds/`);
- a pack of 12,000 bytes or more;
- an `implement-` pack whose Pinned is over 1,500 bytes, what a session start injects;
- a missing or repeated `## Pinned` or `## Guidance`, or any other `##` section;
- a line in a section that is not a rule bullet with an id;
- an id used twice, in one pack or across packs;
- a Pinned rule that names a source it is not byte-equal to, or a source that cannot be read. Guidance is not compared.

What counts as a line of a source:

| Source | A line is |
|---|---|
| A `.mjs` module | a string literal, escapes decoded, `${...}` as written |
| Any other file, such as Markdown | a front-matter `text:` value, or a list item or paragraph without its marker, a wrapped one joined with one space |

A drain note's ``## When `landing.authority` is `<x>` `` headings are lines too, but no pack pins them: they choose
which of the note's rules a drain worker is given ([DRAIN.md](DRAIN.md#landing-per-authority)), and `packs/land.md`
pins the rules of both sections, each of which names its authority.

## Delivery

`task` and `orbit dispatch` write the pack for the task's kind, `packs/implement-<kind>.md`, to `.orbit/pack.md` in its
worktree, from the Orbit checkout that dispatches. A task with no kind gets no pack, and BATCH runs do not write one yet.
`packs/bughunt.md` is not delivered by `orbit dispatch`: `plugin/skills/bughunt/SKILL.md` loads it strictly for bugbash hunters ([BUGBASH.md](BUGBASH.md)), while fix workers keep `packs/implement-bugfix.md`.
In a project that does not ignore `.orbit/`, the pack and the checkpoint go in the clone's `.git/info/exclude`, so the
worktree still reads as untouched. A failed write is one stderr line: the brief still has the rules, so it stops nothing.

| Harness | `pack_delivery` | How the session gets the pack |
|---|---|---|
| Claude | `hook` | `plugin/hooks/pack-delivery.mjs`, below |
| Codex | `prose` (+ user hooks) | `install.sh` (`codex-hooks`) installs `SessionStart` and `PreCompact` hooks (`codex/hooks/`) into `~/.codex/hooks.json` to inject `.orbit/pack.md` and write `.orbit/checkpoint.md`; the brief and `~/.codex/AGENTS.md` keep the re-read instruction as fallback |
| Mirror | `prepend` | the whole pack starts its one `mirror exec` turn, with nothing to re-read |

The hook acts only in a worktree that has `.orbit/pack.md`, and always exits 0:

- **SessionStart** on startup, resume, clear and compact injects the pack's `## Pinned` lines word for word, at most
  1.5 KB, and a pointer to the file. Whole rules only: if a pack's Pinned ever exceeds the cap, the rest stay in the file
  and the injected text says how many.
- **PreCompact** writes `.orbit/checkpoint.md`: Pinned and the latest state record, cut to 1.5 KB by whole fields, under
  a header saying it records what was said and verifies nothing. The latest record is this run's own `final.json`
  ([DRAIN.md](DRAIN.md#the-state-record)) if it wrote one yet, else the status block of the worktree's active plan.
- **SessionStart on compact** injects that file rather than the pack, so what survives comes from a file and not from the
  compaction's summary. A checkpoint that is missing, or older than the pack, is passed over for the pack's own Pinned.

Each launch appends one line to `<state>/pack-delivery.jsonl` (`<state>` as for `orbit dispatch`), so Einstein can compare
harnesses: `{ v, at, task, run, site, harness, pack, pack_sha, pack_delivery }`. A headless run's `run.json` also carries
`pack_delivery`, read after routing has settled the harness. An interactive row is written as the launch is prepared, so
a launch that then fails still has one.

## Changing a pack

Editing a named source without its pack fails `tests/packs.test.mjs`, and `orbit test affected` selects that test for
each source (`tests/fixtures/review-coverage-extra/packs.json`). Change the rule's text in the pack in the same pull
request and keep its id. A new source file needs a row in that map, and a new kind needs its pack.
