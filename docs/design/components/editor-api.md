# コンポーネント設計: 外部操作 API ファサード (Editor Operation API)

## DES-COMP-007 ブラウザグローバル操作 API (`EditorApi` / `window.cubeEdit`)
Requirement IDs or labels: `R005:FR-001`, `R005:FR-002`, `R005:FR-003`, `R005:FR-004`, `R005:FR-005`, `R005:FR-006`, `R005:FR-007`, `R005:FR-008`, `R005:FR-009`, `R005:FR-010`, `R005:FR-011`, `R005:NFR-001`, `R005:NFR-002`, `R005:NFR-003`, `R005:NFR-004`, `R005:NFR-005`

### Responsibilities
- 本番ビルドを含め常時 `window.cubeEdit` として公開される操作 API ファサード（`EditorApi`）を提供し、AI エージェントや自動化スクリプト（Playwright / Chrome DevTools MCP 等）が `cube-edit` を安定的・高効率に操作できるようにする（`ADR-0007`）。
- 将来の MCP サーバー／ローカルブリッジ層からもそのまま JSON-RPC 的に呼び出せるよう、入出力を純粋 JSON シリアライズ可能データ中心に統一する（テクスチャのバイナリ入力および GLB のバイナリ出力を除く）。
- すべての入力パラメータをドメイン制約およびセキュリティ境界に従って事前検証し、未捕捉例外を投げず構造化結果（`ApiResult<T>`）を返却する。
- 高レベル形状プリミティブ（`fillBox`, `fillHollowBox`, `clearBox`, `clearLayer`）の座標計算および厳格アトミック検証を行い、1 回の呼び出しを単一の `BatchCubeChangeCommand` として `EditorStore` へ適用する。
- 複数の同期編集操作を 1 回の Undo 履歴へ集約し、途中失敗時に全変更をロールバックする `history.batch` トランザクションを提供する。
- `ViewportApiAdapter`（`DES-COMP-004`）・`ProjectJsonCodec`・`GlbExporter`・`OpfsProjectRepository`（`DES-COMP-006`）への統一ファサードを提供し、UI ダイアログを介さず視覚確認および JSON / GLB / OPFS 入出力を完結させる。

### Interfaces and dependencies

#### 共通応答型・エラーコード (`R005:FR-002`)
```ts
export type ApiErrorCode =
  | 'INVALID_ARGUMENT'
  | 'OUT_OF_BOUNDS'
  | 'ASSET_NOT_FOUND'
  | 'LAYER_NOT_FOUND'
  | 'LAST_LAYER_DELETE_FORBIDDEN'
  | 'TEXTURE_INVALID'
  | 'VIEWPORT_UNAVAILABLE'
  | 'OPFS_UNAVAILABLE'
  | 'PROJECT_NOT_FOUND'
  | 'INVALID_PROJECT_JSON'
  | 'EXPORT_FAILED'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: ApiErrorBody };
```

