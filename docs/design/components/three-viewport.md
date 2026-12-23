# コンポーネント設計: 3Dビューポート (Three.js Viewport)

## DES-COMP-004 Three.js WebGPU レンダラ・シーン・マテリアル同期 (ThreeViewport)
Requirement IDs or labels: `FR-004`, `FR-005`, `FR-009`, `FR-010`, `FR-013`, `FR-014`, `NFR-001`, `NFR-003`, `R002:FR-001`, `R002:FR-003`, `R003:FR-001`, `R003:FR-002`, `R003:FR-004`, `R003:NFR-003`, `R004:FR-002`, `R004:FR-003`, `R004:FR-004`, `R004:NFR-001`, `R005:FR-009`, `R005:NFR-001`

### Responsibilities
- Three.js スタンドアロンインスタンス（`three/webgpu` の `WebGPURenderer`、`PerspectiveCamera`、`Scene`、`OrbitControls` カスタマイズ）の非同期初期化とリサイズ追従（`React Three Fiber` は使用しない）。
- 配置済みキューブの効率的な描画（アセット単位 `InstancedMesh` とマテリアル共有）。
- 1unit厚みを持つ立体3Dグリッド層・外周強調フレーム・プロジェクト外枠バウンディングボックス・ホバーセルハイライト・座標軸ギズモの描画。
- ポインタ位置からのグリッド面レイキャストおよび配置済みキューブへのレイキャスト（Eraser の現在グリッド層制限含む）。

### Interfaces and dependencies
```ts
export interface ThreeViewport {
  mount(container: HTMLElement): Promise<boolean>;
  dispose(): void;
  setProjectSize(size: GridSize): void;
  syncGrid(grid: ActiveGridState, maxSize: GridSize): void;
  applyCubeDiff(diffs: readonly CubeDiff[], assetsMap: ReadonlyMap<AssetId, CubeAsset>): void;
  rebuildAllCubes(cubes: ReadonlyMap<CoordKey, AssetId>, assetsMap: ReadonlyMap<AssetId, CubeAsset>): void;
  syncAssetMaterial(asset: CubeAsset): void;
  syncAssetGeometry(asset: CubeAsset): void; // swaps bucket geometry ('cube'|'prism') and recomputes rotated instance matrices (R004:FR-002, FR-003)
  removeAssetMesh(assetId: AssetId): void;
  setActiveTool(tool: ToolType): void;
  captureThumbnail(size?: number): Promise<Blob | null>; // default 64x64 PNG for OPFS project list (R002:FR-001, FR-003)
  getCameraState(): CameraState; // returns { position, target } (R005:FR-009)
  setCameraState(state: CameraState): void; // moves camera + OrbitControls target immediately (R005:FR-009)
  setCameraPreset(preset: CameraPreset): CameraState; // 'isometric' | 'front' | 'back' | 'left' | 'right' | 'top' (R005:FR-009)
  captureScreenshot(options?: {
    readonly width?: number;
    readonly height?: number;
    readonly includeGrid?: boolean;
  }): Promise<string | null>; // flushes scene & renders PNG Data URL (64..2048px, default 512x512) (R005:FR-009)
}
```
- **依存**: `three/webgpu`（`WebGPURenderer` による WebGPU 優先＋WebGL2 自動フォールバック）、`OrbitControls`、`ToolEngine` (`DES-COMP-002`)、`ProjectData` の読み取り契約 (`DES-DATA-001`, `DES-DATA-002`)。

### Processing and state
1. **非同期初期化と React StrictMode 耐性**:
   - `mount()` 内で `new THREE.WebGPURenderer({ antialias: true })` を生成し、`await renderer.init()` を完了させてからキャンバスを `container` へ追加・`OrbitControls` 初期化・描画ループを開始する。
   - React 開発時の `<StrictMode>` 二重マウント／即座のアンマウントに備え、`disposed` フラグを保持する。`await renderer.init()` 完了時点で既に `dispose()` 済みならキャンバスを DOM へ追加せず `renderer.dispose()` して早期終了する。
