// デモモード (API キー未設定時) の仮の AI。
// 画面とゲームの流れを確かめるためのもの。物語は固定の文だが、
// 選んだ選択肢ごとに「結果の文」と数値の変化が変わる。

import type { Lang } from "../../shared/i18n";
import type { EndingProposal, StateChange, TurnProposal } from "../../shared/proposal";
import type { ChoiceTag, GameState } from "../../shared/types";

import { c, type DemoScene } from "./mock-types";
import { SCENES_KO } from "./mock.ko";

const SCENES_JA: DemoScene[] = [
  {
    scene: "雨が石畳を叩いている。松明の明かりが揺れ、城門の影が長く伸びた。見知らぬ相手と目が合い、互いに息をのむ。遠くから鎧の擦れる音が近づいてくる。バレンの衛兵たちだ。",
    choices: [
      c("衛兵に正面から名乗り出る", "bold", "talk", "あなたは一歩前に出て名を告げた。槍の穂先が一斉にこちらを向き、バレンが低く唸る。『度胸だけは認めてやる』。"),
      c("城壁の陰に身を隠す", "careful", "move", "あなたは相手の腕を引き、崩れた城壁の陰に滑り込んだ。衛兵の足音がすぐそばを通り過ぎていく。"),
      c("相手に手を組もうと持ちかける", "social", "talk", "『一人では無理だ。組まないか』。相手は一瞬迷い、小さく頷いた。雨の中、二人の影が並ぶ。"),
    ],
  },
  {
    scene: "夜明け前の城下町。濡れた屋根から雫が落ちる。宿屋の窓だけがぼんやりと明るく、中から笑い声と酒の匂いが漏れてくる。情報を集めるなら、ここが一番だ。",
    choices: [
      c("宿屋に入って酒場の客に紛れる", "social", "move", "暖炉の前の席に座ると、酔った商人がしきりに『北の塔』の話をしていた。耳を傾けるだけで、噂は勝手に集まってくる。"),
      c("裏口から宿屋の帳簿を覗く", "wild", "use", "裏口の錠は古く、簡単に外れた。帳簿には宰相邸へ運ばれた大量の食料が記されている。誰のための食料だ？"),
      c("屋根の上から町を見張る", "careful", "observe", "屋根に登ると、衛兵の巡回の道筋が手に取るように分かった。北の塔の方角にだけ、見張りが二重についている。"),
    ],
  },
  {
    scene: "城下町の路地は静まり返っている。閉ざされた店の軒先で、老婆が小声で噂を語っていた。『王様は死んじゃいない、北の塔に灯りが見えたんだよ』。背後で誰かが足を止めた気配がする。",
    choices: [
      c("老婆に詳しく話を聞く", "social", "talk", "銅貨を一枚握らせると、老婆は目を細めた。『塔の地下に、毎晩パンが運ばれていくのさ。死人は飯を食わないだろう？』"),
      c("気配の主を確かめる", "bold", "observe", "振り向きざまに路地の奥へ踏み込む。逃げ去る外套の裾に、宰相家の紋章が縫い取られていた。見張られている。"),
      c("人混みに紛れて立ち去る", "careful", "move", "朝市に集まる人々の間を縫って歩く。気配はしばらくついてきたが、魚屋の角を曲がったところで消えた。"),
    ],
  },
  {
    scene: "町外れの古い井戸の底から、冷たい風が吹き上げてくる。噂では、この井戸は地下水路につながっているという。縄は古びて、ところどころ擦り切れていた。",
    choices: [
      c("縄を伝って井戸を降りる", "bold", "move", "縄が軋むたびに心臓が跳ねた。最後の数歩で縄が切れ、あなたは冷たい水の中に落ちた。だが、道は見つかった。"),
      c("新しい縄を買いに戻る", "careful", "use", "雑貨屋で丈夫な縄を買い直した。財布は軽くなったが、安全に井戸の底へ降りることができた。"),
      c("井戸に石を落として深さを測る", "wild", "observe", "石は長い間落ち続け、やがて遠くで水音が響いた。そのとき、井戸の底から誰かの咳払いが聞こえた。"),
    ],
  },
  {
    scene: "地下水路は冷たい水音に満ちていた。壁には古い王家の紋章が刻まれている。この道を使えば城の内側へ抜けられるはずだ。だが曲がり角の先に、小さな灯りが揺れている。",
    choices: [
      c("灯りに向かって声をかける", "social", "talk", "『誰だ』と返ってきたのは、震える少年の声だった。宰相邸から逃げてきた下働きだという。少年は抜け道を知っていた。"),
      c("水に潜って灯りをやり過ごす", "wild", "move", "息を止めて冷たい水に沈む。灯りが頭上を通り過ぎた。浮かび上がったとき、全身が凍えていた。"),
      c("剣を抜いて待ち構える", "bold", "attack", "曲がり角から現れた男の喉元に刃を突きつける。男は両手を上げた。『待て、俺は騎士団の生き残りだ』。"),
    ],
  },
  {
    scene: "水路の出口は宰相邸の裏庭に通じていた。生け垣の向こうで、見張りの兵があくびをしている。屋敷の二階の窓に、少女の影が一瞬だけ映った。",
    choices: [
      c("見張りの気をそらす", "wild", "use", "小石を遠くの茂みに投げると、見張りは槍を構えてそちらへ向かった。わずかな隙に、あなたは屋敷の壁際へ走った。"),
      c("窓の少女に合図を送る", "social", "talk", "手を振ると、少女は驚いた顔で窓に張りついた。唇の動きで『たすけて』と言っている。バレンの娘だろうか。"),
      c("見張りの交代を待つ", "careful", "observe", "一刻ほど待つと、見張りが交代した。新しい兵は眠そうで、門の閂をかけ忘れている。"),
    ],
  },
  {
    scene: "宰相邸の窓には遅くまで明かりが灯っていた。机の上に置かれた封書が、窓越しにかすかに見えた。あの封蝋は隣国の帝国のものだ。心臓の音がやけに大きく聞こえる。",
    choices: [
      c("見張りの隙に封書を奪う", "bold", "use", "窓を押し開け、封書を懐にねじ込む。廊下の向こうで足音がした。走れ。あなたは庭へ飛び降りた。"),
      c("しばらく様子をうかがう", "careful", "observe", "物陰から見ていると、ヴォルグ宰相本人が封書を読み返し、満足げに笑った。『三日目の正午ですな』。"),
      c("屋根づたいに忍び込む", "wild", "move", "濡れた瓦に足を取られながら、屋根裏の窓から屋敷に入り込んだ。埃っぽい暗がりの中、下の部屋から話し声が聞こえる。"),
    ],
  },
  {
    scene: "屋敷を抜け出した先で、バレンが一人で待っていた。槍は地面に突き立てたままだ。『……娘はどこにいた』。その声は、命令口調ではなかった。",
    choices: [
      c("娘の居場所を正直に教える", "social", "talk", "あなたが二階の部屋のことを告げると、バレンは目を閉じた。『礼を言う。……北の塔の鍵は、俺が持っている』。"),
      c("鍵と引き換えだと迫る", "bold", "talk", "『鍵を渡せ。そうすれば娘を助ける手伝いをする』。バレンは長く黙り、やがて腰の鍵束に手をやった。"),
      c("答えずに立ち去る", "careful", "move", "あなたは何も言わずに背を向けた。背後でバレンが何かを叫んだが、雨音にかき消された。"),
    ],
  },
  {
    scene: "北の塔の階段は果てしなく続くように思えた。最上段の扉の向こうから、かすれた声が聞こえた。『そこに誰かおるのか……余はまだ、生きておるぞ』。",
    choices: [
      c("扉を開けて声の主に会う", "bold", "move", "扉の向こうにいたのは、やせ細った老人だった。だがその瞳には、確かに王の光が宿っていた。"),
      c("合言葉を小声で問いかける", "careful", "talk", "『暁の女神は』と問うと、『王冠を照らす』と返ってきた。王家の者しか知らない言葉だ。"),
      c("扉を壊してでも中へ入る", "wild", "attack", "肩から体当たりすると、古い扉は三度目で砕けた。轟音が塔に響く。見張りに気づかれたかもしれない。"),
    ],
  },
  {
    scene: "王を連れて塔を降りると、外はもう夕暮れだった。三日目の正午まで、残された時間はわずかだ。王は息を整えながら言った。『余を玉座の間へ連れて行け』。",
    choices: [
      c("王を背負って急ぐ", "bold", "move", "王の体は驚くほど軽かった。あなたは歯を食いしばって走り続けた。"),
      c("まず王を休ませる", "careful", "use", "隠れ家で温かい粥を食べさせると、王の顔に少し血の気が戻った。だが時間は容赦なく過ぎていく。"),
      c("町の人々に王の生存を知らせる", "social", "talk", "王の顔を見た市場の人々がどよめいた。噂は風より速く広がり、城へ向かう人の列ができ始めた。"),
    ],
  },
  {
    scene: "三日目の朝。城の大門の前には、即位式を見ようと人々が集まっていた。門の衛兵の中に、バレンの姿がある。彼は一瞬だけ、こちらを見た。",
    choices: [
      c("バレンに目で合図する", "social", "talk", "バレンは小さく頷き、部下たちに何か命じた。門の脇の小扉が、音もなく開いた。"),
      c("群衆に紛れて門をくぐる", "careful", "move", "肩を寄せ合う人々の間を、あなたはゆっくりと進んだ。誰もあなたに気づかない。"),
      c("門の上から王の名を叫ぶ", "wild", "talk", "『国王エドリック三世は生きている！』。あなたの声に、群衆が一斉に振り返った。"),
    ],
  },
  {
    scene: "玉座の間には貴族たちが集まり、ざわめきが天井に反響していた。ヴォルグ宰相がゆっくりと壇上へ進む。『皆さま、今日この日、王国は新たな夜明けを迎えるのですな』。冠が掲げられる。止めるなら、今しかない。",
    choices: [
      c("宰相の前に進み出て真実を告げる", "bold", "talk", "あなたの声が玉座の間に響き渡った。貴族たちが息をのみ、ヴォルグの笑みが初めて凍りついた。"),
      c("印章の指輪を高く掲げる", "wild", "use", "指輪が窓からの光を受けて輝いた。王の印を知らぬ者は、この国にいない。"),
      c("混乱に乗じて王を連れて逃げる", "careful", "move", "あなたは王の手を取り、裏の回廊へ走った。背後で宰相の怒声が響く。"),
    ],
  },
];