#### 公開名前空間インターフェース (`window.cubeEdit`)
```ts
export type CameraPreset = 'isometric' | 'front' | 'back' | 'left' | 'right' | 'top';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface CameraState {
  readonly position: Vec3;
  readonly target: Vec3;
}

export interface TextureInput {
  readonly fileName: string;
  /** Pure base64, data:image/(png|jpeg|webp);base64,..., Uint8Array, or Blob. External URLs are forbidden. */
  readonly data: string | Uint8Array | Blob;
}

export interface ViewportApiAdapter {
  getCameraState(): CameraState;
  setCameraState(state: CameraState): void;
  setCameraPreset(preset: CameraPreset): CameraState;
  captureScreenshot(options?: {
    readonly width?: number;
    readonly height?: number;
    readonly includeGrid?: boolean;
  }): Promise<string | null>;
  captureThumbnail(size?: number): Promise<Blob | null>;
}

export type GuideTopic =
  | 'overview'
  | 'quickstart'
  | 'project'
  | 'assets'
  | 'textures'
  | 'layers'
  | 'cubes'
  | 'history'
  | 'viewport'
  | 'io'
  | 'opfs'
  | 'errors';

export interface ApiGuideDto {
  readonly apiVersion: string;
  readonly topic: GuideTopic;
  readonly availableTopics: readonly GuideTopic[];
  readonly title: string;
  readonly summary: string;
  readonly markdown: string;
  readonly examples: readonly { readonly title: string; readonly code: string }[];
}

export interface CubeEditApi {
  getCapabilities(): ApiResult<ApiCapabilities>;
  getGuide(topic?: GuideTopic): ApiResult<ApiGuideDto>;
  readonly project: {
    getInfo(): ApiResult<ProjectInfoDto>;
    create(input: { readonly size: GridSize; readonly name?: string }): ApiResult<ProjectInfoDto>;
  };
  readonly assets: {
    list(): ApiResult<readonly AssetDto[]>;
    get(assetId: AssetId): ApiResult<AssetDto>;
    create(input: CreateAssetInput): ApiResult<AssetDto>;
    update(assetId: AssetId, patch: UpdateAssetInput): ApiResult<AssetDto>;
    duplicate(assetId: AssetId): ApiResult<AssetDto>;
    delete(assetId: AssetId): ApiResult<{ readonly deletedAssetId: AssetId; readonly removedCubeCount: number }>;
    select(assetId: AssetId): ApiResult<{ readonly selectedAssetId: AssetId }>;
    setTexture(assetId: AssetId, input: TextureInput | null): Promise<ApiResult<AssetDto>>;
  };
  readonly layers: {
    list(): ApiResult<readonly LayerDto[]>;
    create(input?: { readonly name?: string; readonly visible?: boolean; readonly select?: boolean }): ApiResult<LayerDto>;
    rename(layerId: LayerId, name: string): ApiResult<LayerDto>;
    setVisibility(layerId: LayerId, visible: boolean): ApiResult<LayerDto>;
    reorder(layerId: LayerId, target: { readonly direction: 'up' | 'down' } | { readonly index: number }): ApiResult<readonly LayerDto[]>;
    delete(layerId: LayerId): ApiResult<{ readonly deletedLayerId: LayerId; readonly removedCubeCount: number }>;
    setActive(layerId: LayerId): ApiResult<{ readonly activeLayerId: LayerId }>;
    setDimInactive(dim: boolean): ApiResult<{ readonly dimInactiveLayers: boolean }>;
  };
  readonly cubes: {
    get(filter?: {
      readonly layerId?: LayerId | 'all';
      readonly bounds?: { readonly min: GridCoord; readonly max: GridCoord };
      readonly assetId?: AssetId;
    }): ApiResult<{ readonly count: number; readonly cubes: readonly PlacedCubeDto[] }>;
    set(input: {
      readonly layerId?: LayerId;
      readonly cubes: readonly { readonly x: number; readonly y: number; readonly z: number; readonly assetId: AssetId }[];
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number }>;
    remove(input: {
      readonly layerId?: LayerId;
      readonly coords: readonly GridCoord[];
    }): ApiResult<{ readonly layerId: LayerId; readonly removedCount: number }>;
    fillBox(input: {
      readonly layerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
      readonly assetId: AssetId;
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number }>;
    fillHollowBox(input: {
      readonly layerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
      readonly assetId: AssetId;
      readonly includeFloor?: boolean;
      readonly includeCeiling?: boolean;
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number }>;
    clearBox(input: {
      readonly layerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
    }): ApiResult<{ readonly layerId: LayerId; readonly removedCount: number }>;
    clearLayer(input?: { readonly layerId?: LayerId }): ApiResult<{ readonly layerId: LayerId; readonly removedCount: number }>;
  };
  readonly history: {
    undo(): ApiResult<{ readonly undone: boolean; readonly canUndo: boolean; readonly canRedo: boolean }>;
    redo(): ApiResult<{ readonly redone: boolean; readonly canUndo: boolean; readonly canRedo: boolean }>;
    batch<T>(fn: () => T, options?: { readonly label?: string }): ApiResult<T>;
  };
  readonly viewport: {
    getCamera(): ApiResult<CameraState>;
    setCamera(input: CameraState): ApiResult<CameraState>;
    setCameraPreset(preset: CameraPreset): ApiResult<CameraState>;
    captureScreenshot(options?: {
      readonly width?: number;
      readonly height?: number;
      readonly includeGrid?: boolean;
    }): Promise<ApiResult<{ readonly dataUrl: string; readonly width: number; readonly height: number }>>;
  };
  readonly io: {
    exportJson(options?: { readonly includeTextures?: boolean }): Promise<ApiResult<{ readonly json: string; readonly document: ProjectExportJsonV2 }>>;
    importJson(input: string | Record<string, unknown>): Promise<ApiResult<{ readonly project: ProjectInfoDto; readonly missingTextureFileNames: readonly string[] }>>;
    exportGlb(options?: { readonly format?: 'uint8array' | 'base64' }): Promise<
      ApiResult<
        | { readonly format: 'uint8array'; readonly bytes: Uint8Array; readonly byteLength: number }
        | { readonly format: 'base64'; readonly base64: string; readonly byteLength: number }
      >
    >;
  };
  readonly opfs: {
    isAvailable(): Promise<ApiResult<{ readonly available: boolean }>>;
    listProjects(): Promise<ApiResult<readonly OpfsProjectSummaryDto[]>>;
    saveProject(input?: { readonly name?: string; readonly id?: string }): Promise<ApiResult<OpfsProjectSummaryDto>>;
    loadProject(input: { readonly projectId: string }): Promise<ApiResult<ProjectInfoDto>>;
    deleteProject(input: { readonly projectId: string }): Promise<ApiResult<{ readonly deletedProjectId: string }>>;
  };
}
```
- **依存**: `EditorStore` (`DES-COMP-001`), `TextureAssetManager` (`DES-COMP-001`), `GridController` (`DES-COMP-003`), `ViewportApiAdapter`（`DES-COMP-004` から登録）, `ProjectJsonCodec` / `GlbExporter` / `OpfsProjectRepository` (`DES-COMP-006`)。React や DOM には直接依存せず、`window.cubeEdit` へのアタッチ／デタッチのみ UI 層 (`DES-COMP-005`) で行う。

