# Design integration

## Locate authoritative inputs
1. Read user instructions and applicable `AGENTS.md` (including nested instructions when present).
2. Read relevant `docs/spec/**/*.md`, `docs/design/**/*.md` (consult `docs/design/README.md` for navigation), and `docs/qa/**/*.md` when present for designed test scenarios/cases.
3. For a change request such as `CHG-0002` (or `CHG-<PREFIX>0002` in `.developer` prefix mode), locate the matching `docs/design/history/NNNN-*.md` or `docs/design/history/<PREFIX>NNNN-*.md` record.
4. Resolve affected `DES-AREA-001` IDs to their actual design headings/files and corresponding specification IDs or requirement labels. Confirm referenced files and IDs exist. Consider dependent interfaces, data, tests, and migrations.
5. Inspect existing code, tests, and Git history for implementation context. Do not infer unfinished work solely from design history (or any legacy `pending.md`); use the working tree and Git evidence to assess existing changes.

## Missing or conflicting information
- Missing CHG-ID or broken links: search within the project for the literal ID; if still unresolved, report the gap and ask for a valid target rather than fabricating it.
- Conflicting spec, design, code, or user instruction: identify the exact discrepancy and impact. Do not assume the newest-looking document is authoritative.
- No design: allow a clearly bounded minor fix; recommend a design step for substantial work.
- Never modify specifications or authoritative design to make code appear compliant; return design questions to `mk-design`.
