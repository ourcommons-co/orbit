"""Private necessary-condition inventory, not a canonical converter or quality pass.

Run with python3 -I. Inputs have already been copied to an empty private directory.
PDF evidence is the retained Poppler XML/layout, never A1's inserted headings.
EPUB evidence is native package/navigation/XHTML, read without archive extraction.
"""
import json
from pathlib import Path, PurePosixPath
import re
import stat
import sys
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET
import zipfile


def safe_file(value):
    path = Path(value)
    if any(p.is_symlink() for p in [path, *path.parents]):
        raise ValueError('symlink')
    if not path.is_file():
        raise ValueError('missing file')
    return path


def pdf_inventory(layout, structure):
    xml = ET.fromstring(safe_file(structure).read_bytes())
    pages = safe_file(layout).read_text().replace('\r\n', '\n').replace('\r', '\n').split('\f')
    if pages and not pages[-1].strip():
        pages.pop()
    locations = {str(i + 1): [page] for i, page in enumerate(pages)}
    xml_pages = []
    for page in xml.findall('page'):
        number = str(int(page.attrib['number']))
        xml_pages.append(number)
        if number not in locations:
            raise ValueError('XML/layout page mismatch')
        locations[number].append('\n'.join(''.join(t.itertext()) for t in page.findall('text')))
    if len(set(xml_pages)) != len(xml_pages) or set(xml_pages) != set(locations):
        raise ValueError('missing or duplicate extraction page')
    references = []

    def walk(node, ancestors):
        for item in node:
            if item.tag == 'item':
                title = (item.text or '') + ''.join(''.join(c.itertext()) + (c.tail or '') for c in item if c.tag != 'outline')
                locator = str(int(item.attrib['page']))
                if locator not in locations:
                    raise ValueError('outline target outside extraction')
                reference = {'title': title.strip(), 'location': locator,
                             'heading_path': ancestors + [title.strip()], 'fragment': None}
                if not reference['title']:
                    raise ValueError('empty reference title')
                references.append(reference)
                for child in item:
                    if child.tag == 'outline':
                        walk(child, reference['heading_path'])
            elif item.tag == 'outline':
                walk(item, ancestors)
    for outline in xml.findall('outline'):
        walk(outline, [])
    return {'kind': 'pdf-outline' if references else 'printed-toc-audit-required',
            'references': references, 'locations': locations,
            'location_count': len(locations), 'complete_extraction': True}


def epub_inventory(original):
    with zipfile.ZipFile(safe_file(original)) as archive:
        names = [info.filename for info in archive.infolist()]
        if len(names) != len(set(names)):
            raise ValueError('duplicate archive members')
        for info in archive.infolist():
            path = PurePosixPath(info.filename)
            if path.is_absolute() or '..' in path.parts or '\\' in info.filename or stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError('unsafe archive member')

        def member(name):
            path = PurePosixPath(name)
            if path.is_absolute() or '..' in path.parts or '\\' in name:
                raise ValueError('archive path escape')
            return ET.fromstring(archive.read(name))

        def target(base, href, allow_missing=False):
            uri = urlsplit(href)
            if uri.scheme or uri.netloc or uri.query:
                raise ValueError('external navigation target')
            # Resolve relative archive references without ever writing archive paths.
            parts = list(PurePosixPath(base).parent.parts)
            for component in unquote(uri.path).split('/'):
                if component in ('', '.'):
                    continue
                if component == '..':
                    if not parts:
                        raise ValueError('navigation escape')
                    parts.pop()
                else:
                    parts.append(component)
            name = '/'.join(parts) if uri.path else base
            if uri.path.startswith('/') or '\\' in name or (name not in names and not allow_missing):
                raise ValueError('invalid navigation target')
            return name, unquote(uri.fragment) or None

        container = member('META-INF/container.xml')
        package = next(e.attrib['full-path'] for e in container.iter() if e.tag.endswith('}rootfile'))
        opf = member(package)
        items = {e.attrib['id']: e for e in opf.iter() if e.tag.endswith('}item')}
        spine = next(e for e in opf.iter() if e.tag.endswith('}spine'))
        locations = {}
        for entry in spine:
            name, _ = target(package, items[entry.attrib['idref']].attrib['href'])
            root = member(name)
            body = next((e for e in root.iter() if e.tag.endswith('}body')), None)
            if body is None or name in locations:
                raise ValueError('missing or repeated spine member')
            locations[name] = [''.join(body.itertext())]
        references = []
        nav = next((e for e in items.values() if 'nav' in e.attrib.get('properties', '').split()), None)
        if nav is not None:
            navname, _ = target(package, nav.attrib['href'])
            navroot = member(navname)
            toc = next((e for e in navroot.iter() if e.tag.endswith('}nav') and
                        'toc' in e.attrib.get('{http://www.idpf.org/2007/ops}type', '').split()), None)
            if toc is None:
                raise ValueError('navigation lacks authoritative TOC')
            for link in toc.iter():
                if link.tag.endswith('}a'):
                    location, fragment = target(navname, link.attrib['href'], allow_missing=True)
                    references.append({'title': ''.join(link.itertext()).strip(), 'location': location,
                                       'fragment': fragment, 'heading_path': None})
        elif spine.attrib.get('toc'):
            navname, _ = target(package, items[spine.attrib['toc']].attrib['href'])
            toc = member(navname)
            for point in toc.iter():
                if point.tag.endswith('}navPoint'):
                    label = next(e for e in point if e.tag.endswith('}navLabel'))
                    content = next(e for e in point if e.tag.endswith('}content'))
                    location, fragment = target(navname, content.attrib['src'], allow_missing=True)
                    references.append({'title': ''.join(label.itertext()).strip(), 'location': location,
                                       'fragment': fragment, 'heading_path': None})
        for row in references:
            if not row['title']:
                raise ValueError('empty title')
        return {'kind': 'epub-navigation' if references else 'navigation-audit-required',
                'references': references, 'locations': locations,
                'location_count': len(locations), 'complete_extraction': True,
                'unresolved_targets': sorted({r['location'] for r in references if r['location'] not in locations})}


if __name__ == '__main__':
    try:
        if sys.argv[1] == 'pdf':
            result = pdf_inventory(*sys.argv[2:])
        elif sys.argv[1] == 'epub':
            result = epub_inventory(*sys.argv[2:])
        else:
            raise ValueError('unsupported inventory')
        print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    except Exception:
        print('outline preflight failed; inspect private extraction evidence', file=sys.stderr)
        sys.exit(1)
