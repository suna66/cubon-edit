# BUG-001 Fix plan

## Fix required?
Yes — HiDPI（Retina）環境で3Dマップ領域が画面右下にズレて表示され、マウスレイキャスト座標および右下の `AxisGizmo` 表示にも影響するため修正が必要。

## Proposed minimal change
- **方針**: `ThreeViewport.mount()` 内で `renderer.domElement` をコンテナへ追加する際（`this.container.appendChild(renderer.domElement)` の直前／直後）に、明示的にレイアウトスタイルを設定する。
  ```ts
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  ```
- **選定理由**:
  - `setSize(width, height, false)` を維持したまま `<canvas>` の CSS 表示サイズを親コンテナ（`100% × 100%`）へ確実に固定でき、内部描画バッファは `devicePixelRatio` 倍（最大2倍）の高解像度を維持できる。
  - `display: block` によりインライン置換要素特有のベースライン下余白も防げる。
  - `ThreeViewport` 自身が生成した `<canvas>` に自己完結で適用するため、`ViewportHost` や他コンポーネントの CSS 構造に依存しない。
- **対象範囲**: `app/src/viewport/three-viewport.ts`（および必要に応じ `three-viewport` のテスト追加）。

## Alternatives and tradeoffs
- **代替案A**: `this.renderer.setSize(width, height, true)`（`updateStyle = true` で px 指定）に変更する。
  - トレードオフ: ブラウザウィンドウを縮小した瞬間、固定 px の `<canvas>` が一時的に親コンテナの縮小を阻害したり `ResizeObserver` と競合したりするリスクがある。`width: 100%; height: 100%` の方が CSS Grid のリサイズに即時追従するため劣る。
- **代替案B**: `app/src/styles.css` にグローバルな `canvas { width: 100%; height: 100%; }` ルールを書く。
  - トレードオフ: `ThreeViewport` 以外の将来 `<canvas>`（サムネイル等）に影響する可能性があるため、`ThreeViewport` の `domElement` へ直接設定する方が局所的で安全。

## Impact analysis
- **Direct**: 中央3Dレベル表示エリアの `<canvas>` 表示サイズがコンテナ（`W × H` CSS px）と一致し、初期表示時の大枠キューブおよびグリッドが中央に描画される。
- **Indirect**:
  - 右下の `AxisGizmo` が `<main>` の右下に正しく収まるようになる。
  - `pickTargets()` での `getBoundingClientRect()` が `<main>` と 1:1 に一致し、Retina 環境でのマウス位置とセルレイキャストのズレも解消される。
  - `captureThumbnail(64)` は引き続き物理バッファ（`domElement.width / height`）を読むため悪影響なし。
- **Regression**: `display: block; width: 100%; height: 100%` は標準的なキャンバス配置であり、既存機能（ツール操作、OrbitControls、New Project、ResizeObserver）への悪影響リスクは極めて低い。
- **Compatibility/data/security**: データモデル・永続化・セキュリティ境界への影響なし。
- **Uncertain**: 実ブラウザ（WebGPU / macOS Retina）での初期表示中央配置とポインタ精度は、修正後に実画面またはブラウザツールで最終確認する必要がある。

## Downstream skill route
- **mk-spec**: Not required（既存の **FR-001 / FR-002 / AC-001** の期待通りの振る舞いに合致させる修正）
- **mk-design**: Not required（**DES-COMP-004** の設計意図通りに `ThreeViewport` を修正する実装バグ対応）
- **mk-implement**: Required — `app/src/viewport/three-viewport.ts` への最小修正と検証用テスト追加・ビルド確認を実施する
- **mk-qa**: Regression-design handoff（初期表示中央配置・HiDPI 環境でのマウスピッキング整合の QA ケース追加候補）
- **mk-master**: 必要に応じ `TASK-0002`（実ブラウザ確認）で合わせて確認する旨の参照のみ（`mk-fix` 側からは編集しない）

## Acceptance criteria
- 初期表示時（および `New Project`・プロジェクトロード・ウィンドウリサイズ後）に、マップの大枠キューブおよび3Dグリッドが中央3Dビューポートエリアの中央に描画されること。
- 右下の `AxisGizmo` が画面内右下に収まり、見切れないこと。
- Retina / HiDPI 環境（`devicePixelRatio > 1`）でもマウスカーソル位置とグリッドホバー／キューブ配置セルが一致すること。
- `renderer.domElement.style.display === 'block'`・`width === '100%'`・`height === '100%'` が設定され、既存の全テスト・型チェック・本番ビルドがパスすること。

## Execution approval
- State: Approved
- User authorization evidence: 「承認します、修正を実行してください」(2026-12-13)
- Approved scope: `app/src/viewport/three-viewport.ts` における `renderer.domElement` への `display: block; width: 100%; height: 100%;` 設定および検証テスト・ビルド確認

## Handoff status
Completed（`app/src/viewport/three-viewport.ts` および `app/tests/three-viewport-math.test.ts` の実装・自動テスト・型チェック・本番ビルド完了。実ブラウザでの目視確認待ち）
