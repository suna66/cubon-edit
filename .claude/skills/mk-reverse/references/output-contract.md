# Output contract (mk-devteam-lite)

Keep `docs/reverse/` **minimal and directly promotable to `docs/design/`**. Follow the doc language setting in `AGENTS.md` (`## Language`) or explicit user instructions (default: English).

Do not generate code walkthroughs, type definitions, pseudocode, or duplicate `inventory`/`evidence`/`changes` sprawl unless the repository size genuinely requires splitting them.

## Candidate files under `docs/reverse/`

Create only what is needed:

- **`README.md`** *(always)*:
  - Notice that reverse-analysis drafts are **observed behavior, not approved specs**.
  - Date, baseline revision (or "no Git"), inspected scope, exclusions, uninspected areas, and detected stack/commands summary.
  - Open questions (`Q-*`) and conflicts (`CON-*`) that must be resolved before promoting to `docs/design/`.
  - Recommended handoff steps (`mk-design` to create `docs/design/overview.md` and `docs/design/<feature>.md`, optional `mk-agents` / `mk-qa`).
- **`overview.md`** *(recommended for `docs/design/overview.md` draft)*:
  - 1-page system boundary, main components, external integrations, and data flow (Mermaid only if helpful).
- **`features/<feature>.md`** *(one file per cohesive feature, drafted for `docs/design/<feature>.md`)*:
  - Mirrors the `mk-design` section layout so promotion is straightforward:
    - `## Scope / Responsibility`
    - `## External Contract / Behavior` (API/DB contracts, state transitions, permissions, errors — with `REV-*` evidence)
    - `## Candidate Acceptance Criteria` (marked as unapproved candidates derived from observed behavior)
    - `## Open Questions & Conflicts` (`Q-*` / `CON-*`)

## Update rules

1. Read existing `docs/reverse/` files and baseline before editing.
2. Preserve human-reviewed corrections and existing `REV-*` / `Q-*` / `CON-*` IDs.
3. If a section appears manually edited and boundaries are unclear, propose a diff in chat rather than overwriting.
4. When previously observed behavior disappears, mark it as `deprecated-candidate` with evidence pending user review.
5. Use relative links within `docs/reverse/` and repo-relative paths for source evidence. Never edit `docs/design/`, `docs/spec/`, `docs/qa/`, or `AGENTS.md`.
6. Once drafts are approved and promoted into `docs/design/` by `mk-design`, remind the user to approve deleting `docs/reverse/` (Git history keeps the record).

