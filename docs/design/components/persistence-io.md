# コンポーネント設計: 永続化・エクスポート／インポート (Persistence & Export/Import)

## DES-COMP-006 OPFS リポジトリ・JSON コーデック・glb エクスポータ
Requirement IDs or labels: `R002:FR-001`, `R002:FR-002`, `R002:FR-003`, `R002:FR-004`, `R002:FR-005`, `R002:FR-006`, `R002:FR-007`, `R002:FR-008`, `R002:NFR-001`, `R002:NFR-002`, `R002:NFR-003`, `R002:NFR-004`, `R003:FR-005`, `R003:NFR-002`, `R004:FR-005`, `R004:NFR-002`, `R005:FR-010`, `R005:NFR-003`, `R005:NFR-004`

### Responsibilities
- **`OpfsProjectRepository`**: OPFS（Origin Private File System）を用いたプロジェクト単位ディレクトリの保存・一覧取得・ロード・完全削除、および OPFS 利用可否判定（`schemaVersion: 2` 保存、読込時は `v1` も `Layer 1` へ自動変換、および `shape` / `rotation` 後方互換復元）。
- **`ProjectJsonCodec`**: プロジェクトデータの JSON v2 シリアライズ（テクスチャ Base64 埋め込み ON/OFF、`shape` / `rotation` 常時出力）および厳格バリデーション付きデシリアライズ（`v1`→`v2` 自動変換、`shape` / `rotation` 省略時補完・不正値拒否、プロトタイプ汚染防御、未埋め込みテクスチャ警告、失敗時ロールバック）。
- **`GlbExporter`**: **表示中レイヤー（`visible === true`）**の配置済みオブジェクトと参照アセットから glTF 2.0 バイナリ（`.glb`）を生成（非アクティブレイヤーの編集用透過は適用せず元不透明度で出力、1 セル = `1.0 unit`、Y-up 右手系、共有ジオメトリファクトリによる `cube` / `prism` 形状＋中心 `(0, 0, 0)`・オイラー `'XYZ'` 回転適用、アセット単位メッシュ結合、`extras` への `key0`〜`key5` 出力）。

### Interfaces and dependencies
```ts
export interface OpfsSaveInput {
  readonly id: string;            // existing UUID or newly generated UUID v4
  readonly name: string;
  readonly maxSize: GridSize;
  readonly assets: readonly CubeAsset[];
  readonly cubes: ReadonlyMap<CoordKey, AssetId>;
  readonly thumbnailBlob: Blob | null;
}

export interface OpfsLoadedProject {
  readonly meta: ProjectMetadata;
  readonly maxSize: GridSize;
  readonly assets: readonly CubeAsset[];
  readonly cubes: ReadonlyMap<CoordKey, AssetId>;
}

export interface OpfsProjectRepository {
  isAvailable(): Promise<boolean>;
  listProjects(): Promise<readonly ProjectSummary[]>; // sorted by updatedAt desc
  saveProject(input: OpfsSaveInput): Promise<ProjectSummary>;
  loadProject(projectId: string, textureManager: TextureAssetManager): Promise<OpfsLoadedProject>;
  deleteProject(projectId: string): Promise<void>;
}

export interface JsonExportOptions {
  readonly embedTextures: boolean;
}

export type JsonImportResult =
  | {
      readonly ok: true;
      readonly projectName: string;
      readonly maxSize: GridSize;
      readonly assets: readonly CubeAsset[];
      readonly cubes: ReadonlyMap<CoordKey, AssetId>;
      readonly missingTextureFileNames: readonly string[];
    }
  | {
      readonly ok: false;
      readonly errorCode:
        | 'INVALID_JSON'
        | 'UNSUPPORTED_SCHEMA_VERSION'
        | 'INVALID_STRUCTURE'
        | 'INVALID_DIMENSIONS'
        | 'INVALID_ASSET'
        | 'INVALID_CUBE_REF'
        | 'INVALID_TEXTURE';
      readonly message: string;
    };

export interface ProjectJsonCodec {
  serialize(
    project: Readonly<{
      projectName: string;
      maxSize: GridSize;
      assets: readonly CubeAsset[];
      cubes: ReadonlyMap<CoordKey, AssetId>;
    }>,
    textureManager: TextureAssetManager,
    options: JsonExportOptions
  ): Promise<string>;

  parseAndValidate(
    rawJsonText: string,
    fallbackProjectName: string,
    textureManager: TextureAssetManager
  ): Promise<JsonImportResult>;
}

export type GlbExportResult =
  | { readonly ok: true; readonly blob: Blob }
  | { readonly ok: false; readonly errorCode: 'EMPTY_MAP' | 'EXPORT_FAILED'; readonly message: string };

export interface GlbExporter {
  exportToGlb(
    project: Readonly<{
      maxSize: GridSize;
      assets: readonly CubeAsset[];
      cubes: ReadonlyMap<CoordKey, AssetId>;
    }>,
    textureManager: TextureAssetManager
  ): Promise<GlbExportResult>;
}
```
- **依存**: `DES-DATA-001`〜`DES-DATA-004`、`TextureAssetManager` (`DES-COMP-001`)、ブラウザ OPFS API（テスト時はインメモリ仮想ディレクトリハンドルを注入可能）、および `GlbExporter` のみ `three`（`BoxGeometry`, `BufferGeometry`, `Mesh`, `MeshStandardMaterial`, `Scene`, `TextureLoader`, `GLTFExporter`, `mergeGeometries`）に依存する。

