# AI Agent Execution Playbook: 写真・画像から `cube-edit` で 3D モデルを作成する

> **対象読者:** このドキュメントは **AI エージェント自身** が実行手順書として読み、そのまま作業を遂行するための仕様・プロトコルです。  
> ユーザーから「このドキュメントを見て `<画像>` から 3D モデルを作って」と指示されたら、以下の手順を **Step 0 → Step 6** の順に実行してください。

---

## 0. 基本原則（必守ルール）

1. **API 操作専用:** UI クリックではなく `http://localhost:5173` 上の `window.cubeEdit` JavaScript API のみでモデリングを行う。
2. **コード改変禁止:** この作業ではリポジトリのソースコード・`docs/design/`・`docs/qa/` を編集しない。一時スクリプト・スクリーンショット・ブラウザプロファイルは必ず `.runner/` 配下のみに置く。
3. **1 回 Undo 保証:** レイヤー作成・アセット作成・キューブ配置はすべて **単一の `window.cubeEdit.history.batch()`** 内にまとめ、1 回の Undo で生成全体を取り消せる状態を最終成果物にする。
4. **目視検証必須:** 生成後に必ず複数アングルから `await viewport.captureScreenshot()` で画像を保存・視覚確認し、浮き・崩れ・向き違いを修正してから完了とする。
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
   - **優先 2:** MCP 未接続かつローカルで Playwright / Chromium が使える場合、永続プロファイル（例: `.runner/pw-profile`）＋リモートデバッグポート付きで画面表示あり起動し、`connectOverCDP` で操作する（作業完了後も確認用にウィンドウを維持する）。
   - **優先 3:** 画面表示不可環境ではヘッドレス Playwright で実行し、OPFS 保存に加えて `io.exportJson()` 結果を `.runner/<name>.json` に保存する。

---

## Step 1: API 仕様確認（必須）

モデリング開始前に必ずブラウザ上で以下を呼び、利用可能バージョン・制約・ガイドを確認する。

```js
const caps = window.cubeEdit.getCapabilities();
const gQuick = window.cubeEdit.getGuide('quickstart');
const gAssets = window.cubeEdit.getGuide('assets');
const gCubes = window.cubeEdit.getGuide('cubes');
const gViewport = window.cubeEdit.getGuide('viewport');
```

- すべての API 呼び出しは `{ ok: true, data } | { ok: false, error }` を返す。必ず `res.ok` を検証し、失敗時はエラーコードを確認する。
- `project.create()`・`history.undo()/redo()`・非同期 API（`setTexture` / `captureScreenshot` / `io.*` / `opfs.*`）は `history.batch()` の **外** で実行する。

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

### 2-3. `prism`（三角柱）回転早見表（Euler `XYZ` 度数）
基準 `(0, 0, 0)` の法線は 底 `-Y` / 上 `+Y` / 背 `-Z` / 左 `-X` / 斜辺 `(+1/√2, 0, +1/√2)`。

| 用途・向き | 斜面の法線方向 | `rotation` (`XYZ`) |
| --- | --- | --- |
| 縦コーナー（`-X, -Z` が壁） | `(+X, +Z)` | `{ x: 0, y: 0, z: 0 }` |
| 縦コーナー（`-X, +Z` が壁） | `(+X, -Z)` | `{ x: 0, y: 90, z: 0 }` |
| 縦コーナー（`+X, +Z` が壁） | `(-X, -Z)` | `{ x: 0, y: 180, z: 0 }` |
| 縦コーナー（`+X, -Z` が壁） | `(-X, +Z)` | `{ x: 0, y: 270, z: 0 }` |
| 屋根・スロープ（`+Z` へ下る / `-Z` が高い） | `(0, +Y, +Z)` | `{ x: 0, y: 0, z: 90 }` |
| 屋根・スロープ（`-Z` へ下る / `+Z` が高い） | `(0, +Y, -Z)` | `{ x: 0, y: 180, z: 90 }` |
| 屋根・スロープ（`+X` へ下る / `-X` が高い） | `(+X, +Y, 0)` | `{ x: 270, y: 0, z: 0 }` |
| 屋根・スロープ（`-X` へ下る / `+X` が高い） | `(-X, +Y, 0)` | `{ x: 90, y: 180, z: 0 }` |

