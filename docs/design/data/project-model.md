# データモデル設計 (Data Model Design)

## DES-DATA-001 プロジェクト・空間・座標系モデル
Requirement IDs or labels: `FR-001`, `FR-004`, `FR-011`, `NFR-001`, `NFR-004`, `R002:FR-001`, `R002:FR-002`, `R002:FR-010`, `R003:FR-001`, `R003:FR-003`

### Attributes/types/constraints
```ts
export interface GridSize {
  readonly x: number; // integer: 1..64
  readonly y: number; // integer: 1..64
  readonly z: number; // integer: 1..64
}

export interface GridCoord {
  readonly x: number; // integer: 0..(maxSize.x - 1)
  readonly y: number; // integer: 0..(maxSize.y - 1)
  readonly z: number; // integer: 0..(maxSize.z - 1)
}

/** Canonical map key formatted as `${x},${y},${z}` */
export type CoordKey = string;

export type AssetId = string;
export type LayerId = string;

export interface CubeLayer {
  readonly id: LayerId;
  name: string;         // e.g. "Layer 1"
  visible: boolean;     // true by default
}

export interface ProjectMetadata {
  readonly id: string | null;       // UUID when saved in OPFS; null for unsaved project
  readonly name: string;            // non-empty display name, default "Untitled"
  readonly updatedAt: string | null; // ISO 8601 timestamp of last OPFS save
}

export interface ProjectData {
  readonly meta: ProjectMetadata;
  readonly maxSize: GridSize;
  readonly assets: Map<AssetId, CubeAsset>;
  readonly assetOrder: AssetId[]; // preserves Left Asset Area display order
  readonly layers: Map<LayerId, CubeLayer>;
  readonly layerOrder: LayerId[]; // preserves layer stacking / display order (minimum 1)
  readonly layerCubes: Map<LayerId, Map<CoordKey, AssetId>>; // per-layer map: same (x,y,z) allowed across layers (R003:FR-001)
}
```

- **座標系および1unitスナップ規則**:
  - 3D空間は右手座標系（Three.js標準: `+X` 右、`+Y` 上、`+Z` 手前）を採用する。
  - 有効なグリッドセル座標は整数 `(x, y, z)` であり、`0 <= x < maxSize.x`、`0 <= y < maxSize.y`、`0 <= z < maxSize.z` を満たす。
  - 1辺 `1unit` のキューブをセル `(x, y, z)` に描画する際のワールド中心座標は `(x + 0.5, y + 0.5, z + 0.5)` とする。これによりグリッド境界線が整数座標 `0, 1, ..., maxSize` に一致し、ワールド座標 `p` から `Math.floor(p.axis)` で一意にセル座標へ逆変換できる。
- **サイズ制約と初期値**:
  - 各軸最小値 `1`、最大値 `64` の整数のみ許可する。
  - アプリ起動時のデフォルトプロジェクトは `maxSize = { x: 16, y: 16, z: 16 }` とする。

### Relationships
- `ProjectData.layerCubes` は `LayerId` ごとに独立した `Map<CoordKey, AssetId>` を保持する。同一レイヤー内では1座標1キューブ制約（`FR-011`）を維持しつつ、異なるレイヤー間では同一座標 `(x, y, z)` への重ね描きが可能である（`R003:FR-001`）。

### Integrity/migration
- プロジェクトには常に **1件以上** のレイヤーが存在し、`layerOrder.length >= 1` かつ `activeLayerId` は必ず `layers` 内に存在する（`R003:FR-001`, `R003:FR-003`）。
- すべての配置済み `layerCubes` の値 `AssetId` は `ProjectData.assets` に、キー `LayerId` は `ProjectData.layers` に必ず存在しなければならない（参照整合性不変条件）。
- アセット削除時は、同一トランザクション（Undo可能コマンド）内で全レイヤーから該当 `AssetId` を持つエントリを削除する。
- レイヤー削除時は、同一トランザクション（Undo可能コマンド）内で該当レイヤー定義と所属キューブを削除する。

---

## DES-DATA-002 キューブアセットおよびテクスチャ参照モデル
Requirement IDs or labels: `FR-007`, `FR-009`, `FR-016`, `NFR-002`, `NFR-004`, `R004:FR-001`, `R004:FR-002`, `R004:FR-003`, `R004:NFR-003`

