# 操作APIの追加 仕様

## 課題
- 背景: 現行の `cube-edit` は 3D ビューポート上のマウス・キーボード操作およびパネル UI からの手動編集を前提としており、外部の AI エージェントが画面状態を構造化データとして読み取ったり、アセット作成や大量のボクセル配置をプログラム的に一括実行したりするための公式な操作インターフェースが存在しない。写真などをもとにマップを作成する場合、手作業でのアセット分類・色分け・配置に多大な工数がかかる。
- 目的: AI エージェントから `cube-edit` を安定的かつ高効率に操作できる「操作 API」を追加し、AI が写真等の入力情報をもとにボクセル化マップ（地面・壁・岩などの分類アセットと色分け、必要に応じたテクスチャ貼付を含む）を自動生成・反復調整できる基盤を整えることで、マップ作成効率を大幅に向上させる。
- 成功状態: AI エージェントがブラウザグローバル API（`window.cubeEdit`）を通じて、現在のプロジェクト状態・アセット・レイヤー・配置済みボクセルを正確に参照でき、分類別アセットの作成（色・形状・回転・任意テクスチャ）、ボクセルの一括配置・修正、視覚確認（カメラ視点制御・スクリーンショット取得）、および JSON / GLB / OPFS 入出力を UI や 3D ビューポートと同期した状態で安全に実行できること。

## スコープ・前提
- 利用者・主体:
  - `[確定]` 主利用者: ブラウザ上の `cube-edit` を操作する AI エージェント（Playwright MCP / Chrome DevTools MCP / ブラウザスクリプト等を介して `window.cubeEdit` を呼び出す主体）および、AI の生成結果を確認・微調整・保存する人間のマップ作成者。
- 対象範囲:
  - `[確定]` ブラウザグローバル JS API（`window.cubeEdit`）としての常時公開、および将来の MCP／ブリッジ層からもそのまま呼び出せる純粋 JSON ベースの入出力契約（`Q-001`, `Q-002`）
  - `[確定]` AI がマップを生成・検討するために必要なプロジェクト／アセット／レイヤー／ボクセルの**状態参照（Read / Inspect）API**
  - `[確定]` 分類別アセットの作成（名前・色・不透明度・形状 `cube`/`prism`・90度回転・`key0`〜`key5`）・更新・複製・削除・選択を行う**アセット管理 API**
  - `[確定]` テクスチャ自動生成は行わない前提で、ユーザーまたは AI から明示指示があった場合に Base64 / Data URL / `Uint8Array` / `Blob` からアセットへテクスチャを貼付・解除できる**テクスチャ適用 API**（外部 URL の `fetch` は禁止: `Q-002`）
  - `[確定]` 単体・配列一括配置／削除および高レベル形状プリミティブ（`fillBox` / `fillHollowBox` / `clearBox` / `clearLayer`）による**ボクセル一括編集 API**（厳格アトミック検証: `Q-003`、非アクティブ／非表示レイヤーへの明示 `layerId` 書き込み許可: `Q-006`）
  - `[確定]` レイヤーの作成・名前変更・切替・可視性変更・順序変更・削除を行う**レイヤー管理 API**
  - `[確定]` 確認ダイアログを出さない新規プロジェクト作成（`Q-007`）、Undo / Redo、および複数操作を 1 回の Undo 履歴へまとめる**トランザクション（`batch`）API**（`Q-005`）
  - `[確定]` AI が生成結果を視覚的に確認・微調整するための**カメラ視点制御・3D ビューポートスクリーンショット取得 API**（`Q-004`）
  - `[確定]` JSON（`schemaVersion: 2`）エクスポート／インポート、GLB バイナリ取得、および OPFS プロジェクト一覧・保存・読込・削除を行う**プロジェクト入出力・永続化 API**（`Q-008`）
  - `[確定]` AI が自身の呼び出しミスを検知・修正しやすい構造化レスポンス・エラーコード契約、ならびに API 自己発見用メタ情報（バージョン・対応メソッド・制約値）および AI 向け利用ガイド取得 API（`getGuide`）
- 対象外:
  - `[確定]` 写真解析・画像認識・ボクセル化アルゴリズムそのもの（AI モデル／外部エージェント側の責務とする）
  - `[確定]` AI によるテクスチャ画像の自動生成機能（本アプリ側では指定されたテクスチャ画像を検証・貼付する機能のみ提供）
  - `[確定]` `cube-edit` アプリ内にチャット UI や LLM API キー管理・外部 LLM 通信クライアントを組み込むこと
  - `[確定]` 専用 MCP サーバーやローカル HTTP/WebSocket ブリッジプロセスの今回実装（純粋 JSON 契約として将来接続可能な構造のみ担保する: `Q-001`）
  - `[確定]` 外部 URL からのテクスチャ画像 `fetch` 読み込み（`Q-002`）
  - `[確定]` 既存の 1 セル `1×1×1`・最大 `64×64×64`・`cube`/`prism` 形状・90度単位回転といったドメイン制約自体の拡張
- 前提・既存制約:
  - `[確定]` 既存の `cube-edit`（`spec-r001`〜`spec-r004` ベース: React + Tailwind CSS + daisyUI ダークテーマ、Three.js スタンドアロン `WebGPURenderer` + WebGL2 フォールバック、英語 UI、純クライアントサイド SPA）への機能追加とする。
  - `[確定]` 既存ドメイン制約を引き継ぐ：グリッドサイズは各軸 `1`〜`64` の整数（`GRID_MIN_SIZE=1`, `GRID_MAX_SIZE=64`）、アセット形状は `'cube' | 'prism'`、回転は X/Y/Z 各 `{0, 90, 180, 270}`（オイラー順 `XYZ`）、不透明度は `0`〜`100`、カスタムキーは `key0`〜`key5`（各最大 128 文字）、テクスチャは PNG/JPEG/WebP かつ最大 5MB（マジックバイト検証および参照カウント管理）、Undo 履歴上限は `50`。
  - `[確定]` 状態管理の単一の真実の源（Single Source of Truth）は既存の `EditorStore` とし、操作 API 経由の変更は React UI（アセット一覧・レイヤー一覧・プロパティ・Undo/Redo・未保存フラグ）および 3D ビューポートへ即時同期されること。

