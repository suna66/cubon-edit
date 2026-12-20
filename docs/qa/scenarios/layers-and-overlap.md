# レイヤー機能（重ね描き・非アクティブ透過表示・タブUI）QA シナリオ

## SC-LAYER-001: 右側 `Properties` / `Layers` タブ切替とレイヤー CRUD・Undo/Redo
- Requirement: `R003:FR-001`, `R003:FR-003`, `R003:FR-006`, `R003:AC-001`, `R003:AC-004`, `R003:AC-005`, `R003:AC-010`, `R003:AC-011`
- Purpose: 初期 `Layer 1` 生成、`Properties` / `Layers` タブ切替時の未確定入力フラッシュと折りたたみ連携、レイヤー追加・名前変更・表示切替・上下並び替え・削除（確認ダイアログ・最後の1件保護）および Undo/Redo を確認する
- Level: Component / E2E
- Priority: High
- Technique: ユースケーステスト・状態遷移テスト・境界値分析

### TC-LAYER-001: 初期レイヤー状態と `Properties` / `Layers` タブ切替時の未確定入力保護
- Design status: Confirmed
- Angle: Positive / State transition (`R003:AC-001`, `R003:AC-011`)
- Preconditions:
  - 新規プロジェクトが開かれ、右側パネルが展開（`Properties` タブ表示）されていること。
- Test data:
  - 選択中アセットの色変更値: `#00ff88`
- Steps:
  1. `Properties` タブでカラーピッカーを `#00ff88` へ変更し、フォーカスを外さずに右側パネル上部の `Layers` タブをクリックする。
  2. `Layers` タブの内容を確認する。
  3. `Properties` タブへ戻り、さらに右側パネルの折りたたみ／再展開を行う。
- Expected results:
  1. `Layers` タブへ切り替えた時点で、変更中の色 `#00ff88` が失われずアセットへ確定反映されている。
  2. デフォルトレイヤー `Layer 1` が1件存在し、アクティブ（`Active`）かつ表示中（`visible = true`）になっている。
  3. `Dim inactive layers (60% transparent)` トグルが初期 ON であり、折りたたみ（`40px` スリムレール）と再展開も破綻なく動作する。

### TC-LAYER-002: レイヤー追加・名前変更・表示/非表示・上下並び替えと Undo/Redo
- Design status: Confirmed
- Angle: Positive / State transition (`R003:AC-004`, `R003:AC-010`)
- Preconditions:
  - プロジェクトに `Layer 1` が存在し、`Layers` タブが開かれていること。
- Test data:
  - 追加レイヤー: `Layer 2` → 名前変更値 `"Props Layer"`
- Steps:
  1. `+ Add Layer` ボタンをクリックする。
  2. 追加された `Layer 2` の名前欄を `"Props Layer"` へ編集して `Enter` で確定する。
  3. `"Props Layer"` の表示/非表示ボタン（目アイコン）をクリックして非表示にし、再度クリックして表示へ戻す。
  4. `"Props Layer"` の上移動ボタン（`Move layer up`）をクリックして `Layer 1` と順序を入れ替える。
  5. `Undo` を複数回実行し、続けて `Redo` を実行する。
- Expected results:
  1. `Layer 2` が追加され、自動的にアクティブレイヤーとして選択される。
  2. 名前変更・表示/非表示切替（非表示時は `Hidden` 表示かつ 3D 上の所属オブジェクト非表示）・上下並び替えがいずれも即座に反映される。
  3. 追加・名前変更・表示切替・並び替えのすべてが `Undo` / `Redo` で正確に復元される。

### TC-LAYER-003: レイヤー削除（未使用即削除・使用中確認ダイアログ・最後の1件保護）
- Design status: Confirmed
- Angle: Positive / Boundary / Negative (`R003:AC-005`, `R003:AC-010`)
- Preconditions:
  - `Layer 1`（キューブ1個配置済み）と `Layer 2`（キューブ2個配置済み）が存在すること。
- Test data:
  - `Layer 3`（未使用）、`Layer 2`（2個配置済み）
- Steps:
  1. `Layer 3` を追加し、未使用のまま削除ボタンをクリックする。
  2. `Layer 2` の削除ボタンをクリックし、確認ダイアログで `Cancel` をクリックする。
  3. 再度 `Layer 2` の削除ボタンをクリックし、`Delete Layer` で承認する。
  4. 残った最後の1件（`Layer 1`）の削除ボタン状態を確認する。
  5. `Undo` を1回実行する。