### Attributes/types/constraints
```ts
export interface TextureRef {
  readonly id: string;          // unique texture resource ID
  readonly fileName: string;    // original file name for UI display
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly byteSize: number;    // <= 5 * 1024 * 1024 (5MB)
  readonly objectUrl: string;   // blob:... created via URL.createObjectURL
}

export type CubeAssetKeyName = 'key0' | 'key1' | 'key2' | 'key3' | 'key4' | 'key5';
export type CubeAssetKeys = Record<CubeAssetKeyName, string>; // each string: 0..128 chars, default ""

export type AssetShape = 'cube' | 'prism';
export type RightAngleDegrees = 0 | 90 | 180 | 270;

export interface AssetRotation {
  readonly x: RightAngleDegrees;
  readonly y: RightAngleDegrees;
  readonly z: RightAngleDegrees;
}

export interface CubeAsset {
  readonly id: AssetId;
  name: string;                 // e.g. "Cube 1" (editable or auto-numbered)
  color: string;                // normalized 6-digit HEX "#rrggbb"
  opacity: number;              // integer 0..100 (%)
  texture: TextureRef | null;   // null when solid color only
  keys: CubeAssetKeys;          // free-form custom metadata fields key0..key5 (FR-016)
  shape: AssetShape;            // 'cube' (default) | 'prism' (R004:FR-002)
  rotation: AssetRotation;      // 90-deg steps around local center (0,0,0), Euler 'XYZ' (R004:FR-003)
}
```

- **初期アセット（起動時・新規プロジェクト時）**:
  - 起動直後から即配置できるよう、初期状態でデフォルトアセットを1件以上（例: `Default White` `#ffffff`, `opacity: 100`, `texture: null`, `keys: { key0: '', ..., key5: '' }`, `shape: 'cube'`, `rotation: { x: 0, y: 0, z: 0 }`）自動生成し、選択状態にする。
- **形状・回転の性質 (`R004:FR-002`, `R004:FR-003`, `ADR-0006`)**:
  - `shape` は `'cube'`（`1×1×1` 立方体）または `'prism'`（上下面が `1:1:√2` の直角二等辺三角形、高さ `1` の三角柱）をとる。
  - `rotation` は X / Y / Z 各軸について離散値 `{0, 90, 180, 270}`（度）を保持し、セル中心 `(0, 0, 0)` を回転中心としてオイラー順 `'XYZ'` で適用する（`cube` / `prism` 共通）。
  - コマンド履歴およびスナップショット間では `{ ...rotation }` をシャローコピーして参照汚染を防ぐ。
- **カスタムキー（`key0`〜`key5`）の性質 (`FR-016`)**:
  - `keys` は3D描画マテリアルへ影響しない純粋な文字列メタデータであり、各キー最大 `128` 文字・空文字許容とする。
  - 将来のセーブ/ロード（`NFR-004`）でそのままJSONシリアライズ可能であり、コマンド履歴およびスナップショット間ではシャローコピー（`{ ...keys }`）して参照汚染を防ぐ。
- **色・テクスチャ・不透明度の合成規則**:
  - `texture === null` の場合: `color` の単色＋`opacity / 100` の不透明度。
  - `texture !== null` の場合: `texture` 画像に対し `color` を乗算ティントとして適用し、`opacity / 100` で透過する（デフォルト `#ffffff` なら画像原色そのまま表示）。

### Relationships
- `CubeAsset` と配置済みキューブ（`ProjectData.cubes`）は **1対多の参照共有関係** とする。アセットのプロパティ変更時はIDが変わらず内容のみ更新されるため、マップ上で同アセットを参照する全キューブへ即時反映される。

### Integrity/migration
- **テクスチャ検証ルール (`NFR-002`)**:
  1. `file.size <= 5 * 1024 * 1024`（5MB以下）。`0` バイトまたは超過は拒否。
  2. MIMEタイプおよびマジックバイト（PNG: `89 50 4E 47`, JPEG: `FF D8 FF`, WebP: `RIFF....WEBP`）を検証し、`image/png` / `image/jpeg` / `image/webp` のみ許可する。
  3. `URL.createObjectURL(file)` 後、実際に画像デコード（`HTMLImageElement.decode()` または `createImageBitmap`）に成功した場合のみ適用し、破損画像は拒否して即 `revokeObjectURL` する。
- **ObjectURL および元バイナリライフサイクル管理（Undo/Redo・OPFS/JSON 連携）**:
  - `TextureAssetManager` が `TextureRef.id` ごとの参照元（現在の `assets` 内参照 ＋ Undo/Redo `Command` 履歴内スナップショット参照）をカウント管理すると同時に、OPFS バイナリ保存および JSON Base64 埋め込み用に元の `Blob` を保持する（`getBlob(textureId): Blob | null`, `loadFromBlob(blob, fileName, mimeType)`）。
  - アセット変更や削除を行っても、履歴（最大50件）に残っている間は `objectUrl` と `Blob` を維持し、Undo/Redo での即時復元を保証する。履歴から追い出され参照カウントが `0` になった時点で `URL.revokeObjectURL` および `Blob` 参照破棄を実行しメモリリークを防ぐ（`R002:NFR-004`）。

