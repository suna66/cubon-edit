# プロジェクト初期化・4領域UI・3Dビューポート QA シナリオ

## SC-PROJ-001: 初期起動・プロジェクト新規作成とサイズ境界検証
- Requirement: `FR-001`, `FR-002`, `FR-003`, `R002:FR-009`, `R002:FR-010`, `AC-001`〜`AC-004`, `R002:AC-012`
- Purpose: アプリ初期起動時のデフォルト空間、プロジェクト新規作成（有効・境界・不正値）、英語4領域レイアウトおよびタイトルバー表示を確認する
- Level: E2E / Component
- Priority: High
- Technique: 同値分割・境界値分析・ユースケーステスト

### TC-PROJ-001: 初回起動時のデフォルトプロジェクトと中央表示（`BUG-001` 回帰含む）
- Design status: Confirmed
- Angle: Positive / Regression (`BUG-001`)
- Preconditions:
  - PC デスクトップ向け対象ブラウザ（幅 `1280px` 以上、WebGPU 有効または WebGL2 フォールバック環境、HiDPI / Retina 含む）でアプリ URL を開くこと。
- Test data:
  - なし（デフォルト起動状態）
- Steps:
  1. アプリケーションを新規タブで開く。
  2. ヘッダ、左側アセットエリア、中央3Dレベル表示エリア、右側プロパティエリアの表示およびブラウザタブのタイトルを確認する。
- Expected results:
  1. サイズ `16 × 16 × 16` のデフォルトプロジェクトと初期キューブアセット（1件・選択状態）が読み込まれ、即座に配置可能である。
  2. ブラウザタイトルが `cubon - Untitled` と表示される。
  3. 画面内のすべての UI 文言が英語であり、ダークテーマで4領域が崩れず配置されている。
  4. HiDPI（`devicePixelRatio >= 2`）環境であっても、プロジェクト境界ワイヤーフレームおよび3Dグリッドが中央3Dビューポート領域の中央に表示され、右下に `X/Y/Z` 軸ギズモが見切れず収まる。
- Notes: `BUG-001` の再発防止を兼ねる。

### TC-PROJ-002: `Home` ダイアログからの新規プロジェクト作成（有効境界値 `1` および `64`）
- Design status: Needs clarification（ヘッダ導線統合について `QA-Q001` 参照）
- Angle: Positive / Boundary
- Preconditions:
  - アプリケーションが起動していること（未保存変更なし）。
- Test data:
  - ケースA: Name=`MinBox`, X=`1`, Y=`1`, Z=`1`
  - ケースB: Name=`MaxWorld`, X=`64`, Y=`64`, Z=`64`
- Steps:
  1. ヘッダの `Home` ボタンをクリックしてプロジェクト一覧ダイアログを開く。
  2. ダイアログ内の `New Project` ボタンをクリックする。
  3. ケースAの値を入力して `Create Project` をクリックする。
  4. 再度 `Home` → `New Project` を開き、ケースBの値を入力して `Create Project` をクリックする。
- Expected results:
  1. ケースA確定後、サイズ `1 × 1 × 1` の空プロジェクトが開き、タイトルが `cubon - MinBox` になる。
  2. ケースB確定後、サイズ `64 × 64 × 64` の空プロジェクトが開き、タイトルが `cubon - MaxWorld` になり、Undo/Redo が無効化されグリッド面が `XZ`・`Slice: 0 / 63`、デフォルトレイヤー `Layer 1` へリセットされる。

### TC-PROJ-003: 新規プロジェクト作成の不正入力拒否（範囲外・小数・空名）
- Design status: Confirmed
- Angle: Negative / Boundary
- Preconditions:
  - `New Project` ダイアログが開いていること（現在プロジェクトサイズ `16 × 16 × 16`）。
- Test data:
  - Name=空文字 `""` または空白のみ `"   "`
  - X=`0`, Y=`65`, Z=`1.5`（および `-1`, 非数値 `"abc"`）
