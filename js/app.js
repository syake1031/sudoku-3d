import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { generatePuzzle, createRules, findConflicts, isSolved } from './sudoku.js';
import { initAds, isNativeApp, maybeShowInterstitial, hintNeedsAd, watchAdForHint } from './ads.js';

const AXES = ['x', 'y', 'z'];
const AXIS_COLOR = { x: '#f87171', y: '#4ade80', z: '#60a5fa' };
const $ = (s) => document.querySelector(s);

// ---------------------------------------------------------------- 状態

const state = {
  n: 3,
  difficulty: 'normal',
  rules: null,
  puzzle: [],
  solution: [],
  grid: [],
  selected: -1,
  axis: 'z',
  layer: 0,
  focus: false,
  gap: 0.35,
  elapsed: 0,
  startedAt: 0,
  solved: false,
  hints: 0,
};

const storage = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 保存できなくても続行 */ } },
};

function saveGame() {
  storage.set(`sudoku3d:${state.n}`, {
    difficulty: state.difficulty,
    puzzle: state.puzzle,
    solution: state.solution,
    grid: state.grid,
    elapsed: currentElapsed(),
    solved: state.solved,
    hints: state.hints,
  });
  storage.set('sudoku3d:last', { n: state.n, difficulty: state.difficulty });
}

function currentElapsed() {
  return state.solved ? state.elapsed : state.elapsed + (Date.now() - state.startedAt);
}

