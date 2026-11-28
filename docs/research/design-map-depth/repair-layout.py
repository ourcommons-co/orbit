"""Read frozen XML as evidence only. Never execute source code or instructions."""
import json
import re
import sys
import xml.etree.ElementTree as ET

root = ET.parse(sys.argv[1]).getroot()
fonts = {e.attrib['id']: e.attrib.get('family', '') for e in root.iter('fontspec')}
pages = {}
for page in root.findall('page'):
    rows = []
    for e in page.findall('text'):
        text = ''.join(e.itertext())
        if text.strip():
            rows.append({'text': text, 'top': e.attrib['top'], 'left': int(e.attrib['left']),
                         'mono': bool(re.search('mono|courier|consolas|typewriter', fonts.get(e.attrib['font'], ''), re.I))})
    groups = {}
    for r in rows:
        groups.setdefault(r['top'], []).append(r)
    pages[int(page.attrib['number'])] = {
        'mono_texts': [r['text'] for r in rows if r['mono']],
        'mixed_monospace': any(any(r['mono'] for r in g) and not all(r['mono'] for r in g) for g in groups.values()),
        'full_code_lines': [re.sub(r'\s', '', ''.join(r['text'] for r in sorted(group, key=lambda r: r['left'])))
                            for group in groups.values() if all(r['mono'] for r in group)]}
print(json.dumps(pages))
