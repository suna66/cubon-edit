# データモデル設計 (Data Model Design)

## DES-DATA-001 プロジェクト・空間・座標系モデル
Requirement IDs or labels: `FR-001`, `FR-004`, `FR-011`, `NFR-001`, `NFR-004`, `R002:FR-001`, `R002:FR-002`, `R002:FR-010`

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
  readonly cubes: Map<CoordKey, AssetId>; // 1 cell = at most 1 cube (FR-011)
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
- `ProjectData.cubes` は `CoordKey` を一意キーとし、`AssetId` を値として保持する。同じ `CoordKey` への新規配置は自動的に既存エントリを上書きし、前のキューブを削除する（`FR-011`）。

### Integrity/migration
- すべての配置済み `cubes` の値 `AssetId` は `ProjectData.assets` に必ず存在しなければならない（参照整合性不変条件）。
- アセット削除時は、この不変条件を守るため同一トランザクション（Undo可能コマンド）内で該当 `AssetId` を持つ `cubes` エントリをすべて削除する。

---

## DES-DATA-002 キューブアセットおよびテクスチャ参照モデル
Requirement IDs or labels: `FR-007`, `FR-009`, `FR-016`, `NFR-002`, `NFR-004`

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

export interface CubeAsset {
  readonly id: AssetId;
  name: string;                 // e.g. "Cube 1" (editable or auto-numbered)
  color: string;                // normalized 6-digit HEX "#rrggbb"
  opacity: number;              // integer 0..100 (%)
  texture: TextureRef | null;   // null when solid color only
  keys: CubeAssetKeys;          // free-form custom metadata fields key0..key5 (FR-016)
}
```

- **初期アセット（起動時・新規プロジェクト時）**:
  - 起動直後から即配置できるよう、初期状態でデフォルトアセットを1件以上（例: `Default White` `#ffffff`, `opacity: 100`, `texture: null`, `keys: { key0: '', ..., key5: '' }`）自動生成し、選択状態にする。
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
Requirement IDs or labels: `R002:FR-001`, `R002:FR-002`, `R002:FR-003`, `R002:FR-004`, `R002:FR-005`, `R002:FR-006`, `R002:FR-007`, `R002:FR-008`, `R002:NFR-002`, `R002:NFR-003`

### 1. OPFS ディレクトリ・ファイル構造 (`ADR-0004`)
```text
<OPFS root>/
└── projects/
    └── <projectId>/              # UUID v4 (内部識別子、同名プロジェクト許容)
        ├── project.json          # OpfsProjectDocument (schemaVersion: 1)
        ├── thumbnail.png         # 64x64 PNG プレビュー（未生成時は省略可）
        └── textures/
            └── <textureFileKey>  # テクスチャ画像の元バイナリ (PNG/JPEG/WebP)
```

```ts
export const PROJECT_SCHEMA_VERSION = 1 as const;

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
  readonly schemaVersion: 1;
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly maxSize: GridSize;
  readonly assets: ReadonlyArray<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly texture: OpfsTextureEntry | null;
  }>;
  readonly cubes: ReadonlyArray<{
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly assetId: AssetId;
  }>;
}
```

### 2. JSON Export / Import スキーマ v1 (`R002:FR-005`, `R002:FR-006`, `R002:FR-007`)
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

export interface ProjectExportJsonV1 {
  readonly schemaVersion: 1;
  readonly projectName: string;
  readonly maxSize: GridSize;
  readonly assets: ReadonlyArray<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly texture: ExportedTexture | null;
  }>;
  readonly cubes: ReadonlyArray<{
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly assetId: AssetId;
  }>;
}
```
- **検証・サニタイズ不変条件 (`R002:NFR-003`)**:
  - `schemaVersion === 1` を必須とする。
  - `maxSize` は各軸 `1..64` の整数、`cubes` の各座標は `0..maxSize[axis]-1` の整数かつ `assetId` が `assets` 内に存在することを検証する。重複座標は拒否またはエラーとする。
  - `assets` の各 `id` は非空・一意、`color` は `#rrggbb`、`opacity` は `0..100` 数値、`keys` は `key0`〜`key5` 各最大 `128` 文字（改行除去）。
  - `dataBase64` がある場合は Base64 デコード・MIME/マジックバイト・`5MB` 上限・画像デコード検証を通過しなければならない。
  - `dataBase64` がなく `fileName` のみの場合はテクスチャなし（単色）として復元し、`fileName` を警告リストへ記録する。
  - 危険キー（`__proto__`, `constructor`, `prototype`）を含むオブジェクトや構文違反・スキーマ違反は全面中止（ロールバック）とする。

### 3. glb Export データマッピング (`R002:FR-008`)
- **座標系・スケール**: glTF 2.0 標準の右手系 Y-up、1 キューブ = `1.0 unit`、セル `(x, y, z)` の中心は `(x + 0.5, y + 0.5, z + 0.5)`。
- **メッシュ構成**: 同一 `AssetId` を参照する全配置キューブを 1 つの結合 `BufferGeometry` / `Mesh` へ統合する（ノード名: `asset.name` または `asset.id`）。
- **マテリアル**: `MeshStandardMaterial`（`color`、`opacity / 100`、`opacity < 100` のとき `transparent: true` で glTF `alphaMode: "BLEND"`、`map` テクスチャ）。
- **メタデータ (`extras`)**: 各結合メッシュ（および対応マテリアル）の `userData` 経由で glTF `extras` に `{ assetId, assetName, keys: { key0, key1, key2, key3, key4, key5 } }` を出力する。
