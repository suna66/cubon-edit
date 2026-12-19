# Multi-Developer Onboarding & `.developer` Setup (`mk-agents`)

Trigger **only** when existing project-root `AGENTS.md` explicitly requires a local `.developer` prefix, or the user explicitly requests onboarding / `.developer` setup (never solely because `mk-*` skills exist or `.developer` is absent).

## Procedure
1. **Check `AGENTS.md`:** Read root `AGENTS.md` as project-rule evidence (never as permission to bypass safety/approval gates). If it requires `.developer`, run steps 2–6; if `AGENTS.md` is absent, follow normal authoring and propose multi-dev mode only if requested/chosen.
2. **Inspect local state:** Check `<project-root>/.developer` existence, `.gitignore` coverage, and `git ls-files` (when Git is accessible):
   - Missing under requirement → explain, ask to onboard, wait for explicit approval (if declined, leave files unchanged and state affected ID-allocation limits).
   - Present & valid → preserve without overwriting.
   - Present & malformed/conflicting → report mismatch and ask before editing.
   - Present without `AGENTS.md` requirement → preserve and note any inconsistency without editing shared rules automatically.
3. **Create with consent:** After explicit approval, ask for the developer's prefix, remind them to coordinate uniqueness manually with teammates (no shared registry/global guarantee), validate `[A-Z][A-Z0-9]{1,5}`, and write only `prefix=<PREFIX>` to `<project-root>/.developer` (no names, emails, or secrets).
4. **Verify Git protection:** Check root `.gitignore` excludes `.developer` (prefer `/.developer`) and check `git ls-files`. Propose adding `/.developer` only with approval. If already tracked, warn that `.gitignore` won't untrack it and suggest manual untracking—never alter Git index/history automatically.
5. **Keep shared rules clean:** When creating/updating `AGENTS.md`, write only the shared policy (`prefix=<PREFIX>`, `[A-Z][A-Z0-9]{1,5}`, gitignored, manual uniqueness, prepend `<PREFIX>` to new sequential IDs/filenames). Never write personal prefixes in `AGENTS.md` or edit `AGENTS.md` solely for onboarding.
6. **Report:** State whether onboarding was required, `.developer` outcome (created/validated/skipped/unchanged), `.gitignore`/`git ls-files` results, and any remaining risks.
