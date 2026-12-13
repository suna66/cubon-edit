---
name: mk-review
description: >-
  Review Git diffs, pull requests, source code, and technical designs for correctness, maintainability, security, performance, and specification alignment. Use for code review, design review, pre-merge checks, review of AI-generated changes, or requests such as "mk-review", "review my changes", コードレビュー, 差分レビュー, and 設計レビュー. Produce evidence-based findings and a Markdown review report without modifying project code.
---

# mk-review

Perform an independent, evidence-based review of a bounded change. Report actionable findings; do not implement fixes.

## Core contract

- Default to **read-only** review. Do not edit source, tests, specs, design documents, or git state. The only permitted write is the requested review report under `docs/review/`; if the user requests an inline-only review, do not write files.
- Never stage, commit, reset, checkout, install dependencies, invoke network services, or run commands with side effects as part of review. Do not execute application code or tests by default. If dynamic validation would materially help, recommend it and request approval before running it.
- Never claim to have verified behavior that was not actually verified. Distinguish confirmed defects, plausible risks, and questions.
- Do not invent requirements, repository conventions, test outcomes, or file locations. Respect existing `AGENTS.md`, repository rules, and approved specs/designs when accessible; report conflicts instead of silently changing authority.
- Avoid copying secrets into the report. If a secret appears in a diff, redact its value and identify the location safely.

## Scope selection

1. Determine the target from the user's request, in this order: explicit file/range/commit/PR; supplied patch; current git changes; otherwise ask for the repository or target if inaccessible.
2. For default git review, inspect both staged and unstaged changes (`git diff --cached`, `git diff`) and untracked file names (`git ls-files --others --exclude-standard`). Inspect untracked contents when relevant and safely available. Do not silently ignore untracked files. If the repository is clean, say so and ask for a target rather than manufacturing findings.
3. For PR/branch review, establish the correct base branch or merge-base before comparing. If unknown, state the assumed base. Avoid conflating unrelated changes.
4. Bound the review to the requested change and its directly affected call sites, interfaces, tests, and architecture. State any excluded or unavailable areas.
5. Read [references/review-checklist.md](references/review-checklist.md) for review lenses and [references/report-format.md](references/report-format.md) for reporting requirements. When referencing outputs from other `mk-*` skills, consult [references/artifact-dictionary.md](references/artifact-dictionary.md) (project `AGENTS.md` overrides defaults).

## Review workflow

1. **Establish context:** identify intended behavior, relevant specs, design decisions, repository conventions, and change summary. Missing documents are not proof of a defect.
2. **Trace behavior:** inspect changed lines and nearby code; follow call chains and data flows only as needed to confirm impact. Evaluate backward compatibility, error paths, edge cases, and tests.
3. **Assess relevant risks:** correctness first, then security, reliability, performance, maintainability, and architecture. Check only categories relevant to the change. For specialized, broad security or dependency audits, suggest `mk-security-review` or `mk-dependency-audit` rather than duplicating their full remit.
4. **Validate each finding:** cite a concrete `path:line` or design section, describe triggering conditions, expected vs. actual behavior, impact, and a minimal recommendation. Prefer precise, reproducible observations over speculative style advice. If evidence is incomplete, label the item as a question/risk and state what would confirm it.
5. **Deduplicate and prioritize:** consolidate findings with the same root cause. Severity must reflect impact and likelihood, not code style. See the severity rubric in the checklist.
6. **Report:** present critical/high findings first, followed by medium/low and questions. Include positives only when useful. State coverage, limitations, and verification not performed.
7. **Handoff:** suggest next steps without automatically invoking other skills or editing their outputs. For a confirmed defect needing investigation, recommend `mk-fix`; for an approved implementation change, `mk-implement`; for design or requirement ambiguity, `mk-design` or `mk-spec`; for regression scenarios, `mk-qa`; for task tracking, `mk-master`. Explicit approval is required before any downstream mutation.

## Report persistence

- Default report path: `docs/review/REV-<next-available-number>.md`, using a three-digit sequential identifier (or `REV-<PREFIX>NNN.md` and `REV-F<PREFIX>NNN` when `<project-root>/.developer` sets `prefix=<PREFIX>`; see `references/artifact-dictionary.md`). If multi-developer mode is enabled without `.developer`, ask for the prefix first. Never overwrite an existing report. If numbering cannot be established, use `REV-YYYYMMDD-HHMMSS.md`.
- If the user specified a different output path, honor it unless it would overwrite a file without permission.
- If no filesystem write capability exists, provide the complete report inline and say it was not saved.
- Follow [references/report-format.md](references/report-format.md). Write reports in the user's language (Japanese by default for Japanese requests); keep technical identifiers intact.

## Separation from other mk skills

| Skill | Responsibility boundary |
| --- | --- |
| `mk-review` | Assess existing code/design changes; findings and recommendations only. |
| `mk-verify` | Cross-artifact traceability and consistency of specs, design, implementation, QA, and tasks. |
| `mk-integrate` | Project-wide structural consistency, duplicate logic, and overlapping library audits across team work. |
| `mk-qa` | Design test cases and regression scenarios; no test execution. |
| `mk-tester` | Execute existing `mk-qa` Web/API cases against running targets with evidence (`docs/qa/executions/RUN-NNNN/`); no persistent test code. |
| `mk-implement` | Apply approved code/test changes and run tests. |
| `mk-fix` | Investigate a reported bug and prepare a fix plan with approval gate. |
| `mk-security-review` | Broad threat modeling and application/IaC security review. |
| `mk-dependency-audit` | Dependency vulnerability/license/upgrade audit. |
| `mk-project-audit` | Repository hygiene, CI, configuration, and secret-management audit. |

## Completion criteria

- Scope and comparison baseline are explicit.
- Every actionable finding has a location, impact, evidence, severity, and recommendation.
- Unsupported concerns are clearly labeled, not presented as confirmed bugs.
- No unintended modifications were made.
- The report identifies remaining validation and appropriate next steps.
