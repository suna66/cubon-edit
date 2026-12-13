# Japanese report format

Write `docs/audit/dependency-audit.md` with this structure, adapting to available evidence:

```markdown
# 依存関係監査レポート

## 概要
- 対象: ...
- 実行モード: audit / plan / fix / verify
- 監査日時: [actual time if known]
- 総評: ...

## 検査範囲と制約
- 対象プロジェクト/パッケージマネージャー: ...
- 実行した検査: [command and outcome]
- 未実行・失敗・オフライン・未検証: [reason]
- 外部通信: [approved/not used, scope]

## 脆弱性データベース照合
- OSV: [実行 / 未実行 / 一部失敗]、照合日時: ...
- NVD: [実行 / 未実行 / 一部失敗]、照合日時: ...
- 送信情報・承認範囲: ...
- 解決済み依存数 / 未解決数 / 照合済み数 / 未照合数: ...
- カバレッジ上の制約・APIエラー・未取得ページ: ...

## 発見事項
### DAUD-001 [簡潔な問題名]
- 対応優先度: P1
- 脆弱性深刻度: [source severity, or not applicable]
- 対象: [project/package/version]
- 根拠: [OSV/GHSA/CVE ID, official URL, database retrieval time; no secret values]
- 影響バージョン照合: [confirmed affected / potential / unverified; reason]
- CVSS: [score, specification and source, or unknown]
- 修正済みバージョン: [verified candidate or unknown]
- 到達可能性・悪用状況: [verified / unknown; source]
- 影響: ...
- 推奨対策: ...
- 状態: 未対応 / 計画中 / 修正済 / 再検証済 / 判定保留

## 更新候補
| パッケージ | 現行 | 候補 | Patch/Minor/Major | 互換性 | 承認要否 |
|---|---|---|---|---|---|

## ライセンス・利用条件
- 社内ポリシー: 提供あり / 未提供
- 利用可否: 確認済 / 判定保留
- Enterprise/従業員数制限: [confirmed / unverified]

## 修正・再検証
- 変更したファイル: ...
- 実施した検証: ...
- 未検証事項: ...
- 残存リスク・ロールバック: ...

## 質問・確認
- [ ] [decision needed, options and recommendation]

## 決定事項・履歴
- [approved decisions, stable DAUD IDs, optional historical snapshot reference]
```

P0 = urgent, P1 = high, P2 = planned, P3 = improvement. Remediation priority is not the same as CVSS severity. Never paste raw secrets or tokens. If a previous report exists, preserve stable finding IDs when describing the same issue.
