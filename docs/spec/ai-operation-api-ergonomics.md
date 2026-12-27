# AI 操作向け `window.cubeEdit` API エルゴノミクス改善

- target_design: docs/design/operation-api.md, docs/design/overview.md, docs/design/workspace-and-viewport.md
- target_qa: docs/qa/operation-api.md

## Goal / Why

AI エージェントがブラウザ上の `window.cubeEdit` API（現行 `v1.0.0`）を用いて 3D ボクセルシーンを生成・検証する際、以下が試行錯誤や手戻りの原因になっている。

1. `getGuide()` に `prism` の初期向き（面法線）やカメラプリセットの視点方向が書かれておらず、ソースコード確認や実測が必要になる。
2. 回転がアセット単位のため、同材質で向き違いの `prism` を複数作る際に `duplicate` + `update` や重複 `create` が冗長になる。
3. `project.create()` 直後に未使用の初期アセット（`asset-1`）と非アクティブ層透過（`dimInactiveLayers: true`）が残り、毎回手動リセットが必要になる。
4. `viewport.captureScreenshot()` で背景色や座標軸を切り替えられず、半透明アセットの視認や軸方向のズレ確認に手間がかかる。
5. 斜め線（屋根の棟・羽根・手すり等）や繰り返し構造（窓・柱・部屋ユニット等）を配置する際、毎回座標配列を手組みする必要がある。

既存の `v1.0.0` 契約との後方互換を維持しつつ、AI がソースコードを読まずに 1 回で正確に造形・自己検証できる API（`v1.1.0`）へ改善する。

## Scope

- [Must] `getGuide('assets')` に `prism` 基準状態 `(0, 0, 0)` の各面法線（底 `-Y`・上 `+Y`・背 `-Z`・左 `-X`・斜辺 `(+X,+Z)`）と、代表的な向き（4 方向スロープ・屋根・角面取り）の回転早見表を追加する。
- [Must] `getGuide('viewport')` に全 6 カメラプリセット（`isometric`, `top`, `front`, `back`, `left`, `right`）の視点方向・注視方向を明記する。
- [Must] `assets.duplicate(assetId, patch?)` に任意の第 2 引数 `patch`（`name`, `color`, `opacity`, `shape`, `rotation`, `keys`）を追加し、複製と属性変更を単一操作で行えるようにする。
- [Must] `project.create()` に任意オプション `includeDefaultAsset?: boolean`（既定 `true`）および `dimInactiveLayers?: boolean`（既定 `true`）を追加する（アセット 0 件状態は既存仕様 `docs/design/assets-and-textures.md` に準拠して `selectedAssetId: null` を許容する）。
- [Must] `viewport.captureScreenshot()` に任意オプション `background?: '#rrggbb' | 'transparent'`（省略時は現行ビューポート背景）および `showAxes?: boolean`（既定 `false`、ワールド原点 `(0, 0, 0)` に X=赤 / Y=緑 / Z=青 の 3D 軸ラインを描画）を追加する。
- [Must] `cubes.drawLine` を追加し、始点〜終点（両端含む整数座標）を結ぶ 3D 直線上に指定アセットを決定的に配置できるようにする。
- [Must] `cubes.copyBox` を追加し、指定矩形領域内の配置キューブをオフセット先（同一レイヤーまたは別レイヤー）へ複製できるようにする（重複領域でも元スナップショット基準で決定的にコピーする）。
- [Must] 後方互換な機能追加として `apiVersion` を `1.1.0` へ更新し、`getCapabilities()` および `getGuide()` に全追加メソッド・オプションを反映する。

## Out of Scope

- `window.cubeEdit` の既存引数・戻り値・エラーコードに対する破壊的変更。
- 浮遊ブロック検出などの自己診断ユーティリティ API（別チケットとして将来検討）。
- セル（キューブ）単位の個別回転導入や、永続化スキーマ（`schemaVersion`）の変更。
- エディタ UI 側のアセット一覧グルーピング／折りたたみ機能（別チケット対象）。
- 外部 URL テクスチャ読み込みなどセキュリティ境界の緩和。

