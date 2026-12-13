# 現在のプロジェクト状況

## 現在のフォーカス
- `TASK-0008`（`CHG-0004`: OPFS セーブ/ロード、プロジェクト一覧、JSON Export/Import、glb Export、`document.title` 同期）の仕様化・設計・実装・自動テスト/ビルド検証が完了（`done`）。
- 引き続き、未検証の実ブラウザ確認・ドキュメント整合・QA整備タスク（`EPIC-0002`）および将来拡張候補（`EPIC-0001`）を管理中。

## アクティブタスク
- 進行中（`in_progress`）のタスクなし。
- `done`: `TASK-0001`（low / `CHG-0003`）, `TASK-0008`（low / `CHG-0004` 実装・自動テスト/ビルド確認済み、実ブラウザ未確認）
- `ready`: `TASK-0002`（high）, `TASK-0003`（medium）, `TASK-0004`（medium）, `TASK-0005`（medium）
- `blocked`: `TASK-0006`（medium / `TASK-0004`, `TASK-0005` 完了待ち）
- `inbox`: `TASK-0007`（medium / `TASK-0002` 依存）, `TASK-0009`（low）

## ブロッカー・未決事項
- `TASK-0009` は仕様詳細が未確定のため `inbox`（着手に際しては `/mk-spec` が必要）。
- `TASK-0007` は `.git` 初期化・コミット方針の確認待ちのため `inbox`。

## 推奨される次のステップ
1. `TASK-0002`（high）: `pnpm --dir app dev` で実ブラウザ上の WebGPU 描画・OPFS 保存/ロード・`64×64` サムネイル・JSON/GLB 出力を検証する。
2. `TASK-0003` / `TASK-0004` / `TASK-0005`（medium）: ドキュメント整合（`AGENTS.md`・仕様書補記）と QA テスト設計（`spec-r002` / `CHG-0004` 反映含む）を進める。
3. `TASK-0006`（medium）: 上記完了後に `/mk-verify` で全体の整合性を確認する。

## 最終確認
- `tasks/backlog.md` 集計: Epic 2件（`inbox`: 1, `ready`: 1） / Task 9件（`done`: 2, `ready`: 4, `blocked`: 1, `inbox`: 2）
