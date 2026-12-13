// デモモード (API キー未設定時) の仮の AI。
// 画面とゲームの流れを確かめるためだけのもので、物語は固定の文から組み立てる。

import type { EndingProposal, ProposedChoice, StateChange, TurnProposal } from "../../shared/proposal";
import type { GameState } from "../../shared/types";

const SCENES = [
  "雨が石畳を叩いている。松明の明かりが揺れ、城門の影が長く伸びた。見知らぬ相手と目が合い、互いに息をのむ。遠くから鎧の擦れる音が近づいてくる。バレンの衛兵たちだ。ここで捕まれば、王都の夜は二度と明けないかもしれない。あなたは濡れた外套の下で拳を握りしめた。",
  "城下町の路地は静まり返っている。閉ざされた店の軒先で、老婆が小声で噂を語っていた。『王様は死んじゃいない、北の塔に灯りが見えたんだよ』。その言葉に胸がざわめく。背後で誰かが足を止めた気配がして、あなたは振り返らずに耳を澄ませた。",
  "地下水路は冷たい水音に満ちていた。足元はぬかるみ、壁には古い王家の紋章が刻まれている。この道を使えば城の内側へ抜けられるはずだ。だが曲がり角の先に、小さな灯りが揺れている。誰かがいる。味方か、それとも宰相の手の者か。",
  "宰相邸の窓には遅くまで明かりが灯っていた。中庭を見張る兵の交代の合間、わずかな隙が生まれる。机の上に置かれた封書が、窓越しにかすかに見えた。あの封蝋は隣国の帝国のものだ。心臓の音がやけに大きく聞こえる。",
  "北の塔の階段は果てしなく続くように思えた。石壁の冷気が肌を刺す。最上段の扉の向こうから、かすれた声が聞こえた。『そこに誰かおるのか……余はまだ、生きておるぞ』。あなたは扉に手をかけたまま、一瞬だけ迷った。",
  "玉座の間には貴族たちが集まり、ざわめきが天井に反響していた。ヴォルグ宰相がゆっくりと壇上へ進む。『皆さま、今日この日、王国は新たな夜明けを迎えるのですな』。冠が掲げられる。止めるなら、今しかない。",
];

const CHOICES: ProposedChoice[][] = [
  [
    { text: "衛兵に正面から名乗り出る", tag: "bold", action: "talk", target: "baren" },
    { text: "城壁の陰に身を隠す", tag: "careful", action: "move", target: "none" },
    { text: "相手に手を組もうと持ちかける", tag: "social", action: "talk", target: "none" },
  ],
  [
    { text: "老婆に詳しく話を聞く", tag: "social", action: "talk", target: "none" },
    { text: "気配の主を確かめる", tag: "bold", action: "observe", target: "none" },
    { text: "人混みに紛れて立ち去る", tag: "careful", action: "move", target: "none" },
  ],
  [
    { text: "灯りに向かって声をかける", tag: "social", action: "talk", target: "none" },
    { text: "水に潜って灯りをやり過ごす", tag: "wild", action: "move", target: "drain" },
    { text: "剣を抜いて待ち構える", tag: "bold", action: "attack", target: "none" },
  ],
  [
    { text: "見張りの隙に封書を奪う", tag: "bold", action: "use", target: "regent_manor" },
    { text: "しばらく様子をうかがう", tag: "careful", action: "observe", target: "regent_manor" },
    { text: "屋根づたいに忍び込む", tag: "wild", action: "move", target: "regent_manor" },
  ],
  [
    { text: "扉を開けて声の主に会う", tag: "bold", action: "move", target: "north_tower" },
    { text: "合言葉を小声で問いかける", tag: "careful", action: "talk", target: "edric" },
    { text: "扉を壊してでも中へ入る", tag: "wild", action: "attack", target: "north_tower" },
  ],
  [
    { text: "宰相の前に進み出て真実を告げる", tag: "bold", action: "talk", target: "volg" },
    { text: "印章の指輪を高く掲げる", tag: "wild", action: "use", target: "royal_ring" },
    { text: "混乱に乗じて王を連れて逃げる", tag: "careful", action: "move", target: "none" },
  ],
];

function rng(seed: number) {
  let x = seed * 2654435761 % 4294967296;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

export function mockTurn(state: GameState): TurnProposal {
  const r = rng(state.turn * 7 + state.characterId.length);
  const idx = Math.min(SCENES.length - 1, Math.floor((state.turn - 1) / 3));
  const changes: StateChange[] = [];
  const base = { key: null, amount: null, value: null, name: null, desc: null };
  if (state.turn > 1) {
    const stat = (["hp", "mental", "money"] as const)[Math.floor(r() * 3)];
    const amount = Math.round((r() - 0.6) * 20) || -5;
    changes.push({ ...base, op: "stat", target: "player", key: stat, amount, reason: "（デモ）選択の結果" });
  }
  if (state.turn % 3 === 0) changes.push({ ...base, op: "time_advance", target: "player", amount: 1, reason: "（デモ）時が流れた" });
  const signal = state.turn >= 13 ? "now" : state.turn >= 11 ? "approaching" : "none";
  return {
    scene: `【デモモード】${SCENES[idx]}`,
    mentions: [],
    state_changes: changes,
    choices: CHOICES[idx],
    ending_signal: signal,
    ending_reason: "（デモ）",
    summary_update: state.turn % 5 === 0 ? `（デモ）ターン${state.turn}までの物語。` : null,
  };
}

export function mockEnding(state: GameState): EndingProposal {
  const dead = state.stats.hp <= 0 || state.stats.mental <= 0;
  return {
    title: dead ? "雨に消えた誓い" : "暁の帰還",
    category: dead ? "bad" : "happy",
    text: `【デモモード】これは API キーなしで動く仮のエンディングです。本番では Claude がここに600〜1000文字の結末を書きます。\n\nあなたの旅は${state.turn - 1}ターンで幕を閉じた。体力${state.stats.hp}、精神力${state.stats.mental}、金貨${state.stats.money}。`,
    key_choice: state.recentScenes.at(-1)?.choice ?? "最初の一歩",
  };
}
