# operation-api（外部操作 API `window.cubeEdit`）

## Scope / Responsibility

- AI エージェントおよび自動化スクリプトからエディタ機能をダイアログなしで安全・決定的に操作するためのグローバル JavaScript API（`window.cubeEdit`, `v1.1.0`）の契約。
- 厳格な入力検証、構造化エラー応答、同期バッチトランザクション、自己記述ガイドの提供。

## External Contract / Behavior

### 公開ライフサイクル・応答形式・自己記述
- アプリマウント中に `window.cubeEdit` を公開し、アンマウント時に解除する。
- 全メソッドは `{ ok: true, data }` または `{ ok: false, error: { code, message, details? } }` を返し、想定内エラーで例外を送出しない。エラーコードは 12 種（`INVALID_ARGUMENT`, `OUT_OF_BOUNDS`, `ASSET_NOT_FOUND`, `LAYER_NOT_FOUND`, `LAST_LAYER_DELETE_FORBIDDEN`, `TEXTURE_INVALID`, `VIEWPORT_UNAVAILABLE`, `OPFS_UNAVAILABLE`, `PROJECT_NOT_FOUND`, `INVALID_PROJECT_JSON`, `EXPORT_FAILED`, `INTERNAL_ERROR`）。
- `getCapabilities()` で API バージョン（`1.1.0`）・全名前空間とメソッド一覧・ドメイン制約値・OPFS 利用可否を取得でき、`getGuide(topic?)` で 12 トピック（`overview`, `quickstart`, `project`, `assets`, `textures`, `layers`, `cubes`, `history`, `viewport`, `io`, `opfs`, `errors`）の Markdown ガイドとコード例を取得できる。
  - `getGuide('assets')` には `prism` 基準状態 `(0, 0, 0)` の各面法線（底 `-Y`・上 `+Y`・背 `-Z`・左 `-X`・斜辺 `(+X,+Z)`）と代表的な向き（4 方向スロープ・屋根・角面取り）の回転早見表を含める。
  - `getGuide('viewport')` には全 6 カメラプリセット（`isometric`, `front`, `back`, `left`, `right`, `top`）の視点方向・注視方向を含める。

### 名前空間別コントラクト
- **`project`:** `getInfo`（集計情報含む状態取得）、`create`（確認ダイアログなしで即時初期化・グリッドリセット。任意オプション `includeDefaultAsset?: boolean` 既定 `true`・`dimInactiveLayers?: boolean` 既定 `true` を受け付け、`includeDefaultAsset: false` 時はアセット 0 件・`selectedAssetId: null` で初期化。真偽値以外は `INVALID_ARGUMENT`）。
- **`assets`:** `list`, `get`, `create`, `update`, `duplicate`（任意の第 2 引数 `patch` で `name` / `color` / `opacity` / `shape` / `rotation` / `keys` を指定でき、複製と属性上書きを単一 Undo ステップで実行。省略時は従来通り元アセット直下へ連番複製、不正値時は状態不変で `INVALID_ARGUMENT`）, `delete`, `select`, `setTexture`（非同期・画像設定または `null` でクリア）。
- **`layers`:** `list`, `create`, `rename`, `setVisibility`, `reorder`（`direction` または `index`）、`delete`（最後の 1 件は `LAST_LAYER_DELETE_FORBIDDEN`）、`setActive`, `setDimInactive`。
- **`cubes`:** `get`（`layerId | 'all'`・`bounds`・`assetId` フィルタ）、`set`（厳格アトミック事前検証・同一座標は後勝ち）、`remove`、`fillBox`、`fillHollowBox`（既定 `includeFloor: true`, `includeCeiling: false`）、`drawLine`（始点 `from`〜終点 `to` の両端含む整数座標を 3D 直線で決定的に結び配置。1 点境界対応・単一 Undo。範囲外は `OUT_OF_BOUNDS`、不明アセットは `ASSET_NOT_FOUND`、不明レイヤーは `LAYER_NOT_FOUND`、不正引数は `INVALID_ARGUMENT` で状態不変）、`copyBox`（矩形範囲 `min`〜`max` を `offset` 先の同一または別レイヤー `targetLayerId` へ元スナップショット基準で決定的に複製。重複領域対応・単一 Undo・`skipEmpty?: boolean` 既定 `true` で非空セルのみ複製し `false` で空セルによる上書きクリア。元・先いずれかの範囲外は `OUT_OF_BOUNDS`、不明レイヤーは `LAYER_NOT_FOUND`、`min > max` 等の不正引数は `INVALID_ARGUMENT` で状態不変）、`clearBox`、`clearLayer`。`layerId` 明示時は非アクティブ・非表示レイヤーへの書き込みも許可する。
- **`history`:** `undo`, `redo`, `batch(fn, { label? })`。`batch` 内の同期編集は単一 Undo 単位へ集約し、途中でいずれかの API が `ok: false` を返すか例外発生時は開始前状態へ完全ロールバックする。`batch` 内のネスト呼び出し・`project.create`・`history.undo/redo`・全非同期 API は `INVALID_ARGUMENT` で拒否する。
- **`viewport`:** `getCamera`, `setCamera`, `setCameraPreset`, `captureScreenshot`（`64..2048` 整数、既定 `512`、`includeGrid` 既定 `false`、任意オプション `background?: '#rrggbb' | 'transparent'` 省略時は現行ビューポート背景、`showAxes?: boolean` 既定 `false` でワールド原点 `(0, 0, 0)` に X=赤 / Y=緑 / Z=青 の 3D 軸ラインを描画。不正な `background` 値は `INVALID_ARGUMENT`）。ビューポート未マウント時は `VIEWPORT_UNAVAILABLE`。
- **`io`:** `exportJson`（`includeTextures` 既定 `true`）、`importJson`（文字列またはオブジェクト、確認なし・メモリ上のみロード、`markDirty: false`）、`exportGlb`（`uint8array` / `base64`、空マップは `EXPORT_FAILED`）。
- **`opfs`:** `isAvailable`, `listProjects`, `saveProject`, `loadProject`（確認なし即時ロード）, `deleteProject`。`listProjects` / `saveProject` で生成したサムネイル ObjectURL は即時解放しリークを防ぐ。

