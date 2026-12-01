# iOS アプリとして App Store に出す手順

家の Mac で上から順に進めれば、実機で試す → 広告を本番に切り替える → 審査に出す、まで進められます。

---

## 0. 必要なもの

| もの | 費用 | 備考 |
|---|---|---|
| Mac | — | macOS は新しめのもの（Xcode の最新版が入るバージョン） |
| Xcode | 無料 | App Store から入れる。容量が大きいので時間に余裕を |
| Node.js (LTS) | 無料 | https://nodejs.org からインストール |
| iPhone + ケーブル | — | 実機テスト用 |
| Apple Developer Program | 年 12,980 円 | 審査に出すときに必要。実機テストだけなら無料の Apple ID でも可 |
| Google AdMob アカウント | 無料 | 広告収益の受け取りに必要 |

---

## 1. Mac でプロジェクトを開いて実機で動かす（まずはここまで）

ターミナルで次を順に実行します。

```bash
git clone https://github.com/syake1031/sudoku-3d.git
```

```bash
cd sudoku-3d
```

```bash
npm install
```

```bash
npm run ios
```

Xcode が開いたら:

1. 左の一覧で一番上の **App** をクリック → **Signing & Capabilities** タブ
2. **Team** で自分の Apple ID を選ぶ（未登録なら「Add an Account…」）
3. iPhone をケーブルで接続し、画面上部の実行先で自分の iPhone を選ぶ
4. ▶ ボタンで実行
   - 初回は iPhone 側で「設定 ＞ プライバシーとセキュリティ ＞ デベロッパモード」をオンにする
   - 無料の Apple ID の場合は「設定 ＞ 一般 ＞ VPN とデバイス管理」で開発者を信頼する

この時点では **Google のテスト広告**（「Test Ad」と表示される）が出ます。
初回はチュートリアル（3×3×3）が始まります。終わったら、バナー・ヒントの動画・クリア後の全画面広告がそれぞれ表示されるか確認してください。

> ゲームのファイル（`js/` や `style.css` など）を変更したら、`npm run ios` をもう一度実行すると Xcode に反映されます。

---

## 2. AdMob の設定（本番の広告に切り替える）

1. https://admob.google.com でアカウントを作成（支払い情報・税務情報も入力）
2. **アプリ ＞ アプリを追加** → プラットフォーム **iOS**
   - 「アプリはストアに掲載されていますか？」→ まだなので **いいえ**
3. 作成したアプリの **アプリ ID**（`ca-app-pub-xxxxxxxx~yyyyyyyy`）を控える
4. **広告ユニット** を3つ作成し、それぞれの **広告ユニット ID**（`ca-app-pub-xxxxxxxx/zzzzzzzz`）を控える
   - バナー
   - インタースティシャル（クリア後の全画面広告）
   - リワード（ヒント用の動画広告）
5. **プライバシーとメッセージ** で「GDPR」のメッセージを作成・公開する（ヨーロッパの利用者向けの同意画面。作らないとヨーロッパで広告が出ません）

ID をプロジェクトに入れます。

- `js/ads-config.js`
  - `PRODUCTION` の3つを自分の広告ユニット ID に置き換える
  - `USE_TEST_ADS = false` にする
- `ios/App/App/Info.plist`
  - `GADApplicationIdentifier` を自分の **アプリ ID**（`~` が入っている方）に置き換える
- （任意・収益アップ）`Info.plist` の `SKAdNetworkItems` に Google の公式リストを追加
  - https://developers.google.com/admob/ios/quick-start#update_your_infoplist

その後もう一度 `npm run ios`。

> ⚠️ 本番の広告を自分でタップしないこと。アカウント停止の原因になります。
> 自分の iPhone で本番設定を試すときは、Xcode のログに出る「To get test ads on this device…」のデバイス ID を
> AdMob 管理画面の **設定 ＞ テストデバイス** に登録しておくと安全です。

---

## 3. App Store Connect でアプリを登録

1. https://developer.apple.com/programs/ で Apple Developer Program に登録（年 12,980 円・承認まで1〜2日かかることも）
2. https://appstoreconnect.apple.com → **マイ App ＞ ＋ ＞ 新規 App**
   - プラットフォーム: iOS
   - 名前: `立体数独`（使われていたら `立体数独 3D` など）
   - プライマリ言語: 日本語
   - バンドル ID: `io.github.syake1031.sudoku3d`（一覧に無ければ「Certificates, Identifiers & Profiles」で登録）
   - SKU: `sudoku3d` など何でもよい
3. 掲載情報を入力（文面の下書きは `store/listing-ja.md`）
   - スクリーンショット: `store/screenshots/` の5枚（6.9インチ用 1320×2868）
   - プライバシーポリシー URL: `https://syake1031.github.io/sudoku-3d/privacy.html`
   - サポート URL: `https://github.com/syake1031/sudoku-3d/issues`
4. **App のプライバシー**（「栄養ラベル」）を回答 → `store/listing-ja.md` の「App のプライバシー」参照
5. **年齢制限指定**: すべて「なし」で 4+ になる想定（広告があるので「広告」の項目に注意）

---

## 4. ビルドをアップロードして審査に出す

1. Xcode の実行先を **Any iOS Device (arm64)** にする
2. メニュー **Product ＞ Archive**
3. 完了後に開く Organizer で **Distribute App ＞ App Store Connect ＞ Upload**
4. 10〜30分ほどで App Store Connect の「ビルド」に表示される
5. バージョン 1.0 のページでそのビルドを選び、**審査へ提出**
6. 通常 1〜3 日で結果のメールが届く。承認されたら公開

### 2回目以降のアップデート

- `ios/App/App.xcodeproj` の **Version**（例 1.0 → 1.1）と **Build**（1 → 2）を上げる
  - Xcode の App ＞ General ＞ Identity で変更できる
- Web 版も更新する場合は `sw.js` の `VERSION` も上げる

---

## よくある審査リジェクトと対策

| 理由 | 対策 |
|---|---|
| トラッキング許可の説明が不十分 | `Info.plist` の `NSUserTrackingUsageDescription` は設定済み |
| プライバシーラベルと実際の動作が違う | AdMob を使う場合の項目を `store/listing-ja.md` の通りに回答 |
| Web サイトをそのまま包んだだけ（4.2 最低限の機能） | 本アプリはオフラインで動くゲームなので通常は問題なし。審査メモに「ゲームはすべて端末内で動作」と書くとよい |
| テスト広告のまま提出 | 手順2を忘れずに |
