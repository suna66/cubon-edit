# cube-edit 設計ドキュメント

## 概要・設計スコープ
本ディレクトリは、Webベースの3Dキューブレベルエディタ「cube-edit」のソフトウェア設計（L1アーキテクチャ、L2モジュール・データ・インターフェース設計、および重要アルゴリズムに関するL3詳細設計）を定義する。

- **対象スコープ（初回実装）**:
  - Vite + React + TypeScript + Tailwind CSS + daisyUI（ダークテーマ固定） + Three.js スタンドアロン（`WebGPURenderer` / WebGL2 自動フォールバック、`React Three Fiber` 不使用）によるクライアント完結型Webアプリケーション
  - 4領域英語UI（ヘッダメニュー、左側アセットエリア、中央3Dレベル表示、右側プロパティエリア）
  - プロジェクトサイズ管理（`1〜64`、起動時デフォルト `16×16×16`、原点 `0` 始まり）
  - 3Dグリッド制御（`XZ`/`XY`/`YZ` 面切替、`j`/`k` 法線軸1unit移動、1unit厚みの立体3Dグリッド表示）
  - 描画ツール（Brush連続配置、Bucket 4近傍塗りつぶし、Eraser現在グリッド層限定連続削除、Pickアセット選択＋Brush自動切替、上書き配置）
  - 参照共有型キューブアセット（単色・不透明度・PNG/JPEG/WebP最大5MBテクスチャ乗算ティント・カスタムキー `key0`〜`key5`）とマップ連動
  - 衝突しないカメラ操作（中/Alt+左ドラッグ回転、右/Shift+中ドラッグパン、ホイールズーム）とコマンドベース Undo/Redo
  - OPFS によるプロジェクト単位ディレクトリ永続化（手動セーブ・ロード・`64×64` サムネイル付きプロジェクト一覧・削除・未保存破棄確認）、ブラウザタイトルバー同期（`cubon - {プロジェクト名}`）
  - JSON Export/Import（`schemaVersion: 1`、テクスチャ Base64 埋め込み ON/OFF、一覧ダイアログからの新プロジェクト作成）および glb Export（アセット単位メッシュ結合・`extras` 出力）
- **対象外**:
  - クラウドストレージ連携・リモート同期・glb インポート
  - テクスチャエフェクト機能
  - 英語以外の多言語表示（将来の多言語化に向けた辞書分離のみ対応）

