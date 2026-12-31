export const API_GUIDE_TOPICS = [
  'overview',
  'quickstart',
  'project',
  'assets',
  'textures',
  'layers',
  'cubes',
  'inspect',
  'history',
  'viewport',
  'io',
  'opfs',
  'errors'
] as const;

export type GuideTopic = (typeof API_GUIDE_TOPICS)[number];

export interface GuideExample {
  readonly title: string;
  readonly code: string;
}

export interface ApiGuideDto {
  readonly apiVersion: string;
  readonly topic: GuideTopic;
  readonly availableTopics: readonly GuideTopic[];
  readonly title: string;
  readonly summary: string;
  readonly markdown: string;
  readonly examples: readonly GuideExample[];
}

interface GuideEntry {
  readonly title: string;
  readonly summary: string;
  readonly markdown: string;
  readonly examples: readonly GuideExample[];
}

export function isGuideTopic(value: unknown): value is GuideTopic {
  return typeof value === 'string' && (API_GUIDE_TOPICS as readonly string[]).includes(value);
}

const GUIDE_ENTRIES: Readonly<Record<GuideTopic, GuideEntry>> = {
  overview: {
    title: 'cube-edit Operation API Overview',
    summary:
      'Programmatic window.cubeEdit facade for AI agents to inspect state, create categorized voxel assets, batch-place geometry, review screenshots, and export/persist projects.',
    markdown: [
      '# cube-edit Operation API (`window.cubeEdit`)',
      '',
      'All methods return `{ ok: true, data }` on success or `{ ok: false, error: { code, message, details? } }` on failure. Expected errors never throw.',
      '',
      '## Coordinate System & Domain Rules',
      '- **Handedness**: Y-up right-handed coordinate system (`1 cell = 1 unit`).',
      '- **Valid coordinates**: Integers `0 <= x < maxSize.x`, `0 <= y < maxSize.y`, `0 <= z < maxSize.z`.',
      '- **Grid size**: Each axis is an integer in `1..64`.',
      '- **Shapes**: `\'cube\'` or `\'prism\'` (right isosceles triangle base `1:1:√2`, height `1`).',
      '- **Rotation**: Asset-level Euler `\'XYZ\'` in degrees `{ x, y, z }`, each in `0 | 90 | 180 | 270`, pivoted at cell center `(0, 0, 0)`.',
      '- **Opacity**: Finite number `0..100` (integers rounded).',
      '- **Color**: 6-digit hex string `#rrggbb`.',
      '- **Textures**: Optional. PNG/JPEG/WebP up to 5MB via base64, data URL, `Uint8Array`, or `Blob`. External URLs are forbidden.',
      '- **History**: Undo stack keeps up to `50` entries. Group multi-step generation inside `history.batch()`.',
      '',
      '## Recommended AI Workflow',
      '1. Call `getCapabilities()` and `project.getInfo()` to check grid bounds and OPFS availability.',
      '2. Optionally call `project.create({ size, name, includeDefaultAsset: false, dimInactiveLayers: false })` (runs immediately without confirm dialogs).',
      '3. Create categorized color-coded assets (`assets.createBatch`, `assets.create`, `assets.duplicate(id, patch)`, `assets.ensureVariant`) using semantic `prismOrientation` presets when placing prisms.',
      '4. Wrap bulk placement inside `history.batch(() => { ... }, { label })` using `cubes.fillBox` (including `pattern`), `cubes.fillHollowBox`, `cubes.drawLine`, `cubes.copyBox` / `cubes.moveBox` (including `mirror`/`rotateY`), and `cubes.set` (with optional `origin`/`mirror`/`rotateY`).',
      '5. Run `inspect.checkIntegrity({ groundY: 0, anchorAxes, connectivity })` to verify zero floating clusters, zero unintended overlaps, and zero unused assets (`assets.pruneUnused()`).',
      '6. Inspect multiple angles in one call via `await viewport.captureViews([...])` (with `preset`, `camera` + `fov`, or `frameBounds`; each captured view returns its applied `camera` for easy fine-tuning).',
      '7. Persist or export via `opfs.saveProject()`, `io.exportJson()`, or `io.exportGlb()`.',
      '',
      '## Detailed Topics',
      `Call \`window.cubeEdit.getGuide(topic)\` with one of: ${API_GUIDE_TOPICS.map((t) => `\`${t}\``).join(', ')}.`
    ].join('\n'),
    examples: [
      {
        title: 'Inspect capabilities and current project',
        code: [
          'const caps = window.cubeEdit.getCapabilities();',
          'const info = window.cubeEdit.project.getInfo();',
          'console.log(caps.data, info.data);'
        ].join('\n')
      }
    ]
  },
  quickstart: {
    title: 'Quickstart: Generate a Simple Voxel Scene',
    summary: 'End-to-end example creating a project, categorized assets, geometry in a single Undo batch, screenshot check, and GLB export.',
    markdown: [
      '# Quickstart',
      '',
      'Always check `res.ok` before reading `res.data`. Wrapping placement calls inside `history.batch()` lets the user undo the whole generation in one step and rolls back everything if any step fails.'
    ].join('\n'),
    examples: [
      {
        title: 'Create a 16x12x16 room with ground, walls, and a sloped rock',
        code: [
          'const api = window.cubeEdit;',
          'api.project.create({ size: { x: 16, y: 12, z: 16 }, name: "DemoMap" });',
          '',
          'const gen = api.history.batch(() => {',
          '  const ground = api.assets.create({ name: "Ground", color: "#5ec269" });',
          '  const wall = api.assets.create({ name: "Wall", color: "#8c8c8c" });',
          '  const rock = api.assets.create({ name: "Rock", color: "#666666", shape: "prism", rotation: { y: 90 } });',
          '  if (!ground.ok || !wall.ok || !rock.ok) return { ok: false };',
          '',
          '  api.cubes.fillBox({ min: { x: 0, y: 0, z: 0 }, max: { x: 15, y: 0, z: 15 }, assetId: ground.data.id });',
          '  api.cubes.fillHollowBox({ min: { x: 2, y: 1, z: 2 }, max: { x: 13, y: 4, z: 13 }, assetId: wall.data.id, includeFloor: false });',
          '  api.cubes.set({ cubes: [{ x: 6, y: 1, z: 6, assetId: rock.data.id }] });',
          '  return { ok: true };',
          '}, { label: "Generate DemoMap" });',
          '',
          'api.viewport.setCameraPreset("isometric");',
          'const shot = await api.viewport.captureScreenshot({ width: 512, height: 512 });',
          'console.log(gen, shot.ok ? shot.data.dataUrl.slice(0, 48) : shot.error);'
        ].join('\n')
      }
    ]
  },
  project: {
    title: 'Project API (`window.cubeEdit.project`)',
    summary: 'Inspect project summary metrics and initialize new projects without modal dialogs.',
    markdown: [
      '# Project API',
      '',
      '- `project.getInfo()` → `{ projectId, projectName, maxSize, isDirty, activeLayerId, selectedAssetId, activeTool, dimInactiveLayers, canUndo, canRedo, totalCubeCount, layerCounts }`.',
      '- `project.create({ size: { x, y, z }, name?, includeDefaultAsset?, dimInactiveLayers? })` → Resets editor state immediately (no discard confirmation dialog) and resets the 3D slice grid. Defaults: `includeDefaultAsset: true`, `dimInactiveLayers: true`. Pass `includeDefaultAsset: false` to start with 0 assets (`selectedAssetId: null`) and `dimInactiveLayers: false` to render all layers at full opacity. Cannot be called inside `history.batch()`.'
    ].join('\n'),
    examples: [
      {
        title: 'Create a 32x16x32 project ready for clean AI generation',
        code: 'const res = window.cubeEdit.project.create({ size: { x: 32, y: 16, z: 32 }, name: "Cliff", includeDefaultAsset: false, dimInactiveLayers: false });'
      }
    ]
  },
  assets: {
    title: 'Assets API (`window.cubeEdit.assets`)',
    summary: 'Manage categorized voxel palettes (color, opacity, shape, 90° rotation, custom keys key0..key5).',
    markdown: [
      '# Assets API',
      '',
      '- `assets.list()` / `assets.get(assetId)` → Each `AssetDto` includes `cubeCount` (and alias `placedCount`) summed across all layers.',
      '- `assets.create({ name, color?, opacity?, shape?, rotation?, prismOrientation?, keys?, select? })` → Returns full `AssetDto` with generated `id`.',
      '- `assets.createBatch(items, { select? })` → Atomic pre-validated bulk creation from a keyed object `{ key: CreateAssetInput }` or array `[{ key?, ...CreateAssetInput }]` in a single Undo step (`history.batch()` compatible). Returns `{ assets: AssetDto[], byKey: Record<string, AssetDto> }`.',
      '- `assets.update(assetId, patch)` → Partial update (`name`, `color`, `opacity`, `shape`, `rotation` or `prismOrientation`, `keys`). Returns `AssetDto`.',
      '- `assets.duplicate(assetId, patch?)` → Clones all properties (including texture refcount) right below the source asset in a single Undo step. Optional `patch` overrides `name`, `color`, `opacity`, `shape`, `rotation` / `prismOrientation`, `keys`, and/or `select` (defaults to `true`; pass `select: false` to preserve `selectedAssetId`). Returns `AssetDto`.',
      '- `assets.ensureVariant(baseAssetId, { shape?, rotation?, prismOrientation?, name?, select? })` → Reuses an existing asset matching identical material (`color`, `opacity`, `textureId`, `keys`) and target shape/rotation (`created: false`), or duplicates one in a single Undo step (`created: true`). Returns `{ asset: AssetDto, created: boolean }`.',
      '- `assets.pruneUnused()` → Deletes all assets with `cubeCount === 0` across all layers in a single Undo step (`history.batch()` compatible). Returns `{ deletedCount, deletedAssetIds }`.',
      '- `assets.delete(assetId)` → Removes the asset and all cubes referencing it (Undoable). Returns `{ deletedAssetId, removedCubeCount }`.',
      '- `assets.select(assetId)` → Selects the asset in the editor UI. Returns `{ selectedAssetId }`.',
      '- `assets.setTexture(assetId, input | null)` → Async; see topic `textures`.',
      '',
      '## Prism Base Orientation & `prismOrientation` Presets (12 Semantic Orientations)',
      'At rotation `{ x: 0, y: 0, z: 0 }`, a `prism` fits inside `[-0.5, +0.5]^3` with these 5 face normals:',
      '- Bottom cap: `(0, -1, 0)` (`-Y`), Top cap: `(0, +1, 0)` (`+Y`)',
      '- Back face: `(0, 0, -1)` (`-Z`), Left face: `(-1, 0, 0)` (`-X`)',
      '- Hypotenuse (sloped) face: `(+1/√2, 0, +1/√2)` (facing `+X, +Z`)',
      '',
      'Pass `prismOrientation` instead of `rotation` (mutually exclusive; requires `shape: "prism"`):',
      '| `prismOrientation` | Intended Orientation | Hypotenuse Normal | `rotation` (`XYZ`) |',
      '| --- | --- | --- | --- |',
      '| `corner+x+z` | Vertical corner (`-X, -Z` solid) | `(+X, +Z)` | `{ x: 0, y: 0, z: 0 }` |',
      '| `corner+x-z` | Vertical corner (`-X, +Z` solid) | `(+X, -Z)` | `{ x: 0, y: 90, z: 0 }` |',
      '| `corner-x-z` | Vertical corner (`+X, +Z` solid) | `(-X, -Z)` | `{ x: 0, y: 180, z: 0 }` |',
      '| `corner-x+z` | Vertical corner (`+X, -Z` solid) | `(-X, +Z)` | `{ x: 0, y: 270, z: 0 }` |',
      '| `slope+z` | Roof / ramp sloping down toward `+Z` | `(0, +Y, +Z)` | `{ x: 0, y: 0, z: 90 }` |',
      '| `slope-z` | Roof / ramp sloping down toward `-Z` | `(0, +Y, -Z)` | `{ x: 0, y: 180, z: 90 }` |',
      '| `slope+x` | Roof / ramp sloping down toward `+X` | `(+X, +Y, 0)` | `{ x: 270, y: 0, z: 0 }` |',
      '| `slope-x` | Roof / ramp sloping down toward `-X` | `(-X, +Y, 0)` | `{ x: 90, y: 180, z: 0 }` |',
      '| `invertedSlope+z` | Overhang / eave sloping under toward `+Z` | `(0, -Y, +Z)` | `{ x: 0, y: 0, z: 270 }` |',
      '| `invertedSlope-z` | Overhang / eave sloping under toward `-Z` | `(0, -Y, -Z)` | `{ x: 0, y: 180, z: 270 }` |',
      '| `invertedSlope+x` | Overhang / eave sloping under toward `+X` | `(+X, -Y, 0)` | `{ x: 90, y: 0, z: 0 }` |',
      '| `invertedSlope-x` | Overhang / eave sloping under toward `-X` | `(-X, -Y, 0)` | `{ x: 270, y: 180, z: 0 }` |'
    ].join('\n'),
    examples: [
      {
        title: 'Bulk-create palette with createBatch and prismOrientation',
        code: [
          'const res = window.cubeEdit.assets.createBatch({',
          '  floor: { name: "Floor", color: "#cabfa9" },',
          '  roofSouth: { name: "Roof South", color: "#b85c38", shape: "prism", prismOrientation: "slope+z" }',
          '}, { select: false });',
          'if (res.ok) {',
          '  const { floor, roofSouth } = res.data.byKey;',
          '  console.log(floor.id, roofSouth.id, res.data.assets.length);',
          '}'
        ].join('\n')
      }
    ]
  },
  textures: {
    title: 'Textures API (`window.cubeEdit.assets.setTexture`)',
    summary: 'Attach or clear optional PNG/JPEG/WebP textures up to 5MB without external URL fetches.',
    markdown: [
      '# Textures API',
      '',
      '- `await assets.setTexture(assetId, { fileName, data })` attaches a texture.',
      '- `await assets.setTexture(assetId, null)` clears the texture and releases its reference safely.',
      '- Allowed `data` types: pure base64 string, `data:image/(png|jpeg|webp);base64,...`, `Uint8Array`, or `Blob`.',
      '- External URLs (`http://`, `https://`, `file://`, `blob:`) are rejected with `INVALID_ARGUMENT`.',
      '- Validation enforces non-empty data, <= 5MB limit, PNG/JPEG/WebP magic bytes, and image decode check. Async; cannot run inside `history.batch()`.'
    ].join('\n'),
    examples: [
      {
        title: 'Attach a PNG data URL or clear it',
        code: [
          'await window.cubeEdit.assets.setTexture(wallId, { fileName: "brick.png", data: "data:image/png;base64,..." });',
          'await window.cubeEdit.assets.setTexture(wallId, null);'
        ].join('\n')
      }
    ]
  },
  layers: {
    title: 'Layers API (`window.cubeEdit.layers`)',
    summary: 'Create, rename, toggle visibility, reorder, switch active, dim inactive, and delete layers.',
    markdown: [
      '# Layers API',
      '',
      '- `layers.list()` → Returns `{ id, name, visible, cubeCount }[]`.',
      '- `layers.create({ name?, visible?, select? })`',
      '- `layers.rename(layerId, name)`',
      '- `layers.setVisibility(layerId, visible)`',
      '- `layers.reorder(layerId, { direction: "up" | "down" } | { index: number })`',
      '- `layers.delete(layerId)` → Refuses deleting the last remaining layer (`LAST_LAYER_DELETE_FORBIDDEN`).',
      '- `layers.setActive(layerId)`',
      '- `layers.setDimInactive(dim)` → Toggles 60% transparency dimming on inactive layers.'
    ].join('\n'),
    examples: [
      {
        title: 'Create a Props layer without switching active layer',
        code: 'const props = window.cubeEdit.layers.create({ name: "Props", visible: true, select: false });'
      }
    ]
  },
  cubes: {
    title: 'Cubes API (`window.cubeEdit.cubes`)',
    summary: 'Query with filters and perform strict-atomic bulk voxel placement/clearing with shape primitives.',
    markdown: [
      '# Cubes API',
      '',
      '- `cubes.get({ layerId?, bounds?: { min, max }, assetId? })` → Pass `layerId: "all"` to query across all layers. Always filter on large maps to avoid huge payloads. Returns `{ count, cubes: PlacedCubeDto[] }`.',
      '- `cubes.set({ layerId?, cubes: [{ x, y, z, assetId }, ...], origin?, mirror?, rotateY?, autoCreateVariants? })` → Atomic pre-validation; optional `origin` (`{ x, y, z }`), `mirror` (`"x" | "z"`), `rotateY` (`0 | 90 | 180 | 270`), and `autoCreateVariants` (default `true`) apply local bounding-box `mirror` → `rotateY` + `origin` offset in a single Undo step. Returns `{ layerId, changedCount }`.',
      '- `cubes.remove({ layerId?, coords: [{ x, y, z }, ...] })` → Returns `{ layerId, removedCount }`.',
      '- `cubes.fillBox({ layerId?, min, max, assetId, pattern?, altAssetId? })` → Optional `pattern` (`"solid"` | `"checker"` | `"stripeX"` | `"stripeY"` | `"stripeZ"`, default `"solid"`) with `altAssetId` (required for non-solid patterns). Returns `{ layerId, changedCount }`.',
      '- `cubes.fillHollowBox({ layerId?, min, max, assetId, includeFloor?, includeCeiling? })` (defaults: `includeFloor: true`, `includeCeiling: false`) → Returns `{ layerId, changedCount }`.',
      '- `cubes.drawLine({ layerId?, from, to, assetId })` → Deterministic 3D integer line inclusive of both endpoints (single Undo step). Returns `{ layerId, changedCount, pointCount }`.',
      '- `cubes.copyBox({ sourceLayerId?, targetLayerId?, min, max, offset, skipEmpty?, mirror?, rotateY?, autoCreateVariants? })` → Copies a box using a pre-read source snapshot (safe for overlapping regions and cross-layer copies; `skipEmpty` defaults to `true`; optional `mirror`: `"x" | "z"` and `rotateY`: `0 | 90 | 180 | 270` applied in `mirror` → `rotateY` order; `autoCreateVariants` defaults to `true` to reuse/create transformed `prism` variants automatically). Returns `{ sourceLayerId, targetLayerId, changedCount }`.',
      '- `cubes.moveBox({ sourceLayerId?, targetLayerId?, min, max, offset, skipEmpty?, mirror?, rotateY?, autoCreateVariants? })` → Atomic move counterpart to `copyBox`: snapshots source box, clears vacated source cells, and places transformed cells at `offset` in a single Undo step (safe for overlaps and cross-layer moves). Returns `{ sourceLayerId, targetLayerId, movedCount, changedCount }`.',
      '- `cubes.clearBox({ layerId?, min, max })` → Returns `{ layerId, removedCount }`.',
      '- `cubes.clearLayer({ layerId? })` → Returns `{ layerId, removedCount }`.',
      '',
      'When `layerId` is omitted, the active layer is used. When `layerId` is explicitly specified, writing to inactive or hidden layers is permitted.'
    ].join('\n'),
    examples: [
      {
        title: 'Fill patterned ground, place rotated local furniture, and move a box',
        code: [
          'window.cubeEdit.cubes.fillBox({ min: { x: 0, y: 0, z: 0 }, max: { x: 15, y: 0, z: 15 }, assetId: groundA, pattern: "checker", altAssetId: groundB });',
          'window.cubeEdit.cubes.set({ origin: { x: 4, y: 1, z: 3 }, rotateY: 90, cubes: [{ x: 0, y: 0, z: 0, assetId: lampId }, { x: 1, y: 0, z: 0, assetId: baseId }] });',
          'window.cubeEdit.cubes.moveBox({ min: { x: 4, y: 1, z: 3 }, max: { x: 5, y: 2, z: 4 }, offset: { x: 2, y: 0, z: 0 }, rotateY: 90 });'
        ].join('\n')
      }
    ]
  },
  inspect: {
    title: 'Inspect & Integrity Diagnostics API (`window.cubeEdit.inspect`)',
    summary: 'Read-only structural integrity checks for floating clusters, cross-layer overlaps, unused assets, and bounds.',
    markdown: [
      '# Inspect API',
      '',
      '- `inspect.checkIntegrity({ groundY?, anchorAxes?, checkLayerOverlaps?, connectivity? })` → Read-only diagnostics:',
      '  - `groundY`: Integer ground plane Y coordinate (default `0`, within `0..maxSize.y - 1`).',
      '  - `anchorAxes`: Optional array of boundary walls (`"minX" | "maxX" | "minZ" | "maxZ"`, default `[]`) treated as structural anchors in addition to `y === groundY` (useful for 2-wall cutaway rooms with wall-mounted fixtures or ceiling beams).',
      '  - `checkLayerOverlaps`: Boolean (default `true`) to detect identical `(x, y, z)` coordinates occupied on multiple layers.',
      '  - `connectivity`: Neighborhood adjacency mode `6 | 18 | 26` (default `6`: face-only; `18`: face + edge for planar diagonals; `26`: face + edge + vertex for 3D `drawLine` diagonals).',
      '  - Returns `{ isClean, floatingClusters: [{ cubeCount, coords, bounds }], layerOverlaps: [{ coord, layerIds }], unusedAssetIds, bounds: { all, byLayer } }`.'
    ].join('\n'),
    examples: [
      {
        title: 'Verify a 2-wall cutaway room has zero floating blocks, overlaps, or unused assets',
        code: 'const report = window.cubeEdit.inspect.checkIntegrity({ groundY: 0, anchorAxes: ["minX", "minZ"] });\nconsole.log(report.data);'
      }
    ]
  },
  history: {
    title: 'History & Batch API (`window.cubeEdit.history`)',
    summary: 'Undo/Redo control and synchronous transaction batching with automatic rollback.',
    markdown: [
      '# History & Batch API',
      '',
      '- `history.undo()` / `history.redo()` → Returns `{ undone/redone, canUndo, canRedo }`.',
      '- `history.batch(fn, { label? })` → Runs synchronous edit calls in one transaction. On success, all commands collapse into a single Undo entry. If any call fails (`ok: false`) or throws, every change inside the batch is rolled back completely.',
      '- Nested `history.batch()` calls, `project.create()`, `history.undo()/redo()`, and async APIs (`setTexture`, `captureScreenshot`, `io.*`, `opfs.*`) are rejected inside a batch.'
    ].join('\n'),
    examples: [
      {
        title: 'Group asset creation and placement into one Undo step',
        code: [
          'const res = window.cubeEdit.history.batch(() => {',
          '  const rock = window.cubeEdit.assets.create({ name: "Rock", color: "#666666" });',
          '  if (!rock.ok) return rock;',
          '  return window.cubeEdit.cubes.set({ cubes: [{ x: 3, y: 1, z: 3, assetId: rock.data.id }] });',
          '}, { label: "Add Rock" });'
        ].join('\n')
      }
    ]
  },
  viewport: {
    title: 'Viewport & Screenshot API (`window.cubeEdit.viewport`)',
    summary: 'Move the 3D camera or apply presets and capture rendered PNG screenshots for visual verification.',
    markdown: [
      '# Viewport API',
      '',
      '- `viewport.getCamera()` → `{ position: { x, y, z }, target: { x, y, z }, fov }`.',
      '- `viewport.setCamera({ position, target, fov? })` → Moves immediately without damping delay (`fov` optional finite number in `15..120`, default `50`).',
      '- `viewport.setCameraPreset(preset)` → Resets `fov` to default `50` and moves camera to look toward project center `(maxX/2, maxY/2, maxZ/2)` from:',
      '  - `isometric`: `(+X, +Y, +Z)` looking toward center (`x = 0` is back-left wall, `z = 0` is back-right wall)',
      '  - `front`: `+Z` looking toward `-Z` (`x = 0` is screen left)',
      '  - `back`: `-Z` looking toward `+Z`',
      '  - `left`: `-X` looking toward `+X`',
      '  - `right`: `+X` looking toward `-X`',
      '  - `top`: `+Y` looking straight down `-Y` (slight `+Z` offset so `-Z` is screen up)',
      '- `viewport.frameBounds({ min, max, direction?, padding? })` → Moves camera immediately to frame the bounding box `[min, max + 1]` within current FOV and aspect (`direction` preset or non-zero `{x,y,z}`, default `"isometric"`; `padding` positive finite number, default `1.2`).',
      '- `await viewport.captureScreenshot({ width?, height?, includeGrid?, background?, showAxes? })` → Flushes pending render and returns `{ dataUrl, width, height }` (`width`/`height` integers `64..2048`, default `512`; `includeGrid` default `false`; `background` optional `#rrggbb` or `"transparent"`; `showAxes` default `false` draws RGB world-origin `(0, 0, 0)` axes: X=red, Y=green, Z=blue).',
      '- `await viewport.captureViews(views, { restoreCamera? })` → Captures up to `12` views in one call (each view specifies unique `name`, exactly one of `preset` / `camera` / `frameBounds`, plus screenshot options). Each view is evaluated independently without inheriting FOV changes from earlier views (`camera` without `fov` and `frameBounds` use the initial camera FOV; `preset` resets to `50`). Returns `{ views: [{ name, dataUrl, width, height, camera: { position, target, fov } }] }`. `restoreCamera` defaults to `true` and restores original camera state on both success and failure. Disallowed inside `history.batch()`.',
      '- Returns `VIEWPORT_UNAVAILABLE` if the 3D viewport is not mounted or rendering is unavailable.'
    ].join('\n'),
    examples: [
      {
        title: 'Capture multiple angles in one call and inspect applied camera coordinates',
        code: [
          'const res = await window.cubeEdit.viewport.captureViews([',
          '  { name: "iso", preset: "isometric", width: 1024, height: 768 },',
          '  { name: "desk", frameBounds: { min: { x: 1, y: 0, z: 1 }, max: { x: 9, y: 6, z: 6 } }, width: 1024, height: 768 }',
          ']);',
          'if (res.ok) {',
          '  for (const v of res.data.views) console.log(v.name, v.camera, v.dataUrl.slice(0, 32));',
          '}'
        ].join('\n')
      }
    ]
  },
  io: {
    title: 'Import / Export API (`window.cubeEdit.io`)',
    summary: 'Export/import schemaVersion 2 JSON and export GLB binaries without browser file dialogs.',
    markdown: [
      '# Import / Export API',
      '',
      '- `await io.exportJson({ includeTextures? })` → Returns `{ json, document }` (`includeTextures` defaults to `true`).',
      '- `await io.importJson(jsonStringOrObject)` → Strictly validates (including prototype pollution checks) and loads immediately without confirm dialogs.',
      '- `await io.exportGlb({ format?: "uint8array" | "base64" })` → Exports visible layers only with asset shapes and rotations applied. Empty visible maps return `EXPORT_FAILED`.'
    ].join('\n'),
    examples: [
      {
        title: 'Export JSON and GLB (base64)',
        code: [
          'const jsonRes = await window.cubeEdit.io.exportJson({ includeTextures: true });',
          'const glbRes = await window.cubeEdit.io.exportGlb({ format: "base64" });'
        ].join('\n')
      }
    ]
  },
  opfs: {
    title: 'OPFS Persistence API (`window.cubeEdit.opfs`)',
    summary: 'List, save, load, and delete projects stored locally in Origin Private File System.',
    markdown: [
      '# OPFS API',
      '',
      '- `await opfs.isAvailable()` → `{ available: boolean }`.',
      '- `await opfs.listProjects()` → `{ id, name, maxSize, updatedAt }[]` (no leaked ObjectURLs).',
      '- `await opfs.saveProject({ name?, id? })` → Saves project and clears `isDirty`. Captures 64x64 thumbnail when viewport is mounted (falls back to `null` if unavailable).',
      '- `await opfs.loadProject({ projectId })` → Loads immediately without confirm dialogs.',
      '- `await opfs.deleteProject({ projectId })` → Deletes project; detaches active project if same ID.',
      '- `projectId` must match `/^[a-zA-Z0-9_-]{1,128}$/`. Returns `OPFS_UNAVAILABLE` if unsupported, `PROJECT_NOT_FOUND` if missing.'
    ].join('\n'),
    examples: [
      {
        title: 'Save, list, and reload a project in OPFS',
        code: [
          'const saved = await window.cubeEdit.opfs.saveProject({ name: "MyMap" });',
          'const list = await window.cubeEdit.opfs.listProjects();',
          'if (saved.ok) await window.cubeEdit.opfs.loadProject({ projectId: saved.data.id });'
        ].join('\n')
      }
    ]
  },
  errors: {
    title: 'Error Codes (`ApiErrorCode`)',
    summary: 'Structured error codes returned in `{ ok: false, error: { code, message, details? } }`.',
    markdown: [
      '# Error Codes',
      '',
      '- `INVALID_ARGUMENT` — Invalid type, format, forbidden key (`__proto__`), external texture URL, invalid `topic`/`projectId`, nested/async call in `batch`.',
      '- `OUT_OF_BOUNDS` — Coordinate or project size outside valid integer range.',
      '- `ASSET_NOT_FOUND` — Referenced `assetId` does not exist.',
      '- `LAYER_NOT_FOUND` — Referenced `layerId` does not exist.',
      '- `LAST_LAYER_DELETE_FORBIDDEN` — Attempted to delete the only remaining layer.',
      '- `TEXTURE_INVALID` — Empty, >5MB, invalid base64, unsupported format, or decode failure.',
      '- `VIEWPORT_UNAVAILABLE` — 3D viewport not mounted or screenshot capture failed.',
      '- `OPFS_UNAVAILABLE` — OPFS is not supported or accessible in this environment.',
      '- `PROJECT_NOT_FOUND` — Requested OPFS `projectId` does not exist.',
      '- `INVALID_PROJECT_JSON` — Malformed or schema-invalid JSON on `io.importJson`.',
      '- `EXPORT_FAILED` — GLB export failed (e.g., `EMPTY_MAP`).',
      '- `INTERNAL_ERROR` — Unexpected runtime error caught at API boundary.'
    ].join('\n'),
    examples: [
      {
        title: 'Handle structured API errors',
        code: [
          'const res = window.cubeEdit.cubes.set({ cubes: [{ x: 999, y: 0, z: 0, assetId: "asset-1" }] });',
          'if (!res.ok) console.error(res.error.code, res.error.message, res.error.details);'
        ].join('\n')
      }
    ]
  }
};

export function buildApiGuide(topic: GuideTopic, apiVersion: string): ApiGuideDto {
  const entry = GUIDE_ENTRIES[topic];
  return {
    apiVersion,
    topic,
    availableTopics: [...API_GUIDE_TOPICS],
    title: entry.title,
    summary: entry.summary,
    markdown: entry.markdown,
    examples: entry.examples.map((ex) => ({ ...ex }))
  };
}
