# Task management

## Storage and ownership
Use repository-root `tasks/` by default, or established/user-selected `issues/`. Never merge both automatically. Use one `backlog.md` as the authoritative task ledger. Git tracks edits; avoid separate granular task change logs.

## Data model
- Epic headings: `## EPIC-0001 Title`; fields: Status, Goal; optional Priority.
- Task headings: `## TASK-0001 Title`; fields: Type, Status, Priority and `### Description`; optional Epic, Depends on, Blocked by, Blocked reason, Acceptance Criteria, Specification, Design, Change, Evidence, Notes, Effort, Due. Use `assets/templates/task.md` as the task entry template, keeping field keys, enum values, and `### Description` in English for validation script compatibility.
- Types: feature/change/bug/investigation/design/verification/improvement/maintenance.
- Status: inbox/ready/in_progress/blocked/done/canceled. Reopening done is allowed.
- Priority: critical/high/medium/low. A default medium for a newly captured idea is provisional, not an AI-approved priority recommendation.
- IDs never change or get reused. Allocate from the highest ID observed in active documents and available history; preserve canceled records to avoid reuse.

## Operations
- For explicit add requests, check duplicates and write a minimal inbox entry. Do not force acceptance criteria or guess detailed requirements.
- For edits, preserve unrelated content and verify references. Recommend cancellation over physical deletion; confirm before destructive removal.
- For completion, check acceptance criteria and evidence. If incomplete, explain what remains. Reassess dependent tasks and offer derived candidates for approval.
- Use small checklists inside a task rather than multiplying tiny tasks.
