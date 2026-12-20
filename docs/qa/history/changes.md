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

---

## QA-CHG-002: レイヤー機能・アセット複製/三角柱回転・実装先行 UI 調整への QA 設計アップデート
- **理由**: 現状実装・仕様/設計更新（`CHG-0006` レイヤー機能、`CHG-0007` アセット複製・三角柱＋X/Y/Z 90度回転、および実装先行 UI 調整 `QA-REF-001`〜`003`）を `docs/qa/` のテスト設計へ反映する依頼に基づくアップデート。
- **追加したファイル・ID**:
  - `docs/qa/scenarios/layers-and-overlap.md`（新規）: `SC-LAYER-001`〜`003` / `TC-LAYER-001`〜`009`
  - `docs/qa/scenarios/project-layout-and-viewport.md`: `SC-PROJ-004` / `TC-PROJ-010`〜`011`
  - `docs/qa/scenarios/assets-and-properties.md`: `SC-ASSET-005`〜`006` / `TC-ASSET-012`〜`016`
  - `docs/qa/scenarios/persistence-and-io.md`: `TC-IO-016`〜`019`
  - `docs/qa/test-plan.md`: `RISK-008`, `RISK-009`, `QA-Q004`, `QA-Q005`
  - `docs/qa/coverage.md`: `R003:FR-001`〜`NFR-003`, `R004:FR-001`〜`NFR-004`, `QA-REF-001`〜`003` のカバレッジ行
- **更新したID**:
  - `TC-PROJ-002`, `TC-PROJ-004`, `TC-PROJ-008`, `TC-TOOL-001`〜`003`, `TC-TOOL-008`, `TC-TOOL-010`, `TC-ASSET-001`〜`002`, `TC-IO-001`, `TC-IO-006`（`Layer`→`Slice` 改称、`schemaVersion: 2`、アイコンボタンの `aria-label` 操作手順、タブ化連携へ更新）
  - `docs/qa/README.md`, `docs/qa/test-plan.md`, `docs/qa/coverage.md`, `docs/qa/history/impact-analysis.md`, `docs/qa/history/changes.md`
- **廃止したID**: なし。
- **残存リスク・未確認事項**:
  - 未確認質問は計5件（`QA-Q001`〜`QA-Q005`）を `test-plan.md` に記録済み（`QA-Q004`/`QA-Q005` は実装先行 UI 調整の仕様・設計反映待ち）。
  - 本作業は QA テスト設計の更新のみであり、テスト実行・自動テストコード生成・プロダクションコード変更は行っていない。
