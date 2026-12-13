# CHG-0004 セーブ・ロード（OPFS）と JSON / glb エクスポート・インポート対応
- Approval: confirmed（セーブ・ロードおよびエクスポート・インポート仕様 Level 3 確定要件 `R002:FR-001`〜`FR-010`, `R002:NFR-001`〜`NFR-004` およびユーザーによる設計変更案承認に基づく）
- Rationale: ブラウザ内永続ストレージ（OPFS）でのプロジェクト保存・サムネイル付き一覧管理・削除、JSON フォーマットによるデータ入出力（テクスチャ Base64 埋め込み選択・新プロジェクト作成インポート）、および glb フォーマットによる3Dモデル出力を追加し、レベル作成の継続性と外部ツール連携を実現する。
- Requirement IDs or labels (no specification paths or links): `R002:FR-001`, `R002:FR-002`, `R002:FR-003`, `R002:FR-004`, `R002:FR-005`, `R002:FR-006`, `R002:FR-007`, `R002:FR-008`, `R002:FR-009`, `R002:FR-010`, `R002:NFR-001`, `R002:NFR-002`, `R002:NFR-003`, `R002:NFR-004`
- Affected design IDs and paths:
  - `DES-ARCH-001` (`docs/design/architecture.md`)
  - `DES-DATA-001`, `DES-DATA-002`, `DES-DATA-003`, `DES-DATA-004` (`docs/design/data/project-model.md`)
  - `DES-COMP-001`, `DES-COMP-003` (`docs/design/components/editor-core.md`)
  - `DES-COMP-004` (`docs/design/components/three-viewport.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - `DES-COMP-006` (`docs/design/components/persistence-io.md` — 新規)
  - `ADR-0004` (`docs/design/decisions/ADR-0004-opfs-storage-and-export-pipeline.md` — 新規)
  - トレーサビリティ一覧 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0003`)**:
  - プロジェクトはブラウザメモリ上のみ保持され、ヘッダには `New Project` と無効化された `Save (Coming Soon)` / `Load (Coming Soon)` が配置されていた。
  - JSON / glb のエクスポートおよびインポート機能は存在しなかった。
- **After (`CHG-0004`)**:
  - `DES-COMP-006` として `OpfsProjectRepository`（プロジェクト単位ディレクトリ `project.json` + `textures/` + `64×64` `thumbnail.png`）、`ProjectJsonCodec`（`schemaVersion: 1`、Base64 埋め込み ON/OFF、厳格検証・プロトタイプ汚染対策・未埋め込み警告）、`GlbExporter`（1キューブ = `1.0 unit`、Y-up 右手系、アセット単位メッシュ結合、`BLEND`、`extras` へ `key0`〜`key5` 出力）を追加。
  - `EditorStore` へ `ProjectMetadata`（`id`, `name`, `updatedAt`）・`savedRevision` ベースの `isDirty` 管理・`loadProject` / `markSaved` / `markDetachedFromStorage` を追加し、`TextureAssetManager` で元画像 `Blob` の保持・復元に対応。
  - `ThreeViewport` へ `captureThumbnail(size = 64)` を追加。
  - `HeaderMenu` を `Home` / `Save` / `Export` へ再編し、`ProjectListDialog`（`64×64` サムネイル付き一覧・ロード・`New Project`・`Import`・削除）、`SaveProjectDialog`、`JsonExportDialog`、`DiscardConfirmDialog`、および `document.title = "cubon - " + projectName` 同期を追加。

## Impact analysis
- **データ・ドメイン層**: `ProjectData` に `meta: ProjectMetadata` が追加され、`EditorSnapshot` へ `projectId`, `projectName`, `isDirty` が露出される。既存テストのファクトリ・スナップショット検証は初期値（`name: "Untitled"`, `id: null`, `isDirty: false`）へ追随する。
- **3D描画層**: `ThreeViewport` に `captureThumbnail(64)` を追加するのみで、既存の描画ツール・立体3Dグリッド・レイキャスト挙動への破壊的影響はない。
- **UI 層**: `HeaderMenu` から `New Project`・`Load (Coming Soon)` が `ProjectListDialog`（`Home`）へ移動するため、既存の `HeaderMenu` / `UIDictionary` テストを更新する必要がある。
- **互換性・マイグレーション**: 初回永続化導入のため既存 OPFS 保存データの移行は不要。JSON スキーマは初期値 `schemaVersion: 1` を必須とし将来の互換性拡張に備える。

## Open questions
- なし（全仕様項目・設計判断確定済み）。

## Implementation notes
- OPFS テストは仮想 `FileSystemDirectoryHandle` モックを用いてユニットテストで保存・一覧・ロード・削除・非対応時フォールバックを検証すること。
- `ProjectJsonCodec` は `JSON.parse` 後の危険キー検査・座標範囲・`assetId` 参照・Base64 デコード失敗時の `TextureRef` ロールバックをユニットテストで網羅すること。
- `GlbExporter` は一時生成した `BufferGeometry`・`Material`・`Texture` を `finally` ブロックで必ず `dispose()` し、空マップ時は `EMPTY_MAP` エラーを返すこと。
- `ProjectListDialog` のサムネイル用 `ObjectURL` はダイアログ閉鎖・一覧再取得時に確実に `URL.revokeObjectURL` すること。