2. **カメラ・コントロール設定 (`FR-014`)**:
   - `OrbitControls` の `mouseButtons` を設計通りにカスタマイズする：
     - `MIDDLE`: `THREE.MOUSE.ROTATE`（`Shift` 押下時は一時的に `THREE.MOUSE.PAN`）
     - `RIGHT`: `THREE.MOUSE.PAN`
     - `LEFT`: 無効（`Alt` キー押下中のみ一時的に `THREE.MOUSE.ROTATE` を有効化してトラックパッド利用者を支援し、通常左ドラッグは `controls.enabled = false` にしてツール専用とする）。
   - `enableDamping = true`（滑らかな回転・減速）、`minDistance = 2`、`maxDistance = max(maxSize) * 4.5` 程度に設定し、プロジェクト変更時はカメラ注視点を `(maxX/2, maxY/2, maxZ/2)` へ初期化する。
3. **共有ジオメトリファクトリ・回転行列・レイヤー×アセット別 `InstancedMesh` 管理 (`FR-009`, `R003:FR-002`, `R004:FR-002`, `R004:FR-003`, `ADR-0005`, `ADR-0006`)**:
   - **共有ジオメトリファクトリ (`geometry-factory.ts`)**: `CubeMeshManager` と `GlbExporter` の双方で同一の基準ジオメトリと回転行列を共用する。
     - `cube`: 1辺 `1.0` の `BoxGeometry(1, 1, 1)`（中心 `(0, 0, 0)`、`[-0.5, +0.5]^3`）。
     - `prism`（三角柱 L3 詳細仕様）: 回転 `(0, 0, 0)` 時に `[-0.5, +0.5]^3` 内へ収まり、上下面（`Y = +0.5`, `Y = -0.5`）が頂点 `(-0.5, -0.5)`, `(+0.5, -0.5)`, `(-0.5, +0.5)`（XZ 平面）の直角二等辺三角形（辺比 `1 : 1 : √2`）、高さ方向が Y 軸（`1 unit`）となる 5 面を面独立（フラット法線・計 18 頂点・8 三角形・右手系外向きワインディング）で生成する：
       - 上面 (`Y = +0.5`, 法線 `(0, +1, 0)`): 1 三角形、UV は正方形 `[0,1]^2` の半分（`(0,1), (0,0), (1,1)` 等、辺比を保つ無歪み割り当て）。
       - 下面 (`Y = -0.5`, 法線 `(0, -1, 0)`): 1 三角形、同様に正方形 `[0,1]^2` の半分 UV。
       - 背面 (`Z = -0.5`, `1×1` 矩形, 法線 `(0, 0, -1)`): 2 三角形、UV `[0,1]×[0,1]`。
       - 左面 (`X = -0.5`, `1×1` 矩形, 法線 `(-1, 0, 0)`): 2 三角形、UV `[0,1]×[0,1]`。
       - 斜面（`(+0.5, y, -0.5)`〜`(-0.5, y, +0.5)`, `√2×1` 矩形, 法線 `(+1/√2, 0, +1/√2)`): 2 三角形、UV `[0,1]×[0,1]`。
     - **回転行列合成 (`composeCellMatrix(coord, rotation)`)**: セル中心 `(coord.x + 0.5, coord.y + 0.5, coord.z + 0.5)` への平行移動と、`THREE.Euler(degToRad(rotation.x), degToRad(rotation.y), degToRad(rotation.z), 'XYZ')` による中心 `(0, 0, 0)` まわりの回転を合成した `THREE.Matrix4` を生成する（`cube` / `prism` 共通）。
   - `MaterialRegistry` は各 `CubeAsset` につき **通常バリアント**（`opacity = asset.opacity / 100`）と **非アクティブ透過バリアント**（`effectiveOpacity = (asset.opacity / 100) * 0.4`, `transparent: true`, `depthWrite: false`）の2つの `MeshStandardMaterial` を共有保持し、元の `CubeAsset.opacity` 本体は変更しない。
   - `CubeMeshManager` は `${layerId}|${assetId}` をキーとして `THREE.InstancedMesh`（共有 `cubeGeometry` または `prismGeometry`）を管理し、`layer.visible === false` のレイヤーに属するバケットは `mesh.visible = false` とする。
   - **`syncAssetGeometry(asset)`**: アセットの `shape` 変更時は全レイヤーの該当バケットの `mesh.geometry` を対応する共有ジオメトリへ差し替え、`rotation` 変更時は当該バケット内の全配置セルのインスタンス行列を `composeCellMatrix(coord, asset.rotation)` で再計算して `instanceMatrix.needsUpdate = true` および `computeBoundingSphere()` を更新する（レイキャスト境界も整合させる）。
   - **アクティブ切替・透過プレビュー一時OFF (`dimInactiveLayers`)**:
     - `isDimmed = dimInactiveLayers && layerId !== activeLayerId` に応じて、対象レイヤーの各 `InstancedMesh` に通常/透過マテリアルバリアントを割り当てる。
     - **描画順 (`renderOrder`) と Z ファイティング緩和**:
       - アクティブレイヤー不透明: `renderOrder = 0`（`depthWrite: true`）
       - アクティブレイヤー半透明: `renderOrder = 2`（`depthWrite: false`）
       - 非アクティブ透過レイヤー: `renderOrder = 1`（`depthWrite: false`）
       これにより同一座標 `(x, y, z)` に複数レイヤーの立方体・三角柱が重畳しても、アクティブレイヤーが常に視認優先される。
   - **座標とインスタンスの双方向マッピング**:
     - `coords: CoordKey[]` と `coordToLocation: Map<string, { layerId: LayerId; assetId: AssetId; instanceId: number }>`（キー `${layerId}|${coordKey}`）を維持する。
     - キューブ削除時は `InstancedMesh` の最終インスタンスを空きスロットへスワップ移動して `count--` する swap-remove（計算量 `O(1)`）を行い、全再構築を避ける。
     - インスタンス数が現在バッファ容量（初期256）を超えた場合のみ、容量を2倍にした新しい `InstancedMesh` を確保して差し替える。
   - **マテリアル更新 (`FR-009`)**:
     - `syncAssetMaterial(asset)` 呼び出し時、該当アセットの通常・透過両バリアントの `MeshStandardMaterial` を更新する。テクスチャには `THREE.SRGBColorSpace` と `magFilter = THREE.NearestFilter` を適用する。
