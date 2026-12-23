# システム設計 (System Design)

## Scope
- **対象範囲**: ブラウザ上で動作する3Dキューブレベルエディタ「cube-edit」のクライアントアプリケーション全体（ドメイン状態管理、レイヤー重ね描き管理、編集アルゴリズム、WebGPU/WebGL2 3Dビューポート描画、React + Tailwind CSS + daisyUI 4領域UI、入力制御、OPFS プロジェクト永続化、JSON Export/Import、glb Export、および AI・自動化向け操作 API `window.cubeEdit`）。
- **対象外**: バックエンドAPI、認証・認可、クラウド同期、glb インポート、テクスチャエフェクト処理、多言語切替UI（初回は英語固定）、専用 MCP サーバー／ローカルブリッジプロセスの同梱。

## DES-ARCH-001 Overall architecture
- **対応要件**: `FR-002`, `FR-003`, `FR-014`, `NFR-001`, `NFR-003`, `NFR-004`, `R002:FR-001`〜`FR-010`, `R002:NFR-001`〜`NFR-004`, `R003:FR-001`〜`FR-007`, `R003:NFR-001`〜`NFR-003`, `R004:FR-001`〜`FR-006`, `R004:NFR-001`〜`NFR-004`, `R005:FR-001`〜`FR-010`, `R005:NFR-001`〜`NFR-005`
- **目的**: Three.js (`WebGPURenderer`) の描画詳細・React UI・編集ドメインロジック・OPFS 永続化および JSON/glb 入出力パイプラインを疎結合に分離し、60fpsの操作性を維持しつつデータ保全性と拡張性に耐える構造を定義する。

### レイヤ構成と依存方向
依存は外側のプレゼンテーション層（React UI / 3D Viewport）およびインフラ／入出力層（Persistence & Export/Import）から中心のドメイン・アプリケーション層（Editor Core / Data Model）へ向かう単方向とする。ドメイン層は `React`、`three`、OPFS、および DOM API に直接依存しない。また、3D描画には `React Three Fiber` を使用せず、`React` が提供するコンテナ Ref に対してスタンドアロンの `ThreeViewport` をマウント／アンマウントして連携する（`ADR-0003`）。永続化・ファイル入出力は `DES-COMP-006` へ集約する（`ADR-0004`）。

```mermaid
flowchart TB
    subgraph UI["Presentation: React + Tailwind CSS / daisyUI Layer (DES-COMP-005)"]
        Header["HeaderMenu (Home, Save, Export, Undo/Redo, Grid, Tools)"]
        Dialogs["ProjectListDialog (Load/New/Import/Delete) & Export/Save/Discard Dialogs"]
        Assets["AssetPanel (Add/Duplicate/Delete/Select, Shape Swatch)"]
        Props["RightPanel (Properties: Shape/Rotation/Keys & Layers Tabs, Collapsible)"]
        Host["ViewportHost (Ref Mount & StrictMode Guard)"]
        Toast["Error / Warning Toast"]
    end

    subgraph Viewport["Presentation: Standalone Three.js Viewport Layer (DES-COMP-004)"]
        Renderer["ThreeViewport (WebGPURenderer, Camera, Orbit/Pan/Zoom, Thumbnail)"]
        GridVis["3D Slice Grid & HoverPreview & AxisGizmo"]
        CubeRenderer["CubeMeshManager, GeometryFactory & MaterialRegistry"]
        Raycaster["Grid & Cube Raycaster"]
    end

    subgraph IO["Infrastructure: Persistence & Export/Import Layer (DES-COMP-006)"]
        OpfsRepo["OpfsProjectRepository (OPFS projects/<id>/)"]
        JsonCodec["ProjectJsonCodec (Schema v2 Validate & v1 Migrate & Base64)"]
        GlbExp["GlbExporter (Shape/Rotation Merged Meshes & extras)"]
    end

    subgraph API["Automation / External API Layer (DES-COMP-007)"]
        GlobalApi["window.cubeEdit (EditorApi Facade, Validation, Primitives, Batch)"]
    end

    subgraph Core["Application & Domain Layer (DES-COMP-001..003)"]
        Input["InputDispatcher (Shortcuts, Pointer State)"]
        Tools["ToolEngine (Brush, Bucket, Eraser, Pick)"]
        Store["EditorStore & CommandHistory (Undo/Redo, CompositeCommand, isDirty)"]
        GridCtrl["GridController (XZ/XY/YZ, j/k offset)"]
    end

    subgraph Data["Data Model (DES-DATA-001..004)"]
        Project["ProjectState (meta, maxSize, assets, layers, layerCubes)"]
        TexMgr["TextureAssetManager (Validation, Blob Store & ObjectURL RefCount)"]
    end

    UI --> Store
    UI --> GridCtrl
    UI --> TexMgr
    UI --> IO
    UI --> GlobalApi
    GlobalApi --> Store
    GlobalApi --> GridCtrl
    GlobalApi --> TexMgr
    GlobalApi --> IO
    GlobalApi --> Renderer
    Host --> Renderer
    IO --> Project
    IO --> TexMgr
    IO --> Renderer
    Viewport --> Input
    Viewport --> Raycaster
    Input --> Tools
    Input --> GridCtrl
    Tools --> Store
    Store --> Project
    Store --> TexMgr
    Store -- "useSyncExternalStore / Snapshot" --> UI
    Store -- "Cube/Asset Diff Events" --> CubeRenderer
    GridCtrl -- "Plane/Offset Change" --> GridVis
```

