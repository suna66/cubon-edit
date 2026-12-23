# コンポーネント設計: エディタコア (Editor Core)

## DES-COMP-001 プロジェクト・アセット・履歴管理 (EditorStore & TextureAssetManager)
Requirement IDs or labels: `FR-001`, `FR-007`, `FR-008`, `FR-009`, `FR-015`, `FR-016`, `NFR-002`, `R002:FR-001`, `R002:FR-002`, `R002:FR-007`, `R002:FR-010`, `R002:NFR-004`, `R003:FR-001`, `R003:FR-003`, `R003:FR-006`, `R004:FR-001`, `R004:FR-002`, `R004:FR-003`, `R004:FR-004`, `R004:NFR-003`, `R005:FR-003`, `R005:FR-004`, `R005:FR-005`, `R005:FR-006`, `R005:FR-007`, `R005:FR-008`, `R005:NFR-001`, `R005:NFR-002`, `R005:NFR-004`

### Responsibilities
- `ProjectData` の生成・ロード・リセット、メタデータ（`id`, `name`, `updatedAt`）および未保存変更状態（`isDirty`）の管理、起動時のデフォルトプロジェクト（`16×16×16`、プロジェクト名 `"Untitled"`、初期アセット1件、初期レイヤー `Layer 1` 1件）の初期化。
- レイヤー管理（`addLayer`, `selectLayer`, `renameLayer`, `toggleLayerVisibility`, `reorderLayer`, `deleteLayer`、最後の1件保護、`dimInactiveLayers` 切替）と Undo/Redo 連携（`R003:FR-001`, `R003:FR-003`, `R003:FR-006`）。
- `CubeAsset` の追加・**複製 (`duplicateAsset`)**・削除・プロパティ更新（`name`, `color`, `opacity`, `texture`, `keys`, `shape`, `rotation`）、および使用中アセット数（全レイヤー `layerCubes` 内の参照件数）の算出。
- `TextureAssetManager` によるローカル画像ファイル／Blob の検証（PNG/JPEG/WebP, <= 5MB, デコード確認）、元バイナリ保持（OPFS/JSON 出力用）、および `ObjectURL` 参照カウント管理。
- `EditorCommand` の実行・Undo・Redo（上限50件）および購読者への変更通知（差分通知と全再構築通知）。

### Interfaces and dependencies
```ts
export interface ProjectCreateResult {
  ok: true;
} | {
  ok: false;
  errors: Partial<Record<'x' | 'y' | 'z', string>>;
}

export interface TextureUploadResult {
  ok: true;
  texture: TextureRef;
} | {
  ok: false;
  errorCode: 'EMPTY_FILE' | 'FILE_TOO_LARGE' | 'UNSUPPORTED_FORMAT' | 'DECODE_FAILED';
  message: string;
}

export interface LoadedProjectInput {
  readonly meta: ProjectMetadata;
  readonly maxSize: GridSize;
  readonly assets: readonly CubeAsset[];
  readonly cubes: ReadonlyMap<CoordKey, AssetId>;
}

export interface EditorStore {
  getState(): Readonly<EditorSnapshot>;
  subscribe(listener: (event: StoreChangeEvent) => void): () => void;

  createNewProject(size: GridSize, name?: string): ProjectCreateResult;
  loadProject(input: LoadedProjectInput, options?: { markDirty?: boolean }): void;
  markSaved(projectId: string, projectName: string, updatedAt: string): void;
  markDetachedFromStorage(): void;
  isDirty(): boolean;
  hasEdits(): boolean;

  addLayer(): LayerId;
  selectLayer(layerId: LayerId): void;
  renameLayer(layerId: LayerId, name: string): void;
  toggleLayerVisibility(layerId: LayerId): void;
  moveLayer(layerId: LayerId, direction: 'up' | 'down'): void;
  countCubesInLayer(layerId: LayerId): number;
  deleteLayer(layerId: LayerId): boolean; // returns false when it is the last remaining layer
  setDimInactiveLayers(dim: boolean): void; // preview toggle: false shows all visible layers at 100% asset opacity

  addAsset(): AssetId;
  addAssetWithOptions(options: {
    readonly name: string;
    readonly color?: string;
    readonly opacity?: number;
    readonly shape?: AssetShape;
    readonly rotation?: Partial<AssetRotation>;
    readonly keys?: Partial<CubeAssetKeys>;
    readonly select?: boolean;
  }): AssetId; // single Undoable AddAssetCommand with full initial attributes (R005:FR-005)
  duplicateAsset(assetId: AssetId): AssetId | null; // clones properties + texture refcount, inserts right below source, auto-selects (R004:FR-001)
  selectAsset(assetId: AssetId): void;
  updateAsset(
    assetId: AssetId,
    patch: Partial<Pick<CubeAsset, 'name' | 'color' | 'opacity' | 'texture' | 'keys' | 'shape' | 'rotation'>>
  ): void;
  countCubesUsingAsset(assetId: AssetId): number;
  deleteAsset(assetId: AssetId): void; // removes asset and all placed cubes referencing it as one Undoable command

  applyBatchCubeChanges(label: string, diffs: readonly CubeDiff[]): void; // applies diffs on any specified layerId as one BatchCubeChangeCommand (R005:FR-007)
  beginTransaction(label?: string): void; // starts collecting commands into a CompositeCommand (R005:FR-008)
  commitTransaction(): void; // commits collected commands as a single Undo entry (no-op if empty)
  rollbackTransaction(): void; // reverses executed commands in LIFO order and disposes them
  isInTransaction(): boolean;

  executeCommand(cmd: EditorCommand): void;
  undo(): boolean;
  redo(): boolean;
}
```
- **依存**: `DES-DATA-001`〜`DES-DATA-003` の型・データのみに依存し、DOMやThree.jsへは依存しない（ファイル検証時のみブラウザ標準 File/Image API アダプタを注入可能とする）。

