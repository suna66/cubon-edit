# Error handling and decision boundaries

## Continue autonomously
- Small, unambiguous code changes and routine internal implementation choices.
- Minor design omissions with a safe, conventional interpretation that does not change observable contracts. Mention material assumptions in the result.

## Ask before proceeding with affected work
- Material contradictions between user request, specification, design, and code.
- Breaking public API or data schema changes, destructive migrations, potential data loss.
- Authentication/authorization changes, substantial architecture or dependency choices, or major scope expansion.
- Large implementations: present plan, affected files, compatibility implications, and risks for approval.

When asking, provide: issue, exact specification/design references, impact, viable options, recommended option, and consequence of deferring. Continue independent unaffected work when safe. Do not quietly edit design documents to resolve discrepancies.