4. **立体3Dグリッド層・外枠・ホバー表示 (`FR-004`, `FR-005`, `FR-006`)**:
   - 選択中の `activePlane`（`XZ` / `XY` / `YZ`）と `offset` に基づき、現在層 `[clampedOffset, clampedOffset + 1]` を表現する **1unit厚みの立体3Dグリッド** を描画する：
     - 底面（`clampedOffset`）と上面（`clampedOffset + 1`）の両方に1unit格子線を描き、すべての格子交点を1unit長の垂直エッジで結んで1×1×1セルの立体構造を単一 `THREE.LineSegments`（`vertexColors: true`）で表現する。
     - アクティブ層の外周ボックス（`EdgesGeometry`）をアクセント色（`#6495f9`）の `THREE.LineSegments` で強調描画する。
     - レイキャスト用不可視プレーン（`PlaneGeometry`、側面サイズ順は `YZ` 面のみ `(sizeV, sizeU)` として縦横逆転を防止）は立体セル中央 `clampedOffset + 0.5` に配置する。
   - プロジェクト全体サイズを示すワイヤーフレーム枠（`EdgesGeometry`）を常時表示する。
   - マウスホバー中のセルには半透明ハイライトボックスを表示する（Brush=青、Bucket=緑、Pick=黄、Eraser=現在グリッド層上の配置済みキューブのみ赤表示・層外は非表示）。
