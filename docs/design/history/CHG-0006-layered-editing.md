# CHG-0006 レイヤー機能（重ね描き・非アクティブ透過表示・タブUI・Slice 改称・schemaVersion: 2）
- Approval: confirmed（レイヤー機能仕様 Level 3 確定要件 `R003:FR-001`〜`FR-007`, `R003:NFR-001`〜`NFR-003` およびユーザーによる設計変更案承認に基づく）
- Rationale: イラストソフトのように複数レイヤーでキューブを重ね描き・管理できるようにし、非アクティブレイヤーを不透明度40%（透明度60%）で透過表示することで有効レイヤーへの配置・編集を見やすくする。あわせて既存ヘッダの `Layer` 表記を `Slice` へ改称して用語混同を解消する。
- Requirement IDs or labels (no specification paths or links): `R003:FR-001`, `R003:FR-002`, `R003:FR-003`, `R003:FR-004`, `R003:FR-005`, `R003:FR-006`, `R003:FR-007`, `R003:NFR-001`, `R003:NFR-002`, `R003:NFR-003`
- Affected design IDs and paths:
  - `DES-ARCH-001` (`docs/design/architecture.md`)
  - `DES-DATA-001`, `DES-DATA-003`, `DES-DATA-004` (`docs/design/data/project-model.md`)
  - `DES-COMP-001`, `DES-COMP-002` (`docs/design/components/editor-core.md`)
  - `DES-COMP-004` (`docs/design/components/three-viewport.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - `DES-COMP-006` (`docs/design/components/persistence-io.md`)
  - `ADR-0005` (`docs/design/decisions/ADR-0005-layer-model-and-schema-v2.md` — 新規)
  - トレーサビリティ・索引 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0005`)**:
  - 配置キューブは単一の `Map<CoordKey, AssetId>` で管理され、レイヤー分け・重ね描きは不可だった。
  - ヘッダの法線軸グリッド位置は `Layer: 0 / N` と表示されていた。
  - OPFS / JSON は `schemaVersion: 1` のみ対応していた。
- **After (`CHG-0006`)**:
  - `CubeLayer`・`layerOrder`・`activeLayerId`・`layerCubes`・`dimInactiveLayers` を導入し、同一座標 `(x, y, z)` での異レイヤー重複配置に対応。
  - `MaterialRegistry` の `(assetId, isDimmed)` 2バリアントと `CubeMeshManager` の `${layerId}:${assetId}` バケット管理により、非アクティブ表示中レイヤーを `(asset.opacity / 100) * 0.4`（`depthWrite: false`, `renderOrder: 1`）で透過表示する。
  - 右側パネルを `Properties` / `Layers` タブ構成（`40px` 折りたたみ維持）とし、`Layers` タブで追加・削除（最後の1件保護・確認付き）・選択・表示/非表示・名前変更・上下並び替えおよび透過プレビュー一時OFFトグルを提供する。
  - ヘッダの既存 `Layer: 0 / N` を `Slice: 0 / N`（`Decrease Slice` / `Increase Slice`）へ改称する。
  - OPFS / JSON を `schemaVersion: 2` へ拡張し、旧 `v1` 読込時は `Layer 1` へ自動変換。GLB Export は表示中レイヤーのみ・元不透明度で出力する。

## Impact analysis
- **データ・ストア層**: `ProjectData` の `cubes` が `layerCubes` へ移行するため、`EditorStore`・`commands.ts`・`ToolEngine`・関連ユニットテストが横断的に影響を受ける。
- **3D 描画層**: `CubeMeshManager` と `MaterialRegistry` の内部キーがレイヤー対応に更新される。
- **UI 層**: ヘッダの `Layer` → `Slice` 改称と右側パネルのタブ化により、`UIDictionary` と UI テストのラベル検証を更新する必要がある。
- **互換性・マイグレーション**: 既存 `schemaVersion: 1` OPFS / JSON は読込時に `Layer 1` へ自動変換するためデータ損失はない。

## Open questions
- なし（`Q-001`〜`Q-007` すべて確定済み）。

## Implementation notes
- `v1`→`v2` マイグレーション（`project-schema.ts`）は `schemaVersion: 1` の旧データ読込・`layerId` 不正参照拒否・異レイヤー同座標許可の単体テストで検証すること。
- タブ切替（`Properties` ↔ `Layers`）時は `PropertyForm` アンマウントによる `flushPending()` が動作することを確認すること。