const SCENES: Record<Lang, DemoScene[]> = { ja: SCENES_JA, ko: SCENES_KO };

const TEXT = {
  ja: {
    bold: ["危険に正面から飛び込んだ", "勇気が自信になった"],
    careful: ["落ち着いて状況を見極めた", "慎重さには金がかかる"],
    social: ["情報や協力の礼を払った", "人とのつながりが支えになった"],
    wild: ["無茶が裏目に出た", "思いがけない幸運", "危ない橋を渡った"],
    time: "時が流れた",
    decided: (t: string) => `「${t}」――あなたはそう決めた。`,
    summary: (n: number) => `（デモ）ターン${n}までの物語。`,
    endingNote: "【デモモード】本番では Claude が、ここまでの選択をもとに600〜1000文字の結末を書きます。",
    endingStats: (s: GameState) =>
      `あなたの旅は${s.turn - 1}ターンで幕を閉じた。体力${s.stats.hp}、精神力${s.stats.mental}、金貨${s.stats.money}。`,
    firstStep: "最初の一歩",
    dead: { title: "雨に消えた誓い", text: "力尽きたあなたは、冷たい石畳の上に倒れた。遠くで即位式の鐘が鳴る。王を救うという誓いは、雨音の中に消えていった。" },
    other: { title: "語られざる結末", text: "物語はここで幕を閉じた。その先に何が待っていたのか、知る者はいない。" },
    // 最終場面の選択肢 (順番は SCENES の最後の場面と同じ) ごとのエンディング
    finals: [
      { title: "暁の帰還", category: "happy", text: "あなたの言葉に続いて、王が玉座の間に姿を現した。ヴォルグは衛兵に取り押さえられ、密約書は人々の前で読み上げられた。三日間の悪夢は終わり、王都に本当の夜明けが訪れた。" },
      { title: "指輪が照らした真実", category: "twist", text: "指輪の光を見た王は、静かに告げた。『その者こそ、余の血を継ぐ者である』。玉座の間は凍りつき、やがて歓声に包まれた。あなたは、思いもしなかった運命の前に立っていた。" },
      { title: "雨上がりの国境", category: "open", text: "王とともに城を抜け出し、あなたは国境の丘にたどり着いた。背後の王都では、新しい王の即位を告げる鐘が鳴っている。いつか必ず戻る――その誓いだけを胸に、あなたは歩き出した。" },
    ],
  },
  ko: {
    bold: ["위험에 정면으로 뛰어들었다", "용기가 자신감이 되었다"],
    careful: ["침착하게 상황을 살폈다", "신중함에는 돈이 든다"],
    social: ["정보와 도움의 대가를 치렀다", "사람과의 연결이 힘이 되었다"],
    wild: ["무모함이 역효과를 냈다", "뜻밖의 행운", "위험한 다리를 건넜다"],
    time: "시간이 흘렀다",
    decided: (t: string) => `「${t}」――당신은 그렇게 결심했다.`,
    summary: (n: number) => `(데모) ${n}턴까지의 이야기.`,
    endingNote: "【데모 모드】실제 게임에서는 Claude가 지금까지의 선택을 바탕으로 600~1000자의 결말을 씁니다.",
    endingStats: (s: GameState) =>
      `당신의 여정은 ${s.turn - 1}턴 만에 막을 내렸다. 체력 ${s.stats.hp}, 정신력 ${s.stats.mental}, 금화 ${s.stats.money}.`,
    firstStep: "첫걸음",
    dead: { title: "빗속에 사라진 맹세", text: "힘이 다한 당신은 차가운 돌바닥 위에 쓰러졌다. 멀리서 즉위식의 종이 울린다. 왕을 구하겠다는 맹세는 빗소리 속으로 사라져 갔다." },
    other: { title: "말해지지 않은 결말", text: "이야기는 여기서 막을 내렸다. 그 너머에 무엇이 기다리고 있었는지 아는 이는 없다." },
    finals: [
      { title: "새벽의 귀환", category: "happy", text: "당신의 말에 이어, 왕이 옥좌의 방에 모습을 드러냈다. 볼그는 경비병들에게 붙잡혔고, 밀약서는 사람들 앞에서 낭독되었다. 사흘간의 악몽은 끝나고, 왕도에 진정한 새벽이 찾아왔다." },
      { title: "반지가 비춘 진실", category: "twist", text: "반지의 빛을 본 왕이 조용히 말했다. \"그대야말로 짐의 피를 이은 자로다.\" 옥좌의 방은 얼어붙었고, 이윽고 환호로 가득 찼다. 당신은 생각지도 못한 운명 앞에 서 있었다." },
      { title: "비 갠 국경", category: "open", text: "왕과 함께 성을 빠져나온 당신은 국경의 언덕에 다다랐다. 등 뒤의 왕도에서는 새 왕의 즉위를 알리는 종이 울리고 있다. 언젠가 반드시 돌아온다――그 맹세만을 가슴에 품고, 당신은 걷기 시작했다." },
    ],
  },
} as const;