### 2-4. ディテール設計ガイドライン
- **接地優先:** 床面は `y = 0`、床置きオブジェクトは `y = 1` から配置。ラグ・マットは `y = 0` の床タイル差し替え（インレイ）にして家具の浮きを防ぐ。
- **天井・吊り下げ物:** 全面天井は視界を塞ぐため避け、奥壁や左壁の廻り縁から 1 ブロック幅の細い梁を伸ばして接続し、浮遊ゼロと俯瞰視認性を両立する。
- **窓と昼光:** ビューポート背景がダーク（`#1b1e24`）のため、昼間の明るい窓に低不透明度を使うと暗く沈む。昼光窓は不透明の明色（例: `#e3f1f8` / `#f7f9fa`）で表現する。
- **質感・視認性:** 広い面（掛け布団・石畳・木目）は明度差の小さい 2 トーンで質感を出す。引き出しやブラインドは縦縞に潰れないよう水平方向のトーン差で段を分ける。

---

## Step 3: 初期化と単一 `history.batch()` による生成

以下の構成で実装する（`check()` ヘルパーで全 API 戻り値の `ok` を厳密検証する）。

```js
const api = window.cubeEdit;

// 1. クリーン初期化（v1.1.0 オプション使用）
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
  const baseLayerId = check(api.layers.list(), 'layers.list')[0].id;
  check(api.layers.rename(baseLayerId, 'Floor'), 'rename Floor');
  const wallsId = check(api.layers.create({ name: 'Walls', select: false }), 'create Walls').id;
  const furnId = check(api.layers.create({ name: 'Furniture', select: false }), 'create Furniture').id;
  const propsId = check(api.layers.create({ name: 'Props', select: false }), 'create Props').id;

  // アセット作成（同材質の向き違いは assets.duplicate(id, patch) で派生）
  // 配置には用途別にプリミティブを使い分ける:
  // - cubes.fillBox       : 床・壁・直方体パーツ
  // - cubes.fillHollowBox : 外壁・囲い・箱型構造
  // - cubes.drawLine      : 屋根の棟・梁・斜め構造・電線・枝
  // - cubes.copyBox       : 窓・柱・同型家具・複数棟の複製（既定 skipEmpty: true）
  // - cubes.set           : 細かいアクセント・パターン・小物

  return { ok: true };
}, { label: 'Generate 3D Model from Photo' });
```

> もし接続先が `v1.0.0`（`includeDefaultAsset` 未対応）の場合は、従来通り `project.create({ size, name })` の後に `layers.setDimInactive(false)` を呼び、バッチ内で初期 `asset-1` を削除して掃除する。

---

## Step 4: 多角度スクリーンショット撮影と自己検品（必須）

生成後、最低でも以下の **4〜5 視点** から `await viewport.captureScreenshot({ width: 1024, height: 768, includeGrid: false })` を撮影し、画像を読み込んで元写真と比較検証する。

1. `viewport.setCameraPreset('isometric')` — 全体の立体構成・バランス
2. `viewport.setCameraPreset('top')` — 間取り・隙間・対称性・梁の干渉
3. `viewport.setCameraPreset('front')` — 正面の高さ比・窓や扉の位置
4. **元写真再現アングル** — `viewport.setCamera({ position, target })` で元写真の撮影位置に近い視点から比較
5. **細部クローズアップ** — デスク・屋根・小物など複雑な箇所の寄り確認

必要に応じて以下を併用する：
- 座標方向が紛らわしい場合: `captureScreenshot({ showAxes: true })`（原点 `(0,0,0)` に X=赤 / Y=緑 / Z=青 を表示）
- 暗い色パーツの輪郭や透過窓を確認したい場合: `captureScreenshot({ background: '#ffffff' })` または `background: 'transparent'`

### 自己検品チェックリスト（1 つでも NG があれば修正して再撮影）
- [ ] 宙に浮いたブロックがないか（床・壁・支持梁へ確実に接続されているか）
- [ ] `prism` の斜面向き・左右反転ミスがないか
- [ ] 元写真の主要パーツ（位置関係・左右・奥行き・高さ比）が再現できているか
- [ ] 細かい構造（引き出し・窓格子・屋根勾配・小物）が潰れず判別できるか
- [ ] 未使用アセットや不要なゴミブロックが残っていないか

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
- ヘッドレス実行等で永続ブラウザを残さない場合は `await api.io.exportJson({ includeTextures: true })` をファイルへ保存する。

---

## Step 6: ユーザーへの完了報告フォーマット

最終応答では以下を簡潔に報告する。

1. **プロジェクト情報:** プロジェクト名・サイズ・総キューブ数・OPFS 保存結果（プロジェクト ID / `isDirty: false`）・1 回 Undo 検証結果
2. **レイヤー別配置概要:** 各レイヤー名・キューブ数・配置した主な構造物
3. **使用アセット一覧:** カテゴリ別のアセット名・形状（`cube` / `prism` と回転）・カラー
4. **視覚検証と修正内容:** 確認した視点・スクリーンショットのパス・初回版から修正したポイント
