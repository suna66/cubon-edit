# OPFS 永続化・プロジェクト一覧・JSON/glb 入出力 QA シナリオ

## SC-IO-001: OPFS 手動セーブ・ロード・`64×64` サムネイル・タイトルバー同期
- Requirement: `R002:FR-001`, `R002:FR-002`, `R002:FR-003`, `R002:FR-010`, `R002:NFR-004`, `R002:AC-001`, `R002:AC-002`, `R002:AC-012`
- Purpose: 初回/上書きセーブ、リロード後の OPFS 復元、`64×64` サムネイル生成、履歴/グリッド初期化、およびタイトルバー同期を確認する
- Level: Integration / E2E
- Priority: High
- Technique: ユースケーステスト・状態遷移テスト

### TC-IO-001: OPFS 初回セーブ・ページ再読み込み・ロードの完全往復
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - OPFS が利用可能なブラウザ環境（`https://` または `localhost`）でアプリが開かれていること。
- Test data:
  - プロジェクト名: `CastleStage`、サイズ `20 × 12 × 20`
  - アセット: 色 `#cc4422`、不透明度 `80%`、PNG テクスチャ付き、`key0="spawn"`, `key5="boss"`
  - 配置キューブ: 3個以上、グリッド面を `XY` Layer `3` に変更した状態
- Steps:
  1. 上記プロジェクト・アセット・キューブを作成し、ヘッダの `Save` ボタンをクリックする。
  2. 初回保存ダイアログに `CastleStage` を入力して保存を確定する。
  3. ブラウザをリロードする。
  4. ヘッダの `Home` ボタンをクリックしてプロジェクト一覧ダイアログを開き、`CastleStage` の `Open` をクリックする。
- Expected results:
  1. 保存完了通知が表示され、ブラウザタイトルが `cubon - CastleStage` になり、未保存インジケータが消える。
  2. `Home` ダイアログ一覧に `CastleStage`、`20 × 12 × 20`、最終更新日時、および `64 × 64` の3Dプレビューサムネイルが表示される。
  3. ロード後、サイズ・全キューブ配置・色/不透明度/テクスチャ/`key0`〜`key5` が完全に一致して復元される。
  4. ロード直後は Undo/Redo が無効化され、グリッド状態が初期状態（`XZ` 面・Layer `0`）へリセットされる。

### TC-IO-002: 保存済みプロジェクトの上書き保存と同名プロジェクト許容（UUID 識別）
- Design status: Confirmed
- Angle: Positive / Boundary
- Preconditions:
  - `CastleStage` が OPFS に保存され、現在開かれていること。
- Test data:
  - 追加キューブ1個、および同名の別新規プロジェクト `CastleStage`
- Steps:
  1. キューブを1個追加し、ヘッダの `Save` ボタンをクリックする。
  2. `Home` → `New Project` で新規プロジェクトを作成し、同じ名前 `CastleStage` で保存する。
  3. `Home` ダイアログで一覧を確認する。
- Expected results:
  1. 既存プロジェクトの上書き保存では名前入力ダイアログが再表示されず、同一 UUID へ即時上書きされる。
  2. 新規プロジェクトを同名 `CastleStage` で保存した場合、別 UUID として一覧に2件共存し、それぞれ独立してロードできる。

---

## SC-IO-002: プロジェクト一覧ダイアログ（削除・空状態・未保存破棄確認）
- Requirement: `R002:FR-001`, `R002:FR-003`, `R002:FR-004`, `R002:AC-002`〜`AC-004`
- Purpose: 一覧ダイアログからの削除（確認付き・編集中プロジェクト削除時のデタッチ）、空状態表示、および未保存変更（`isDirty`）時の破棄確認を確認する
- Level: Component / E2E
- Priority: High
- Technique: 状態遷移テスト・エラー推測

### TC-IO-003: 保存済みプロジェクトの削除（確認承認・キャンセル）と現在開いているプロジェクトの削除
- Design status: Confirmed
- Angle: Positive / State transition
- Preconditions:
  - OPFS に `ProjA` が保存されており、現在 `ProjA` を開いていること。
- Test data:
  - 削除対象: `ProjA`
- Steps:
  1. `Home` ダイアログを開き、`ProjA` の `Delete` をクリックする。
  2. 削除確認ダイアログで `Cancel` をクリックする。
  3. 再度 `Delete` → `Delete Project` をクリックして承認する。
  4. ダイアログを閉じ、再度 `Home` を開く。またヘッダの `Save` をクリックする。