## ユースケース・動作フロー

### UC-001 AI が写真をもとに分類アセットと色分けでマップを自動生成する
- トリガー: ユーザーが写真を AI に提示し、`cube-edit` 上へボクセルマップの生成を指示する。
- 前提: ブラウザで `cube-edit` が起動しており、`window.cubeEdit` が利用可能な状態であること。
- 基本フロー:
  1. AI が `window.cubeEdit.getCapabilities()` および状態参照 API から現在のプロジェクト情報（グリッドサイズ・アセット一覧・レイヤー一覧・API 制約）を取得する。
  2. AI が必要に応じて新規プロジェクトを作成し、マップに適したグリッドサイズ（例: `32×16×32`）とプロジェクト名を設定する（未保存変更があっても確認ダイアログを出さず即時実行する）。
  3. AI が写真の構成要素を分類（例: `Ground`, `Wall`, `Rock`, `Water`, `Roof`）し、アセット作成 API で各分類のアセット名・色（`#rrggbb`）・不透明度・形状（`cube` / `prism`）・回転を定義する（テクスチャは未指定）。
  4. AI が必要に応じてレイヤー（例: `Terrain`, `Structures`, `Props`）を作成・選択する。
  5. AI が `batch` トランザクション内でボクセル一括編集 API（`fillBox` / `fillHollowBox` / `setCubes` 等）を用いて地面・壁・岩などを一括配置する。
  6. 3D ビューポートと UI パネルに生成結果が即時反映され、ユーザーは生成されたマップを確認し、必要に応じて手動編集や 1 回の Undo（取り消し）を行える。
- 代替・異常フロー:
  - グリッド範囲外の座標や存在しないアセット ID が 1 件でも含まれていた場合、システムは厳格アトミック検証により状態を変更せず構造化エラー（エラーコード・不正箇所詳細・メッセージ）を返し、AI は引数を修正して再実行する。
  - 生成結果が意図と異なる場合、ユーザーまたは AI が Undo API / `Ctrl+Z` で直前の生成単位（`batch` 全体または単一コマンド）を取り消せる。
- 事後条件: 分類別の色分けアセットと配置済みボクセルが `EditorStore` に整合した状態で保持され、3D ビューポート・UI・保存/エクスポート機能と完全に同期していること。

### UC-002 ユーザーまたは AI の指示に基づき特定アセットへテクスチャを貼付する
- トリガー: ユーザーが「壁アセットにレンガテクスチャを貼ってほしい」等とテクスチャ画像付きで指示し、AI がテクスチャ適用 API を呼び出す。
- 前提: 対象アセットが存在し、AI が貼付する画像データ（Base64 / Data URL / `Uint8Array` / `Blob`）を保持していること。
- 基本フロー:
  1. AI がアセット一覧 API で対象アセットの ID を特定する。
  2. AI がテクスチャ適用 API に対象アセット ID、ファイル名、および画像データ（Base64 / Data URL / `Uint8Array` / `Blob`）を渡す。
  3. システムは既存の `TextureAssetManager` の検証規則（空ファイル拒否、5MB 上限、マジックバイトによる PNG/JPEG/WebP 判定、画像デコード検証）を実行する。
  4. 検証に成功すると、システムは対象アセットへテクスチャを適用し（参照カウント管理・Undo 履歴登録を含む）、3D ビューポート上の該当アセット描画および UI プレビューを即時更新する。
- 代替・異常フロー:
  - 画像が 5MB を超える、PNG/JPEG/WebP 以外の形式である、Base64 形式が不正、または破損してデコードできない場合、システムはテクスチャを適用せず構造化エラー（`EMPTY_FILE` / `FILE_TOO_LARGE` / `UNSUPPORTED_FORMAT` / `DECODE_FAILED` / `INVALID_ARGUMENT` 等）を返し、既存アセット状態を維持する。
  - 外部 URL 文字列（`http://` / `https://` 等）が渡された場合、システムは外部通信を行わず `INVALID_ARGUMENT` エラーとして拒否する。
  - テクスチャを解除したい場合、AI はテクスチャ解除（`null` 指定等）を呼び出し、参照カウントを安全に解放する。
- 事後条件: 指定アセットに有効なテクスチャが適用（または解除）され、Undo/Redo やプロジェクト切替時にメモリリークや参照カウント不整合が生じないこと。

### UC-003 AI が既存マップの現状を把握して部分修正・追記する
- トリガー: ユーザーが既存の編集途中マップに対して「北側の壁を高くして、岩をいくつか追加して」と修正を依頼する。
- 前提: プロジェクトに既存のアセット・レイヤー・配置済みボクセルが存在すること。
- 基本フロー:
  1. AI が状態参照 API を呼び出し、現在のプロジェクトサイズ、アセット一覧（ID・名前・色・配置数）、レイヤー一覧、および必要範囲の配置済みボクセル情報を取得する。
  2. AI が既存アセットを再利用するか、必要に応じて複製・新規作成する。
  3. AI が対象 `layerId`（省略時はアクティブレイヤー、明示指定時は非アクティブ／非表示レイヤーも可）に対して差分となるボクセルの追加・上書き・削除を実行する。
  4. システムが差分のみを 3D ビューポートへ反映し、Undo 履歴へ記録する。
- 代替・異常フロー:
  - 大規模マップ（例: `64×64×64`）の場合、AI は領域指定（`bounds`）や `layerId` / `assetId` フィルタおよびサマリ取得を用いてコンテキスト消費を抑えながら必要な範囲のみ参照する。
- 事後条件: 既存の他領域・他レイヤーを破壊せず、意図した部分修正のみが反映されていること。

### UC-004 AI が生成結果を視覚確認して自己修正する
- トリガー: AI がマップ生成または修正後、見た目や立体バランスを確認したい場合。
- 前提: 3D ビューポートが初期化・描画可能な状態であること。
- 基本フロー:
  1. AI がカメラ制御 API で任意の視点（プリセット視点: `isometric` / `front` / `back` / `left` / `right` / `top`、または任意の `position` / `target`）へカメラを移動する。
  2. AI がスクリーンショット取得 API を呼び出し、最新の編集状態をフラッシュ描画した 3D ビューポートのレンダリング結果画像（PNG Data URL）を取得する。
  3. AI が画像を解析し、段差・穴・色味・向き（三角柱の回転等）の違和感を検知して追加の編集 API を実行する。
