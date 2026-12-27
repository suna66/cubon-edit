# AI に写真・画像から 3D ボクセルモデルを作らせる操作ガイド（How-to）

この資料は、写真・イラスト・間取り図などを参考に、AI エージェントが `cube-edit` の外部操作 API（`window.cubeEdit` `v1.1.0`）を使って 3D ボクセルモデルを自動生成・目視検証・保存するまでの実践手順をまとめたものです。

---

## 1. 事前準備

### 1-1. ローカル開発サーバーの起動
リポジトリルートから `cube-edit` を起動します（ポート `5173` 固定）。

```sh
pnpm --dir app dev
```

ブラウザで `http://localhost:5173` を開くと、ページマウント中に `window.cubeEdit` が公開されます。

### 1-2. AI からブラウザを操作する手段
AI エージェントが `http://localhost:5173` 上で JavaScript を実行するには、次のいずれかを使います。

| 手段 | 特徴 | OPFS 保存の扱い |
| --- | --- | --- |
| **Chrome DevTools MCP**（推奨） | 普段使いの Chrome に直接接続でき、そのまま画面確認・手動編集できる | 接続中ブラウザのプロファイルへそのまま保存 |
| **Playwright（永続プロファイル＋画面表示あり）** | MCP 未接続環境でも利用可能。`--user-data-dir=.runner/pw-profile` 等で起動 | 指定した永続プロファイル内へ保存（ウィンドウを閉じても維持） |
| **Playwright（ヘッドレス一時実行）** | 自動バッチ生成・画像確認向け | 終了時にプロファイルが破棄されるため、`io.exportJson()` / `io.exportGlb()` の併用を推奨 |

### 1-3. 参考画像の準備
- リポジトリ内またはローカルパスに参考画像（例: `room.jpg`、`house.png`）を置き、AI にファイルパスを伝えて画像を読み取らせます。
- 写真が斜めアングルの場合、「どの壁をカットアウェイ（開放）して見やすくするか」をプロンプトで指定すると仕上がりが安定します。

---

## 2. 全体のワークフロー（5 ステップ）

AI には以下の 5 段階を踏ませると、崩れ・浮き・座標ミスを最小化できます。

```mermaid
flowchart LR
  S1["1. API 仕様確認<br/>getCapabilities / getGuide"] --> S2["2. 写真解析・設計<br/>サイズ・軸・レイヤー・配色"]
  S2 --> S3["3. 一括生成<br/>history.batch()"]
  S3 --> S4["4. 多角度スクショ検証<br/>captureScreenshot()"]
  S4 -->|崩れ・浮きあり| S3
  S4 -->|OK| S5["5. 保存・書き出し<br/>opfs.saveProject / exportGlb"]
```

1. **API 仕様の自己取得**
   - 最初に `window.cubeEdit.getCapabilities()` と `getGuide('quickstart')`、`getGuide('assets')`、`getGuide('viewport')` を読ませます。
   - `v1.1.0` からは `prism` の基準法線・回転早見表や全 6 カメラプリセットの視点方向がガイドに含まれているため、ソースコードを読まずに正確な向きを設計できます。
2. **写真の空間解析とボクセル設計**
   - 写真内の要素を **構造（床・壁・窓） / 大型オブジェクト（家具・建物） / 小物（照明・家電・植栽）** に分解し、グリッド座標と色（`#rrggbb`）へ落とし込みます。
3. **`history.batch()` による一括生成**
   - `project.create({ size, name, includeDefaultAsset: false, dimInactiveLayers: false })` でクリーンに初期化したうえで、レイヤー作成・アセット作成・配置を 1 つの `history.batch()` にまとめます。
   - これにより、生成後に 1 回の Undo（`Ctrl/Cmd+Z`）で全体を取り消せ、途中エラー時も自動ロールバックされます。
4. **多角度スクリーンショットによる自己検証と修正**
   - `isometric`・`top`・`front` に加え、**元の写真に近いカメラ視点**（`viewport.setCamera({ position, target })`）や寄りの視点から `await viewport.captureScreenshot()` で PNG を撮影し、AI 自身に画像を視認させます。
   - 浮き・めり込み・向き違い・配色コントラスト不足を見つけたら修正して再撮影します。
