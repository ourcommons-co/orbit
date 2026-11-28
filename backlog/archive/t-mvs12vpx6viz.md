---
id: T-MVS12VPX6VIZ
title: Derive confined design-map grants for native libraries outside Linux system trees
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "On Linux, with a prepared interpreter whose loaded extension modules map a shared library outside the interpreter prefix, base, /usr/lib, /lib and /lib64 (for example a Linuxbrew or conda `libssl.so.3`), `orbit design-map setup` writes `readOnly` grants that let the confined embed and rerank launches score one text, so the `confined launch` row is ok. A test over a fixture interpreter fails without the change."
    check:
      command: node --test tests/design-map-setup.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's setup section says Linux derives native-library grants too, and how they are named (the path the loader opens, not only the realpath)."
    check:
      command: grep -q 'Linux.*native librar' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by T-MVRY5OMOTYJ1 on 2026-10-28. That task made `orbit design-map setup` derive, on macOS only, a `readOnly`
grant for each native library the prepared interpreter loads from outside its roots (`native_libraries` in
`ops/design_map_setup.py`), and added a `confined launch` row that proves one confined embed and rerank end to end.
On Linux the helper reports no libraries: setup grants only `/usr/lib`, `/lib` and `/lib64`, so a runtime whose
`_ssl` links a library elsewhere (a Linuxbrew prefix's `lib/`, conda's `lib/`) now fails setup
with the loader's error named, but the operator has to add the grant by hand.

Under Bubblewrap a granted file is bound at its own path and at its realpath; the loader opens the soname through its
search path (RPATH/RUNPATH or the system dirs), usually a symlink such as `libssl.so.3`. The grant must cover the path
the loader opens. `/proc/self/maps` gives realpaths only, so the derivation needs the search-path name: either parse
the ELF `DT_NEEDED`/`DT_RUNPATH` of loaded images or grant the directory holding each realpath'd library when it is
outside the existing roots (wider, but one directory per package).

## Tests that prove it

- A named case in tests/design-map-setup.test.mjs whose fixture interpreter loads a shared library from a directory
  outside the granted roots through a symlinked soname, asserting the written manifest lets the confined MCP search
  run without the BM25 fallback (Linux only; skipped elsewhere).
- A failure mode: a library that cannot be granted (inside the map, or `/`) makes setup refuse with the path named.

## Agent decisions

- Agent decision (2026-10-29, yolo): derive Linux grants from the loader's own record of each loaded object (`dl_iterate_phdr`'s `dlpi_name`, the search-path or `dlopen` name), normalising only a name built with `..` to its directory's realpath plus the file name. Why: it is the path the loader opens, as `_dyld_get_image_name` is on macOS, with no ELF or `ld.so.cache` parsing, and it stays one file per grant. Alternatives: parse `DT_NEEDED`/`DT_RUNPATH` of loaded images (rejected: re-implements the loader's search, including `$ORIGIN`, `ld.so.cache` and dedup by soname, for the same answer); grant each realpath'd library's directory (rejected: wider than one file, and a directory symlink on the search path would still be missing).
- Agent decision (2026-10-29, yolo): a library is granted when its path or its realpath lies outside the granted roots, on both systems, and an ungrantable one refuses as `native library <path> cannot be granted`. Why: the launcher binds a grant at both, and a soname symlink inside a granted tree can point outside it. The `/` failure mode in "Tests that prove it" cannot arise from a file grant, so the failure test covers a library inside the map. Alternatives: keep the path-only check (rejected: misses a symlink whose target is outside the roots); refuse `/` with a separate test (rejected: no loaded file can be `/`).
