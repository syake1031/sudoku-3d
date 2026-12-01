# 立体数独 3D (デモ)

スマホのブラウザで遊べる立体（3次元）数独です。ビルド不要の静的サイトです。

## ルール

N×N×N の立方体のすべてのマスに 1〜N を入れます。

- **3×3×3**: X・Y・Z どの方向の列（3マス）にも 1〜3 が1つずつ入る
- **4×4×4**: 上記に加えて、どの軸のどの断面（4×4）でも 2×2 ブロックに 1〜4 が1つずつ入る

問題は毎回ランダム生成され、解が1つだけになることをソルバーで確認しています。

## 操作

- ドラッグで回転 / ピンチで拡大縮小 / マスをタップで選択
- 下部の断面図（X / Y / Z 軸 + 層番号）でもマスを選択・入力
- 「断面のみ」で選んだ層だけを表示、「間隔」スライダーでマスの間隔を調整
- 重複する数字は赤で表示。進行状況は端末に自動保存

## 起動

```bash
python3 -m http.server 8000
```

ブラウザで http://localhost:8000 を開きます（ES モジュールのため file:// では動きません）。
GitHub Pages で公開すればスマホから直接遊べます。

## PWA（ホーム画面に追加）

HTTPS で公開したページを開き、ホーム画面に追加するとアプリのように全画面で起動し、オフラインでも遊べます。

- **iPhone / iPad (Safari)**: 共有ボタン →「ホーム画面に追加」
- **Android (Chrome)**: メニュー →「ホーム画面に追加」または「アプリをインストール」

ファイルを更新したときは `sw.js` の `VERSION` を上げてください（古いキャッシュが入れ替わります）。
更新は次回起動時に反映されます。

## iOS アプリ版

[Capacitor](https://capacitorjs.com) で iOS アプリにしています（`ios/`）。アプリ版のみ Google AdMob の広告が表示されます。

- 画面上部のバナー広告
- 問題クリア後の全画面広告（90秒以上あけて表示）
- ヒントは短い動画広告を見ると使える（Web 版は広告なしで使える）

Mac での実機テスト・App Store 提出の手順は [docs/IOS_RELEASE.md](docs/IOS_RELEASE.md)、掲載文・スクリーンショットは `store/` にあります。

```bash
npm install
```

```bash
npm run ios
```

## 構成

- `index.html`, `style.css` — 画面
- `js/app.js` — 3D 表示（three.js）と UI
- `js/sudoku.js` — ルール・ソルバー・問題生成（DOM 非依存）
- `js/ads.js`, `js/ads-config.js` — 広告（アプリ版のみ）と広告 ID の設定
- `privacy.html` — プライバシーポリシー
- `ios/` — iOS アプリ（Capacitor）、`scripts/build.mjs` — アプリ用に `www/` を作る
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA 設定・オフラインキャッシュ・アイコン
- `vendor/` — three.js r160（MIT）
- `test/` — `node --test test/*.mjs`
