# BUG-001 Verification notes

## Diagnostics actually executed
| Check | Environment | Observed result | Evidence |
|---|---|---|---|
| `three-viewport.ts` / `ViewportHost.tsx` / `styles.css` 静的解析 | ローカルワークスペース | `setPixelRatio(min(dpr, 2))` と `setSize(w, h, false)` が使われている一方、`renderer.domElement` へ CSS `width`/`height` 指定が欠落していることを確認 | `app/src/viewport/three-viewport.ts:113-116, 563`, `app/src/ui/ViewportHost.tsx:88-89` |
| `three.webgpu.js` `WebGPURenderer.setSize` 実装確認 | `app/node_modules/three` (`three@0.187.0`) | `updateStyle === false` 時は `domElement.width/height` 属性のみ変更し `domElement.style` を変更しないことを確認 | `three.webgpu.js:21780-21796` |
| 修正後ユニット・UIテスト (`pnpm --dir app test`) | Vitest + happy-dom | **Passed**（11ファイル / 35テスト通過。`applyViewportCanvasStyle` テスト含む） | Vitest 実行ログ（2026-12-13） |
| 修正後型チェック (`pnpm --dir app run typecheck`) | `tsc --noEmit` | **Passed**（エラー 0） | TypeScript 実行ログ（2026-12-13） |
| 修正後本番ビルド (`pnpm --dir app run build`) | Vite 8.4.2 | **Passed**（`tsc --noEmit && vite build` 成功） | Vite ビルドログ（2026-12-13） |

## Checks not performed
- 実ブラウザ（macOS Retina / WebGPU）を起動しての初期表示中央配置・`AxisGizmo` 表示位置・マウスクリック/ホバー一致の実画面目視確認（本セッションでは未実施）。

## Post-fix verification plan
1. `app/src/viewport/three-viewport.ts` 修正後、`pnpm --dir app test`、`pnpm --dir app run typecheck`、`pnpm --dir app run build` を実行しすべてパスすることを確認する。
2. `ThreeViewport.mount()` が `domElement.style.display = 'block'`・`width = '100%'`・`height = '100%'` を付与することをユニットテストで確認する（または DOM スタイル確認）。
3. `pnpm --dir app dev` を用いて実ブラウザ（HiDPI 環境）で初期表示の中央配置、`AxisGizmo` 位置、マウスホバー／配置の一致、およびリサイズ追従を確認する。

## mk-qa handoff
- Reproduction conditions: HiDPI（`devicePixelRatio >= 2`）のデスクトップブラウザで `cube-edit` を初期表示する。
- Failure mode: `<canvas>` が CSS サイズ指定なしで `dpr` 倍サイズ描画され、マップ大枠キューブがビューポート右下へズレて表示される。
- Requirements and expected results: `FR-001` / `FR-002` / `AC-001` — 初期表示およびリサイズ・新規作成後に、境界キューブが中央3Dビューポート領域の中央に表示され、`AxisGizmo` が右下隅に収まる。
- Regression test candidates: HiDPI 環境での初期中央配置、リサイズ時の追従、3Dグリッド上でのマウスカーソル位置と配置セルの一致。
- Open decisions: なし。

## Remaining risks
- 実ブラウザ（WebGPU バックエンド）での `OrbitControls` および `AxisGizmo` との組み合わせ確認は、コード修正後の実ブラウザテストにて確定させる必要がある。
