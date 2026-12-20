# 3Dグリッド制御・描画ツール・Undo/Redo QA シナリオ

## SC-TOOL-001: 3Dグリッド面切替および `j` / `k` キー・ボタンによるスライス層移動
- Requirement: `FR-004`, `FR-005`, `FR-006`, `R003:FR-007`, `AC-005`〜`AC-007`
- Purpose: `XZ`/`XY`/`YZ` 面切替、法線軸方向の1unit移動（`Slice` 表記）、境界クランプ、および入力フォーカス中のショートカット抑止を確認する
- Level: Unit / E2E
- Priority: High
- Technique: 状態遷移テスト・境界値分析

### TC-TOOL-001: `XZ` / `XY` / `YZ` 面切替と立体3Dグリッド表示
- Design status: Needs clarification（立体1unit厚みグリッド表示の初回仕様補記について `QA-Q002` 参照）
- Angle: Positive
- Preconditions:
  - サイズ `16 × 10 × 8` のプロジェクトが開かれていること。
- Test data:
  - 平面切替順: `XZ (Y)` → `XY (Z)` → `YZ (X)`
- Steps:
  1. 初期状態が `XZ (Y)` 面・`Slice: 0 / 9` であることを確認する。
  2. ヘッダの `XY (Z)` ボタンをクリックする。
  3. ヘッダの `YZ (X)` ボタンをクリックする。
- Expected results:
  1. `XZ (Y)` では底面・上面の格子および垂直エッジからなる1unit厚みの立体グリッド層が `Y=0..1` に表示され、最大スライスが `9`（`maxY-1`）となる。
  2. `XY (Z)` へ切り替えると `Z` 軸法線面へ切り替わり、最大スライスが `7`（`maxZ-1`）となる。
  3. `YZ (X)` へ切り替えると `X` 軸法線面へ切り替わり、最大スライスが `15`（`maxX-1`）となる。

### TC-TOOL-002: `j` / `k` キーおよび `-`/`+` ボタンによる法線軸移動と境界クランプ
- Design status: Confirmed
- Angle: Positive / Boundary
- Preconditions:
  - サイズ `4 × 3 × 2` のプロジェクトが開かれ、入力フォームにフォーカスがないこと。
- Test data:
  - `XZ` 面（Y: `0..2`）、`XY` 面（Z: `0..1`）、`YZ` 面（X: `0..3`）
- Steps:
  1. `XZ` 面（`Slice: 0`）で `k` キーを押下する。
  2. `j` キーを3回押下する（`0→1→2→2`）。
  3. `k` キーを1回押下する（`2→1`）。
  4. `XY` 面へ切り替えて `j` を2回押下し、`Slice: 1 / 1` で止まることを確認する。
  5. `YZ` 面へ切り替えてヘッダの `+`（`Increase Slice`） / `-`（`Decrease Slice`）ボタンでも同様に `0..3` の範囲内で移動・クランプされることを確認する。
- Expected results:
  1. 下限 `0` で `k` を押しても負数にならず `0` にとどまる（`-` ボタンも無効化される）。
  2. 上限 `maxSize[axis] - 1` で `j` を押しても境界外へ移動せず上限にとどまる（`+` ボタンも無効化される）。
  3. 3Dグリッド表示位置と配置されるキューブの法線軸座標が常に `Slice` 表示値と一致する。

### TC-TOOL-003: テキスト・数値・セレクト入力フォーカス中の `j` / `k` および Undo/Redo ショートカット抑止
- Design status: Confirmed
- Angle: Negative
- Preconditions:
  - プロジェクトが開かれ、`Slice: 0` にあり、直前に1操作（Undo可能）を行っていること。
- Test data:
  - 対象入力欄: 右側プロパティの `Name`, `Shape`, `Rotation (X/Y/Z)`, `Color Hex`, `key0`〜`key5`, `Layers` タブのレイヤー名入力欄, および `New Project` / `Save Project` ダイアログ入力欄
- Steps:
  1. 各入力欄にフォーカスを当て、`j`・`k` 文字を押下する。
  2. 続けて `Ctrl+Z` / `Cmd+Z` を押下する。
- Expected results:
  1. テキスト入力欄では `j` / `k` が文字として入力され、3Dグリッドの `Slice` は変化しない（`select` フォーカス中も `Slice` が移動しない）。
  2. エディタ本体の Undo が誤発火しない。

---

## SC-TOOL-002: Brush ツールによる配置・連続ドラッグ・上書き配置
- Requirement: `FR-004`, `FR-010`, `FR-011`, `AC-005`, `AC-011`, `AC-012`
- Purpose: 単発配置、ドラッグ補間による連続配置、既存キューブの上書き置換、およびグリッド外・アセット未選択時の保護を確認する
- Level: Unit / E2E
- Priority: High
- Technique: 同値分割・境界値分析・ユースケーステスト

### TC-TOOL-004: Brush 単発配置と整数グリッドスナップ制約
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - `Brush` ツールとアセットAが選択されていること。
- Test data:
  - グリッドセル `(0, 0, 0)`、`(5, 0, 5)`、およびグリッド外周の空白領域
