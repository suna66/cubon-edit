#!/usr/bin/env python3
"""Lightweight structural validation for mk-design outputs (stdlib only)."""
import argparse
import re
import sys
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET

ID = re.compile(r'^#{1,6}\s+(DES-[A-Z][A-Z0-9]*-(?:[A-Z][A-Z0-9]{1,5})?\d{3,})\b', re.M)
REF = re.compile(r'\bDES-[A-Z][A-Z0-9]*-(?:[A-Z][A-Z0-9]{1,5})?\d{3,}\b')
CHG = re.compile(r'\bCHG-(?:[A-Z][A-Z0-9]{1,5})?\d{4,}\b')
LINK = re.compile(r'(?<!!)\[[^\]]*\]\(([^)]+)\)')
SPEC_PATH = re.compile(r'(?i)(?<![:/A-Za-z0-9_])(?:\bdocs?/spec/|(?:\.\./)+spec/|(?:\.\./)+specifications?/)[^\s)\]`<>]*')

def validate(root: Path):
    errors, warnings = [], []
    ids = defaultdict(list)
    design = root / 'docs' / 'design'
    if not design.is_dir():
        return ['design directory missing: docs/design'], []
    files = list(design.rglob('*.md'))
    for f in files:
        text = f.read_text(encoding='utf-8')
        rel = f.relative_to(root)
        rel_design_parts = f.relative_to(design).parts
        is_research = 'research' in rel_design_parts
        if not is_research:
            for match in SPEC_PATH.finditer(text):
                errors.append(f'{rel}: specification file path/reference prohibited: {match.group(0)}')
        if not any(x in rel_design_parts for x in ('history', 'implementation', 'decisions', 'research')):
            for item in ID.findall(text):
                ids[item].append(str(rel))
        if not is_research:
            for link in LINK.findall(text):
                if '://' in link or link.startswith(('#', 'mailto:')):
                    continue
                target = link.split('#', 1)[0].split('?', 1)[0]
                if target and not (f.parent / target).exists():
                    warnings.append(f'{rel}: broken local link: {link}')
    for item, locations in ids.items():
        if len(locations) > 1:
            errors.append(f'duplicate design id {item}: {locations}')
    for f in (design / 'history').glob('*.md') if (design / 'history').exists() else []:
        text = f.read_text(encoding='utf-8')
        if not CHG.search(text):
            warnings.append(f'{f.relative_to(root)}: no change id')
        for item in REF.findall(text):
            if item not in ids:
                warnings.append(f'{f.relative_to(root)}: unknown design id {item} (possibly deleted)')
    for f in design.rglob('*.svg'):
        raw = f.read_text(encoding='utf-8')
        try:
            ET.fromstring(raw)
        except ET.ParseError as ex:
            errors.append(f'{f.relative_to(root)}: invalid SVG XML: {ex}')
        if re.search(r'<\s*(?:script|foreignObject)\b|\son[a-z]+\s*=|\b(?:href|xlink:href)\s*=\s*[\'\"](?:https?:|//|javascript:)', raw, re.I):
            errors.append(f'{f.relative_to(root)}: potentially unsafe SVG content')
    return errors, warnings

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('project_root', nargs='?', default='.')
    args = parser.parse_args()
    errors, warnings = validate(Path(args.project_root).resolve())
    for x in errors: print('ERROR:', x)
    for x in warnings: print('WARN:', x)
    print(f'validation: {len(errors)} errors, {len(warnings)} warnings (structural checks only)')
    sys.exit(1 if errors else 0)
