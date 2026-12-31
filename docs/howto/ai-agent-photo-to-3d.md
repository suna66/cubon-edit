# AI Agent Execution Playbook: 写真・画像から `cube-edit` で 3D モデルを作成する

> **対象読者:** このドキュメントは **AI エージェント自身** が実行手順書として読み、そのまま作業を遂行するための仕様・プロトコルです（対象 API: `window.cubeEdit` `v1.3.0`）。  
> ユーザーから「このドキュメントを見て `<画像>` から 3D モデルを作って」と指示されたら、以下の手順を **Step 0 → Step 6** の順に実行してください。

---

## 0. 基本原則（必守ルール）

1. **API 操作専用:** UI クリックではなく `http://localhost:5173` 上の `window.cubeEdit` JavaScript API のみでモデリングを行う。
2. **コード改変禁止:** この作業ではリポジトリのソースコード・`docs/design/`・`docs/qa/` を編集しない。一時スクリプト・スクリーンショット・ブラウザプロファイルは必ず `.runner/` 配下のみに置く。
3. **1 回 Undo 保証:** レイヤー作成・アセット作成・キューブ配置はすべて **単一の `window.cubeEdit.history.batch()`** 内にまとめ、1 回の Undo で生成全体を取り消せる状態を最終成果物にする。
4. **機械検証＋目視検証必須:** 生成後に必ず `inspect.checkIntegrity()` で浮遊・重複・未使用アセットを検証し、複数アングルから `await viewport.captureViews()` で画像を保存・視覚確認して、浮き・崩れ・向き違いを修正してから完了とする。
5. **未指定項目のデフォルト値（不要な質問を避け、自律進行する）:**
   - **プロジェクト名:** ユーザー指定がなければ画像ファイル名ベース（例: `room.jpg` → `"Room"`、`house.png` → `"House"`）
   - **グリッドサイズ:** ユーザー指定がなければ対象に応じて自動選定（単体小物 `16×16×16` / 室内・小ジオラマ `24×16×24` / 建物・屋外 `32×20×32`）
   - **保存先:** `await opfs.saveProject()` を必ず実行。ヘッドレスの一時プロファイルしか使えない環境では `io.exportJson()` も `.runner/` へ出力して案内する。

---

## Step 0: 画像読込とブラウザ接続

1. ユーザー指定の画像ファイルを読み込み、構図・物体配置・色味・高さ比率を観察する。
2. `http://localhost:5173` が起動しているか確認する（未起動ならユーザーに `pnpm --dir app dev` 起動を確認するか、許可された範囲で起動する）。
3. ブラウザ接続は次の優先順位で選択する：
   - **優先 1:** Chrome DevTools MCP が接続済みなら、既存ブラウザで `http://localhost:5173` を開いて実行する。
   - **優先 2:** MCP 未接続かつローカルで Playwright / Chromium（またはシステム Chrome）が使える場合、永続プロファイル（`.runner/pw-profile`）＋リモートデバッグポート（例: `9222`）付きで画面表示あり起動し、`connectOverCDP` で操作する（作業完了後も確認用にウィンドウを維持する）。
   - **優先 3:** 画面表示不可環境ではヘッドレス Playwright で実行し、OPFS 保存に加えて `io.exportJson()` 結果を `.runner/<name>.json` に保存する。

### 優先 2 の最小起動・接続例（macOS / ローカル Node）

Playwright 管理の Chromium バイナリが未導入・バージョン不一致の場合は、無断インストールせず既存のシステム Chrome（macOS 例: `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`）へフォールバックする。

```sh
# 1. バックグラウンド（デーモン）で Chrome を CDP ポート付き起動
mkdir -p .runner/pw-profile
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --user-data-dir="$PWD/.runner/pw-profile" --remote-debugging-port=9222 \
  --no-first-run --no-default-browser-check --window-size=1280,900 "http://localhost:5173"
```

```js
// 2. .runner/*.mjs から app/node_modules/playwright 経由で CDP 接続
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('../app/node_modules/playwright');

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = browser.contexts()[0].pages().find((p) => p.url().startsWith('http://localhost:5173'));
// ... page.evaluate(...) で window.cubeEdit を操作 ...
await browser.close(); // CDP 切断のみ（ブラウザウィンドウは確認用に維持）
```

---

## Step 1: API 仕様確認（必須）

モデリング開始前に必ずブラウザ上で以下を呼び、利用可能バージョン・制約・ガイドを確認する。

```js
const caps = window.cubeEdit.getCapabilities();
const gQuick = window.cubeEdit.getGuide('quickstart');
const gAssets = window.cubeEdit.getGuide('assets');
const gCubes = window.cubeEdit.getGuide('cubes');
const gInspect = window.cubeEdit.getGuide('inspect');
const gViewport = window.cubeEdit.getGuide('viewport');
```