- Expected results:
  1. 未使用の `Layer 3` は確認ダイアログなしで即削除される。
  2. 使用中の `Layer 2` ではキューブ数（2個）を示す英語確認ダイアログが表示され、`Cancel` で維持、`Delete Layer` でレイヤーと所属キューブが一括削除され、アクティブレイヤーが `Layer 1` へ切り替わる。
  3. 最後の1件となった `Layer 1` の削除ボタンは無効化（`disabled`）され、0件にはできない。
  4. `Undo` で `Layer 2` とその所属キューブ2個が一括復元される。

### TC-LAYER-004: レイヤー名入力フォーカス中のショートカット抑止と空名ガード
- Design status: Confirmed
- Angle: Negative / Boundary
- Preconditions:
  - `Layers` タブで `Layer 1` が表示されており、`Slice: 0` であること。
- Test data:
  - 入力文字列 `"jk_layer"`、空文字 `"   "`
- Steps:
  1. `Layer 1` の名前入力欄にフォーカスを当てて `"jk_layer"` を入力する。
  2. 名前入力欄を空白のみ `"   "` にしてフォーカスを外す。
- Expected results:
  1. `j` / `k` 入力中に3Dグリッドの `Slice` が移動しない。
  2. 空白のみの確定は受理されず、直前の有効なレイヤー名へ戻る。

---

## SC-LAYER-002: レイヤー重ね描き・非アクティブ60%透過表示・ツール別レイヤー作用
- Requirement: `R003:FR-001`, `R003:FR-002`, `R003:FR-004`, `R003:FR-006`, `R003:AC-002`, `R003:AC-003`, `R003:AC-006`, `R003:AC-007`, `R003:AC-010`
- Purpose: 同一座標への異レイヤー重ね描き、非アクティブ表示レイヤーの透明度60%（不透明度40%乗算）、透過プレビュー一時OFFトグル、および各ツールのレイヤー制限を確認する
- Level: Unit / Integration / E2E
- Priority: High
- Technique: 状態遷移テスト・ユースケーステスト・エラー推測

### TC-LAYER-005: 非アクティブ表示レイヤーの透明度60%（不透明度40%乗算）とアクティブ切替
- Design status: Confirmed
- Angle: Positive (`R003:AC-002`, `R003:AC-003`)
- Preconditions:
  - 不透明アセットA（`opacity: 100%`）と半透明アセットB（`opacity: 50%`）を用意し、`Layer 1` に A・B を配置、`Layer 2` に A を配置していること。
- Test data:
  - `Layer 1`（アセットA, B）、`Layer 2`（アセットA）
- Steps:
  1. `Layers` タブで `Layer 2` をアクティブにする。
  2. 3D ビューポート上で `Layer 2` と `Layer 1` の見え方を確認する。
  3. `Layers` タブで `Layer 1` をアクティブに切り替える。
- Expected results:
  1. `Layer 2` がアクティブの間、`Layer 2` は元不透明度（100%）で表示され、`Layer 1` のアセットAは不透明度 `40%`（透明度60%）、アセットBは乗算不透明度 `20%`（`50% × 0.4`）で透過表示される。
  2. `Layer 1` をアクティブへ切り替えると、`Layer 1` が元不透明度へ戻り、`Layer 2` が即座に不透明度 `40%` へ切り替わる（元アセットの `opacity` プロパティ値自体は変化しない）。

### TC-LAYER-006: 「全レイヤー通常表示（透過プレビュー一時OFF）」トグル動作
- Design status: Confirmed
- Angle: Positive / State transition (`R003:FR-006`, `R003:AC-010`)
- Preconditions:
  - `Layer 1` と `Layer 2` の両方にキューブが配置され、`Layer 2` がアクティブで `Layer 1` が透過表示されていること。
- Test data:
  - `Dim inactive layers (60% transparent)` チェックボックス
- Steps:
  1. `Layers` タブ上部の `Dim inactive layers (60% transparent)` チェックを OFF にする。
  2. 3D ビューポート表示と `Undo` ボタン状態を確認する。
  3. チェックを再び ON に戻す。
- Expected results:
  1. チェック OFF で非アクティブな `Layer 1` も各アセット本来の不透明度で通常表示される。
  2. ビュー表示切替のため Undo 履歴を汚染しない。
  3. チェック ON で再び非アクティブレイヤーが不透明度 40% 乗算表示へ戻る。