### Processing and state

#### 1. API 呼び出し・検証・トランザクションの全体フロー
```mermaid
sequenceDiagram
    actor AI as AI Agent (Playwright / MCP / Script)
    participant API as EditorApi (window.cubeEdit)
    participant Store as EditorStore
    participant VP as ThreeViewport / React UI

    AI->>API: history.batch(() => { assets.create(...); cubes.fillBox(...); })
    API->>Store: beginTransaction(label)
    API->>API: Strict pre-validation (bounds, assetId, types, forbidden keys)
    alt All steps valid
        API->>Store: Execute commands (recorded in tx buffer)
        API->>Store: commitTransaction() -> single CompositeCommand in Undo stack
        Store-->>VP: Emit diff/update events (sync UI & 3D scene)
        API-->>AI: { ok: true, data }
    else Any validation or runtime failure
        API->>Store: rollbackTransaction() -> reverse undo & dispose tx commands
        Store-->>VP: Restore pre-batch state
        API-->>AI: { ok: false, error: { code, message, details } }
    end
```
- **テキスト補足**: `EditorApi` はすべての変更操作に先立って入力を完全検証する。`history.batch` 内では `EditorStore` のトランザクションバッファへ子コマンドを蓄積し、全ステップ成功時に 1 件の `CompositeCommand` として Undo スタックへ積む。途中で 1 件でも `{ ok: false }` または例外が発生した場合は、実行済み子コマンドを逆順に `undo()` および `dispose()` して開始前の状態へ完全復元する。

#### 2. 厳格アトミック検証と入力サニタイズ (`R005:FR-002`, `FR-007`, `NFR-003`)
- **プロトタイプ汚染防御**: 入力オブジェクトを受け取る全 API で、再帰的またはトップレベルのプロパティ走査時に `__proto__`, `constructor`, `prototype` の自前キー（`Object.prototype.hasOwnProperty`）を検知した場合は即座に `INVALID_ARGUMENT` を返す。
- **座標・境界検証**:
  - `x, y, z` はすべて有限整数（`Number.isInteger`）かつ `0 <= x < maxSize.x`, `0 <= y < maxSize.y`, `0 <= z < maxSize.z` を満たすこと。
  - `fillBox` / `fillHollowBox` / `clearBox` では `min.x <= max.x && min.y <= max.y && min.z <= max.z` を検証する。
  - `cubes.set` / `cubes.remove` では配列全要素を事前走査し、1 件でも範囲外座標・非整数・存在しない `assetId` があれば 1 セルも変更せず `OUT_OF_BOUNDS` または `ASSET_NOT_FOUND`（`details: { index, coord, assetId }` 付き）を返す。
  - 同一呼び出し内で同一座標が複数回指定された場合は後勝ちで重複排除した上で差分（`CubeDiff`）を生成し、`prevAssetId === nextAssetId` の無変更エントリは差分に含めない。
