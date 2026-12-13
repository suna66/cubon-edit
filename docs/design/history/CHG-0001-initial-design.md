# CHG-0001 初期設計作成
- Approval: confirmed（仕様完成度 Level 3・設計着手可能の確定状態およびユーザーからの新規設計作成指示に基づく）
- Rationale: cube-edit Web 3Dレベルエディタの初回実装スコープ全体を対象に、実装着手に必要な L1 アーキテクチャ、L2 モジュール・データ・UI設計、および描画・ツールアルゴリズムに関する L3 詳細設計を整備する。
- Requirement IDs or labels (no specification paths or links): `FR-001`〜`FR-015`, `NFR-001`〜`NFR-004`
- Affected design IDs and paths:
  - `DES-ARCH-001` (`docs/design/architecture.md`)
  - `DES-DATA-001`, `DES-DATA-002`, `DES-DATA-003` (`docs/design/data/project-model.md`)
  - `DES-COMP-001`, `DES-COMP-002`, `DES-COMP-003` (`docs/design/components/editor-core.md`)
  - `DES-COMP-004` (`docs/design/components/three-viewport.md`)
  - `DES-COMP-005` (`docs/design/components/ui-layout.md`)
  - `ADR-0001` (`docs/design/decisions/ADR-0001-tech-stack-and-state-architecture.md`)
  - `ADR-0002` (`docs/design/decisions/ADR-0002-threejs-rendering-and-material-sharing.md`)
  - トレーサビリティ一覧 (`docs/design/README.md`)

## Before and after
- **Before**: 設計ドキュメントは未作成（`docs/design/` 不在）。
- **After**: `docs/design/` 配下にシステムアーキテクチャ、データモデル、コア/3D/UIコンポーネント設計、ADR 2件、および要件トレーサビリティ表を新設した。

## Impact analysis
- 実装コードは未着手であるため既存コードへの破壊的影響はなし。
- 仕様要件 `FR-001`〜`FR-015` および `NFR-001`〜`NFR-004` のすべてを `DES-*` 設計要素へマッピングした。

## Open questions
- なし（初回実装範囲に関する設計判断はすべて確定済み）。

## Implementation notes
- 実装時は `EditorStore`（純粋TS）→ `ToolEngine` / `GridController` → `ThreeViewport` → `UILayout` の順にボトムアップで実装・単体テストを行うと検証しやすい。
- `TextureAssetManager` の `ObjectURL` 参照カウント管理と、ドラッグストローク終了時の `window.pointerup` / `blur` フォールバックを確実に実装すること。
- `Save` / `Load` ボタンは UI レイアウト上に無効化状態（`Coming Soon`）として配置するのみとし、保存・読込処理は実装しないこと。
