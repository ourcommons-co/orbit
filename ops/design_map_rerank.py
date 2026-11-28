#!/usr/bin/env python3
"""Offline CPU cross-encoder: one {model, query, texts} -> {scores} JSON line."""
import json
import os
import sys

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"


def main():
    from sentence_transformers import CrossEncoder

    model = None
    name = None
    for line in sys.stdin:
        if not line.strip():
            continue
        row = json.loads(line)
        if model is None:
            name = row["model"]
            model = CrossEncoder(name, device="cpu", local_files_only=True, trust_remote_code=False)
            # Some cached safetensors expose misaligned storage (observed offsets 2/6
            # modulo 64), causing CPU kernels to return NaN or SIGBUS. Own aligned
            # parameter storage once at load, preserving dtype and every weight.
            for parameter in model.parameters():
                parameter.data = parameter.data.clone()
        if row["model"] != name:
            raise ValueError("one model is required per invocation")
        pairs = [(row["query"], text) for text in row["texts"]]
        scores = model.predict(pairs, batch_size=32, show_progress_bar=False).tolist() if pairs else []
        print(json.dumps({"scores": scores}, allow_nan=False), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"local rerank failed (install sentence-transformers and cache the model first): {error}", file=sys.stderr)
        sys.exit(1)
