# Implementation workflow

## New implementation
- Discover repository structure, project instructions, requirements, and design.
- Determine components, dependencies, API/data contracts, failure behavior, and necessary tests.
- Obtain approval for large or consequential changes, then implement incrementally and verify.

## CHG-ID implementation
- Resolve change ID, design IDs, file paths, specification references, and change rationale.
- Compare requested design with existing code and Git history. Avoid reimplementing already present functionality.
- Determine required changes and downstream dependencies. Break into coherent increments when useful, but keep the CHG-ID association.
- Partial implementation is allowed if necessary; clearly identify what remains and why.
- Never maintain a parallel completion status (nor update any legacy `pending.md`). Git is authoritative for implementation history.

## Bug fix
- Use this mode directly only for localized defects with a clear root cause and valid specs/designs; when the cause is unclear, specs/designs may be affected, or a formal investigation record is needed, route to `mk-fix` first.
- When implementing an `mk-fix` handoff, read `docs/issues/<id>/fix-plan.md` and confirm explicit `Execution approval` for the approved scope before editing code.
- Reproduce or otherwise establish the reported defect when feasible.
- Read relevant requirements/design; isolate root cause; make the smallest sufficient change.
- Add a regression test where feasible; run affected tests and broader checks proportional to risk.
- If fixing the defect requires a significant design change, stop that part and request design clarification.

## Scope classification
- **Required:** directly mandated by specification/design.
- **Related:** indispensable to implement required changes correctly.
- **Optional:** improvements not required; propose separately.
- **Out of scope:** unrelated work; do not modify.
