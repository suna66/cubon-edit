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
| R002:FR-005 | JSON Export（`schemaVersion: 2` 拡張済み・サイズ・レイヤー・配置・全プロパティ） | Positive | `TC-IO-006`, `TC-IO-007`, `TC-IO-016` | Designed | なし |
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

## レイヤー機能要件（`R003:FR-001`〜`FR-007`, `R003:NFR-001`〜`NFR-003`）

| Requirement ID | Requirement summary | Risk / angle | Case IDs | Design coverage | Gap / reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| R003:FR-001 | 複数レイヤー保持・独立配置マップ・同座標重ね描き・初期 `Layer 1` | Positive, State transition | `TC-LAYER-001`, `TC-LAYER-007` | Designed | なし |
| R003:FR-002 | 非アクティブ表示レイヤーの透明度60%（不透明度40%乗算）表示 | Positive, Visual | `TC-LAYER-005` | Designed | なし（実ブラウザでの目視確認が望ましい） |
| R003:FR-003 | 右側パネル `Properties`/`Layers` タブ・レイヤー CRUD・最後の1件保護 | Positive, Boundary, Negative | `TC-PROJ-004`, `TC-LAYER-001`, `TC-LAYER-002`, `TC-LAYER-003`, `TC-LAYER-004` | Designed | なし |
| R003:FR-004 | ツール別レイヤー作用（Brush/Bucket/Eraser=アクティブ限定、Pick=全表示レイヤー、非表示編集拒否） | Positive, Negative | `TC-LAYER-007`, `TC-LAYER-008` | Designed | なし |
| R003:FR-005 | OPFS / JSON `schemaVersion: 2`・`v1` 自動変換・GLB 非表示除外＆元不透明度出力 | Positive, Compatibility | `TC-IO-006`, `TC-IO-016`, `TC-IO-017`, `TC-IO-019` | Designed | なし |
| R003:FR-006 | レイヤー操作 Undo/Redo・透過プレビュー一時OFFトグル | Positive, State transition | `TC-LAYER-002`, `TC-LAYER-003`, `TC-LAYER-006` | Designed | なし |
| R003:FR-007 | 既存ヘッダ `Layer` → `Slice` 改称（`Slice: 0 / N`, `Decrease/Increase Slice`） | Positive | `TC-PROJ-002`, `TC-PROJ-010`, `TC-TOOL-001`, `TC-TOOL-002` | Designed | なし |
| R003:NFR-001 | レイヤー上限なし・`64×64×64` 複数レイヤー操作性能 | Nonfunctional | `TC-LAYER-009` | Designed | なし（計測は実ブラウザ実行時に実施） |
| R003:NFR-002 | `v1` 後方互換・不正レイヤーID/重複座標 JSON 拒否 | Compatibility, Security | `TC-IO-017`, `TC-IO-018` | Designed | なし |
| R003:NFR-003 | WebGPU / WebGL2 透過描画整合・同座標重畳時の Z-fighting 抑止 | Nonfunctional, Visual | `TC-LAYER-009` | Designed | なし（実ブラウザ実行が必要） |

## アセット複製・三角柱・回転要件（`R004:FR-001`〜`FR-006`, `R004:NFR-001`〜`NFR-004`）

| Requirement ID | Requirement summary | Risk / angle | Case IDs | Design coverage | Gap / reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| R004:FR-001 | アセット複製（直下挿入・`Copy`/`Copy N` 連番・自動選択・配置数不変・Undo/Redo） | Positive, Boundary, State transition | `TC-ASSET-012`, `TC-ASSET-013` | Designed | なし |
| R004:FR-002 | 三角柱形状（`1:1:√2` 底面・高さ `1`・5面フラット法線・UV）と `Shape` セレクタ切替 | Positive, Boundary | `TC-ASSET-014` | Designed | なし |
| R004:FR-003 | アセット X/Y/Z 90度単位回転（`0°/90°/180°/270°`、`Cube`/`Prism` 共通、中心 `(0,0,0)`、オイラー `XYZ`） | Positive, Boundary | `TC-ASSET-015`, `TC-TOOL-003` | Designed | なし |
| R004:FR-004 | 複製アセット・回転付き三角柱と既存ツール・レイヤー透過の統合 | Positive, Integration | `TC-ASSET-016` | Designed | なし |
| R004:FR-005 | OPFS / JSON v2 `shape`/`rotation` 後方互換・不正値拒否・GLB 三角柱/回転出力 | Positive, Compatibility, Negative | `TC-IO-006`, `TC-IO-016`, `TC-IO-017`, `TC-IO-018`, `TC-IO-019` | Designed | なし |
| R004:FR-006 | 左側 `Cube Assets` パネルでの三角柱アセット三角形スウォッチ識別 | Positive, Visual | `TC-ASSET-014` | Designed | なし |
| R004:NFR-001 | `64×64×64` での三角柱/回転インスタンス描画・透過互換 | Nonfunctional | `TC-ASSET-016`, `TC-LAYER-009` | Designed | なし |
| R004:NFR-002 | 旧 v1 / 旧 v2 後方互換および不正 `shape`/`rotation` JSON 全面拒否 | Compatibility, Security | `TC-IO-017`, `TC-IO-018` | Designed | なし |
| R004:NFR-003 | 複製・削除・Undo/Redo・履歴超過時のテクスチャ参照カウント安全性 | Memory, State transition | `TC-ASSET-013` | Designed | なし |
| R004:NFR-004 | 追加 UI ラベルの英語表記統一 | Positive | `TC-PROJ-010` | Designed | なし |

## 実装先行 UI 調整項目（仕様・設計書未反映: `QA-REF-001`〜`003`）

| Ref ID | Summary | Risk / angle | Case IDs | Design coverage | Gap / reason |
| :--- | :--- | :--- | :--- | :--- | :--- |
| QA-REF-001 | `react-icons`（Lucide）によるツール・アセット・レイヤー操作ボタンのアイコン化（`aria-label`/`title` 付き） | Visual, Accessibility | `TC-PROJ-011` | Partial | `QA-Q004`: 実装先行変更のため仕様・設計書への正式反映待ち |
| QA-REF-002 | ヘッダ `Slice` 表示枠の不要な白枠線除去（`border-0`） | Visual, Regression | `TC-PROJ-011` | Partial | `QA-Q004`: 軽微なUI修正だが設計書未記載のため確認待ち |
| QA-REF-003 | 3D ビューポート左下の操作説明テキスト（`controlsHint`）非表示化 | Visual | `TC-PROJ-011` | Partial | `QA-Q005`: 実装先行で削除されたため正式仕様化の確認待ち |