5. **レイキャスト分離 (`FR-010`, `FR-013`, `R003:FR-004`)**:
   - **Brush / Bucket 用**: アクティブグリッドの不可視 `PlaneGeometry` メッシュのみに対してレイキャストを実行し、`0 <= u < maxU && 0 <= v < maxV` 内のセル座標を返す。これにより、既にキューブが存在するセル上でも正確に上書き対象座標を取得できる。
   - **Eraser 用**: **アクティブレイヤーかつ表示中**の `InstancedMesh` のみに対してレイキャストを実行し、最も手前のヒット結果から正確な配置済みキューブ座標 `hitCubeCoord` を取得する（適用は現在グリッドスライス層上に限定）。
   - **Pick 用**: **表示中の全レイヤー**の `InstancedMesh` に対してレイキャストを実行し、最も手前のヒット結果 `{ layerId, coord }` から参照アセットを取得する。
6. **座標軸ギズモ**:
   - ビューポート右下にオーバーレイカメラで `X (Red) / Y (Green) / Z (Blue)` 軸ギズモを描画する。`WebGPURenderer` のビューポート／シザー原点は左上（Top-Left, Y-down）であるため、`y = height - sizePx - padding` を指定する。
7. **サムネイルキャプチャ (`captureThumbnail(size = 64)`) および API 向けカメラ制御・スクリーンショット (`R005:FR-009`)**:
   - プロジェクト保存時およびインポート後の OPFS 登録時に、現在の3Dシーン（グリッド・ホバープレビュー・ギズモを一時非表示または含めない構成も選択可）を `renderer.render(scene, camera)` で直前描画し、メインキャンバスからオフスクリーン `HTMLCanvasElement`（`64×64`、アスペクト比を維持した中央クロップ縮小）へ転写して `canvas.toBlob(..., 'image/png')` で PNG `Blob` を生成する。
   - レンダラ未初期化・破棄済み、または WebGPU 制約等で `toBlob` が `null` / 例外となった場合は保存全体を失敗させず `null` を返し、プロジェクト一覧ダイアログ側でフォールバックプレースホルダを表示する。
   - **カメラ制御 (`getCameraState` / `setCameraState` / `setCameraPreset`)**:
     - `setCameraState({ position, target })` は `camera.position` と `controls.target` を即時設定し、`controls.update()` を実行してダンピング遅延なしに視点へ反映する。
     - `setCameraPreset(preset)` は現在の `maxSize` 中心 `(cx, cy, cz) = (maxX/2, maxY/2, maxZ/2)` と代表寸法 `d = max(maxX, maxY, maxZ)` を基準に、全体が視野に収まる距離で各プリセット（`isometric`, `front` (+Z), `back` (-Z), `left` (-X), `right` (+X), `top` (+Y 微小 Z オフセット付き）のカメラ座標を設定し、更新後の `CameraState` を返す。
   - **スクリーンショット取得 (`captureScreenshot`)**:
     - 呼び出し直前に `controls.update()` および `includeGrid === false`（既定）時のグリッド・ホバープレビュー一時非表示を行い、`renderer.render(scene, camera)` で最新フレームを明示フラッシュ描画したうえで、オフスクリーン `HTMLCanvasElement`（`width × height`、既定 `512×512`、許容 `64..2048` px）へ転写し `canvas.toDataURL('image/png')` を返す（終了時にグリッド可視状態を必ず復元する）。レンダラ未初期化・破棄済み時は `null` を返し、`EditorApi` 側で `VIEWPORT_UNAVAILABLE` へ変換する。

### Errors and edge cases
- `WebGPURenderer` 生成または `await renderer.init()` で例外が発生した場合（WebGPU・WebGL2 双方無効環境）は、キャンバス領域に英語エラーバナー（`"WebGPU / WebGL is not supported or is disabled in your browser."`）を表示し、アプリ全体のクラッシュを防止する。
- ブラウザリサイズ時は `ResizeObserver` で中央3Dレベル表示エリアのコンテナサイズ変化を検知し、`camera.aspect` と `renderer.setSize` を更新する。
- `dispose()` 時は `disposed = true` を設定し、すべての Geometry / Material / Texture / Renderer / ResizeObserver を明示的に破棄しGPUメモリリークを防ぐ。