- すべての API 呼び出しは `{ ok: true, data } | { ok: false, error }` を返す。必ず `res.ok` を検証し、失敗時はエラーコードを確認する。
- `project.create()`・`history.undo()/redo()`・非同期 API（`setTexture` / `captureScreenshot` / `captureViews` / `io.*` / `opfs.*`）は `history.batch()` の **外** で実行する。

---

## Step 2: 空間設計（座標系・構図・配色・形状）

実装前に内部で以下の設計表を確定する。

### 2-1. 座標系とカットアウェイ方針
- **右手 Y-up 座標系**（`1 cell = 1 unit`、有効整数座標 `0 <= axis < maxSize[axis]`）。
- **`isometric` 視点は `(+X, +Y, +Z)` から中心向き**、**`front` 視点は `+Z` から `-Z` 向き**：
  - **室内写真の場合:** `x = 0`（左壁）と `z = 0`（奥壁）の **2 面カットアウェイ** にし、`+X` 面と `+Z` 面は開放する（`isometric` / `front` / `top` いずれからも遮蔽されず、元写真の左右・奥行き配置とも一致しやすい）。
  - **屋外・建物・単体オブジェクトの場合:** 四方を開放し、正面が `+Z` を向くように配置する。

### 2-2. レイヤー構成
| シーン種別 | 推奨レイヤー構成（下から順） |
| --- | --- |
| 室内・部屋 | `Floor` / `Walls` / `Furniture` / `Props` |
| 建物・屋外マップ | `Ground` / `Buildings` / `Props` |
| 単体オブジェクト | `Base` / `Body` / `Details` |

### 2-3. `prism`（三角柱）の向き指定：`prismOrientation`（推奨）＆回転早見表
`v1.2.0` 以降は生 Euler 度数ではなく **`prismOrientation` セマンティック名** の指定を推奨する（`rotation` と排他、`shape: 'prism'` 必須）。  
基準 `(0, 0, 0)` の法線は 底 `-Y` / 上 `+Y` / 背 `-Z` / 左 `-X` / 斜辺 `(+1/√2, 0, +1/√2)`。

| `prismOrientation` | 用途・向き | 斜面の法線方向 | 対応 `rotation` (`XYZ`) |
| --- | --- | --- | --- |
| `corner+x+z` | 縦コーナー（`-X, -Z` が壁） | `(+X, +Z)` | `{ x: 0, y: 0, z: 0 }` |
| `corner+x-z` | 縦コーナー（`-X, +Z` が壁） | `(+X, -Z)` | `{ x: 0, y: 90, z: 0 }` |
| `corner-x-z` | 縦コーナー（`+X, +Z` が壁） | `(-X, -Z)` | `{ x: 0, y: 180, z: 0 }` |
| `corner-x+z` | 縦コーナー（`+X, -Z` が壁） | `(-X, +Z)` | `{ x: 0, y: 270, z: 0 }` |
| `slope+z` | 屋根・スロープ（`+Z` へ下る / `-Z` が高い） | `(0, +Y, +Z)` | `{ x: 0, y: 0, z: 90 }` |
| `slope-z` | 屋根・スロープ（`-Z` へ下る / `+Z` が高い） | `(0, +Y, -Z)` | `{ x: 0, y: 180, z: 90 }` |
| `slope+x` | 屋根・スロープ（`+X` へ下る / `-X` が高い） | `(+X, +Y, 0)` | `{ x: 270, y: 0, z: 0 }` |
| `slope-x` | 屋根・スロープ（`-X` へ下る / `+X` が高い） | `(-X, +Y, 0)` | `{ x: 90, y: 180, z: 0 }` |
| `invertedSlope+z` | 庇・張り出し（`+Z` 側へ下向き斜面） | `(0, -Y, +Z)` | `{ x: 0, y: 0, z: 270 }` |
| `invertedSlope-z` | 庇・張り出し（`-Z` 側へ下向き斜面） | `(0, -Y, -Z)` | `{ x: 0, y: 180, z: 270 }` |
| `invertedSlope+x` | 庇・張り出し（`+X` 側へ下向き斜面） | `(+X, -Y, 0)` | `{ x: 90, y: 0, z: 0 }` |
| `invertedSlope-x` | 庇・張り出し（`-X` 側へ下向き斜面） | `(-X, -Y, 0)` | `{ x: 270, y: 180, z: 0 }` |

