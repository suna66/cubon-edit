# コンポーネント設計: 4領域UIレイアウト (UI Layout)

## DES-COMP-005 React + Tailwind CSS / daisyUI 4領域UI構成と英語UI辞書
Requirement IDs or labels: `FR-001`, `FR-002`, `FR-003`, `FR-005`, `FR-007`, `FR-008`, `FR-009`, `FR-015`, `FR-016`, `NFR-002`, `NFR-003`, `NFR-004`, `R002:FR-001`〜`FR-010`, `R002:NFR-002`, `R003:FR-003`, `R003:FR-006`, `R003:FR-007`, `R004:FR-001`, `R004:FR-002`, `R004:FR-003`, `R004:FR-006`, `R004:NFR-004`, `R005:FR-001`, `R005:NFR-001`

### Responsibilities
- `React` コンポーネント群＋`Tailwind CSS`＋`daisyUI`（ダークテーマ固定：`data-theme="dark"`）による4領域レイアウト（ヘッダメニュー、左側アセットエリア、中央3Dレベル表示エリア、右側プロパティエリア）の構築。
- ヘッダのプロジェクト操作（`Home` / `Save` / `Export`）およびモーダル群（プロジェクト一覧ダイアログ `ProjectListDialog`、新規作成ダイアログ、初回保存名入力ダイアログ、JSON エクスポート設定ダイアログ、未保存破棄確認ダイアログ、削除確認ダイアログ）の制御。
- ブラウザタイトルバー（`document.title`）への `cubon - {プロジェクト名}` 同期表示（`R002:FR-010`）。
- ユーザー入力の受付（アセット追加/削除、色/不透明度/テクスチャ/`key0`〜`key5` 設定フォーム、ツール・グリッド面切替）とエラー・警告通知トースト表示。
- `ViewportHost` コンポーネントの Ref を通じたスタンドアロン `ThreeViewport`（`DES-COMP-004`）の安全なマウント／イベント購読連携、およびサムネイルキャプチャ呼び出し橋渡し。
- 将来の多言語対応（`NFR-004`）を見据えた英語UIテキスト辞書（`en`）の集約管理。

### Interfaces and dependencies
```ts
/** Central UI text dictionary interface for future i18n expansion (NFR-004) */
export interface UIDictionary {
  readonly header: {
    appTitle: string;         // "cube-edit"
    home: string;             // "Home"
    save: string;             // "Save"
    saveUnavailableTooltip: string; // "OPFS storage is unavailable in this browser."
    exportMenu: string;       // "Export"
    exportJson: string;       // "Export JSON..."
    exportGlb: string;        // "Export GLB"
    undo: string;             // "Undo"
    redo: string;             // "Redo"
    gridPlaneLabel: string;   // "Grid Plane"
    offsetLabel: string;      // "Slice" (renamed from "Layer" per R003:FR-007)
    decreaseLayerLabel: string; // "Decrease Slice"
    increaseLayerLabel: string; // "Increase Slice"
    tools: Record<ToolType, string>; // "Brush" | "Bucket" | "Eraser" | "Pick"
  };
  readonly assetPanel: {
    title: string;            // "Cube Assets"
    addAsset: string;         // "+ Add Cube"
    duplicateAsset: string;   // "Duplicate" (R004:FR-001)
    deleteAsset: string;      // "Delete"
    confirmDeleteUsed: (name: string, count: number) => string;
  };
  readonly propertyPanel: {
    title: string;            // "Properties"
    collapsePanel: string;    // "Collapse Properties"
    expandPanel: string;      // "Expand Properties"
    noSelection: string;      // "Select a cube asset to edit properties."
    nameLabel: string;        // "Name"
    shapeLabel: string;       // "Shape" (R004:FR-002)
    shapeCube: string;        // "Cube"
    shapePrism: string;       // "Prism"
    rotationLabel: string;    // "Rotation" (R004:FR-003)
    rotationAxes: Record<'x' | 'y' | 'z', string>; // "X" | "Y" | "Z"
    colorLabel: string;       // "Color"
    opacityLabel: string;     // "Opacity"
    textureLabel: string;     // "Texture"
    uploadTexture: string;    // "Upload Image"
    clearTexture: string;     // "Clear"
    customKeysLabel: string;  // "Custom Keys"
    keyLabels: Record<CubeAssetKeyName, string>; // "key0".."key5"
  };
  readonly layersPanel: {
    tabLabel: string;         // "Layers"
    propertiesTabLabel: string; // "Properties"
    addLayer: string;         // "+ Add Layer"
    dimInactiveLabel: string; // "Dim Inactive (60% transparent)"
    showLayer: string;        // "Show Layer"
    hideLayer: string;        // "Hide Layer"
    moveUp: string;           // "Move Up"
    moveDown: string;         // "Move Down"
    deleteLayer: string;      // "Delete"
    defaultLayerName: (index: number) => string; // "Layer N"
    confirmDeleteTitle: string;
    confirmDeleteUsed: (name: string, count: number) => string;
    cannotDeleteLast: string;
    cannotEditHiddenLayer: string;
  };
  readonly projectListDialog: Record<string, unknown>; // title, newProject, importJson, delete, empty, opfsUnavailable, confirmDelete
  readonly saveProjectDialog: Record<string, unknown>; // title, nameLabel, save, cancel
  readonly jsonExportDialog: Record<string, unknown>;  // title, embedTexturesLabel, export, cancel
  readonly discardDialog: Record<string, unknown>;     // title, message, discard, cancel
  readonly newProjectDialog: Record<string, unknown>;
  readonly viewport: Record<string, unknown>;
  readonly notifications: Record<string, string>;
  readonly errors: Record<string, string>;
}
```
- **依存**: `react`, `react-dom`, `tailwindcss`, `daisyui`, `EditorStore` (`DES-COMP-001`), `ToolEngine` (`DES-COMP-002`), `GridController` (`DES-COMP-003`), `ThreeViewport` (`DES-COMP-004`), `OpfsProjectRepository` / `ProjectJsonCodec` / `GlbExporter` (`DES-COMP-006`)。

