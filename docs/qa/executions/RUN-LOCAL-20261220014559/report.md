# Test Execution Summary: RUN-LOCAL-20261220014559

## Run metadata
- Start / end time (UTC): 2026-12-20T01:46:08Z / 2026-12-20T01:46:13Z
- Executor / tools: `mk-tester` / Playwright（`app/node_modules/playwright` `^1.66.0`、Chromium `160.0.8195.19` headless + SwiftShader WebGL2 フォールバック、`deviceScaleFactor: 2`、Viewport `1280×800`）
- Target environment / revision: ローカル開発サーバー `http://localhost:5173`（HTTP `200` 応答）、Git HEAD `4053550`（未コミット変更あり）
- Scope / permissions: `TC-PROJ-001`（計 1 ケース、`Confirmed`）の読み取り専用初回起動確認。OPFS 書き込み・データ変更・削除はなし。ユーザー起動中の開発サーバー（ポート `5173`）は維持。
- Source QA cases / revision: `docs/qa/scenarios/project-layout-and-viewport.md` の `SC-PROJ-001` / `TC-PROJ-001`（関連: `FR-001`〜`FR-003`, `R002:FR-009`, `R002:FR-010`, `AC-001`〜`AC-004`, `R002:AC-012`, `BUG-001` 回帰）

## Results summary
| Status | Count |
|---|---:|
| PASS | 1 |
| FAIL | 0 |
| BLOCKED | 0 |
| SKIPPED | 0 |
| INCONCLUSIVE | 0 |

Executed cases: 1 / 1 selected cases. Not requirements-design coverage.

## Failed cases
None.

## Blockers, exclusions, and limitations
- Summarize blocked, skipped, and inconclusive outcomes:
  - なし（選定した `TC-PROJ-001` 1 件を実行・`PASS` 判定）。
  - 補足（観察事項・不具合判定には至らず）:
    - `1280×800`（キャンバス `744×748`、`devicePixelRatio: 2`、バッファ `1488×1496`）において、プロジェクト境界ワイヤーフレームと3Dグリッドは中央に描画され、右下の `X/Y/Z` 軸ギズモも見切れず表示された（`BUG-001` の座標ズレ再発なし）。一方、初期カメラ距離・画角の都合で `16×16×16` グリッド最前面の下端頂点のみキャンバス下端にわずかに接して切れていた（気になる場合は初期カメラ距離の調整を別途検討候補として `mk-qa` / 設計側へ共有可能）。
    - headless Chromium 環境のため WebGPU ではなく WebGL2 フォールバックで描画された（警告ログのみ、ページエラー 0 件）。
- Cleanup and remaining effects: 読み取り専用操作のみのためクリーンアップ対象なし。既存の開発サーバー（ポート `5173`）はそのまま維持。

Local detail: `.runner/RUN-LOCAL-20261220014559/`（`run-tc-proj-001.mjs`, `tc-proj-001-result.json`, `tc-proj-001-initial.png`、`.gitignore` 除外済み・リポジトリ共有外）。Do not attach local artifacts to this report.