### Processing and state
- **プロジェクト新規作成・ロード・未保存状態管理 (`R002:FR-001`, `R002:FR-002`, `R002:NFR-004`)**:
  - `createNewProject(size, name)`: `x, y, z` 各値に対し `Number.isInteger(v) && v >= 1 && v <= 64` を検証する。1つでも不合格なら状態を変更せずフィールド別エラーを返す。成功時は既存プロジェクトのテクスチャ参照および履歴をすべて `dispose()` し、新空間＋デフォルトアセット1件を生成する（`meta.id = null`, `meta.name = name?.trim() || 'Untitled'`, `isDirty = false`）。
  - `loadProject(input, options)`: 既存のテクスチャ参照・Undo/Redo 履歴をすべて `dispose()` したうえで、`input` の `meta`・`maxSize`・`assets`・`cubes` をロードし全再構築イベントを発火する（`options.markDirty` が未指定なら `isDirty = false`）。
  - `isDirty` 管理: コマンド実行・Undo・Redo ごとに現在リビジョン（`currentRevision`）を追跡し、保存時点リビジョン（`savedRevision`）との不一致で `isDirty` を判定する（Undo で保存時点に戻れば `isDirty = false`）。`markSaved(...)` 時に `savedRevision = currentRevision` とする。現在開いているプロジェクトが OPFS から削除された場合は `markDetachedFromStorage()` で `meta.id = null`, `savedRevision = null`（`isDirty = true`）とする。
- **アセット複製処理 (`R004:FR-001`, `R004:NFR-003`)**:
  - `duplicateAsset(sourceId)` は対象アセットが存在しない場合 `null` を返す。
  - 元アセットの `color`, `opacity`, `texture`, `keys`（`{ ...keys }` コピー）, `shape`, `rotation`（`{ ...rotation }` コピー）を引き継ぐ新 `CubeAsset` を新 ID で生成する。
  - 複製名は既存アセット名と重複しない `<元名> Copy`（重複時は `<元名> Copy 2`, `<元名> Copy 3`...）を自動生成する。
  - `DuplicateAssetCommand` として履歴に積み、元アセットの直下インデックス（`sourceIndex + 1`）へ挿入し、`selectedAssetId` を新アセット ID へ切り替える（マップ上の配置オブジェクトは複製しない）。
  - 元アセットに `texture` がある場合、コマンド生成／`execute` 時に `TextureAssetManager.retain(texture.id)` を行い、Undo で破棄・履歴 50 件超過で `dispose()` される際に参照カウントを対称に `release(texture.id)` する（元アセットを削除しても複製側のテクスチャは維持される）。
- **アセット削除処理**:
  - 呼び出し前（UI側 `DES-COMP-005`）で `countCubesUsingAsset(id) > 0` を判定し、1件以上ある場合は確認ダイアログを表示する。
  - `deleteAsset(id)` 実行時は `DeleteAssetCommand` を積み、該当 `CubeAsset` とそれを使用していた全 `CoordKey -> AssetId` のスナップショットを保持する。Undo実行時にアセットと配置キューブを両方復元できる。
  - 削除したアセットが `selectedAssetId` だった場合、残りアセットがあれば先頭（または隣接インデックス）を選択し、0件なら `null` とする。
