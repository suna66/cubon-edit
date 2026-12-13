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
  1. 左側アセットエリアの `+ Add Cube` ボタンをクリックする。
  2. 追加された `Cube 2` がマップ上で未使用の状態で、その `Delete` ボタンをクリックする。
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
  1. `Cube 2` の `Delete` ボタンをクリックする。
  2. 表示された確認ダイアログで `Cancel` をクリックする。
  3. 再度 `Delete` ボタンをクリックし、確認ダイアログで `Delete Asset` をクリックする。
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