- Steps:
  1. プロジェクト名を空にして `Create Project` をクリックする。
  2. プロジェクト名に `InvalidSizeTest` を入力し、X=`0`, Y=`65`, Z=`1.5` を入力して `Create Project` をクリックする。
- Expected results:
  1. いずれの場合も新規プロジェクトは作成されず、各不正フィールド下に英語のエラーメッセージが表示される。
  2. ダイアログをキャンセルすると、元の `16 × 16 × 16` プロジェクトが破壊されず維持されている。

---

## SC-PROJ-002: 右側プロパティエリアの折りたたみ／再展開とビューポート追従
- Requirement: `FR-002`, `FR-008`, `R003:FR-003`, `AC-019`
- Purpose: 右側パネル（`Properties` / `Layers` タブ構成）を `40px` スリムレールへ折りたたみ・再展開した際、未確定編集が保護され3Dビューポートが拡大・追従することを確認する
- Level: Component / E2E
- Priority: Medium
- Technique: 状態遷移テスト

### TC-PROJ-004: プロパティエリアの折りたたみ・再展開と未確定入力の保護
- Design status: Confirmed
- Angle: Positive / State transition
- Preconditions:
  - 初期展開状態でアセットが1件以上存在し、選択されていること。
- Test data:
  - 選択中アセットの色変更値: `#abcdef`
- Steps:
  1. 右側プロパティエリアが展開されていること（折りたたみボタン `aria-expanded="true"`）を確認する。
  2. プロパティエリアでカラーピッカーを `#abcdef` へ変更し、フォーカスを外さずにヘッダ右端の `Collapse Properties` ボタンをクリックする。
  3. 右端がスリムレール表示（`Expand Properties` ボタン、`aria-expanded="false"`、縦書き `Properties`）になり、中央3Dビューポート幅が拡大したことを確認する。
  4. 折りたたみ状態のまま左側アセットエリアで別アセットを選択（または `Undo` を実行）する。
  5. 右端スリムレールの `Expand Properties` ボタンをクリックする。
- Expected results:
  1. 折りたたみ直前に変更した `#abcdef` が失われずアセットおよび3Dマップへ確定反映されている。
  2. 折りたたみ中は中央3Dビューポート領域が約 `+248px` 広がり、3Dキャンバスが歪まず再描画され、左側アセットエリアは常時表示のままである。
  3. 再展開後、手順4で切り替えた最新のアセット状態（または Undo 後の値）がプロパティ入力欄へ正しく表示される。

---

## SC-PROJ-003: 3Dカメラ操作・ブラウザ互換性・描画性能
- Requirement: `FR-014`, `NFR-001`, `NFR-003`, `AC-015`, `AC-017`
- Purpose: 描画ツールと競合しないカメラ操作、WebGPU/WebGL2 描画および非対応時エラー表示、大規模マップでの性能基準を確認する
- Level: E2E / Nonfunctional
- Priority: High
- Technique: 状態遷移テスト・非機能計測・エラー推測

### TC-PROJ-005: 回転・パン・ズーム操作と右クリックメニュー抑止
- Design status: Confirmed
- Angle: Positive
- Preconditions:
  - `Brush` ツールが選択され、空の3Dグリッドが表示されていること。
- Test data:
  - なし
- Steps:
  1. 3Dビューポート上で中ボタンドラッグ（および代替操作 `Alt` + 左ドラッグ）を行う。
  2. 右ボタンドラッグ（および `Shift` + 中ボタンドラッグ）を行う。
  3. マウスホイールを上下に回転させる（最小・最大距離付近まで操作）。
- Expected results:
  1. キューブが1つも誤配置されず、注視点周りのカメラ回転・平行移動（パン）・ズームイン/アウトが滑らかに動作する。
  2. 右ドラッグ時にブラウザ標準のコンテキストメニューが表示されない。
  3. 最小/最大ズーム距離を超えてカメラが反転・消失しない。

