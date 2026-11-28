# Aristotle Kokoro worker

Optional GPL-3.0-or-later source package, CPU q8 Kokoro-82M v1.0, af_heart, speed 1.
Read NOTICE.md and SOURCE.md before installing or redistributing dependencies.
No binaries or models are shipped. No engine fallback exists.

From an Orbit source checkout, explicitly install dependencies with
`npm ci --prefix workers/aristotle-kokoro`. Normal Orbit installation does not do it.

Obtain the following files from
[the ONNX model repository](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/main)
into a private model directory, preserving subdirectories:
`config.json`, `tokenizer.json`, `tokenizer_config.json`, `onnx/model_quantized.onnx`.
Copy `node_modules/kokoro-js/voices/af_heart.bin` from this worker installation to
`<model-directory>/voices/af_heart.bin`. Keep the model card and licence with the
model. `model-files.json` contains the measured model content hashes and the
pinned package voice hash; all must match. A changed upstream file is refused.
The model is about 92 MB; the worker permits at most 1.5 GiB sampled resident RAM.

Launch `node workers/aristotle-kokoro/worker.mjs --model <model-directory>`.
Missing dependencies/model or a hash mismatch emits a version-1 `setup` record
and exits 1. Loading is strictly local (`allowRemoteModels=false`). The Node
engine loads the package voice, whose hash is checked separately too.

Protocol: UTF-8 JSON lines on stdin/stdout. Diagnostics belong on stderr.
Ready: `{"v":1,"type":"ready"}`. One request in flight, no queued requests:
`{"v":1,"type":"speak","id":"opaque-id","text":"One sentence.","voice":"af_heart"}`.
The response is `{v:1,type:"audio",id,text,sampleRate:24000,pcm:"<base64>"}`;
PCM is signed little-endian 16-bit mono, with exact original sentence text.
The worker rejects unknown versions/voices, requests above 512 characters or
8 KiB framed input, audio above 60 seconds, invalid/nonfinite/silent samples and
input above the actual tokenizer's `model_max_length` (up to 512 tokens).
The guard intercepts the real Kokoro phonemes before inference and forces
`truncation:false`; text is never silently clipped to fit.

Errors are `{v:1,type:"error",message}`. The client treats them as failures and
restarts only on an explicit later request. Stop kills the process, including its
model/cache; stdin EOF and SIGTERM dispose the model and exit. The worker also
releases itself after 60 seconds idle. It retains one model and one voice; it
creates no audio files. Never connect untrusted requests directly to shell argv.

Offline tests run from Orbit with
`node --test tests/aristotle-speech.test.mjs tests/aristotle-worker.test.mjs`.
They do not install this package, fetch models or use an audio device.
Live qualification is separate: see ../../docs/ARISTOTLE-VOICE.md.