- Expected results:
  1. `Cancel` 時は `ProjA` が削除されず残る。
  2. 承認後は `ProjA` が OPFS および一覧から完全削除され、再表示しても現れない（0件なら空状態メッセージを表示）。
  3. 現在開いていた `ProjA` を削除した後はメモリ上の未保存プロジェクト扱いとなり、次回 `Save` 時に新規保存として名前入力ダイアログが開く。

### TC-IO-004: 未保存変更（`isDirty`）時の破棄確認ダイアログ（Load / New Project / Import）と Undo 復帰
- Design status: Confirmed
- Angle: Positive / State transition (`R002:AC-004`)
- Preconditions:
  - 保存済みプロジェクト `ProjA` を開いていること（未保存変更なし）。
- Test data:
  - 1個のキューブ配置操作
- Steps:
  1. キューブを1個配置し（`isDirty = true`）、`Home` から別プロジェクトの `Open`（または `New Project` / `Import`）を実行する。
  2. 破棄確認ダイアログで `Cancel` をクリックする。
  3. 編集画面へ戻り `Undo` を1回実行して保存時点へ戻す（`isDirty = false`）。
  4. 再度 `Home` から別プロジェクトの `Open` を実行する。
- Expected results:
  1. 未保存変更がある状態では破棄確認ダイアログが表示され、`Cancel` すると現在の編集状態が維持される。
  2. `Undo` で保存時点へ完全に戻った後は未保存変更なしと判定され、破棄確認ダイアログなしで切り替えられる。

---

## SC-IO-003: OPFS 非対応環境での安全な機能縮退
- Requirement: `R002:FR-001`, `R002:NFR-002`, `R002:AC-011`
- Purpose: OPFS 非対応ブラウザまたはアクセス拒否環境でクラッシュせず、セーブ/ロードのみ無効化し JSON/glb 入出力が継続できることを確認する
- Level: Component / E2E
- Priority: High
- Technique: エラー推測・障害注入

### TC-IO-005: OPFS 利用不可環境での UI 縮退と JSON/glb 継続利用
- Design status: Confirmed
- Angle: Failure & recovery (`R002:AC-011`)
- Preconditions:
  - `navigator.storage.getDirectory` が未定義または `SecurityError` を送出する環境（プライベートブラウジングまたはテストモック）。
- Test data:
  - 有効なエクスポート済み JSON ファイル、配置済みキューブ1個
- Steps:
  1. アプリを起動し、ヘッダの `Save` ボタン状態とツールチップを確認する。
  2. `Home` ダイアログを開き、一覧エリアの表示を確認する。
  3. `Home` ダイアログから `New Project` および `Import`（JSON）を実行する。
  4. ヘッダの `Export` メニューから JSON Export および GLB Export を実行する。
- Expected results:
  1. アプリがクラッシュせず、ヘッダの `Save` ボタンが無効化され OPFS 非対応のツールチップが表示される。
  2. `Home` ダイアログに OPFS 非対応の警告バナーが表示される一方、`New Project` および `Import` は利用可能である。
  3. JSON Import 成功時はメモリ上の新規未保存プロジェクトとして開かれ、OPFS 非対応の旨が通知される。JSON/GLB Export も正常にダウンロードできる。

---

## SC-IO-004: JSON フォーマットのエクスポートとインポート検証
- Requirement: `R002:FR-005`, `R002:FR-006`, `R002:FR-007`, `R002:NFR-003`, `R002:NFR-004`, `R002:AC-005`〜`AC-009`
- Purpose: テクスチャ Base64 埋め込み ON/OFF の JSON 出力、新プロジェクトとしてのインポート、未埋め込み時の単色復元＋警告、および不正 JSON 全面中止を確認する
- Level: Unit / Integration / E2E
- Priority: High
- Technique: 同値分割・エラー推測・セキュリティ入力検証

### TC-IO-006: テクスチャ Base64 埋め込み ON での JSON Export と Import 往復
- Design status: Confirmed
- Angle: Positive (`R002:AC-005`, `R002:AC-007`)
- Preconditions:
  - PNG テクスチャ付きアセット（`key0`〜`key5` 設定済み）および配置済みキューブを含むプロジェクト `Fortress` が開かれていること。
- Test data:
  - JSON Export オプション: `Embed texture data (Base64)` = ON
- Steps:
  1. ヘッダの `Export` → `Export JSON...` を開き、Base64 埋め込み ON でエクスポートする。
  2. ダウンロードされた `.json` ファイルの内容を確認する。
  3. `Home` ダイアログの `Import` から同 `.json` ファイルを選択する。
