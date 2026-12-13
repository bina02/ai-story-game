// デモモード (API キー未設定時) の仮の AI。
// コードが決めた場面の条件 (SceneBrief) から、決まった型の文章と選択肢を組み立てる。
// 本番では Claude が同じ条件で場面を書く。流れ・戦闘・商店・エンディングの判定は本番と同じ。

import { mapDef } from "./data/world";
import { FLAG_NAMES, type Lang } from "./i18n";
import type { EndingBrief, EndingProposal, ProposedChoice, SceneBrief, TurnProposal } from "./proposal";
import type { GameState } from "./types";

type C = Omit<ProposedChoice, "starts_combat">;
const ch = (text: string, tag: C["tag"], action: C["action"], moral: C["moral"] = "neutral", moral_size: C["moral_size"] = "small"): C => ({
  text,
  tag,
  action,
  target: "none",
  moral,
  moral_size,
});

const D = {
  ja: {
    picked: (t: string) => `「${t}」――あなたはそう決めた。`,
    arrive: (p: string) => `${p}に着いた。`,
    fated: (p: string) => `追っ手を避けて道を選ぶうち、導かれるように${p}へたどり着いた。`,
    combatWin: (e: string) => `${e}との戦いを制し、あなたは息を整えた。`,
    combatFlee: (e: string) => `${e}から辛くも逃れ、物陰で鼓動が静まるのを待った。`,
    combatLose: (e: string) => `${e}に膝をつかされた。悔しさが胸に残る。`,
    revived: "一度は倒れたが、まだ終わってはいない。",
    npcLine: (n: string) => `${n}がこちらをじっと見ている。その目には、言葉にしない思いがにじんでいた。`,
    suspicious: (n: string) => `${n}は時おり、出口のほうへちらりと目をやる。`,
    goal: (g: string) => `目的は一つ――${g}。`,
    middle: [
      "風が冷たく頬を打つ。足元の小石が転がり、どこかで鳥が飛び立った。",
      "焦る気持ちを抑え、あなたは周りを見回した。わずかな手がかりも見逃したくない。",
      "遠くで鐘の音が聞こえた気がした。即位式までの日数が、頭の隅から離れない。",
      "相棒が小さく頷く。言葉はなくとも、考えていることは同じだった。",
    ],
    combatNext: (e: string) => `そのとき、${e}が行く手を塞いだ。もう、戦うしかない。`,
    conclusion: (o: string) => `――${o}。`,
    closing: "この地でやるべきことは終わった。あなたは次の道へ目を向けた。",
    fixed: "ここから先は、自分で道を選ばなければならない。",
    merchant: "遠くで、聞き覚えのある鈴の音と荷車の軋みがした。",
    pad: "雨の匂いが、まだかすかに残っている。",
    choices: [
      ch("正面から堂々と向かう", "bold", "move"),
      ch("物陰から様子をうかがう", "careful", "observe"),
      ch("優しく声をかける", "social", "talk", "good", "small"),
      ch("脅して口を割らせる", "wild", "talk", "evil", "small"),
      ch("困っている人に手を貸す", "social", "use", "good", "big"),
      ch("隙を見て荷物をくすねる", "wild", "use", "evil", "big"),
      ch("罠がないか慎重に調べる", "careful", "observe"),
      ch("一気に駆け抜ける", "bold", "move"),
    ],
    fight: (e: string) => `${e}に挑みかかる`,
    endingNote: "【デモモード】本番では Claude が、ここまでの選択をもとに600〜1000文字の結末を書きます。",
    journey: (maps: string, clues: string) => `旅で訪れたのは${maps}。手にした手がかりは${clues}。`,
    none: "なし",
    stats: (s: GameState) => `体力${s.hp}、精神力${s.mind}、金貨${s.gold}で旅を終えた。`,
    sep: "、",
  },
  ko: {
    picked: (t: string) => `「${t}」――당신은 그렇게 정했다.`,
    arrive: (p: string) => `${p}에 도착했다.`,
    fated: (p: string) => `추격을 피해 길을 고르다 보니, 이끌리듯 ${p}에 닿았다.`,
    combatWin: (e: string) => `${e}와(과)의 싸움에서 이기고, 당신은 숨을 골랐다.`,
    combatFlee: (e: string) => `${e}에게서 간신히 벗어나, 그늘에서 심장이 가라앉기를 기다렸다.`,
    combatLose: (e: string) => `${e}에게 무릎을 꿇었다. 분함이 가슴에 남는다.`,
    revived: "한 번은 쓰러졌지만, 아직 끝나지 않았다.",
    npcLine: (n: string) => `${n}이(가) 이쪽을 가만히 보고 있다. 그 눈에는 말로 하지 않는 마음이 배어 있었다.`,
    suspicious: (n: string) => `${n}은(는) 이따금 출구 쪽을 힐끔거린다.`,
    goal: (g: string) => `목적은 하나――${g}.`,
    middle: [
      "바람이 차갑게 뺨을 때린다. 발밑의 돌멩이가 구르고, 어디선가 새가 날아올랐다.",
      "조급한 마음을 누르고 당신은 주위를 둘러보았다. 작은 단서 하나도 놓치고 싶지 않다.",
      "멀리서 종소리가 들린 것 같았다. 즉위식까지 남은 날이 머릿속을 떠나지 않는다.",
      "동료가 작게 고개를 끄덕인다. 말은 없어도 생각하는 것은 같았다.",
    ],
    combatNext: (e: string) => `그때, ${e}이(가) 앞을 가로막았다. 이제 싸울 수밖에 없다.`,
    conclusion: (o: string) => `――${o}.`,
    closing: "이곳에서 할 일은 끝났다. 당신은 다음 길로 눈을 돌렸다.",
    fixed: "여기서부터는 스스로 길을 골라야 한다.",
    merchant: "멀리서 귀에 익은 방울 소리와 짐수레 삐걱임이 들렸다.",
    pad: "비 냄새가 아직 희미하게 남아 있다.",
    choices: [
      ch("정면으로 당당히 나선다", "bold", "move"),
      ch("그늘에서 상황을 살핀다", "careful", "observe"),
      ch("다정하게 말을 건다", "social", "talk", "good", "small"),
      ch("위협해서 입을 열게 한다", "wild", "talk", "evil", "small"),
      ch("곤란한 사람을 돕는다", "social", "use", "good", "big"),
      ch("틈을 봐서 짐을 슬쩍한다", "wild", "use", "evil", "big"),
      ch("함정이 없는지 신중히 살핀다", "careful", "observe"),
      ch("단숨에 달려 나간다", "bold", "move"),
    ],
    fight: (e: string) => `${e}에게 덤벼든다`,
    endingNote: "【데모 모드】 실제로는 Claude가 지금까지의 선택을 바탕으로 600~1000자의 결말을 씁니다.",
    journey: (maps: string, clues: string) => `여정에서 들른 곳은 ${maps}. 손에 넣은 단서는 ${clues}.`,
    none: "없음",
    stats: (s: GameState) => `체력 ${s.hp}, 정신력 ${s.mind}, 금화 ${s.gold}로 여정을 마쳤다.`,
    sep: ", ",
  },
} satisfies Record<Lang, unknown>;