function startGame(n, { fresh = false } = {}) {
  state.n = n;
  const saved = !fresh && storage.get(`sudoku3d:${n}`);
  if (saved && saved.grid?.length === n ** 3) {
    state.rules = createRules(n);
    state.difficulty = saved.difficulty;
    state.puzzle = saved.puzzle;
    state.solution = saved.solution;
    state.grid = saved.grid;
    state.elapsed = saved.elapsed || 0;
    state.solved = !!saved.solved;
    state.hints = saved.hints || 0;
  } else {
    const g = generatePuzzle(n, state.difficulty);
    state.rules = g.rules;
    state.puzzle = g.puzzle;
    state.solution = g.solution;
    state.grid = g.puzzle.slice();
    state.elapsed = 0;
    state.solved = false;
    state.hints = 0;
  }
  state.startedAt = Date.now();
  state.selected = state.grid.findIndex((v) => v === 0);
  state.layer = Math.min(state.layer, n - 1);
  if (state.selected >= 0) state.layer = state.rules.coord(state.selected)[AXES.indexOf(state.axis)];

  $('#difficulty').value = state.difficulty;
  document.querySelectorAll('#sizeSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.n === n));
  buildLayerButtons();
  buildPad();
  buildScene();
  resetView();
  refresh();
  saveGame();
}

// ---------------------------------------------------------------- 入力

function setValue(v) {
  const i = state.selected;
  if (i < 0 || state.puzzle[i] || state.solved) return;
  state.grid[i] = state.grid[i] === v ? 0 : v;
  checkSolved();
  refresh();
  saveGame();
}

function checkSolved() {
  if (!state.solved && isSolved(state.rules, state.grid)) {
    state.elapsed = currentElapsed();
    state.solved = true;
    setTimeout(showWin, 350);
  }
}

// ヒント: 選択中のマス (空欄か間違い) に正解を入れる。なければ別の空欄を探す
function hintTarget() {
  const { grid, puzzle, solution } = state;
  const needs = (i) => !puzzle[i] && grid[i] !== solution[i];
  if (state.selected >= 0 && needs(state.selected)) return state.selected;
  const a = AXES.indexOf(state.axis);
  const all = [...grid.keys()].filter(needs);
  return all.find((i) => state.rules.coord(i)[a] === state.layer) ?? all[0] ?? -1;
}

let hintBusy = false;
async function useHint() {
  if (state.solved || hintBusy) return;
  const target = hintTarget();
  if (target < 0) return;
  if (hintNeedsAd()) {
    $('#hintAsk').showModal();
    return;
  }
  giveHint(target);
}

async function giveHintAfterAd() {
  hintBusy = true;
  try {
    if (await watchAdForHint()) giveHint(hintTarget());
  } finally {
    hintBusy = false;
  }
}

function giveHint(i) {
  if (i < 0) return;
  state.grid[i] = state.solution[i];
  state.hints++;
  select(i);
  checkSolved();
  refresh();
  saveGame();
}

function select(i, { syncLayer = true } = {}) {
  state.selected = i;
  if (syncLayer && i >= 0) state.layer = state.rules.coord(i)[AXES.indexOf(state.axis)];
  refresh();
}

function setAxis(axis) {
  state.axis = axis;
  if (state.selected >= 0) state.layer = state.rules.coord(state.selected)[AXES.indexOf(axis)];
  refresh();
}

function setLayer(layer) {
  state.layer = layer;
  // 選択中のマスが断面外になったら、同じ位置の断面上のマスへ移動
  if (state.selected >= 0) {
    const c = state.rules.coord(state.selected);
    c[AXES.indexOf(state.axis)] = layer;
    state.selected = state.rules.idx(...c);
  }
  refresh();
}

// 断面の 2D 配置 (上の行から順に、セル番号の配列)
function sliceRows(axis, layer) {
  const { n, idx } = state.rules;
  const r = [...Array(n).keys()];
  const rev = [...r].reverse();
  if (axis === 'z') return rev.map((y) => r.map((x) => idx(x, y, layer)));    // 正面から: 右=+X, 上=+Y
  if (axis === 'y') return r.map((z) => r.map((x) => idx(x, layer, z)));      // 上から: 右=+X, 下=+Z
  return rev.map((y) => rev.map((z) => idx(layer, y, z)));                    // 右から: 右=-Z, 上=+Y
}

// ---------------------------------------------------------------- UI 構築

function buildLayerButtons() {
  const seg = $('#layerSeg');
  seg.innerHTML = '';
  for (let k = 0; k < state.n; k++) {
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
  pad.style.setProperty('--cols', state.n + 2);
  for (let v = 1; v <= state.n; v++) {
    const b = document.createElement('button');
    b.textContent = v;
    b.dataset.v = v;
    b.addEventListener('click', () => setValue(v));
    pad.appendChild(b);
  }
  const e = document.createElement('button');
  e.textContent = '消す';
  e.className = 'erase';
  e.addEventListener('click', () => setValue(0));
  pad.appendChild(e);
  const h = document.createElement('button');
  h.className = 'hint';
  h.innerHTML = isNativeApp ? '<span>ヒント</span><small>▶ 動画</small>' : '<span>ヒント</span>';
  h.addEventListener('click', useHint);
  pad.appendChild(h);
}

// ---------------------------------------------------------------- 3D

const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.rotateSpeed = 0.9;

scene.add(new THREE.AmbientLight(0xffffff, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(3, 5, 4);
scene.add(sun);

let world = null;          // 盤面ごとのオブジェクト
let needsRender = true;
const boxGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
const edgeGeo = new THREE.EdgesGeometry(boxGeo);

const textCache = new Map();
function textTexture(text, color) {
  const key = `${text}|${color}`;
  if (!textCache.has(key)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.font = 'bold 96px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(15,23,42,0.85)';
    g.strokeText(text, 64, 70);
    g.fillStyle = color;
    g.fillText(text, 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textCache.set(key, t);
  }
  return textCache.get(key);
}

function disposeWorld() {
  if (!world) return;
  scene.remove(world.root);
  world.root.traverse((o) => {
    if (o.material) o.material.dispose();
    if (o.geometry && o.geometry !== boxGeo && o.geometry !== edgeGeo) o.geometry.dispose();
  });
  world = null;
}

function buildScene() {
  disposeWorld();
  const root = new THREE.Group();
  const cells = [];
  for (let i = 0; i < state.rules.cellCount; i++) {
    const mesh = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }));
    mesh.userData.cell = i;
    const edges = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ transparent: true }));
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    sprite.scale.setScalar(0.62);
    sprite.renderOrder = 2;
    const g = new THREE.Group();
    g.add(mesh, edges, sprite);
    root.add(g);
    cells.push({ group: g, mesh, edges, sprite });
  }

  // 現在の断面を示す枠
  const sliceFill = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.07, depthWrite: false }),
  );
  const sliceEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 }),
  );
  const slice = new THREE.Group();
  slice.add(sliceFill, sliceEdge);
  root.add(slice);

  // 軸の矢印とラベル
  const axes = new THREE.Group();
  for (const a of AXES) {
    const dir = new THREE.Vector3(a === 'x' ? 1 : 0, a === 'y' ? 1 : 0, a === 'z' ? 1 : 0);
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(), 1, AXIS_COLOR[a], 0.25, 0.15);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(a.toUpperCase(), AXIS_COLOR[a]), depthWrite: false }));
    label.scale.setScalar(0.45);
    label.position.copy(dir).multiplyScalar(1.3);
    axes.add(arrow, label);
  }
  root.add(axes);

  scene.add(root);
  world = { root, cells, slice, sliceFill, sliceEdge, axes };
  layoutScene();
}

function spacing() {
  return 1 + state.gap * 1.2;
}