- Expected results:
  1. JSON 内に `schemaVersion: 1`、`projectName`、`maxSize`、`assets`（色・不透明度・`key0`〜`key5`・`fileName`/`mimeType`/`dataBase64`）、`cubes` が含まれる。
  2. Import により新しい UUID のプロジェクトとして作成・復元（OPFS 有効時は一覧へも登録）され、テクスチャ・全プロパティ・キューブ配置およびタイトル `cubon - Fortress` が一致する。

### TC-IO-007: テクスチャ埋め込み OFF（ファイル名のみ）での JSON Export と Import 時警告
- Design status: Confirmed
- Angle: Positive / Alternate (`R002:AC-006`, `R002:AC-008`)
- Preconditions:
  - テクスチャ（`oak.png`）付きアセットを含むプロジェクトが開かれていること。
- Test data:
  - JSON Export オプション: `Embed texture data (Base64)` = OFF
- Steps:
  1. `Export` → `Export JSON...` で Base64 埋め込みのチェックを外してエクスポートする。
  2. 出力された `.json` の内容を確認する。
  3. `Home` ダイアログの `Import` から同 `.json` ファイルを読み込む。
- Expected results:
  1. JSON 内に `fileName: "oak.png"` のみが記載され、`dataBase64` は含まれない。
  2. Import 時は該当アセットがテクスチャなし（単色）で復元され、`oak.png` を含む未読み込みテクスチャの警告通知が表示される。

### TC-IO-008: 構文不正・非対応 `schemaVersion`・範囲外寸法・不正参照 JSON の全面中止
- Design status: Confirmed
- Angle: Negative (`R002:NFR-003`, `R002:AC-009`)
- Preconditions:
  - 既存の正常プロジェクトが開かれ、OPFS にも既存プロジェクトが保存されていること。
- Test data:
  - A: 構文エラー文字列 `"{invalid"`
  - B: `schemaVersion: 99`
  - C: `maxSize: { x: 0, y: 65, z: 16 }`
  - D: `cubes` に存在しない `assetId: "missing"` または範囲外座標 `{ x: 16, y: 0, z: 0 }` / 重複座標を含む JSON
- Steps:
  1. `Home` ダイアログの `Import` から A〜D の各ファイルを順に選択する。
- Expected results:
  1. すべてのケースでインポートが全面中止され、ダイアログ内に英語エラーメッセージが表示される。
  2. 現在編集中のプロジェクト状態および OPFS の保存済み一覧が一切破壊されない。

### TC-IO-009: プロトタイプ汚染キー（`__proto__` 等）および破損 Base64 テクスチャ時のロールバック
- Design status: Confirmed
- Angle: Security / Failure & recovery (`R002:NFR-003`, `R002:NFR-004`)
- Preconditions:
  - アプリが開かれていること。
- Test data:
  - E: 生 JSON 文字列に `"__proto__": { "polluted": true }` や `"constructor"` キーを含む JSON
  - F: 1件目のアセットに有効な Base64 PNG、2件目のアセットに破損 Base64（または `5MB` 超過・非対応形式）を含む JSON
- Steps:
  1. E を `Import` する。
  2. F を `Import` する。
- Expected results:
  1. E は構造エラーとして拒否され、`Object.prototype` が汚染されない。
  2. F はテクスチャエラーとして全面中止され、1件目で一時確保された `ObjectURL` もロールバック解放（`revokeObjectURL`）されてリークしない。

### TC-IO-010: `projectName` 欠落 JSON のフォールバック命名
- Design status: Confirmed
- Angle: Boundary
- Preconditions:
  - `Home` ダイアログが開かれていること。
- Test data:
  - `projectName` が空文字または未指定の有効 JSON ファイル（ファイル名: `my-dungeon.json`）
- Steps:
  1. `my-dungeon.json` を `Import` する。
- Expected results:
  1. 拡張子を除いた `my-dungeon` がプロジェクト名として採用され、ブラウザタイトルが `cubon - my-dungeon` になる。

---

## SC-IO-005: glb フォーマットのエクスポートと非機能・リソース確認
- Requirement: `R002:FR-008`, `R002:NFR-001`, `R002:NFR-004`, `R002:AC-010`
- Purpose: `.glb` の有効性（座標系・スケール・アセット単位結合・半透明 `BLEND`・テクスチャ・`extras`）、空マップ拒否、および大規模データ処理を確認する
- Level: Unit / Integration / E2E / Nonfunctional
- Priority: High
- Technique: 同値分割・境界値分析・非機能テスト

### TC-IO-011: 空マップ（配置キューブ 0 個）での glb Export 拒否
- Design status: Confirmed
- Angle: Negative / Boundary (`R002:AC-010`)
- Preconditions:
  - マップ上に配置済みキューブが 0 個の状態であること。
