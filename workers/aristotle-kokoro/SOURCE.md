# Corresponding source and distribution

Verified 2026-10-25 against the pinned npm manifests, tarball contents and upstream
source. Our delivered worker is readable JavaScript: core.mjs and worker.mjs are
its complete preferred source form, with package.json and package-lock.json as
installation control files. No compilation is needed for the worker. Preserve
COPYING, this file and NOTICE.md with copies or modifications. Modified worker
source must retain notices, identify changes and remain under GPL-3.0-or-later.

The exact engine source references reported by the pinned npm packages are:

- [kokoro-js 1.2.1](https://github.com/hexgrad/kokoro/tree/664c76a704021239ba59c84dcbaa4d3dece01fe9/kokoro.js):
  source, Rollup config, TypeScript declarations and build scripts (`npm run build`).
- [phonemizer 1.2.1](https://github.com/xenova/phonemizer.js/tree/6835144b7ee9043129222549c1ed2f6a27216278):
  wrapper source, Rollup config and `npm run build`. Its `src/espeakng.worker.js`
  and `data/espeakng.worker.data` are generated artifacts; they are **not** the
  complete preferred C/C++ source and Emscripten build recipe for the embedded
  eSpeak NG binary. The npm tarball contains bundled JavaScript, declarations,
  README and Apache LICENSE; that alone does not satisfy GPL corresponding source.
- [Transformers.js 3.8.1](https://github.com/huggingface/transformers.js/tree/3.8.1)
  and [ONNX Runtime 1.21.0](https://github.com/microsoft/onnxruntime/tree/v1.21.0):
  preserve their own licences and third-party notices.
- [eSpeak NG](https://github.com/espeak-ng/espeak-ng) is the upstream project,
  but a moving upstream URL is not a substitute for the source corresponding to
  a particular compiled phonemizer artifact.

This repository distributes only our source and manifests, not those binaries.
A local installation fetches the pinned packages directly from their publishers.
That fact does **not** exempt a future combined or binary redistribution from GPL
obligations. Before distributing a worker bundle, container, dependency mirror,
WASM or installed node_modules, obtain and preserve the exact embedded eSpeak NG
revision, modifications, data and build/install scripts; make the complete
corresponding source available by a GPLv3 section 6 compliant method. Include
all upstream copyright notices, Apache NOTICE files where supplied, MIT/native
third-party notices and GPL text, and provide installation information where
section 6 requires it. Do not ship a binary bundle from this source-only recipe
until that source provenance is established. We have not established the exact
embedded eSpeak build provenance and make no binary-redistribution claim.

These requirements follow [GPLv3 sections 4–6](https://www.gnu.org/licenses/gpl-3.0.html)
and [the FSF aggregation guidance](https://www.gnu.org/licenses/gpl-faq.html#MereAggregation).
The text/audio boundary avoids importing the engine in Orbit; it is not a legal
certification or an assertion that processes are always independent works.

Installation from the Orbit source checkout:

```sh
npm ci --prefix workers/aristotle-kokoro
```

Do this explicitly; Orbit's normal install has no dependency on this package.
Use Node 22 or newer. The lock pins all transitive packages and registry integrity;
`dependencies.json` preserves the corresponding declared-licence inventory.
Follow README.md for a separately obtained and hash-verified local model.
