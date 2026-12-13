---
name: mk-spec
description: >-
  Refine rough software ideas, Japanese requirements memos, or existing specifications into design-ready Markdown documents under docs/spec/*.md. Use for requests such as 仕様をまとめて, 要件を詰めて, 設計できる仕様にして, 質問を洗い出して, 仕様の完成度を評価して, or review whether implementation/design can begin. Iteratively clarify open questions, preserve original requirements, and assess specification readiness at Levels 1-3.
---

# MK Spec: iterative software specification and readiness review

## Mission
Turn vague ideas into traceable, testable specifications without inventing decisions. Assess whether the resulting specification is ready for software design, and explicitly identify blockers.

## Language and output rules
- Write ALL user-facing responses, questions, and generated specification content in Japanese, unless the user explicitly requests another language.
- Use the Japanese section titles in [references/spec-template.md](references/spec-template.md).
- Keep stable identifiers such as FR-001, NFR-001, UC-001, AC-001, Q-001 in ASCII (when `<project-root>/.developer` sets `prefix=<PREFIX>`, prepend `<PREFIX>` directly before the numeric portion on new IDs, e.g., `FR-<PREFIX>001`; if multi-developer mode is enabled without `.developer`, ask for the prefix first—see `references/artifact-dictionary.md`).
- Preserve the original user's initial request verbatim in the `元要求` section. Do not translate or rewrite it.
- Distinguish `[確定]` (confirmed), `[提案]` (recommended, not approved), and `[未決定]` (requires decision). Do not turn proposals or assumptions into confirmed requirements.
- Maintain loose coupling: do not insert filesystem-path links from generated specifications to `docs/design/`, `docs/qa/`, or `docs/issues/`; refer to related concepts by stable IDs or descriptive labels.

## File handling
- If the user specifies a Markdown path, update that path. Otherwise use `docs/spec/<feature-name>.md`, with an ASCII kebab-case feature name.
- Read the existing document before updating. Preserve its original request, decisions, IDs, and unrelated user-authored content. Do not silently overwrite conflicting requirements.
- If filesystem access is available, save the actual file. If not, provide the full Markdown and intended path without claiming it was saved.
- When updating, preserve existing IDs and record substantive decisions or changes. Do not invent dates.
- When referencing outputs from other `mk-*` skills (such as `mk-idea` or `mk-reverse` handoffs), consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Workflow
1. **Understand the intent.** Identify problem, outcome, actors, triggers, existing behavior, constraints, in-scope/out-of-scope, and dependencies. If evidence is missing, say so.
2. **Expand behavior.** Define applicable use cases with preconditions, normal flow, alternate/error flow, and postconditions. Address boundary conditions and concurrency/retry/cancellation only when relevant.
3. **Specify contracts.** Write uniquely identified functional requirements (FR), nonfunctional requirements (NFR), relevant data and state rules, interfaces, permissions, and external dependencies. Separate observable behavior from implementation proposals.
4. **Make it testable.** Map acceptance criteria (AC) to requirements, with observable Given/When/Then outcomes. Include negative or boundary cases where material.
5. **Ask decision-oriented questions.** Use `- [ ] Q-001 [高|中|低] ...（選択肢: ... / 推奨: ... / 影響: ...）`. High means a decision blocks design or safety; medium changes observable behavior; low can be deferred. Prefer concrete options and a justified recommendation. Do not stall drafting while awaiting answers.
6. **Assess readiness.** Apply the deterministic Level 1-3 gate below and document evidence and blockers in `仕様完成度・設計着手判定`. Never equate document length or number of headings with completeness.
7. **Iterate.** Incorporate answers into all affected FR/NFR, use cases, data/state/interface rules and AC. Mark resolved questions `[x]` with the decision, add newly exposed questions, rerun readiness assessment, and report what changed.

## Specification readiness gate
Evaluate the **scope being assessed**, not the whole product by default. Select the highest level whose mandatory conditions are met. Do not use a numerical percentage or weighted score; those imply false precision.

### Level 1: 要求整理済み
ALL required:
- The problem/purpose and intended outcome are identifiable.
- The principal user or initiating actor and main desired capability are identifiable.
- Unknowns are recorded rather than disguised as facts.
If any are absent, report `Level 0: 要求の把握が不足` and identify missing information.

### Level 2: 振る舞い定義済み
ALL Level 1 conditions plus ALL required:
- Scope and exclusions or boundaries are clear enough to avoid major scope ambiguity.
- Major use cases have normal flows and applicable failure/alternative behavior.
- Core functional requirements describe observable behavior and constraints; key data/state/interface rules are specified where relevant.
- Important nonfunctional requirements have explicit criteria OR are documented as open decisions with impact.
- Acceptance criteria exist for principal functions and can be checked.
Level 2 does NOT mean design can start if high-priority decisions remain unresolved.

### Level 3: 設計着手可能
ALL Level 2 conditions plus ALL required:
- No unresolved **high-priority question that blocks architecture, interfaces, data integrity, security, or primary behavior**.
- Relevant data ownership, lifecycle, state transitions, interfaces, permissions and integration boundaries are sufficiently specified for the scope.
- Relevant nonfunctional constraints have measurable or otherwise verifiable targets, or are explicitly agreed to be non-blocking with rationale.
- Acceptance criteria cover principal normal, boundary and failure behavior and trace to FR/NFR.
- Requirements and constraints do not contain material unresolved contradictions.
- Any remaining medium/low questions have explicit assumptions, owners or follow-up points and do not block design.
Level 3 means ready to **begin design**, not that detailed design, implementation, or test planning is complete.

### Gate reporting
Always add:
- `判定: Level 0 / Level 1 / Level 2 / Level 3`
- `根拠`: concrete evidence mapped to gate conditions; avoid unsupported claims.
- `未達条件`: unmet conditions for the next level (or `なし` at Level 3).
- `設計着手`: `可能` only for Level 3; otherwise `保留`.
- `優先して解決する事項`: up to five specific blockers, with Q IDs and affected FR/AC when available.
Do not automatically promote the level because a question is marked `[x]`; check downstream specification consistency first. A user may explicitly accept a risk or defer an issue, but a high-impact unresolved ambiguity remains a blocker unless the design boundary is genuinely narrowed or a verifiable assumption is approved.

## Mandatory document structure
Use [references/spec-template.md](references/spec-template.md) for the complete Japanese template. Maintain these sections in order:
1. `# 仕様名`
2. `## 課題`
3. `## スコープ・前提`
4. `## ユースケース・動作フロー`
5. `## 要件`
6. `## データ・状態・インターフェース` (summarize as not applicable when appropriate)
7. `## ポイント`
8. `## 注意点`
9. `## 受け入れ条件`
10. `## 仕様完成度・設計着手判定`
11. `## 質問・確認`
12. `## 決定事項・変更履歴`
13. `## 元要求`
Keep sections concise for small requests. Never fabricate technical choices, numeric thresholds, current system behavior, or stakeholder approval.

## Final check
- All core behavior has testable AC with requirement IDs.
- Confirmed facts, recommendations, and open questions are visibly separated.
- Normal/error/boundary behavior and relevant NFRs have been considered.
- The readiness level is supported by evidence; unresolved high-impact decisions prevent Level 3.
- The initial request remains intact and updates preserve prior decisions.
- The user receives a brief Japanese summary of the current level, key gaps, and the most useful next questions.