- 代替・異常フロー:
  - ビューポートが未初期化またはヘッドレス環境等でレンダリング不可の場合、システムは `VIEWPORT_UNAVAILABLE` の構造化エラーを返す（データ編集 API 自体は継続利用可能）。
- 事後条件: AI が視覚フィードバックをもとにマップ品質を自律的に改善できること。

### UC-005 AI がプロジェクトを JSON / GLB / OPFS へ保存・読込・出力する
- トリガー: AI が生成完了したマップを OPFS へ保存する、既存プロジェクトを OPFS から開く、または JSON / GLB データをプログラム的に入出力する。
- 前提: `window.cubeEdit` が利用可能であること（OPFS 操作時はブラウザが OPFS に対応していること）。
- 基本フロー:
  1. **OPFS 保存**: AI が保存 API（プロジェクト名指定可）を呼ぶと、システムは現在のプロジェクトと 3D サムネイルを OPFS へ保存し、保存された `projectId`・`name`・`updatedAt` を返却し、エディタの Dirty 状態をクリアする。
  2. **OPFS 一覧・読込・削除**: AI が OPFS 一覧取得 API で保存済みプロジェクト一覧（`id`, `name`, `maxSize`, `updatedAt`）を取得し、指定 `projectId` を読込（確認ダイアログなしで即時ロード）または削除できる。
  3. **JSON エクスポート／インポート**: AI が `schemaVersion: 2` 形式の JSON 文字列／オブジェクトを取得（テクスチャ埋め込みオプション指定可）し、また JSON 文字列／オブジェクトを渡して確認ダイアログなしで即時インポートできる。
  4. **GLB エクスポート**: AI が GLB 出力 API を呼ぶと、表示中レイヤーの配置済みオブジェクトを既存の `GlbExporter` 規則（形状・回転適用）で生成した GLB バイナリ（`Uint8Array` または Base64 文字列）を返却する。
- 代替・異常フロー:
  - OPFS 非対応環境で OPFS 操作 API を呼び出した場合、`OPFS_UNAVAILABLE` の構造化エラーを返す。
  - 存在しない `projectId` や不正な文字を含む `projectId`、破損・不正な JSON を指定した場合、既存状態および OPFS データを破壊せず構造化エラー（`PROJECT_NOT_FOUND` / `INVALID_ARGUMENT` / `INVALID_PROJECT_JSON` 等）を返す。
- 事後条件: UI のファイルダイアログや確認モーダルで自動化がブロックされることなく、入出力・永続化が完結すること。

### UC-006 不正パラメータ・異常状態に対する安全なエラー応答
- トリガー: AI が範囲外座標、不正カラーコード、存在しないアセット ID / レイヤー ID、不正な形状・回転値、5MB 超のテクスチャ、外部 URL、または不正な OPFS プロジェクト ID 等を指定して API を呼び出す。
- 前提: 操作 API が初期化されていること。
- 基本フロー:
  1. 操作 API がすべての入力パラメータをドメイン制約に従って事前検証する。
  2. 不正入力を検知した場合、例外を未処理で送出せず、`{ ok: false, error: { code, message, details } }` 形式の構造化エラーを返却する。
  3. `EditorStore` の状態、Undo 履歴、および OPFS 保存データを一切変更しない。
- 代替・異常フロー:
  - `batch` トランザクション内の途中で検証エラーや実行エラーが発生した場合、そのトランザクション内で行われた変更をすべてロールバックし、実行前の状態へ復元したうえでエラーを返却する。
- 事後条件: アプリケーション状態が破損せず、AI が返却されたエラーコードと詳細から原因を特定して再試行できること。

## 要件
### 機能要件
- FR-001 `[確定]` **操作 API の公開エントリポイントと自己発見機能**: システムは本番ビルドを含め常時、ブラウザグローバルオブジェクト `window.cubeEdit` に操作 API を公開する。あわせて将来の MCP／ブリッジ層からも呼び出せるよう、入出力は純粋な JSON シリアライズ可能データ構造を基本契約とする（テクスチャ入力の `Uint8Array`/`Blob` および GLB 出力の `Uint8Array` を除く）。
  - 入力: `getCapabilities()`（または同等メタ情報取得メソッド）
  - 出力: `apiVersion`、利用可能な名前空間・メソッド一覧、および現在のドメイン制約値（`gridMinSize: 1`, `gridMaxSize: 64`, `shapes: ['cube', 'prism']`, `rotations: [0, 90, 180, 270]`, `maxTextureBytes: 5242880`, `supportedTextureMimes: ['image/png', 'image/jpeg', 'image/webp']`, `maxAssetKeyLength: 128`, `maxHistoryLength: 50`, `opfsAvailable: boolean`）
  - 制約: UI コンポーネントの内部状態に依存せず、アプリのマウント時に公開・アンマウント時にクリーンアップされること。
- FR-002 `[確定]` **構造化レスポンス・エラー契約**: すべての操作 API メソッドは、成功・失敗を統一形式の結果オブジェクトで返却する。
  - 出力（成功）: `{ ok: true, data: <T> }`
  - 出力（失敗）: `{ ok: false, error: { code: ApiErrorCode, message: string, details?: Record<string, unknown> } }`
  - 制約: 想定内エラーで未捕捉例外を投げないこと。主なエラーコードとして `INVALID_ARGUMENT`, `OUT_OF_BOUNDS`, `ASSET_NOT_FOUND`, `LAYER_NOT_FOUND`, `LAST_LAYER_DELETE_FORBIDDEN`, `TEXTURE_INVALID`, `VIEWPORT_UNAVAILABLE`, `OPFS_UNAVAILABLE`, `PROJECT_NOT_FOUND`, `INVALID_PROJECT_JSON`, `EXPORT_FAILED`, `INTERNAL_ERROR` を定義し、AI が機械的に原因を判別できること。
