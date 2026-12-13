# ADR-0002 アセット単位のInstancedMeshとマテリアル共有による描画設計
- Status: accepted
- Related design IDs: `DES-DATA-002`, `DES-COMP-004`

## Context
プロジェクト最大サイズは `64×64×64`（最大262,144セル）であり、通常の操作で `60fps` 目安・`100ms` 以内応答（`NFR-001`）が求められる。また、アセットの色・不透明度・テクスチャを変更した際にマップ上の同アセットの全キューブへ即座に反映する必要がある（`FR-009`）。さらに不透明度 `0〜100%` の半透明キューブ（`FR-009`）も扱う。

## Decision
1. ジオメトリ（`1×1×1` `BoxGeometry`）を全キューブで共有し、**`CubeAsset` ごとに1つの `MeshStandardMaterial` と1つの `THREE.InstancedMesh`** を割り当てる。
2. インスタンス削除時は末尾要素を空き位置へ移動する swap-remove（`O(1)`）を行い、全再構築を避ける。
3. `opacity < 100` のアセットは `transparent = true`, `depthWrite = false`, `renderOrder = 1` とし、不透明アセット（`renderOrder = 0`）の後に描画する。

## Alternatives
- **代替案A: 配置キューブ1個ごとに個別の `THREE.Mesh` を生成**
  - 実装は単純だが、数千〜数万個配置時に draw call が激増し `60fps` 維持（`NFR-001`）が困難になる。
- **代替案B: 全キューブを単一のカスタムチャンクメッシュ（面カリング付き）へ結合**
  - 描画速度は最高だが、アセットごとのテクスチャ・不透明度変更や個別キューブ削除時のメッシュ再生成コスト・実装複雑度が初回実装に対して過大になる。

## Rationale and tradeoffs
- **利点**:
  - Draw call 数が「配置キューブ総数」ではなく「アセット種類数」に比例するため、数万キューブ規模でも高速に描画できる。
  - アセットのプロパティ変更時は対応する1つの `Material` を更新するだけでマップ全体へ即時反映される。
  - `Raycaster` が返す `instanceId` と `CoordKey` の双方向マップにより、Eraser/Pick のヒット判定も `O(1)` で行える。
- **トレードオフ**:
  - `InstancedMesh` は同一アセット内の半透明インスタンス間でのカメラ距離ソートを行わないため、同一半透明アセットが重なった際に一部描画順の前後が入れ替わる可能性がある（`注意点` として認識し、不透明キューブとの分離 `renderOrder` で主要アーティファクトを防ぐ）。

## Consequences
- `CubeMeshManager` (`DES-COMP-004`) はアセット単位の動的容量拡張（2の累乗倍増）と `instanceToCoord` / `coordToLocation` マッピングを保守する責務を持つ。
