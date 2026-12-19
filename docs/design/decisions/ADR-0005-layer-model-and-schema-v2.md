# ADR-0005: レイヤー別配置モデル、2バリアントマテリアル共有、および schemaVersion: 2

## Status
Accepted

## Context
レイヤー重ね描き要件（`R003:FR-001`〜`FR-007`, `R003:NFR-001`〜`NFR-003`）により、以下を同時に満たす設計が必要になった。
1. 同一座標 `(x, y, z)` に複数レイヤーのキューブを重ねて保持・編集できること。
2. アクティブレイヤー以外の表示中キューブを透明度60%（不透明度40%: `opacity * 0.4`）で表示しつつ、元アセットの不透明度や GLB 出力値を汚さないこと。
3. OPFS / JSON でレイヤー構造を永続化・入出力でき、既存の `schemaVersion: 1` データも破損させず移行できること。

## Decision
1. **レイヤー別配置マップ (`layerCubes: Map<LayerId, Map<CoordKey, AssetId>>`)**:
   - 従来の単一 `Map<CoordKey, AssetId>` を廃止し、レイヤーIDごとの独立配置マップで管理する。同一レイヤー内の1座標1キューブ制約を保ちながら、異レイヤー間の重ね描きを自然かつ O(1) で実現する。
2. **`(assetId, isDimmed)` の2バリアントマテリアル共有**:
   - `MaterialRegistry` で各 `CubeAsset` に対し通常マテリアルと非アクティブ透過マテリアル（`opacity * 0.4`, `transparent: true`, `depthWrite: false`）を保持する。
   - `CubeMeshManager` の `InstancedMesh` バケットキーを `${layerId}:${assetId}` とし、アクティブ不透明（`renderOrder: 0`）・非アクティブ透過（`renderOrder: 1`, `depthWrite: false`）・アクティブ半透明（`renderOrder: 2`, `depthWrite: false`）の描画順で同座標重畳時の視認性を優先確保する。
3. **`schemaVersion: 2` と `v1` 自動マイグレーション**:
   - OPFS / JSON 出力を `schemaVersion: 2`（`layers` 配列 + `layerId` 付き `cubes`）とし、読込時に `schemaVersion: 1` を検出した場合は自動的に単一デフォルトレイヤー（`id: 'layer-1'`, `name: 'Layer 1'`, `visible: true`）へ変換する。

## Alternatives considered
- **プロジェクト全体で1座標1キューブのまま `layerId` 属性だけ付ける案**:
  - 同座標に重ね描きできず、元要求（イラストソフトのような重ね描き）を満たせないため不採用。
- **アクティブ切替時に `CubeAsset.opacity` 自体を書き換える案**:
  - Undo 履歴や GLB 出力・JSON 保存に編集用透過状態が混入するリスクが高いため不採用。
- **`schemaVersion: 1` のまま任意フィールドを追加する案**:
  - スキーマ検証の明確性が下がり、旧バージョンと新バージョンの不変条件が曖昧になるため不採用。

## Consequences
- **Positive**:
  - アクティブレイヤー切替や「透過プレビュー一時OFF」トグルがマテリアル差し替えのみで高速に完了する。
  - `Eraser`（アクティブレイヤー限定）と `Pick`（表示中全レイヤー対象）のレイキャスト切替がバケットフィルタだけで実現できる。
  - 旧 `schemaVersion: 1` 保存データを失わずに継続利用できる。
- **Negative / Risks**:
  - `InstancedMesh` バケット数が最大 `レイヤー数 × アセット数` に増える（ただしキューブを1個以上配置したバケットのみ確保し、`O(1)` swap-remove を維持するため実用上の影響は限定的）。
