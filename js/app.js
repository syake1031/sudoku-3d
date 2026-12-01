import { generatePuzzle, createRules, findConflicts, isSolved } from './sudoku.js';
import { stageCount, stageLabel, generateStage, PLAYABLE_SIZES } from './stages.js';
import { profile, onChange, storage, HINT_COST, LOGIN_REWARDS } from './profile.js';
import { CubeView, AXES } from './scene.js';
import { tutorialPuzzle, tutorialSteps, TUTORIAL_REWARD } from './tutorial.js';
import { initAds, isNativeApp, adsAvailable, maybeShowInterstitial, watchAdForHint } from './ads.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const DIFF_LABEL = { easy: 'かんたん', normal: 'ふつう', hard: 'むずかしい' };
const CURRENT_KEY = 'sudoku3d:current';

// ================================================================ テーマ

const lightQuery = window.matchMedia('(prefers-color-scheme: light)');

function resolvedTheme() {
  const t = profile.settings.theme;
  return t === 'auto' ? (lightQuery.matches ? 'light' : 'dark') : t;
}

function applyTheme() {
  const setting = profile.settings.theme;
  const resolved = resolvedTheme();
  document.documentElement.dataset.theme = setting;
  document.querySelector('meta[name="theme-color"]').content = resolved === 'light' ? '#f1f5f9' : '#0f172a';
  $$('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === setting));
  view.setPalette(resolved);
  if (game) refreshGame();
  // アプリ版: ステータスバーの文字色を合わせる (DARK = 白文字)
  const sb = window.Capacitor?.Plugins?.StatusBar;
  if (sb) sb.setStyle({ style: resolved === 'light' ? 'LIGHT' : 'DARK' }).catch(() => {});
}
lightQuery.addEventListener?.('change', applyTheme);

// ================================================================ 画面切り替え

let screen = 'home';

function show(name) {
  if (screen === 'game' && name !== 'game') pauseTimer();
  screen = name;
  $$('.screen').forEach((s) => { s.hidden = s.dataset.screen !== name; });
  view.setActive(name === 'game');
  if (name === 'home') renderHome();
  if (name === 'stages') renderStages();
  if (name === 'game') {
    resumeTimer();
    if (!storage.get('sudoku3d:seenHelp')) {
      storage.set('sudoku3d:seenHelp', true);
      $('#help').showModal();
    }
  }
}

$$('[data-back]').forEach((b) => b.addEventListener('click', () => {
  if (screen === 'game') {
    saveGame();
    show(game?.mode === 'stage' ? 'stages' : 'home');
  } else {
    show('home');
  }
}));

// ================================================================ コイン表示・トースト

let lastCoins = profile.coins;
function renderCoins() {
  $$('[data-coins] b').forEach((b) => { b.textContent = profile.coins; });
  if (profile.coins > lastCoins) {
    $$('[data-coins]').forEach((el) => {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    });
  }
  lastCoins = profile.coins;
}
onChange(renderCoins);

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

$$('[data-coins]').forEach((b) => b.addEventListener('click', () => toast(`コイン ${profile.coins} 枚（ヒント1回 ${HINT_COST} 枚）`)));

// ================================================================ ホーム

function renderHome() {
  const cur = storage.get(CURRENT_KEY);
  const cont = $('#continueBtn');
  cont.hidden = !(cur && !cur.solved);
  if (!cont.hidden) {
    $('#continueInfo').textContent = cur.mode === 'stage'
      ? `ステージ ${stageLabel(cur.n, cur.stage)}`
      : `フリー ${cur.n}×${cur.n}×${cur.n} ${DIFF_LABEL[cur.difficulty] || ''}`;
  }
  const total = PLAYABLE_SIZES.reduce((a, n) => a + stageCount(n), 0);
  const cleared = PLAYABLE_SIZES.reduce((a, n) => a + profile.clearedCount(n), 0);
  $('#stagesInfo').textContent = `クリア ${cleared} / ${total}`;

  const list = $('#questList');
  list.innerHTML = '';
  for (const q of profile.quests()) {
    const li = document.createElement('li');
    const pct = Math.round((q.progress / q.target) * 100);
    li.innerHTML = `
      <div class="q-main">
        <div class="q-label">${q.label}（${q.progress}/${q.target}）</div>
        <div class="q-bar"><i style="width:${pct}%"></i></div>
      </div>`;
    if (q.claimed) {
      const s = document.createElement('span');
      s.className = 'claimed';
      s.textContent = '受取済み';
      li.appendChild(s);
    } else {
      const b = document.createElement('button');
      b.textContent = `🪙 ${q.reward}`;
      b.disabled = !q.done;
      if (q.done) b.classList.add('primary');
      b.addEventListener('click', () => {
        const got = profile.claimQuest(q.id);
        if (got) toast(`クエスト報酬 +${got} コイン`);
        renderHome();
      });
      li.appendChild(b);
    }
    list.appendChild(li);
  }
  const unclaimed = profile.unclaimedQuestCount();
  $('#questBadge').hidden = !unclaimed;
  $('#questBadge').textContent = unclaimed;

  const streak = profile.loginStreak();
  $('#loginLine').textContent = streak > 1 ? `🔥 ${streak}日連続ログイン中` : '';
}

$('#continueBtn').addEventListener('click', () => {
  if (loadGame(storage.get(CURRENT_KEY))) show('game');
});
$('#stagesBtn').addEventListener('click', () => show('stages'));
$('#freeBtn').addEventListener('click', () => $('#freeDialog').showModal());

// ---- ログインボーナス ----

function checkLoginBonus() {
  const b = profile.pendingLoginBonus();
  if (!b || document.querySelector('dialog[open]')) return;
  $('#loginStreak').textContent = b.streak > 1 ? `${b.streak}日連続ログイン！` : '今日もようこそ！';
  const ol = $('#loginDays');
  ol.innerHTML = '';
  LOGIN_REWARDS.forEach((r, k) => {
    const li = document.createElement('li');
    li.innerHTML = `${k + 1}日目<b>${r}</b>`;
    if (k + 1 < b.day) li.classList.add('got');
    if (k + 1 === b.day) li.classList.add('today');
    ol.appendChild(li);
  });
  $('#loginBonus').showModal();
}

$('#loginBonus').addEventListener('close', () => {
  const b = profile.claimLoginBonus();
  if (b) toast(`ログインボーナス +${b.reward} コイン`);
  if (screen === 'home') renderHome();
});

// ---- フリープレイ ----

let freeN = PLAYABLE_SIZES[0];
let freeDiff = 'normal';
$$('#freeSizeSeg button').forEach((b) => b.addEventListener('click', () => {
  freeN = +b.dataset.n;
  $$('#freeSizeSeg button').forEach((x) => x.classList.toggle('on', x === b));
}));
$$('#freeDiffSeg button').forEach((b) => b.addEventListener('click', () => {
  freeDiff = b.dataset.d;
  $$('#freeDiffSeg button').forEach((x) => x.classList.toggle('on', x === b));
}));
$('#freeDialog').addEventListener('close', () => {
  if ($('#freeDialog').returnValue === 'start') {
    startFree(freeN, freeDiff);
    show('game');
  }
});

// ---- 設定 ----

$('#settingsBtn').addEventListener('click', () => $('#settings').showModal());
$$('#themeSeg button').forEach((b) => b.addEventListener('click', () => {
  profile.setSetting('theme', b.dataset.theme);
  applyTheme();
}));
$('#settingsHelpBtn').addEventListener('click', () => {
  $('#settings').close();
  $('#help').showModal();
});
$('#settingsTutorialBtn').addEventListener('click', () => {
  $('#settings').close();
  startTutorial();
});

// ================================================================ ステージ選択

let stagesN = PLAYABLE_SIZES[0];

function renderStages() {
  $$('#stageSizeSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.n === stagesN));
  const n = stagesN;
  const count = stageCount(n);
  $('#stageSummary').textContent =
    `クリア ${profile.clearedCount(n)} / ${count}　・　★ ${profile.totalStars(n)} / ${count * 3}`;
  const grid = $('#stageGrid');
  grid.innerHTML = '';
  let currentMarked = false;
  for (let i = 0; i < count; i++) {
    const b = document.createElement('button');
    b.className = 'stage-tile';
    b.dataset.stage = i;
    const stars = profile.stars(n, i);
    const unlocked = profile.isUnlocked(n, i);
    if (!unlocked) {
      b.classList.add('locked');
      b.innerHTML = '🔒';
    } else {
      if (stars) b.classList.add('cleared');
      else if (!currentMarked) { b.classList.add('current'); currentMarked = true; }
      const s = [1, 2, 3].map((k) => (k <= stars ? '★' : '<span class="off">★</span>')).join('');
      b.innerHTML = `${i + 1}<span class="stars">${s}</span>`;
    }
    b.addEventListener('click', () => {
      if (!unlocked) { toast('前のステージをクリアすると遊べます'); return; }
      startStage(n, i);
      show('game');
    });
    grid.appendChild(b);
  }
}

$$('#stageSizeSeg button').forEach((b) => b.addEventListener('click', () => {
  stagesN = +b.dataset.n;
  renderStages();
}));

// ================================================================ ゲーム

const view = new CubeView($('#view'), {
  onPick: (i) => select(i),
  onRotate: () => tutorialEvent('rotate'),
  onInsideChange: (inside) => {
    $('#insideBtn').textContent = inside ? '外に出る' : '中に入る';
    $('#insideBtn').setAttribute('aria-pressed', inside);
  },
});
let game = null;
let focus = false;
let memoMode = false;

function newGameState(base) {
  return {
    axis: 'z',
    layer: 0,
    selected: -1,
    elapsed: 0,
    solved: false,
    hints: 0,
    hinted: [],
    memos: new Array(base.n ** 3).fill(0),
    ...base,
    rules: createRules(base.n),
    startedAt: 0,
    running: false,
  };
}

function startStage(n, stage) {
  const cur = storage.get(CURRENT_KEY);
  if (cur && cur.mode === 'stage' && cur.n === n && cur.stage === stage && !cur.solved && loadGame(cur)) return;
  const g = generateStage(n, stage);
  setGame(newGameState({ mode: 'stage', n, stage, puzzle: g.puzzle, solution: g.solution, grid: g.puzzle.slice() }));
}

function startFree(n, difficulty) {
  const g = generatePuzzle(n, difficulty);
  setGame(newGameState({ mode: 'free', n, difficulty, puzzle: g.puzzle, solution: g.solution, grid: g.puzzle.slice() }));
}

function loadGame(saved) {
  if (!saved || !saved.grid || saved.grid.length !== saved.n ** 3) return false;
  setGame(newGameState(saved));
  return true;
}

function setGame(g) {
  game = g;
  if (game.selected < 0) game.selected = game.grid.findIndex((v) => v === 0);
  if (game.selected >= 0) game.layer = game.rules.coord(game.selected)[AXES.indexOf(game.axis)];

  $('#gameTitle').textContent = game.mode === 'stage'
    ? `ステージ ${stageLabel(game.n, game.stage)}`
    : game.mode === 'tutorial'
      ? 'チュートリアル'
      : `フリー ${game.n}×${game.n}×${game.n}・${DIFF_LABEL[game.difficulty]}`;
  $('#newBtn').hidden = game.mode !== 'free';
  $('#game [data-back]').hidden = game.mode === 'tutorial';
  // 5×5×5 はマスが多いので、最初から「断面のみ」で表示
  setFocus(game.n >= 5);
  buildLayerButtons();
  buildPad();
  view.build(game.rules);
  view.resetView();
  if (screen === 'game') resumeTimer();
  refreshGame();
  saveGame();
}

function saveGame() {
  if (!game || game.mode === 'tutorial') return;
  const { rules, running, startedAt, ...rest } = game;
  storage.set(CURRENT_KEY, { ...rest, elapsed: currentElapsed() });
}

// ---- タイマー (ゲーム画面が表示されている間だけ進む) ----

function currentElapsed() {
  if (!game) return 0;
  return game.elapsed + (game.running ? Date.now() - game.startedAt : 0);
}
function pauseTimer() {
  if (!game || !game.running) return;
  game.elapsed = currentElapsed();
  game.running = false;
  saveGame();
}
function resumeTimer() {
  if (!game || game.running || game.solved || document.hidden) return;
  game.startedAt = Date.now();
  game.running = true;
}

function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
setInterval(() => {
  if (game && screen === 'game') $('#timer').textContent = fmtTime(currentElapsed());
}, 500);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseTimer();
  else {
    if (screen === 'game') resumeTimer();
    if (screen === 'home') { renderHome(); checkLoginBonus(); }
  }
});