- Steps:
  1. セル `(0, 0, 0)` と `(5, 0, 5)` を左クリックする。
  2. プロジェクト境界外の空白領域を左クリックする。
- Expected results:
  1. `(0, 0, 0)` および `(5, 0, 5)` に1辺 `1unit` のアセットAキューブがグリッド枠へ正確にスナップして配置される。
  2. グリッド外クリックではキューブが配置されない。

### TC-TOOL-005: Brush 左ドラッグによる連続配置と1ストローク1Undo化
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - `Brush` ツールとアセットAが選択されていること。
- Test data:
  - 同一グリッド平面上の直線・斜めドラッグ経路（例: `(1, 0, 1)` → `(10, 0, 6)`）
- Steps:
  1. `(1, 0, 1)` で左ボタンを押下したまま素早く `(10, 0, 6)` までドラッグし、ボタンを離す。
  2. `Undo`（`Ctrl+Z` / `Cmd+Z`）を1回実行する。
- Expected results:
  1. ドラッグ経路上のセルが抜け落ちずに連続配置される。
  2. 1回の `Undo` でドラッグ配置した全キューブが一括で取り消される。

### TC-TOOL-006: 既存キューブ上への別アセット上書き配置
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - `(2, 0, 2)` にアセットAのキューブが配置されており、現在アセットBと `Brush` が選択されていること。
- Test data:
  - 対象座標 `(2, 0, 2)`
- Steps:
  1. `(2, 0, 2)` を左クリックする。
  2. `Undo` を1回実行する。
- Expected results:
  1. `(2, 0, 2)` のアセットAが削除されアセットBのキューブ1個のみに置き換わる（重複配置されない）。
  2. `Undo` で元のアセットAに戻る。

### TC-TOOL-007: アセット未選択状態での Brush / Bucket 無効化
- Design status: Confirmed
- Angle: Negative / Boundary
- Preconditions:
  - 全アセットを削除し、`selectedAssetId === null` の状態であること。
- Test data:
  - グリッドセル `(3, 0, 3)`
- Steps:
  1. `Brush` および `Bucket` を選択し、`(3, 0, 3)` をクリックする。
- Expected results:
  1. エラーやクラッシュは発生せず、キューブは配置されない。

---

## SC-TOOL-003: Bucket ツールによる2D平面4近傍塗りつぶし
- Requirement: `FR-012`, `AC-013`
- Purpose: 同一平面内4近傍 BFS 塗りつぶしの正常動作、斜め非連結境界、および既存キューブ起点無効を確認する
- Level: Unit / E2E
- Priority: High
- Technique: 同値分割・境界値分析

### TC-TOOL-008: 空きセル起点の4近傍塗りつぶしと他キューブ境界停止
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - `XZ` 面 `Slice: 0` にアセットAで閉じた矩形枠（例: `x=2..6, z=2..6` の外周）を配置し、内側（`x=3..5, z=3..5`）が空であること。アセットBと `Bucket` を選択。
- Test data:
  - 起点セル `(4, 0, 4)`
- Steps:
  1. 内側の空きセル `(4, 0, 4)` を左クリックする。
  2. `j` キーで `Slice: 1` を確認する。
  3. `Undo` を1回実行する。
- Expected results:
  1. `Slice: 0` の内側9セル（`x=3..5, z=3..5`）のみがアセットBで一括塗りつぶされ、枠外や `Slice: 1` には波及しない。
  2. 1回の `Undo` で9セルすべてが一括削除される。

### TC-TOOL-009: 既存キューブ上クリックおよび斜め隙間に対する Bucket 境界動作
- Design status: Confirmed
- Angle: Negative / Boundary
- Preconditions:
  - `(2, 0, 2)` に既存キューブがあり、`(3, 0, 3)` と `(4, 0, 4)` のみに斜め配置のキューブが存在する状態。`Bucket` を選択。
- Test data:
  - 起点1: 既存キューブ `(2, 0, 2)` / 起点2: 4近傍で斜め接点のみの空き領域
- Steps:
  1. 既存キューブがある `(2, 0, 2)` を `Bucket` で左クリックする。
  2. 4近傍（上下左右）でのみ連結する空き領域を `Bucket` で左クリックする。
- Expected results:
  1. 既存キューブ上のクリックでは何も変更されず、Undo 履歴も積まれない。
  2. 斜め（8近傍）でしか繋がっていない別区画へは塗りつぶしが漏れ出さない。

---

## SC-TOOL-004: Eraser ツールおよび Pick ツール
- Requirement: `FR-008`, `FR-013`, `AC-009`, `AC-014`
- Purpose: 消しゴムの単発・連続削除と現在グリッド層限定制約、および Pick によるアセット選択＋Brush 自動切替を確認する
- Level: Unit / E2E
- Priority: High
- Technique: ユースケーステスト・エラー推測

