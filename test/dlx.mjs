// 検証用の独立したソルバー (Knuth の Dancing Links / Algorithm X)
//
// js/sudoku.js のソルバーとは別の方法・別のルール定義で解を数え、
// 「答えが1つ」の判定が正しいことを突き合わせるためだけに使う。
// ルールは座標から直接組み立てる (js/sudoku.js の groups / peers は使わない)。

// grid: 長さ n^3、0 = 空。limit 個見つかったら打ち切り。
export function dlxCount(n, grid, limit = 2) {
  const b = Math.round(Math.sqrt(n));
  const box = b > 1 && b * b === n ? b : 0;
  const N3 = n * n * n;

  // 列 (制約) の番号付け
  let col = 0;
  const cellCol = (x, y, z) => x + n * (y + n * z);
  col = N3;
  const lineBase = [col, col + n * n * n, col + 2 * n * n * n]; // X方向/Y方向/Z方向の列 × 値
  col += 3 * n * n * n;
  const boxBase = col;
  if (box) col += 3 * n * n * n; // 3向きの断面 × n 層 × n ブロック × n 値
  const nCols = col;

  const rowCols = (x, y, z, v) => {
    const k = v - 1;
    const cols = [
      cellCol(x, y, z),
      lineBase[0] + (y + n * z) * n + k, // X方向の列は (y,z) で決まる
      lineBase[1] + (x + n * z) * n + k, // Y方向の列は (x,z)
      lineBase[2] + (x + n * y) * n + k, // Z方向の列は (x,y)
    ];
    if (box) {
      const bi = (p, q) => Math.floor(p / box) * box + Math.floor(q / box); // 層内のブロック番号
      cols.push(boxBase + ((0 * n + z) * n + bi(x, y)) * n + k); // Z断面 (層 z) の XY ブロック
      cols.push(boxBase + ((1 * n + y) * n + bi(x, z)) * n + k); // Y断面 (層 y) の XZ ブロック
      cols.push(boxBase + ((2 * n + x) * n + bi(y, z)) * n + k); // X断面 (層 x) の YZ ブロック
    }
    return cols;
  };

  // 双方向リンクリスト (配列で表現)
  const L = [], R = [], U = [], D = [], C = [], S = new Array(nCols + 1).fill(0);
  const head = nCols;
  for (let c = 0; c <= nCols; c++) {
    L[c] = c - 1; R[c] = c + 1; U[c] = c; D[c] = c; C[c] = c;
  }
  L[0] = head; R[head] = 0; L[head] = nCols - 1; R[nCols - 1] = head;

  const addRow = (cols) => {
    let first = -1;
    for (const c of cols) {
      const node = L.length;
      C[node] = c; S[c]++;
      U[node] = U[c]; D[node] = c; D[U[c]] = node; U[c] = node;
      if (first < 0) { first = node; L[node] = node; R[node] = node; }
      else { L[node] = L[first]; R[node] = first; R[L[first]] = node; L[first] = node; }
    }
  };

  const cover = (c) => {
    R[L[c]] = R[c]; L[R[c]] = L[c];
    for (let i = D[c]; i !== c; i = D[i]) {
      for (let j = R[i]; j !== i; j = R[j]) { D[U[j]] = D[j]; U[D[j]] = U[j]; S[C[j]]--; }
    }
  };
  const uncover = (c) => {
    for (let i = U[c]; i !== c; i = U[i]) {
      for (let j = L[i]; j !== i; j = L[j]) { S[C[j]]++; D[U[j]] = j; U[D[j]] = j; }
    }
    R[L[c]] = c; L[R[c]] = c;
  };

  // 与えられた数字に矛盾がないか (同じ制約を2回使っていないか) を確認しつつ、
  // 決まっているマスは制約を先に埋め、空きマスは候補の行を追加する
  const used = new Set();
  const preset = [];
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = grid[cellCol(x, y, z)];
    if (!v) continue;
    const cols = rowCols(x, y, z, v);
    for (const c of cols) { if (used.has(c)) return 0; used.add(c); }
    preset.push(...cols);
  }
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (grid[cellCol(x, y, z)]) continue;
    for (let v = 1; v <= n; v++) {
      const cols = rowCols(x, y, z, v);
      if (cols.some((c) => used.has(c))) continue;
      addRow(cols);
    }
  }
  for (const c of preset) cover(c);

  let count = 0;
  const search = () => {
    if (R[head] === head) { count++; return count >= limit; }
    let c = R[head], best = c;
    for (; c !== head; c = R[c]) if (S[c] < S[best]) best = c;
    if (S[best] === 0) return false;
    cover(best);
    for (let r = D[best]; r !== best; r = D[r]) {
      for (let j = R[r]; j !== r; j = R[j]) cover(C[j]);
      const stop = search();
      for (let j = L[r]; j !== r; j = L[j]) uncover(C[j]);
      if (stop) { uncover(best); return true; }
    }
    uncover(best);
    return false;
  };
  search();
  return count;
}

// 完成した盤面がルールを満たすかを座標から直接確認する
export function isValidSolution(n, grid) {
  const at = (x, y, z) => grid[x + n * (y + n * z)];
  const ok = (vals) => vals.length === n && new Set(vals).size === n && vals.every((v) => v >= 1 && v <= n);
  const r = [...Array(n).keys()];
  for (const a of r) for (const c of r) {
    if (!ok(r.map((x) => at(x, a, c))) || !ok(r.map((y) => at(a, y, c))) || !ok(r.map((z) => at(a, c, z)))) return false;
  }
  const b = Math.round(Math.sqrt(n));
  if (b > 1 && b * b === n) {
    for (const l of r) for (let p = 0; p < n; p += b) for (let q = 0; q < n; q += b) {
      const xy = [], xz = [], yz = [];
      for (let u = 0; u < b; u++) for (let v = 0; v < b; v++) {
        xy.push(at(p + u, q + v, l)); xz.push(at(p + u, l, q + v)); yz.push(at(l, p + u, q + v));
      }
      if (!ok(xy) || !ok(xz) || !ok(yz)) return false;
    }
  }
  return true;
}
