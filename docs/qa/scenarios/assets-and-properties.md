# キューブアセット・プロパティ・テクスチャ・カスタムキー QA シナリオ

## SC-ASSET-001: 参照共有型アセットの追加・選択・削除
- Requirement: `FR-007`, `FR-008`, `FR-015`, `AC-008`
- Purpose: アセット追加、未使用アセット即時削除、使用中アセットの確認ダイアログ付き連動削除、および Undo/Redo 復元を確認する
- Level: Component / E2E
- Priority: High
- Technique: ユースケーステスト・状態遷移テスト

### TC-ASSET-001: アセット追加と未使用アセットの即時削除
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - デフォルトアセット1件（`Cube 1`）が存在すること。
- Test data:
  - 新規追加アセット（`Cube 2`）
- Steps:
  1. 左側アセットエリアの追加ボタン（`aria-label="+ Add Cube"`）をクリックする。
  2. 追加された `Cube 2` がマップ上で未使用の状態で、その削除ボタン（`aria-label="Delete Cube 2"`）をクリックする。
- Expected results:
  1. `Cube 2` が一覧へ追加され、自動的に選択状態となり右側プロパティへ表示される。
  2. 未使用アセットの削除では確認ダイアログが出ずに即座に一覧から削除され、残存する `Cube 1` が選択状態に戻る。

### TC-ASSET-002: 使用中アセット削除時の確認ダイアログ・連動削除と Undo/Redo 復元
- Design status: Confirmed
- Angle: Positive / State transition
- Preconditions:
  - `Cube 2` を追加し、マップ上に `Cube 2` のキューブを3個配置していること。
- Test data:
  - 配置座標: `(0,0,0)`, `(1,0,0)`, `(2,0,0)`
- Steps:
  1. `Cube 2` の削除ボタン（`aria-label="Delete Cube 2"`）をクリックする。
  2. 表示された確認ダイアログで `Cancel` をクリックする。
  3. 再度削除ボタンをクリックし、確認ダイアログで `Delete Asset` をクリックする。
  4. `Undo` を1回実行し、続けて `Redo` を1回実行する。
- Expected results:
  1. 確認ダイアログに使用中キューブ数（3個）を含む英語警告が表示され、`Cancel` 時はアセット・配置キューブとも保持される。
  2. `Delete Asset` 承認後は `Cube 2` と該当3個の配置済みキューブが一括削除される。
  3. 1回の `Undo` で `Cube 2`（プロパティ含む）と3個の配置済みキューブがすべて復元され、`Redo` で再び一括削除される。

---

## SC-ASSET-002: 単色・不透明度編集とアセット間隔離
- Requirement: `FR-008`, `FR-009`, `FR-015`, `AC-009`
- Purpose: 単色（Picker / HEX）および不透明度（`0〜100%`）変更のマップ即時一括反映、不正 HEX 拒否、およびアセット切替時の未確定編集隔離を確認する
- Level: Component / E2E
- Priority: High
- Technique: 境界値分析・エラー推測

### TC-ASSET-003: 単色・不透明度（`0%`, `50%`, `100%`）変更の参照共有即時反映
- Design status: Confirmed
- Angle: Positive / Boundary
- Preconditions:
  - アセットAのキューブがマップ上に複数配置されていること。
- Test data:
  - HEX=`#ff5500`、不透明度=`50%` → `0%` → `100%`
- Steps:
  1. プロパティの Color HEX 欄に `#ff5500` を入力して `Enter`（またはフォーカスアウト）で確定する。
  2. Opacity スライダーを `50%` へドラッグして離し、さらに `0%`、`100%` を確認する。
  3. `Undo` を実行する。
- Expected results:
  1. 左側アセット一覧のプレビュー色およびマップ上のアセットA全キューブの色が即座に `#ff5500` へ更新される。
  2. `50%` で半透明（背面キューブが透けて見える）、`0%` で完全透過、`100%` で不透明に即時反映される。
  3. スライダードラッグ全体が1回の `Undo` で変更前の不透明度へ戻る。