5. **保存・エクスポート**
   - `await window.cubeEdit.opfs.saveProject()` でローカル保存し、必要に応じて `io.exportJson()`（共有・別ブラウザへの Import 用）や `io.exportGlb()`（Blender / ゲームエンジン向け）を出力します。

---

## 3. そのまま使えるプロンプトテンプレート

### 最短プロンプト（AI 向け実行手順書を参照させる）
AI エージェント専用の実行手順書 [ai-agent-photo-to-3d.md](ai-agent-photo-to-3d.md) を用意しているため、普段は次の 1 行だけで指示できます。

```text
docs/howto/ai-agent-photo-to-3d.md を見て、<写真ファイル名（例: room.jpg）> から 3D モデルを作って
```

サイズやプロジェクト名を指定したい場合だけ追記します：

```text
docs/howto/ai-agent-photo-to-3d.md を見て、house.jpg からサイズ 32x20x32・プロジェクト名 "MyHouse" で 3D モデルを作って
```

### テンプレート A: 室内の写真から 3D ボクセルジオラマを作る

```text
<写真ファイル名（例: room.jpg）> を参考に、ブラウザで http://localhost:5173 を開き、
画面クリックではなく JavaScript の `window.cubeEdit` API を使って 3D ボクセルで室内を再現してください。

手順:
1. 最初に `window.cubeEdit.getCapabilities()` と `getGuide('quickstart')` / `getGuide('assets')` / `getGuide('viewport')` を読んで座標系・prism 回転・カメラ方向を確認する
2. 以下の条件で作成する
   - プロジェクト名: "Room"、サイズ: 24 x 16 x 24
   - `project.create({ size, name, includeDefaultAsset: false, dimInactiveLayers: false })` で初期化する
   - `isometric` 視点から室内全体が見えるよう、左壁（x=0）と奥壁（z=0）の 2 面カットアウェイ構成にする
   - レイヤー分け: `Floor` / `Walls` / `Furniture` / `Props` に分けて配置する
   - 斜面表現（枕・掛け布団の垂れ・ランプシェード等）には `prism` を活用する
3. レイヤー作成・アセット作成・配置はすべて 1 回の `window.cubeEdit.history.batch()` でまとめ、1 回の Undo で元に戻せるようにする
4. 作成後、`isometric` / `top` / `front` および元写真に近い室内視点から `await viewport.captureScreenshot({ width: 1024, height: 768 })` で見た目を確認し、浮き・向き違い・潰れがあれば修正する（必要に応じて `showAxes: true` で軸方向を確認する）
5. 完了したら `await opfs.saveProject()` で保存し、使用したアセット一覧と配置の概要を報告してください
```

### テンプレート B: 屋外・建物の写真から 3D ボクセルマップを作る

```text
<写真ファイル名（例: village.jpg）> を参考に、http://localhost:5173 の `window.cubeEdit` API で 3D ボクセルマップを作成してください。

条件:
- サイズ: 32 x 20 x 32（プロジェクト名: "<任意の名称>"）
- `includeDefaultAsset: false`・`dimInactiveLayers: false` で初期化
- レイヤー分け: `Ground` / `Buildings` / `Props`
- 三角屋根や斜面は `prism` と `assets.duplicate(id, patch)` を活用して向き違いアセットを効率よく作る
- 棟・電線・斜めの枝などは `cubes.drawLine`、同じ窓や建物パーツの複製には `cubes.copyBox` を活用する
- 生成処理は単一の `history.batch()` にまとめる
- `isometric` / `top` / `front` / `back` から `captureScreenshot()` で確認し、崩れや浮きを修正後に `opfs.saveProject()` で保存する
```

### テンプレート C: 既存モデルのブラッシュアップ・部分修正

```text
現在 http://localhost:5173 に開いているモデルを、<写真ファイル名> と見比べて改善してください。

手順:
1. `project.getInfo()` と `layers.list()` で現在状態を確認し、`isometric` / `top` / 対象パーツ寄りの視点で `captureScreenshot({ showAxes: true })` を撮って現状を把握する
2. 気になった点（プロポーション、色味、浮き、ディテール不足）を 3〜5 点リストアップする
3. 修正は `history.batch()` でまとめて適用し、再撮影して改善前後を比較確認する
4. 問題なければ `opfs.saveProject()` で上書き保存して変更点を報告する
```

---

## 4. 写真から綺麗に仕上げるコツ（実戦ノウハウ）

