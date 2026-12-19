# Research Mode (`mk-design`)

Use for standalone technology investigation, library/option comparisons, feasibility, or compatibility research before committing to a design decision. Research may finish without creating or updating any authoritative design or ADR.

## Workflow
1. **Frame scope:** Define question, decision context, constraints, and success criteria. Check existing `docs/design/research/` reports first; reuse only after verifying freshness and applicability.
2. **Gather evidence:** Inspect relevant local code, manifests/lockfiles, configs, designs, specs, and `docs/reverse/`. For external facts, prioritize official specs, vendor docs, release notes, and primary repos. Never imply live browsing when unavailable, and never leak internal project details in public search queries.
3. **Record provenance:** Capture source title/URL, access date, and version/environment applicability for material external claims. Label unverified, conflicting, or outdated facts explicitly.
4. **Analyze objectively:** Separate **Facts**, **Inferences**, **Alternatives**, **Trade-offs**, **Recommendations**, **Risks**, and **Open questions**. Compare options against explicit criteria (compatibility, maintainability, cost, security, performance, migration effort); distinguish measured data from estimates.
5. **Write report:** Save to `docs/design/research/RES-NNNN.md` (or `RES-<PREFIX>NNNN.md` per `.developer`) using the next unused 4-digit ID and [assets/templates/research.md](../assets/templates/research.md). Preserve existing IDs/reports; cite requirement/design IDs where helpful, without turning the report into an authoritative design.
6. **Follow-ups:** Append a dated revision with updated findings/freshness for the same question; allocate a new ID for a materially different question. Concluding with open questions and no recommendation is valid when evidence is insufficient.
7. **Optional PoC (approval-gated):** Never create or run a PoC without explicit user approval (and separate approval for external effects, cost, or elevated privileges). Isolate approved PoCs under `docs/design/research/RES-NNNN/poc/` (or `RES-<PREFIX>NNNN/poc/`), document setup/cleanup, never alter production files/shared infra/persistent data, record environment/commands/measured results, and never treat a PoC as production validation.
8. **Transition to design:** Present proposed decisions and affected design IDs, obtain explicit user approval, then switch to design mode. Never create ADRs or `CHG-*` entries solely for research.
