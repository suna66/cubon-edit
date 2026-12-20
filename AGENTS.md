# Project Agent Guide

## Project Overview
- **Purpose**: `cube-edit` — a browser-based 3D cube (voxel) level editor designed for beginners.
- **Stack**: `pnpm`, `Vite`, `TypeScript`, `React`, `Tailwind CSS`, `daisyUI` (dark theme), `react-icons`, standalone `Three.js` (`three/webgpu` with WebGL2 fallback; no React Three Fiber), `Vitest` + `happy-dom` + `@testing-library/react`, `Playwright` (devDependency).

## Repository Map
- `app/`: Web application (`package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig.json`).
  - `app/src/model/`: Pure data types, `TextureAssetManager` (validation & ref-counted ObjectURL/Blob store).
  - `app/src/core/`: Pure domain logic (`EditorStore`, `commands`, `ToolEngine`, `GridController`, `InputDispatcher`).
  - `app/src/viewport/`: Standalone Three.js WebGPU viewport (`ThreeViewport`, `CubeMeshManager`, `MaterialRegistry`, `AxisGizmo`, shared `geometry-factory`).
  - `app/src/io/`: Persistence & export/import (`OpfsProjectRepository`, `ProjectJsonCodec`, `project-schema` v2 with v1 migration, `GlbExporter`).
  - `app/src/ui/`: React + daisyUI UI (`AppShell`, `HeaderMenu`, `AssetPanel`, `PropertyPanel`, `LayersPanel`, `ViewportHost`, dialogs, `ToastRegion`).
  - `app/src/i18n/`: English UI dictionary (`en.ts`).
  - `app/tests/`: Vitest unit and `happy-dom` UI tests.
- `docs/`: Specifications (`spec/`), design docs (`design/`), QA docs (`qa/`), issue logs (`issues/`), reviews (`review/`).
- `tasks/`: Backlog and task tracking markdown.
- `.agents/`: Installed agent workflow definitions; do not modify unless explicitly requested.

## Setup and Commands
- **Package Manager**: Use `pnpm` (do not use `npm` or `yarn`).
- **Verified Commands (`app/package.json`)**:
  - Install: `pnpm --dir app install`
  - Develop: `pnpm --dir app dev`
  - Typecheck: `pnpm --dir app run typecheck`
  - Build: `pnpm --dir app run build`
  - Preview: `pnpm --dir app preview`
  - Test: `pnpm --dir app test`
  - Deploy: `pnpm --dir app run deploy` (do not run unless explicitly requested)

## Implementation Rules
- Read relevant source files, configuration, and tests before editing; follow established project patterns and conventions.
- Keep changes focused on the request; avoid unrelated refactors or unrequested dependencies.
- Keep business/domain logic cleanly separated from rendering and DOM code where practical so modules remain maintainable and testable.
- Do not modify generated files or lockfiles unless the task requires it and the reason is stated.

## Testing Rules
- Once a test suite is configured, add or update focused tests for new behavior and bug fixes.
- Run the narrowest relevant tests first, then broader checks (typecheck, lint, build) when feasible.
- Do not weaken, skip, or delete meaningful assertions merely to make tests pass.

## Completion and Safety Rules
- Before reporting completion, run relevant available checks and report explicitly which commands ran, their exact results, and which checks were skipped or unavailable. Never claim unrun checks as passed.
- Clarify behavior-affecting ambiguities before implementing; do not silently invent requirements or contradict confirmed project decisions.
- Do not scaffold the application, install packages, or run destructive commands unless explicitly requested.
- Never expose secrets, `.env` contents, tokens, or personal data.
