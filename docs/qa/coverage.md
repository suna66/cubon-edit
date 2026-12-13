# 要件〜テストケース設計カバレッジ表

> 本表の `Design coverage` 列は**テスト設計上の網羅状態**（`Designed` / `Partial` / `Uncovered` / `Blocked`）を示し、テスト実行結果やコードカバレッジを意味しない。

## 初回エディタ要件（`FR-001`〜`FR-016`, `NFR-001`〜`NFR-004`）

| Requirement ID | Requirement summary | Risk / angle | Case IDs | Design coverage | Gap / reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| FR-001 | 初期起動 `16×16×16`・新規作成サイズ `1〜64` 検証 | Positive, Boundary, Negative | `TC-PROJ-001`, `TC-PROJ-002`, `TC-PROJ-003` | Partial | `QA-Q001`: ヘッダから `Home` ダイアログへの `New Project` 統合を初回仕様へ未反映 |
| FR-002 | 4領域画面構成・右側プロパティ折りたたみ/再展開 | Positive, State transition, Layout | `TC-PROJ-001`, `TC-PROJ-004`, `TC-PROJ-009` | Partial | `QA-Q001`: ヘッダ旧プレースホルダ記述と `R002:FR-009` の整合待ち |
| FR-003 | 英語 UI 表示（将来多言語前提） | Positive, Error messages | `TC-PROJ-001`, `TC-PROJ-003`, `TC-PROJ-007`, `TC-ASSET-004`, `TC-ASSET-007` | Designed | なし |
| FR-004 | 1unit 立方体・整数グリッド配置制約・立体3Dグリッド | Positive, Boundary | `TC-TOOL-001`, `TC-TOOL-004` | Partial | `QA-Q002`: 1unit厚み立体グリッド表示の初回仕様補記待ち |
| FR-005 | 3Dグリッド面切替（`XZ` / `XY` / `YZ`） | Positive, State transition | `TC-TOOL-001` | Designed | なし |
| FR-006 | `j`/`k` キー法線軸 1unit 移動・境界・入力保護 | Positive, Boundary, Negative | `TC-TOOL-002`, `TC-TOOL-003` | Designed | なし |
| FR-007 | 参照共有型アセット追加・削除・使用中確認連動削除 | Positive, State transition | `TC-ASSET-001`, `TC-ASSET-002` | Designed | なし |
| FR-008 | 右側プロパティ表示・マップ上選択（Pick） | Positive, State transition | `TC-PROJ-004`, `TC-TOOL-011`, `TC-ASSET-003`, `TC-ASSET-005` | Partial | `QA-Q002`: `Pick` 後の `Brush` 自動切替の初回仕様補記待ち |
| FR-009 | 単色 HEX・不透明度 `0〜100%`・テクスチャ乗算ティント反映 | Positive, Boundary, Negative | `TC-ASSET-003`, `TC-ASSET-004`, `TC-ASSET-005`, `TC-ASSET-006` | Designed | なし |
| FR-010 | Brush 単発配置・左ドラッグ連続配置 | Positive, Concurrency | `TC-TOOL-004`, `TC-TOOL-005`, `TC-TOOL-007`, `TC-TOOL-014` | Designed | なし |
| FR-011 | 既存キューブ上書き配置（1座標1キューブ） | Positive | `TC-TOOL-006` | Designed | なし |
| FR-012 | Bucket 2D平面4近傍塗りつぶし・既存セル無効 | Positive, Negative, Boundary | `TC-TOOL-007`, `TC-TOOL-008`, `TC-TOOL-009` | Designed | なし |
| FR-013 | Eraser 単発・連続削除（現在グリッド層限定） | Positive, Negative | `TC-TOOL-010` | Partial | `QA-Q002`: 現在グリッド層限定削除の初回仕様補記待ち |
| FR-014 | ツールと競合しない3Dカメラ操作（回転/パン/ズーム） | Positive | `TC-PROJ-005` | Designed | なし |
| FR-015 | Undo / Redo 操作履歴（上限50件・ショートカット） | Positive, Boundary, State transition | `TC-TOOL-003`, `TC-TOOL-005`, `TC-TOOL-012`, `TC-TOOL-013`, `TC-ASSET-002`, `TC-ASSET-011` | Designed | なし |
| FR-016 | カスタムキー `key0`〜`key5`（128文字・空許容・履歴） | Positive, Boundary, Negative | `TC-TOOL-003`, `TC-ASSET-009`, `TC-ASSET-010`, `TC-ASSET-011` | Designed | なし |
| NFR-001 | `64×64×64` 規模で 60fps 目安・100ms 以内応答 | Nonfunctional | `TC-PROJ-008` | Designed | なし（計測は実ブラウザ実行時に実施） |
| NFR-002 | テクスチャ PNG/JPEG/WebP・5MB 上限・破損拒否 | Negative, Boundary, Security | `TC-ASSET-006`, `TC-ASSET-007`, `TC-ASSET-008` | Designed | なし |
| NFR-003 | PC主要ブラウザ・WebGPU/WebGL2・幅 `1280px` 以上 | Nonfunctional, Boundary | `TC-PROJ-007`, `TC-PROJ-009` | Designed | なし |
| NFR-004 | 将来拡張に向けた疎結合分離（辞書・モデル等） | Structural / Design review | `TC-PROJ-001`, `TC-IO-006` | Designed | 構造面は設計/コードレビューで補完 |

