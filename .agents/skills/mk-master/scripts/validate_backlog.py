#!/usr/bin/env python3
"""Validate mk-master backlog structure; never modifies files."""
import argparse
import sys
from pathlib import Path
from backlog_lib import read_backlog, TYPES, STATUSES, PRIORITIES, dependencies

def validate(path):
    entries = read_backlog(path)
    errors, warnings = [], []
    seen = set()
    task_ids = {e['id'] for e in entries if e['kind']=='TASK'}
    epic_ids = {e['id'] for e in entries if e['kind']=='EPIC'}
    for e in entries:
        ident = e['id']; f = e['fields']
        if ident in seen: errors.append(f'{ident}: duplicate ID (line {e["line"]})')
        seen.add(ident)
        if not e['title']: errors.append(f'{ident}: empty title')
        if f.get('Status') not in STATUSES: errors.append(f'{ident}: missing/invalid Status')
        if e['kind']=='TASK':
            if f.get('Type') not in TYPES: errors.append(f'{ident}: missing/invalid Type')
            if f.get('Priority') not in PRIORITIES: errors.append(f'{ident}: missing/invalid Priority')
            if '### Description' not in e['body']:
                errors.append(f'{ident}: missing Description section')
            epic = f.get('Epic','').strip()
            if epic and epic != 'TBD' and epic not in epic_ids: errors.append(f'{ident}: unknown Epic {epic}')
            for dep in dependencies(e):
                if dep not in task_ids: errors.append(f'{ident}: unknown dependency {dep}')
            if f.get('Status')=='blocked' and not (f.get('Blocked by') or f.get('Blocked reason') or f.get('Block reason')):
                warnings.append(f'{ident}: blocked without a reason')
        elif f.get('Priority') and f['Priority'] not in PRIORITIES:
            errors.append(f'{ident}: invalid Epic Priority')
    return errors,warnings

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('backlog',type=Path);args=ap.parse_args()
    errors,warnings=validate(args.backlog)
    for x in errors:print('ERROR:',x)
    for x in warnings:print('WARN:',x)
    print(f'validation: {len(errors)} errors, {len(warnings)} warnings')
    sys.exit(bool(errors))
