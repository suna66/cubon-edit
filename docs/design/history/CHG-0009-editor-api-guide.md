# CHG-0009 AI 向け API 利用ガイド取得 API (`getGuide`) の追加
- Approval: confirmed（ユーザーによる `spec-r005` への `window.cubeEdit.getGuide(topic?)` 追加および `CHG-0009` 設計・実装依頼に基づく）
- Rationale: AI エージェントが外部ドキュメントを参照せずに `window.cubeEdit` の座標系・典型ワークフロー・引数契約・エラーコード・実行可能スニペットをオンデマンドに取得できるようにし、コンテキスト消費を抑えつつ API の正確な利用を促進する。
- Requirement IDs or labels (no specification paths or links): `R005:FR-011`, `R005:FR-002`, `R005:NFR-005`
- Affected design IDs and paths:
  - `DES-COMP-007` (`docs/design/components/editor-api.md`)
  - トレーサビリティ・索引 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0008`)**:
  - `window.cubeEdit.getCapabilities()` がバージョン・名前空間ごとのメソッド名・制約値・`opfsAvailable` のみを返していたため、AI エージェントは引数契約・座標系規約・エラーコード一覧・実行可能なワークフロー例を API 自体から取得できなかった。
- **After (`CHG-0009`)**:
  - `window.cubeEdit.getGuide(topic?)` を追加する。
  - `topic` は `'overview' | 'quickstart' | 'project' | 'assets' | 'textures' | 'layers' | 'cubes' | 'history' | 'viewport' | 'io' | 'opfs' | 'errors'` をサポートし、省略時は `'overview'` を返す。
  - 応答は JSON シリアライズ可能な `ApiResult<ApiGuideDto>`（`apiVersion`, `topic`, `availableTopics`, `title`, `summary`, `markdown`, `examples`）とし、不正な `topic` には `availableTopics` を `details` に含む `INVALID_ARGUMENT` エラーを返す。

## Impact analysis
- **外部 API 層 (`DES-COMP-007`)**: `CubeEditApi` / `EditorApi` への純粋な読み取り専用メソッド追加のみであり、既存メソッド・ドメイン層 (`EditorStore`)・UI 層・永続化フォーマットへの破壊的影響はない。
- **互換性・マイグレーション**: 100% 後方互換。データスキーマ変更なし。

## Open questions
- なし。

## Implementation notes
- ガイド本文は定数データ（例: `API_GUIDE_TOPICS` と `buildApiGuide(topic)`）として純粋関数で生成し、`EditorApi` の本体サイズを肥大化させないよう `app/src/core/editor-api-guide.ts` へ分離する。
- 全トピックの返却値が JSON シリアライズ可能であること、状態を変更しないこと、不正トピックで `INVALID_ARGUMENT` + `availableTopics` を返すことを単体テストで検証すること。
