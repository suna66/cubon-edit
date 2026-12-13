# CHG-0002 WebGPUレンダラ・React + Tailwind CSS / daisyUI UI層・立体グリッドおよびツール挙動の反映
- Approval: confirmed（仕様完成度 Level 3 の改訂版およびユーザーによる設計変更提案承認に基づく）
- Rationale:
  1. 3D描画環境要件の更新に伴い、`WebGLRenderer` から `three/webgpu` の `WebGPURenderer`（WebGL2自動フォールバック内蔵）へ移行する。
  2. UI技術制約の確定（`React` + `Tailwind CSS` + `daisyUI` ダークテーマ固定、`Three.js` スタンドアロン連携・`React Three Fiber` 不使用）に伴い、UI層を React コンポーネント構成へ再設計する。
  3. ユーザー承認に基づき、直近で実装・確定した操作改善（Pick 後の自動 Brush 切替、1unit厚みの立体3Dグリッド層表示、Eraser の現在グリッド層限定削除）を設計書へ反映する。
- Requirement IDs or labels (no specification paths or links): `FR-002`, `FR-004`, `FR-008`, `FR-013`, `FR-014`, `NFR-003`, `NFR-004`, 前提・既存制約（WebGPU対応、React + Tailwind CSS + daisyUI、Three.js スタンドアロン / React Three Fiber 不使用）
- Affected design IDs and paths:
  - `DES-ARCH-001` (`docs/design/architecture.md`)
  - `DES-COMP-002` (`docs/design/components/editor-core.md`)
  - `DES-COMP-004` (`docs/design/components/three-viewport.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - `ADR-0001` (`docs/design/decisions/ADR-0001-tech-stack-and-state-architecture.md`)
  - `ADR-0003` (`docs/design/decisions/ADR-0003-react-ui-with-standalone-threejs.md`)
  - トレーサビリティ一覧 (`docs/design/README.md`)

## Before and after
- **Before (`CHG-0001`)**:
  - UI層: Vanilla TypeScript + 標準DOM/CSS（UIフレームワーク不使用）
  - 3D描画層: `three` (`WebGLRenderer`)、単層平面グリッドライン
  - ツール詳細: `Pick` は選択後も `Pick` 維持、`Eraser` は3D空間上の任意高さのヒットキューブを削除
- **After (`CHG-0002`)**:
  - UI層: `React` + `Tailwind CSS` + `daisyUI`（`data-theme="dark"` 固定）、`useSyncExternalStore` によるストア購読と `ViewportHost` Ref 経由のスタンドアロン `ThreeViewport` 連携
  - 3D描画層: `three/webgpu` (`WebGPURenderer` 非同期 `init()` + WebGL2 自動フォールバック、`disposed` ガード、`AxisGizmo` の Top-Left Y-down 座標対応)、1unit厚みの立体3Dグリッド層＋外周強調フレーム
  - ツール詳細: `Pick` でのアセット選択後に自動で `Brush` へ切替、`Eraser` の削除および赤ホバー判定を現在アクティブなグリッド層上に限定

## Impact analysis
- **データ・ドメインコアへの影響**: `DES-DATA-001`〜`DES-DATA-003`、`DES-COMP-001`、`DES-COMP-003` の純粋 TypeScript 構造は変更せずそのまま維持できる。
- **既存実装とのギャップ（実装移行が必要）**: 現行 `app/` のコードベースは `WebGPURenderer`・立体3Dグリッド・`Pick`→`Brush`・`Eraser` 層限定までは反映済みだが、UI層（`app/src/ui/`, `app/package.json`, `app/src/styles.css`）はまだ Vanilla TypeScript + 生DOM/CSS のため、後続の `/mk-implement` で React + Tailwind CSS + daisyUI 構成へ移行する必要がある。
- **互換性・リスク**:
  - React `<StrictMode>` の開発時二重マウントに対応するため、`ThreeViewport.mount()` の非同期 `init()` と `dispose()` 間の `disposed` ガードを維持すること。
  - `three/webgpu` と React + Tailwind + daisyUI の導入により JS バンドルサイズが増加するため、必要に応じてビルド設定・チャンク分割を検討すること。

## Open questions
- なし（ただし、`Pick` 後の自動 `Brush` 切替・立体3Dグリッド詳細・`Eraser` の層限定ルールについては、必要に応じ仕様書の `FR-008`, `FR-004`, `FR-013` へも後続で補記整合することを推奨）。

## Implementation notes
- `app/` を React + Tailwind CSS + daisyUI へ移行する際は、`src/model/`・`src/core/`・`src/viewport/` の既存モジュールとテストを極力そのまま保ち、`src/ui/`・`src/main.tsx`・ビルド設定のみを差し替えること。
- `ViewportHost` では `useRef<HTMLDivElement>` に対して `useEffect` 内で `ThreeViewport` を `mount()` / `dispose()` し、ストア購読は React 側の再レンダーを経由させず直接 `ThreeViewport` メソッドへ接続すること。
