# CHG-0003 キューブアセットへのカスタムプロパティ key0〜key5 追加
- Approval: confirmed（仕様完成度 Level 3 の確定要件 `FR-016` / `Q-011` およびユーザーによる設計変更提案承認に基づく）
- Rationale: 利用者が各キューブアセットにゲームロジックや将来のレベル出力向けメタデータを自由に付与できるよう、右側プロパティエリアおよび `CubeAsset` モデルへ `key0`〜`key5` の6つの単一行テキストフィールドを追加する。
- Requirement IDs or labels (no specification paths or links): `FR-016`, `FR-015`, `FR-003`, `NFR-004`
- Affected design IDs and paths:
  - `DES-DATA-002` (`docs/design/data/project-model.md`)
  - `DES-COMP-001` (`docs/design/components/editor-core.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - トレーサビリティ一覧 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0002`)**:
  - `CubeAsset` は `id`, `name`, `color`, `opacity`, `texture` のみ保持し、右側プロパティエリアもこれらの編集欄のみ提供していた。
- **After (`CHG-0003`)**:
  - `CubeAsset` に `keys: Record<'key0' | 'key1' | 'key2' | 'key3' | 'key4' | 'key5', string>`（初期値すべて `""`、最大 `128` 文字）を追加。
  - `EditorStore` / `UpdateAssetCommand` が `keys` のシャローコピー保持および値比較・Undo/Redo に対応する。
  - `PropertyPanel` の Texture セクション下に `Custom Keys`（`key0`〜`key5` の単一行テキスト入力6欄、空文字許容、`onBlur` / `Enter`（`!isComposing`）/ アンマウント時フラッシュで Undo コミット）を配置する。

## Impact analysis
- **3D描画層（`DES-COMP-004`）への影響**: `keys` は非描画メタデータのため、`ThreeViewport` / `MaterialRegistry` / `CubeMeshManager` の変更は不要。
- **データ・状態層への影響**: `CubeAsset` の型に必須フィールド `keys` が追加されるため、`EditorStore` の初期化・`addAsset`・`commands.ts`・関連テストで初期値ヘルパ（`createDefaultAssetKeys()`）を適用する必要がある。
- **互換性・マイグレーション**: 初回実装では永続化（セーブ/ロード）対象外のため、既存保存データの移行影響はない。

## Open questions
- なし（`Q-011` を含めすべて確定済み）。

## Implementation notes
- `PropertyForm` の `key0`〜`key5` 入力欄は `<input type="text" maxLength={128}>` とし、`InputDispatcher` の既存 `isEditableElement` ガードによりフォーカス中の `j`/`k` 誤発火を防止すること。
- `key0`〜`key5` 編集中に別アセットへ切り替えた場合でも、`PropertyForm` のアンマウント時フラッシュにより編集中の値が元アセットへ安全にコミットされ、他アセットを汚染しないこと（`REV-F001` 対策の維持）。