/** 選んだタグごとの数値の変化 (デモ用の簡単な規則) */
function changesFor(lang: Lang, tag: ChoiceTag | undefined, turn: number): StateChange[] {
  const t = TEXT[lang];
  const base = { target: "player", key: null, amount: null, value: null, name: null, desc: null };
  const stat = (key: string, amount: number, reason: string): StateChange => ({ ...base, op: "stat", key, amount, reason });
  switch (tag) {
    case "bold":
      return [stat("hp", -12, t.bold[0]), stat("mental", 5, t.bold[1])];
    case "careful":
      return [stat("mental", 4, t.careful[0]), ...(turn % 2 ? [stat("money", -3, t.careful[1])] : [])];
    case "social":
      return [stat("money", -5, t.social[0]), stat("mental", 6, t.social[1])];
    case "wild":
      return turn % 2 ? [stat("hp", -18, t.wild[0])] : [stat("money", 12, t.wild[1]), stat("mental", -6, t.wild[2])];
    default:
      return [];
  }
}

export function mockTurn(state: GameState, choiceText: string | null): TurnProposal {
  const lang = state.lang;
  const scenes = SCENES[lang];
  const idx = Math.min(scenes.length - 1, state.turn - 1);
  const picked = choiceText ? scenes.flatMap((s) => s.choices).find((ch) => ch.text === choiceText) : undefined;
  const tag = state.choices.find((ch) => ch.text === choiceText)?.tag;

  const changes = changesFor(lang, tag, state.turn);
  if (state.turn % 3 === 0) {
    changes.push({ op: "time_advance", target: "player", key: null, amount: 1, value: null, name: null, desc: null, reason: TEXT[lang].time });
  }
  const result = picked ? `${picked.result}\n\n` : choiceText ? `${TEXT[lang].decided(choiceText)}\n\n` : "";
  const signal = state.turn >= 13 ? "now" : state.turn >= 11 ? "approaching" : "none";

  return {
    scene: `${result}${scenes[idx].scene}`,
    mentions: [],
    state_changes: changes,
    choices: scenes[idx].choices.map(({ result: _r, ...ch }) => ch),
    ending_signal: signal,
    ending_reason: "(demo)",
    summary_update: state.turn % 5 === 0 ? TEXT[lang].summary(state.turn) : null,
  };
}

export function mockEnding(state: GameState, finalChoice: string | null): EndingProposal {
  const t = TEXT[state.lang];
  const dead = state.stats.hp <= 0 || state.stats.mental <= 0;
  const last = finalChoice ?? state.recentScenes.at(-1)?.choice ?? t.firstStep;
  if (dead) return { title: t.dead.title, category: "bad", text: t.dead.text, key_choice: last };
  const finalScene = SCENES[state.lang].at(-1)!;
  const i = finalScene.choices.findIndex((ch) => ch.text === last);
  const e = i >= 0 ? t.finals[i] : { ...t.other, category: "open" as const };
  return {
    title: e.title,
    category: e.category,
    text: `${t.endingNote}\n\n${e.text}\n\n${t.endingStats(state)}`,
    key_choice: last,
  };
}
