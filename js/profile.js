// プレイヤーデータ: コイン・ログインボーナス・デイリークエスト・ステージの進行
// すべて端末内 (localStorage) に保存する。

import { stageCount } from './stages.js';

const KEY = 'sudoku3d:profile';

export const HINT_COST = 10;
export const WELCOME_COINS = 30;
export const STAGE_CLEAR_COINS = 5;
export const LOGIN_REWARDS = [10, 10, 15, 15, 20, 20, 50]; // 7日周期

// デイリークエスト (毎日リセット)
export const QUESTS = [
  { id: 'stage1', label: 'ステージを1つクリア', target: 1, reward: 10 },
  { id: 'clear3', label: 'パズルを3回クリア', target: 3, reward: 20 },
  { id: 'nohint', label: 'ヒントなしでクリア', target: 1, reward: 15 },
];

export const storage = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 保存できなくても続行 */ } },
  remove(k) { try { localStorage.removeItem(k); } catch { /* noop */ } },
};

// 端末のローカル日付 'YYYY-MM-DD'
export function today(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}

function fresh() {
  return {
    coins: WELCOME_COINS,
    login: { last: null, streak: 0 },
    quests: { date: null, progress: {}, claimed: {} },
    stages: { 3: [], 4: [], 5: [] }, // stages[n][i] = ベストの星 (0 = 未クリア)
    settings: { theme: 'auto' },
    stats: { clears: 0, hints: 0 },
    tutorial: { done: false, rewarded: false },
  };
}

let data = load();
const listeners = new Set();

function load() {
  const d = { ...fresh(), ...(storage.get(KEY) || {}) };
  d.stages = { 3: [], 4: [], 5: [], ...d.stages };
  d.settings = { theme: 'auto', ...d.settings };
  d.tutorial = { done: false, rewarded: false, ...d.tutorial };
  // チュートリアル追加前から遊んでいる人には出さない
  if (!d.tutorial.done && d.stats?.clears > 0) d.tutorial.done = true;
  return d;
}

function save() {
  storage.set(KEY, data);
  listeners.forEach((fn) => fn(data));
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const profile = {
  get coins() { return data.coins; },
  get settings() { return data.settings; },
  get tutorialDone() { return data.tutorial.done; },

  // チュートリアルを終えた (またはスキップした)。報酬は初回クリアのときだけ。戻り値: もらったコイン
  finishTutorial({ cleared, reward }) {
    data.tutorial.done = true;
    let got = 0;
    if (cleared && !data.tutorial.rewarded) {
      data.tutorial.rewarded = true;
      data.coins += reward;
      got = reward;
    }
    save();
    return got;
  },

  setSetting(k, v) {
    data.settings[k] = v;
    save();
  },

  addCoins(n) {
    data.coins += n;
    save();
  },

  // 足りなければ false
  spendCoins(n) {
    if (data.coins < n) return false;
    data.coins -= n;
    save();
    return true;
  },

  // ---- ログインボーナス ----
  // 今日まだ受け取っていなければ { day (1〜7), reward } を返す
  pendingLoginBonus() {
    const t = today();
    const { last, streak } = data.login;
    if (last === t) return null;
    const continues = last && daysBetween(last, t) === 1;
    const nextStreak = continues ? streak + 1 : 1;
    const day = ((nextStreak - 1) % LOGIN_REWARDS.length) + 1;
    return { day, streak: nextStreak, reward: LOGIN_REWARDS[day - 1] };
  },

  // 今の連続ログイン日数 (途切れていたら 0)
  loginStreak() {
    const { last, streak } = data.login;
    if (!last) return 0;
    const gap = daysBetween(last, today());
    return gap <= 1 ? streak : 0;
  },

  claimLoginBonus() {
    const b = this.pendingLoginBonus();
    if (!b) return null;
    data.login = { last: today(), streak: b.streak };
    data.coins += b.reward;
    save();
    return b;
  },

  // ---- デイリークエスト ----
  quests() {
    this._resetQuestsIfNewDay();
    return QUESTS.map((q) => {
      const progress = Math.min(q.target, data.quests.progress[q.id] || 0);
      return { ...q, progress, done: progress >= q.target, claimed: !!data.quests.claimed[q.id] };
    });
  },

  claimQuest(id) {
    const q = this.quests().find((x) => x.id === id);
    if (!q || !q.done || q.claimed) return 0;
    data.quests.claimed[id] = true;
    data.coins += q.reward;
    save();
    return q.reward;
  },

  unclaimedQuestCount() {
    return this.quests().filter((q) => q.done && !q.claimed).length;
  },

  _resetQuestsIfNewDay() {
    const t = today();
    if (data.quests.date !== t) data.quests = { date: t, progress: {}, claimed: {} };
  },

  // ---- ステージ ----
  stars(n, i) {
    return data.stages[n][i] || 0;
  },

  isUnlocked(n, i) {
    return i === 0 || this.stars(n, i - 1) > 0;
  },

  clearedCount(n) {
    let c = 0;
    for (let i = 0; i < stageCount(n); i++) if (this.stars(n, i)) c++;
    return c;
  },

  totalStars(n) {
    let c = 0;
    for (let i = 0; i < stageCount(n); i++) c += this.stars(n, i);
    return c;
  },

  // ---- クリア時の記録 ----
  // mode: 'stage' | 'free'。戻り値: { stars, coins (今回もらったコイン), firstClear }
  recordClear({ mode, n, stage, hints }) {
    this._resetQuestsIfNewDay();
    const p = data.quests.progress;
    data.stats.clears++;
    p.clear3 = (p.clear3 || 0) + 1;
    if (!hints) p.nohint = (p.nohint || 0) + 1;

    let result = { stars: 0, coins: 0, firstClear: false };
    if (mode === 'stage') {
      p.stage1 = (p.stage1 || 0) + 1;
      const stars = hints === 0 ? 3 : hints === 1 ? 2 : 1;
      const prev = this.stars(n, stage);
      const firstClear = prev === 0;
      if (stars > prev) data.stages[n][stage] = stars;
      const coins = firstClear ? STAGE_CLEAR_COINS : 0;
      data.coins += coins;
      result = { stars, coins, firstClear };
    }
    save();
    return result;
  },

  recordHint() {
    data.stats.hints++;
    save();
  },
};
