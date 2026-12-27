---
feature: operation-api
source_design: docs/design/operation-api.md, docs/design/workspace-and-viewport.md
---

| ID | Type | Priority | Precondition / Input | Action / Request | Expected |
| --- | --- | --- | --- | --- | --- |
| QA-01 | API | P0 | アプリ起動直後（マウント完了） | `window.cubeEdit.getCapabilities()` を呼び出す | `ok: true`、`apiVersion: "1.1.0"`、`cubes` 名前空間に `drawLine` / `copyBox` が含まれる |
| QA-02 | API | P0 | アプリ起動直後 | `getGuide('assets')` と `getGuide('viewport')` を呼び出す | `assets` ガイドに `prism` `(0,0,0)` の各面法線と代表回転早見表、`viewport` ガイドに全 6 カメラプリセットの視点・注視方向が含まれる |
| QA-03 | API | P0 | 任意プロジェクト表示中 | `project.create({ size: { x: 12, y: 8, z: 12 }, name: "Empty", includeDefaultAsset: false, dimInactiveLayers: false })` | 確認ダイアログなしで初期化され、`assets.list()` が 0 件、`selectedAssetId: null`、`dimInactiveLayers: false` となる |
| QA-04 | API | P1 | 任意プロジェクト表示中 | `project.create({ size: { x: 8, y: 8, z: 8 }, name: "Default" })`（新オプション省略）および `includeDefaultAsset: "no"`（不正型） | 省略時は従来通り初期アセット 1 件・`dimInactiveLayers: true` で初期化；不正型は `ok: false` / `INVALID_ARGUMENT` で現在状態を変更しない |
| QA-05 | API | P0 | テクスチャなし・またはテクスチャ付きアセット A が存在 | `assets.duplicate(A.id, { name: "Roof N", shape: "prism", rotation: { x: 0, y: 180, z: 0 }, color: "#b85c38" })` を実行し、`history.undo()` する | 元アセット直下に指定属性のみ上書きされた新アセットが複製され（テクスチャ参照も継承）、1 回の `undo()` で削除され元状態に戻る |
| QA-06 | API | P1 | アセット A が存在 | `assets.duplicate(A.id)`（第 2 引数省略）および `assets.duplicate(A.id, { color: "invalid" })` / プロトタイプ汚染キー `{ ["__proto__"]: {} }` | 省略時は `<元名> Copy` で従来通り複製；不正値・汚染キーは `ok: false` / `INVALID_ARGUMENT` を返しアセット数・状態が不変 |
| QA-07 | API | P0 | 16×16×16 プロジェクト・アセット A 作成済み | `cubes.drawLine({ from: { x: 1, y: 1, z: 1 }, to: { x: 5, y: 3, z: 4 }, assetId: A.id })` を実行し `history.undo()` する | 始点 `(1,1,1)` と終点 `(5,3,4)` を両端に含む 3D 直線上に決定的に配置され、1 回の `undo()` で全撤去される |
| QA-08 | API | P1 | 16×16×16 プロジェクト・アセット A 作成済み | `cubes.drawLine` に同一座標（`from === to`）、範囲外座標（`x: 16`）、不明 `assetId`、不明 `layerId` を渡す | 同一座標は 1 セル配置；範囲外は `OUT_OF_BOUNDS`、不明アセットは `ASSET_NOT_FOUND`、不明レイヤーは `LAYER_NOT_FOUND` を返し状態を変更しない |
| QA-09 | API | P0 | 16×16×16、レイヤー L1 に `min(1,1,1)..max(3,2,3)` へ部分配置済み、コピー先に別キューブ配置済み | `cubes.copyBox({ sourceLayerId: L1, targetLayerId: L1, min: { x: 1, y: 1, z: 1 }, max: { x: 3, y: 2, z: 3 }, offset: { x: 1, y: 0, z: 0 } })`（重複領域・既定 `skipEmpty: true`） | 元領域スナップショット基準でズレなく複製され、元領域内の空セル位置にあるコピー先既存キューブは消去されず、1 回の `undo()` で完全復元される |
| QA-10 | API | P0 | レイヤー L1（元）・L2（先）が存在、L2 コピー先に既存キューブあり | `cubes.copyBox({ sourceLayerId: L1, targetLayerId: L2, min, max, offset, skipEmpty: false })` | L1 の矩形領域が L2 のオフセット先へ複製され、L1 内の空セル位置に対応する L2 の既存キューブがクリアされる |
| QA-11 | API | P1 | 16×16×16 プロジェクト | `cubes.copyBox` でコピー先が範囲外にはみ出す `offset`、`min > max`、不明レイヤー ID を渡す | 範囲外は `OUT_OF_BOUNDS`、`min > max` は `INVALID_ARGUMENT`、不明レイヤーは `LAYER_NOT_FOUND` を返し一切状態を変更しない |
| QA-12 | API | P0 | 新規プロジェクト | `history.batch()` 内で `assets.duplicate(id, patch)`・`cubes.drawLine`・`cubes.copyBox` を連続実行する正常系と、途中で `OUT_OF_BOUNDS` を起こす異常系 | 正常系は 1 回の `undo()` で全操作が取り消される；異常系は開始前状態へ完全ロールバックされる |
| QA-13 | UI/API | P0 | 3D ビューポートマウント済み、半透明アセットを配置済み | `await viewport.captureScreenshot({ width: 512, height: 512, background: "#ffffff", showAxes: true })` と `background: "transparent"` を実行 | 白背景＋原点 `(0,0,0)` の RGB 3D 軸ライン入り PNG、および背景アルファ透過 PNG の Data URL がそれぞれ返却され、撮影後に通常ビューポート背景・軸表示が元の状態へ戻る |
| QA-14 | API | P1 | 3D ビューポートマウント済み／未マウント環境 | `viewport.captureScreenshot({ background: "red" })` / `{ showAxes: "yes" }` を実行、およびビューポート未マウント時に実行 | 不正 `background` / `showAxes` は `INVALID_ARGUMENT`、未マウント時は `VIEWPORT_UNAVAILABLE` を返す |
| QA-15 | API | P0 | 既存 `v1.0.0` セキュリティ・非同期境界回帰確認 | `assets.setTexture(id, "https://example.com/a.png")` および `history.batch()` 内の `project.create()` / `viewport.captureScreenshot()` 呼び出し | 外部 URL および `batch` 内禁止操作がいずれも `INVALID_ARGUMENT` で安全に拒否される |
