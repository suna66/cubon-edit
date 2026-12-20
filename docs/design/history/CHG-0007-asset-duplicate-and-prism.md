# CHG-0007 アセット複製機能・三角柱アセット（X/Y/Z 90度回転）
- Approval: confirmed（アセット複製・三角柱アセット仕様 Level 3 確定要件 `R004:FR-001`〜`FR-006`, `R004:NFR-001`〜`NFR-004` およびユーザーによる設計変更案承認に基づく）
- Rationale: 既存アセットのプロパティを引き継いだ派生アセットを素早く作成できる複製機能と、底面 `1:1:√2`・高さ `1` の三角柱形状および X/Y/Z 軸 90度単位回転を追加し、マップ表現力と制作効率を向上させる。
- Requirement IDs or labels (no specification paths or links): `R004:FR-001`, `R004:FR-002`, `R004:FR-003`, `R004:FR-004`, `R004:FR-005`, `R004:FR-006`, `R004:NFR-001`, `R004:NFR-002`, `R004:NFR-003`, `R004:NFR-004`
- Affected design IDs and paths:
  - `DES-ARCH-001` (`docs/design/architecture.md`)
  - `DES-DATA-002`, `DES-DATA-004` (`docs/design/data/project-model.md`)
  - `DES-COMP-001` (`docs/design/components/editor-core.md`)
  - `DES-COMP-004` (`docs/design/components/three-viewport.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - `DES-COMP-006` (`docs/design/components/persistence-io.md`)
  - `ADR-0006` (`docs/design/decisions/ADR-0006-asset-shape-geometry-and-rotation.md` — 新規)
  - トレーサビリティ・索引 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0006`)**:
  - `CubeAsset` は `id`, `name`, `color`, `opacity`, `texture`, `keys` のみ保持し、形状は立方体固定・回転指定なし・アセット複製機能も存在しなかった。
  - `CubeMeshManager` と `GlbExporter` は常に `BoxGeometry(1, 1, 1)` と平行移動のみを使用していた。
- **After (`CHG-0007`)**:
  - `CubeAsset` に `shape: 'cube' | 'prism'` と `rotation: { x, y, z }`（各 `0 | 90 | 180 | 270`、中心 `(0, 0, 0)`・オイラー順 `'XYZ'`）を追加。
  - `EditorStore.duplicateAsset(assetId)` と `DuplicateAssetCommand` により、左側 `Assets` パネル各行の `Duplicate` ボタンから元アセットの直下へ `<元名> Copy`（重複時 `Copy 2`, `3`...）を挿入・自動選択（テクスチャ参照カウント対称管理、Undo/Redo 対応）。
  - 共有ジオメトリファクトリにより、底面 `1:1:√2`（`Y = ±0.5`・直角頂点 `(-0.5, -0.5)`）・高さ `1` の 5 面フラット法線三角柱ジオメトリとオイラー `'XYZ'` 回転行列を 3D ビューポートおよび `GlbExporter` で一貫適用。
  - 左側 `Assets` パネルで `prism` 形状のスウォッチを三角形クリップで視覚識別し、右側 `Properties` タブに `Shape`（`Cube` / `Prism`）および `Rotation`（`X/Y/Z`: `0°/90°/180°/270°`）セレクタを追加。
  - OPFS / JSON は `schemaVersion: 2` のまま `shape` / `rotation` を後方互換追加（未定義時デフォルト補完・不正値拒否）。

## Impact analysis
- **データ・ストア層**: `CubeAsset` 構造体・`AssetPatch`・`UpdateAssetCommand`・`EditorStore` へ `shape` / `rotation` と `duplicateAsset` が追加され、既存テストのアセットフィクスチャ更新が必要。
- **3D 描画・GLB 出力層**: `CubeMeshManager` のバケットがジオメトリ種別と回転行列を扱うように拡張され、`GlbExporter` も共有ジオメトリファクトリ経由へ移行する。
- **UI 層**: `AssetPanel` の各行幅（`Duplicate` + `Delete` の2ボタン配置）と `PropertyPanel` のフォーム項目が増加するため、248px / 288px パネル幅でレイアウト崩れしないようコンパクト配置が必要。
- **互換性・マイグレーション**: 既存 `schemaVersion: 1` および旧 `schemaVersion: 2` の OPFS / JSON データは `shape: 'cube'`, `rotation: { x: 0, y: 0, z: 0 }` として完全後方互換で復元される。

## Open questions
- なし（`Q-001`〜`Q-007` すべて確定済み）。

## Implementation notes
- `DuplicateAssetCommand` の `execute` / `undo` / `dispose` における `TextureAssetManager.retain` / `release` の対称性を単体テスト（複製 → 元削除 → Undo → Redo → 50件超過破棄）で検証すること。
- 共有三角柱ジオメトリの頂点境界（`[-0.5, +0.5]^3` 内包）、法線向き（外向き）、UV 範囲（`[0, 1]`）、およびオイラー `'XYZ'` 回転結果がビューポートと `GlbExporter` で一致することを単体テストで検証すること。
- JSON Import で `shape` / `rotation` 省略（旧 v1/v2）の正常復元と、不正値（`shape: 'sphere'`, `rotation.x: 45`, `rotation: null` 等）の `INVALID_ASSET` 拒否を単体テストで検証すること。