### 2-4. ディテール設計ガイドライン
- **接地優先:** 床面は `y = 0`、床置きオブジェクトは `y = 1` から配置。ラグ・マットは `y = 0` の床タイル差し替え（インレイ）にして家具の浮きを防ぐ。
- **天井・吊り下げ物:** 全面天井は視界を塞ぐため避け、奥壁や左壁の廻り縁から 1 ブロック幅の細い梁を 1 本伸ばして接続し、浮遊ゼロと俯瞰視認性を両立する。
- **窓と昼光:** ビューポート背景がダーク（`#1b1e24`）のため、昼間の明るい窓に低不透明度を使うと暗く沈む。昼光窓は不透明の明色（例: `#ffffff` / `#eaf4fa`）で表現する。
- **質感・視認性:** 広い面（カーペット・掛け布団・石畳・木目・ブラインド）は `cubes.fillBox` の `pattern`（`checker` / `stripeX` / `stripeY` / `stripeZ`）＋明度差の小さい 2 トーンで質感を出す。引き出しは縦縞に潰れないよう水平方向のトーン差で段を分ける。
- **家具のローカル座標設計:** デスク・椅子・ランプなど向き修正や位置微調整が起きやすい家具は、ローカル原点 `(0, 0, 0)` 基準の配列で定義し、`cubes.set({ origin, rotateY, mirror, cubes })` や `cubes.moveBox()` を活用すると修正サイクルが速い。

---

## Step 3: 初期化と単一 `history.batch()` による生成

以下の構成で実装する（`check()` ヘルパーで全 API 戻り値の `ok` を厳密検証する）。

```js
const api = window.cubeEdit;

// 1. クリーン初期化
const init = api.project.create({
  size: { x: 24, y: 16, z: 24 },
  name: 'Room',
  includeDefaultAsset: false,
  dimInactiveLayers: false
});
if (!init.ok) throw new Error(init.error.message);

// 2. 全生成を 1 バッチに集約
const batch = api.history.batch(() => {
  const check = (res, label) => {
    if (!res.ok) throw new Error(`${label}: ${res.error.code} ${res.error.message}`);
    return res.data;
  };

  // レイヤー作成（初期 Layer 1 をリネーム + 追加レイヤーを select: false で作成）
  const floorId = check(api.layers.list(), 'layers.list')[0].id;
  check(api.layers.rename(floorId, 'Floor'), 'rename Floor');
  const wallsId = check(api.layers.create({ name: 'Walls', select: false }), 'create Walls').id;
  const furnId = check(api.layers.create({ name: 'Furniture', select: false }), 'create Furniture').id;
  const propsId = check(api.layers.create({ name: 'Props', select: false }), 'create Props').id;

  // アセット一括作成（v1.2.0+: createBatch -> { assets, byKey }）
  const { byKey: A } = check(
    api.assets.createBatch({
      carpetA: { name: 'Carpet Light', color: '#cabfa9', keys: { key0: 'floor' } },
      carpetB: { name: 'Carpet Subtle', color: '#c4b9a3', keys: { key0: 'floor' } },
      pillowSlope: { name: 'Pillow Slope', color: '#957859', shape: 'prism', prismOrientation: 'slope+z' }
    }, { select: false }),
    'assets.createBatch'
  );

  // 配置プリミティブを用途別に使い分ける:
  // - cubes.fillBox       : 床・壁・直方体（pattern: 'checker'|'stripeX'|'stripeY'|'stripeZ' + altAssetId 対応）
  // - cubes.fillHollowBox : 外壁・囲い・箱型構造
  // - cubes.drawLine      : 屋根の棟・梁・斜め構造・電線・枝
  // - cubes.copyBox       : 窓・柱・同型家具の複製（mirror / rotateY / autoCreateVariants 対応）
  // - cubes.moveBox       : 配置済みパーツの原子的な移動・回転・別レイヤー移動
  // - cubes.set           : 細かいアクセントやローカル座標家具の配置（origin / mirror / rotateY 対応）
  check(api.cubes.fillBox({
    layerId: floorId,
    min: { x: 0, y: 0, z: 0 },
    max: { x: 23, y: 0, z: 23 },
    assetId: A.carpetA.id,
    pattern: 'checker',
    altAssetId: A.carpetB.id
  }), 'floor');

  // 例: ローカル座標で定義した小物を origin + rotateY 指定で配置
  check(api.cubes.set({
    layerId: propsId,
    origin: { x: 4, y: 6, z: 2 },
    rotateY: 0,
    cubes: [
      { x: 0, y: 0, z: 0, assetId: A.pillowSlope.id }
    ]
  }), 'local prop');

  // 未使用アセットが残らないよう掃除（任意）
  check(api.assets.pruneUnused(), 'pruneUnused');

  return { ok: true };
}, { label: 'Generate 3D Model from Photo' });
```

> 接続先が古い `v1.0.0` / `v1.1.0` の場合は `getCapabilities().data.apiVersion` を確認し、未対応メソッドは `assets.create` / `duplicate` / `cubes.set` へフォールバックする。

---

## Step 4: 機械整合性チェック・多角度撮影・自己検品（必須）