### テキスト補足（図の解説）
1. **React + Tailwind CSS / daisyUI Layer** (`DES-COMP-005`): 画面4領域のUI（ヘッダ `Home`/`Save`/`Export`・左パネル・右パネル・プロジェクト一覧/保存/エクスポート/破棄確認モーダル・トースト）および中央ビューポート用 `ViewportHost` を担当し、ダークテーマ固定（`daisyUI`）で描画する。現在プロジェクト名を `document.title`（`cubon - {プロジェクト名}`）へ同期する。
2. **Standalone Three.js Viewport Layer** (`DES-COMP-004`): `ViewportHost` の Ref コンテナ上にマウントされる独立した Three.js エンジン。`WebGPURenderer`（非対応環境では自動的に WebGL2 バックエンドへフォールバック）による描画・カメラ操作・レイキャスト交差判定・`64×64` サムネイルキャプチャを担い、ドメインイベントを購読してシーンを差分更新する。
3. **Persistence & Export/Import Layer** (`DES-COMP-006`): OPFS を用いたプロジェクト単位ディレクトリ永続化（`OpfsProjectRepository`）、`schemaVersion: 2`（`v1` 自動変換および `shape`/`rotation` 後方互換）の厳格検証付き JSON 入出力（`ProjectJsonCodec`）、および Three.js `GLTFExporter` と共有 `GeometryFactory` による形状・回転適用済みアセット単位結合 glb 出力（`GlbExporter`）を担う（`ADR-0004`, `ADR-0005`, `ADR-0006`）。
4. **Automation / External API Layer** (`DES-COMP-007`): 本番ビルドを含め常時 `window.cubeEdit` として公開される操作 API ファサード（`EditorApi`, `ADR-0007`）。厳格入力検証、高レベル形状プリミティブ、`history.batch` トランザクション、カメラ制御／スクリーンショット取得、およびダイアログ非経由の JSON / GLB / OPFS 入出力を統一 `ApiResult<T>` 契約で提供する。将来の MCP／ブリッジ層からもそのまま接続可能。
5. **Application & Domain Layer** (`DES-COMP-001`〜`DES-COMP-003`): React や Three.js、OPFS から独立した純粋 TypeScript モジュール群。ツール計算（連続補間・BFS塗りつぶし）、Undo/Redo コマンド実行（`CompositeCommand` 含む）、`isDirty` 状態管理、グリッド軸・境界管理、ポインタ/キーボード入力調停を行う。
6. **Data Model** (`DES-DATA-001`〜`DES-DATA-004`): 純粋なシリアライズ可能データ構造（`ProjectState`, `ProjectMetadata`, `CubeAsset`, `PlacedCube` マップ、永続化／JSON／glb スキーマ）および画像ファイル検証・バイナリ/ObjectURL メモリ管理（`TextureAssetManager`）を保持する。

### 外部依存とブラウザ実行境界
- **ランタイム依存**: `react`, `react-dom`, `three`（`three/webgpu` エントリによる WebGPU / WebGL2 バックエンド描画・数学ユーティリティ・テクスチャローダ、および `GLTFExporter` / ジオメトリ結合ユーティリティ）。`React Three Fiber` は採用しない。
- **ビルド・スタイリング・開発依存**: `pnpm`、`Vite`、`TypeScript`、`tailwindcss`、`daisyui`。
- **ブラウザAPI**: WebGPU コンテキスト（非対応ブラウザは WebGL2 コンテキストへ自動フォールバック）、OPFS（`navigator.storage.getDirectory()`）、File / Blob API（`File`, `Blob`, `URL.createObjectURL`, `Image` デコード検証、ダウンロードリンク）、Pointer Events / Keyboard Events。ネットワーク通信は行わない。

### 将来拡張への分離ポイント (`NFR-004`)
- **セーブ/ロード・エクスポート拡張**: `ProjectJsonCodec` と `OpfsProjectRepository` の双方に `schemaVersion` を持たせており、将来のフォーマット拡張（テクスチャエフェクト等）時にマイグレーション関数を追加しやすい。
- **テクスチャエフェクト**: `CubeAsset` に将来 `effects` フィールドを追加し、`MaterialRegistry` 内のマテリアル生成パイプラインへ組み込むだけで対応できる。
- **多言語対応**: すべてのUI文言を `i18n` 辞書モジュール（初期は `en` のみ）経由で参照し、React コンポーネント内に英語文字列をハードコードしない。

## Constraints and open questions
- **WebGPU / WebGL2 非対応時の挙動**: 対象ブラウザ（PC最新主要版 `NFR-003`）では WebGPU または自動フォールバック先の WebGL2 が動作するが、ハードウェアアクセラレーション無効環境等で `await renderer.init()` に失敗した場合はエラーバナーを表示してクラッシュを防ぐ（`DES-COMP-004`）。
- **OPFS 非対応環境時の挙動**: 非セキュアコンテキストや一部プライベートブラウジング環境で OPFS が利用不可の場合、セーブ/ロード機能のみ無効化して通知し、JSON/glb の Export およびメモリ上への JSON Import は継続利用できる（`DES-COMP-006`）。
- **未解決の仕様質問**: なし（仕様上の重大事項はすべて確定済み）。
