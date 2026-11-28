"""Registered pilot inference. Standard library only; invoke with python3 -I.

JSON stdin/stdout. Draw files are private, exclusive-create, or verified byte for
byte on replay. No source text, provider calls, or confirmation execution.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import sys
from functools import lru_cache

SEED = "design-map-depth-20261031"
REPLICATES = 100_000


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def exact_p(gains, losses):
    n = gains + losses
    return min(1.0, 2 * sum(math.comb(n, k) for k in range(min(gains, losses) + 1)) / 2**n)


def binomial(n, p):
    if p == 0:
        return [1.0] + [0.0] * n
    if p == 1:
        return [0.0] * n + [1.0]
    return [math.comb(n, k) * p**k * (1-p)**(n-k) for k in range(n+1)]


@lru_cache(maxsize=None)
def rejection(d):
    # Condition on the number of discordant pairs, then enumerate gains.
    return tuple(g for g in range(d+1) if exact_p(g, d-g) <= .05)


def power(n, gain, loss):
    if not (0 <= gain <= 1 and 0 <= loss <= 1 and gain + loss <= 1):
        raise ValueError("invalid gain/loss probabilities")
    q = gain + loss
    if q == 0:
        return 0.0
    return sum(prob * conditional_rejection(d, gain/q)
               for d, prob in enumerate(binomial(n, q)))


def conditional_rejection(d, p):
    probabilities = binomial(d, p)
    return sum(probabilities[g] for g in rejection(d))


def minimum_size(q, delta):
    adjusted = max(q, delta)
    gain, loss = (adjusted+delta)/2, (adjusted-delta)/2
    # Precompute conditional rejection probabilities once across all n.
    reject = [conditional_rejection(d, gain/adjusted) for d in range(201)]
    powers = [sum(p * reject[d] for d, p in enumerate(binomial(n, adjusted))) for n in range(1, 201)]
    eligible = next((i+1 for i, p in enumerate(powers) if p >= .8), None)
    return {"discordance": q, "delta": delta, "adjusted_discordance": adjusted,
            "gain_probability": gain, "loss_probability": loss, "n": eligible,
            "power": powers[eligible-1] if eligible else None, "power_at_200": powers[-1]}


def discordance_interval(k, n):
    # Exact Clopper-Pearson inversion; sensitivity only, not a decision rule.
    def solve(target, cdf_k):
        lo, hi = 0.0, 1.0
        for _ in range(60):
            mid = (lo+hi)/2
            if sum(binomial(n, mid)[:cdf_k+1]) > target:
                lo = mid
            else:
                hi = mid
        return (lo+hi)/2
    return [0.0 if k == 0 else solve(.975, k-1), 1.0 if k == n else solve(.025, k)]


def sizing(gains, losses, n):
    if n != 60 or gains < 0 or losses < 0 or gains + losses > n:
        raise ValueError("registered pilot sizing requires 60 complete pairs")
    q = (gains+losses)/n
    ci = discordance_interval(gains+losses, n)
    return {"n_pilot": n, "gains": gains, "losses": losses, "observed_discordance": q,
            "discordance_interval": ci, "primary": minimum_size(q, .10),
            "sensitivity": [{"scenario": label, **minimum_size(value, delta)}
                            for label, value in [("lower", ci[0]), ("observed", q), ("upper", ci[1])]
                            for delta in [.05, .10, .15]],
            "reference": {"n": 170, "gain_probability": .15, "loss_probability": .05,
                          "power": power(170, .15, .05)}}


@lru_cache(maxsize=None)
def draws(n):
    if not 0 < n <= 255:
        raise ValueError("unsupported frame size")
    # This is exactly SHA256(canonical([seed,stage,purpose,replicate,draw])).
    prefix = canonical([SEED, "pilot", "bootstrap"])[:-1] + ","
    out = bytearray(REPLICATES*n)
    for replicate in range(REPLICATES):
        start = prefix + str(replicate) + ","
        for draw in range(n):
            digest = hashlib.sha256((start + str(draw) + "]").encode()).digest()
            out[replicate*n+draw] = int.from_bytes(digest, "big") % n
    return bytes(out)


def interval(values):
    if not values:
        return {"lower": None, "upper": None, "degenerate": None, "empty_replicates": REPLICATES}
    if len(values) != REPLICATES:
        # Do not quietly drop all-empty cluster draws from a fixed denominator.
        return {"lower": None, "upper": None, "degenerate": None, "empty_replicates": REPLICATES-len(values)}
    values.sort()
    lower, upper = values[2499], values[97499]
    return {"lower": lower, "upper": upper, "degenerate": lower == upper, "empty_replicates": 0}


def bootstrap(frame):
    differences = frame["differences"]
    clusters = frame["clusters"]
    if len(differences) != len(clusters) or any(d not in [-1, 0, 1] for d in differences):
        raise ValueError("invalid paired frame")
    if not differences:
        return {"paired": interval([]), "source_cluster": interval([]), "clusters": 0}
    n = len(differences)
    order = draws(n)
    paired = [sum(differences[j] for j in order[i:i+n])/n for i in range(0, len(order), n)]
    # Include registered zero-question books in the primary source frame.
    names = frame["source_frame"]
    if len(set(names)) != len(names) or any(c not in names for c in clusters):
        raise ValueError("invalid source frame")
    totals = [sum(d for d, c in zip(differences, clusters) if c == name) for name in names]
    counts = [clusters.count(name) for name in names]
    m = len(names)
    order = draws(m)
    values = []
    for i in range(0, len(order), m):
        sample = order[i:i+m]
        denominator = sum(counts[j] for j in sample)
        if denominator:
            values.append(sum(totals[j] for j in sample)/denominator)
    return {"paired": interval(paired), "source_cluster": interval(values), "clusters": m}


def main(request):
    mode = request["mode"]
    if mode == "power":
        return {"power": power(request["n"], request["gain"], request["loss"])}
    if mode == "sizing":
        return sizing(request["gains"], request["losses"], request["n"])
    if mode != "bootstrap":
        raise ValueError("unsupported mode")
    result = {key: bootstrap(frame) for key, frame in request["frames"].items()}
    sizes = sorted({len(f["differences"]) for f in request["frames"].values() if f["differences"]}
                   | {len(f["source_frame"]) for f in request["frames"].values() if f["differences"]})
    seals = []
    for n in sizes:
        data = draws(n)
        seals.append({"frame_size": n, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
        if request.get("draw_directory"):
            directory = Path(request["draw_directory"])
            directory.mkdir(parents=True, exist_ok=True, mode=0o700)
            path = directory / (str(n) + ".u8")
            if path.exists():
                if path.is_symlink() or path.read_bytes() != data:
                    raise ValueError("bootstrap draw drift")
            else:
                with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as stream:
                    stream.write(data)
    return {"intervals": result, "draws": seals}


if __name__ == "__main__":
    try:
        print(canonical(main(json.load(sys.stdin))))
    except (ValueError, KeyError, TypeError, OSError):
        print("invalid pilot inference input or changed draw evidence", file=sys.stderr)
        sys.exit(1)