// ---- 入力 ----

const isLocked = (i) => !!game.puzzle[i] || game.hinted.includes(i);

function setValue(v) {
  const i = game?.selected ?? -1;
  if (i < 0 || isLocked(i) || game.solved) return;
  if (memoMode) {
    if (v === 0) game.memos[i] = 0;
    else if (!game.grid[i]) game.memos[i] ^= 1 << v;
  } else {
    game.grid[i] = v && game.grid[i] === v ? 0 : v;
    if (game.grid[i]) {
      game.memos[i] = 0;
      // 同じ列・ブロックのメモから、この数字を自動で消す
      for (const p of game.rules.peers[i]) game.memos[p] &= ~(1 << v);
      if (game.grid[i] === game.solution[i]) tutorialEvent(`correct:${i}`);
    }
    checkSolved();
  }
  refreshGame();
  saveGame();
}

function select(i, { syncLayer = true } = {}) {
  game.selected = i;
  if (syncLayer && i >= 0) game.layer = game.rules.coord(i)[AXES.indexOf(game.axis)];
  refreshGame();
}

function setAxis(axis) {
  game.axis = axis;
  if (game.selected >= 0) game.layer = game.rules.coord(game.selected)[AXES.indexOf(axis)];
  refreshGame();
  tutorialEvent(`axis:${axis}`);
}

