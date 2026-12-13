# ADR-0004: OPFS プロジェクト単位ディレクトリ永続化と JSON/glb 入出力パイプライン

## Status
Accepted

## Context
セーブ・ロードおよびエクスポート・インポート要件（`R002:FR-001`〜`FR-008`, `R002:NFR-001`〜`NFR-004`）により、以下を同時に満たす永続化・入出力アーキテクチャが必要になった。
1. ブラウザ内永続ストレージとして OPFS を利用し、最大 `64×64×64` マップ・複数テクスチャ（各最大 5MB）・`64×64` サムネイルを保存・一覧表示・ロード・削除できること。
2. プロジェクトの外部共有・再編集用に JSON Export/Import（テクスチャ Base64 埋め込み ON/OFF 選択、厳格スキーマ検証）を提供すること。
3. 外部3Dツール・ゲームエンジン連携用に glb Export（1キューブ = `1.0 unit`、Y-up 右手系、マテリアル・`key0`〜`key5` メタデータ付き）を提供すること。

## Decision
1. **OPFS プロジェクト単位ディレクトリ＋テクスチャバイナリ分離保存**:
   - OPFS 内に `projects/<projectId>/`（`project.json`、`thumbnail.png`、`textures/<storageFile>`）を配置し、テクスチャは Base64 化せず元バイナリファイルとして分離保存する。
   - OPFS 非対応環境では IndexedDB フォールバックを行わず、セーブ/ロードのみ無効化＋通知し、JSON/glb の Export/Import を継続利用可能とする。
2. **JSON Export/Import スキーマ v1 と全面中止バリデーション**:
   - `schemaVersion: 1` を必須とし、構文・危険キー・サイズ範囲・`assetId` 参照整合・埋め込みテクスチャ（Base64/MIME/5MB/デコード）を検証する。1件でも違反があれば Import を全面中止して既存状態を維持する。
   - テクスチャ未埋め込み（ファイル名のみ）JSON は単色（テクスチャなし）として復元し、未読み込みファイル名一覧を警告通知する。
3. **glb Export における同一アセット単位メッシュ結合と `extras` 出力**:
   - Three.js 標準の `GLTFExporter`（`binary: true`）とジオメトリ結合（`mergeGeometries`）を用い、同一アセットを参照する全キューブを 1 メッシュへ結合して出力する。
   - `key0`〜`key5` は `userData` 経由で glTF `extras` へ付与する。

## Alternatives considered
- **OPFS に 1 プロジェクト 1 JSON（Base64 埋め込み）で保存**:
  - 実装は単純だが、5MB テクスチャを複数持つ場合にファイルサイズが約 1.33 倍へ肥大化し、一覧表示やセーブ/ロード時の文字列変換・メモリ負荷が高いため不採用。
- **JSON Import 時に不正キューブのみスキップして部分読み込み**:
  - 破損データや参照不整合がサイレントに混入するリスクがあるため不採用。
- **glb Export を 1 キューブ 1 ノードとして個別出力**:
  - 大規模マップで数千〜数万ノードになり外部ビューアやゲームエンジンでの描画負荷が著しく悪化するため不採用。

## Consequences
- **Positive**:
  - OPFS 保存・ロード時のメモリ効率が高く、`project.json` だけで軽量にプロジェクト一覧を取得できる。
  - `OpfsProjectRepository` / `ProjectJsonCodec` / `GlbExporter` を `DES-COMP-006` としてドメインコア（`EditorStore`）から分離するため、単体テスト（仮想 OPFS モック・JSON ラウンドトリップ・glb バイナリ検証）が容易になる。
  - glb 出力がアセット単位結合されるため、外部ゲームエンジンでのドローコール数が最小限に抑えられる。
- **Negative / Risks**:
  - `TextureAssetManager` が `ObjectURL` に加えて元バイナリ `Blob` を参照カウント連動で保持する必要がある（履歴上限50件＋参照カウント解放でメモリリークを抑止）。
  - WebGPU レンダラ環境での `64×64` サムネイル取得は描画直後のタイミング制御が必要であり、取得失敗時のフォールバック表示を組み込む必要がある。
