# cube-edit QA テスト設計ドキュメント

## 目的とスコープ
本ディレクトリ（`docs/qa/`）は、3Dキューブレベルエディタ「cube-edit」の現状機能に対する **QA テスト設計・テストケース**（人間が実行可能かつ自動テスト化・`mk-tester` による実ブラウザ検証の入力となる Markdown 成果物）を管理する。

- **対象スコープ**:
  - プロジェクト作成・4領域英語UI・右側プロパティエリア折りたたみ・WebGPU/WebGL2 3Dビューポート描画・カメラ操作（`FR-001`〜`FR-004`, `FR-014`, `NFR-001`, `NFR-003`, `NFR-004`, `AC-001`〜`AC-005`, `AC-015`, `AC-017`, `AC-019`, `BUG-001`）
  - 3Dグリッド面切替・`j`/`k` 移動・描画ツール（Brush / Bucket / Eraser / Pick）・Undo/Redo（`FR-004`〜`FR-006`, `FR-010`〜`FR-013`, `FR-015`, `AC-005`〜`AC-007`, `AC-011`〜`AC-014`, `AC-016`）
  - 参照共有型キューブアセット管理・色/不透明度/テクスチャ検証・カスタムキー `key0`〜`key5`（`FR-007`〜`FR-009`, `FR-016`, `NFR-002`, `AC-008`〜`AC-010`, `AC-018`）
  - OPFS セーブ/ロード・`Home` プロジェクト一覧（`64×64` サムネイル）・JSON Export/Import（`schemaVersion: 2` / `v1` 自動変換）・glb Export・ブラウザタイトル同期（`R002:FR-001`〜`FR-010`, `R002:NFR-001`〜`NFR-004`, `R002:AC-001`〜`AC-012`）
  - レイヤー重ね描き・非アクティブレイヤー60%透過表示・右側 `Properties`/`Layers` タブ・ヘッダ `Slice` 改称（`R003:FR-001`〜`FR-007`, `R003:NFR-001`〜`NFR-003`, `R003:AC-001`〜`AC-012`）
  - アセット複製・三角柱アセット（底面 `1:1:√2`・高さ `1`）・X/Y/Z 90度単位回転・三角形スウォッチ識別（`R004:FR-001`〜`FR-006`, `R004:NFR-001`〜`NFR-004`, `R004:AC-001`〜`AC-008`）
  - 実装先行 UI 調整項目（`QA-REF-001`〜`003`: アイコン化・`Slice` 枠線除去・下部ヒント削除、`Needs clarification` 扱い）
- **対象外**:
  - テスト実行結果の記録（実行結果・エビデンスは `docs/qa/executions/RUN-NNNN/` が正本）
  - テクスチャエフェクト機能、英語以外の多言語表示、クラウド同期、glb インポート

## 成果物一覧
| ファイル | 役割 |
| :--- | :--- |
| [test-plan.md](test-plan.md) | テスト方針、品質リスク、テストレベル・技法選定、未確認事項（`QA-QNNN`）、他スキルへのハンドオフ候補 |
| [coverage.md](coverage.md) | 要件ID（`FR-*`, `NFR-*`, `R002:*`, `R003:*`, `R004:*`, `BUG-001`, `QA-REF-*`）とテストケースIDの設計カバレッジ対応表 |
| [scenarios/project-layout-and-viewport.md](scenarios/project-layout-and-viewport.md) | プロジェクト初期化・4領域UI・プロパティ開閉・`Slice` 改称・アイコン/表示確認・3Dビューポート描画・カメラ操作シナリオ（`SC-PROJ-*` / `TC-PROJ-*`） |
| [scenarios/grid-and-drawing-tools.md](scenarios/grid-and-drawing-tools.md) | 3Dグリッド制御・描画ツール・Undo/Redo シナリオ（`SC-TOOL-*` / `TC-TOOL-*`） |
| [scenarios/assets-and-properties.md](scenarios/assets-and-properties.md) | アセット管理・複製・三角柱/回転・プロパティ編集・テクスチャ検証・カスタムキーシナリオ（`SC-ASSET-*` / `TC-ASSET-*`） |
| [scenarios/layers-and-overlap.md](scenarios/layers-and-overlap.md) | レイヤー管理タブ・重ね描き・非アクティブ60%透過・ツール別レイヤー制限シナリオ（`SC-LAYER-*` / `TC-LAYER-*`） |
| [scenarios/persistence-and-io.md](scenarios/persistence-and-io.md) | OPFS セーブ/ロード・一覧ダイアログ・JSON v2/v1 入出力・glb 出力シナリオ（`SC-IO-*` / `TC-IO-*`） |
| [history/impact-analysis.md](history/impact-analysis.md) | 仕様・設計・不具合修正に対する QA 影響分析記録 |
| [history/changes.md](history/changes.md) | QA 成果物自体の変更履歴 |

## ID 規約と設計ステータス定義
- **シナリオID**: `SC-<AREA>-NNN`（`PROJ`, `TOOL`, `ASSET`, `LAYER`, `IO`）
- **テストケースID**: `TC-<AREA>-NNN`（廃止IDは再利用しない）
- **上流未採番参照ID**: `QA-REF-NNN`（仕様・設計書に未反映の実装先行変更等を追跡するため [coverage.md](coverage.md) でマッピング）
- **未確認質問ID**: `QA-QNNN`（[test-plan.md](test-plan.md) の「質問・確認」節で一元管理）
- **設計ステータス（Design status）**:
  - `Confirmed`: 確定仕様（`FR-*`, `R002:*`, `R003:*`, `R004:*`）に基づき期待結果が確定しているケース
  - `Needs clarification`: 仕様間の不整合や未定義の数値基準等により、期待結果の確認が必要なケース（該当 `QA-QNNN` へ紐付け）
  - `Retired`: 仕様変更等で対象外となったケース（履歴保持のため ID は残す）
- **設計カバレッジ（Design coverage）**: `Designed` / `Partial` / `Uncovered` / `Blocked`（いずれも**テスト設計上の網羅状態**を示し、テスト実行結果やコードカバレッジを意味しない）