### Processing and state
- **React コンポーネント分割と状態購読**:
  - `AppShell`: 4領域 CSS Grid（展開時 `grid-cols-[248px_minmax(480px,1fr)_288px]` / 右プロパティ折りたたみ時 `grid-cols-[248px_minmax(480px,1fr)_40px]`、`grid-rows-[52px_minmax(0,1fr)]`）のルートシェル。`data-theme="dark"` を適用。`isPropertyPanelCollapsed` 状態（初期値 `false`）を保持し、WebGPU サーフェスの連続リサイズ負荷を避けるため幅切替は CSS `transition` なしの即時切替とする。`useEffect` で `document.title = \`cubon - \${snapshot.projectName}\`` を同期更新する（`R002:FR-010`）。
  - `HeaderMenu`: `Home`（`ProjectListDialog` 起動）、`Save`（OPFS 非対応時は `disabled`＋ツールチップ、`isDirty` 時は視覚インジケータ表示）、`Export`（`Export JSON...` / `Export GLB` のメニューまたはドロップダウン）、`Undo`/`Redo`、ツール選択ボタン群、グリッド面切替 (`XZ`/`XY`/`YZ`) ＋ `-`/`+` レイヤ移動ボタン（`R002:FR-009`）。従来の `New Project`・`Load (Coming Soon)` ボタンは `Home` ダイアログへ統合する。
  - `ProjectListDialog`: `Home` ボタン押下で開くモーダル。
    - ヘッダ部に `New Project` ボタンと `Import`（JSON）ボタンを配置。
    - 一覧部に保存済みプロジェクトの `64×64` サムネイル（未取得時はフォールバックアイコン）、プロジェクト名、サイズ（例: `16×16×16`）、最終更新日時、選択ロード操作、および削除ボタン（削除確認モーダル付き）を表示。
    - ダイアログクローズ時に一覧用のサムネイル `ObjectURL` をすべて `revokeObjectURL` する。
    - OPFS 非対応時は一覧部に非対応メッセージを表示しつつ `New Project` と `Import` ボタンを有効のまま提供する。
  - `SaveProjectDialog` / `JsonExportDialog` / `DiscardConfirmDialog`:
    - `SaveProjectDialog`: 未保存プロジェクトの初回 `Save` 時にプロジェクト名を入力・確定するモーダル。
    - `JsonExportDialog`: JSON Export 時に「Include textures (Base64)」チェックボックスを選択してダウンロードを実行するモーダル。
    - `DiscardConfirmDialog`: `store.isDirty() === true` の状態で `Load` / `New Project` / `Import` を実行しようとした際に破棄確認を行うモーダル（`Cancel` に `autoFocus`）。
  - `AssetPanel`: 左側アセット一覧・追加・**複製 (`Duplicate`)**・削除、および使用中アセット削除時の確認 `<dialog className="modal">`（`Cancel` に `autoFocus`）。各アセット行にはプレビュースウォッチ（`asset.shape === 'prism'` の場合は CSS `clip-path: polygon(0 0, 100% 0, 0 100%)` 等による直角三角形スウォッチで立方体と視覚識別 `R004:FR-006`）・アセット名・`Duplicate` ボタン（`aria-label="Duplicate <AssetName>"`）・`Delete` ボタンを `248px` 幅に収まるコンパクトレイアウトで配置する。左側パネルは常時表示（`248px`）とする。
  - `PropertyPanel`: 右側パネル（`collapsed: boolean`, `onToggleCollapse: () => void`、`Properties` / `Layers` タブ切替 `R003:FR-003`）。
    - **展開時 (`288px`)**: ヘッダ部に **`Properties` / `Layers` タブ**と `collapsePanel` トグルボタン（`aria-expanded="true"`, `aria-controls="property-panel-body"`）を配置する。
      - `Properties` タブ: 選択アセットの Name / **Shape（`Cube` / `Prism` セレクタ `R004:FR-002`）** / **Rotation（`X` / `Y` / `Z` 各軸 `0° / 90° / 180° / 270°` セレクタ 3列配置 `R004:FR-003`）** / Color (Picker + HEX) / Opacity (`range` スライダ) / Texture (`Upload` / `Clear`) / Custom Keys（`key0`〜`key5` 単一行テキスト入力6欄、最大 `128` 文字）。タブ切替・アセット切替・折りたたみ時は `PropertyForm` アンマウントの `flushPending()` により未確定入力を安全にコミットする。`select` フォーカス時はグローバルショートカットを抑止する。
      - `Layers` タブ: `+ Add Layer` ボタン、「全レイヤー通常表示（透過プレビュー一時OFF）」切替トグル（`dimInactiveLayers`）、およびレイヤー一覧（表示/非表示アイコン、アクティブ選択、インライン名前編集、上下並び替えボタン、確認ダイアログ付き削除ボタン・最後の1件は削除不可）。
    - **折りたたみ時 (`40px` 右端スリムレール)**: 上部に `expandPanel` トグルボタン（`aria-expanded="false"`, `aria-controls="property-panel-body"`）と縦書きラベルのみを表示し、中央3Dビューポート領域を約 `+248px` 拡張する。
  - `ViewportHost`: `<div ref={hostRef} />` を提供し、`useEffect` 内で `ThreeViewport` を `mount()` / `dispose()` する。また `EditorStore` と `GridController` の差分イベントを直接 `ThreeViewport` へ転送し、サムネイル取得用のハンドルを `AppShell` へ公開するとともに、マウント完了後に `ViewportApiAdapter` を `EditorApi`（`DES-COMP-007`）へ登録し、アンマウント時に登録解除する。右プロパティパネル開閉によるコンテナ幅変化は `ThreeViewport` 側の `ResizeObserver` で自動追従する。
  - `EditorProvider` の `window.cubeEdit` 公開ライフサイクル（`R005:FR-001`, `ADR-0007`）: `EditorProvider` はサービス集合（`store`, `textureManager`, `gridController`, `opfsRepository`, `jsonCodec`, `glbExporter`）から `EditorApi` インスタンスを構築し、`useEffect` で `window.cubeEdit` へアタッチする。アンマウント時は `window.cubeEdit === ownApi` を確認したうえで `delete window.cubeEdit` を行い、React `<StrictMode>` の二重マウント時でも後続マウントの参照を誤消去しないようにする。
  - `NewProjectDialog` / `ToastRegion`: daisyUI の `modal`（ネイティブ `<dialog>.showModal()` 併用）と `toast` 領域で構成し、プロジェクト名＋サイズ入力および通知メッセージ（エラー・警告・完了）を `aria-live="assertive"` と組み合わせて表示する。
- **状態同期フック**:
  - `useSyncExternalStore` により `EditorStore.getSnapshot()` および `GridController.getGridState()` を購読し、React StrictMode でもティアリングのない UI 更新を行う。

### Errors and edge cases
- `selectedAssetId === null` の場合、右側プロパティエリアの入力コントロールは非表示とし、プレースホルダ文言（`"Select a cube asset to edit properties."`）を表示する。
- ブラウザ幅が `1280px` 未満に縮小された場合でも、最小幅制約・パネル内スクロール（`overflow-y-auto`）により中央3Dビューポート領域が潰れないようにする。
- 編集内容が存在する状態でブラウザタブ閉じ・リロードを行う場合、`beforeunload` で標準確認を促し誤操作による消失を緩和する。