- **色・不透明度・形状・回転・キー検証**:
  - `color`: `#rrggbb`（6 桁 HEX、大文字小文字許容・小文字正規化）以外は `INVALID_ARGUMENT`。
  - `opacity`: `0 <= opacity <= 100` の有限数値以外は `INVALID_ARGUMENT`（自動クランプせず明示エラーを返し AI が誤入力を検知できるようにする）。
  - `shape`: `'cube' | 'prism'` 以外は `INVALID_ARGUMENT`。
  - `rotation`: 各軸 `0 | 90 | 180 | 270` 以外は `INVALID_ARGUMENT`。
  - `keys`: `key0`〜`key5` 以外のキー名または 128 文字超／非文字列は `INVALID_ARGUMENT`。
- **テクスチャ入力検証 (`R005:FR-005`, `NFR-003`, `NFR-004`)**:
  - `input === null` の場合はテクスチャ解除（`texture: null`）を実行する。
  - `typeof input.data === 'string'` の場合：
    - `http://`, `https://`, `file://`, `ftp://`, `blob:` 等の URL スキームで始まる文字列は外部通信・ローカル参照禁止規則により即座に `INVALID_ARGUMENT` で拒否する。
    - `data:image/(png|jpeg|webp);base64,<payload>` または純粋 Base64 文字列のみ受理し、`atob` 相当でバイナリへデコードして `Blob` 化する（デコード前サイズ概算が 5MB を大きく超える場合は即座に `TEXTURE_INVALID` で早期拒否する）。
  - `Uint8Array` / `Blob` はそのまま `Blob` 化し、既存の `TextureAssetManager.loadFromBlob(blob, fileName)` を経由して空ファイル・5MB 上限・PNG/JPEG/WebP マジックバイト・画像デコード検証を行う。
  - 失敗時は `TEXTURE_INVALID`（`details: { reason: uploadResult.errorCode }`）を返し、既存アセット状態と参照カウントを変更しない。

#### 3. 高レベル形状プリミティブアルゴリズム (`R005:FR-007`, `NFR-002`)
- **`fillBox`**: `x ∈ [min.x, max.x]`, `y ∈ [min.y, max.y]`, `z ∈ [min.z, max.z]` の全座標について現在値と異なるセルのみ `CubeDiff` を生成し、1 回の `store.applyBatchCubeChanges('API Fill Box', diffs)` で適用する。
- **`fillHollowBox`**: `includeFloor`（既定 `true`）、`includeCeiling`（既定 `false`）に基づき、外周側面（`x === min.x || x === max.x || z === min.z || z === max.z`）、または床（`includeFloor && y === min.y`）、または天井（`includeCeiling && y === max.y`）のいずれかを満たす座標のみを抽出して `CubeDiff` を生成する。
- **`clearBox`**: 指定範囲内に存在する配置済みセルのみ抽出して `nextAssetId: null` の `CubeDiff` を生成する。
- **`clearLayer`**: 対象レイヤーに配置された全セルを `nextAssetId: null` とする `CubeDiff` を生成する。
- **非アクティブ／非表示レイヤーへの書き込み (`R005:FR-007`)**: `layerId` 省略時は `store.getActiveLayer()` を対象とし、`layerId` 明示指定時は対象レイヤーの存在のみ検証して非アクティブ／非表示レイヤーにもそのまま差分適用する（手動ツール `ToolEngine` の非表示編集抑止規則は API 明示指定へは適用しない）。

#### 4. `history.batch` トランザクション制御 (`R005:FR-008`)
- `history.batch(fn, { label })` は同期コールバックを受け取り、`store.beginTransaction(label)` を開始して `fn()` を実行する。
- **ネスト禁止**: 既にトランザクション実行中に再度 `history.batch` が呼ばれた場合は `INVALID_ARGUMENT` を返す。
- **非同期操作の排除**: `batch` 実行中に非同期 API（`assets.setTexture`, `viewport.captureScreenshot`, `io.*`, `opfs.*`）やプロジェクト全体リセット系（`project.create`）が呼ばれた場合は即座に `{ ok: false, error: { code: 'INVALID_ARGUMENT', ... } }` を返し、ロールバック対象とする。
- **自動ロールバック契機**:
  1. コールバック `fn` が例外をスローした場合。
  2. コールバック `fn` 内で呼ばれた同期 API のうちいずれかが `{ ok: false }` を返し、コールバック側で失敗として返却された場合、または `fn` 実行中に失敗 API が発生した状態（トランザクションの `failedError` フラグ）で終了した場合。
  - ロールバック時は `store.rollbackTransaction()` により実行済み子コマンドを逆順 `undo()` + `dispose()` し、開始前状態へ完全復元したうえで最初の失敗 `ApiError`（または例外由来 `INTERNAL_ERROR`）を返す。
