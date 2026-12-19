# Document structure
Suggested layout: `docs/design/README.md`, `architecture.md`, `components/`, `interfaces/`, `data/`, `diagrams/`, `decisions/`, `history/`, and (when research mode is used) `research/RES-NNNN.md` (with optional PoC under `research/RES-NNNN/poc/`). Consolidate documents for small projects and do not create empty directories.
The README should include a navigation index, design scope, ID locations, and a requirement-ID/label mapping table (without specification paths or links) (or link to `traceability.md` for larger projects).
Use headings such as `## DES-AUTH-001 Authentication strategy`. Keep IDs stable through renaming or relocation, and never reuse retired IDs. Check existing IDs before allocating new ones.
Each design section should include, as applicable, purpose, requirement IDs or labels (never specification paths or links), approach, contracts, dependencies, failure handling, and edge cases.
Use the templates under `assets/templates/` as starting points when creating files: `architecture.md`, `component.md`, `api.md`, `data-model.md`, `adr.md`, `change-history.md`, and `research.md`.
