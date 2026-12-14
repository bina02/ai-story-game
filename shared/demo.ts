// デモモード (API キー未設定時) の仮の AI。
// コードが決めた場面の条件 (SceneBrief) から、決まった型の文章と選択肢を組み立てる。
// 本番では Claude が同じ条件で場面を書く。流れ・戦闘・商店・エンディングの判定は本番と同じ。

import { josa } from "./josa";
import { mapDef } from "./data/world";
import { FLAG_NAMES, type Lang } from "./i18n";
import type { EndingBrief, EndingProposal, ProposedChoice, SceneBrief, TurnProposal } from "./proposal";
import { bondList } from "./reunion";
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
    npcLine: (n: string) => `${n}がこちらを見ている。`,
    introduce: (n: string) => `「${n}だ」と、その人は名乗った。`,
    suspicious: (n: string) => `${n}は時おり、出口のほうへちらりと目をやる。`,
    goal: (g: string) => `目的は一つ――${g}。`,
    middle: [
      "あなたは足を止め、周りを確かめた。",
      "手がかりは、まだどこかにある。",
      "即位式までの日数が頭をよぎる。",
      "相棒が小さく頷いた。",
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
    after: { helped: (n: string) => `${n}は、あの時のことを忘れていない。`, wronged: (n: string) => `${n}との間には、わだかまりが残った。`, none: (n: string) => `${n}の消息は、風の便りに聞くだけだ。` },
    pickaxe: "あなたはハンスのつるはしをエルナに手渡した。エルナは黙って、それを胸に抱いた。",
    endingNote: "【デモモード】本番では Claude が、ここまでの選択をもとに400〜600文字の結末を書きます。",
    journey: (maps: string, clues: string) => `旅で訪れたのは${maps}。手にした手がかりは${clues}。`,
    none: "なし",
    stats: (s: GameState) => `体力${s.hp}、精神力${s.mind}、金貨${s.gold}で旅を終えた。`,
    sep: "、",
  },
  ko: {
    picked: (t: string) => `「${t}」――당신은 그렇게 정했다.`,
    arrive: (p: string) => `${p}에 도착했다.`,
    fated: (p: string) => `추격을 피해 길을 고르다 보니, 이끌리듯 ${p}에 닿았다.`,
    combatWin: (e: string) => `${josa(e, "과")}의 싸움에서 이기고, 당신은 숨을 골랐다.`,
    combatFlee: (e: string) => `${e}에게서 간신히 벗어나, 그늘에서 심장이 가라앉기를 기다렸다.`,
    combatLose: (e: string) => `${e}에게 무릎을 꿇었다. 분함이 가슴에 남는다.`,
    revived: "한 번은 쓰러졌지만, 아직 끝나지 않았다.",
    npcLine: (n: string) => `${josa(n, "이")} 이쪽을 보고 있다.`,
    introduce: (n: string) => `"${n}${hasBatchim(n) ? "이야" : "야"}." 그 사람이 이름을 밝혔다.`,
    suspicious: (n: string) => `${josa(n, "은")} 이따금 출구 쪽을 힐끔거린다.`,
    goal: (g: string) => `목적은 하나――${g}.`,
    middle: [
      "당신은 걸음을 멈추고 주위를 살폈다.",
      "단서는 아직 어딘가에 있다.",
      "즉위식까지 남은 날이 머리를 스친다.",
      "동료가 작게 고개를 끄덕였다.",
    ],
    combatNext: (e: string) => `그때, ${josa(e, "이")} 앞을 가로막았다. 이제 싸울 수밖에 없다.`,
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
    after: { helped: (n: string) => `${josa(n, "은")} 그때 일을 잊지 않았다.`, wronged: (n: string) => `${josa(n, "과")}의 사이에는 앙금이 남았다.`, none: (n: string) => `${n}의 소식은 바람결에 들을 뿐이다.` },
    pickaxe: "당신은 한스의 곡괭이를 엘나에게 건넸다. 엘나는 말없이 그것을 품에 안았다.",
    endingNote: "【데모 모드】 실제로는 Claude가 지금까지의 선택을 바탕으로 350~500자의 결말을 씁니다.",
    journey: (maps: string, clues: string) => `여정에서 들른 곳은 ${maps}. 손에 넣은 단서는 ${clues}.`,
    none: "없음",
    stats: (s: GameState) => `체력 ${s.hp}, 정신력 ${s.mind}, 금화 ${s.gold}로 여정을 마쳤다.`,
    sep: ", ",
  },
} satisfies Record<Lang, unknown>;

