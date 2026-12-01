// 広告の設定
//
// 開発中は USE_TEST_ADS = true のまま (Google のテスト広告が表示される)。
// 本番リリース前に AdMob で作成した広告ユニット ID を PRODUCTION に入れ、
// USE_TEST_ADS = false にする。
// ※ 自分の本番広告を自分でタップするとアカウント停止の原因になるので注意。

export const USE_TEST_ADS = true;

// Google 公式のテスト用広告ユニット (iOS)
const TEST = {
  banner: 'ca-app-pub-3940256099942544/2934735716',
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
};

// AdMob 管理画面で作成した広告ユニット ID に置き換える
const PRODUCTION = {
  banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
};

export const AD_UNITS = USE_TEST_ADS ? TEST : PRODUCTION;

// クリア後の全画面広告の頻度: N 回クリアごとに 1 回、かつ前回から最低この秒数あける
export const INTERSTITIAL_EVERY_N_CLEARS = 1;
export const INTERSTITIAL_MIN_INTERVAL_SEC = 90;