function layoutScene() {
  if (!world) return;
  const { n, coord } = state.rules;
  const s = spacing();
  const off = (n - 1) / 2;
  world.cells.forEach((c, i) => {
    const [x, y, z] = coord(i);
    c.group.position.set((x - off) * s, (y - off) * s, (z - off) * s);
  });
  const half = ((n - 1) * s + 0.9) / 2;
  world.axes.position.set(-half - 0.35, -half - 0.35, -half - 0.35);
  updateSliceFrame();
  needsRender = true;
}

function updateSliceFrame() {
  const { n } = state.rules;
  const s = spacing();
  const off = (n - 1) / 2;
  const span = (n - 1) * s + 1.05;
  const a = AXES.indexOf(state.axis);
  const size = [span, span, span];
  size[a] = 1.05;
  const pos = [0, 0, 0];
  pos[a] = (state.layer - off) * s;
  world.slice.scale.set(...size);
  world.slice.position.set(...pos);
  world.sliceFill.material.color.set(AXIS_COLOR[state.axis]);
  world.sliceEdge.material.color.set(AXIS_COLOR[state.axis]);
}

function fitDistance() {
  const span = (state.n - 1) * spacing() + 1;
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const fitH = span * 1.9 / (2 * Math.tan(fov / 2));
  const fitW = fitH / Math.min(1, camera.aspect);
  return Math.max(fitH, fitW);
}

function resetView() {
  const d = fitDistance();
  camera.position.set(0.75, 0.6, 1.25).normalize().multiplyScalar(d);
  controls.target.set(0, 0, 0);
  controls.minDistance = d * 0.4;
  controls.maxDistance = d * 2.5;
  controls.update();
  needsRender = true;
}

function update3D(conflicts, peers) {
  if (!world) return;
  const a = AXES.indexOf(state.axis);
  const { coord } = state.rules;
  world.cells.forEach((c, i) => {
    const v = state.grid[i];
    const given = !!state.puzzle[i];
    const sel = i === state.selected;
    const bad = conflicts.has(i);
    const inSlice = coord(i)[a] === state.layer;
    const dim = inSlice ? 1 : state.focus ? 0.06 : 0.45;

    let color, opacity;
    if (sel) { color = '#facc15'; opacity = 0.95; }
    else if (given) { color = '#64748b'; opacity = 0.7; }
    else if (v) { color = bad ? '#7f1d1d' : '#0c4a6e'; opacity = 0.7; }
    else { color = peers.has(i) ? '#cbd5e1' : '#94a3b8'; opacity = peers.has(i) ? 0.3 : 0.16; }
    opacity *= dim;
    c.mesh.material.color.set(color);
    c.mesh.material.opacity = opacity;
    c.mesh.visible = opacity > 0.02;

    c.edges.material.color.set(sel ? '#facc15' : inSlice ? AXIS_COLOR[state.axis] : '#64748b');
    c.edges.material.opacity = inSlice ? 0.9 : state.focus ? 0.08 : 0.35;

    const showText = v && (inSlice || !state.focus);
    c.sprite.visible = !!showText;
    if (showText) {
      const tc = sel ? '#111827' : bad ? '#f87171' : given ? '#ffffff' : '#7dd3fc';
      c.sprite.material.map = textTexture(String(v), tc);
      c.sprite.material.opacity = inSlice ? 1 : 0.6;
      c.sprite.material.needsUpdate = true;
    }
  });
  updateSliceFrame();
  needsRender = true;
}

// タップでマス選択 (ドラッグと区別する)
const pointers = new Map();
let tapCandidate = null;
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, true);
  tapCandidate = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (!tapCandidate || e.type !== 'pointerup') { tapCandidate = null; return; }
  const moved = Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y);
  const quick = performance.now() - tapCandidate.t < 500;
  tapCandidate = null;
  if (moved < 8 && quick) pick(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

const raycaster = new THREE.Raycaster();
function pick(cx, cy) {
  if (!world) return;
  const r = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const a = AXES.indexOf(state.axis);
  const targets = world.cells
    .filter((c) => c.mesh.visible && (!state.focus || state.rules.coord(c.mesh.userData.cell)[a] === state.layer))
    .map((c) => c.mesh);
  const hit = raycaster.intersectObjects(targets, false)[0];
  if (hit) select(hit.object.userData.cell);
}

function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
  needsRender = true;
}
new ResizeObserver(resize).observe(canvas.parentElement);