### TC-ASSET-004: 不正な HEX カラー入力の拒否
- Design status: Confirmed
- Angle: Negative
- Preconditions:
  - アセットA（現在色 `#4f86f7`）が選択されていること。
- Test data:
  - `"#12345"`, `"#gggggg"`, `"red"`
- Steps:
  1. Color HEX 欄に `"#gggggg"` を入力しフォーカスを外す。
- Expected results:
  1. 英語エラーメッセージが表示され、アセットAの色は `#4f86f7` のまま維持される。

### TC-ASSET-005: プロパティ編集中に別アセットへ切り替えた際の隔離と確定
- Design status: Confirmed
- Angle: State transition / Regression
- Preconditions:
  - アセットA（色 `#4f86f7`）とアセットB（色 `#5ec269`）が存在し、アセットAが選択されていること。
- Test data:
  - アセットAへの変更値: `#123456`
- Steps:
  1. アセットAのカラーピッカーを操作して `#123456` に変更する（`blur` させない）。
  2. そのまま左側アセット一覧でアセットBをクリックして切り替える。
  3. `Undo` を1回実行する。
- Expected results:
  1. アセットAの色は `#123456` として確定され、アセットBの色は元の `#5ec269` のまま汚染されない。
  2. `Undo` でアセットAのみ元の `#4f86f7` へ戻る。

---

## SC-ASSET-003: テクスチャアップロード・乗算ティント・安全性検証とリソース管理
- Requirement: `FR-009`, `NFR-002`, `AC-009`, `AC-010`
- Purpose: PNG/JPEG/WebP の正常適用・乗算ティント・クリア、不正/超過/破損ファイルの拒否、および Undo/非同期デコード時のリソース解放を確認する
- Level: Component / Integration / E2E
- Priority: High
- Technique: 同値分割・境界値分析・エラー推測・並行性テスト

### TC-ASSET-006: PNG / JPEG / WebP テクスチャのアップロード・乗算ティント・Clear
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - アセットA（色 `#ffffff`）のキューブがマップ上に配置されていること。
- Test data:
  - 有効な PNG / JPEG / WebP 画像ファイル（各 5MB 以下）
- Steps:
  1. プロパティの `Upload Image` から PNG 画像をアップロードする。
  2. アセットAの色を `#ff8888` へ変更する。
  3. `Clear` ボタンをクリックする。
- Expected results:
  1. テクスチャのサムネイルとファイル名が表示され、マップ上のアセットA全キューブに画像が鮮明に表示される。
  2. 色変更によりテクスチャへ `#ff8888` の乗算ティントが適用される。
  3. `Clear` によりテクスチャが解除され単色表示へ戻る。

### TC-ASSET-007: 非対応形式・0バイト・5MB超過・破損画像ファイルの拒否
- Design status: Confirmed
- Angle: Negative / Boundary (`NFR-002`, `AC-010`)
- Preconditions:
  - アセットAに既存の有効テクスチャ（または単色設定）が適用されていること。
- Test data:
  - 非対応形式: `.txt`, `.svg`, 拡張子偽装（中身がテキストの `.png`）
  - 境界サイズ: `0` バイトファイル、`5MB + 1byte`（5,242,881 bytes）のファイル
  - 破損画像: PNG マジックバイトを持つがデコード不可能な不正バイナリ
- Steps:
  1. 上記各不正ファイルを順に `Upload Image` で選択する。
- Expected results:
  1. いずれのファイルも適用が拒否され、理由を示す英語のエラー通知トーストが表示される。
  2. アセットAの既存テクスチャおよびマップ表示が破壊されず維持される。

### TC-ASSET-008: テクスチャ削除→Undo 復元およびデコード中アセット削除時のリソース整合
- Design status: Confirmed
- Angle: Concurrency / Failure & recovery
- Preconditions:
  - テクスチャ付きアセットAが存在すること。
- Test data:
  - 有効な PNG 画像ファイル
