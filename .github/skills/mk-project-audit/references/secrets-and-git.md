# Secrets and Git hygiene

## Strict scan boundary
- Only inspect files in the current working tree. Never run `git log -p`, `git show` of historical revisions, `git rev-list`, history-mode `gitleaks git`, `git filter-repo`, BFG, or other Git history analysis or rewriting.
- Check relevant tracked and untracked files. Inspect ignored files only when necessary and authorized; do not ingest `.env` values unnecessarily. Exclude dependency trees, binaries, build outputs and oversized files by default, documenting coverage gaps.
- If using Gitleaks, choose a supported directory/filesystem scan command for the installed version (for example `gitleaks dir <path>` in versions that support it). Do not assume all versions share flags. Prefer output redaction, avoid dumping findings with secret strings, and do not send raw output to chat.
- If scanner is missing, do not auto-install. Use bounded local pattern checks where safe, or mark the scan unverified. Regex alone is not comprehensive.

## Git status and ignore behavior
- `git status --short` identifies worktree changes; `git ls-files` identifies tracked paths; `git ls-files --others --exclude-standard` identifies nonignored untracked paths.
- `git check-ignore -v --no-index <path>` can explain ignore rules, including for tracked paths. Avoid passing actual secret values as arguments.
- `.gitignore` does not untrack an already tracked file. Do not execute `git rm --cached` as an automatic secret fix; propose it and request separate approval if relevant.
- Check common sensitive patterns relevant to the stack: `.env`, private keys, credentials files, cloud service accounts, tokens in configuration, connection strings. Avoid blanket exclusion of safe `.env.example` files. If `.developer` exists, verify it is ignored by `.gitignore` (never committed) and contains only a prefix rather than personal data or secrets.

## Reporting
- Never include raw values, exact matched text, full sensitive URLs, reversible hashes or private-key fragments.
- Include safe path, line if known, category, Git tracking state, confidence and recommended remediation.
- For likely live credentials: advise human owners to assess exposure, revoke/rotate and follow incident procedures; historical exposure is possible but NOT inspected by this skill.
- False positives and coverage limitations must be explicit. A clean scan is not proof that secrets do not exist.
