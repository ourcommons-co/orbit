"""A1 structure conversion. Run with python3 -I; inputs are data, never code.

CLI: convert.py ORIGINAL NEW_DIRECTORY
Copies the original into a new private directory before invoking any converter.
"""
import collections
from html.parser import HTMLParser
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile

VERSION = 'structure/A1'
FONT_RULE = {'ratio': 1.2, 'max_characters': 140, 'max_words': 16,
             'modal_weight': 'non-whitespace-characters', 'modal_tie': 'smaller-size',
             'level_order': 'descending-size-then-bold', 'terminal_period': False}


class Markdown(HTMLParser):
    """Preserve native heading levels and block boundaries without external HTML code."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.skip = 0
        self.pre = None
        self.lists = []
        self.table = None
        self.row = None
        self.cell = None

    def emit(self, text):
        if self.pre is not None:
            self.pre.append(text)
        elif self.cell is not None:
            self.cell.append(text)
        else:
            self.out.append(text)

    def handle_starttag(self, tag, attrs):
        tag = tag.split(':')[-1]
        if tag in ('script', 'style', 'head'):
            self.skip += 1
        if self.skip:
            return
        if self.pre is not None:
            if tag == 'br':
                self.pre.append('\n')
            return
        if re.fullmatch('h[1-6]', tag):
            self.emit('\n\n' + '#' * int(tag[1]) + ' ')
        elif tag == 'pre':
            self.pre = []
        elif tag == 'code':
            self.emit('`')
        elif tag in ('ul', 'ol'):
            self.lists.append([tag, 0])
            self.emit('\n')
        elif tag == 'li':
            if self.lists:
                self.lists[-1][1] += 1
            marker = str(self.lists[-1][1]) + '.' if self.lists and self.lists[-1][0] == 'ol' else '-'
            self.emit('\n' + '  ' * max(0, len(self.lists) - 1) + marker + ' ')
        elif tag == 'table':
            self.table = []
        elif tag == 'tr':
            self.row = []
        elif tag in ('td', 'th'):
            self.cell = []
        elif tag == 'br':
            self.emit('\n' if self.cell is None else ' ')
        elif tag in ('p', 'div', 'section', 'blockquote'):
            self.emit('\n\n' if not self.lists else ' ')

    def handle_endtag(self, tag):
        tag = tag.split(':')[-1]
        if tag in ('script', 'style', 'head'):
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if self.pre is not None:
            if tag == 'pre':
                body = ''.join(self.pre).strip('\n')
                fence = '`' * max(3, 1 + max((len(x) for x in re.findall(r'`+', body)), default=0))
                self.pre = None
                self.emit('\n\n' + fence + '\n' + body + '\n' + fence + '\n\n')
            return
        if tag == 'code':
            self.emit('`')
        elif tag in ('td', 'th') and self.cell is not None:
            self.row.append(re.sub(r'\s+', ' ', ''.join(self.cell)).strip().replace('|', '\\|'))
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.table.append(self.row)
            self.row = None
        elif tag == 'table' and self.table is not None:
            width = max((len(row) for row in self.table), default=0)
            self.emit('\n\n')
            for i, row in enumerate(self.table):
                self.emit('| ' + ' | '.join(row + [''] * (width - len(row))) + ' |\n')
                if i == 0:
                    self.emit('| ' + ' | '.join(['---'] * width) + ' |\n')
            self.emit('\n')
            self.table = None
        elif tag in ('ul', 'ol'):
            if self.lists:
                self.lists.pop()
            self.emit('\n\n' if not self.lists else '\n')
        elif re.fullmatch('h[1-6]', tag) or tag in ('p', 'div', 'section', 'blockquote'):
            self.emit('\n\n' if not self.lists else ' ')

    def handle_data(self, data):
        if not self.skip:
            self.emit(data if self.pre is not None else re.sub(r'\s+', ' ', data))

    def result(self):
        # Do not collapse newlines inside fenced code.
        return ''.join(self.out).strip() + '\n'


def xhtml_markdown(data):
    parser = Markdown()
    parser.feed(data)
    parser.close()
    return parser.result()


def epub_markdown(path):
    # Read members in memory: never extract archive paths or follow archive symlinks.
    with zipfile.ZipFile(path) as archive:
        def member(name):
            p = PurePosixPath(name)
            if p.is_absolute() or '..' in p.parts:
                raise ValueError('archive path escape')
            return archive.read(name)
        container = ET.fromstring(member('META-INF/container.xml'))
        package = next(e.attrib['full-path'] for e in container.iter() if e.tag.endswith('rootfile'))
        root = ET.fromstring(member(package))
        entries = {e.attrib['id']: e.attrib['href'] for e in root.iter() if e.tag.endswith('}item')}
        chapters = []
        for item in root.iter():
            if item.tag.endswith('}itemref'):
                from urllib.parse import unquote
                name = str(PurePosixPath(package).parent / unquote(entries[item.attrib['idref']].split('#')[0]))
                chapters.append(xhtml_markdown(member(name).decode('utf-8-sig')))
        return '\n\n'.join(chapters), {'method': 'epub-native-headings', 'chapters': len(chapters)}


def normalized(text):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', text).casefold()).strip()


def outline_rows(root):
    rows = []
    def walk(node, level):
        for child in node:
            if child.tag == 'item':
                title = (child.text or '') + ''.join(''.join(c.itertext()) + (c.tail or '') for c in child if c.tag != 'outline')
                title = title.strip()
                rows.append({'page': int(child.attrib['page']), 'title': title, 'level': min(6, level)})
                for sub in child:
                    if sub.tag == 'outline':
                        walk(sub, level + 1)
            elif child.tag == 'outline':
                walk(child, level + 1)
    for outline in root.findall('outline'):
        walk(outline, 1)
    return rows


def font_rows(root):
    fonts = {e.attrib['id']: (float(e.attrib['size']), e.attrib.get('family', '')) for e in root.iter('fontspec')}
    candidates = []
    for page in root.findall('page'):
        counts = collections.Counter()
        lines = []
        for line in page.findall('text'):
            title = ''.join(line.itertext()).strip()
            size, family = fonts[line.attrib['font']]
            bold = bool(line.find('.//b') is not None or re.search('bold|black|heavy', family, re.I))
            counts[size] += len(re.sub(r'\s', '', title))
            lines.append((title, size, bold))
        if not counts:
            continue
        body = min(counts, key=lambda size: (-counts[size], size))
        for title, size, bold in lines:
            if (size >= FONT_RULE['ratio'] * body and 0 < len(title) <= FONT_RULE['max_characters']
                    and len(title.split()) <= FONT_RULE['max_words'] and not title.endswith('.')):
                candidates.append({'page': int(page.attrib['number']), 'title': title, 'size': size, 'bold': bold, 'body_size': body})
    styles = sorted({(r['size'], r['bold']) for r in candidates}, reverse=True)
    for row in candidates:
        row['level'] = min(6, styles.index((row['size'], row['bold'])) + 1)
    return candidates


def pdf_markdown(text, xml):
    root = ET.fromstring(xml)
    rows = outline_rows(root)
    method = 'pdf-outline' if rows else 'pdf-font-fallback'
    if not rows:
        rows = font_rows(root)
    pages = text.replace('\r\n', '\n').replace('\r', '\n').split('\f')
    records = []
    for number, page in enumerate(pages, 1):
        lines = page.split('\n')
        insertions = collections.defaultdict(list)
        for row in (r for r in rows if r['page'] == number):
            title = normalized(row['title'])
            match = next(((i, n) for i in range(len(lines)) for n in range(1, 4)
                          if normalized(' '.join(lines[i:i+n])) == title), None)
            start, length = match if match else (0, 0)
            insertions[start].append((row, length))
            records.append({**row, 'match_method': 'target-page-title' if match else 'page-start', 'page_line': start + 1})
        output = []
        skip_until = 0
        for i, line in enumerate(lines):
            for row, length in insertions.get(i, []):
                output.append('\n' + '#' * row['level'] + ' ' + row['title'] + '\n')
                skip_until = max(skip_until, i + length)
            if i >= skip_until:
                output.append(line)
        pages[number - 1] = '\n'.join(output)
    if any(r['page'] < 1 or r['page'] > len(pages) for r in rows):
        raise ValueError('outline target outside PDF pages')
    return '\n\n'.join(pages), {'method': method, 'font_rule': FONT_RULE if method == 'pdf-font-fallback' else None, 'headings': records}


def convert(original, destination):
    os.umask(0o077)
    original = Path(original)
    destination = Path(destination)
    if original.is_symlink() or any(p.is_symlink() for p in [original.parent, *original.parents, destination, *destination.parents]):
        raise ValueError('symlink')
    destination.mkdir(mode=0o700, parents=False, exist_ok=False)
    copied = destination / ('original' + original.suffix.lower())
    shutil.copyfile(original, copied)
    os.chmod(copied, 0o600)
    if copied.suffix == '.epub':
        text, report = epub_markdown(copied)
    elif copied.suffix == '.pdf':
        info = subprocess.check_output(['pdfinfo', str(copied)], stderr=subprocess.PIPE).decode()
        pages = re.search(r'^Pages:\s*(\d+)', info, re.M)[1]
        args = ['pdftotext', '-layout', '-f', '1', '-l', pages, str(copied), str(destination / 'layout.txt')]
        subprocess.run(args, check=True, capture_output=True)
        xmlargs = ['pdftohtml', '-xml', '-i', '-q', str(copied), str(destination / 'structure.xml')]
        subprocess.run(xmlargs, check=True, capture_output=True)
        text, report = pdf_markdown((destination / 'layout.txt').read_text(), (destination / 'structure.xml').read_text())
        report['arguments'] = [args[1:], xmlargs[1:]]
        report['poppler_version'] = subprocess.run(['pdftohtml', '-v'], capture_output=True, text=True).stderr.splitlines()[0]
    else:
        raise ValueError('unsupported original')
    report['version'] = VERSION
    (destination / 'source.md').write_text(text.replace('\r\n', '\n').replace('\r', '\n'))
    (destination / 'conversion.json').write_text(json.dumps(report, ensure_ascii=False, sort_keys=True) + '\n')
    return report


if __name__ == '__main__':
    try:
        report = convert(*sys.argv[1:])
        print(json.dumps({'version': VERSION, 'method': report['method'], 'verdict': 'converted'}))
    except Exception:
        print('conversion failed; inspect private inputs', file=sys.stderr)
        sys.exit(1)