- Steps:
  1. アセットAを削除し、直後に `Undo` で復元する。
  2. 別アセットで画像アップロードを開始し、非同期デコード完了前にそのアセットを削除する（コンポーネントテスト／低速デコード条件）。
- Expected results:
  1. Undo 復元後のアセットAでもテクスチャ画像が欠落せず正常に表示される（履歴保持中は `ObjectURL` が維持される）。
  2. デコード中に対象アセットが削除された場合、完了後に生成された不要 `ObjectURL` が即座に `revokeObjectURL` されメモリリークしない。

---

## SC-ASSET-004: カスタムキー（`key0`〜`key5`）の入力・境界・履歴対応
- Requirement: `FR-016`, `FR-015`, `AC-018`
- Purpose: `key0`〜`key5` の編集、128文字上限・空文字クリア、アセット切替時の保持、および Undo/Redo 復元を確認する
- Level: Unit / Component / E2E
- Priority: Medium
- Technique: 境界値分析・状態遷移テスト

### TC-ASSET-009: `key0`〜`key5` の入力確定・アセット切替保持・空文字クリア
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - アセットA・アセットBが存在し、アセットAが選択されていること。
- Test data:
  - `key0`: `"spawn_point"`, `key5`: `"walkable"`
- Steps:
  1. 初期状態ですべての `key0`〜`key5` が空文字であることを確認する。
  2. `key0` に `"spawn_point"` を入力して `Enter`、`key5` に `"walkable"` を入力してフォーカスを外す。
  3. アセットBへ切り替え、再度アセットAへ戻す。
  4. `key0` を空文字 `""` に消去して確定する。
- Expected results:
  1. アセットBでは `key0`〜`key5` が空のままであり、アセットAへ戻すと `key0="spawn_point"`, `key5="walkable"` が保持されている。
  2. 空文字クリアがエラーなく受理され、値が `""` として保持される。

### TC-ASSET-010: `key0`〜`key5` の文字数上限（128文字）・改行サニタイズ
- Design status: Confirmed
- Angle: Boundary / Negative
- Preconditions:
  - アセットAが選択されていること。
- Test data:
  - ちょうど `128` 文字の文字列、`140` 文字の文字列、改行文字 `\n` を含むペースト文字列
- Steps:
  1. `key1` へ `128` 文字を入力して確定する。
  2. `key2` へ `140` 文字または改行入り文字列をペースト（またはストア経由更新）して確定する。
- Expected results:
  1. `128` 文字は欠落せずそのまま保存される。
  2. `128` 文字超過分は切り詰められ、改行文字はスペースへ正規化される（単一行制約の維持）。

### TC-ASSET-011: `key0`〜`key5` の Undo / Redo 復元と変更なし時の重複履歴抑止
- Design status: Confirmed
- Angle: Positive / Boundary
- Preconditions:
  - アセットAの `key0` が `""` であること。
- Test data:
  - `key0`: `"hazard"`
- Steps:
  1. `key0` に `"hazard"` を入力して確定する。
  2. 同じ `key0` にフォーカスを当て、値を変更せずフォーカスを外す。
  3. `Undo` を1回実行し、続けて `Redo` を1回実行する。
- Expected results:
  1. 値変更なしのフォーカスアウトでは余分な Undo 履歴が積まれない。
  2. 1回の `Undo` で `key0` が `""` へ戻り、`Redo` で `"hazard"` が入力欄へ再反映される。

---

## SC-ASSET-005: アセット複製機能とテクスチャ参照カウント整合
- Requirement: `R004:FR-001`, `R004:NFR-003`, `R004:AC-001`, `R004:AC-002`
- Purpose: アセット複製時の属性コピー、直下挿入・連番命名・自動選択、配置済みオブジェクト不変、Undo/Redo、およびテクスチャ参照カウントの対称管理を確認する
- Level: Unit / Component / E2E
- Priority: High
- Technique: ユースケーステスト・状態遷移テスト・境界値分析