### TC-PROJ-006: HiDPI 環境でのマウスカーソル位置とホバー・配置セルの一致（`BUG-001` 回帰）
- Design status: Confirmed
- Angle: Regression (`BUG-001`)
- Preconditions:
  - `devicePixelRatio >= 2` の環境（またはブラウザ DevTools エミュレーション DPR=2）でアプリが開かれ、`Brush` ツールが選択されていること。
- Test data:
  - グリッド上の四隅付近セル（例: `(0,0,0)`, `(15,0,15)`）および中央セル（`(8,0,8)`）
- Steps:
  1. 中央および四隅付近のグリッドセルへマウスカーソルを移動し、青いホバーハイライトの位置を目視確認する。
  2. そのまま左クリックしてキューブを配置する。
  3. ウィンドウリサイズおよび右側プロパティエリア折りたたみ後にも同様のクリック配置を行う。
- Expected results:
  1. マウスカーソル直下のグリッドセルにホバーハイライトが表示され、ズレが生じない。
  2. クリックしたセルと完全一致する座標にキューブが配置される。
  3. リサイズ・パネル折りたたみ後も座標ズレが発生しない。

### TC-PROJ-007: WebGPU 非対応環境での WebGL2 フォールバックおよび双方無効時のエラー表示
- Design status: Confirmed
- Angle: Negative / Nonfunctional (`NFR-003`)
- Preconditions:
  - パターンA: WebGPU を無効化し WebGL2 が有効なブラウザ環境。
  - パターンB: ハードウェアアクセラレーション／WebGPU・WebGL 双方を無効化したブラウザ環境。
- Test data:
  - なし
- Steps:
  1. パターンA環境でアプリを起動し、3Dグリッド表示とキューブ配置を行う。
  2. パターンB環境でアプリを起動する。
- Expected results:
  1. パターンAでは自動的に WebGL2 バックエンドへフォールバックし、3Dグリッド表示・キューブ配置・カメラ操作が正常に動作する。
  2. パターンBではアプリ全体がクラッシュせず、中央3Dビューポート領域に英語エラーバナー（`"WebGPU / WebGL is not supported or is disabled in your browser."`）が表示される。

### TC-PROJ-008: `64×64×64` 大規模空間での描画フレームレートおよび操作応答性能
- Design status: Confirmed
- Angle: Nonfunctional (`NFR-001`, `AC-017`)
- Preconditions:
  - PC デスクトップ対象ブラウザ（幅 `1280px` 以上）で `64 × 64 × 64` プロジェクトを作成済みであること。
- Test data:
  - 複数アセット（不透明・半透明混在）と、同一層への `Bucket` 塗りつぶし（最大 `4,096` セル）および複数層への連続配置（数千キューブ規模）
- Steps:
  1. `XZ` 面 `Slice: 0` で `Bucket` ツールをクリックし、`64 × 64` 全面塗りつぶしの応答時間を DevTools Performance で計測する。
  2. 複数層にキューブを配置した状態でカメラ回転・パン・ズームおよび `j`/`k` 層移動を行いフレームレートを計測する。
  3. `Brush` 連続ドラッグおよび `Eraser` 連続削除の応答時間を計測する。
- Expected results:
  1. 各ツール操作（Brush / Bucket / Eraser）の応答が `100ms` 以内に完了する。
  2. 通常視点操作および層移動が `60fps` 目安で滑らかに描画される。

### TC-PROJ-009: 最小推奨幅（`1280px`）および狭幅リサイズ時のレイアウト耐性
- Design status: Confirmed
- Angle: Boundary / Nonfunctional (`NFR-003`)
- Preconditions:
  - アプリケーションが起動していること。
- Test data:
  - ウィンドウ幅 `1280px` および `1024px`