### 4-1. 構造整合性の機械診断（`inspect.checkIntegrity`）
撮影前に必ず `inspect.checkIntegrity()` を実行し、浮遊クラスタ・レイヤー間座標重複・未使用アセットがゼロ（`isClean: true`）であることを確認する。

```js
// 室内 2 面カットアウェイの例（x=0, z=0 の壁面と y=0 の床を支持面とする）
// 斜め梁・3D drawLine を含む場合は connectivity: 18（平面斜め）または 26（3D 対角）を指定可
const diag = api.inspect.checkIntegrity({
  groundY: 0,
  anchorAxes: ['minX', 'minZ'],
  connectivity: 6
});
if (!diag.ok || !diag.data.isClean) {
  console.warn('Integrity issues:', diag.ok ? diag.data : diag.error);
}
```

### 4-2. 多角度一括撮影（`viewport.captureViews`）
最低でも以下の **4〜5 視点** を `await viewport.captureViews(views)` で一括撮影し、PNG を `.runner/shots/` へ保存して画像を読み込み、元写真と比較検証する。

```js
const shots = await api.viewport.captureViews([
  { name: '01_isometric', preset: 'isometric', width: 1024, height: 768, includeGrid: false },
  { name: '02_top', preset: 'top', width: 1024, height: 768, includeGrid: false },
  { name: '03_front', preset: 'front', width: 1024, height: 768, includeGrid: false },
  {
    name: '04_photo_match',
    camera: { position: { x: 2.2, y: 7.2, z: 22.8 }, target: { x: 13.5, y: 6.4, z: 4.5 }, fov: 68 },
    width: 1024,
    height: 768,
    includeGrid: false
  },
  {
    name: '05_detail_closeup',
    frameBounds: { min: { x: 1, y: 0, z: 1 }, max: { x: 11, y: 9, z: 9 }, padding: 1.2 },
    width: 1024,
    height: 768,
    includeGrid: false
  }
]);
// shots.data.views は [{ name, dataUrl, width, height, camera: { position, target, fov } }] を返す。
// frameBounds や preset で自動算出された v.camera を起点に photo_match 用のカメラを微調整できる。
```

必要に応じて以下を併用する：
- 座標方向が紛らわしい場合: `showAxes: true`（原点 `(0,0,0)` に X=赤 / Y=緑 / Z=青 を表示）
- 暗い色パーツの輪郭や透過窓を確認したい場合: `background: '#ffffff'` または `background: 'transparent'`

### 自己検品チェックリスト（1 つでも NG があれば修正して再撮影）
- [ ] `inspect.checkIntegrity()` で `isClean: true`（浮遊・レイヤー重複・未使用アセット 0）か
- [ ] `prism` の斜面向き・左右反転ミスがないか
- [ ] 元写真の主要パーツ（位置関係・左右・奥行き・高さ比・家具の向き）が再現できているか
- [ ] 細かい構造（引き出し・窓格子・屋根勾配・小物）が潰れず判別できるか

> **修正時の注意:** 修正を加える場合は、古い状態へパッチを積み重ねず **`project.create()` から修正版スクリプトを丸ごと再実行** すること。これにより最終成果物が常に **「1 回の Undo で全体が戻るクリーンな 1 バッチ」** に保たれる。

---

## Step 5: Undo 検証と保存

最終版の見た目確認が通ったら、以下を実行して完了を確認する。

```js
// 1. 1 回 Undo / Redo 整合確認
const before = api.project.getInfo().data.totalCubeCount;
const u = api.history.undo();
const afterUndo = api.project.getInfo().data.totalCubeCount; // 0 であること
const r = api.history.redo();
const afterRedo = api.project.getInfo().data.totalCubeCount; // before と一致すること

// 2. 見栄えのよい角度へ戻してから OPFS 保存（64x64 サムネイル生成も兼ねる）
api.viewport.setCameraPreset('isometric');
const saved = await api.opfs.saveProject();
```

- `saved.ok === true` および `api.project.getInfo().data.isDirty === false` を確認する。
- ヘッドレス実行等で永続ブラウザを残さない場合は `await api.io.exportJson({ includeTextures: true })` を `.runner/<name>.json` へ保存する。

---

## Step 6: ユーザーへの完了報告フォーマット

最終応答では以下を簡潔に報告する。

1. **プロジェクト情報:** プロジェクト名・サイズ・総キューブ数・`inspect.checkIntegrity()` 結果・OPFS 保存結果（プロジェクト ID / `isDirty: false`）・1 回 Undo 検証結果
2. **レイヤー別配置概要:** 各レイヤー名・キューブ数・配置した主な構造物
3. **使用アセット一覧:** カテゴリ別のアセット名・形状（`cube` / `prism` と `prismOrientation` / 回転）・カラー
4. **視覚検証と修正内容:** 確認した視点・スクリーンショットのパス・初回版から修正したポイント