### TC-ASSET-012: アセット複製（直下挿入・`Copy` 連番・独立性・配置数不変・Undo/Redo）
- Design status: Confirmed
- Angle: Positive / Boundary (`R004:FR-001`, `R004:AC-001`, `R004:AC-002`)
- Preconditions:
  - アセットA（名前 `Wall`、色 `#336699`、不透明度 `85%`、`key0="solid"`, `shape="prism"`, `rotation={x:0,y:90,z:180}`）と別アセットCが存在し、`Wall` でマップ上に3個配置していること。
- Test data:
  - 複製元: `Wall`（2回連続複製）
- Steps:
  1. 左側 `Cube Assets` パネルで `Wall` 行の複製ボタン（`aria-label="Duplicate Wall"`）をクリックする。
  2. 再度 `Wall` 行の複製ボタンをクリックする。
  3. `Wall Copy` の色を `#ff5500`・Y回転を `270°` に変更する。
  4. `Undo` を複数回実行し、続けて `Redo` を実行する。
- Expected results:
  1. 1回目の複製で `Wall` の**直下**（`Wall` と C の間）に `Wall Copy` が挿入・自動選択され、全属性（色・不透明度・`key0`〜`key5`・`shape`・`rotation`）が一致している。
  2. 2回目の複製では既存名と衝突しない `Wall Copy 2` が生成される。
  3. 複製によってマップ上の配置済みオブジェクト数は3個のままで増えない。
  4. `Wall Copy` を編集しても元の `Wall` の色・回転は変化しない。
  5. `Undo` / `Redo` で複製アセットの作成・位置・選択状態が復元される。

### TC-ASSET-013: テクスチャ付きアセット複製→元削除→Undo/Redo・履歴上限破棄の参照カウント安全性
- Design status: Confirmed
- Angle: State transition / Memory (`R004:FR-001`, `R004:NFR-003`, `R004:AC-001`)
- Preconditions:
  - 有効な PNG テクスチャを設定したアセットAが存在すること。
- Test data:
  - 有効な PNG 画像ファイル（5MB 以下）
- Steps:
  1. アセットAを複製してアセットBを作成する。
  2. 元アセットAを削除し、アセットBのテクスチャ表示および 3D 配置を確認する。
  3. `Undo` で元アセットAを復元し、さらに51回以上の編集を行って古いコマンドを履歴上限（50件）から追い出す。
- Expected results:
  1. 複製時にテクスチャの参照カウントが正しく増加し、元アセットAを削除してもアセットBのテクスチャ `ObjectURL` が早期解放されず正常に表示される。
  2. Undo 復元や履歴 50 件超過によるコマンド破棄（`dispose()`）を経ても、使用中テクスチャが破損せず、全参照解除後は `revokeObjectURL` が対称に呼ばれる。

---

## SC-ASSET-006: 三角柱形状（`Prism`）・X/Y/Z 90度単位回転と既存機能統合
- Requirement: `R004:FR-002`, `R004:FR-003`, `R004:FR-004`, `R004:FR-006`, `R004:NFR-001`, `R004:NFR-004`, `R004:AC-003`, `R004:AC-004`, `R004:AC-005`
- Purpose: `Cube` ↔ `Prism` 形状切替、三角柱基準形状（底面 `1:1:√2`・高さ `1`）と三角形スウォッチ識別、X/Y/Z 軸 `0°/90°/180°/270°` 回転（中心 `(0,0,0)`・オイラー順 `XYZ`）、およびツール/レイヤー透過との統合を確認する
- Level: Unit / Component / E2E
- Priority: High
- Technique: 同値分割・境界値分析・状態遷移テスト・ユースケーステスト

### TC-ASSET-014: 形状切替（`Cube` ↔ `Prism`）・三角柱基準形状・三角形スウォッチ識別
- Design status: Confirmed
- Angle: Positive / Boundary (`R004:FR-002`, `R004:FR-006`, `R004:AC-003`)
- Preconditions:
  - 初期アセット（`Shape: Cube`, `Rotation: 0°, 0°, 0°`）が選択され、セル `(2, 0, 2)` に配置済みであること。
