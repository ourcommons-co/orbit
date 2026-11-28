"""Inert Markdown collection reader: one file per chapter, complete literal blocks.

No imports from the source directory, includes, URL fetches or executable markup.
Input is a JSON array of copied private file paths. Run with python3 -I.
"""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import sys

spec = importlib.util.spec_from_file_location('preflight', Path(__file__).with_name('outline-preflight.py'))
preflight = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preflight)
sha = lambda b: hashlib.sha256(b).hexdigest()
canonical = lambda x: json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def collection(paths):
    units, headings, references, files, failures, normalizations = [], [], [], [], [], []
    offset = 0
    for chapter, path in enumerate(paths, 1):
        path = preflight.safe_file(path)
        raw_bytes = path.read_bytes()
        text = raw_bytes.decode('utf-8').replace('\r\n', '\n').replace('\r', '\n')
        lines = text.splitlines(keepends=True)
        member, ch = path.name, f'ch{chapter:02d}'
        if member in [f['location'] for f in files]:
            raise ValueError('duplicate Markdown member')
        digest = sha(raw_bytes)
        files.append({'location': member, 'ids': [], 'sha256': digest})
        normalizations.append({'member': member, 'original_sha256': digest,
                               'normalized_sha256': sha(text.encode()), 'rule': 'CRLF/CR to LF only'})
        i = 0
        while i < len(lines):
            start = i
            kind, title, level = 'paragraph', None, None
            fence = re.match(r'^\s*(`{3,}|~{3,})', lines[i])
            heading = re.match(r'^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*\n?$', lines[i])
            # Preserve front matter as source text, never interpret its values.
            if i == 0 and lines[i].strip() == '---':
                i += 1
                while i < len(lines) and lines[i].strip() not in ('---', '...'):
                    i += 1
                i = min(i + 1, len(lines))
            elif fence:
                kind = 'code'
                marker = fence[1]
                i += 1
                while i < len(lines) and not re.match(r'^\s*' + re.escape(marker[0]) + '{' + str(len(marker)) + r',}\s*$', lines[i]):
                    i += 1
                if i == len(lines):
                    failures.append({'type': 'code', 'reason': 'unclosed-markdown-fence',
                                     'locator': {'member': member, 'line': start + 1}})
                else:
                    i += 1
            elif heading:
                kind, level = 'heading', len(heading[1])
                title = re.sub(r'[ \t]+#+[ \t]*$', '', heading[2]).strip()
                i += 1
            elif i + 1 < len(lines) and '|' in lines[i] and re.match(r'^\s*\|?\s*:?-{3,}', lines[i + 1]):
                kind = 'table'
                i += 2
                while i < len(lines) and '|' in lines[i] and lines[i].strip():
                    i += 1
            else:
                # A paragraph/table/list is atomic up to the next heading or fence.
                i += 1
                while i < len(lines) and not re.match(r'^ {0,3}#{1,6}[ \t]+|^\s*(?:`{3,}|~{3,})', lines[i]):
                    if i + 1 < len(lines) and '|' in lines[i] and re.match(r'^\s*\|?\s*:?-{3,}', lines[i + 1]):
                        break
                    i += 1
            raw = ''.join(lines[start:i])
            locator = {'member': member, 'line': start + 1, 'end_line': i}
            unit = {'raw': raw, 'body': raw, 'type': kind, 'chapter_id': ch, 'locator': locator,
                    'level': level, 'title': title, 'cells': None, 'ambiguity': None,
                    'evidence_sha256': digest, 'start': offset, 'end': offset + len(raw)}
            if kind == 'table':
                unit['cells'] = [re.split(r'(?<!\\)\|', line.strip().strip('|'))
                                 for j, line in enumerate(lines[start:i]) if j != 1]
                if len({len(row) for row in unit['cells']}) != 1:
                    failures.append({'type': 'table', 'reason': 'ambiguous-markdown-columns', 'locator': locator})
            for failure in failures:
                if failure['locator']['member'] == member and failure['locator']['line'] == start + 1:
                    failure['id'] = sha(canonical(locator).encode())
            if kind == 'heading':
                hid = f'h{len(headings):05d}'
                unit['heading_id'] = hid
                headings.append({'id': hid, 'chapter_id': ch, 'position': len(headings), 'title': title,
                                 'locator': locator, 'evidence_sha256': digest})
                references.append({'title': title, 'location': member, 'fragment': None, 'chapter_id': ch})
            # Images without supplied alt text cannot earn clean-section credit.
            if kind != 'code':
                unit['figures'] = [{'alt': m[1] or None, 'src': m[2]}
                                   for m in re.finditer(r'!\[([^\]]*)\]\(([^)]+)\)', raw)]
            units.append(unit)
            offset += len(raw)
    original_hash = sha(canonical(files).encode())
    return {'heading': {'complete_extraction': True, 'reference_method': 'markdown-toc',
                        'references': references, 'headings': headings},
            'original': {'format': 'markdown', 'original_sha256': original_hash, 'files': files,
                         'listing_sha256': original_hash}, 'normalizations': normalizations,
            'units': units, 'extracted': ''.join(u['raw'] for u in units),
            'complete_extraction': True, 'block_failures': failures}


if __name__ == '__main__':
    print(json.dumps(collection(json.loads(sys.stdin.read())), ensure_ascii=False, sort_keys=True))
