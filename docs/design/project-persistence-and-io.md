# project-persistence-and-io（プロジェクト管理・OPFS・JSON・GLB 入出力）

## Scope / Responsibility

- プロジェクトの初期化・新規作成・タイトル同期・未保存破棄確認。
- OPFS（Origin Private File System）によるローカル保存・一覧・ロード・削除および非対応環境フォールバック。
- プロジェクト JSON（`schemaVersion: 2`、`v1` 自動マイグレーション）の Export / Import。
- GLB（glTF 2.0 バイナリ）エクスポート。

## External Contract / Behavior

### プロジェクトライフサイクル
- 起動時は `16×16×16`・名称 `Untitled`（未保存 ID なし、`isDirty: false`）で開始し、ブラウザタイトルバーに `cubon - {projectName}` を同期表示する。
- 新規作成ダイアログはプロジェクト名（必須・最大 64 文字）と `X/Y/Z`（各 `1..64` の整数）を検証してプロジェクトを初期化し、履歴とグリッドをリセットする。
- `Home`（プロジェクト一覧ダイアログ）から別プロジェクトを開く・新規作成する・JSON インポートを行う際、`isDirty === true` であれば破棄確認ダイアログを表示する。

### OPFS 永続化
- OPFS 保存構造は `projects/<projectId>/project.json`、`projects/<projectId>/textures/<index>_<sanitizedName>`、`projects/<projectId>/thumbnail.png`（64×64 PNG、撮影不可時は省略）とする。`projectId` は `/^[a-zA-Z0-9_-]{1,128}$/` のみ許可する。
- 初回 `Save`（ID 未発行）時は名称入力ダイアログ（必須・最大 64 文字）を経て新規 ID で保存し、ID 保有時はダイアログなしで上書き保存する。保存後に未使用テクスチャバイナリを削除し `isDirty: false` とする。
- プロジェクト一覧は破損ディレクトリをスキップしつつ `updatedAt` 降順で返却する。編集中のプロジェクトを削除した場合は保存先から切り離し（`projectId: null`, `isDirty: true`）編集状態を維持する。
- OPFS 非対応環境では `Save` ボタンを無効化し一覧ダイアログに案内を表示する一方、新規作成および JSON / GLB 入出力は利用可能とする。

### JSON Export / Import
- JSON Export はテクスチャ Base64 埋め込み ON/OFF（初期値 ON）を選択でき、`schemaVersion: 2`（`projectName`, `maxSize`, `layers`, `assets`, `cubes`）を `<sanitizedName>.json` としてダウンロードする。埋め込み OFF 時はテクスチャを `{ fileName }` のみ出力する。
- JSON Import（および OPFS ロード）の共通検証では、プロトタイプ汚染キー（`__proto__`, `constructor`, `prototype`）拒否、`schemaVersion` `1`/`2` のみ許可、`maxSize` 各軸 `1..64` 整数、アセット一意性・属性検証、キューブ座標範囲内・参照整合性・同一レイヤー内座標重複禁止を検査する。`schemaVersion: 1` は単一レイヤー `layer-1`（`Layer 1`, `visible: true`）へ自動変換する。
- `dataBase64` を含まないテクスチャ定義は単色として復元し、未埋込ファイル名を警告トーストで通知する。UI 経由の JSON インポートでは、OPFS 利用可能なら新 ID を発行してサムネイル付きで自動保存し、OPFS 不可時はメモリ上のみロード（`isDirty: true` + 警告通知）する。検証途中で失敗した場合は生成済みテクスチャをロールバック解放する。

### GLB Export
- 表示中レイヤー（`visible: true`）の配置済みオブジェクトのみを対象とし、表示対象が 0 件の場合はエラーを返す。
- アセットごとに全表示レイヤーの配置座標を集約し、形状（`cube` / `prism`）・回転を適用した結合メッシュ + マテリアル（元の `opacity` 使用・非アクティブ透過なし、テクスチャは JPEG 以外 PNG エンコード）として `<sanitizedName>.glb`（`model/gltf-binary`）を出力する。
- 各メッシュ・ジオメトリ・マテリアルの `extras`（`userData`）に `{ assetId, assetName, keys }` を出力し、完了後に一時リソースを確実に解放する。

## Acceptance Criteria

- AC-01: 新規プロジェクトは名称必須・各軸 `1..64` 整数のみ受理し、作成時にタイトル・グリッド・履歴を初期化すること。
- AC-02: OPFS 保存によりプロジェクト・テクスチャ・64×64 サムネイルが永続化され、一覧から復元・削除でき、OPFS 非対応環境でも JSON / GLB 入出力が動作すること。
- AC-03: JSON Export / Import で `schemaVersion: 2` の往復保存（テクスチャ埋込 ON/OFF 含む）および `schemaVersion: 1` の自動マイグレーションが成功し、不正構造・範囲外・プロトタイプ汚染キーが拒否されること。
- AC-04: GLB Export が表示中レイヤーのみを元不透明度・形状・回転・`extras`（`assetId`, `assetName`, `keys`）付きで出力し、表示対象 0 件時はエラーとなること。

## Decisions

- 2026-12-23: サーバーレス方針に従いローカル永続化には OPFS を採用し、非対応ブラウザでも作業成果を持ち出せるよう JSON / GLB 入出力を独立して利用可能とする。
- 2026-12-23: ブラウザタイトルバーは現行挙動に合わせて `cubon - {projectName}` を維持する（パッケージ名 `cubon-edit`・UI ヘッダ表記 `cube-edit` との表記統一が必要になった場合は別途 spec で変更する）。
- 2026-12-23: UI 経由の JSON インポートは作業喪失防止のため OPFS 利用可能時に自動保存するが、`window.cubeEdit.io.importJson()` は自動化パイプラインの副作用制御のためメモリロードのみとする。
