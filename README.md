```text
█▀█ █▀█ █▀▄ ▀█▀ ▀█▀
█ █ █▀▄ █▀▄  █   █
▀▀▀ ▀ ▀ ▀▀  ▀▀▀  ▀
```

# Orbit

An agent toolkit for Claude Code and Codex that any repository adopts with one config file. Orbit shares a
machine installer, an Ops menu and Agent Deck, a Claude plugin, and a program and batch engine across projects.
An improvement here reaches every adopted project through `orbit update`.

Start with the [documentation index](docs/README.md): [try Orbit](docs/README.md#try-orbit),
[run it](docs/README.md#run-it), [adopt it](docs/README.md#adopt-it), or [change it](docs/README.md#change-it).

## Set up a machine

```sh
curl -fsSL '<raw URL of bootstrap.sh>' | ORBIT_BOOTSTRAP_REPO='<your clone URL>' sh
```

Replace both placeholders with URLs for the same Orbit repository. There is no built-in distribution source.
For a copy already cloned, run this from its root; it derives the clone URL from that checkout's `origin`:

```sh
sh bootstrap.sh
```

On macOS, bootstrap does these steps:

1. Installs [Homebrew](https://brew.sh) if missing; Homebrew asks for your password and prepares Apple's command-line tools.
2. Prepares Node and npm through Homebrew before `install.sh` needs them, and Git if missing.
3. Clones to `~/orbit` (or the absolute path in `ORBIT_HOME`), or fast-forwards a clean existing checkout tracking
   `origin`. Local changes, local commits, a different source, or a destination other than the registered installed
   copy stop it. It checks the installed-copy guard before fetching an existing destination.
4. Runs that checkout's `install.sh`, which installs the shared tools and shell layer, backs up replaced files,
   and changes only what differs. Repeating bootstrap keeps an up-to-date installation unchanged.
5. Prints the installer's manual steps, then `exec zsh` and `ops` to open the Ops menu.

Bootstrap cannot log in to GitHub, Claude Code or Codex for you, or grant macOS Accessibility, Automation and
Notifications permissions. Complete the printed steps. Exit 3 means manual steps remain, 1 means a step failed,
and 0 means the installer finished. `sh bootstrap.sh --check` previews without writes or network requests (exit 2
when work would be needed, or 3 for pending manual steps); it cannot check upstream freshness without fetching.
For a streamed preview, end the line with `sh -s -- --check`.

The raw URL must be publicly readable or fetched with authentication. For a private repository, authenticate
before cloning (`gh auth login`, then `gh auth setup-git` for HTTPS; install `gh` with `brew install gh` if needed),
or use your configured SSH access. A GitHub CLI login does not authenticate a plain `curl` request: use an
authenticated download or an already-cloned copy. Before sharing the line with testers, the repository owner
chooses its visibility/access and licence; bootstrap chooses neither.

The manual clone-then-install path is still available once Homebrew, Node and Git are installed:

```bash
git clone <this repository> ~/orbit
~/orbit/install.sh --check   # preview; writes nothing
~/orbit/install.sh           # apply from the installed copy
```

Follow [Try Orbit](docs/README.md#try-orbit) for prerequisites, manual logins and permissions, and your first
BACKLOG dispatch. The installer backs up files it replaces and changes only what differs.

Its last lines say how to start. On macOS, once the permissions are granted, open Agent Deck, Orbit's window,
which carries Orbit's icon in the Dock and Spotlight: `open ~/Applications/Agent\ Deck.app`, or
`orbit deck --open` (it compiles the app first when needed). Anywhere, `ops` in a new zsh opens the Ops menu.

## Adopt a project

In a repository with a committed `.orbit/config.json`:

```bash
orbit adopt --check
orbit adopt
```

The first adopted project is the default; `orbit adopt --default` selects another. The
[adopter index](docs/README.md#adopt-it) covers configuration, adapters, task templates and project setup scripts.

## Update

```bash
orbit update
```

This fast-forwards the installed checkout to the newest eligible version tag, refreshes the Claude plugin and re-applies
adopted projects. A version is eligible as soon as CI tags it green, unless it is revoked or reverted. With no eligible
version the checkout stays put and the step says why. `orbit update --to <version>` moves to exactly that eligible
version, an older one too, to roll back; the next plain `orbit update` moves forward again.
New Claude sessions load the refreshed plugin; the shell reads the checkout live. See
[Run it](docs/README.md#run-it) for daily work and recovery.

## Plugin commands

- `/handoff` — save this session for `/clear`; see [Run it](docs/README.md#run-it).
- `/unblock` — resolve what holds the backlog back; see [Run it](docs/README.md#run-it).
- `/memory-consolidate` — propose a smaller memory index; see [Run it](docs/README.md#run-it).

Change Orbit in a dev copy, on a branch, through a pull request. Follow the rules and validation links in
[Change it](docs/README.md#change-it).

## License

All rights reserved. Source code is made publicly available for viewing, inspection, and review only; see
[LICENSE](LICENSE).
