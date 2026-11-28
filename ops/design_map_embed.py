#!/usr/bin/env python3
"""Offline JSON-lines adapter; install sentence-transformers and cache the model separately."""
import json
import os
import sys

# Set before importing the Hub/Transformers libraries; never download during retrieval.
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"


def main():
    from sentence_transformers import SentenceTransformer

    if os.environ.get("ORBIT_EMBED_STREAM") == "1":
        model = None
        name = None
        for line in sys.stdin:
            if not line.strip():
                continue
            row = json.loads(line)
            if model is None:
                name = row["model"]
                model = SentenceTransformer(name, device="cpu", local_files_only=True, trust_remote_code=False)
            if row["model"] != name:
                raise ValueError("one model is required per invocation")
            vector = model.encode([row["text"]], batch_size=1,
                                  normalize_embeddings=True, show_progress_bar=False)[0]
            print(json.dumps({"vector": vector.tolist()}, allow_nan=False), flush=True)
        return

    rows = [json.loads(line) for line in sys.stdin if line.strip()]
    if not rows:
        return
    name = rows[0]["model"]
    if any(row["model"] != name for row in rows):
        raise ValueError("one model is required per invocation")
    model = SentenceTransformer(name, device="cpu", local_files_only=True, trust_remote_code=False)
    # Bound inference memory; load the model once for the whole invocation.
    for start in range(0, len(rows), 64):
        vectors = model.encode([row["text"] for row in rows[start:start + 64]],
                               batch_size=32, normalize_embeddings=True, show_progress_bar=False)
        for vector in vectors:
            print(json.dumps({"vector": vector.tolist()}, allow_nan=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"local embedding failed (install sentence-transformers and cache the model first): {error}", file=sys.stderr)
        sys.exit(1)