export function demoTurn(s: GameState, b: SceneBrief): TurnProposal {
  const T = D[s.lang];
  const lines: string[] = [];
  if (b.choiceText) lines.push(T.picked(b.choiceText));
  if (b.lastCombat) {
    const e = b.lastCombat.enemy;
    lines.push(b.lastCombat.result === "win" ? T.combatWin(e) : b.lastCombat.result === "flee" ? T.combatFlee(e) : T.combatLose(e));
    if (b.lastCombat.revived) lines.push(T.revived);
  }
  if (b.step === 1) {
    const fated = b.extra.some((x) => /運命|운명/.test(x));
    if (b.place) lines.push(fated ? T.fated(b.place) : T.arrive(b.place));
    lines.push(b.premise);
    lines.push(...b.beats);
    for (const n of b.npcs.slice(0, 1)) lines.push(T.npcLine(n.name));
    if (b.goal && b.segKind !== "opening") lines.push(T.goal(b.goal));
  } else {
    if (!b.isConclusion) lines.push(T.middle[(s.turn + b.step) % T.middle.length]);
    lines.push(...b.beats);
    if (!b.isConclusion) for (const n of b.npcs.filter((x) => x.betrayHint)) lines.push(T.suspicious(n.name));
  }
  // extra のうち AI への書き方の指示はデモでは本文に出さない
  let merchant = false;
  for (const x of b.extra) {
    if (/ロッコ|로코/.test(x)) { merchant = true; continue; }
    if (/チュートリアル|튜토리얼|運命|운명|^[①②③④⑤]|^プレイヤーは|^플레이어는/.test(x)) continue;
    lines.push(x);
  }
  if (merchant) lines.push(T.merchant);
  if (b.combatNext) lines.push(T.combatNext(b.combatNext));
  if (b.isConclusion && b.outcomeLabel) {
    lines.push(T.conclusion(b.outcomeLabel));
    lines.push(T.closing);
  }
  if (b.fixedChoices) lines.push(T.fixed);
  const sep = s.lang === "ko" ? " " : "";
  let scene = lines.join(sep);
  while ([...scene].length < 90) scene += sep + T.pad;

  let choices: ProposedChoice[] = [];
  if (!b.isConclusion && !b.fixedChoices && !b.combatNext) {
    // タグが重ならないように3つ選ぶ
    const pool = T.choices;
    const start = (s.turn * 3 + s.seg.step) % pool.length;
    const picked: C[] = [];
    for (let i = 0; picked.length < 3 && i < pool.length * 2; i++) {
      const c = pool[(start + i * 3) % pool.length];
      if (!picked.some((p) => p.tag === c.tag || p.text === c.text)) picked.push(c);
    }
    choices = picked.map((c) => ({ ...c, starts_combat: false }));
    if (b.needsCombatChoice && b.enemy) {
      choices[0] = { ...ch(T.fight(b.enemy), "bold", "attack"), starts_combat: true };
      if (choices[1].tag === "bold") choices[1] = { ...T.choices[1], starts_combat: false };
    }
  }
  return { scene, mentions: [], state_changes: [], choices, summary_update: null };
}

export function demoEnding(s: GameState, b: EndingBrief): EndingProposal {
  const T = D[s.lang];
  const maps = s.visited.map((m) => mapDef(m).name[s.lang]).join(T.sep) || T.none;
  const clues = Object.keys(s.flags)
    .filter((f) => s.flags[f] && FLAG_NAMES[f])
    .map((f) => FLAG_NAMES[f][s.lang])
    .join(T.sep) || T.none;
  return {
    title: b.familyTitle,
    text: [b.skeleton, T.journey(maps, clues), T.stats(s), "", T.endingNote].join("\n"),
    key_choice: s.keyChoices[s.keyChoices.length - 1]?.text ?? "",
  };
}
