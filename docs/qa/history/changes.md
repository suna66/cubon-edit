# QA 成果物変更履歴

## QA-CHG-001: 初回 QA テスト設計作成
- **理由**: 現状機能（`FR-001`〜`FR-016`, `NFR-001`〜`NFR-004`, `R002:FR-001`〜`FR-010`, `R002:NFR-001`〜`NFR-004`, `CHG-0001`〜`CHG-0005`, `BUG-001`）に対する新規 QA テスト設計・テストケース整備依頼に基づく初回作成。
- **追加したファイル・ID**:
  - `docs/qa/README.md`, `docs/qa/test-plan.md`, `docs/qa/coverage.md`, `docs/qa/history/impact-analysis.md`, `docs/qa/history/changes.md`
  - `SC-PROJ-001`〜`003` / `TC-PROJ-001`〜`009`（`scenarios/project-layout-and-viewport.md`）
  - `SC-TOOL-001`〜`005` / `TC-TOOL-001`〜`014`（`scenarios/grid-and-drawing-tools.md`）
  - `SC-ASSET-001`〜`004` / `TC-ASSET-001`〜`011`（`scenarios/assets-and-properties.md`）
  - `SC-IO-001`〜`005` / `TC-IO-001`〜`015`（`scenarios/persistence-and-io.md`）
- **更新・廃止したID**: なし（新規作成）。
- **残存リスク・未確認事項**:
  - 未確認質問3件（`QA-Q001`〜`QA-Q003`）を `test-plan.md` に記録済み。
  - 実ブラウザ（WebGPU / HiDPI / OPFS / 外部 glTF ビューア）でのテスト実行は未実施（`mk-tester` 等の実行フェーズ対象）。
