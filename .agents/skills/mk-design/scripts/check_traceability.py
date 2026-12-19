#!/usr/bin/env python3
"""Check design IDs in markdown traceability tables (does not infer semantic coverage)."""
import argparse
import re
import sys
from pathlib import Path

DES = re.compile(r'^#{1,6}\s+(DES-[A-Z][A-Z0-9]*-(?:[A-Z][A-Z0-9]{1,5})?\d{3,})\b', re.M)
TOKEN = re.compile(r'\bDES-[A-Z][A-Z0-9]*-(?:[A-Z][A-Z0-9]{1,5})?\d{3,}\b')

def check(root):
    design = root / 'docs' / 'design'
    if not design.exists():
        return ['docs/design missing'], []
    known = set()
    for f in design.rglob('*.md'):
        if any(x in f.relative_to(design).parts for x in ('history', 'implementation', 'decisions', 'research')):
            continue
        known.update(DES.findall(f.read_text(encoding='utf-8')))
    candidates = [design / 'traceability.md', design / 'README.md']
    errors, warnings = [], []
    tables = 0
    for f in candidates:
        if not f.exists():
            continue
        for line in f.read_text(encoding='utf-8').splitlines():
            if not line.lstrip().startswith('|'):
                continue
            tokens = TOKEN.findall(line)
            if tokens:
                tables += 1
            for token in tokens:
                if token not in known:
                    errors.append(f'{f.relative_to(root)}: unknown design id {token}')
    if not tables:
        warnings.append('no design ID references in README.md or traceability.md')
    return errors, warnings

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('project_root', nargs='?', default='.')
    args = ap.parse_args()
    errors, warnings = check(Path(args.project_root).resolve())
    for item in errors: print('ERROR:', item)
    for item in warnings: print('WARN:', item)
    print(f'traceability: {len(errors)} errors, {len(warnings)} warnings (structural checks only)')
    sys.exit(bool(errors))
