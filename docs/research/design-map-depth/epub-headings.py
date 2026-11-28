"""G1 native heading inventory. Source archives are data, never executable input.

Uses the unchanged safe preflight reader to validate package/spine/navigation.
Heading locators come only from actual h1-h6 nodes. BR supplies a text boundary;
inline emphasis does not create spaces inside words. Missing targets stay missing.
"""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

spec = importlib.util.spec_from_file_location('preflight', Path(__file__).with_name('outline-preflight.py'))
preflight = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preflight)


def text(node):
    result = node.text or ''
    for child in node:
        result += (' ' if child.tag.split('}')[-1] == 'br' else text(child)) + (child.tail or '')
    return result


def inventory(original):
    native = preflight.epub_inventory(original)
    headings, members = [], []
    chapter = 'ch00'
    chapter_number = 0
    with zipfile.ZipFile(preflight.safe_file(original)) as archive:
        for ordinal, member in enumerate(native['locations']):
            raw = archive.read(member)
            digest = hashlib.sha256(raw).hexdigest()
            body = next(e for e in ET.fromstring(raw).iter() if e.tag.endswith('}body'))
            nodes = [e for e in body.iter() if re.fullmatch(r'h[1-6]', e.tag.split('}')[-1])]
            first = nodes[0] if nodes else None
            # Chapter identity is independently present in native markup/text,
            # never manufactured from a navigation label or an alias outcome.
            if first is not None and first.tag.endswith('}h1') and (
                'chapter-title' in first.attrib.get('class', '').split() or
                re.match(r'^\s*Chapter\s+\d+\b', text(first), re.I)
            ):
                chapter_number += 1
                chapter = f'ch{chapter_number:02d}'
            heading_ids = set(id(e) for n in nodes for e in n.iter())
            outside = []
            for e in body.iter():
                if id(e) not in heading_ids:
                    outside.append(e.text or '')
                # A heading's tail is outside the heading.
                if e is body or id(e) not in heading_ids or e in nodes:
                    outside.append(e.tail or '')
            own = len(re.sub(r'\s', '', ''.join(outside)))
            members.append({'location': member, 'chapter_id': chapter, 'ordinal': ordinal,
                            'sha256': digest, 'own_body_characters': own})
            for index, node in enumerate(nodes):
                title = text(node).strip()
                if not title:
                    continue
                headings.append({'id': f'h{len(headings):05d}', 'chapter_id': chapter,
                                 'position': len(headings), 'title': title,
                                 'locator': {'member': member, 'heading_ordinal': index,
                                             'fragment': node.attrib.get('id')},
                                 'evidence_sha256': digest})
        references = []
        for ref in native['references']:
            member = next((m for m in members if m['location'] == ref['location']), None)
            row = {**ref, 'chapter_id': member['chapter_id'] if member else None}
            if member:
                row.update(own_body_characters=member['own_body_characters'], body_evidence_sha256=member['sha256'])
            references.append(row)
        return {'complete_extraction': native['complete_extraction'], 'reference_method': 'epub-navigation',
                'references': references, 'headings': headings, 'members': members,
                'unresolved_targets': native['unresolved_targets'],
                'missing_archive_targets': sorted({r['location'] for r in references if r['location'] not in archive.namelist()}),
                'archive_members_sha256': hashlib.sha256(json.dumps(sorted(archive.namelist()), separators=(',', ':')).encode()).hexdigest()}


if __name__ == '__main__':
    try:
        print(json.dumps(inventory(sys.argv[1]), ensure_ascii=False, sort_keys=True))
    except Exception:
        print('native heading inventory failed; inspect private evidence', file=sys.stderr)
        sys.exit(1)
