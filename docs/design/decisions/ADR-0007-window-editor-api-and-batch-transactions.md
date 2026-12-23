# ADR-0007: ブラウザグローバル操作 API (`window.cubeEdit`) とトランザクション集約 (`CompositeCommand`)

## Status
Accepted

## Context
AI エージェントが写真などの入力情報をもとに `cube-edit` 上へ分類アセット・色分け・任意テクスチャ付きのボクセルマップを自動生成・反復修正できるよう、操作 API を追加する要件（`R005:FR-001`〜`FR-010`, `R005:NFR-001`〜`NFR-005`）が確定した。設計にあたり以下の 3 点を決定する必要がある。
1. 純クライアントサイド SPA である `cube-edit` に対し、AI エージェントが最も安定かつ低摩擦に接続できる公開方式と将来拡張性。
2. ブラウザ不要の高速自動テスト（Vitest）と本番ブラウザ実行（Three.js / OPFS / React）を両立するモジュール境界。
3. AI が複数コマンド（アセット作成＋地面・壁・岩の一括配置等）でマップを生成した際、既存の Undo 履歴上限（50 件）を圧迫せず、人間が 1 回の Undo で取り消せる仕組みおよび途中失敗時の原子性保証。

## Decision
1. **本番常時公開の `window.cubeEdit` ＋ 純粋 JSON 契約**:
   - 本番ビルドを含め常時 `window.cubeEdit` を公開し、Playwright MCP / Chrome DevTools MCP / ブラウザスクリプトから追加サーバーなしで直接呼び出せるようにする。
   - すべての操作 API の応答は `{ ok: true, data } | { ok: false, error: { code, message, details? } }` の構造化形式とし、入出力を JSON シリアライズ可能データ中心に統一する（テクスチャのバイナリ入力・GLB 出力を除く）。これにより、将来 MCP サーバーやローカル HTTP/WebSocket ブリッジを追加する場合も薄いトランスポートアダプタだけでそのまま接続できる。
   - セキュリティ境界として、テクスチャ入力は Base64 / Data URL / `Uint8Array` / `Blob` のみ許可し、外部 URL からの `fetch` は一切禁止する。
2. **DI ベースの純粋ファサード層 (`EditorApi`, `DES-COMP-007`) の分離**:
   - 操作 API のロジック・検証・形状プリミティブ・トランザクション制御を `app/src/core/`（または独立した `api` モジュール）配下の純粋 TypeScript クラス `EditorApi` として実装し、`EditorStore` / `TextureAssetManager` / `GridController` / `ViewportApiAdapter` / `ProjectJsonCodec` / `GlbExporter` / `OpfsProjectRepository` を依存注入する。
   - `window.cubeEdit` への公開・アンマウント時クリーンアップおよび `ThreeViewport` 参照の登録／解除のみを `EditorProvider` / `ViewportHost` (`DES-COMP-005`) が担う。
3. **`CompositeCommand` と `EditorStore` トランザクションによる `history.batch`**:
   - `EditorStore` に `beginTransaction(label)` / `commitTransaction()` / `rollbackTransaction()` と、複数 `EditorCommand` を 1 つに束ねる `CompositeCommand` を追加する。
   - `history.batch(fn, { label })` は同期編集操作をトランザクション内で実行し、成功時は 1 件の `CompositeCommand` として Undo スタックへ積む（`undo()` は逆順、`execute()` は正順、`dispose()` は全子コマンドを解放してテクスチャ参照カウントの対称性を維持）。
   - 途中で検証エラーまたは例外が発生した場合は実行済み子コマンドを逆順に `undo()` および `dispose()` して開始前状態へ完全ロールバックする。

## Alternatives considered
- **専用 MCP サーバー／ローカル WebSocket ブリッジを今回同梱する案**:
  - 静的ホスティング環境での利用や Playwright / Chrome DevTools MCP からの即時利用に対して構成が過剰に重くなるため今回スコープ外とし、将来接続可能な純粋 JSON 契約の設計のみを先行担保した。
- **DOM クリック・マウスドラッグの自動化（UI 操作エミュレーション）のみで運用する案**:
  - 1 セルずつの配置ではトークン消費・実行時間が膨大になり、カメラ角度や UI レイアウト変更で容易に破綻するため不採用。
- **トランザクション失敗時にスナップショット全複製でロールバックする案**:
  - `64×64×64` マップのディープコピーおよびテクスチャ参照カウントの再同期コスト・バグリスクが高いため、既存 `EditorCommand` の逆順 `undo()` + `dispose()` を活用する `CompositeCommand` 方式を採用した。

## Consequences
- **Positive**:
  - 既存の `EditorStore` を単一の真実の源（Single Source of Truth）として維持したまま、API 操作が React UI・3D ビューポート・Undo/Redo・Dirty 状態へ自動同期される。
  - ブラウザなしで全 API 契約・厳格検証・`batch` ロールバック・テクスチャ参照カウント対称性を Vitest で網羅テストできる。
  - 将来の MCP / CLI ブリッジ追加時にドメイン・検証ロジックを再利用でき、二重実装を防げる。
- **Negative / Risks**:
  - `history.batch` 内では非同期操作（`assets.setTexture`, `opfs.*`, `io.*`, `viewport.captureScreenshot`）を実行できない制約が生じる（同期編集操作に限定して明示エラーとする）。
  - React `<StrictMode>` の二重マウント時に `window.cubeEdit` の公開／クリーンアップ順序を誤ると参照が消えるリスクがあるため、所有インスタンス一致チェック付きでクリーンアップする必要がある。