- FR-003 `[確定]` **プロジェクト・状態参照（Read / Inspect）API**: AI は現在のプロジェクト全体を過不足なく参照できる。
  - 出力:
    - プロジェクト概要: `projectId`, `projectName`, `maxSize`, `isDirty`, `activeLayerId`, `selectedAssetId`, `activeTool`, `dimInactiveLayers`, `canUndo`, `canRedo`, `totalCubeCount`, レイヤー別配置数
    - アセット一覧・詳細: `id`, `name`, `color`, `opacity`, `shape`, `rotation`, `keys`, `hasTexture`, `textureMeta`（`fileName`, `mimeType`, `byteSize`）, `placedCount`
    - レイヤー一覧: `id`, `name`, `visible`, `cubeCount`
    - 配置済みボクセル取得: `layerId`（省略時はアクティブレイヤー、`'all'` 指定で全レイヤー）、空間フィルタ `bounds: { min: {x,y,z}, max: {x,y,z} }`、および `assetId` フィルタを指定して `{ layerId, x, y, z, assetId }[]` を取得できること。
- FR-004 `[確定]` **プロジェクト制御・履歴 API**: AI は新規プロジェクトの初期化（サイズ・名前指定）および履歴操作を実行できる。
  - 入力: `createProject({ size: { x, y, z }, name?: string })`、`undo()`、`redo()`
  - 制約: `size` の各軸は `1`〜`64` の整数であること。未保存変更がある場合でも確認ダイアログを表示せず即時実行すること。
- FR-005 `[確定]` **アセット管理 API（分類・色分け・形状・回転・テクスチャ）**: AI はマップ分類用のアセットを作成・更新・複製・削除・選択でき、明示指示時にテクスチャを貼付・解除できる。
  - 作成入力: `{ name: string, color?: string, opacity?: number, shape?: 'cube' | 'prism', rotation?: { x?, y?, z? }, keys?: Partial<CubeAssetKeys>, select?: boolean }`（色・形状・回転・`key0`〜`key5` を 1 回の呼び出しでまとめて指定可能とし、テクスチャは省略時 `null`）。出力として作成されたアセット詳細（生成された `id` を含む）を返す。
  - 更新・複製・削除・選択: アセット ID 指定で部分更新、複製（新アセット詳細を返却）、削除（配置済みキューブも既存規則通り削除）、選択切替を実行できる。
  - テクスチャ貼付・解除: 対象アセット ID に対して画像データ（Base64 文字列 / Data URL 文字列 / `Uint8Array` / `Blob` のみ許可、外部 URL は拒否）とファイル名を指定してテクスチャを非同期設定、または `null` で解除できる。既存 `TextureAssetManager` の検証（空/5MB上限/PNG・JPEG・WebP マジックバイト/デコード検証）および参照カウント管理を必ず経由すること。
- FR-006 `[確定]` **レイヤー管理 API**: AI はレイヤーの追加・名前変更・表示/非表示切替・並び替え・削除・アクティブレイヤー切替・非アクティブレイヤー透過設定の切替を実行できる。
  - 制約: 最後の 1 レイヤーの削除要求は既存仕様（`spec-r003`）に従い `LAST_LAYER_DELETE_FORBIDDEN` エラーを返すこと。
- FR-007 `[確定]` **ボクセル一括編集 API（配列＋高レベル形状プリミティブ）**: AI は指定レイヤーに対してボクセルを効率的に配置・上書き・削除できる。
  - 対象レイヤー規則: `layerId` 省略時はアクティブレイヤーを対象とし、`layerId` 明示指定時は非アクティブレイヤーおよび非表示レイヤーへの書き込みも許可する。
  - 提供操作:
    - 配列一括配置: `setCubes({ layerId?, cubes: Array<{ x, y, z, assetId }> })`
    - 配列一括削除: `removeCubes({ layerId?, coords: Array<{ x, y, z }> })`
    - 直方体塗りつぶし: `fillBox({ layerId?, min: {x,y,z}, max: {x,y,z}, assetId })`
    - 中空箱（壁・囲い）生成: `fillHollowBox({ layerId?, min: {x,y,z}, max: {x,y,z}, assetId, includeFloor?: boolean, includeCeiling?: boolean })`
    - 範囲クリア: `clearBox({ layerId?, min: {x,y,z}, max: {x,y,z} })`
    - レイヤー全クリア: `clearLayer({ layerId? })`
  - 厳格アトミック検証: 入力配列・範囲・`assetId`・`layerId` をすべて事前検証し、1 件でも範囲外座標・非整数座標・存在しない `assetId` / `layerId`・`min > max` 等の不正があれば一切変更を行わず不正箇所詳細付きで構造化エラーを返すこと。
  - 履歴記録: 1 回の呼び出しで変更された全ボクセルは 1 つの `BatchCubeChangeCommand` として Undo 履歴へ記録され、1 回の Undo で取り消せること（実質変更が 0 件の場合は履歴を積まない）。
- FR-008 `[確定]` **バッチ／トランザクション実行（Undo グルーピング）**: AI が複数の編集操作（アセット作成・レイヤー操作・複数回のボクセル一括配置等）を 1 まとまりの操作として実行し、成功時は 1 つの Undo 履歴エントリに集約し、途中で失敗した場合はトランザクション内の全変更をロールバックしてエラーを返す `batch` API を提供する。
  - 入力: 操作コールバックまたはコマンド配列（詳細 API 形式は設計で定義）と任意のラベル `label?: string`
  - 制約: ネストした `batch` 呼び出しや非同期操作混在時の境界挙動（拒否または直列化）を明確に制御し、履歴の整合性を壊さないこと。
- FR-009 `[確定]` **ビューポート制御・視覚確認 API**: AI は 3D ビューポートのカメラ視点変更およびレンダリング結果のスクリーンショット取得を行える。
  - カメラ制御: プリセット視点（`isometric` / `front` / `back` / `left` / `right` / `top`）または任意の `{ position: {x,y,z}, target: {x,y,z} }` を指定してカメラを移動し、現在のカメラ位置・注視点を取得できること。
  - スクリーンショット取得: 任意のサイズ（デフォルト例: `512×512` またはビューポート解像度、最大解像度上限あり）で、保留中のシーン更新をフラッシュレンダリングした上で PNG Data URL（`data:image/png;base64,...`）を非同期返却すること。ビューポート未初期化時は `VIEWPORT_UNAVAILABLE` を返す。
