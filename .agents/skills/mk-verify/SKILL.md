---
name: mk-verify
description: >-
  Verify static traceability, completeness, and consistency across specs, designs, code, QA, decisions, and tasks without editing source or running tests. Use for spec-code alignment, coverage, or release-readiness evidence checks (整合性検証, トレーサビリティ確認).
---

# mk-verify

Static cross-artifact consistency and traceability verifier. Not code review (`mk-review`), structural/library duplication audit (`mk-integrate`), test design (`mk-qa`), test execution (`mk-tester`), implementation (`mk-implement`), or specialized security/dependency/project audits.

## Safety & authority

- **Read-only:** Write only the requested report under `docs/verify/`; never edit specs, designs, code, QA, ADRs, tasks, or Git state.
- **Static only:** No tests, builds, installs, deploys, or network calls by default. Never treat static alignment as runtime/test proof.
- **Authority & conflicts:** Follow explicit user direction and repo conventions; report disagreements rather than picking a winner.
- **Loose coupling:** Never add path links between specs and designs; resolve by stable IDs, headings, and semantic evidence (evidence locations belong in the report only).
- **Honesty:** Separate `Unknown`, `Unavailable`, and `Not applicable` from `Missing` or `Mismatch`. Never infer implementation from a filename alone.

## Scope & references

1. Prefer user-specified feature, requirement IDs, changed files, or artifact set; otherwise declare a bounded scope (changed artifacts first; ask before full-project scans if large).
2. Capture baseline (commit/worktree) and available artifacts (`AGENTS.md`, specs, designs, code/tests, QA, tasks). Never assume absent directories are errors.
3. Read [references/verification-rules.md](references/verification-rules.md) and [references/report-template.md](references/report-template.md). Consult [references/artifact-dictionary.md](references/artifact-dictionary.md) when locating unfamiliar `mk-*` artifact paths or defaults (`AGENTS.md` overrides defaults).

## Workflow

1. **Inventory:** List available vs unavailable artifacts, scope, and authoritative sources.
2. **Trace:** Map each in-scope requirement/AC to design, code, QA scenario, and task status using existing IDs or local `V-R001` row IDs (never edit source artifacts to add IDs).
3. **Completeness & consistency:** Flag missing downstream evidence, relevant orphans, and contradictions across behavior, interfaces, validation, data models, AC, ADRs, and task claims (distinguishing confirmed mismatches from ambiguity).
4. **Change impact:** When a reliable baseline exists, assess whether changed specs/designs/code leave dependent artifacts stale.
5. **Classify:** `Aligned (static)`, `Mismatch`, `Missing evidence`, `Ambiguous`, `Stale`, or `Not applicable`; severity `Critical`/`High`/`Medium`/`Low` by impact + confidence.
6. **Report & handoffs:** Write report per [references/report-template.md](references/report-template.md) with traceability matrix, prioritized gaps + exact evidence locations, open questions, limitations, and owning-skill recommendations (`mk-spec`, `mk-design`, `mk-qa`, `mk-tester`, `mk-implement`, `mk-master`, `mk-review`, `mk-fix`). Never auto-invoke mutations.

## Output

- Default: `docs/verify/VER-NNN.md` (next unused 3-digit ID; fallback `VER-YYYYMMDD-HHMMSS.md` if numbering unavailable; never overwrite). If `<project-root>/.developer` has valid `prefix=<PREFIX>` (`[A-Z][A-Z0-9]{1,5}`), prepend `<PREFIX>` with no separator to new filenames, `VER-F*`, and `V-R*` IDs; if missing in multi-dev mode or malformed, pause and confirm (use `mk-agents`).
- Respect user-selected path; if filesystem is unavailable, return inline and disclose. Write prose in user's language, keeping identifiers ASCII.
