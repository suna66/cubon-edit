# バックログ

## EPIC-0001 オプション・拡張機能
- Status: inbox
- Priority: low
- Goal: 初回実装スコープ外の任意機能・拡張機能（Optional）を整理・実装する。

## TASK-0001 キューブのパラメータに Key0〜Key5 の自由入力テキスト欄を追加する
- Epic: EPIC-0001
- Type: feature
- Status: done
- Priority: low
- Depends on: []
- Specification: FR-016, AC-018
- Design: DES-DATA-002, DES-COMP-001, DES-COMP-005
- Change: CHG-0003
- Evidence: `pnpm --dir app test` (8 files / 24 tests passed), `pnpm --dir app run typecheck` (passed), `pnpm --dir app run build` (passed)
- Notes: Optional タスク（ユーザー明示指定）

### Description
`CubeAsset` のプロパティとして `key0`〜`key5` の6つの単一行テキストフィールド（各最大128文字・空文字許容・Undo/Redo対応）を追加し、`PropertyPanel` の `Custom Keys` セクションで編集可能にする。仕様化（`FR-016`, `AC-018`）、設計（`CHG-0003`）、実装、および自動テスト・ビルド検証を完了。

## TASK-0008 セーブ・ロード（プロジェクト保存・読込）および JSON / glb 入出力機能の実装
- Epic: EPIC-0001
- Type: feature
- Status: done
- Priority: low
- Depends on: []
- Specification: R002:FR-001..FR-010, R002:NFR-001..NFR-004, AC-001..AC-012
- Design: DES-ARCH-001, DES-DATA-001..004, DES-COMP-001, DES-COMP-004..006, ADR-0004
- Change: CHG-0004
- Evidence: `pnpm --dir app test` (11 files / 34 tests passed), `pnpm --dir app run typecheck` (passed), `pnpm --dir app run build` (passed)
- Notes: Optional タスク（将来拡張、`spec-r002` / `CHG-0004` にて仕様化・設計・実装。実ブラウザ OPFS / WebGPU サムネイル・テクスチャ付き GLB の目視確認は未実施）

### Description
OPFS プロジェクト単位ディレクトリへの手動セーブ・ロード・削除、サムネイル（`64×64`）付き `Home` プロジェクト一覧ダイアログ、JSON Export/Import（Base64 テクスチャ埋め込み選択・新プロジェクト作成インポート・厳格スキーマ検証）、glb Export（アセット単位メッシュ結合・`key0`〜`key5` の `extras` 出力）、および `document.title` 同期（`cubon - {プロジェクト名}`）の仕様化・設計・実装・自動テスト/ビルド検証を完了。

## TASK-0009 テクスチャエフェクトおよび多言語対応の検討・実装
- Epic: EPIC-0001
- Type: feature
- Status: inbox
- Priority: low
- Depends on: []
- Specification: FR-003, スコープ・前提（初回対象外）
- Notes: Optional タスク（将来拡張）

### Description
初回除外事項であるテクスチャエフェクト機能および英語以外の多言語表示（`UIDictionary` 拡張）について、将来フェーズとして要件整理・設計・実装を行う。

## EPIC-0002 初回実装の検証・ドキュメント整合・リリース準備
- Status: ready
- Priority: high
- Goal: 実装済み初回版（CHG-0002 および REV-001 修正反映後）について、実ブラウザ動作確認・品質検証・ドキュメント整合・リポジトリ管理を完了させる。

## TASK-0002 実ブラウザ（WebGPU / WebGL2）での 3D 描画・操作検証
- Epic: EPIC-0002
- Type: verification
- Status: ready
- Priority: high
- Depends on: []
- Specification: NFR-001, NFR-003, AC-001..AC-017
- Design: DES-COMP-004, DES-COMP-005, CHG-0002

### Description
`pnpm --dir app dev` を用いて実ブラウザ上で `WebGPURenderer`（および非対応環境での WebGL2 フォールバック）、立体3Dグリッド、半透明キューブ、`AxisGizmo`、カメラ/描画ツール操作、`New Project` 時のリソース解放、テクスチャアップロードおよび OS カラーピッカー動作を検証する。

## TASK-0003 ルート AGENTS.md の最新化（app/ 構成反映）
- Epic: EPIC-0002
- Type: maintenance
- Status: ready
- Priority: medium
- Depends on: []
- Evidence: `app/package.json`, `AGENTS.md`

### Description
ルート `AGENTS.md` に残っている未スキャフォールド表記を更新し、現行 `app/` 配下のスタック（React / Tailwind CSS / daisyUI / Three.js WebGPU / Vitest + happy-dom）および実行コマンドを `/mk-agents` で最新化する。

## TASK-0004 仕様書へのツール・立体グリッド詳細の補記整合
- Epic: EPIC-0002
- Type: change
- Status: ready
- Priority: medium
- Depends on: []
- Specification: FR-004, FR-008, FR-013
- Design: DES-COMP-002, DES-COMP-004, CHG-0002

### Description
設計・実装へ反映済みの詳細（`Pick` 後の `Brush` 自動切替、1unit厚みの立体3Dグリッド表示、`Eraser` の現在グリッド層限定削除）を `/mk-spec` で仕様書側へも補記し、仕様と設計・実装を一致させる。

## TASK-0005 QA テスト設計（docs/qa/）の作成
- Epic: EPIC-0002
- Type: verification
- Status: ready
- Priority: medium
- Depends on: []
- Specification: FR-001..FR-015, NFR-001..NFR-004, AC-001..AC-017
- Design: DES-ARCH-001, DES-COMP-001..005, CHG-0002

### Description
`/mk-qa` を用いて仕様・設計に基づくテスト計画・テストシナリオ・テストケース（WebGPU/WebGL2、React StrictMode、UI/入力境界含む）を `docs/qa/` に整備する。

## TASK-0006 仕様・設計・実装・テスト間の静的整合検証
- Epic: EPIC-0002
- Type: verification
- Status: blocked
- Priority: medium
- Depends on: [TASK-0004, TASK-0005]
- Blocked by: TASK-0004, TASK-0005
- Specification: FR-001..FR-015, NFR-001..NFR-004
- Design: DES-ARCH-001, DES-DATA-001..003, DES-COMP-001..005

### Description
仕様補記（`TASK-0004`）および QA テスト設計（`TASK-0005`）完了後、`/mk-verify` を用いて仕様・設計・実装・QA 間のトレーサビリティと網羅性を横断検証する。

## TASK-0007 Git リポジトリの初期化と初回コミット整理
- Epic: EPIC-0002
- Type: maintenance
- Status: inbox
- Priority: medium
- Depends on: [TASK-0002]

### Description
現在 `.git` が未初期化であるため、`git init` および初回コミット対象・メッセージ規約の確認と初期コミット実施についてユーザー承認を得て進める。