- FR-010 `[確定]` **プロジェクト入出力・OPFS 永続化 API**: AI はファイル選択ダイアログや確認モーダルを介さず、JSON / GLB の入出力および OPFS プロジェクト操作を実行できる。
  - JSON 入出力:
    - エクスポート: `schemaVersion: 2` 形式の JSON オブジェクトおよび文字列を取得（`includeTextures?: boolean` 指定可、既存 `ProjectJsonCodec` 準拠）。
    - インポート: JSON 文字列またはオブジェクトを検証して確認ダイアログなしで即時ロード（不正データ時は既存状態を変更せず `INVALID_PROJECT_JSON` を返却）。
  - GLB エクスポート: 表示中レイヤーの配置済みオブジェクトを既存 `GlbExporter`（形状・回転適用）で出力し、`Uint8Array`（および必要に応じて Base64 文字列オプション）として返却する。
  - OPFS 操作:
    - `listProjects()`: 保存済みプロジェクト一覧（`id`, `name`, `maxSize`, `updatedAt`）を返却。
    - `saveProject({ name?, id? })`: 現在のプロジェクトを 3D サムネイル付きで OPFS へ保存し、`projectId`, `name`, `updatedAt` を返却、Dirty フラグをクリアする。
    - `loadProject({ projectId })`: 指定 ID のプロジェクトを OPFS から検証・確認ダイアログなしで即時ロードする。
    - `deleteProject({ projectId })`: 指定 ID のプロジェクトを OPFS から削除する。
    - 制約: `projectId` は既存規則（`/^[a-zA-Z0-9_-]{1,128}$/`）で検証し、OPFS 非対応環境では `OPFS_UNAVAILABLE` を返す。
- FR-011 `[確定]` **AI 向け API 利用ガイド取得 API（`getGuide`）**: AI エージェントが外部ドキュメントを読まずに `window.cubeEdit` の使い方を自己学習・参照できるよう、`window.cubeEdit.getGuide(topic?)` を提供する。
  - 入力: 任意のトピック名 `topic?: 'overview' | 'quickstart' | 'project' | 'assets' | 'textures' | 'layers' | 'cubes' | 'history' | 'viewport' | 'io' | 'opfs' | 'errors'`（省略時は `'overview'`）
  - 出力: `{ ok: true, data: { apiVersion, topic, availableTopics, title, summary, markdown, examples? } }`（JSON シリアライズ可能な英語ドキュメント）。
  - 内容要件:
    - `'overview'`（デフォルト）: API 概要、座標系規約（Y-up 右手系・`0 <= x < maxSize.x` 整数・`1 cell = 1 unit`）、典型ワークフロー（状態確認 → プロジェクト作成 → 分類アセット作成 → `history.batch` 一括配置 → カメラ・スクショ確認 → 保存/GLB 出力）、共通応答契約 `ApiResult<T>`、全トピック一覧、および主要エラーコード概要を返す。
    - 各トピック指定時: 該当領域のメソッド一覧・主要引数・制約・注意点・実行可能なコード例（スニペット）を返し、コンテキスト消費を抑えつつ必要な詳細のみ取得できるようにする。
  - 制約: 未定義の `topic` 文字列や不正型が渡された場合は、未捕捉例外を投げず `{ ok: false, error: { code: 'INVALID_ARGUMENT', message, details: { topic, availableTopics } } }` を返すこと。状態は一切変更しない。

### 非機能要件
- NFR-001 `[確定]` **UI・3D ビューポートとの即時同期と一貫性**: 操作 API を通じたすべての状態変更は `EditorStore` の正規コマンド経路を経由し、React UI（パネル表示・Dirty 状態・Undo/Redo 可否）および Three.js 3D ビューポート描画と不整合を起こさないこと。
- NFR-002 `[確定]` **大量ボクセル一括配置の性能**: `64×64×64` 規模のマップに対して 1 回の API 呼び出しで 10,000 セルを一括配置した場合でも、セル単位の個別再描画を行わずバッチ差分更新により 1 秒以内を目安に完了すること。
- NFR-003 `[確定]` **セキュリティ・入力検証境界**: すべての外部 API 入力を信頼できない入力として扱い、型・範囲・プロトタイプ汚染キー（`__proto__` / `constructor` / `prototype`）・`projectId` 形式・テクスチャ 5MB 上限および PNG/JPEG/WebP マジックバイトを厳格検証すること。外部 URL からのテクスチャ `fetch` は一切行わないこと。
- NFR-004 `[確定]` **リソース・メモリ安全性**: API 経由のテクスチャ貼付・更新・解除・Undo/Redo・プロジェクト切替・OPFS ロードにおいて、`TextureAssetManager` の参照カウントおよび ObjectURL の解放漏れや早期解放が発生しないこと。
- NFR-005 `[確定]` **AI 可用性（自己記述性・決定性・将来拡張性）**: API メソッド名・引数名・エラーコード・座標系仕様（右手系、各セル座標は `0 <= x < maxSize.x` 等の整数）は一貫した英語命名とし、同一入力に対して決定的な結果を返すこと。入出力契約は純粋 JSON データ中心とし、将来の MCP／ブリッジ層へ薄いアダプタで接続できること。

## データ・状態・インターフェース
- データ:
  - **API 共通応答型**:
    - `ApiSuccess<T> = { readonly ok: true; readonly data: T }`
    - `ApiError = { readonly ok: false; readonly error: { readonly code: ApiErrorCode; readonly message: string; readonly details?: Record<string, unknown> } }`
    - `ApiResult<T> = ApiSuccess<T> | ApiError`
  - **テクスチャ入力型**:
    - `TextureInput`: `{ readonly fileName: string; readonly data: string | Uint8Array | Blob }`（`string` は純粋 Base64 または `data:image/(png|jpeg|webp);base64,...` のみ許可、`http:`/`https:`/`file:` 等は拒否）
  - **所有・ライフサイクル**: 操作 API 自体はプロジェクトデータを独自保持せず、`EditorStore` / `TextureAssetManager` / `ThreeViewport` / `ProjectJsonCodec` / `GlbExporter` / `OpfsProjectRepository` へのファサードとして振る舞う。アプリ起動・`EditorProvider` マウント時に `window.cubeEdit` を公開し、アンマウント時に参照をクリーンアップする。
  - **座標・値制約**:
    - 座標 `(x, y, z)`: 整数かつ `0 <= x < maxSize.x`, `0 <= y < maxSize.y`, `0 <= z < maxSize.z`
    - 色 `color`: `#rrggbb` 形式の 6 桁 HEX 文字列（不正文字列は `INVALID_ARGUMENT`）
    - 不透明度 `opacity`: `0`〜`100` の有限数値（範囲外は `INVALID_ARGUMENT`）
    - 形状 `shape`: `'cube' | 'prism'`
    - 回転 `rotation`: `{ x: 0|90|180|270, y: 0|90|180|270, z: 0|90|180|270 }`
    - OPFS `projectId`: `/^[a-zA-Z0-9_-]{1,128}$/`
