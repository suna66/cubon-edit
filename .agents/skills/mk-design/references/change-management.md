# Change management and approval gate
1. Identify the old-to-new specification diff; disclose uncertainty if the baseline is unavailable.
2. Classify additions, changes, and deletions. Trace specification IDs or human-readable requirement labels (not specification paths or links) to design IDs and downstream API, DB, UI, tests, and migration effects.
3. Distinguish mandatory changes, necessary derived changes, and optional improvements.
4. Present proposed edits and impact analysis; await explicit user approval. Do not change authoritative design artifacts before approval.
5. After approval, update the current design, traceability, `history/NNNN-slug.md` (or `history/<PREFIX>NNNN-slug.md` when `.developer` is active) together.
6. Assign one `CHG-NNNN` (or `CHG-<PREFIX>NNNN` when `.developer` is active) ID per coherent specification change. Record rationale, specification references, affected design IDs and paths, before/after summary, impacts, approval, open questions, and implementation notes.
7. Do not create or update an implementation handoff index. Keep affected design IDs, paths, and implementation considerations in the change-history record. Task status belongs to mk-master; Git commits, PRs, and tests document implementation completion. Recommend including the CHG ID in commit/PR descriptions.
8. Preserve history records; issue a new linked correction record rather than rewriting old history.