### TC-LAYER-007: 同一座標重ね描きとツール別レイヤー作用（Brush / Bucket / Eraser / Pick）
- Design status: Confirmed
- Angle: Positive / Negative (`R003:FR-001`, `R003:FR-004`, `R003:AC-006`)
- Preconditions:
  - `XZ` 面 `Slice: 0` 上の `(2, 0, 2)` に `Layer 1`（表示中）でアセットAを配置済み。`Layer 2` をアクティブにしていること。
- Test data:
  - 同一座標 `(2, 0, 2)`、アセットA（`Layer 1`）、アセットB（`Layer 2`）
- Steps:
  1. アセットBと `Brush` を選択し、`Layer 2` 上の同一座標 `(2, 0, 2)` をクリックする。
  2. `Eraser` を選択し、`(2, 0, 2)` をクリックして削除する。さらに `Layer 1` にのみ存在する別座標のキューブをクリックする。
  3. `Bucket` を選択し、`Layer 1` のキューブで囲まれた領域（`Layer 2` 上は空き）のセルをクリックする。
  4. アセットB選択状態で `Pick` を選択し、表示中の非アクティブレイヤー `Layer 1` 上のアセットAキューブをクリックする。
- Expected results:
  1. `Brush` で `Layer 2` の `(2, 0, 2)` へ配置しても、`Layer 1` の `(2, 0, 2)` のアセットAは上書き・消去されず両レイヤーに独立保持される。
  2. `Eraser` はアクティブな `Layer 2` の `(2, 0, 2)` のみ削除し、`Layer 1` のキューブは削除しない。
  3. `Bucket` は `Layer 1` のキューブを壁とみなさず、`Layer 2` のみの空きセル・壁判定で塗りつぶす。
  4. `Pick` は表示中の非アクティブレイヤー `Layer 1` からアセットAを取得して選択し、`Brush` ツールへ自動切替する。

### TC-LAYER-008: 非表示アクティブレイヤーへの編集ブロックと警告通知
- Design status: Confirmed
- Angle: Negative (`R003:FR-004`, `R003:AC-007`)
- Preconditions:
  - `Layer 2` がアクティブであり、`Layers` タブで `Layer 2` の表示を OFF（非表示）にしていること。
- Test data:
  - 対象ツール: `Brush`, `Bucket`, `Eraser`
- Steps:
  1. `Brush` / `Bucket` / `Eraser` をそれぞれ選択し、3D ビューポート上でクリック操作を行う。
  2. `Layer 2` の表示を ON に戻し、`Brush` でクリック配置する。
- Expected results:
  1. 非表示中は `Brush` / `Bucket` / `Eraser` いずれもキューブを追加・削除せず、非表示レイヤーは編集できない旨の英語警告トーストが表示される。
  2. 表示を ON に戻すと再び正常に編集できる。

---

## SC-LAYER-003: 複数レイヤー混在時の WebGPU/WebGL2 描画整合および大規模性能
- Requirement: `R003:NFR-001`, `R003:NFR-003`, `R003:AC-012`
- Purpose: 同一座標重畳時の Z-fighting 抑止・視認優先度および複数レイヤー＋`64×64×64` 規模での描画性能を確認する
- Level: E2E / Nonfunctional
- Priority: Medium
- Technique: 非機能テスト・実ブラウザ目視確認

### TC-LAYER-009: 同一座標重畳時の描画順整合と複数レイヤー `64×64×64` 操作性
- Design status: Confirmed
- Angle: Nonfunctional (`R003:NFR-001`, `R003:NFR-003`, `R003:AC-012`)
- Preconditions:
  - WebGPU 有効環境および WebGL2 フォールバック環境で `64 × 64 × 64` プロジェクトが開かれていること。
- Test data:
  - 5レイヤー以上に複数アセットを配置（一部は同一座標 `(x, y, z)` に重畳配置）
- Steps:
  1. 同一座標に複数レイヤーのキューブを重ねた状態でカメラを回転・ズームし、アクティブレイヤーと非アクティブ透過レイヤーの描画を確認する。
  2. アクティブレイヤー切替、レイヤー表示切替、および `Dim inactive layers` トグルを連続操作する。
- Expected results:
  1. アクティブレイヤーのオブジェクトが非アクティブ透過レイヤーに隠れず視認優先され、激しい Z-fighting で操作不能にならない。
  2. レイヤー切替・表示切替・カメラ操作が極端なフリーズなく応答し、WebGPU / WebGL2 双方で描画破綻が起きない。