- 状態遷移:
  - `[アプリ起動・EditorProvider マウント]` → `window.cubeEdit` 公開 → `[API 利用可能]`
  - `[API 利用可能]` → 読取 API 呼び出し → `[状態不変・スナップショット返却]`
  - `[API 利用可能]` → 変更 API 呼び出し → 事前検証成功 → `[EditorStore コマンド実行 → UI/3D ビューポート即時同期 → ApiSuccess 返却]`
  - `[API 利用可能]` → 変更 API 呼び出し → 事前検証失敗 → `[状態不変 → ApiError 返却]`
  - `[API 利用可能]` → `batch` 開始 → 複数コマンド実行 → 全て成功 `[1 件の複合 Undo 履歴へ集約 → ApiSuccess 返却]` / 途中失敗 `[トランザクション内変更を全ロールバック → ApiError 返却]`
  - `[API 利用可能]` → OPFS / JSON 読込 → `[検証成功 → 確認ダイアログなしで即時ロード → 履歴リセット・Dirty クリア → UI/3D 再構築]`
  - `[アプリ終了・アンマウント]` → `[window.cubeEdit クリーンアップ]`
- インターフェース:
  - **公開エントリポイント**: `window.cubeEdit`（TypeScript 型宣言 `Window.cubeEdit` を提供）
    - `getCapabilities()`: API バージョン・制約・利用可能機能
    - `getGuide(topic?)`: AI 向け利用ガイド・座標系規約・トピック別リファレンス＆実行例
    - `project`: `getInfo()`, `create(...)`
    - `assets`: `list()`, `get(assetId)`, `create(...)`, `update(assetId, ...)`, `duplicate(assetId)`, `delete(assetId)`, `select(assetId)`, `setTexture(assetId, input | null)`
    - `layers`: `list()`, `create(...)`, `rename(...)`, `setVisibility(...)`, `reorder(...)`, `delete(...)`, `setActive(...)`, `setDimInactive(...)`
    - `cubes`: `get(...)`, `set(...)`, `remove(...)`, `fillBox(...)`, `fillHollowBox(...)`, `clearBox(...)`, `clearLayer(...)`
    - `history`: `undo()`, `redo()`, `batch(...)`
    - `viewport`: `getCamera()`, `setCamera(...)`, `setCameraPreset(...)`, `captureScreenshot(...)`
    - `io`: `exportJson(...)`, `importJson(...)`, `exportGlb(...)`
    - `opfs`: `isAvailable()`, `listProjects()`, `saveProject(...)`, `loadProject(...)`, `deleteProject(...)`
  - **外部依存**: 追加の外部バックエンドサービスには依存しない（純クライアントサイド SPA のまま動作）。
  - **権限・公開境界**: 本番ビルドを含め常時 `window.cubeEdit` を公開。ブラウザ同一オリジン内のスクリプトおよび自動操作ツール（Playwright / Chrome DevTools MCP 等）から呼び出し可能。外部ネットワーク通信を行う API は持たない。

## ポイント
- `[提案]` **AI にとってのトークン効率と操作性**: 1 セルずつの `Brush` クリック模倣ではなく、`assets.create` + `cubes.fillBox` / `cubes.fillHollowBox` / `cubes.set` + `history.batch` を組み合わせることで、AI が「地面を `fillBox` で敷き、壁を `fillHollowBox` で建て、岩を `cubes.set` や `prism` アセットで装飾する」といった構造的なマップ生成を少ない呼び出し回数・少ないトークン数で行える。
- `[提案]` **純粋ファサード層としての分離**: 操作 API の本体は `app/src/core/` 配下の独立モジュール（例: `EditorApi`）として実装し、ビューポート・IO・OPFS はインターフェース注入（DI）で疎結合に保つことで、Vitest 単体テストでブラウザなしに全 API 契約と異常系を高速検証できる。
- `[提案]` **複合コマンドによる `batch` 実装**: `EditorCommand` を複数束ねる `CompositeCommand` を導入すれば、既存の `EditorStore` の Undo/Redo スタック（上限 50 件）・テクスチャ参照カウント解放（`dispose()`）・Dirty 判定とシームレスに統合できる。

## 注意点
- **入力検証とアトミック性**: 大量配列を受け取る `cubes.set` や `history.batch` で途中エラーが発生した際に中途半端な状態が残ると、AI のリトライ時にマップが壊れる。事前検証および `batch` 失敗時の完全ロールバックを単体テストで必ず検証すること。
- **コンテキストサイズ爆発の防止**: `64×64×64` マップで全セルを無条件に返すと 26 万件規模の JSON になり AI のコンテキスト上限を圧迫する。`cubes.get` には必ず `layerId` / `bounds` / `assetId` フィルタを設け、`project.getInfo()` でレイヤー別・全体件数サマリを先に把握できるようにすること。
- **非同期 API と描画フレーム同期**: `viewport.captureScreenshot` を編集直後に呼んだ場合、Three.js の次フレーム描画前にキャプチャすると古い絵が返る恐れがある。キャプチャ前に保留中のシーン更新・レンダリングを明示的にフラッシュすること。
- **OPFS 保存時のサムネイル生成とヘッドレス耐性**: `opfs.saveProject` はビューポートからサムネイルを取得するが、ビューポート未初期化時やテスト環境では `thumbnailBlob: null` へ安全にフォールバックし、保存自体を失敗させないこと。
- **テクスチャ参照カウントの対称性**: `assets.setTexture` → `history.batch` 内での複数変更 → ロールバック → Undo/Redo → 履歴 50 件超過による `dispose()` まで含め、`TextureAssetManager` の `retain`/`release` 対称性をテストで検証すること。

