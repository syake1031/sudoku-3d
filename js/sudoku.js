// 立体数独のルール・ソルバー・問題生成
//
// 盤面は N×N×N の立方体。セル (x, y, z) に 1..N を入れる。
// ルール:
//   - X/Y/Z どの方向の「列」にも 1..N が1つずつ入る
//   - N が平方数 (4, 9 ...) のときは、各軸に垂直なすべての断面 (N×N) の
//     √N×√N ブロックにも 1..N が1つずつ入る

export function createRules(n) {
  const cellCount = n * n * n;
  const idx = (x, y, z) => x + n * (y + n * z);
  const coord = (i) => [i % n, Math.floor(i / n) % n, Math.floor(i / (n * n))];

  const groups = [];
  const range = [...Array(n).keys()];

  // 列 (3方向)
  for (const a of range) {
    for (const b of range) {
      groups.push(range.map((x) => idx(x, a, b))); // X方向
      groups.push(range.map((y) => idx(a, y, b))); // Y方向
      groups.push(range.map((z) => idx(a, b, z))); // Z方向
    }
  }

  // ブロック (N が平方数のとき)
  const b = Math.round(Math.sqrt(n));
  const boxSize = b > 1 && b * b === n ? b : 0;
  if (boxSize) {
    for (const layer of range) {
      for (let p = 0; p < n; p += b) {
        for (let q = 0; q < n; q += b) {
          const xy = [], xz = [], yz = [];
          for (let u = 0; u < b; u++) {
            for (let v = 0; v < b; v++) {
              xy.push(idx(p + u, q + v, layer)); // Z断面
              xz.push(idx(p + u, layer, q + v)); // Y断面
              yz.push(idx(layer, p + u, q + v)); // X断面
            }
          }
          groups.push(xy, xz, yz);
        }
      }
    }
  }

  const peerSets = Array.from({ length: cellCount }, () => new Set());
  for (const g of groups) {
    for (const i of g) for (const j of g) if (i !== j) peerSets[i].add(j);
  }
  const peers = peerSets.map((s) => [...s]);

  return { n, cellCount, idx, coord, groups, peers, boxSize };
}

// --- 乱数 ---------------------------------------------------------------

export function makeRng(seed = (Math.random() * 2 ** 32) >>> 0) {
  let s = seed >>> 0;
  return () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- ソルバー -------------------------------------------------------------

// grid: 長さ N^3 の配列 (0 = 空)。limit 個見つかった時点で打ち切る。
export function solve(rules, grid, { limit = 1, rng = null } = {}) {
  const { n, cellCount, peers } = rules;
  const full = ((1 << n) - 1) << 1; // ビット 1..n
  const g = grid.slice();
  let count = 0;
  let first = null;

  // 初期盤面の矛盾チェック
  for (let i = 0; i < cellCount; i++) {
    if (g[i] && peers[i].some((p) => g[p] === g[i])) return { count: 0, solution: null };
  }

  const candidates = (i) => {
    let m = full;
    for (const p of peers[i]) if (g[p]) m &= ~(1 << g[p]);
    return m;
  };

  const rec = () => {
    let best = -1, bestMask = 0, bestCnt = 99;
    for (let i = 0; i < cellCount; i++) {
      if (g[i]) continue;
      const m = candidates(i);
      let c = 0;
      for (let v = m; v; v &= v - 1) c++;
      if (c === 0) return false;
      if (c < bestCnt) {
        best = i; bestMask = m; bestCnt = c;
        if (c === 1) break;
      }
    }
    if (best === -1) {
      count++;
      if (!first) first = g.slice();
      return count >= limit;
    }
    const vals = [];
    for (let v = 1; v <= n; v++) if (bestMask & (1 << v)) vals.push(v);
    if (rng) shuffle(vals, rng);
    for (const v of vals) {
      g[best] = v;
      if (rec()) return true;
    }
    g[best] = 0;
    return false;
  };

  rec();
  return { count, solution: first };
}

// --- 問題生成 -------------------------------------------------------------

// 残すヒントの割合 (これより下には減らさない)。hard は唯一解を保てる限り削る。
const KEEP_RATIO = { easy: 0.55, normal: 0.4, hard: 0 };

// difficulty: 'easy' | 'normal' | 'hard'、または残すヒントの割合 (0〜1) を数値で
export function generatePuzzle(n, difficulty = 'normal', seed) {
  const rules = createRules(n);
  const rng = makeRng(seed);
  const empty = new Array(rules.cellCount).fill(0);
  const { solution } = solve(rules, empty, { limit: 1, rng });

  const puzzle = solution.slice();
  const keepRatio = typeof difficulty === 'number' ? difficulty : (KEEP_RATIO[difficulty] ?? 0.4);
  const minGivens = Math.ceil(rules.cellCount * keepRatio);
  let givens = rules.cellCount;
  const order = shuffle([...Array(rules.cellCount).keys()], rng);
  for (const i of order) {
    if (givens <= minGivens) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (solve(rules, puzzle, { limit: 2 }).count !== 1) {
      puzzle[i] = keep;
    } else {
      givens--;
    }
  }
  return { rules, puzzle, solution };
}

// 同じグループ内で重複している数字のセル集合を返す
export function findConflicts(rules, grid) {
  const bad = new Set();
  for (const g of rules.groups) {
    const seen = new Map();
    for (const i of g) {
      const v = grid[i];
      if (!v) continue;
      if (seen.has(v)) {
        bad.add(i);
        bad.add(seen.get(v));
      } else {
        seen.set(v, i);
      }
    }
  }
  return bad;
}

export function isSolved(rules, grid) {
  return grid.every((v) => v > 0) && findConflicts(rules, grid).size === 0;
}
