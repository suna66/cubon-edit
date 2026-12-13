# ADR-0003 React + Tailwind CSS / daisyUI UI層とスタンドアロン Three.js (WebGPU) の組み合わせ採用
- Status: accepted
- Related design IDs: `DES-ARCH-001`, `DES-COMP-004`, `DES-COMP-005`

## Context
仕様改訂により、UI層に `React` + `Tailwind CSS` + `daisyUI`（ダークテーマ固定）を採用しつつ、3D描画は `React Three Fiber (R3F)` を使わず `Three.js` をスタンドアロンで利用すること、およびレンダラとして `WebGPURenderer`（WebGPU優先＋WebGL2フォールバック）を用いることが確定した。既存の `ADR-0001` では「UIフレームワーク不使用」としていたため、UI層と3D描画層の責務境界を再定義する必要がある。

## Decision
1. **UI層**: `React` + `Tailwind CSS` + `daisyUI`（`data-theme="dark"`）を採用し、4領域UI・モーダル・トースト通知・フォーム状態を宣言的コンポーネントで管理する。
2. **3D描画層**: `React Three Fiber` は採用せず、`ThreeViewport`（`three/webgpu` の `WebGPURenderer` 使用）をスタンドアロンモジュールとして維持し、React 側の `ViewportHost` コンポーネントが提供する `<div ref={...}>` に対して `useEffect` でマウント／アンマウントする。
3. **状態橋渡し**: React コンポーネントは `useSyncExternalStore` で `EditorStore` / `GridController` を購読し、`ThreeViewport` は `EditorStore` / `GridController` の差分イベントを直接購読する（React の再レンダー周期から 3D描画ループを切り離す）。

## Alternatives
- **代替案A: Vanilla TypeScript + 生DOM（`ADR-0001` 原案継続）**
  - 依存が最小である一方、複雑なパネル・ダイアログ・プロパティ同期の記述量が増え、仕様確定事項（React + Tailwind CSS + daisyUI）に反する。
- **代替案B: React Three Fiber (`@react-three/fiber`) を用いた宣言的3Dシーン管理**
  - React ツリーと統合しやすいが、R3F 不使用の仕様制約に反するほか、`WebGPURenderer` の非同期 `init()`・カスタム `OrbitControls` ボタン切替・アセット単位 `InstancedMesh` swap-remove 等の低レベル制御が間接化される。

## Rationale and tradeoffs
- **利点**:
  - React の宣言的UI管理・`daisyUI` ダークテーマコンポーネントを活用しつつ、既存の純粋TSドメインコア（`EditorStore`, `ToolEngine`, `GridController`）と `ThreeViewport` をほぼそのまま活かせる。
  - React 再レンダーが `Three.js` の毎フレーム描画や `InstancedMesh` の高頻度差分更新を阻害しない。
- **トレードオフ**:
  - React `<StrictMode>` の二重マウント／アンマウントに耐えられるよう、`ThreeViewport.mount()` の非同期 `await renderer.init()` と `dispose()` 間の `disposed` ガード管理が必要になる。
  - `react` / `react-dom` / `tailwindcss` / `daisyui` および `three/webgpu` により初回バンドルサイズが増大する。

## Consequences
- `AppShell` / `HeaderMenu` / `AssetPanel` / `PropertyPanel` / `NewProjectDialog` / `ToastRegion` を React コンポーネントとして設計・実装する（`DES-COMP-005`）。
- `ThreeViewport` は非同期 `mount(): Promise<boolean>` と冪等な `dispose()` 契約を持つ（`DES-COMP-004`）。