function setLayer(layer) {
  game.layer = layer;
  if (game.selected >= 0) {
    const c = game.rules.coord(game.selected);
    c[AXES.indexOf(game.axis)] = layer;
    game.selected = game.rules.idx(...c);
  }
  refreshGame();
  tutorialEvent(`layer:${layer}`);
}

function setMemoMode(on) {
  memoMode = on;
  $('#memoBtn').setAttribute('aria-pressed', on);
  $('#memoBtn .memo-state').textContent = on ? 'ON' : 'OFF';
  $('#pad').classList.toggle('memo-mode', on);
}

// ---- クリア ----

let lastResult = null;

function checkSolved() {
  if (game.solved || !isSolved(game.rules, game.grid)) return;
  game.elapsed = currentElapsed();
  game.running = false;
  game.solved = true;
  if (game.mode === 'tutorial') {
    const got = profile.finishTutorial({ cleared: true, reward: TUTORIAL_REWARD });
    endCoach();
    lastResult = { tutorialCoins: got };
    setTimeout(showWin, 400);
    return;
  }
  const unclaimedBefore = profile.unclaimedQuestCount();
  lastResult = profile.recordClear({ mode: game.mode, n: game.n, stage: game.stage, hints: game.hints });
  lastResult.newQuest = profile.unclaimedQuestCount() > unclaimedBefore;
  setTimeout(showWin, 400);
}

