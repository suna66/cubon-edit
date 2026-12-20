# CHG-0008 AI 向け操作 API (`window.cubeEdit`) の追加
- Approval: confirmed（操作 API の追加仕様 Level 3 確定要件 `R005:FR-001`〜`FR-010`, `R005:NFR-001`〜`NFR-005` およびユーザーによる設計変更案承認に基づく）
- Rationale: AI エージェントが写真などの入力情報をもとに分類アセット・色分け・任意テクスチャ付きのボクセルマップを自動生成・視覚確認・入出力できるよう、ブラウザグローバル操作 API（`window.cubeEdit`）およびトランザクション一括編集基盤を追加する。
- Requirement IDs or labels (no specification paths or links): `R005:FR-001`, `R005:FR-002`, `R005:FR-003`, `R005:FR-004`, `R005:FR-005`, `R005:FR-006`, `R005:FR-007`, `R005:FR-008`, `R005:FR-009`, `R005:FR-010`, `R005:NFR-001`, `R005:NFR-002`, `R005:NFR-003`, `R005:NFR-004`, `R005:NFR-005`
- Affected design IDs and paths:
  - `DES-COMP-007` (`docs/design/components/editor-api.md` — 新規)
  - `ADR-0007` (`docs/design/decisions/ADR-0007-window-editor-api-and-batch-transactions.md` — 新規)
  - `DES-ARCH-001` (`docs/design/architecture.md`)
  - `DES-COMP-001` (`docs/design/components/editor-core.md`)
  - `DES-COMP-004` (`docs/design/components/three-viewport.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - `DES-COMP-006` (`docs/design/components/persistence-io.md`)
  - トレーサビリティ・索引 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0007`)**:
  - `cube-edit` の操作経路は React UI パネルと 3D ビューポート上のポインタ／キーボード操作に限定されており、AI エージェントが状態参照・アセット作成・大量ボクセル一括配置・カメラ制御／スクリーンショット取得・JSON/GLB/OPFS 入出力をプログラム的に呼び出す公式 API が存在しなかった。
  - `EditorStore` には複数コマンドを 1 回の Undo にまとめて失敗時ロールバックするトランザクション機構がなく、カメラ操作・任意解像度スクリーンショット取得 API も未公開だった。
- **After (`CHG-0008`)**:
  - 本番ビルドを含め常時 `window.cubeEdit` として操作 API ファサード（`EditorApi`, `DES-COMP-007`）を公開し、将来の MCP／ブリッジ層からも接続可能な純粋 JSON ベースの統一応答契約（`ApiResult<T>`・構造化エラーコード）を導入する。
  - `project`, `assets`, `layers`, `cubes`, `history`, `viewport`, `io`, `opfs` および自己発見 `getCapabilities()` の全名前空間を提供し、高レベル形状プリミティブ（`fillBox`, `fillHollowBox`, `clearBox`, `clearLayer`）と厳格アトミック検証、非表示レイヤーへの明示 `layerId` 書き込み、確認ダイアログなしの即時プロジェクト作成・読込に対応する。
  - テクスチャ貼付 API は Base64 / Data URL / `Uint8Array` / `Blob` のみ許可し外部 URL からの `fetch` を禁止したうえで、既存の 5MB 上限・PNG/JPEG/WebP マジックバイト検証・参照カウント管理をそのまま適用する。
  - `EditorStore` へ `addAssetWithOptions`, `applyBatchCubeChanges`, および `CompositeCommand` ベースのトランザクション（`beginTransaction` / `commitTransaction` / `rollbackTransaction`）を追加し、`history.batch` による 1-Undo 集約と失敗時全ロールバックを実現する。
  - `ThreeViewport` へ `getCameraState`, `setCameraState`, `setCameraPreset`, および最新フレームをフラッシュ描画する `captureScreenshot`（PNG Data URL、解像度 `64..2048` px）を追加する。

## Impact analysis
- **ドメイン・ストア層 (`DES-COMP-001`)**: `EditorStore` に新規メソッドと `CompositeCommand` を追加するが、既存メソッドのシグネチャや振る舞いは維持するため後方互換である。
- **3D ビューポート層 (`DES-COMP-004`)**: カメラ位置／プリセット操作と任意サイズスクリーンショット取得メソッドを追加する。描画ループ・レイキャスト・既存 `captureThumbnail` の挙動には影響しない。
- **UI 層 (`DES-COMP-005`)**: `EditorProvider` と `ViewportHost` で `EditorApi` の生成・`window.cubeEdit` 公開・`ThreeViewport` アダプタ登録・アンマウント時クリーンアップ（StrictMode 耐性）を追加する。画面レイアウト自体は変更しない。
- **永続化・入出力層 (`DES-COMP-006`)**: 既存の `schemaVersion: 2` や OPFS ディレクトリ構造は変更せず、`EditorApi` から直接呼び出される利用経路とエラーコードマッピングを追加する。
- **互換性・マイグレーション**: 既存プロジェクトデータ・OPFS 保存データ・JSON/GLB フォーマットとの完全後方互換を維持する。

## Open questions
- なし（`Q-001`〜`Q-008` および設計詳細の確認ポイント 2 件すべて承認済み）。

## Implementation notes
- `history.batch` の失敗時ロールバック（アセット作成＋ボクセル配置後の 2 ステップ目失敗で、アセット・配置・テクスチャ参照カウント・Undo スタックが開始前と完全一致すること）を単体テストで検証すること。
- `assets.setTexture` で Base64 / Data URL / `Uint8Array` / `Blob` の正常適用と、外部 URL（`http://`/`https://`）・5MB 超・非対応フォーマット・不正 Base64 の拒否および参照カウント対称性を単体テストで検証すること。
- `cubes.set` / `cubes.fillBox` / `cubes.fillHollowBox` における範囲外座標・非整数座標・存在しない `assetId` 混入時の厳格アトミック検証（無変更保証）と、10,000 セル一括配置の単一コマンド実行を単体テストで検証すること。
- `opfs.*` で `SAFE_PROJECT_ID_RE` 違反（`../evil` 等）・未存在 ID・OPFS 非対応環境時のエラーコード返却、および `listProjects()` 実行時にサムネイル `ObjectURL` リークが起きないことを検証すること。
- React `<StrictMode>` の二重マウント／アンマウントでも `window.cubeEdit` が正常に公開・クリーンアップされることを結合テストで検証すること。