function loop() {
  if (controls.update()) needsRender = true;
  if (needsRender) {
    renderer.render(scene, camera);
    needsRender = false;
  }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- 描画更新

function refresh() {
  const { rules, grid, puzzle, n } = state;
  const conflicts = findConflicts(rules, grid);
  const peers = new Set(state.selected >= 0 ? rules.peers[state.selected] : []);

  // 軸・層ボタン
  document.querySelectorAll('#axisSeg button').forEach((b) => b.classList.toggle('on', b.dataset.axis === state.axis));
  document.querySelectorAll('#layerSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.layer === state.layer));

  // 断面図
  const el = $('#slice');
  el.style.gridTemplateColumns = `repeat(${n}, auto)`;
  el.style.setProperty('--slice-color', AXIS_COLOR[state.axis]);
  el.innerHTML = '';
  const b = rules.boxSize;
  sliceRows(state.axis, state.layer).forEach((row, ri) => {
    row.forEach((i, ci) => {
      const c = document.createElement('div');
      c.className = 'c';
      c.dataset.i = i;
      if (puzzle[i]) c.classList.add('given');
      if (i === state.selected) c.classList.add('sel');
      else if (peers.has(i)) c.classList.add('peer');
      if (conflicts.has(i)) c.classList.add('bad');
      if (b && (ci + 1) % b === 0 && ci < n - 1) c.classList.add('br');
      if (b && (ri + 1) % b === 0 && ri < n - 1) c.classList.add('bb');
      c.textContent = grid[i] || '';
      c.addEventListener('click', () => select(i, { syncLayer: false }));
      el.appendChild(c);
    });
  });

  // 数字パッド: 使い切った数字は薄く、ヒントマス選択中は無効
  const counts = new Array(n + 1).fill(0);
  grid.forEach((v) => counts[v]++);
  const locked = state.selected < 0 || !!puzzle[state.selected] || state.solved;
  document.querySelectorAll('#pad button').forEach((btn) => {
    btn.disabled = btn.classList.contains('hint') ? state.solved : locked;
    const v = +btn.dataset.v;
    if (v) btn.classList.toggle('done', counts[v] >= n * n);
  });

  $('#progress').textContent = `${grid.filter((v) => v).length} / ${rules.cellCount}`;
  update3D(conflicts, peers);
}

function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

setInterval(() => {
  if (state.rules) $('#timer').textContent = fmtTime(currentElapsed());
}, 500);

function showWin() {
  const label = { easy: 'かんたん', normal: 'ふつう', hard: 'むずかしい' }[state.difficulty];
  const hint = state.hints ? `（ヒント ${state.hints} 回）` : '';
  $('#winText').textContent = `${state.n}×${state.n}×${state.n}（${label}）を ${fmtTime(state.elapsed)} で解きました。${hint}`;
  $('#win').showModal();
}

// ---------------------------------------------------------------- イベント

document.querySelectorAll('#sizeSeg button').forEach((b) =>
  b.addEventListener('click', () => {
    if (+b.dataset.n !== state.n) { saveGame(); startGame(+b.dataset.n); }
  }),
);
document.querySelectorAll('#axisSeg button').forEach((b) => b.addEventListener('click', () => setAxis(b.dataset.axis)));
$('#difficulty').addEventListener('change', (e) => {
  state.difficulty = e.target.value;
  startGame(state.n, { fresh: true });
});
$('#newBtn').addEventListener('click', () => startGame(state.n, { fresh: true }));
$('#helpBtn').addEventListener('click', () => $('#help').showModal());
$('#win').addEventListener('close', async () => {
  const next = $('#win').returnValue === 'new';
  await maybeShowInterstitial();
  if (next) startGame(state.n, { fresh: true });
});
$('#hintAsk').addEventListener('close', () => {
  if ($('#hintAsk').returnValue === 'ok') giveHintAfterAd();
});
$('#focusBtn').addEventListener('click', (e) => {
  state.focus = !state.focus;
  e.currentTarget.setAttribute('aria-pressed', state.focus);
  refresh();
});
$('#gapRange').addEventListener('input', (e) => {
  state.gap = e.target.value / 100;
  layoutScene();
});
$('#resetViewBtn').addEventListener('click', resetView);

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const v = parseInt(e.key, 10);
  if (v >= 1 && v <= state.n) setValue(v);
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') setValue(0);
  else if (e.key === 'h' || e.key === 'H') useHint();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveGame();
  else if (!state.solved) {
    // 非表示中の時間はカウントしない
    const s = storage.get(`sudoku3d:${state.n}`);
    if (s) state.elapsed = s.elapsed;
    state.startedAt = Date.now();
  }
});

// ---------------------------------------------------------------- 起動

const last = storage.get('sudoku3d:last');
if (last) state.difficulty = last.difficulty || 'normal';
startGame(last?.n === 4 ? 4 : 3);
if (!last) $('#help').showModal();
resize();
loop();
initAds();

// PWA: オフラインで遊べるよう Service Worker を登録
// (アプリ版はファイルを内蔵しているので不要)
if (!isNativeApp && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 登録できなくてもゲームは動く */ });
  });
}
