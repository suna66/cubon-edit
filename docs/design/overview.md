# システム概要（Overview）

## システム境界

`cube-edit`（デプロイ名称 `cubon-edit`）は、完全クライアントサイドで動作する Web ベースの 3D キューブ（ボクセル）レベルエディタ（SPA）である。バックエンド API・認証・クラウド同期は持たず、すべての編集・描画・永続化・エクスポートをブラウザ内で完結する。

- **空間・座標規約:** 右手 Y-up 座標系（`1 セル = 1.0 unit`、セル `(x, y, z)` の中心は `(x+0.5, y+0.5, z+0.5)`）。プロジェクトサイズは各軸 `1..64` の整数（初期値 `16×16×16`）。
- **対象外:** クラウド同期・リモート保存、GLB インポート、テクスチャエフェクト、英語以外の UI 多言語表示、狭幅モバイルレイアウト。

## 主要コンポーネントと責務

| 層 | パス | 責務 |
| --- | --- | --- |
| UI 層 | `app/src/ui/` | React ワークスペース、モーダル `<dialog>`、トースト通知、`EditorProvider` による依存注入と状態購読 |
| Core 層 | `app/src/core/` | `EditorStore`（プロジェクト状態・Command 履歴・トランザクション）、`GridController`（3D スライス）、`ToolEngine`（描画アルゴリズム）、`InputDispatcher`（ショートカット）、`EditorApi`（`window.cubeEdit` 外部操作窓口） |
| Model 層 | `app/src/model/` | ドメイン定数・座標/色/キー正規化、`TextureAssetManager`（画像検証・ObjectURL 参照カウント管理） |
| Viewport 層 | `app/src/viewport/` | `ThreeViewport`（Three.js スタンドアロン管理）、`CubeMeshManager`（`InstancedMesh` 差分更新）、`MaterialRegistry`（通常／非アクティブ透過マテリアル）、`geometry-factory`（Cube/Prism 共通形状・回転行列）、`AxisGizmo` |
| IO 層 | `app/src/io/` | OPFS 永続化（`OpfsProjectRepository`）、JSON v2/v1 入出力とスキーマ検証（`ProjectJsonCodec` / `project-schema`）、GLB 出力（`GlbExporter`）、ファイルダウンロード補助 |
| i18n 層 | `app/src/i18n/` | UI 文字列辞書（英語固定） |

## 外部連携・ブラウザ API

- **3D 描画:** Three.js `WebGPURenderer` 優先・非対応環境では WebGL2 自動フォールバック（双方不可時はエラーバナー表示）。
- **ローカル永続化:** ブラウザ OPFS（`navigator.storage.getDirectory()`）。非対応環境では保存系のみ無効化し、新規作成および JSON / GLB 入出力を継続利用可能とする。
- **ファイル入出力:** File / Blob / ObjectURL / Canvas 2D によるテクスチャ読込、JSON / GLB ダウンロード、64×64 サムネイルおよびスクリーンショット生成。
- **外部操作ファサード:** `window.cubeEdit`（v1.0.0）によるダイアログなしのプログラマティック操作。
- **ホスティング:** Cloudflare Workers Static Assets（SPA フォールバック配信）。

## 主要データフロー

```mermaid
flowchart LR
  User["User (UI / Pointer / Keyboard)"] --> UI["UI Layer (React)"]
  User --> Viewport["ThreeViewport (Raycasting / OrbitControls)"]
  Agent["External Caller (window.cubeEdit)"] --> Api["EditorApi"]

  UI --> Store["EditorStore (State / History)"]
  UI --> Grid["GridController"]
  Viewport --> Tools["ToolEngine"]
  Tools --> Store
  Api --> Store
  Api --> Grid
  Api --> Viewport

  Store -->|StoreChangeEvent| UI
  Store -->|StoreChangeEvent| Viewport
  Grid -->|GridState| UI
  Grid -->|GridState| Viewport

  Store <--> Tex["TextureAssetManager"]
  UI <--> IO["IO Layer (OPFS / JSON / GLB)"]
  Api <--> IO
  IO <--> Tex
  IO --> Browser["Browser Storage / Downloads"]
```

## 機能設計一覧

- [workspace-and-viewport.md](workspace-and-viewport.md) — ワークスペース UI・3D ビューポート・グリッドスライス・カメラ・ショートカット
- [editing-and-layers.md](editing-and-layers.md) — 描画ツール・レイヤー管理・Undo/Redo 履歴
- [assets-and-textures.md](assets-and-textures.md) — キューブアセット・形状/回転・プロパティ・テクスチャ管理
- [project-persistence-and-io.md](project-persistence-and-io.md) — プロジェクト管理・OPFS 永続化・JSON / GLB 入出力
- [operation-api.md](operation-api.md) — 外部操作 API（`window.cubeEdit`）

## Decisions

- 2026-12-23: React UI と Three.js を疎結合に保ち 3D 描画オーバーヘッドを抑えるため、`React Three Fiber` は採用せず `ViewportHost` から `ThreeViewport` を直接マウントしストア差分購読で同期する。
- 2026-12-23: ビューポート（`three/webgpu`）と GLB エクスポート（`three`）間の形状・回転差異を防止するため、Cube/Prism ジオメトリと変換行列は `geometry-factory` の純粋関数を単一ソースとして共有する。
- 2026-12-23: 設計正本は本ディレクトリ（`docs/design/`）のみを SSOT とし、現行実装の静的解析結果（`docs/reverse/`）を承認のうえ初期ベースラインとして確定した。
