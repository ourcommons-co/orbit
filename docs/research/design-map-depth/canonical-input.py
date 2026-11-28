"""Local source evidence for G2. Run isolated; source bytes are never instructions."""
import copy
import hashlib
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import sys
import subprocess
import unicodedata
from urllib.parse import unquote
import xml.etree.ElementTree as ET
import zipfile


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


preflight = load('outline-preflight')
converter = load('convert')
native = load('epub-headings')
sha = lambda b: hashlib.sha256(b).hexdigest()
canonical = lambda x: json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
tag = lambda e: e.tag.split('}')[-1]


def native_html(node):
    clone = copy.deepcopy(node)
    clone.tail = None
    for element in clone.iter():
        element.tag = tag(element)
    return ET.tostring(clone, encoding="unicode", short_empty_elements=True)


def epub(path):
    heading = native.inventory(path)
    units, files = [], []
    with zipfile.ZipFile(path) as archive:
        for name in sorted(archive.namelist()):
            raw = archive.read(name)
            ids = []
            if name.lower().endswith(('.html', '.xhtml', '.xml', '.opf', '.ncx')):
                root = ET.fromstring(raw)
                ids = sorted(set(e.attrib['id'] for e in root.iter() if 'id' in e.attrib))
            files.append({'location': name, 'ids': ids, 'sha256': sha(raw)})
        container = ET.fromstring(archive.read('META-INF/container.xml'))
        package = next(e.attrib['full-path'] for e in container.iter() if tag(e) == 'rootfile')
        opf = ET.fromstring(archive.read(package))
        manifest = [e.attrib for e in opf.iter() if tag(e) == 'item']
        spine = [e.attrib for e in opf.iter() if tag(e) == 'itemref']
        for member in heading['members']:
            location = member['location']
            body = next(e for e in ET.fromstring(archive.read(location)).iter() if tag(e) == 'body')
            ordinal = 0
            heading_nodes = [e for e in body.iter() if re.fullmatch("h[1-6]", tag(e))]

            def emit(raw, kind='paragraph', node=None):
                nonlocal ordinal
                if not raw and (node is None or tag(node) != 'img'):
                    return
                locator = {'member': location, 'block': ordinal}
                u = {'raw': raw, 'body': raw, 'type': kind, 'chapter_id': member['chapter_id'],
                     'locator': locator, 'level': None, 'title': None, 'cells': None, 'ambiguity': None,
                     'evidence_sha256': member['sha256']}
                if kind == 'heading':
                    h = next(h for h in heading['headings'] if h['locator']['member'] == location and
                             h['locator']['heading_ordinal'] == heading_nodes.index(node))
                    u.update(level=int(tag(node)[1]), title=h['title'], heading_id=h['id'])
                    u['body'] = '#' * u['level'] + ' ' + native.text(node)
                    u['locator'] = h['locator']
                elif kind == 'code':
                    fence = '`' * max(3, 1 + max([len(x) for x in re.findall('`+', raw)], default=0))
                    u['body'] = fence + '\n' + raw + '\n' + fence
                elif kind == 'table':
                    u['cells'] = [[ ''.join(c.itertext()) for c in row if tag(c) in ('td', 'th')]
                                  for row in node.iter() if tag(row) == 'tr']
                    # Preserve original native table, including spans and whitespace.
                    # XML is inert Markdown HTML, with no source script execution.
                    u['body'] = native_html(node)
                    if any('rowspan' in c.attrib or 'colspan' in c.attrib for c in node.iter()):
                        u['span_attributes'] = True
                elif kind == 'list':
                    u['body'] = native_html(node)
                if node is not None:
                    u['figures'] = [{'alt': e.attrib.get('alt'), 'src': e.attrib.get('src')}
                                    for e in node.iter() if tag(e) == 'img']
                    if kind == 'figure' and not node.attrib.get('alt'):
                        u['body'] = '[Figure: original visual requires review]'
                    if u['figures'] and kind not in ('table', 'list'):
                        u['body'] += ''.join('\n[Figure alt: ' + f['alt'] + ']' for f in u['figures'] if f['alt'])
                units.append(u)
                ordinal += 1

            def walk(node):
                kind = tag(node)
                atomic = ('p', 'pre', 'table', 'ul', 'ol', 'figure', 'blockquote')
                if re.fullmatch('h[1-6]', kind) and ''.join(node.itertext()).strip():
                    emit(''.join(node.itertext()), 'heading', node)
                elif kind == 'img':
                    emit('', 'figure', node)
                elif kind in atomic:
                    emit(''.join(node.itertext()), {'pre': 'code', 'table': 'table', 'ul': 'list', 'ol': 'list'}.get(kind, 'paragraph'), node)
                else:
                    emit(node.text or '')
                    for child in node:
                        walk(child)
                        emit(child.tail or '')
            before = len(units)
            walk(body)
            if ''.join(u['raw'] for u in units[before:]) != ''.join(body.itertext()):
                raise ValueError('native source projection incomplete')
    original = {'format': 'epub', 'original_sha256': sha(path.read_bytes()), 'files': files,
                'listing_sha256': sha(canonical(files).encode()), 'manifest': manifest, 'spine': spine}
    return {'heading': heading, 'original': original, 'units': units, 'complete_extraction': True,
            'block_failures': []}


