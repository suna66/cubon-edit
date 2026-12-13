# BUG-001 Investigation

## Status
Investigated (Plan ready / Awaiting execution approval)

## Reported symptoms
プロジェクトの初期表示時に、中央3Dレベル表示エリアの大枠のキューブ（プロジェクト境界ワイヤーフレームおよび3Dグリッド）が中央ではなく右下に寄って表示される。

## Expected behavior and authority
- **FR-001 / FR-002 / AC-001**（初期起動時の3D空間表示）および **DES-COMP-004**（`ThreeViewport`）に基づき、初期プロジェクト（`16×16×16`）の境界ボックスおよびアクティブ3Dグリッドは中央3Dレベル表示エリア（`<main>` 領域）の中央を注視点として画面中央に表示され、右下に `AxisGizmo` が収まるべきである。

## Actual behavior and impact
- 初期表示時、マップ全体の境界ボックス（中心 `(maxX/2, maxY/2, maxZ/2)`）が中央3Dビューポート領域の右下に表示される。
- さらに同要因により、`ThreeViewport.pickTargets()` が `domElement.getBoundingClientRect()` を参照する際のキャンバス表示領域も `devicePixelRatio` 倍（Retina 環境で2倍）にズレるため、レイキャスト座標ずれおよび右下 `AxisGizmo` の画面外クリッピングを引き起こす恐れがある。

## Environment and reproduction
- Platform/version/configuration: macOS（ユーザー環境: HiDPI / Retina ディスプレイ想定、`devicePixelRatio = 2`）、`three@0.187.0`（`WebGPURenderer`）、`Vite` + `React` + `Tailwind CSS`。
- Reproduction steps:
  1. `pnpm --dir app dev` 等でアプリを起動する。
  2. 初期表示された中央の3Dレベル表示エリアを確認する。
- Frequency: HiDPI（`devicePixelRatio > 1`）環境で初回表示時から常時発生すると考えられる。
- Reproduced by agent: No（エージェントによる実ブラウザ HiDPI 目視再現は未実施。ソースコードと `three.webgpu.js` 実装の静的解析で挙動を確認）

## Evidence
1. `app/src/viewport/three-viewport.ts:113` で `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));` を設定している（macOS Retina 等では `2`）。
2. `app/src/viewport/three-viewport.ts:563` の `handleResize()` で `this.renderer.setSize(width, height, false);`（第3引数 `updateStyle = false`）を呼び出している。
3. `three.webgpu.js` の `WebGPURenderer.setSize(width, height, updateStyle)`（21780〜21802行目）は、`updateStyle === false` の場合 `this.domElement.width = Math.floor(width * this._pixelRatio)` および `height` 属性のみを設定し、`this.domElement.style.width` / `this.domElement.style.height` を設定しない。
4. `app/src/viewport/three-viewport.ts:116`（`this.container.appendChild(renderer.domElement)`）、`app/src/ui/ViewportHost.tsx:88-89`（`<main className="... overflow-hidden"><div ref={hostRef} className="w-full h-full" /></main>`）、および `app/src/styles.css` のいずれにも `<canvas>` の CSS サイズ（`width: 100%; height: 100%; display: block;`）を指定するスタイルが存在しない。
5. CSS 上で `width`/`height` が未指定の置換要素（`<canvas>`）は属性サイズ（`2W × 2H` px）をそのままレイアウトサイズとして描画され、親 `<main>` の `overflow-hidden`（`W × H` px、左上原点）で右・下が切り抜かれる。その結果、3Dシーン中央（キャンバス内座標 `(W, H)`）が `<main>` の **右下隅 `(W, H)`** に位置する。
6. 一方、`setProjectSize()`（`app/src/viewport/three-viewport.ts:360-374`）および `rebuildBoundsBox()`（`414-422`）では、境界ボックス中心も `controls.target` も共に `(x/2, y/2, z/2)` に設定されており、3Dカメラの注視自体はキャンバス中心と一致している。

## Root cause hypotheses
| Hypothesis | Supporting evidence | Disconfirming evidence / next check | Status |
|---|---|---|---|
| H1: `setSize(w, h, false)` により `canvas` 属性サイズが `dpr` 倍（2倍）になる一方、`canvas` に CSS `width: 100%; height: 100%` が設定されておらず `<main>` の `overflow-hidden` 内で右下へはみ出している | `three-viewport.ts:113, 563`、`three.webgpu.js:21780-21796`、`ViewportHost.tsx:88-89`、`styles.css` の全コード事実と、「大枠キューブが右下に見える」症状が数学的に完全一致 | 実ブラウザ HiDPI 環境で修正前後を比較して確認する | Primary / Probable |
| H2: `OrbitControls.target` や `boundsBoxObj.position` がオフセットしている | なし | `setProjectSize`（364-373行）と `rebuildBoundsBox`（420行）がどちらも `(x/2, y/2, z/2)` を指しており中央一致している | Disconfirmed |
| H3: `AxisGizmo.render()` の `setViewport` がメインシーン描画へ残存している | `axis-gizmo.ts:75-79` で `setViewport` を変更している | 同79行目で `(0, 0, width, height)` へ戻しており、`three-viewport.ts:573-576` も毎フレーム `setViewport(0, 0, width, height)` と `setScissorTest(false)` を明示設定している | Disconfirmed |

## Cause assessment
- Confidence: Probable（静的コード解析および `three.webgpu.js` の実装確認により H1 のメカニズムは確実性が高いが、エージェントによる実ブラウザ HiDPI での再現・スクリーン確認は未実施のため `Probable` とする）
- Reasoning and limitations: `setPixelRatio(2)` + `setSize(w, h, false)` + `<canvas>` CSS サイズ未指定の組み合わせにより、Retina 環境では確実に `<canvas>` の表示サイズがコンテナの 2 倍になり中心点が右下へ移動する。修正後に実ブラウザ上で中央表示と `AxisGizmo`・クリック座標の一致を目視確認する必要がある。

## Questions / confirmations
- なし（仕様上・設計上の曖昧さはなく、純粋な実装欠陥として修正方針を確定できる）。

## Investigation history
- 2026-12-13 10:05: 報告受領。`app/src/viewport/three-viewport.ts`、`app/src/viewport/axis-gizmo.ts`、`app/src/ui/ViewportHost.tsx`、`app/src/styles.css`、および `three.webgpu.js` の `WebGPURenderer.setSize` を調査。H2・H3 を棄却し、H1（`setSize(..., false)` 下での `<canvas>` CSS サイズ未指定）を主要原因と特定。
