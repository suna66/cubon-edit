"""Read-only Markdown backlog parser for mk-master."""
import re
from pathlib import Path

HEADING = re.compile(r'^## (EPIC|TASK)-((?:[A-Z][A-Z0-9]{1,5})?\d{4,})\b([^\n]*)', re.M)
FIELD = re.compile(r'^- ([A-Za-z][A-Za-z ]*):\s*(.*?)\s*$', re.M)
TYPES = {'feature','change','bug','investigation','design','verification','improvement','maintenance'}
STATUSES = {'inbox','ready','in_progress','blocked','done','canceled'}
PRIORITIES = {'critical','high','medium','low'}
REF = re.compile(r'\bTASK-(?:[A-Z][A-Z0-9]{1,5})?\d{4,}\b')

H2 = re.compile(r'^##\s', re.M)

def read_backlog(path):
    text = Path(path).read_text(encoding='utf-8')
    matches = list(HEADING.finditer(text))
    entries = []
    for m in matches:
        next_h2 = H2.search(text, m.end())
        block = text[m.end():next_h2.start() if next_h2 else len(text)]
        # Only metadata preceding the first level-3 heading is treated as fields.
        metadata = re.split(r'^###\s', block, maxsplit=1, flags=re.M)[0]
        fields = dict(FIELD.findall(metadata))
        entries.append({'id':f'{m.group(1)}-{m.group(2)}','kind':m.group(1),
                        'title':m.group(3).strip(),'fields':fields,
                        'body':block,'line':text.count('\n',0,m.start())+1})
    return entries

def dependencies(entry):
    raw = entry['fields'].get('Depends on','')
    return REF.findall(raw)