---

## DES-DATA-003 エディタ状態・コマンド履歴モデル
Requirement IDs or labels: `FR-005`, `FR-006`, `FR-008`, `FR-010`, `FR-012`, `FR-013`, `FR-015`

### Attributes/types/constraints
```ts
export type GridPlane = 'XZ' | 'XY' | 'YZ';
export type ToolType = 'brush' | 'bucket' | 'eraser' | 'pick';

export interface ActiveGridState {
  plane: GridPlane;
  /** Offset along plane normal axis: XZ->Y, XY->Z, YZ->X. Clamped to 0..(maxSize[axis]-1) */
  offset: number;
}

export interface EditorUIState {
  projectId: string | null;
  projectName: string;
  isDirty: boolean;
  activeTool: ToolType;
  selectedAssetId: AssetId | null;
  activeLayerId: LayerId;
  dimInactiveLayers: boolean; // true by default; toggled off to preview all layers at 100% asset opacity (R003:FR-006)
  grid: ActiveGridState;
  hoverCoord: GridCoord | null;
  canUndo: boolean;
  canRedo: boolean;
}

export interface EditorCommand {
  readonly label: string;
  execute(project: ProjectData): CommandDiff;
  undo(project: ProjectData): CommandDiff;
  /** Optional hook to release retained TextureRef IDs when evicted from history */
  dispose?(): void;
}
```

### 状態遷移（ER・状態表現）
```mermaid
stateDiagram-v2
    [*] --> Idle: "Startup (16x16x16, Brush, XZ plane offset 0)"
    Idle --> ToolDragging: "PointerDown(Left) on Brush/Eraser"
    ToolDragging --> Idle: "PointerUp(Left) -> Commit Batch Command"
    Idle --> Idle: "PointerDown(Left) on Bucket/Pick -> Immediate Action"
    Idle --> CameraOrbiting: "PointerDown(Middle or Alt+Left)"
    CameraOrbiting --> Idle: "PointerUp"
    Idle --> CameraPanning: "PointerDown(Right or Shift+Middle)"
    CameraPanning --> Idle: "PointerUp"
```

- **テキスト補足**:
  - 左クリック／左ドラッグは常にツール操作専用とし、カメラの回転（中ドラッグ / `Alt`+左ドラッグ）・パン（右ドラッグ / `Shift`+中ドラッグ）と状態を排他分離することで誤配置を防ぐ。
  - `ToolDragging` 中に別ボタンでカメラ操作が開始されないよう、ドラッグ中は他入力を無視し `PointerUp`（または `pointercancel` / ウィンドウフォーカス喪失）で確実にコマンドを確定（Undo単位化）して `Idle` へ戻る。
- **履歴上限**:
  - `undoStack` の最大保持数は `50` 件とする。51件目追加時は最古のコマンドをシフトし `dispose()` を呼んでテクスチャ参照等を解放する。
  - 新規コマンド実行時、`redoStack` 内の全コマンドの `dispose()` を呼んでクリアする。
  - プロジェクトのロード・JSON インポート・新規作成時は `undoStack` / `redoStack` をすべて `dispose()` してクリアする（`R002:FR-002`）。

---

## DES-DATA-004 永続化・JSON/glb シリアライズスキーマ
Requirement IDs or labels: `R002:FR-001`〜`FR-008`, `R002:NFR-002`, `R002:NFR-003`, `R003:FR-005`, `R003:NFR-002`, `R004:FR-005`, `R004:NFR-002`

### 1. OPFS ディレクトリ・ファイル構造 (`ADR-0004`, `ADR-0005`)
```text
<OPFS root>/
└── projects/
    └── <projectId>/              # UUID v4 (内部識別子、同名プロジェクト許容)
        ├── project.json          # OpfsProjectDocument (schemaVersion: 2; 読込時は v1 も自動変換)
        ├── thumbnail.png         # 64x64 PNG プレビュー（未生成時は省略可）
        └── textures/
            └── <textureFileKey>  # テクスチャ画像の元バイナリ (PNG/JPEG/WebP)
```