- **成功コミット**: 変更コマンドが 1 件以上あれば 1 件の `CompositeCommand` として Undo スタックに積み、0 件なら履歴を積まずに `{ ok: true, data: returnValue }` を返す。

#### 5. 視覚確認・IO・OPFS ファサード処理 (`R005:FR-009`, `FR-010`)
- **カメラ・スクリーンショット (`viewport.*`)**:
  - `ViewportApiAdapter` が未登録の場合は即座に `VIEWPORT_UNAVAILABLE` を返す。
  - `captureScreenshot({ width = 512, height = 512, includeGrid = false })`: `width` / `height` は整数 `64..2048` を検証。`ThreeViewport` 側で保留中の描画更新をフラッシュして PNG Data URL を生成する。
- **JSON / GLB (`io.*`)**:
  - `exportJson({ includeTextures = true })`: `ProjectJsonCodec.serialize(...)` を呼び出し、文字列とパース済み `ProjectExportJsonV2` を返却（ブラウザダウンロードは起動しない）。
  - `importJson(input)`: 文字列またはプレーンオブジェクトを受理（オブジェクトは `JSON.stringify` でシリアライズして `ProjectJsonCodec.parseAndValidate` へ通すことで既存の厳格検証・プロトタイプ汚染防御を 100% 再利用）。検証成功後は確認ダイアログなしで `store.loadProject(...)` + `gridController.resetForSize(...)` を即時実行する。
  - `exportGlb({ format = 'uint8array' })`: `GlbExporter.exportToGlb(...)` を呼び出し、成功時は `Blob.arrayBuffer()` から `Uint8Array`（または Base64）を返す。空マップ時は `EXPORT_FAILED`（`details: { reason: 'EMPTY_MAP' }`）を返す。
- **OPFS (`opfs.*`)**:
  - 各メソッド実行前に `opfsRepository.isAvailable()` を確認し、利用不可なら `OPFS_UNAVAILABLE` を返す。
  - `projectId` 引数は `SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/` で事前検証し、不正値は `INVALID_ARGUMENT` を返す。
  - `saveProject({ name?, id? })`: 既存プロジェクト ID または新規生成 ID を用い、`viewport?.captureThumbnail(64)`（未登録時は `null`）を取得して `opfsRepository.saveProject(...)` を実行し、成功後に `store.markSaved(id, savedName, updatedAt)` を呼ぶ。
  - `loadProject({ projectId })`: `opfsRepository.loadProject(projectId, textureManager)` で読み込み、確認ダイアログなしで `store.loadProject(...)` + `gridController.resetForSize(...)` を即時実行する。未存在時は `PROJECT_NOT_FOUND` を返す。
  - `deleteProject({ projectId })`: `opfsRepository.deleteProject(projectId)` を実行し、現在開いているプロジェクトと同一 ID だった場合は `store.markDetachedFromStorage()` を呼ぶ。

### Errors and edge cases
- `window.cubeEdit` の全メソッドはトップレベルを `try / catch` で保護し、想定外のランタイム例外が発生した場合でも未捕捉例外を漏らさず `{ ok: false, error: { code: 'INTERNAL_ERROR', message } }` を返す。
- `project.create` / `io.importJson` / `opfs.loadProject` 実行時は `GridController` も新しい `maxSize` に同期リセットし、UI のスライス表示と 3D グリッドの不整合を防ぐ。
- `opfs.listProjects()` の返却 DTO からは不要な `ObjectURL`（`thumbnailUrl`）を都度生成・リークさせないよう、API 用にメタデータのみ返すか、生成された一時 `thumbnailUrl` を即座に `revokeObjectURL` する。
- **`getGuide(topic?)` (`R005:FR-011`)**: 純粋な静的ガイド定義（`editor-api-guide.ts`）から `topic`（省略時 `'overview'`）に対応する Markdown ガイドと実行可能コード例を返す。未定義の `topic` または非文字列の場合は `INVALID_ARGUMENT`（`details: { topic, availableTopics }`）を返し、状態は一切変更しない。
