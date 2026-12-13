# ADR-0001 フレームワーク非依存の純粋TSドメインコア＋コマンドパターン採用
- Status: partially superseded by `ADR-0003` (UI層を React + Tailwind CSS + daisyUI へ変更；純粋TSドメインコア＋コマンドパターンの分離原則は継承)
- Related design IDs: `DES-ARCH-001`, `DES-DATA-001`, `DES-DATA-003`, `DES-COMP-001`, `DES-COMP-005`

## Context
cube-edit は `pnpm` + `Vite` + `Three.js` による Web 3Dレベルエディタであり、初回実装のUI規模は4領域（ヘッダ・アセット一覧・3Dビューポート・プロパティパネル）と比較的小規模である一方、将来のセーブ/ロード・テクスチャエフェクト・多言語化（`NFR-004`）と、高レスポンスな Undo/Redo（`FR-015`, `NFR-001`）が求められる。

## Decision
1. 特定のUIフレームワーク（React/Vue等）を導入せず、**Vite + TypeScript + 標準DOM/CSS** でUI層を構築する。
2. プロジェクト状態・編集ツール・Undo/Redo履歴を Three.js や DOM から完全に独立した **純粋 TypeScript ドメインコア（`EditorStore` + コマンドパターン）** として設計する。

## Alternatives
- **代替案A: React + Zustand / Redux + React Three Fiber (R3F)**
  - 宣言的UIは組みやすいが、R3F等の追加抽象層が増え、仕様指定外の依存パッケージ増加やカスタムレイキャスト/ポインタ制御（中・右ドラッグカメラ vs 左ドラッグ連続描画）の取り回しが冗長になる。
- **代替案B: Three.js シーンオブジェクト自体を状態SSOTにする構成**
  - Undo/Redo の実装が困難になり、将来のJSONセーブ/ロード（`NFR-004`）やヘッドレスな単体テストが阻害される。

## Rationale and tradeoffs
- **利点**:
  - 仕様要件の `pnpm` / `Vite` / `Three.js` のみで完結し、バンドルサイズと学習コストが最小になる。
  - ドメインロジック（BFS塗りつぶし、座標スナップ、連続線分補間、Undo/Redo）をブラウザ/WebGPU・WebGLなしで高速にユニットテストできる。
  - 将来のセーブ/ロード追加時、`ProjectData` をそのままシリアライズ可能。
- **トレードオフ**:
  - DOM更新は手動イベント購読ベースになるため、UI要素の差分描画（アセットリスト再描画など）を `DES-COMP-005` 内で明示的に管理する必要がある。

## Consequences
- UIコンポーネントおよび Three.js ビューポートは `EditorStore` のイベント購読を通じて同期する。
- すべての編集操作は `EditorCommand` インターフェース経由で実行し、直接の状態書き換えを禁止する。
