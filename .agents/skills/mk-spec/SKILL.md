---
name: mk-spec
description: >-
  Refine ideas, requirements memos, or existing specs into design-ready docs/spec/*.md with open questions and Level 1-3 readiness checks. Use for spec authoring, clarifying requirements, or checking design readiness (仕様整理, 要件詰め, 設計着手判定, 質問洗い出し).
---

# MK Spec: iterative software specification and readiness review

Turn vague ideas into traceable, testable Markdown specifications without inventing decisions, and assess readiness for design with explicit blockers.

## Rules & file handling

- **Language & structure:** Write all user-facing responses, questions, and spec content in Japanese (unless user requests another language), following exact section titles and order in [references/spec-template.md](references/spec-template.md) (keep sections concise for small requests; mark N/A sections briefly).
- **IDs & provenance:** Keep IDs (`FR-001`, `NFR-001`, `UC-001`, `AC-001`, `Q-001`) ASCII. If `<project-root>/.developer` has valid `prefix=<PREFIX>` (`[A-Z][A-Z0-9]{1,5}`), prepend `<PREFIX>` (no separator) to newly minted IDs; if missing in multi-dev mode or malformed, pause and confirm (use `mk-agents`); preserve existing IDs. Preserve the initial request verbatim in `元要求`. Tag `[確定]` / `[提案]` / `[未決定]` explicitly—never turn proposals or guesses into `[確定]`.
- **Loose coupling:** Never insert filesystem-path links from specs to `docs/design/`, `docs/qa/`, or `docs/issues/`; reference by stable IDs or labels.
- **Paths & updates:** Default `docs/spec/<ascii-kebab-feature>.md` (or user-specified path). Read existing files before editing; preserve `元要求`, decisions, IDs, and unrelated content without silently overwriting conflicts or inventing dates. Save if filesystem access exists; otherwise output full Markdown and path without claiming it was saved.
- Consult [references/artifact-dictionary.md](references/artifact-dictionary.md) only when referencing outputs from other `mk-*` skills (e.g., `mk-idea`, `mk-reverse`; `AGENTS.md` overrides defaults).

## Workflow

1. **Understand intent:** Extract problem, outcome, actors, triggers, existing behavior, constraints, in/out-of-scope, and dependencies; note missing evidence.
2. **Define behavior:** Write use cases (preconditions, normal/alternate/error flows, postconditions; concurrency/retry/cancel only when relevant).
3. **Specify contracts:** Write `FR-*`, `NFR-*`, data/state rules, interfaces, permissions, and external deps; separate observable behavior from implementation proposals.
4. **Add testable AC:** Map `AC-*` (Given/When/Then) to `FR`/`NFR`, including material negative/boundary cases.
5. **Ask decision-oriented questions:** Format `- [ ] Q-001 [高|中|低] ...（選択肢: ... / 推奨: ... / 影響: ...）` (`高`=blocks design/safety, `中`=observable behavior, `低`=deferrable). Do not stall drafting while waiting.
6. **Assess readiness:** Apply the deterministic Level 0–3 gate below and document evidence/blockers in `仕様完成度・設計着手判定`. Never equate length with completeness or use numeric percentages.
7. **Iterate:** Propagate answers into affected FR/NFR/UC/data/AC, check off resolved `[x]` with the decision, add exposed questions, re-evaluate the gate, and report what changed.

## Specification readiness gate (scoped to target)

Select the highest level whose mandatory conditions all hold:

| Level | Mandatory conditions |
| :--- | :--- |
| **Level 0: 要求の把握が不足** | Any Level 1 condition missing (identify what is missing). |
| **Level 1: 要求整理済み** | Problem/purpose & outcome identifiable; primary actor & core capability identifiable; unknowns recorded as unknowns. |
| **Level 2: 振る舞い定義済み** | All Level 1 + clear scope/boundaries; main UCs have normal + failure/alternate flows; core FRs & relevant data/state/interface rules state observable behavior; key NFRs have criteria or documented open decisions with impact; checkable AC exist for main functions. |
| **Level 3: 設計着手可能** | All Level 2 + zero unresolved **high-priority** questions blocking architecture/interfaces/data integrity/security/primary behavior; data ownership/lifecycle/transitions/interfaces/permissions/integration boundaries specified; NFR targets verifiable or agreed non-blocking; AC cover normal/boundary/failure and trace to FR/NFR; no material contradictions; remaining medium/low questions have assumptions/owners and do not block design. |

**Gate reporting (always include):** `判定` (`Level 0`–`3`), `根拠` (mapped to conditions), `未達条件` (`なし` at Level 3), `設計着手` (`可能` only at Level 3; else `保留`), `優先して解決する事項` (up to 5 blockers with `Q-*` & affected `FR`/`AC`). Marking `[x]` never auto-promotes without verifying downstream spec consistency. Level 3 means ready to **begin design**, not design/implementation completion.

## Final response

Return a brief Japanese summary of current readiness level, key gaps, changes made, and top next questions.