### 4-1. 座標系とカットアウェイ方向
`cube-edit` は **右手 Y-up 座標系（1 セル = 1 unit）** です。各カメラプリセットは次の方向からプロジェクト中心を見ます。

| プリセット | カメラ位置側 | 画面上の見え方 |
| --- | --- | --- |
| `isometric` | `(+X, +Y, +Z)` | **`x = 0` が左奥の壁、`z = 0` が右奥の壁**。`+X`・`+Z` を開放すると室内全体が見渡せる |
| `front` | `+Z`（`-Z` 向き） | **`x = 0` が画面左、`z = 0` が正面奥**。写真の正面構図と一致させやすい |
| `back` | `-Z`（`+Z` 向き） | 背面確認用 |
| `left` / `right` | `-X` / `+X` | 左右側面からの浮き・段差確認用 |
| `top` | `+Y` 真上 | 間取り・家具の隙間・対称性チェックに最適 |

### 4-2. グリッドサイズの目安
| 対象 | 推奨サイズ（`x × y × z`） | 特徴 |
| --- | --- | --- |
| 家具・小物・キャラ単体 | `16 × 16 × 16` | 軽量で輪郭がくっきりする |
| 1 部屋・小ジオラマ（写真再現） | `24 × 16 × 24` | 引き出し・窓枠・枕など細部と全体感のバランスが最良 |
| 複数建物・街並み | `32 × 20 × 32` 〜 `48 × 24 × 48` | 引きの風景向け（最大 `64 × 64 × 64`） |

### 4-3. `prism`（三角柱）回転早見表
`prism` は回転 `{ x: 0, y: 0, z: 0 }` で底 `-Y`・上 `+Y`・背 `-Z`・左 `-X`・斜辺 `(+X, +Z)` です。代表的な向きは次の回転（Euler `XYZ` 度数）でそのまま使えます。

| 作りたい形状 | 斜面の向き | `rotation` (`XYZ`) |
| --- | --- | --- |
| 縦コーナー（左奥 `-X, -Z` が壁） | `(+X, +Z)` | `{ x: 0, y: 0, z: 0 }` |
| 縦コーナー（左手前 `-X, +Z` が壁） | `(+X, -Z)` | `{ x: 0, y: 90, z: 0 }` |
| 縦コーナー（右手前 `+X, +Z` が壁） | `(-X, -Z)` | `{ x: 0, y: 180, z: 0 }` |
| 縦コーナー（右奥 `+X, -Z` が壁） | `(-X, +Z)` | `{ x: 0, y: 270, z: 0 }` |
| 屋根・スロープ（`+Z` 側へ下る） | `(0, +Y, +Z)` | `{ x: 0, y: 0, z: 90 }` |
| 屋根・スロープ（`-Z` 側へ下る） | `(0, +Y, -Z)` | `{ x: 0, y: 180, z: 90 }` |
| 屋根・スロープ（`+X` 側へ下る） | `(+X, +Y, 0)` | `{ x: 270, y: 0, z: 0 }` |
| 屋根・スロープ（`-X` 側へ下る） | `(-X, +Y, 0)` | `{ x: 90, y: 180, z: 0 }` |

向き違いのアセットは `assets.duplicate(baseId, { name: 'Roof North', rotation: { x: 0, y: 180, z: 90 } })` のように 1 行で派生させると、色やカスタムキー・テクスチャを引き継いだまま簡潔に作れます。

### 4-4. 写真再現でよくある視覚の落とし穴と対策
- **天井ファンや照明が宙に浮いて見える**: 全面天井を貼ると `top` / `isometric` から室内が見えなくなります。奥壁の廻り縁から中央へ 1 ボクセル幅の細い天井梁を伸ばして接続すると、視界を遮らず浮きも解消できます。
- **半透明の窓が夜のように暗くなる**: デフォルトのビューポート背景がダーク（`#1b1e24`）のため、`opacity: 50` 等の窓ガラスは背後が透けて暗く見えます。昼光シーンでは明るい不透明色（`#e3f1f8` 等）で表現するか、`captureScreenshot({ background: '#e8f2f8' })` / `'transparent'` で確認してください。
- **3 段引き出しやブラインドが模様として潰れる**: 取っ手を全段同じ列に並べると縦縞に見えます。段ごとに明暗 2 トーンの水平ストライプを使うと、少ないボクセル数でも段差がくっきり伝わります。
- **床ラグやマットで家具が 1 段浮く**: マットを `y = 1` に載せると上の椅子が `y = 2` に浮いてしまいます。床面 `y = 0` のタイルを差し替えて面一（インレイ）にすると自然な接地になります。