### Processing and state

#### 1. `OpfsProjectRepository` の保存・原子性・削除フロー (`R002:FR-001`, `FR-002`, `FR-003`, `FR-004`, `NFR-002`)
```mermaid
sequenceDiagram
    actor User
    participant UI as HeaderMenu / ProjectListDialog
    participant VP as ThreeViewport
    participant Repo as OpfsProjectRepository
    participant Store as EditorStore

    User->>UI: Click Save
    UI->>VP: captureThumbnail(64)
    VP-->>UI: thumbnailBlob | null
    UI->>Repo: saveProject(id, name, state, thumbnailBlob)
    Repo->>Repo: Write textures/ & thumbnail.png
    Repo->>Repo: Write project.json.tmp -> flush -> replace project.json
    Repo->>Repo: Prune obsolete files in textures/
    Repo-->>UI: ProjectSummary
    UI->>Store: markSaved(id, name, updatedAt)
```
- **テキスト補足**:
  - **利用可否判定 (`isAvailable`)**: `typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function'` を確認し、実際に `await navigator.storage.getDirectory()` へアクセスして例外が発生しないことで判定する（一部プライベートブラウジングモードで呼び出し時に `SecurityError` を投げるため）。
  - **保存の原子性保護 (`R002:NFR-002`)**:
    1. `projects/<projectId>/` および `textures/` サブディレクトリを取得・作成する。
    2. 新規テクスチャバイナリを `textures/` へ書き込み、サムネイル（`thumbnailBlob !== null`）を `thumbnail.png` へ書き込む。
    3. `project.json` は `createWritable()` のフラッシュ完了（OPFS の `FileSystemWritableFileStream` は `close()` 時にスワップファイルから原子的置換を行う仕様）により既存ファイルを途中破損させない。
    4. `project.json` 確定後、最新アセットが参照していない古い `textures/` 内ファイルを削除する。
  - **一覧取得 (`listProjects`)**: `projects/` 配下の各ディレクトリから `project.json` のメタデータ（`id`, `name`, `maxSize`, `updatedAt`）と任意で `thumbnail.png`（`URL.createObjectURL`）を読み出し、`updatedAt` 降順で返す。破損した個別ディレクトリはスキップし全体一覧表示を止めない。
  - **ロード (`loadProject`)**: `project.json` を読み込み検証したうえで、`textures/<storageFile>` を `TextureAssetManager.loadFromBlob(...)` で復元する。途中で失敗した場合は、そのロード処理で新規確保した `TextureRef` をすべて解放してエラーを返す。
  - **削除 (`deleteProject`)**: `projectsDir.removeEntry(projectId, { recursive: true })` で関連データを完全削除する。

#### 2. `ProjectJsonCodec` の検証・変換フロー (`R002:FR-005`, `FR-006`, `FR-007`, `NFR-003`)
- **Export (`serialize`)**:
  - `embedTextures === true`: `textureManager.getBlob(asset.texture.id)` から `ArrayBuffer` を取得しチャンク分割で Base64 変換して `{ fileName, mimeType, dataBase64 }` を格納する。
  - `embedTextures === false`: `{ fileName }` のみを格納する。
  - `asset.texture === null`: `null` を格納する。