- Steps:
  1. ブラウザウィンドウ幅を `1280px` に調整し、ヘッダボタン・左右パネル・3Dビューポート・`Export` ドロップダウンの表示を確認する。
  2. 幅を `1024px` まで縮小し、左右パネル内スクロールと中央3Dビューポートの視認性を確認する。
- Expected results:
  1. `1280px` 幅でヘッダの全操作ボタンおよび `Export` ドロップダウンメニューがクリッピングされず操作可能である。
  2. `1024px` 幅でも中央3Dビューポートが潰れず、左右パネルは縦スクロールで全項目へアクセスできる。

---

## SC-PROJ-004: ヘッダ `Slice` 改称・英語ラベル一貫性および実装先行 UI 調整確認
- Requirement: `FR-003`, `R003:FR-007`, `R004:NFR-004`, `QA-REF-001`, `QA-REF-002`, `QA-REF-003`
- Purpose: 既存ヘッダの `Layer` → `Slice` 改称および新規追加 UI 文言の英語統一、ならびに仕様書未反映の UI 調整項目（アイコン化・枠線除去・下部ヒント削除）の確認を行う
- Level: Component / E2E
- Priority: Medium
- Technique: 同値分割・仕様差分確認

### TC-PROJ-010: ヘッダ `Slice` 表記改称および `R004` 追加 UI ラベルの英語表記確認
- Design status: Confirmed
- Angle: Positive (`R003:FR-007`, `R004:NFR-004`)
- Preconditions:
  - デフォルトプロジェクトが開かれていること。
- Test data:
  - なし
- Steps:
  1. ヘッダのグリッドスライス操作部（`-` / 表示枠 / `+`）のテキストおよび `aria-label` を確認する。
  2. 左側 `Cube Assets` パネルおよび右側 `Properties` / `Layers` タブのラベル・選択肢を確認する。
- Expected results:
  1. ヘッダの表示が `Slice: 0 / 15` となっており、増減ボタンのアクセシブル名が `Decrease Slice` / `Increase Slice` である（旧 `Layer` 表記が残っていない）。
  2. 追加された全 UI 要素（`Duplicate`, `Shape`, `Cube`, `Prism`, `Rotation`, `X`, `Y`, `Z`, `Layers`, `+ Add Layer` 等）が英語表記で統一されている。

### TC-PROJ-011: 実装先行 UI 調整項目（アイコンボタン・`Slice` 枠線・ビューポート下部ヒント）の視覚・アクセシビリティ確認
- Design status: Needs clarification（仕様・設計書への正式反映について `QA-Q004`, `QA-Q005` 参照）
- Angle: Positive / Visual / Accessibility (`QA-REF-001`, `QA-REF-002`, `QA-REF-003`)
- Preconditions:
  - アプリケーションがブラウザ（幅 `1280px` 以上）で開かれていること。
- Test data:
  - なし
- Steps:
  1. ヘッダの描画ツール（`Brush` / `Bucket` / `Eraser` / `Pick`）、左側 `Cube Assets` の追加・複製・削除ボタン、右側 `Layers` タブの操作ボタンの表示および `aria-label` / `title` を確認する。
  2. ヘッダの `-` / `Slice: 0 / 15` / `+` 中央表示枠の外観を確認する。
  3. 中央 3D ビューポートの左上および左下オーバーレイ表示を確認する。
- Expected results:
  1. 対象ボタンがアイコン（`react-icons`）で表示され、全アイコンボタンに英語の `aria-label` およびホバーツールチップ（`title`）が付与され、キーボード・スクリーンリーダーから識別できる（※正式仕様化は `QA-Q004` 確認待ち）。
  2. `Slice: 0 / 15` の中央表示枠に不要な白枠線が表示されず、隣接する `-` / `+` ボタンとの境界崩れがない。
  3. 3D ビューポート左上の `Size: 16 × 16 × 16` 表示は維持され、左下の操作説明テキストオーバーレイは非表示である（※正式仕様化は `QA-Q005` 確認待ち）。
