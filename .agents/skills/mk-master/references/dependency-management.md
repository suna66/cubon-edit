# Dependency management
- `Depends on: [TASK-0002, TASK-0003]` lists prerequisite tasks, not Epics.
- Validate references, self-dependency, cycles, and canceled or blocked prerequisites. Use `scripts/analyze_dependencies.py` for structural checking.
- For blocked tasks, record a reason and, when known, `Blocked by` references. Completing one dependency only triggers reevaluation; do not blindly change status to ready.
- If a cycle is detected, do not finalize the new dependency; present alternatives to break the cycle.
