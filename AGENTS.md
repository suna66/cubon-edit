# AGENTS.md

## Project Overview

Web ベースの 3D キューブ（ボクセル）レベルエディタ（クライアントサイド SPA）。  
主要スタック: `pnpm` / `Vite 8` / `TypeScript 7` / `React 19` / `Tailwind CSS 4` + `daisyUI 5` / `Three.js`（`three/webgpu` スタンドアロン利用、`React Three Fiber` 不使用）/ `Vitest` + `happy-dom` + `@testing-library/react` + `Playwright` / Cloudflare Workers Static Assets。

## Language

- **Conversation:** 日本語（Japanese）
- **Docs / artifacts:** 日本語（`AGENTS.md`, `docs/spec/`, `docs/design/`, `docs/qa/`, `docs/reverse/`）
- **UI copy:** 英語固定（`app/src/i18n/en.ts`）

## Directory Layout

- `app/src/` — アプリケーション本体（`model/`, `core/`, `io/`, `viewport/`, `ui/`, `i18n/`）
- `app/tests/` — Vitest テスト群（`tests/**/*.test.{ts,tsx}`）
- `docs/design/` — 設計正本（SSOT：`overview.md` および機能別 `<feature>.md`）
- `docs/spec/` — 変更要求チケット（一時作業用。完了後は承認のうえ削除）
- `docs/qa/` — E2E / 手動 QA ケース定義（テーブル形式）
- `.runner/` — `mk-tester` のローカル実行ログ・スクリーンショット出力先（`.gitignore` 除外済み）

## Commands

以下は `app/package.json` および `README.md` に定義されているコマンド（**documented**；本ファイル作成時点では未実行。専用 Linter および GitHub Actions CI 設定は未構成）。

```sh
pnpm --dir app install     # 依存パッケージ導入
pnpm --dir app dev         # 開発サーバー起動（http://localhost:5173, --strictPort）
pnpm --dir app typecheck   # TypeScript 型チェック（tsc --noEmit）
pnpm --dir app test        # 単体・コンポーネントテスト実行（vitest run）
pnpm --dir app build       # 型チェック + 本番ビルド（tsc --noEmit && vite build）
pnpm --dir app preview     # ビルド成果物プレビュー
pnpm --dir app deploy      # Cloudflare Workers デプロイ（cf deploy：明示承認必須）
```

## Project-Specific Conventions & Safety

- すべてのパッケージ操作・ビルド・テストはリポジトリルートから `pnpm --dir app <script>` で実行する。
- 3D 描画は `Three.js` をスタンドアロン利用し、`React Three Fiber` は導入しない。`app/src/viewport/`（`three/webgpu`）と `app/src/io/glb-exporter.ts`（`three`）間の形状・回転計算は `app/src/viewport/geometry-factory.ts` を共有する。
- UI 表示文言はハードコードせず `app/src/i18n/en.ts` 経由で参照する。
- `pnpm --dir app deploy` による Cloudflare Workers へのデプロイ、および `docs/reverse/`・`docs/spec/` の削除は明示的なユーザー承認なしに実行しない。
- 一般的な開発規約・セキュリティ・テスト・TypeScript ルールは `.agents/rules/` に従う。

## QA / Test Environment (`mk-tester`)

- **Base URL:** `http://localhost:5173`（`pnpm --dir app dev`、ポート 5173 固定）
- **認証 / 外部環境:** 認証なし・バックエンドなし（完全クライアントサイド動作のため資格情報不要）
- **状態隔離:** ローカル永続化はブラウザ OPFS を使用するため、E2E 実行時は使い捨てブラウザプロファイル（またはテスト前後での OPFS 初期化）を使用する。
- **証跡管理:** 実行ログ・スクリーンショットは `.runner/` 配下のみへ出力し、Git へ追跡させない（`.gitignore` に `/.runner/` 記載確認済み）。