- Test data:
  - なし
- Steps:
  1. ヘッダの `Export` → `Export GLB` をクリックする。
- Expected results:
  1. `.glb` ファイルはダウンロードされず、キューブを1個以上配置するよう促す英語エラー通知が表示される。

### TC-IO-012: 複数アセット（不透明・半透明・テクスチャ付き・`key0`〜`key5`）の glb Export
- Design status: Confirmed
- Angle: Positive (`R002:AC-010`)
- Preconditions:
  - アセットA（不透明単色、`key0="wall"`, `key5="solid"`）を2個、アセットB（不透明度 `50%` 半透明、`key0="window"`）を1個、アセットC（PNG テクスチャ付き）を1個配置していること。
- Test data:
  - 上記4キューブ配置済みプロジェクト
- Steps:
  1. ヘッダの `Export` → `Export GLB` をクリックして `.glb` をダウンロードする。
  2. 出力された `.glb` のバイナリヘッダ・JSON チャンクおよび外部 glTF ビューア（Blender / Three.js Editor 等）での表示を確認する。
- Expected results:
  1. glTF 2.0 Binary（マジック `glTF`, バージョン `2`）として有効なファイルが生成される。
  2. 同一アセット単位でメッシュが結合され（3アセット→3メッシュ）、1キューブ = `1.0 unit`・Y-up 右手系で正しい位置に表示される。
  3. アセットBのマテリアルに `alphaMode: "BLEND"`、アセットCにテクスチャ画像が埋め込まれている。
  4. 各ノード／マテリアル／プリミティブの `extras` に `assetId`, `assetName`, `keys`（`key0`〜`key5`）が出力されている。

### TC-IO-013: プロジェクト一覧ダイアログ開閉・ロード・GLB 出力後の `ObjectURL` / GPU リソース解放
- Design status: Confirmed
- Angle: Nonfunctional (`R002:NFR-004`)
- Preconditions:
  - サムネイル・テクスチャ付きプロジェクトが複数 OPFS に保存されていること。
- Test data:
  - 複数回の `Home` 開閉、プロジェクト切替ロード、および `Export GLB` 実行
- Steps:
  1. `Home` ダイアログの開閉を5回繰り返し、さらに別プロジェクト間のロード切替と `Export GLB` を複数回実行する。
  2. ブラウザ DevTools Memory スナップショットまたは `URL.revokeObjectURL` の呼び出しを確認する。
- Expected results:
  1. ダイアログ閉鎖・再取得・プロジェクト切替時に不要となったサムネイルおよび旧テクスチャの `ObjectURL` が解放される。
  2. GLB 出力用の一時ジオメトリ・マテリアル・テクスチャが解放され、メモリ使用量が単調増加し続けない。

### TC-IO-014: 破損した個別プロジェクトディレクトリ存在時の `Home` 一覧耐性
- Design status: Confirmed
- Angle: Failure & recovery (`R002:NFR-002`)
- Preconditions:
  - OPFS の `projects/` 配下に正常なプロジェクト1件と、`project.json` が破損または欠落したディレクトリ1件が存在する状態。
- Test data:
  - 正常ディレクトリ `valid-id`、破損ディレクトリ `corrupt-id`
- Steps:
  1. `Home` ボタンをクリックしてプロジェクト一覧ダイアログを開く。
- Expected results:
  1. 一覧ダイアログ全体がクラッシュせず、破損ディレクトリを安全にスキップして正常プロジェクト `valid-id` が一覧表示される。

### TC-IO-015: 大規模マップ（`64×64×64`・複数 5MB テクスチャ）での OPFS 保存/読込および JSON/GLB 出力
- Design status: Needs clarification（定量的な処理時間基準について `QA-Q003` 参照）
- Angle: Nonfunctional / Boundary (`R002:NFR-001`)
- Preconditions:
  - `64 × 64 × 64` プロジェクトに複数枚の 5MB 近いテクスチャおよび数千個のキューブが配置されていること。
- Test data:
  - 5MB 未満の PNG/JPEG テクスチャ複数枚＋数千キューブ
- Steps:
  1. OPFS へ `Save` し、リロード後に `Open` でロードする。
  2. Base64 埋め込み ON での `Export JSON...` および `Import` を実行する。
  3. `Export GLB` を実行する。
- Expected results:
  1. ブラウザタブがクラッシュ（OOM）または永久フリーズせず各処理が完了し、保存・出力データが破損していない。
  2. 処理時間の合否閾値は `QA-Q003` の確定後に適用する。