### セキュリティ・入力検証境界
- 全 API 入力でプロトタイプ汚染キー（`__proto__`, `constructor`, `prototype`）を再帰検査して拒否する。
- `assets.setTexture` は pure Base64・`data:image/(png|jpeg|webp);base64,...`・`Uint8Array`・`Blob` のみ許可し、外部 URL スキーム（`http:`, `https:`, `file:`, `blob:` 等）を `INVALID_ARGUMENT` で拒否する。
- `color` は先頭 `#` 付きの 6 桁 HEX を必須とし、`keys` は 128 文字超過をエラー拒否、`opfs` の `projectId` は `/^[a-zA-Z0-9_-]{1,128}$/` を強制する。

## Acceptance Criteria

- AC-01: マウント中に `window.cubeEdit` が利用可能で、`getCapabilities()` / `getGuide()` で最新仕様を取得でき、全メソッドが例外ではなく `ApiResult` 形式で応答すること。
- AC-02: `cubes.set` / `cubes.remove` は 1 件でも範囲外または不明アセットがあれば一切状態を変更せずエラーを返すこと。
- AC-03: `history.batch()` は成功時に単一 Undo 単位へ集約し、途中で失敗または例外発生時は開始前状態へ完全ロールバックすること。
- AC-04: 外部 URL テクスチャ、プロトタイプ汚染キー、不正 `projectId` が安全に拒否されること。
- AC-05: `viewport` / `io` / `opfs` が確認ダイアログなしで動作し、非対応・未マウント環境で適切な構造化エラーコードを返すこと。
- AC-06: `getGuide('assets')` / `getGuide('viewport')` / `getCapabilities()` が `v1.1.0` の最新仕様（`prism` 面法線・回転早見表・全 6 カメラプリセット方向・`cubes.drawLine` / `cubes.copyBox` 含む一覧）を返すこと。
- AC-07: `assets.duplicate(assetId, patch)` が `patch` 指定時に単一 Undo ステップ（`history.batch()` 対応）で複製＋属性適用し、省略時は既存挙動を維持し、不正値やプロトタイプ汚染キー時は状態を変更せず `INVALID_ARGUMENT` を返すこと。
- AC-08: `project.create()` の `includeDefaultAsset` / `dimInactiveLayers` オプションが既定値互換と指定時挙動（アセット 0 件・`selectedAssetId: null` / 透過 OFF）を満たし、不正型を `INVALID_ARGUMENT` で拒否すること。
- AC-09: `cubes.drawLine` / `cubes.copyBox` が正常系（1 点境界・別レイヤー・重複領域・`skipEmpty` 切替含む）で単一 Undo かつ `history.batch()` 対応で決定的に動作し、異常系（範囲外・不明アセット／レイヤー・不正引数）で状態を変更せず規定エラーコードを返すこと。
- AC-10: `viewport.captureScreenshot()` が `background`（6 桁 HEX / `'transparent'`）と `showAxes: true`（原点 RGB 3D 軸ライン）を反映した PNG Data URL を返し、不正 `background` 値は `INVALID_ARGUMENT`、未マウント時は `VIEWPORT_UNAVAILABLE` を返すこと。

## Decisions

- 2026-12-23: `window.cubeEdit`（`v1.0.0` 基準、現行 `v1.1.0`）を正式な公開契約（SSOT）として維持し、破壊的変更時はバージョン・互換性方針を明示する。
- 2026-12-23: AI エージェント／自動化での非対話実行を成立させるため、`project.create` / `io.importJson` / `opfs.loadProject` は確認ダイアログなしで即時実行する（確認ダイアログは UI 操作経路の責務とする）。
- 2026-12-23: SSRF や外部リソース依存を排除するため、`assets.setTexture` では外部 URL からの取得を禁止しインラインバイナリ／Base64 のみ受け付ける。
- 2026-12-27: AI 生成・検証時の手戻り削減を目的とした後方互換拡張を `v1.1.0` として定義した。浮遊ブロック診断 API およびセル単位回転（`schemaVersion` 変更を伴う拡張）は契約肥大・破壊的変更を避けるため対象外とした。
- 2026-12-27: `cubes.copyBox` は建築パーツの重ね配置での誤消去を防ぐため既定 `skipEmpty: true`（非空セルのみ複製）とし、空セルも含めた置換が必要な場合のみ `skipEmpty: false` を明示する契約とした。