---

## 5. AI が使う最小スクリプト雛形（`v1.1.0`）

```js
const api = window.cubeEdit;

// 1. クリーン初期化（初期アセットなし・全レイヤー不透明表示）
api.project.create({
  size: { x: 24, y: 16, z: 24 },
  name: 'Room',
  includeDefaultAsset: false,
  dimInactiveLayers: false
});

// 2. 1 回の Undo で戻せるバッチ生成
const res = api.history.batch(() => {
  const floorId = api.layers.list().data[0].id;
  api.layers.rename(floorId, 'Floor');
  const wallsId = api.layers.create({ name: 'Walls', select: false }).data.id;
  const furnId = api.layers.create({ name: 'Furniture', select: false }).data.id;

  const carpet = api.assets.create({ name: 'Carpet', color: '#c9beaa' }).data.id;
  const wall = api.assets.create({ name: 'Wall', color: '#c9bbae' }).data.id;
  const slopeS = api.assets.create({
    name: 'Slope South',
    color: '#7d858c',
    shape: 'prism',
    rotation: { x: 0, y: 0, z: 90 }
  }).data.id;
  const slopeW = api.assets.duplicate(slopeS, {
    name: 'Slope West',
    rotation: { x: 90, y: 180, z: 0 }
  }).data.id;

  api.cubes.fillBox({ layerId: floorId, min: { x: 0, y: 0, z: 0 }, max: { x: 23, y: 0, z: 23 }, assetId: carpet });
  api.cubes.fillBox({ layerId: wallsId, min: { x: 0, y: 1, z: 0 }, max: { x: 0, y: 14, z: 23 }, assetId: wall });
  api.cubes.drawLine({ layerId: furnId, from: { x: 4, y: 1, z: 4 }, to: { x: 8, y: 1, z: 4 }, assetId: slopeS });
  api.cubes.copyBox({ sourceLayerId: furnId, targetLayerId: furnId, min: { x: 4, y: 1, z: 4 }, max: { x: 8, y: 1, z: 4 }, offset: { x: 0, y: 0, z: 4 } });
  return { ok: true, slopeW };
}, { label: 'Generate Scene' });

// 3. 見た目・軸方向チェック
api.viewport.setCameraPreset('isometric');
const shot = await api.viewport.captureScreenshot({
  width: 1024,
  height: 768,
  background: '#1b1e24',
  showAxes: true
});

// 4. OPFS 保存（必要なら io.exportJson / io.exportGlb も実行）
if (res.ok && shot.ok) {
  await api.opfs.saveProject({ name: 'Room' });
}
```

---

## 6. トラブルシューティング

| 症状 | 原因 | 対策 |
| --- | --- | --- |
| 非アクティブレイヤーが半透明で薄く見える | `dimInactiveLayers` の既定値が `true` | `project.create({ ..., dimInactiveLayers: false })` または `layers.setDimInactive(false)` を呼ぶ |
| `history.batch()` 内で `INVALID_ARGUMENT` が返る | `project.create()`・`undo/redo`・非同期 API（`setTexture` / `captureScreenshot` / `io.*` / `opfs.*`）はバッチ内禁止 | 初期化と撮影・保存は `batch()` の外で実行する |
| 生成後に別ブラウザを開いたら OPFS に保存されていない | OPFS はブラウザプロファイル単位で隔離されている | 同じプロファイルで開くか、`io.exportJson()` で書き出して対象ブラウザの `Home -> Import JSON` から読み込む |
| スクショの軸方向が分かりにくい | カメラ角度だけで `X/Z` を判断している | `captureScreenshot({ showAxes: true })` で原点 `(0, 0, 0)` の X(赤) / Y(緑) / Z(青) 軸を表示して確認する |
| `cubes.copyBox` で元領域と重ねたら崩れないか心配 | 重複コピー時の読み書き競合 | `copyBox` は元領域をスナップショットしてから適用するため重複でも安全。既存ブロックを残したい場合は既定の `skipEmpty: true`、空セルで上書き消去したい場合のみ `skipEmpty: false` を指定する |