```ts
export const PROJECT_SCHEMA_VERSION = 2 as const;
export const DEFAULT_LAYER_ID = 'layer-1' as const;
export const DEFAULT_LAYER_NAME = 'Layer 1' as const;

export interface SerializedLayer {
  readonly id: LayerId;
  readonly name: string;
  readonly visible: boolean;
}

export interface SerializedCubeV2 {
  readonly layerId: LayerId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly assetId: AssetId;
}

export interface ProjectSummary {
  readonly id: string;            // UUID
  readonly name: string;
  readonly maxSize: GridSize;
  readonly updatedAt: string;     // ISO 8601
  readonly thumbnailUrl: string | null; // blob:... (ダイアログ終了時に revoke)
}

export interface OpfsTextureEntry {
  readonly fileName: string;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly storageFile: string;   // relative file name under textures/
}

export interface OpfsProjectDocument {
  readonly schemaVersion: 2;
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly maxSize: GridSize;
  readonly layers: ReadonlyArray<SerializedLayer>; // order = stacking order, length >= 1
  readonly assets: ReadonlyArray<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly shape: AssetShape;         // optional on legacy read -> default 'cube'
    readonly rotation: AssetRotation;   // optional on legacy read -> default { x: 0, y: 0, z: 0 }
    readonly texture: OpfsTextureEntry | null;
  }>;
  readonly cubes: ReadonlyArray<SerializedCubeV2>;
}
```

### 2. JSON Export / Import スキーマ v2（v1 後方互換・shape/rotation 後方互換） (`R002:FR-005`〜`FR-007`, `R003:FR-005`, `R003:NFR-002`, `R004:FR-005`, `R004:NFR-002`)
```ts
export type ExportedTexture =
  | {
      readonly fileName: string;
      readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
      readonly dataBase64: string; // Base64 payload (without data: prefix)
    }
  | {
      readonly fileName: string;   // embedTextures === false 時
    };

export interface ProjectExportJsonV2 {
  readonly schemaVersion: 2;
  readonly projectName: string;
  readonly maxSize: GridSize;
  readonly layers: ReadonlyArray<SerializedLayer>; // array order = layer stacking order
  readonly assets: ReadonlyArray<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly shape: AssetShape;
    readonly rotation: AssetRotation;
    readonly texture: ExportedTexture | null;
  }>;
  readonly cubes: ReadonlyArray<SerializedCubeV2>;
}
```
- **検証・マイグレーション不変条件 (`R002:NFR-003`, `R003:NFR-002`, `R004:NFR-002`)**:
  - `schemaVersion === 2` および旧 `schemaVersion === 1` を受け入れる（それ以外は `UNSUPPORTED_SCHEMA_VERSION`）。
  - `schemaVersion === 1` 読込時は自動的に `layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }]` を生成し、全キューブへ `layerId: 'layer-1'` を付与して変換する。
  - `schemaVersion === 2` では `layers` が1件以上・`id` 非空一意・`name` 非空・`visible` boolean であることを検証し、`cubes` の各 `layerId` が `layers` 内に存在し、かつ `(layerId, x, y, z)` が重複しないことを検証する（異なる `layerId` 間での同座標重複は許可）。
  - 各アセットの `shape` / `rotation` は `undefined`（省略）の場合のみ `'cube'` / `{ x: 0, y: 0, z: 0 }` を補完する。`shape` が `'cube' | 'prism'` 以外、または `rotation` がプレーンオブジェクトでない・`x/y/z` のいずれかが `{0, 90, 180, 270}` 以外の値である場合は `INVALID_ASSET` エラーで全面拒否する。
  - `maxSize`（各軸 `1..64` 整数）、`assets`（`id` 非空一意、`color` `#rrggbb`、`opacity` `0..100`、`keys` 各128文字）、埋め込み Base64 画像（5MB上限・デコード検証）、危険キー（`__proto__`, `constructor`, `prototype`）検査は維持する。

### 3. glb Export データマッピング (`R002:FR-008`, `R003:FR-005`, `R004:FR-005`)
- **対象レイヤー**: `visible === true` のレイヤーのみを出力対象とし、非表示レイヤーは除外する。
- **不透明度**: 非アクティブレイヤーの編集用透過（`0.4`）は適用せず、各アセット本来の `opacity / 100` で出力する。
- **座標系・スケール・形状・回転・メッシュ構成**: glTF 2.0 標準の右手系 Y-up、1 セル = `1.0 unit`、セル `(x, y, z)` の中心は `(x + 0.5, y + 0.5, z + 0.5)`。各アセットの `shape`（`cube` / `prism`）に応じた共有基準ジオメトリへ中心 `(0, 0, 0)` 基準のオイラー `'XYZ'` 回転（`asset.rotation`）とセル中心への平行移動を適用し、同一 `AssetId` を参照する表示中レイヤーの全配置オブジェクトを 1 つの結合 `BufferGeometry` / `Mesh` へ統合して `extras` に `{ assetId, assetName, keys }` を出力する。
