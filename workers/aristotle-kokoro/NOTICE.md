# Optional worker notices

This worker's original source is Copyright 2026 Orbit contributors, licensed
GPL-3.0-or-later; see COPYING. It is a separate opt-in program. The Orbit host
exchanges only versioned plain text and PCM over stdio and imports none of its
engine internals. Process separation is not asserted to be a GPL exemption.

The source tree ships no model, voice binaries, dependency tarballs, node_modules,
WASM, ONNX runtime or compiled worker bundle. The actual distributed artifact is
this worker's source, dependency lock, model hash manifest, notices and install
instructions. It is not advertised as an Apache-only dependency graph.

Dependency notices that must be preserved in an installed or redistributed copy:

| Component | Pinned version | Licence / upstream notice |
|---|---|---|
| kokoro-js (hexgrad, Xenova) | 1.2.1 | Apache-2.0; package LICENSE and source headers |
| Kokoro-82M v1.0 ONNX model and af_heart voice | content hashes in model-files.json | Apache-2.0; retain the model card and licence |
| Hugging Face Transformers.js | 3.8.1 | Apache-2.0; package LICENSE |
| phonemizer JavaScript wrapper (Xenova) | 1.2.1 | package declares Apache-2.0, but embeds eSpeak NG |
| eSpeak NG compiled into phonemizer | embedded build | GPL-3.0; not covered solely by the wrapper's Apache declaration |
| ONNX Runtime | Node 1.21.0 | MIT; retain ThirdPartyNotices.txt, including native dependencies |

`dependencies.json` inventories every locked package, version, registry integrity
and declared licence, including optional platform dependencies. These declarations
are an inventory, not a claim that embedded native components share the package
licence. SOURCE.md records the source and redistribution obligations checked for
this source-only delivery. Installers retain upstream LICENSE/NOTICE files.