/** 韓国語の最後の文字にパッチムがあるか */
function hasBatchim(w: string): boolean {
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
}

const JOSA: [string, string][] = [["이", "가"], ["은", "는"], ["을", "를"], ["과", "와"]];

/** 初めて会う人物の名前を前置きの文から外す (「宿の女将エルナが」→「宿の女将が」) */
export function hideName(text: string, name: string, lang: Lang): string {
  if (!text.includes(name)) return text;
  if (lang === "ja") return text.split(name).join("");
  return text.replace(new RegExp(`(\\S*) ${name}(이|가|은|는|을|를|과|와)?`, "g"), (_m, before: string, j?: string) => {
    if (!j || !before) return before ? before + (j ?? "") : j ?? "";
    const pair = JOSA.find((p) => p.includes(j))!;
    return before + (hasBatchim(before) ? pair[0] : pair[1]);
  });
}

/** AI への書き方の指示 (デモ・予備の文章には出さない) */
const INSTRUCTION = /プレイヤーは|플레이어는|プレイヤーが選んだ|플레이어가 고른|まだ戦いにならない|아직 싸움이 되지|숨은 사정|隠れた事情|まだ明かさない|아직 밝히지|反転は|반전은|事情は半分|사정은 절반|選択肢|선택지|場面の終わり|장면의 끝|장면 끝에서|コード|코드|一言で語る|한마디로 이야기한다|勧める|권하는|任せる|맡기겠다|書くこと|쓸 것|넣을 것|入れること|描くこと|그릴 것/;
function isInstruction(x: string): boolean {
  return INSTRUCTION.test(x);
}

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
    if (b.place && fated) lines.push(T.fated(b.place));
    // 初めて会う人物は名前を伏せて見せ、名乗らせる
    const fresh = [...b.npcs, ...(b.cast ?? [])].filter((x) => x.firstMeet);
    lines.push(fresh.reduce((t, x) => hideName(t, x.name, s.lang), b.premise));
    lines.push(...b.beats.filter((x) => !isInstruction(x)));
    for (const n of b.npcs.slice(0, 1)) lines.push(n.firstMeet ? T.introduce(n.name) : T.npcLine(n.name));
    if (b.goal && b.segKind !== "opening") lines.push(T.goal(b.goal));
  } else {
    if (!b.isConclusion) lines.push(T.middle[(s.turn + b.step) % T.middle.length]);
    lines.push(...b.beats.filter((x) => !isInstruction(x)));
    if (!b.isConclusion) for (const n of b.npcs.filter((x) => x.betrayHint)) lines.push(T.suspicious(n.name));
  }
  // extra のうち AI への書き方の指示はデモでは本文に出さない
  let merchant = false;
  for (const x of b.extra) {
    if (/ロッコ|로코/.test(x)) { merchant = true; continue; }
    if (/チュートリアル|튜토리얼|運命|운명|^[①②③④⑤]/.test(x) || isInstruction(x)) continue;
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
  while ([...scene].length < 60) scene += sep + T.pad;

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
    text: [
      b.skeleton,
      T.journey(maps, clues),
      T.stats(s),
      ...bondList(s).map((x) => T.after[x.bond](x.name)),
      ...(b.notes?.some((x) => /ハンス|한스/.test(x)) ? [T.pickaxe] : []),
      "",
      T.endingNote,
    ].join("\n"),
    key_choice: s.keyChoices[s.keyChoices.length - 1]?.text ?? "",
  };
}