- **Undo / Redo**:
  - `BatchCubeChangeCommand`（`layerId` を保持し Brushドラッグ、Bucket、Eraserドラッグを記録）、`UpdateAssetCommand`（`name` / `color` / `opacity` / `texture` / `keys` / `shape` / `rotation`）、`AddAssetCommand`、`DuplicateAssetCommand`、`DeleteAssetCommand`（全レイヤーの所属キューブ削除スナップショットを保持）、ならびにレイヤー操作コマンド（`AddLayerCommand`, `DeleteLayerCommand`, `RenameLayerCommand`, `ReorderLayerCommand`, `ToggleLayerVisibilityCommand`）を対象とする（`R003:FR-006`, `R004:FR-001`, `R004:FR-002`, `R004:FR-003`）。
  - `UpdateAssetCommand` で `shape` または `rotation` が変化した場合は `CommandDiff.geometryChangedAssetIds`（または `materialChangedAssetIds` と別枠のジオメトリ更新リスト）を返し、3D ビューポートが該当アセットのバケット形状・インスタンス回転行列を即時再同期できるようにする。
  - `keys`（`key0`〜`key5`）は最大 `128` 文字へ正規化し、`before` と `after` の全フィールドが値として一致する場合は不要なコマンドを積まない。またスナップショット・コマンド双方で `{ ...keys }` および `{ ...rotation }` によるシャローコピーを保持する。
- **一括差分適用・トランザクション集約 (`CompositeCommand`, `R005:FR-007`, `R005:FR-008`, `ADR-0007`)**:
  - `applyBatchCubeChanges(label, diffs)` は `diffs.length === 0` の場合は何もしない。1 件以上あれば単一の `BatchCubeChangeCommand` として実行し、`layerId` ごとに該当レイヤー（非アクティブ・非表示レイヤーを含む）へ反映する。
  - `beginTransaction(label)` 中に `executeCommand(cmd)` が呼ばれると、コマンドは即座に `project` へ適用されて内部バッファへ蓄積され（個別には Undo スタックへ積まない）、`commitTransaction()` 時にバッファ内の全コマンドを 1 つの `CompositeCommand` にまとめて Undo スタックへ 1 件だけ積む（0 件なら履歴を積まない）。
  - `CompositeCommand` は `execute()` で子コマンドを正順実行し、`undo()` で子コマンドを逆順実行し、`dispose()` で全子コマンドの `dispose()` を呼び出してテクスチャ参照カウントの対称性を維持する。
  - `rollbackTransaction()` はバッファ内コマンドを逆順に `undo()` および `dispose()` し、トランザクション開始前の `currentStateId`・選択状態・`project` 状態へ完全復元した上で再同期イベントを発火する。ネストした `beginTransaction` は例外またはエラーで拒否する。

### Errors and edge cases
- `selectedAssetId === null` の状態（全アセット削除直後）で描画コマンドが呼ばれた場合は、何も実行せず無視する。
- アセットの `opacity` は `Math.round(Math.min(100, Math.max(0, value)))` でクランプし、`color` は `#rrggbb` 正規表現検証を通したもののみ適用する。
- テクスチャファイル検証失敗時は、エラーメッセージを表示し、対象アセットの既存の `texture` 設定はそのまま維持する。

---

## DES-COMP-002 3D編集ツール・空間アルゴリズム (ToolEngine)
Requirement IDs or labels: `FR-008`, `FR-010`, `FR-011`, `FR-012`, `FR-013`, `NFR-001`, `R003:FR-001`, `R003:FR-004`

### Responsibilities
- 選択中ツール（`Brush` / `Bucket` / `Eraser` / `Pick`）ごとの入力座標から `ProjectData` 変更コマンドの生成・適用。
- **L3アルゴリズム詳細**: ブラシ連続ドラッグのセル間ギャップ補間、バケツツールの2D平面4近傍BFS塗りつぶし、ドラッグ中の1操作Undoまとめ処理。

### Interfaces and dependencies
```ts
export interface ToolEngine {
  setActiveTool(tool: ToolType): void;
  onPointerDownCell(cell: GridCoord | null, hitCubeCoord: GridCoord | null): void;
  onPointerMoveCell(cell: GridCoord | null, hitCubeCoord: GridCoord | null): void;
  onPointerUp(): void;
  cancelActiveStroke(): void;
}
```
- **依存**: `EditorStore` (`DES-COMP-001`), `GridController` (`DES-COMP-003`)。

### Processing and state
各ツールのレイキャスト入力（`cell` = 現在アクティブグリッド平面との交差セル、`hitCubeCoord` = マップ上の配置済みキューブへのレイキャストヒットセル）の使い分け：