function showWin() {
  const r = lastResult || {};
  if (game.mode === 'tutorial') {
    $('#winTitle').textContent = '🎓 チュートリアル完了！';
    $('#winStars').innerHTML = '';
    $('#winText').textContent = 'これで準備OK！ 次は 4×4×4 のステージに挑戦しよう。4×4×4 では、断面の 2×2 ブロックにも 1〜4 が1つずつ入ります。';
    $('#winReward').textContent = r.tutorialCoins ? `チュートリアル報酬 +${r.tutorialCoins} コイン` : '';
    $('#winBackBtn').textContent = 'ホーム';
    $('#winNextBtn').textContent = 'ステージへ ›';
    $('#winNextBtn').value = 'next';
    $('#win').showModal();
    return;
  }
  const stage = game.mode === 'stage';
  $('#winTitle').textContent = stage ? `🎉 ステージ ${stageLabel(game.n, game.stage)} クリア！` : '🎉 クリア！';
  $('#winStars').innerHTML = stage
    ? [1, 2, 3].map((k) => (k <= r.stars ? '★' : '<span class="off">★</span>')).join('')
    : '';
  const hint = game.hints ? `・ヒント ${game.hints} 回` : '・ヒントなし';
  $('#winText').textContent = `タイム ${fmtTime(game.elapsed)}${hint}`;
  const rewards = [];
  if (r.coins) rewards.push(`初クリアボーナス +${r.coins} コイン`);
  if (r.newQuest) rewards.push('クエスト達成！ホームで報酬を受け取れます');
  $('#winReward').innerHTML = rewards.join('<br>');

  const hasNext = stage && game.stage + 1 < stageCount(game.n);
  $('#winBackBtn').textContent = stage ? 'ステージ選択' : 'ホーム';
  $('#winNextBtn').textContent = stage ? (hasNext ? '次のステージ ›' : 'ステージ選択') : '次の問題 ›';
  $('#winNextBtn').value = stage && !hasNext ? 'back' : 'next';
  $('#win').showModal();
}

