"""Offline E5 token counts and complete-window embeddings. No model downloads."""
import hashlib
import json
import os
from pathlib import Path
import sys
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['TRANSFORMERS_OFFLINE'] = '1'
os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
os.environ['TOKENIZERS_PARALLELISM'] = 'false'


def token_windows(tokens, prefix, cls, sep):
    width = 512 - len(prefix) - 2
    if width != 508:
        raise ValueError('tokenizer window drift')
    return [{'ids': [cls] + prefix + tokens[start:start+width] + [sep],
             'start': start, 'end': min(len(tokens), start+width)}
            for start in range(0, len(tokens), width)] or [
                {'ids': [cls] + prefix + [sep], 'start': 0, 'end': 0}]


def main():
    from transformers import AutoTokenizer
    request = json.loads(sys.stdin.readline())
    model_path = request['model_path']
    tokenizer = AutoTokenizer.from_pretrained(model_path, local_files_only=True, trust_remote_code=False)
    if request['mode'] == 'pin':
        files = []
        for p in sorted(Path(model_path).rglob('*')):
            if p.is_file() and p.suffix in ('.json', '.txt', '.safetensors', '.bin'):
                files.append([str(p.relative_to(model_path)), hashlib.sha256(p.read_bytes()).hexdigest()])
        print(json.dumps({'name': 'intfloat/e5-base-v2', 'files': files, 'tokenizer': type(tokenizer).__name__,
                          'special_tokens': False, 'window': 508, 'prefix': 'passage: ',
                          'pooling': 'attention-mean-per-window; content-length-weighted-mean; L2',
                          'model_limit': 512}))
        return
    tokenizer.model_max_length = 10**12  # Counting is untruncated; embedding windows remain bounded.
    texts = request['texts']
    ids = [tokenizer.encode(text, add_special_tokens=False, truncation=False) for text in texts]
    if request['mode'] == 'count':
        print(json.dumps([len(x) for x in ids]))
        return
    import torch
    from transformers import AutoModel
    torch.set_num_threads(4)
    model = AutoModel.from_pretrained(model_path, local_files_only=True, trust_remote_code=False).eval()
    prefix = tokenizer.encode('passage: ', add_special_tokens=False)
    window = 512 - len(prefix) - tokenizer.num_special_tokens_to_add(False)
    if window != 508:
        raise ValueError('tokenizer window drift')
    windows = [token_windows(tokens, prefix, tokenizer.cls_token_id, tokenizer.sep_token_id) for tokens in ids]
    work = [(i, w) for i, rows in enumerate(windows) for w in rows]
    sums = [None] * len(ids)
    weights = [0] * len(ids)
    with torch.no_grad():
        for start in range(0, len(work), 8):
            batch_rows = work[start:start+8]
            width = max(len(w['ids']) for _, w in batch_rows)
            input_ids = torch.full((len(batch_rows), width), tokenizer.pad_token_id, dtype=torch.long)
            mask = torch.zeros_like(input_ids)
            for j, (_, w) in enumerate(batch_rows):
                input_ids[j, :len(w['ids'])] = torch.tensor(w['ids'])
                mask[j, :len(w['ids'])] = 1
            hidden = model(input_ids=input_ids, attention_mask=mask, token_type_ids=torch.zeros_like(input_ids)).last_hidden_state
            expanded = mask.unsqueeze(-1)
            vectors = (hidden * expanded).sum(1) / expanded.sum(1)
            for j, (i, w) in enumerate(batch_rows):
                n = max(1, w['end'] - w['start'])
                sums[i] = vectors[j] * n if sums[i] is None else sums[i] + vectors[j] * n
                weights[i] += n
    output = []
    for i, tokens in enumerate(ids):
        vector = torch.nn.functional.normalize(sums[i] / weights[i], p=2, dim=0)
        output.append({'vector': vector.tolist(), 'tokens': len(tokens), 'windows': len(windows[i]),
                       'covered_tokens': sum(w['end'] - w['start'] for w in windows[i])})
    print(json.dumps(output, allow_nan=False))


if __name__ == '__main__':
    main()