- Test data:
  - 形状変更: `Cube` → `Prism` → `Cube`、および PNG テクスチャ適用
- Steps:
  1. 右側 `Properties` タブで `Shape` セレクタを `Prism` へ変更する。
  2. 左側 `Cube Assets` パネルのプレビュースウォッチおよび 3D ビューポートのセル `(2, 0, 2)` の形状・UV を確認する。
  3. テクスチャを適用し、側面および上下面の貼り付けを確認する。
  4. `Undo` → `Redo` を実行する。
- Expected results:
  1. 左側 `Cube Assets` パネルのスウォッチが三角形表示（`data-shape="prism"`）へ変わり、立方体アセットと視覚的に区別できる。
  2. セル `(2, 0, 2)` が即座に上下面 `1:1:√2`（`Y = ±0.5`・直角頂点 `(-0.5,-0.5)`）・高さ `1` の三角柱へ更新され、`[2,3]×[0,1]×[2,3]` のセル境界内に収まる。
  3. テクスチャが側面および上下面に破綻なく表示される。
  4. `Undo` で `Cube` へ戻り、`Redo` で再び `Prism` へ切り替わる。

### TC-ASSET-015: X / Y / Z 各軸の90度単位回転（`Cube` / `Prism` 共通・オイラー順 `XYZ`・Undo/Redo）
- Design status: Confirmed
- Angle: Positive / Boundary (`R004:FR-003`, `R004:AC-004`)
- Preconditions:
  - テクスチャ付き `Cube` アセットと `Prism` アセットがそれぞれマップ上に配置されていること。
- Test data:
  - 回転角度: X=`90°`, Y=`180°`, Z=`270°`（および全軸 `0°` 復帰）
- Steps:
  1. `Prism` アセットを選択し、`Properties` タブの `Rotation` で `X` を `90°`、`Y` を `180°`、`Z` を `270°` へ順に変更する。
  2. テクスチャ付き `Cube` アセットを選択し、`Rotation` の `Y` を `90°` へ変更する。
  3. `Undo` および `Redo` を実行する。
- Expected results:
  1. すべての回転がセル中心 `(0, 0, 0)` を基準にオイラー順 `XYZ` で即座に適用され、セル境界からはみ出さない。
  2. 立方体アセットでもテクスチャの向きが90度単位で回転反映される。
  3. `Undo` / `Redo` で回転角度および 3D 表示が正確に復元される。

### TC-ASSET-016: 回転付き三角柱に対するツール（`Brush`/`Bucket`/`Eraser`/`Pick`）と複数レイヤー透過表示の統合
- Design status: Confirmed
- Angle: Positive / Integration (`R004:FR-004`, `R004:NFR-001`, `R004:AC-005`)
- Preconditions:
  - `Layer 1` と `Layer 2` が存在し、回転付き `Prism` アセット（例: `Y=90°`）を用意していること。
- Test data:
  - `Layer 1` に回転付き三角柱を配置、`Layer 2` をアクティブ化
- Steps:
  1. `Layer 1` に回転付き三角柱を `Brush` で配置し、`Layer 2` をアクティブにする。
  2. `Layer 2` 上で同一座標または隣接セルへ別回転の三角柱を `Brush` / `Bucket` で配置する。
  3. `Eraser` で `Layer 2` の三角柱を削除し、`Layer 1` の三角柱が影響を受けないことを確認する。
  4. `Pick` で表示中の非アクティブレイヤー `Layer 1` 上の三角柱をクリックする。
- Expected results:
  1. 非アクティブな `Layer 1` の三角柱が透明度60%（不透明度40%乗算）で表示され、アクティブな `Layer 2` は元不透明度で表示される。
  2. `Brush` / `Bucket` / `Eraser` はアクティブレイヤーのみを対象に三角柱ジオメトリと整合して動作する。
  3. `Pick` で `Layer 1` の三角柱アセットが選択され、`Brush` ツールへ自動切替する。