## ドキュメント構成・ID一覧
| ファイル | 主な設計ID | 内容 |
| :--- | :--- | :--- |
| [architecture.md](architecture.md) | `DES-ARCH-001` | システム全体構成、React UIとスタンドアロンThree.jsの境界、データフロー、将来拡張方針 |
| [data/project-model.md](data/project-model.md) | `DES-DATA-001`, `DES-DATA-002`, `DES-DATA-003`, `DES-DATA-004` | 座標系、プロジェクト・アセット・配置キューブ・履歴・OPFS/JSON/glb スキーマのデータ構造とライフサイクル |
| [components/editor-core.md](components/editor-core.md) | `DES-COMP-001`, `DES-COMP-002`, `DES-COMP-003` | 状態/履歴ストア（`isDirty` 含む）、描画ツールアルゴリズム、グリッド制御・入力ディスパッチ |
| [components/three-viewport.md](components/three-viewport.md) | `DES-COMP-004` | Three.js WebGPU シーン、立体3Dグリッド、レイキャスト、マテリアル共有、`64×64` サムネイル取得 |
| [components/ui-layout.md](components/ui-layout.md) | `DES-COMP-005` | React + Tailwind CSS / daisyUI 4領域UI（`Home`/`Save`/`Export`・プロジェクト一覧・各種モーダル・タイトル同期）、英語UI辞書 |
| [components/persistence-io.md](components/persistence-io.md) | `DES-COMP-006` | OPFS プロジェクトリポジトリ、JSON v2 コーデック（検証/Base64）、glb エクスポータ（メッシュ結合/`extras`） |
| [components/editor-api.md](components/editor-api.md) | `DES-COMP-007` | AI・自動化向け操作 API ファサード（`window.cubeEdit`、厳格検証、形状プリミティブ、`batch` トランザクション、視覚確認・IO/OPFS） |
| [decisions/ADR-0001-tech-stack-and-state-architecture.md](decisions/ADR-0001-tech-stack-and-state-architecture.md) | `ADR-0001` | 純粋TSドメインコア＋コマンドパターン採用の判断（UI層選定は `ADR-0003` へ継承更新） |
| [decisions/ADR-0002-threejs-rendering-and-material-sharing.md](decisions/ADR-0002-threejs-rendering-and-material-sharing.md) | `ADR-0002` | マテリアル共有・メッシュ管理および半透明描画順対策の判断 |
| [decisions/ADR-0003-react-ui-with-standalone-threejs.md](decisions/ADR-0003-react-ui-with-standalone-threejs.md) | `ADR-0003` | React + Tailwind CSS / daisyUI とスタンドアロン Three.js (WebGPU) 組み合わせの判断 |
| [decisions/ADR-0004-opfs-storage-and-export-pipeline.md](decisions/ADR-0004-opfs-storage-and-export-pipeline.md) | `ADR-0004` | OPFS ディレクトリ分離保存、JSON v1 厳格検証、アセット単位結合 glb 出力の判断 |
| [decisions/ADR-0005-layer-model-and-schema-v2.md](decisions/ADR-0005-layer-model-and-schema-v2.md) | `ADR-0005` | レイヤー別配置マップ、2バリアントマテリアル共有、`schemaVersion: 2` 互換方針の判断 |
| [decisions/ADR-0006-asset-shape-geometry-and-rotation.md](decisions/ADR-0006-asset-shape-geometry-and-rotation.md) | `ADR-0006` | アセット単位の形状/90度回転保持、共有フラット法線三角柱ジオメトリ、`schemaVersion: 2` 後方互換拡張の判断 |
| [decisions/ADR-0007-window-editor-api-and-batch-transactions.md](decisions/ADR-0007-window-editor-api-and-batch-transactions.md) | `ADR-0007` | 本番常時公開 `window.cubeEdit`・純粋 JSON 契約・DI ファサード分離・`CompositeCommand` トランザクションの判断 |
| [history/CHG-0001-initial-design.md](history/CHG-0001-initial-design.md) | `CHG-0001` | 初期設計作成履歴 |
| [history/CHG-0002-webgpu-and-react-daisyui.md](history/CHG-0002-webgpu-and-react-daisyui.md) | `CHG-0002` | WebGPUレンダラ・React + Tailwind CSS / daisyUI 採用・立体グリッド/ツール挙動反映の設計変更履歴 |
| [history/CHG-0003-cube-asset-keys.md](history/CHG-0003-cube-asset-keys.md) | `CHG-0003` | キューブアセットのカスタムプロパティ `key0`〜`key5` 追加の設計変更履歴 |
| [history/CHG-0004-persistence-and-export-import.md](history/CHG-0004-persistence-and-export-import.md) | `CHG-0004` | OPFS セーブ/ロード、プロジェクト一覧、JSON Export/Import、glb Export 追加の設計変更履歴 |
| [history/CHG-0005-collapsible-property-panel.md](history/CHG-0005-collapsible-property-panel.md) | `CHG-0005` | 右側プロパティエリアの折りたたみ／再展開（右端スリムレール化）の設計変更履歴 |
| [history/CHG-0006-layered-editing.md](history/CHG-0006-layered-editing.md) | `CHG-0006` | レイヤー重ね描き・非アクティブ透過表示・タブUI・`Slice` 改称・`schemaVersion: 2` の設計変更履歴 |
| [history/CHG-0007-asset-duplicate-and-prism.md](history/CHG-0007-asset-duplicate-and-prism.md) | `CHG-0007` | アセット複製機能・三角柱アセット（底面 `1:1:√2`・高さ `1`）・X/Y/Z 90度回転の設計変更履歴 |
| [history/CHG-0008-editor-operation-api.md](history/CHG-0008-editor-operation-api.md) | `CHG-0008` | AI 向け操作 API（`window.cubeEdit`）・形状プリミティブ・`batch`・視覚確認・IO/OPFS API 追加の設計変更履歴 |
| [history/CHG-0009-editor-api-guide.md](history/CHG-0009-editor-api-guide.md) | `CHG-0009` | AI 向け API 利用ガイド取得 API（`window.cubeEdit.getGuide`）追加の設計変更履歴 |