$('#win').addEventListener('close', async () => {
  const action = $('#win').returnValue;
  if (game.mode === 'tutorial') {
    if (action === 'next') stagesN = PLAYABLE_SIZES[0];
    show(action === 'next' ? 'stages' : 'home');
    checkLoginBonus();
    return;
  }
  await maybeShowInterstitial();
  if (action === 'next') {
    if (game.mode === 'stage') startStage(game.n, game.stage + 1);
    else startFree(game.n, game.difficulty);
  } else if (action === 'back') {
    show(game.mode === 'stage' ? 'stages' : 'home');
  }
});

// ---- ヒント ----

function hintTarget() {
  const { grid, puzzle, solution } = game;
  const needs = (i) => !puzzle[i] && grid[i] !== solution[i];
  if (game.selected >= 0 && needs(game.selected)) return game.selected;
  const a = AXES.indexOf(game.axis);
  const all = [...grid.keys()].filter(needs);
  return all.find((i) => game.rules.coord(i)[a] === game.layer) ?? all[0] ?? -1;
}

function openHint() {
  if (!game || game.solved) return;
  if (hintTarget() < 0) { toast('ヒントを使えるマスがありません'); return; }
  if (game.mode === 'tutorial') { giveHint(hintTarget()); return; } // チュートリアル中は無料
  const enough = profile.coins >= HINT_COST;
  $('#hintCoinsBtn').disabled = !enough;
  $('#hintCoinsBtn').textContent = enough
    ? `🪙 ${HINT_COST} コインで使う（所持 ${profile.coins}）`
    : `🪙 コインが足りません（${profile.coins} / ${HINT_COST}）`;
  $('#hintAdBtn').hidden = !adsAvailable();
  $('#hintAsk').showModal();
}

$('#hintAsk').addEventListener('close', async () => {
  const how = $('#hintAsk').returnValue;
  if (how === 'coins') {
    if (profile.spendCoins(HINT_COST)) giveHint(hintTarget());
  } else if (how === 'ad') {
    if (await watchAdForHint()) giveHint(hintTarget());
    else toast('動画を最後まで見るとヒントがもらえます');
  }
});

function giveHint(i) {
  if (i < 0 || game.solved) return;
  const v = game.solution[i];
  game.grid[i] = v;
  game.memos[i] = 0;
  for (const p of game.rules.peers[i]) game.memos[p] &= ~(1 << v);
  game.hints++;
  if (!game.hinted.includes(i)) game.hinted.push(i);
  profile.recordHint();
  select(i);
  checkSolved();
  refreshGame();
  saveGame();
}

// ---- UI 構築 ----

function sliceRows(axis, layer) {
  const { n, idx } = game.rules;
  const r = [...Array(n).keys()];
  const rev = [...r].reverse();
  if (axis === 'z') return rev.map((y) => r.map((x) => idx(x, y, layer)));    // 正面から: 右=+X, 上=+Y
  if (axis === 'y') return r.map((z) => r.map((x) => idx(x, layer, z)));      // 上から: 右=+X, 下=+Z
  return rev.map((y) => rev.map((z) => idx(layer, y, z)));                    // 右から: 右=-Z, 上=+Y
}

