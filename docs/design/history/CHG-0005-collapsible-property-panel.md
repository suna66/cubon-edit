# CHG-0005 右側プロパティエリアの折りたたみ／再展開対応
- Approval: confirmed（3Dマップ表示領域拡張のため、外部ライブラリ Tweakpane を追加せず既存 `PropertyPanel` の折りたたみ／再展開機能を採用するユーザー決定に基づく）
- Rationale: プロパティ編集を行わない作図作業中に右側プロパティエリアを右端のスリムレールへ折りたたむことで、外部UI依存や React 19 互換リスクを増やさずに中央3Dレベル表示エリアを広く表示できるようにする。
- Requirement IDs or labels (no specification paths or links): `FR-002`, `FR-008`, `AC-004`, `AC-019`, `NFR-004`
- Affected design IDs and paths:
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - トレーサビリティ・索引 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0004`)**:
  - `AppShell` の CSS Grid 列定義が `grid-cols-[248px_minmax(480px,1fr)_288px]` 固定であり、右側 `PropertyPanel` は常に `288px` 幅を占有していた。
- **After (`CHG-0005`)**:
  - `AppShell` が `isPropertyPanelCollapsed` 状態（初期値 `false`）を持ち、展開時 `grid-cols-[248px_minmax(480px,1fr)_288px]` と折りたたみ時 `grid-cols-[248px_minmax(480px,1fr)_40px]` を即時切替（`transition` なし）する。
  - `PropertyPanel` に折りたたみ／再展開トグルボタン（`collapsePanel` / `expandPanel`、`aria-expanded`、`aria-controls`）を追加し、折りたたみ時は `40px` の右端スリムレール（再展開ボタン＋縦書きラベル）として表示する。
  - 左側 `AssetPanel`（`248px`）は常時表示を維持する。

## Impact analysis
- **UI 層 (`DES-COMP-005`)**: `AppShell`, `PropertyPanel`, および `UIDictionary`（`propertyPanel.collapsePanel` / `expandPanel`）を更新する。
- **3D 描画層 (`DES-COMP-004`)**: 既存の `ResizeObserver` により `ViewportHost` の幅拡張へ自動追従するため変更不要（`transition` なしのため WebGPU サーフェスへの連続リサイズ負荷も発生しない）。
- **データ・状態整合 (`REV-F001`)**: 折りたたみ遷移時に `PropertyForm` のアンマウント時 `flushPending()` により未確定入力が安全にコミットされるため、編集中値の取りこぼしを防げる。
- **互換性**: 初期状態は展開（`collapsed = false`）のため、既存の `PropertyPanel` テストおよび `AC-004` / `AC-009` / `AC-018` との互換性を維持する。

## Open questions
- なし（スリムレール型 A 案・対象パネルは右側のみ・仕様補記ありで確定済み）。

## Implementation notes
- `PropertyPanel` の展開・折りたたみ切替ボタンにフォーカス復帰可能なアクセシブル属性（`aria-expanded`, `aria-controls="property-panel-body"`, `aria-label`）を設定すること。
- 折りたたみ中に編集中アセットを変更または `Undo`/`Redo` した場合でも、再展開時に最新のストア値を反映することを UI テストで検証すること。