## 要件トレーサビリティ表
| Requirement ID or label | Design ID | Design file | Notes |
| :--- | :--- | :--- | :--- |
| FR-001 (プロジェクト作成・サイズ指定) | DES-DATA-001, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | 起動時 `16×16×16`、`1〜64` 入力検証、確認ダイアログ |
| FR-002 (4領域画面レイアウト) | DES-ARCH-001, DES-COMP-005 | [architecture.md](architecture.md), [components/ui-layout.md](components/ui-layout.md) | React + Tailwind CSS + daisyUI (darkテーマ固定) 4領域構成、右プロパティエリア折りたたみ（40pxスリムレール）対応 |
| FR-003 (英語UI・将来多言語前提) | DES-COMP-005 | [components/ui-layout.md](components/ui-layout.md) | i18n辞書分離 (`en` 固定実装) |
| FR-004 (1unit立方体・グリッド配置制約) | DES-DATA-001, DES-COMP-004 | [data/project-model.md](data/project-model.md), [components/three-viewport.md](components/three-viewport.md) | 整数座標 `0..size-1`、中心 `(x+0.5, y+0.5, z+0.5)`、1unit立体グリッド層表示 |
| FR-005 (3Dグリッド面切替 XZ/XY/YZ) | DES-DATA-003, DES-COMP-003, DES-COMP-004 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | 切替UI＋法線軸同期 |
| FR-006 (`j`/`k` 1unitグリッド移動) | DES-COMP-003 | [components/editor-core.md](components/editor-core.md) | 境界クランプ、入力フォーカス時抑止 |
| FR-007 (アセット追加・削除・参照共有) | DES-DATA-002, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | 使用中削除は確認ダイアログ後に連動削除 |
| FR-008 (プロパティ表示・マップ上選択) | DES-COMP-001, DES-COMP-002, DES-COMP-005 | [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | Pick操作で参照アセット選択後にBrush自動切替 |
| FR-009 (単色・不透明度・テクスチャ設定と反映) | DES-DATA-002, DES-COMP-001, DES-COMP-004 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | 乗算ティント、同アセット全キューブ即時反映 |
| FR-010 (ブラシ単発・左ドラッグ連続配置) | DES-COMP-002, DES-COMP-003 | [components/editor-core.md](components/editor-core.md) | グリッド面レイキャスト＋2D線分補間 |
| FR-011 (既存キューブ上書き配置) | DES-DATA-001, DES-COMP-002 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md) | 1座標1エントリ制約 |
| FR-012 (バケツツール2D平面4近傍塗りつぶし) | DES-COMP-002 | [components/editor-core.md](components/editor-core.md) | 空きセル起点BFS、既存セル起点は無効 |
| FR-013 (消しゴム単発・連続削除) | DES-COMP-002, DES-COMP-004 | [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | 現在アクティブグリッド層上の配置済みキューブ限定削除 |
| FR-014 (競合しない3Dカメラ操作) | DES-COMP-003, DES-COMP-004 | [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | 中/Alt+左回転、右/Shift+中パン、ホイールズーム |
| FR-015 (Undo / Redo 操作履歴) | DES-DATA-003, DES-COMP-001 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md) | コマンドパターン、上限50件、ショートカット |
| FR-016 (キューブプロパティ `key0`〜`key5` 自由入力) | DES-DATA-002, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | 参照共有アセットのメタデータ、単一行最大128文字、Undo/Redo対象 |
| NFR-001 (64×64×64規模で60fps目安・100ms以内応答) | DES-ARCH-001, DES-COMP-002, DES-COMP-004 | [architecture.md](architecture.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | マテリアル共有・差分メッシュ更新・BFS最適化 |
| NFR-002 (テクスチャ形式PNG/JPEG/WebP・5MB制限・エラー表示) | DES-DATA-002, DES-COMP-001 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md) | MIME/マジックバイト/デコード検証、ObjectURL管理 |
| NFR-003 (PC最新主要ブラウザ・WebGPU/WebGL2・1280px以上) | DES-ARCH-001, DES-COMP-004, DES-COMP-005 | [architecture.md](architecture.md), [components/three-viewport.md](components/three-viewport.md), [components/ui-layout.md](components/ui-layout.md) | WebGPURenderer＋WebGL2自動フォールバック、初期化保護 |
| NFR-004 (将来拡張に向けた分離構成) | DES-ARCH-001, DES-DATA-001, DES-COMP-005 | [architecture.md](architecture.md), [data/project-model.md](data/project-model.md), [components/ui-layout.md](components/ui-layout.md) | 純粋JSON化可能モデル、i18n辞書、マテリアルファクトリ分離 |
| R002:FR-001 (OPFS 手動セーブ・未保存破棄確認) | DES-DATA-001, DES-DATA-004, DES-COMP-001, DES-COMP-004, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | プロジェクト単位ディレクトリ＋`64×64` サムネイル保存、`isDirty` 確認ダイアログ |
| R002:FR-002 (OPFS ロード・履歴/グリッド初期化) | DES-DATA-001, DES-DATA-004, DES-COMP-001, DES-COMP-003, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/persistence-io.md](components/persistence-io.md) | 復元時に Undo/Redo 履歴クリアおよびグリッド状態リセット |
| R002:FR-003 (Home プロジェクト一覧ダイアログ) | DES-DATA-004, DES-COMP-004, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/three-viewport.md](components/three-viewport.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | `64×64` サムネイル・名前・サイズ・更新日時・ロード・新規作成・Import・削除 |
| R002:FR-004 (プロジェクト完全削除・確認付き) | DES-DATA-004, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | 確認ダイアログ後に OPFS ディレクトリ再帰削除 |
| R002:FR-005 (JSON Export: サイズ・配置・全プロパティ) | DES-DATA-004, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | `schemaVersion: 1`、色/不透明度/`key0`〜`key5`/テクスチャ含む |
| R002:FR-006 (JSON Export: テクスチャ Base64 埋め込み選択) | DES-DATA-004, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | 埋め込み ON (Base64) / OFF (ファイル名のみ) |
| R002:FR-007 (JSON Import: 新プロジェクト作成・検証) | DES-DATA-004, DES-COMP-001, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | `Home` ダイアログから新プロジェクト作成、未埋め込み単色復元＋警告、不正時全面中止 |
| R002:FR-008 (glb Export: 結合メッシュ・extras) | DES-DATA-004, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | 1cube=1.0unit、Y-up 右手系、アセット単位結合、`BLEND`、`extras`、空マップ時不可 |
| R002:FR-009 (ヘッダ再編: Home / Save / Export) | DES-COMP-005 | [components/ui-layout.md](components/ui-layout.md) | 従来 `New Project` / `Load` を `Home` ダイアログへ統合 |
| R002:FR-010 (ブラウザタイトルバー同期) | DES-DATA-001, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | `document.title = "cubon - " + projectName` |
| R002:NFR-001 (永続化・入出力の性能・容量配慮) | DES-ARCH-001, DES-COMP-006 | [architecture.md](architecture.md), [components/persistence-io.md](components/persistence-io.md) | テクスチャバイナリ分離保存、glb アセット単位メッシュ結合 |
| R002:NFR-002 (OPFS 原子性・非対応環境縮退) | DES-ARCH-001, DES-DATA-004, DES-COMP-005, DES-COMP-006 | [architecture.md](architecture.md), [data/project-model.md](data/project-model.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | `FileSystemWritableFileStream` 原子的置換、非対応時セーブ/ロード無効化 |
| R002:NFR-003 (JSON Import 安全性・厳格検証) | DES-DATA-004, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/persistence-io.md](components/persistence-io.md) | プロトタイプ汚染防御、スキーマ/座標/参照/Base64/5MB/デコード検証 |
| R002:NFR-004 (切替・削除・出力時のリソース解放) | DES-DATA-002, DES-COMP-001, DES-COMP-005, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md), [components/persistence-io.md](components/persistence-io.md) | `ObjectURL`・サムネイルURL・一時 glb ジオメトリ/マテリアル解放 |
| R003:FR-001 (レイヤー別配置・同一座標重ね描き) | DES-DATA-001, DES-COMP-001, DES-COMP-002, DES-COMP-004 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | `layerCubes: Map<LayerId, Map<CoordKey, AssetId>>`、初期 `Layer 1` |
| R003:FR-002 (非アクティブレイヤー60%透明度表示) | DES-COMP-004 | [components/three-viewport.md](components/three-viewport.md) | `(asset.opacity / 100) * 0.4`、2バリアントマテリアル・`renderOrder` 分離 |
| R003:FR-003 (右パネル Properties/Layers タブ・レイヤーCRUD) | DES-DATA-001, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | 折りたたみ維持、追加/削除(最後の1件不可)/表示/名前変更/上下並び替え |
| R003:FR-004 (ツール別レイヤー作用・非表示編集不可) | DES-COMP-002, DES-COMP-004 | [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | Brush/Bucket/Eraser=アクティブ限定、Pick=表示中全レイヤー |
| R003:FR-005 (schemaVersion: 2・v1自動変換・GLB非表示除外) | DES-DATA-004, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/persistence-io.md](components/persistence-io.md) | GLB は編集用透過なし・元不透明度出力 |
| R003:FR-006 (レイヤー操作 Undo/Redo・透過OFFトグル) | DES-DATA-003, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | `dimInactiveLayers` トグルを `Layers` ヘッダに配置 |
| R003:FR-007 (既存ヘッダ Layer → Slice 改称) | DES-COMP-005 | [components/ui-layout.md](components/ui-layout.md) | `Slice: 0 / N`, `Decrease Slice`, `Increase Slice` |
| R003:NFR-001 (レイヤー上限なし・64規模動作) | DES-ARCH-001, DES-COMP-004 | [architecture.md](architecture.md), [components/three-viewport.md](components/three-viewport.md) | 使用バケットのみ生成・`O(1)` swap-remove |
| R003:NFR-002 (v1後方互換・不正レイヤー参照拒否) | DES-DATA-004, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/persistence-io.md](components/persistence-io.md) | `v1`→`Layer 1` 自動変換、重複/不正参照全面中止 |
| R003:NFR-003 (WebGPU/WebGL2 透過描画整合) | DES-COMP-004 | [components/three-viewport.md](components/three-viewport.md) | `depthWrite: false`・`renderOrder` 分離で重なり保護 |
| R004:FR-001 (アセット複製: 直下挿入・Copy命名・Undo) | DES-DATA-002, DES-COMP-001, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/ui-layout.md](components/ui-layout.md) | `Assets` 各行 `Duplicate`、`DuplicateAssetCommand`、テクスチャ参照維持 |
| R004:FR-002 (三角柱形状サポート・Shape 切替) | DES-DATA-002, DES-COMP-001, DES-COMP-004, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md), [components/ui-layout.md](components/ui-layout.md) | 上下面 `1:1:√2`・高さ `1`・5面フラット法線、`Properties` `Shape` セレクタ |
| R004:FR-003 (アセット X/Y/Z 90度単位回転) | DES-DATA-002, DES-COMP-001, DES-COMP-004, DES-COMP-005 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md), [components/ui-layout.md](components/ui-layout.md) | `0/90/180/270` 度・中心 `(0,0,0)`・オイラー `'XYZ'`、`Cube`/`Prism` 共通 |
| R004:FR-004 (既存ツール・レイヤー透過との統合) | DES-COMP-001, DES-COMP-004 | [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md) | `Brush`/`Bucket`/`Eraser`/`Pick`・非アクティブ60%透過・Undo/Redo |
| R004:FR-005 (永続化・JSON v2 後方互換・GLB 形状/回転出力) | DES-DATA-004, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/persistence-io.md](components/persistence-io.md) | `shape`/`rotation` 省略時補完、不正値拒否、GLB 共有ジオメトリ出力 |
| R004:FR-006 (アセット一覧での三角柱視覚識別) | DES-COMP-005 | [components/ui-layout.md](components/ui-layout.md) | `prism` アセットの三角形スウォッチ表示 |
| R004:NFR-001 (64規模インスタンス描画・透過互換) | DES-ARCH-001, DES-COMP-004 | [architecture.md](architecture.md), [components/three-viewport.md](components/three-viewport.md) | 共有ジオメトリ差し替え・インスタンス行列更新 |
| R004:NFR-002 (旧 v1/v2 後方互換・不正 JSON 拒否) | DES-DATA-004, DES-COMP-006 | [data/project-model.md](data/project-model.md), [components/persistence-io.md](components/persistence-io.md) | `undefined` のみ既定値補完、不正 `shape`/`rotation` は `INVALID_ASSET` 拒否 |
| R004:NFR-003 (複製・削除・Undo 時のテクスチャ参照カウント安全性) | DES-DATA-002, DES-COMP-001 | [data/project-model.md](data/project-model.md), [components/editor-core.md](components/editor-core.md) | `DuplicateAssetCommand` における `retain`/`release` 対称管理 |
| R004:NFR-004 (追加 UI ラベルの英語表記統一) | DES-COMP-005 | [components/ui-layout.md](components/ui-layout.md) | `Duplicate`, `Shape`, `Cube`, `Prism`, `Rotation`, `X`/`Y`/`Z` |
| R005:FR-001 (操作 API 公開エントリポイント・自己発見) | DES-ARCH-001, DES-COMP-005, DES-COMP-007 | [architecture.md](architecture.md), [components/ui-layout.md](components/ui-layout.md), [components/editor-api.md](components/editor-api.md) | 本番常時公開 `window.cubeEdit`、`getCapabilities()`、純粋 JSON 契約 |
| R005:FR-002 (構造化レスポンス・エラー契約) | DES-COMP-007 | [components/editor-api.md](components/editor-api.md) | `ApiResult<T>` 統一応答、未捕捉例外防止、`ApiErrorCode` 体系 |
| R005:FR-003 (プロジェクト・状態参照 API) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | `project.getInfo`, `assets.list/get`, `layers.list`, `cubes.get` (`bounds`/`layerId`/`assetId`) |
| R005:FR-004 (プロジェクト制御・履歴 API) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | 確認ダイアログなしの `project.create`、`history.undo` / `redo` |
| R005:FR-005 (アセット管理・任意テクスチャ貼付 API) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | `addAssetWithOptions`、Base64/DataURL/`Uint8Array`/`Blob` テクスチャ貼付・解除（外部 URL 禁止） |
| R005:FR-006 (レイヤー管理 API) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | レイヤー CRUD・並び替え・アクティブ切替・透過切替・最後の 1 件削除拒否 |
| R005:FR-007 (ボクセル一括編集・形状プリミティブ API) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | `set`/`remove`/`fillBox`/`fillHollowBox`/`clearBox`/`clearLayer`、厳格アトミック検証、非表示レイヤー明示書込 |
| R005:FR-008 (バッチ／トランザクション Undo グルーピング) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | `CompositeCommand`、`history.batch`（1 Undo 集約・途中失敗時全ロールバック） |
| R005:FR-009 (ビューポート制御・スクリーンショット API) | DES-COMP-004, DES-COMP-007 | [components/three-viewport.md](components/three-viewport.md), [components/editor-api.md](components/editor-api.md) | カメラ位置・プリセット視点切替、最新フレーム描画 PNG Data URL 取得（`64..2048` px） |
| R005:FR-010 (JSON / GLB / OPFS 入出力 API) | DES-COMP-006, DES-COMP-007 | [components/persistence-io.md](components/persistence-io.md), [components/editor-api.md](components/editor-api.md) | ダイアログ非経由 JSON/GLB 入出力、OPFS 一覧・保存・読込・削除 |
| R005:FR-011 (AI 向け API 利用ガイド取得 API) | DES-COMP-007 | [components/editor-api.md](components/editor-api.md) | `window.cubeEdit.getGuide(topic?)`、座標系・ワークフロー・トピック別例・不正 topic エラー |
| R005:NFR-001 (UI・3D ビューポート即時同期と一貫性) | DES-ARCH-001, DES-COMP-001, DES-COMP-004, DES-COMP-005, DES-COMP-007 | [architecture.md](architecture.md), [components/editor-core.md](components/editor-core.md), [components/three-viewport.md](components/three-viewport.md), [components/ui-layout.md](components/ui-layout.md), [components/editor-api.md](components/editor-api.md) | `EditorStore` 単一ソース経由の差分イベント同期 |
| R005:NFR-002 (大量ボクセル一括配置の性能) | DES-COMP-001, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/editor-api.md](components/editor-api.md) | 10,000 セル一括配置を単一 `BatchCubeChangeCommand` で差分更新 |
| R005:NFR-003 (セキュリティ・入力検証境界) | DES-COMP-006, DES-COMP-007 | [components/persistence-io.md](components/persistence-io.md), [components/editor-api.md](components/editor-api.md) | 外部 URL 禁止、5MB/マジックバイト検証、`SAFE_PROJECT_ID_RE`、プロトタイプ汚染防御 |
| R005:NFR-004 (リソース・メモリ安全性) | DES-COMP-001, DES-COMP-006, DES-COMP-007 | [components/editor-core.md](components/editor-core.md), [components/persistence-io.md](components/persistence-io.md), [components/editor-api.md](components/editor-api.md) | `TextureAssetManager` 参照カウント対称性、一時サムネイル URL 解放 |
| R005:NFR-005 (AI 可用性・自己記述性・将来拡張性) | DES-ARCH-001, DES-COMP-007 | [architecture.md](architecture.md), [components/editor-api.md](components/editor-api.md) | 英語統一命名、決定的応答、将来 MCP/ブリッジ接続可能な純粋 JSON 契約 |
