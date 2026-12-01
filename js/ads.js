// 広告 (AdMob) のラッパー
//
// iOS / Android アプリ (Capacitor) 上でだけ広告を出す。
// ブラウザ (GitHub Pages 版) では何もしない。ヒントは広告なしで使える。

import {
  AD_UNITS,
  USE_TEST_ADS,
  INTERSTITIAL_EVERY_N_CLEARS,
  INTERSTITIAL_MIN_INTERVAL_SEC,
} from './ads-config.js';

const cap = window.Capacitor;
export const isNativeApp = !!cap?.isNativePlatform?.();
const AdMob = isNativeApp ? cap.Plugins?.AdMob : null;

let ready = false;
let clears = 0;
let lastInterstitialAt = 0;
let interstitialLoaded = false;
let rewardedLoaded = false;

// バナーの高さぶん画面全体を下げる
function setBannerInset(px) {
  document.documentElement.style.setProperty('--ad-top', `${Math.max(0, px || 0)}px`);
}

async function prepareInterstitial() {
  try {
    await AdMob.prepareInterstitial({ adId: AD_UNITS.interstitial, isTesting: USE_TEST_ADS });
    interstitialLoaded = true;
  } catch {
    interstitialLoaded = false;
  }
}

async function prepareRewarded() {
  try {
    await AdMob.prepareRewardVideoAd({ adId: AD_UNITS.rewarded, isTesting: USE_TEST_ADS });
    rewardedLoaded = true;
  } catch {
    rewardedLoaded = false;
  }
}

// 同意 (GDPR / UMP) → トラッキング許可 (iOS ATT) → SDK 初期化 → バナー表示
export async function initAds() {
  if (!AdMob) return;
  try {
    let consent = await AdMob.requestConsentInfo();
    if (consent.isConsentFormAvailable && consent.status === 'REQUIRED') {
      consent = await AdMob.showConsentForm();
    }

    const tracking = await AdMob.trackingAuthorizationStatus();
    if (tracking.status === 'notDetermined') {
      await AdMob.requestTrackingAuthorization();
    }

    // EU などで必要な場合は「広告のプライバシー設定」ボタンを出す
    if (consent.privacyOptionsRequirementStatus === 'REQUIRED') {
      const btn = document.getElementById('adPrivacyBtn');
      if (btn) {
        btn.hidden = false;
        btn.addEventListener('click', () => AdMob.showPrivacyOptionsForm().catch(() => {}));
      }
    }

    if (!consent.canRequestAds) return;
    await AdMob.initialize();
    ready = true;

    await AdMob.addListener('bannerAdSizeChanged', (size) => setBannerInset(size.height));
    await AdMob.addListener('bannerAdFailedToLoad', () => setBannerInset(0));
    await AdMob.showBanner({
      adId: AD_UNITS.banner,
      adSize: 'ADAPTIVE_BANNER',
      position: 'TOP_CENTER',
      margin: 0,
      isTesting: USE_TEST_ADS,
    });

    prepareInterstitial();
    prepareRewarded();
  } catch (e) {
    console.warn('広告の初期化に失敗', e);
  }
}

// クリア後に呼ぶ。条件を満たせば全画面広告を表示し、閉じられたら resolve
export async function maybeShowInterstitial() {
  if (!ready) return;
  clears++;
  const now = Date.now();
  if (clears % INTERSTITIAL_EVERY_N_CLEARS !== 0) return;
  if (now - lastInterstitialAt < INTERSTITIAL_MIN_INTERVAL_SEC * 1000) return;
  if (!interstitialLoaded) { prepareInterstitial(); return; }
  try {
    interstitialLoaded = false;
    lastInterstitialAt = now;
    await AdMob.showInterstitial();
  } catch {
    /* 表示できなくてもゲームは続行 */
  } finally {
    prepareInterstitial();
  }
}

// 動画広告でヒントをもらえるか (アプリ版で広告の準備ができているときだけ)
export function adsAvailable() {
  return ready;
}

// ヒント用。true を返したらヒントを与えてよい
//   - 動画広告を最後まで見たら true、途中で閉じたら false
//   - 広告が用意できなかったときは利用者が損しないよう true

export async function watchAdForHint() {
  if (!ready) return true;
  if (!rewardedLoaded) {
    await prepareRewarded();
    if (!rewardedLoaded) return true;
  }
  try {
    rewardedLoaded = false;
    await AdMob.showRewardVideoAd();
    return true;
  } catch (e) {
    // 途中で閉じた (REWARDED_AD_CANCELLED) 場合はヒントなし
    const msg = String(e?.code || e?.message || e);
    return !msg.includes('CANCEL');
  } finally {
    prepareRewarded();
  }
}