1. **Brush (`brush`)**:
   - **レイヤー制約 (`R003:FR-004`)**: アクティブレイヤーが非表示（`visible === false`）の場合は配置せず警告通知コールバックを呼ぶ。他レイヤーに同座標のキューブがあっても変更・削除しない。
   - **ターゲット**: 現在アクティブなグリッド平面上の `cell`（既存キューブの有無を問わず、現在グリッド面に配置するため平面交差セルを使用）。
   - **上書き配置 (`FR-011`)**: **アクティブレイヤー内**の `cell` に既に別アセットのキューブがある場合、元の `AssetId` を記録しつつ新 `selectedAssetId` で上書きする（同一アセットで変更なしの場合は差分スキップ）。
   - **ドラッグ中補間（L3詳細）**:
     - `pointerdown` 時に一時ストロークバッファ `Map<CoordKey, { prev: AssetId | null, next: AssetId }>` を開始し、`lastCell = cell` を保存する。
     - `pointermove` で新しい `cell` に移動した際、素早いマウス移動によるセル飛びを防ぐため、アクティブ平面上の2D整数座標 `(u0, v0) -> (u1, v1)` に対してスーパーカバーグリッド走査（Supercover DDA）を実行し、通過した全セルにプレビュー／仮適用を行う。
     - 同一ストローク内で既に処理済みの `CoordKey` は `prev`（ストローク開始前の値）を上書きせず保持し、`pointerup` 時に変更が1件以上あれば `layerId` 付きの単一 `BatchCubeChangeCommand` として履歴に積む。
2. **Bucket (`bucket`)**:
   - **レイヤー制約 (`R003:FR-004`)**: アクティブレイヤーが非表示の場合は編集せず通知する。空きセル判定および壁判定は**アクティブレイヤーの配置マップのみ**を参照する（他レイヤーのキューブは壁として扱わない）。
   - **ターゲット**: 現在アクティブなグリッド平面上の `cell`。
   - **4近傍BFSアルゴリズム（L3詳細）**:
     1. `cell === null` または `selectedAssetId === null` の場合は即終了。
     2. アクティブレイヤー内の開始セル `activeLayerCubes.get(key(cell))` が存在する場合は何もせず終了する（仕様確定ルール）。
     3. 平面の可変2軸 `(u, v)` の境界 `[0 .. maxU - 1] × [0 .. maxV - 1]` と固定軸 `offset` を設定。
     4. `visited`（サイズ `maxU * maxV` の `Uint8Array`）と配列キューを用意し、起点をプッシュ。
     5. キューから取り出し、`4方向` `(+1,0), (-1,0), (0,+1), (0,-1)` の隣接セルが範囲内・未訪問・かつ `activeLayerCubes` に未登録であれば訪問済みにしてキューへ追加。
     6. 収集された全セル（最大 `64 × 64 = 4,096` セル）に対し、`layerId` 付きの単一 `BatchCubeChangeCommand` を生成・実行する。
3. **Eraser (`eraser`)**:
   - **レイヤー制約 (`R003:FR-004`)**: アクティブレイヤーが非表示の場合は編集せず通知する。削除対象は**アクティブレイヤーかつ現在アクティブなグリッドスライス層上**の配置済みキューブのみとする（非アクティブレイヤーや別スライスのキューブは削除しない）。
   - **連続削除**: `pointerdown` でストロークバッファを開始し、`pointermove` で新たにヒットした対象 `hitCubeCoord` をバッファへ蓄積して即座に仮削除し、`pointerup` 時に `layerId` 付きの1つの `BatchCubeChangeCommand` として確定する。
4. **Pick (`pick` / マップ上キューブ選択)**:
   - **ターゲット**: **表示中の全レイヤー**上の任意の `hitCubeCoord`（`R003:FR-004`）。`pointerdown` 時にヒットした `{ layerId, coord }` のアセットIDを取得し、`store.selectAsset(assetId)` を呼び出して左側アセットおよび右側プロパティエリアを更新したうえで、連続配置しやすいよう自動的に `store.setActiveTool('brush')` へ切り替える（空白領域クリック時は `pick` のまま維持）。

