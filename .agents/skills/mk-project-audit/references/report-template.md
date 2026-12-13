# Japanese report template

Use this as a concise, adaptable structure for `docs/audit/project-audit.md`.

```markdown
# プロジェクト監査レポート

## 概要
- 対象: ...
- モード: audit / plan / fix / verify
- 実施日時: [actual date/time if available]
- 総評: ...

## 対象と実施した検査
- 対象の言語・ディレクトリ: ...
- Git対象: 現行ファイルのみ（履歴は対象外）
- 実施コマンドと結果: ...
- 未実行・失敗・未検証: ...

## 発見事項
### PAUD-001 [問題の要約]
- 分類: 機密情報 / Git / 構造 / 規約 / CI / 設定 / ドキュメント
- 優先度: P1
- 確度: 確定 / 疑い / 未検証
- 場所: [safe file path and line; never raw secret]
- Git追跡状態: 追跡中 / 未追跡 / 不明
- 根拠: [safe command/tool observation]
- 影響: ...
- 推奨対策: ...
- 状態: 未対応 / 提案済 / 修正済 / 再検証済 / 対応保留

## 修正計画・実施結果
- 承認範囲: ...
- 変更したファイル: ...
- 検証結果: ...
- 未解決・残存リスク: ...
- ロールバック: ...

## 質問・確認
- [ ] [decision needed with options and recommendation]

## 決定事項・履歴
- [approved decisions, finding ID continuity]
```

P0 = urgent, P1 = high, P2 = planned, P3 = improvement. Never include secret values or reversible fingerprints. Do not label an unperformed check as passed.
