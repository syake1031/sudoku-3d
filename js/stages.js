// ステージの定義
// 番号が進むほど最初から入っている数字 (ヒント) が減って難しくなる。
// 問題は seed 固定で生成するので、どの端末でも同じステージは同じ問題になる。

import { generatePuzzle } from './sudoku.js';

export const STAGE_SETS = {
  3: { count: 15, from: 0.62, to: 0 },
  4: { count: 30, from: 0.6, to: 0 },
  5: { count: 30, from: 0.55, to: 0.2 },
};

export const STAGE_SIZES = Object.keys(STAGE_SETS).map(Number);

// ステージ・フリープレイに出すサイズ。
// 3×3×3 は完成形が 24 通りしかなく、すぐに同じ形の繰り返しになるので
// 初回のチュートリアル (js/tutorial.js) だけで使う。
export const PLAYABLE_SIZES = [4, 5];

export function stageCount(n) {
  return STAGE_SETS[n]?.count ?? 0;
}

// 残すヒントの割合 (後半ほど少ない)
export function stageKeepRatio(n, stage) {
  const { count, from, to } = STAGE_SETS[n];
  const t = count > 1 ? stage / (count - 1) : 1;
  return from + (to - from) * t;
}

export function stageLabel(n, stage) {
  return `${n}×${n}×${n} - ${stage + 1}`;
}

export function generateStage(n, stage) {
  return generatePuzzle(n, stageKeepRatio(n, stage), 10007 * n + 131 * (stage + 1));
}