```mermaid
sequenceDiagram
    actor User
    participant Viewport as ThreeViewport
    participant Input as InputDispatcher
    participant Tool as ToolEngine
    participant Store as EditorStore

    User->>Viewport: Left PointerDown (Brush)
    Viewport->>Input: dispatchPointerDown(button=0, cell, hitCube)
    Input->>Tool: onPointerDownCell(cell, hitCube)
    Tool->>Tool: beginStroke() & applyCell(cell)
    Tool->>Store: applyTransientCubes(diff)
    Store-->>Viewport: CubeMeshDiffEvent

    loop Mouse Move across grid
        User->>Viewport: PointerMove(cell)
        Viewport->>Input: dispatchPointerMove(cell, hitCube)
        Input->>Tool: onPointerMoveCell(cell, hitCube)
        Tool->>Tool: interpolate2DLine(lastCell, cell)
        Tool->>Store: applyTransientCubes(diff)
        Store-->>Viewport: CubeMeshDiffEvent
    end

    User->>Viewport: PointerUp
    Viewport->>Input: dispatchPointerUp()
    Input->>Tool: onPointerUp()
    Tool->>Store: commitStrokeAsCommand()
```

### Errors and edge cases
- ブラウザ外でマウスボタンを離した場合に備え、`window` の `pointerup` / `blur` イベントでも `onPointerUp()` を確実に呼び、ストロークが開きっぱなしにならないようにする。
- Eraser 連続削除中、削除した瞬間に後ろの別キューブへカーソルが連続ヒットして意図せず奥まで貫通削除されるのを防ぐため、`pointermove` でポインタ座標が実際に動いた場合のみ次のレイキャスト削除を評価する（同一スクリーン座標での連続削除は行わない）。

---

## DES-COMP-003 3Dグリッド制御・入力ディスパッチャ (GridController & InputDispatcher)
Requirement IDs or labels: `FR-005`, `FR-006`, `FR-010`, `FR-013`, `FR-014`, `FR-015`

### Responsibilities
- グリッド平面（`XZ` / `XY` / `YZ`）の切り替えおよび法線軸オフセットの管理。
- キーボードショートカット（`j`/`k` 移動、`Ctrl/Cmd+Z` Undo、`Ctrl/Cmd+Y` / `Cmd+Shift+Z` Redo 等）と入力フォーカス保護。
- マウスボタンおよび修飾キーによる「ツール実行」と「カメラ操作」の明確なルーティング。

### Interfaces and dependencies
```ts
export interface GridController {
  getGridState(): Readonly<ActiveGridState>;
  setPlane(plane: GridPlane): void;
  moveOffset(delta: 1 | -1): void; // j -> +1, k -> -1
  clampToProjectSize(maxSize: GridSize): void;
  reset(maxSize: GridSize): void; // resets plane to 'XZ' and all plane offsets to 0 (R002:FR-002)
}
```
- **面と法線軸のマッピング表**:
  | `plane` | 平面を構成する2軸 | 移動する法線軸 (`j`: +1 / `k`: -1) | 有効オフセット範囲 |
  | :--- | :--- | :--- | :--- |
  | `XZ` | X軸, Z軸 | `Y` 軸 | `0 .. maxSize.y - 1` |
  | `XY` | X軸, Y軸 | `Z` 軸 | `0 .. maxSize.z - 1` |
  | `YZ` | Y軸, Z軸 | `X` 軸 | `0 .. maxSize.x - 1` |

### Processing and state
- **平面切替時のオフセット扱い**:
  - 平面切り替え時、新平面の法線軸に対する前回オフセット（各面ごとの最終オフセットを記憶）または `0` を適用し、新しい `maxSize[normalAxis] - 1` でクランプする（直前に編集していたスライス位置に戻れるため初心者にも扱いやすい）。
- **ポインタ入力の割り当て規則**:
  - **ツール実行**: 左クリック / 左ドラッグ（修飾キーなし、または `Shift` のみのとき）。
  - **カメラ回転 (`Orbit`)**: 中ボタンドラッグ（`button === 1`）または `Alt` + 左ドラッグ。
  - **カメラ平行移動 (`Pan`)**: 右ボタンドラッグ（`button === 2`）または `Shift` + 中ボタンドラッグ。
  - **カメラ拡大縮小 (`Zoom`)**: マウスホイール（`wheel` イベント）。
- **キーボード入力保護**:
  - `document.activeElement` が `INPUT`, `TEXTAREA`, `SELECT` または `contentEditable` の場合、`j` / `k` 等のエディタ単体キーショートカットを発火しない（ダイアログでの数値入力やアセット名入力を妨げないため）。

### Errors and edge cases
- 3Dビューポート上で右クリックパンを行った際、`contextmenu` イベントを `preventDefault()` してブラウザメニューが開くのを抑止する。
- `ToolDragging` 状態中にキーボードで `j` / `k` を押された場合は、ストローク中の座標整合性を保つため現在ストロークを確定してからグリッドを移動する（またはストローク中は移動をブロックする）。実装単純性のためストローク中は `j` / `k` を無視する方が安全。
