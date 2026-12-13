# Persistence guide

## Paths and lifecycle
Default root: `./ideas/<project-slug>/`, where slug is lowercase ASCII letters/digits/hyphens. Never assume that the execution environment exposes the user's actual current directory. If inaccessible, generate exportable Markdown and clearly report that the target path was not updated.

At start: inspect existing project first; avoid overwrites. Initialize minimal README, ideas, decisions, questions and sessions folder using `assets/templates/`. Unknown facts remain `未定`.

At checkpoint: read current files, reconcile new content and user edits, update `ideas.md`, `decisions.md`, `questions.md`, then append/update a session file (from `assets/templates/session.md`) and update `README.md` last. Use `YYYY-MM-DD-NN.md` with the next unused sequence for that date. Never overwrite another session. Check cross-file IDs, status, links and open questions. If a write fails, say what was and wasn't saved and provide recovery content.

## Stable records
- `IDEA-001` increments monotonically. Never renumber or duplicate. States: Seed, Exploring, Developing, Promising, Ready, Parked, Rejected. All states reversible.
- `DEC-001` increments monotonically. Record date, decision, reason, author (`ユーザー` or `AI暫定提案`), linked IDs and review condition. A reversal is a new DEC referencing the old one.
- `questions.md` uses checkboxes and linked IDs; close questions with resolution, not silent deletion.
- `sessions/` contains semantic summaries, not verbatim transcripts.
- README includes present mode, highlighted ideas, recent decisions, open questions, next starting question and last update.

## Resume
Read README, ideas, decisions, questions and recent relevant sessions. Present current direction, key alternatives and one next step. If files disagree with the user's latest instruction, follow the user and record the changed decision. Never assert automatic save on abrupt disconnection.

## Privacy
Do not persist credentials, API keys, customer secrets, or personal information unnecessarily. Ask to redact or generalize before recording. Do not send enterprise-sensitive text to public web search.