## Acceptance Criteria

- [ ] `getGuide('assets')` の出力に `prism` の `(0, 0, 0)` 基準面法線および代表向きの回転早見表が含まれ、`getGuide('viewport')` の出力に全 6 カメラプリセットの視点方向が含まれること。
- [ ] `assets.duplicate(assetId, patch)` で `patch` を指定した場合、元アセットのプロパティ（テクスチャ参照含む）を引き継ぎつつ指定フィールドのみ上書きした新アセットが単一 Undo ステップで作成され、`history.batch()` 内でも正常に動作・ロールバックすること。
- [ ] `assets.duplicate(assetId, patch)` で `patch` を省略した場合は既存と同一の動作となり、不正な `rotation` / `color` / `keys` やプロトタイプ汚染キーを渡した場合は状態を変更せず `INVALID_ARGUMENT` を返すこと。
- [ ] `project.create({ size, name, includeDefaultAsset: false, dimInactiveLayers: false })` で初期アセット 0 件（`selectedAssetId: null`）・非アクティブ層透過 OFF の状態で初期化され、オプション省略時は従来通り初期アセットあり・透過 ON となること。オプションに真偽値以外を渡した場合は `INVALID_ARGUMENT` を返すこと。
- [ ] `viewport.captureScreenshot({ background, showAxes })` で有効な 6 桁 HEX または `'transparent'` の背景、および `showAxes: true` 時の原点 RGB 3D 軸ラインが反映された PNG Data URL を返すこと。不正な `background` 値は `INVALID_ARGUMENT`、ビューポート未マウント時は `VIEWPORT_UNAVAILABLE` を返すこと。
- [ ] `cubes.drawLine` で始点〜終点（同一座標の 1 点境界含む）へ決定的に直線配置され、単一 Undo ステップおよび `history.batch()` 内で正常動作すること。範囲外座標は `OUT_OF_BOUNDS`、不明アセットは `ASSET_NOT_FOUND`、不明レイヤーは `LAYER_NOT_FOUND`、不正引数は `INVALID_ARGUMENT` を返し一切状態を変更しないこと。
- [ ] `cubes.copyBox` で同一レイヤー・別レイヤー間・元領域と重複するコピー先でも元スナップショット基準で決定的に複製され、単一 Undo ステップおよび `history.batch()` 内で正常動作すること。コピー元・コピー先いずれかの範囲外は `OUT_OF_BOUNDS`、不明レイヤーは `LAYER_NOT_FOUND`、`min > max` 等の不正引数は `INVALID_ARGUMENT` を返し一切状態を変更しないこと。
- [ ] `getCapabilities()` が `apiVersion: "1.1.0"` と `cubes.drawLine` / `cubes.copyBox` を含む最新メソッド一覧を返し、`getGuide('cubes')` 等にも記載されていること。

## Open Questions

- [x] [High] `[Could]` 項目（`cubes.drawLine` / `cubes.copyBox` / 浮遊ブロック診断 API）を今回のリリーススコープに含めるか → 決定: `cubes.drawLine` / `cubes.copyBox` までを `[Must]` に含め、浮遊ブロック診断 API は Out of Scope とする。
- [x] [Medium] `project.create({ includeDefaultAsset: false })` の空アセット扱い → 確認済み: 既存設計（`docs/design/assets-and-textures.md`）でアセット 0 件状態を許容済みのため、`selectedAssetId: null` で初期化する。
- [x] [Medium] `apiVersion` のバージョニング方針 → 決定: 後方互換な機能追加として `1.1.0` へマイナー更新する。
- [x] [Low] `captureScreenshot({ showAxes: true })` の軸描画方式 → 決定: ワールド原点 `(0, 0, 0)` に RGB 3D 軸ライン（X=赤, Y=緑, Z=青）を描画する。
- [x] [Low] `cubes.copyBox` でコピー元内の空セルをコピー先へ反映するか → 決定: 既定 `skipEmpty: true`（非空セルのみ複製）とし、`skipEmpty: false` 指定時のみ空セルで上書きクリアする。