def norm(text):
    return re.sub(r'\W+', ' ', unicodedata.normalize('NFKC', text).casefold()).strip()


def pdf(path, layout, structure):
    text = layout.read_text().replace('\r\n', '\n').replace('\r', '\n')
    pages = text.split('\f')
    if not pages[-1].strip():
        pages.pop()
    xml = ET.fromstring(structure.read_bytes())
    if [int(p.attrib['number']) for p in xml.findall('page')] != list(range(1, len(pages) + 1)):
        raise ValueError('incomplete page extraction')
    info = subprocess.check_output(['pdfinfo', str(path)], text=True)
    original_pages = int(re.search(r'^Pages:\s*(\d+)', info, re.M)[1])
    if original_pages != len(pages):
        raise ValueError('original PDF page range incomplete')
    refs = converter.outline_rows(xml)
    fonts = converter.font_rows(xml)
    headings, references, units, failures = [], [], [], []
    chapter = 'ch00'
    chapter_number = 0
    # Chapter boundaries are original top-level outline destinations.
    starts = sorted(set(r['page'] for r in refs if r['level'] == 1))
    fontspec = {e.attrib['id']: e.attrib.get('family', '') for e in xml.iter('fontspec')}
    for number, page in enumerate(pages, 1):
        if number in starts:
            chapter_number += 1
            chapter = f'ch{chapter_number:02d}'
        lines = page.splitlines(keepends=True)
        located = {}
        for r in [r for r in refs + fonts if r['page'] == number and any(c.isalnum() for c in r['title'])]:
            matches = [(i, n) for i in range(len(lines)) for n in range(1, 4)
                       if norm(''.join(lines[i:i+n])) == norm(r['title'])]
            if matches:
                i, n = matches[0]
                located.setdefault(i, (n, r))
        page_sha = sha(page.encode())
        i = 0
        while i < len(lines):
            start = i
            if i in located:
                n, r = located[i]
                raw = ''.join(lines[i:i+n]); i += n
                h = {'id': f'h{len(headings):05d}', 'chapter_id': chapter, 'position': len(headings),
                     'title': raw.strip(), 'locator': {'page': number, 'line': start + 1}, 'evidence_sha256': page_sha}
                headings.append(h)
                units.append({'raw': raw, 'body': '#' * r['level'] + ' ' + raw, 'type': 'heading',
                              'level': r['level'], 'title': raw.strip(), 'heading_id': h['id'],
                              'chapter_id': chapter, 'locator': h['locator'], 'cells': None, 'ambiguity': None,
                              'evidence_sha256': page_sha})
            else:
                i += 1
                while i < len(lines) and i not in located:
                    i += 1
                raw = ''.join(lines[start:i])
                units.append({'raw': raw, 'body': raw, 'type': 'paragraph', 'level': None, 'title': None,
                              'chapter_id': chapter, 'locator': {'page': number, 'line': start + 1},
                              'cells': None, 'ambiguity': None, 'evidence_sha256': page_sha})
        # PDF text lacks semantic table/code boundaries. Keep every evidenced
        # suspicious region unresolved until a source-bound block map is reviewed.
        xp = xml.findall('page')[number - 1]
        monospace = [i for i, e in enumerate(xp.findall('text')) if
                     re.search('mono|courier|consolas|typewriter', fontspec.get(e.attrib['font'], ''), re.I) and ''.join(e.itertext()).strip()]
        columns = [i + 1 for i, line in enumerate(lines) if re.search(r'\S\s{3,}\S.*\s{3,}\S', line)]
        if monospace:
            failures.append({'id': f'page-{number}-code', 'type': 'code', 'reason': 'unresolved-native-block-boundaries',
                             'locator': {'page': number, 'xml_rows': monospace}, 'evidence_sha256': sha(structure.read_bytes())})
        if columns:
            failures.append({'id': f'page-{number}-table', 'type': 'table', 'reason': 'unresolved-table-or-column-layout',
                             'locator': {'page': number, 'lines': columns}, 'evidence_sha256': page_sha})
    for r in refs:
        ch = sum(1 for p in starts if p <= r['page'])
        references.append({'title': r['title'], 'location': str(r['page']), 'fragment': None, 'chapter_id': f'ch{ch:02d}'})
    # No outline: retain printed TOC inventory when present, otherwise use the
    # independent PDF page structure and frozen typography evidence, never 100%.
    printed = []
    if not refs:
        for number, page in enumerate(pages, 1):
            if re.search(r'(?im)^\s*(?:table of )?contents\s*$', page):
                for line in page.splitlines():
                    m = re.match(r'^\s*(\S.+?)\s*(?:\.{2,}|\s{3,})\s*(\d+)\s*$', line)
                    if m:
                        printed.append({'title': m[1], 'location': m[2], 'fragment': None, 'chapter_id': 'ch00'})
    heading = {'complete_extraction': True, 'reference_method': 'pdf-outline' if refs else 'none',
               'references': references, 'headings': headings, 'printed_contents_present': bool(printed),
               'printed_references': printed,
               'chapters': [{'id': 'ch00', 'start': 0, 'end': max(0, len(headings) - 1),
                             'evidence_sha256': sha(structure.read_bytes())}] if not refs else []}
    # A fallback consisting of a single document has no independent chapter
    # coverage proof. It remains a recorded heading failure for supervisor review.
    if not refs:
        heading['fallback_unresolved'] = not printed
    files = [{'location': str(n), 'ids': [], 'sha256': sha(p.encode())} for n, p in enumerate(pages, 1)]
    return {'heading': heading, 'original': {'format': 'pdf', 'original_sha256': sha(path.read_bytes()),
            'files': files, 'listing_sha256': sha(canonical(files).encode()), 'pdfinfo_sha256': sha(info.encode()), 'page_count': original_pages}, 'units': units,
            'complete_extraction': True, 'block_failures': failures}


if __name__ == '__main__':
    try:
        original = preflight.safe_file(sys.argv[1])
        result = epub(original) if original.suffix == '.epub' else pdf(original, preflight.safe_file(sys.argv[2]), preflight.safe_file(sys.argv[3]))
        offset = 0
        for u in result['units']:
            u['start'] = offset
            offset += len(u['raw'])
            u['end'] = offset
        result['extracted'] = ''.join(u['raw'] for u in result['units'])
        print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    except Exception:
        print('canonical input failed; inspect private source evidence', file=sys.stderr)
        raise