function buildLayerButtons() {
  const seg = $('#layerSeg');
  seg.innerHTML = '';
  for (let k = 0; k < game.n; k++) {
    const b = document.createElement('button');
    b.textContent = k + 1;
    b.dataset.layer = k;
    b.addEventListener('click', () => setLayer(k));
    seg.appendChild(b);
  }
}

function buildPad() {
  const pad = $('#pad');
  pad.innerHTML = '';
  // 数字パッドの列数: 3 → 3列, 4 → 2列 (2×2), 5 → 3列
  pad.style.setProperty('--cols', game.n === 4 ? 2 : 3);
  for (let v = 1; v <= game.n; v++) {
    const b = document.createElement('button');
    b.textContent = v;
    b.dataset.v = v;
    b.addEventListener('click', () => setValue(v));
    pad.appendChild(b);
  }
  setMemoMode(false);
}

function refreshGame() {
  if (!game) return;
  const { rules, grid, puzzle, n, memos } = game;
  const conflicts = findConflicts(rules, grid);
  const peers = new Set(game.selected >= 0 ? rules.peers[game.selected] : []);

  $$('#axisSeg button').forEach((b) => b.classList.toggle('on', b.dataset.axis === game.axis));
  $$('#layerSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.layer === game.layer));

  const el = $('#slice');
  el.style.gridTemplateColumns = `repeat(${n}, auto)`;
  el.className = `slice n${n}`;
  el.style.setProperty('--slice-color', `var(--ax-${game.axis})`);
  el.innerHTML = '';
  const b = rules.boxSize;
  sliceRows(game.axis, game.layer).forEach((row, ri) => {
    row.forEach((i, ci) => {
      const c = document.createElement('div');
      c.className = 'c';
      c.dataset.i = i;
      if (puzzle[i]) c.classList.add('given');
      if (game.hinted.includes(i)) c.classList.add('hinted');
      if (i === game.selected) c.classList.add('sel');
      else if (peers.has(i)) c.classList.add('peer');
      if (conflicts.has(i)) c.classList.add('bad');
      if (b && (ci + 1) % b === 0 && ci < n - 1) c.classList.add('br');
      if (b && (ri + 1) % b === 0 && ri < n - 1) c.classList.add('bb');
      if (grid[i]) {
        c.textContent = grid[i];
      } else if (memos[i]) {
        const m = document.createElement('div');
        m.className = `memo m${n}`;
        for (let v = 1; v <= n; v++) {
          const s = document.createElement('span');
          s.textContent = memos[i] & (1 << v) ? v : '';
          m.appendChild(s);
        }
        c.appendChild(m);
      }
      c.addEventListener('click', () => select(i, { syncLayer: false }));
      el.appendChild(c);
    });
  });

  const counts = new Array(n + 1).fill(0);
  grid.forEach((v) => counts[v]++);
  const locked = game.selected < 0 || isLocked(game.selected) || game.solved;
  $$('#pad button').forEach((btn) => {
    btn.disabled = locked;
    btn.classList.toggle('done', !memoMode && counts[+btn.dataset.v] >= n * n);
  });
  $('#eraseBtn').disabled = locked;
  $('#memoBtn').disabled = game.solved;
  $('#hintBtn').disabled = game.solved;

  $('#progress').textContent = `${grid.filter((v) => v).length} / ${rules.cellCount}`;
  $('#timer').textContent = fmtTime(currentElapsed());
  view.update({ grid, puzzle, selected: game.selected, axis: game.axis, layer: game.layer, focus, conflicts, peers });
}

// ---- ゲーム画面のイベント ----

$$('#axisSeg button').forEach((b) => b.addEventListener('click', () => setAxis(b.dataset.axis)));
$('#eraseBtn').addEventListener('click', () => setValue(0));
$('#memoBtn').addEventListener('click', () => { setMemoMode(!memoMode); refreshGame(); });
$('#hintBtn').addEventListener('click', openHint);
$('#newBtn').addEventListener('click', () => startFree(game.n, game.difficulty));
$('#helpBtn').addEventListener('click', () => $('#help').showModal());
function setFocus(on) {
  focus = on;
  $('#focusBtn').setAttribute('aria-pressed', on);
}
$('#focusBtn').addEventListener('click', () => {
  setFocus(!focus);
  refreshGame();
});

// ================================================================ チュートリアル

let tut = null; // { steps, index, first }

function startTutorial() {
  const t = tutorialPuzzle();
  storage.set('sudoku3d:seenHelp', true);
  setGame(newGameState({ mode: 'tutorial', n: 3, puzzle: t.puzzle, solution: t.solution, grid: t.puzzle.slice(), selected: t.first }));
  tut = { steps: tutorialSteps(t.first), index: -1, first: t.first };
  show('game');
  nextCoachStep();
}

function clearCoachTarget() {
  $$('.coach-target').forEach((el) => el.classList.remove('coach-target'));
}

function nextCoachStep() {
  if (!tut) return;
  tut.index++;
  clearCoachTarget();
  const step = tut.steps[tut.index];
  if (!step) { endCoach(); return; }
  if (step.setup === 'first') {
    game.axis = 'z';
    select(tut.first);
  }
  $('#coachStep').textContent = `${tut.index + 1} / ${tut.steps.length}`;
  $('#coachText').textContent = step.text;
  $('#coachNext').hidden = !!step.wait;
  $('#coach').hidden = false;
  if (step.target) document.querySelector(step.target)?.classList.add('coach-target');
}

// ゲーム側の出来事。今の手順が待っているものなら次へ進む
function tutorialEvent(name) {
  if (!tut || game?.mode !== 'tutorial') return;
  const step = tut.steps[tut.index];
  // 回転などは連続で届くので、1つの手順につき1回だけ進める
  if (step?.wait === name && !tut.advancing) {
    tut.advancing = true;
    setTimeout(() => {
      if (!tut) return;
      tut.advancing = false;
      nextCoachStep();
    }, 350);
  }
}

function endCoach() {
  tut = null;
  clearCoachTarget();
  $('#coach').hidden = true;
}

$('#coachNext').addEventListener('click', nextCoachStep);
$('#coachSkip').addEventListener('click', () => {
  endCoach();
  profile.finishTutorial({ cleared: false });
  game = null;
  show('home');
  checkLoginBonus();
});
// マスの間隔: タップで 狭 → 中 → 広 を切り替え
const GAPS = [{ v: 0.12, label: '狭' }, { v: 0.35, label: '中' }, { v: 0.7, label: '広' }];
let gapIndex = 1;
$('#gapBtn').addEventListener('click', () => {
  gapIndex = (gapIndex + 1) % GAPS.length;
  $('#gapLabel').textContent = GAPS[gapIndex].label;
  view.setGap(GAPS[gapIndex].v);
  view.fit();
});
$('#resetViewBtn').addEventListener('click', () => view.resetView());
$('#insideBtn').addEventListener('click', () => view.setInside(!view.inside));

document.addEventListener('keydown', (e) => {
  if (screen !== 'game' || !game || document.querySelector('dialog[open]')) return;
  const v = parseInt(e.key, 10);
  if (v >= 1 && v <= game.n) setValue(v);
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') setValue(0);
  else if (e.key === 'm' || e.key === 'M') { setMemoMode(!memoMode); refreshGame(); }
  else if (e.key === 'h' || e.key === 'H') openHint();
});

// ================================================================ 起動

// 遊べないサイズのボタンや説明を隠す
$$('[data-n], [data-size]').forEach((el) => {
  const n = +(el.dataset.n || el.dataset.size);
  if (n && !PLAYABLE_SIZES.includes(n)) el.hidden = true;
});

// サイズ選択の初期値を、遊べる最初のサイズにそろえる
$$('#stageSizeSeg button, #freeSizeSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.n === PLAYABLE_SIZES[0]));

applyTheme();
renderCoins();
if (profile.tutorialDone) {
  show('home');
  checkLoginBonus();
} else {
  // 初回起動: まず 3×3×3 のチュートリアル。ログインボーナスは終わってから
  startTutorial();
}
initAds();

// PWA: オフラインで遊べるよう Service Worker を登録 (アプリ版はファイルを内蔵しているので不要)
if (!isNativeApp && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 登録できなくてもゲームは動く */ });
  });
}