## 受け入れ条件
- AC-001 (FR-001, FR-002, NFR-005): Given `cube-edit` が起動している / When `window.cubeEdit.getCapabilities()` を呼び出す / Then `{ ok: true, data: { apiVersion, constraints: { gridMinSize: 1, gridMaxSize: 64, shapes: ['cube', 'prism'], rotations: [0, 90, 180, 270], maxTextureBytes: 5242880, ... }, ... } }` が返却される。
- AC-002 (FR-003, FR-004, NFR-001): Given 未保存変更があるプロジェクトが開かれている / When `window.cubeEdit.project.create({ size: { x: 20, y: 12, z: 20 }, name: 'Forest' })` を呼び出す / Then 確認ダイアログを表示せず即時実行されて `{ ok: true }` が返り、`EditorStore`・UI ヘッダー・3D ビューポートグリッドが `20×12×20` / `Forest` に同期更新される。
- AC-003 (FR-005, NFR-001): Given プロジェクトが開かれている / When `assets.create` で `Ground`（`#5ec269`, `cube`）、`Wall`（`#8c8c8c`, `cube`）、`Rock`（`#666666`, `prism`, `rotation: { x: 0, y: 90, z: 0 }`）をテクスチャ未指定で作成する / Then 各アセットが一意な ID 付きで返却され左側 `Assets` パネルへ反映され、色・形状・回転が指定通り保持される。
- AC-004 (FR-005, NFR-003, NFR-004): Given アセット `Wall` が存在する / When 有効な PNG の Base64 / Data URL / `Uint8Array` / `Blob`（5MB 以下）で `assets.setTexture` を呼び出す / Then `{ ok: true }` が返り、3D ビューポートと UI にテクスチャが反映され、`assets.setTexture(wallId, null)` や Undo/Redo を実行しても参照カウント不整合やメモリリークが発生しない。
- AC-005 (FR-005, FR-002, NFR-003): Given アセット `Wall` が存在する / When 5MB 超のデータ、非対応形式（SVG やテキスト）、不正 Base64、または `https://example.com/tex.png` のような外部 URL を `assets.setTexture` に渡す / Then 外部通信を行わず未捕捉例外も投げず `{ ok: false, error: { code, message } }` を返し、`Wall` の既存状態を変更しない。
- AC-006 (FR-006, FR-007, FR-008, NFR-001, NFR-002): Given サイズ `16×16×16` のプロジェクトにアセット `Ground`・`Wall` と非表示レイヤー `Layer 2` がある / When `history.batch` 内で `cubes.fillBox`（地面）・`cubes.fillHollowBox`（壁）・非表示レイヤー `Layer 2` への `layerId` 明示 `cubes.set` を実行する / Then 全ボクセルが正しく配置され、`cubes.get`（`layerId`・`bounds`・`assetId` フィルタ含む）で一致取得でき、1 回の `history.undo()` で `batch` 全体の変更が取り消される。
- AC-007 (FR-002, FR-007, FR-008, NFR-003): Given サイズ `16×16×16` のプロジェクトがある / When 範囲外座標 `(-1, 0, 0)` や `(16, 0, 0)`、非整数座標 `(1.5, 0, 0)`、または存在しない `assetId` を 1 件でも含む `cubes.set` / `cubes.fillBox` を呼ぶ / Then 厳格アトミック検証により 1 セルも変更せず `{ ok: false, error: { code, message, details } }` を返す。また `history.batch` 内の 2 ステップ目で失敗した場合、1 ステップ目の変更も含め完全にロールバックされる。
- AC-008 (FR-006, FR-002): Given レイヤーが 1 件のみ存在する / When `layers.delete` でその最後のレイヤーの削除を試みる / Then 削除は拒否され `LAST_LAYER_DELETE_FORBIDDEN` の構造化エラーが返り、レイヤー状態が維持される。
- AC-009 (FR-009, NFR-001): Given マップ上にボクセルが配置されている / When `viewport.setCameraPreset('isometric')` または `viewport.setCamera({ position, target })` 実行後に `viewport.captureScreenshot()` を呼び出す / Then 最新状態の 3D ビューポートが変更後視点で描画された有効な PNG Data URL（`data:image/png;base64,...`）が返却される。ビューポート未初期化時は `VIEWPORT_UNAVAILABLE` を返す。
- AC-010 (FR-010, NFR-003): Given マップが生成されている / When `io.exportJson` で取得したデータを新規プロジェクトへ `io.importJson` で読み込み、さらに `io.exportGlb` を実行する / Then 確認ダイアログなしでプロジェクト（アセット・レイヤー・ボクセル・形状・回転）が完全復元され、GLB 出力は表示中レイヤーのみを含む有効な GLB バイナリを返す。不正な JSON や危険キー（`__proto__` 等）を含む入力は既存状態を変更せず `INVALID_PROJECT_JSON` で拒否される。
- AC-011 (FR-010, NFR-003, NFR-004): Given OPFS が利用可能な環境である / When `opfs.saveProject` で保存し、`opfs.listProjects` で一覧確認、`project.create` で別状態にした後 `opfs.loadProject` で復元し、最後に `opfs.deleteProject` で削除する / Then 各操作がダイアログなしで完結して保存・復元・削除が正しく反映され、不正な `projectId`（例: `../evil`）は `INVALID_ARGUMENT`、存在しない ID は `PROJECT_NOT_FOUND`、OPFS 非対応環境では `OPFS_UNAVAILABLE` を返す。
- AC-012 (FR-011, FR-002, NFR-005): Given `cube-edit` が起動している / When `window.cubeEdit.getGuide()` を引数なしで呼ぶ、および `getGuide('cubes')` のように有効トピックを指定して呼ぶ / Then 座標系・ワークフロー・`availableTopics`・Markdown ガイド・コード例を含む JSON シリアライズ可能な `{ ok: true, data }` が状態不変で返却される。未定義トピック（例: `getGuide('unknown')`）を渡した場合は `availableTopics` を `details` に含む `INVALID_ARGUMENT` エラーが返却される。

