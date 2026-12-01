// 初回起動時のチュートリアル (3×3×3 を1問だけ)
//
// 完成形は「同じ数字が斜めに並ぶ」形 (x + y + z) mod 3。
// 空欄は5マスだけで、どのマスも同じ列の残り2マスが埋まっているので、
// 「列に無い数字を入れる」だけで必ず解ける (答えは1つ)。

import { createRules } from './sudoku.js';

export const TUTORIAL_REWARD = 20;

const EMPTY = [[1, 1, 0], [0, 2, 1], [2, 0, 1], [1, 0, 2], [2, 2, 2]];

export function tutorialPuzzle() {
  const rules = createRules(3);
  const solution = [...Array(rules.cellCount).keys()].map((i) => {
    const [x, y, z] = rules.coord(i);
    return ((x + y + z) % 3) + 1;
  });
  const empty = EMPTY.map((c) => rules.idx(...c));
  const puzzle = solution.map((v, i) => (empty.includes(i) ? 0 : v));
  return { rules, puzzle, solution, first: empty[0] };
}

// 案内の手順。wait が null のものは「次へ」で進む。
// wait の値はゲーム側から送られる出来事: rotate / correct:<マス> / layer:<層> / axis:<軸> / solved
export function tutorialSteps(first) {
  return [
    { text: 'ようこそ！『立体数独』は、立方体の 27 マスすべてに 1〜3 を入れるパズルです。', wait: null },
    { text: 'ルールはひとつだけ。X・Y・Z、どの方向にまっすぐ並んだ 3 マスにも、1・2・3 が1つずつ入ります。', wait: null },
    { text: 'まずは立方体を指でドラッグして、くるっと回してみよう。', wait: 'rotate', target: '#view' },
    {
      text: '下の表は立方体を1枚切り出した「断面」です。黄色いマスと同じ列（縦・横）に無い数字を、下のボタンで入れてみよう。',
      wait: `correct:${first}`,
      target: '#pad',
      setup: 'first',
    },
    { text: '正解！ 層の番号を押すと、別の断面に移動できます。「2」を押してみよう。', wait: 'layer:1', target: '#layerSeg button[data-layer="1"]' },
    { text: '切る向きも変えられます。「正面」「側面」は縦に、「水平」は横に切った断面です。「水平」を押してみよう。', wait: 'axis:y', target: '#axisSeg button[data-axis="y"]' },
    { text: 'あと 4 マス！ 自分で埋めてみよう。困ったら「ヒント」（チュートリアル中は無料）。', wait: 'solved', target: '#hintBtn' },
  ];
}