- **Import (`parseAndValidate`)**:
  1. `JSON.parse` 実行（構文エラー時は `INVALID_JSON`）。
  2. ルートおよび子オブジェクトに危険キー（`__proto__`, `constructor`, `prototype`）が自前プロパティとして含まれていないか再帰検査（含まれる場合は `INVALID_STRUCTURE`）。
  3. `schemaVersion === 2` または旧 `schemaVersion === 1` の確認（それ以外は `UNSUPPORTED_SCHEMA_VERSION`）。`v1` 読込時は自動的に `layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }]` を補完し全キューブを `layer-1` へ割り当てる。
  4. `maxSize`（各軸 `1..64` 整数）、`layers`（1件以上・`id` 非空一意・`name` 非空・`visible` boolean）、`assets`（配列・`id` 非空かつ一意・`color` `#rrggbb`・`opacity` `0..100`・`keys` 各キー最大128文字サニタイズ・`shape` 省略時 `'cube'` / 指定時は `'cube' | 'prism'` 厳格検証・`rotation` 省略時 `{ x: 0, y: 0, z: 0 }` / 指定時はプレーンオブジェクトかつ `x/y/z` 各々が `{0, 90, 180, 270}` 厳格検証、違反時は `INVALID_ASSET`）、`cubes`（座標整数・`0..maxSize-1` 範囲内・同一レイヤー内で重複座標なし・`assetId` / `layerId` 参照整合）を検証する。
  5. 各アセットの `texture` 処理:
     - `dataBase64` あり: Base64 デコード → 5MB 上限確認 → `Blob` 化 → `textureManager.loadFromBlob(...)` でマジックバイト・MIME・画像デコード検証。1件でも失敗したら、このインポート処理で作成済みの全 `TextureRef` を解放して `INVALID_TEXTURE` を返す（全面中止・リーク防止）。
     - `fileName` のみ（`dataBase64` なし）: `texture: null`（単色）で復元し、`missingTextureFileNames` に `fileName` を追加する。
  6. `projectName` が空または欠落時は `fallbackProjectName`（インポートファイルの拡張子除去名、または `"Untitled"`）を採用する。

#### 3. `GlbExporter` のメッシュ結合・出力フロー (`R002:FR-008`, `R003:FR-005`, `R004:FR-005`, `NFR-001`)
- 表示中レイヤー（`visible === true`）に配置されたオブジェクト数が `0` の場合は `{ ok: false, errorCode: 'EMPTY_MAP', ... }` を返す。
- 表示中レイヤーの配置オブジェクトを `assetId` ごとにグルーピングする。
- 各アセットグループについて:
  1. 所属する各セル `(x, y, z)` に対し、共有ジオメトリファクトリ `createAssetGeometry(asset.shape)`（`cube` または `prism`）を複製し、`composeCellMatrix(coord, asset.rotation)`（中心 `(0, 0, 0)` 基準のオイラー `'XYZ'` 回転後に `(x + 0.5, y + 0.5, z + 0.5)` へ平行移動）を `applyMatrix4(...)` で適用したジオメトリを生成して `mergeGeometries(...)` で単一 `BufferGeometry` へ結合する（ドローコール最適化）。
  2. `MeshStandardMaterial` を生成し、`color`、`opacity = asset.opacity / 100`、`transparent = asset.opacity < 100`（glTF `alphaMode: "BLEND"`）を設定する。テクスチャがある場合は `TextureAssetManager` の `objectUrl`（または `Blob`）から `THREE.Texture`（`SRGBColorSpace`）を読み込んで `map` に設定する。
  3. `mesh.name = asset.name || asset.id` とし、`mesh.userData` および `material.userData` に `{ assetId: asset.id, assetName: asset.name, keys: { ...asset.keys } }` を設定する（`GLTFExporter` が glTF `extras` へ自動出力する）。
- 一時 `THREE.Scene` へ全結合メッシュを追加し、`GLTFExporter.parseAsync(scene, { binary: true })` で `ArrayBuffer` を取得して `new Blob([buffer], { type: 'model/gltf-binary' })` を返す。
- `finally` ブロックで一時生成した全 `BufferGeometry`・`Material`・`Texture` を必ず `dispose()` する（`R002:NFR-004`）。

### Errors and edge cases
- OPFS クォータ超過（`QuotaExceededError`）時は、エラー通知を表示し既存の保存状態・編集中メモリ状態を維持する。
- `ProjectJsonCodec` でインポートが途中失敗した場合、途中までデコードした `TextureRef` の参照カウントを確実に解放し `ObjectURL` リークを防ぐ。
- `GlbExporter` でテクスチャ付きアセットを出力する際、テクスチャ読み込みに失敗した場合は一時リソースをすべて `dispose()` したうえで `EXPORT_FAILED` を返す。
- **`EditorApi` (`DES-COMP-007`) からの直接利用契約 (`R005:FR-010`, `R005:NFR-003`)**:
  - `ProjectJsonCodec`・`GlbExporter`・`OpfsProjectRepository` は UI ダウンロードヘルパや確認ダイアログへ依存せず、操作 API からも直接呼び出せる純粋な入出力契約を維持する。
  - `OpfsProjectRepository` は `SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/` による `projectId` 検証を必須とし、API 経由のパストラバーサル入力（例: `../evil`）を拒否する。OPFS 非対応環境では `isAvailable() === false` を返し、`EditorApi` 側で `OPFS_UNAVAILABLE` を返却する。
