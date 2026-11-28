#!/usr/bin/env bash
# R2 (docs/research/test-reliability.md): tests/helpers/hermetic-git.mjs for shell tests. Source it, then follow
# every fixture `git init` or `git clone` on the same line with `hermetic_git <dir>`, before the repository's first
# commit, fetch or push, so Git's detached auto-maintenance never writes into a fixture after its test ended.
hermetic_git() { git -C "$1" config maintenance.auto false && git -C "$1" config gc.auto 0; }