## 仕様完成度・設計着手判定
- 判定: Level 3（設計着手可能）
- 設計着手: 可能
- 根拠:
  - Level 1 条件: 課題・目的・成功状態（AI による写真ベースのボクセルマップ自動生成と分類・色分け・任意テクスチャ貼付）、利用者・主体、主要能力が確定済み（`課題`, `スコープ・前提`）。
  - Level 2 条件: 対象範囲／対象外、主要ユースケース（`UC-001`〜`UC-006`）の基本・代替/異常フロー、機能要件（`FR-001`〜`FR-011`）・非機能要件（`NFR-001`〜`NFR-005`）、データ・状態・インターフェース契約、検証可能な受け入れ条件（`AC-001`〜`AC-012`）が定義済み。
  - Level 3 条件: すべての高優先質問（`Q-001`〜`Q-004`）および中・低優先質問（`Q-005`〜`Q-008`）が解決・本文へ一貫反映済みであり、未解決の高優先質問は 0 件。公開エントリポイント（`window.cubeEdit` と純粋 JSON 契約）、AI 向け利用ガイド（`getGuide`）、セキュリティ境界（外部 URL 禁止・5MB/マジックバイト検証・`projectId` 検証・プロトタイプ汚染対策）、データ所有・ライフサイクル・状態遷移、アトミック検証と `batch` ロールバック、視覚確認・JSON/GLB/OPFS 入出力契約、および正常・境界・異常の受け入れ条件（`AC-001`〜`AC-012`）に矛盾なく到達している。
- 未達条件:
  - なし
- 優先して解決する事項:
  - なし

## 質問・確認
- [x] Q-001 [高] AI から操作 API を呼び出す公開形態・接続方式はどれを想定していますか？（決定: 推奨案 C — 今回はブラウザグローバル JS API `window.cubeEdit` を実装しつつ、将来の MCP/ブリッジ層からもそのまま呼べる純粋 JSON 入出力契約で設計する）
- [x] Q-002 [高] 操作 API の公開条件と、テクスチャ貼付時の入力形式・セキュリティ境界はどうしますか？（決定: 推奨案 A — 本番ビルド含め常時 `window.cubeEdit` を公開し、テクスチャ入力は Base64 / Data URL / `Uint8Array` / `Blob` のみ許可。外部 URL の `fetch` は禁止し、既存 5MB・PNG/JPEG/WebP マジックバイト検証を適用）
- [x] Q-003 [高] ボクセル一括配置 API（`setCubes` / `fillBox` 等）で、1 件でも範囲外座標や存在しない `assetId` が含まれていた場合の挙動はどうしますか？（決定: 推奨案 A — 厳格アトミック検証とし、1 件でも不正があれば一切変更せず不正箇所詳細付きの構造化エラーを返す）
- [x] Q-004 [高] AI が生成結果を視覚確認して手直しするための「カメラ視点制御」および「3D ビューポートのスクリーンショット取得（PNG Data URL 等）」API を本仕様の対象範囲に含めますか？（決定: 推奨案 A — 本スコープに含める）
- [x] Q-005 [中] ボクセル一括編集の高レベル形状プリミティブ（`fillBox` / `fillHollowBox` / `clearBox` 等）および複数操作を 1 回の Undo にまとめるトランザクション（`batch`）機能を含めますか？（決定: 推奨案 A — 高レベル形状プリミティブと `batch` トランザクションの両方を含める）
- [x] Q-006 [中] 操作 API から非アクティブレイヤーや非表示レイヤーへ `layerId` を明示指定してボクセルを書き込むことを許可しますか？（決定: 推奨案 A — `layerId` 明示指定時は非アクティブ・非表示レイヤーにも書き込み可能とし、省略時はアクティブレイヤーを対象にする）
- [x] Q-007 [中] 未保存変更がある状態で操作 API から `createProject` や JSON インポートを呼んだ場合、確認ダイアログを出さず即時実行してよいですか？（決定: 推奨案 A — 自動化を止めないため確認ダイアログを出さず即時実行する）
- [x] Q-008 [低] プロジェクトの入出力 API（JSON エクスポート/インポート、GLB バイナリ取得、OPFS 保存/読込）はどこまで対象に含めますか？（決定: 案 C — JSON エクスポート/インポート、GLB バイナリ取得に加え、OPFS の一覧取得・保存・読込・削除 API もすべて対象に含める）

## 決定事項・変更履歴
- 初期要求メモをもとに `spec-r005` の構造化・ユースケース・要件・受け入れ条件・確認質問（`Q-001`〜`Q-008`）を作成し、Level 2（設計着手保留）と判定。
- 全質問について確定（`Q-001`: C、`Q-002`〜`Q-007`: 推奨案 A、`Q-008`: C）し、`window.cubeEdit` 公開・純粋 JSON 契約・テクスチャセキュリティ境界・厳格アトミック検証・カメラ/スクリーンショット API・高レベル形状プリミティブ/`batch`・JSON/GLB/OPFS 入出力 API を本文・`UC-001`〜`UC-006`・`FR-001`〜`FR-010`・`NFR-001`〜`NFR-005`・`AC-001`〜`AC-011` へ一貫反映。Level 3（設計着手可能）へ更新。
- 追加要件として AI 向け利用ガイド取得 API `window.cubeEdit.getGuide(topic?)`（`FR-011`, `AC-012`）を追記。既存の仕様完成度 Level 3（設計着手可能）を維持。

## 元要求
<details><summary>元要求</summary>

```markdown
# 操作APIの追加

## ゴール

AIから画面操作をしやすいように操作APIを生やしたい

## 目的

AIを使い、写真などの情報を元に、AIがこの操作APIを使い、マップをある程度自動生成してくれる仕組みを作りたい。
それにより、マップ作成の効率をあげたい。
以下のようなことを実現したい

- AIが提供された写真を元にポクセル化したマップを生成する
- ポクセル化する際、ある程度の分類（地面や壁、岩など）をアセットを分け、色分けしてくれる（テクスチャは自動的に作成しなくていい）
    - テクスチャの指示があったら張れるようにはしたい
      AIが検討してマップを生成しやすいようなAPIを生やす
```

</details>