### TC-TOOL-010: Eraser による現在グリッドスライス層限定削除と他スライス層キューブ保護
- Design status: Needs clarification（現在グリッド層限定削除の初回仕様補記について `QA-Q002` 参照）
- Angle: Positive / Negative
- Preconditions:
  - `XZ` 面で `Slice: 0` に `(3, 0, 3)`, `(4, 0, 3)`、`Slice: 1` に `(3, 1, 3)` のキューブが配置されていること。現在 `Slice: 0`、`Eraser` ツールを選択。
- Test data:
  - `Slice: 0` の `(3, 0, 3)`・`(4, 0, 3)`、`Slice: 1` の `(3, 1, 3)`
- Steps:
  1. `Slice: 1` のキューブ `(3, 1, 3)` にマウスカーソルを合わせて左クリックする。
  2. `Slice: 0` の `(3, 0, 3)` から `(4, 0, 3)` へ左ドラッグしてボタンを離す。
  3. 同一スクリーン座標で動かさずドラッグした場合に背後のキューブまで貫通削除されないことを確認する。
- Expected results:
  1. `Slice: 1` の `(3, 1, 3)` は赤ホバー表示されずクリックしても削除されない。
  2. `Slice: 0` の `(3, 0, 3)` と `(4, 0, 3)` のみが連続削除され、1回の `Undo` で両方復元される。

### TC-TOOL-011: Pick による配置済みキューブ選択と Brush 自動切替
- Design status: Needs clarification（Pick 後の Brush 自動切替の初回仕様補記について `QA-Q002` 参照）
- Angle: Positive
- Preconditions:
  - アセットA・アセットBが存在し、マップ上にアセットAのキューブが配置されていること。現在アセットBと `Pick` ツールを選択。
- Test data:
  - マップ上のアセットAキューブ、および空白領域
- Steps:
  1. 空白領域を `Pick` で左クリックする。
  2. アセットAの配置済みキューブを `Pick` で左クリックする。
- Expected results:
  1. 空白領域クリック時は選択アセット（B）および `Pick` ツールが維持される。
  2. アセットAキューブクリック時は、左側アセット一覧・右側プロパティエリアがアセットAへ切り替わり、アクティブツールが自動的に `Brush` へ切り替わる。

---

## SC-TOOL-005: Undo / Redo 操作履歴と上限管理
- Requirement: `FR-015`, `AC-016`
- Purpose: Undo / Redo のショートカット・ボタン操作、Redo クリア、および履歴上限 50 件の動作を確認する
- Level: Unit / E2E
- Priority: High
- Technique: 状態遷移テスト・境界値分析

### TC-TOOL-012: Undo / Redo 基本操作と新規操作による Redo スタッククリア
- Design status: Confirmed
- Angle: Positive / State transition
- Preconditions:
  - 初期プロジェクトが開かれていること。
- Test data:
  - 操作1: `(0,0,0)` 配置 / 操作2: `(1,0,0)` 配置 / 操作3: `(2,0,0)` 配置
- Steps:
  1. 操作1・操作2を順に実行する。
  2. `Ctrl+Z` / `Cmd+Z`（またはヘッダ `Undo` ボタン）を1回実行する。
  3. `Ctrl+Y` / `Cmd+Shift+Z`（またはヘッダ `Redo` ボタン）を1回実行する。
  4. 再度 `Undo` を1回実行した直後に操作3を実行し、`Redo` ボタン状態を確認する。
- Expected results:
  1. Undo で操作2が取り消され、Redo で再適用される。
  2. Undo 後に新規操作3を実行すると Redo スタックがクリアされ、`Redo` ボタンが無効化される。

### TC-TOOL-013: 履歴上限 50 件超過時の最古エントリ破棄
- Design status: Confirmed
- Angle: Boundary
- Preconditions:
  - プロジェクトが開かれていること。
- Test data:
  - 51回の個別配置コマンド
- Steps:
  1. 51回連続して別セルへキューブを配置する。
  2. `Undo` を50回実行し、さらに51回目の `Undo` を試みる。
- Expected results:
  1. 直近50回分の操作はすべて取り消される。
  2. 最古の1回目操作は履歴上限（50件）により破棄されており、50回取り消した時点で `Undo` ボタンが無効化される。

### TC-TOOL-014: ドラッグストローク中のショートカット・ウィンドウ外ボタン解放保護
- Design status: Confirmed
- Angle: Negative / Concurrency
- Preconditions:
  - `Brush` ツールが選択されていること。
- Test data:
  - 左ボタンドラッグ中の `j` キー / `Ctrl+Z` / ウィンドウ外でのマウス解放
- Steps:
  1. 3Dグリッド上で左ボタンを押下したままドラッグしつつ、`j` キーおよび `Ctrl+Z` を押下する。
  2. マウスカーソルをブラウザウィンドウ外へ移動してから左ボタンを離す。
- Expected results:
  1. ストローク中の `j` / `Ctrl+Z` は無視され、座標不整合が起きない。
  2. ウィンドウ外でボタンを離してもストロークが確実に確定（終了）し、以降マウス移動だけで配置され続ける状態にならない。