## セーブ・ロードおよびエクスポート・インポート要件（`R002:FR-001`〜`FR-010`, `R002:NFR-001`〜`NFR-004`）

| Requirement ID | Requirement summary | Risk / angle | Case IDs | Design coverage | Gap / reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| R002:FR-001 | OPFS 手動セーブ・`64×64` サムネイル・未保存破棄確認 | Positive, State transition, Failure | `TC-IO-001`, `TC-IO-002`, `TC-IO-004`, `TC-IO-005` | Designed | なし |
| R002:FR-002 | OPFS ロード復元・履歴クリア・グリッド初期リセット | Positive, State transition | `TC-IO-001`, `TC-IO-002` | Designed | なし |
| R002:FR-003 | `Home` プロジェクト一覧ダイアログ（一覧・新規・Import・削除） | Positive, Boundary | `TC-PROJ-002`, `TC-IO-001`, `TC-IO-002`, `TC-IO-003`, `TC-IO-005` | Designed | なし |
| R002:FR-004 | 確認付きプロジェクト完全削除（OPFS 関連データ含む） | Positive, State transition | `TC-IO-003` | Designed | なし |
| R002:FR-005 | JSON Export（`schemaVersion: 1`・サイズ・配置・全プロパティ） | Positive | `TC-IO-006`, `TC-IO-007` | Designed | なし |
| R002:FR-006 | JSON Export テクスチャ Base64 埋め込み ON / OFF 選択 | Positive, Alternate | `TC-IO-006`, `TC-IO-007` | Designed | なし |
| R002:FR-007 | `Home` からの JSON Import（新プロジェクト作成・未埋め込み警告・不正時全面中止） | Positive, Alternate, Negative, Security | `TC-IO-006`, `TC-IO-007`, `TC-IO-008`, `TC-IO-009`, `TC-IO-010` | Designed | なし |
| R002:FR-008 | glb Export（1unit・Y-up・アセット単位結合・`BLEND`・`extras`・空マップ不可） | Positive, Negative, Boundary | `TC-IO-011`, `TC-IO-012` | Designed | なし |
| R002:FR-009 | ヘッダ再編（`Home` / `Save` / `Export`、`New Project`/`Load` 統合） | Positive | `TC-PROJ-002`, `TC-IO-001`, `TC-IO-005` | Designed | なし |
| R002:FR-010 | ブラウザタイトルバー同期（`cubon - {プロジェクト名}`） | Positive, State transition | `TC-PROJ-001`, `TC-PROJ-002`, `TC-IO-001`, `TC-IO-006`, `TC-IO-010` | Designed | なし |
| R002:NFR-001 | 大規模空間・複数 5MB テクスチャ時の永続化・入出力性能 | Nonfunctional, Boundary | `TC-IO-015` | Partial | `QA-Q003`: 定量的な処理時間閾値が未確定のため完走確認のみ設計 |
| R002:NFR-002 | OPFS 原子性保護・破損耐性・非対応環境縮退 | Failure & recovery | `TC-IO-005`, `TC-IO-014` | Designed | なし |
| R002:NFR-003 | JSON Import 入力安全性・プロトタイプ汚染防御・ロールバック | Security, Negative | `TC-IO-008`, `TC-IO-009` | Designed | なし |
| R002:NFR-004 | ロード・切替・削除・出力時の `ObjectURL` / GPU リソース解放 | Nonfunctional, Memory | `TC-ASSET-008`, `TC-IO-009`, `TC-IO-013` | Designed | なし |

## 不具合回帰対象（`BUG-001`）

| Requirement / Issue ID | Summary | Risk / angle | Case IDs | Design coverage | Gap / reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | HiDPI 環境での初期中央表示ズレ・レイキャストズレ・`AxisGizmo` 見切れ回帰防止 | Regression, HiDPI | `TC-PROJ-001`, `TC-PROJ-006` | Designed | なし（実ブラウザ HiDPI 環境での実行が必要） |
