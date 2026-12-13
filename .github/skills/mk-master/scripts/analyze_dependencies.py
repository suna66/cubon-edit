#!/usr/bin/env python3
"""Report missing, self-referential and cyclic task dependencies."""
import argparse
import sys
from pathlib import Path
from backlog_lib import read_backlog, dependencies

def analyze(path):
    entries = [e for e in read_backlog(path) if e['kind']=='TASK']
    by_id = {e['id']:e for e in entries}
    graph = {e['id']:dependencies(e) for e in entries}
    errors, warnings = [], []
    for ident, deps in graph.items():
        for dep in deps:
            if dep not in by_id: errors.append(f'{ident}: unknown dependency {dep}')
            elif dep==ident: errors.append(f'{ident}: self dependency')
            elif by_id[dep]['fields'].get('Status')=='canceled': warnings.append(f'{ident}: canceled dependency {dep}')
            elif by_id[dep]['fields'].get('Status')=='blocked': warnings.append(f'{ident}: blocked dependency {dep}')
    state={};stack=[];cycles=set()
    def visit(node):
        state[node]=1;stack.append(node)
        for dep in graph[node]:
            if dep not in graph or dep==node:continue
            if state.get(dep)==1:
                i=stack.index(dep);cycles.add(' -> '.join(stack[i:]+[dep]))
            elif not state.get(dep):visit(dep)
        stack.pop();state[node]=2
    for node in graph:
        if not state.get(node):visit(node)
    errors.extend(f'cycle: {x}' for x in sorted(cycles))
    return errors,warnings

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('backlog',type=Path);args=ap.parse_args()
    errors,warnings=analyze(args.backlog)
    for x in errors:print('ERROR:',x)
    for x in warnings:print('WARN:',x)
    print(f'dependencies: {len(errors)} errors, {len(warnings)} warnings')
    sys.exit(bool(errors))
