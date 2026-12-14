// 戦闘が始まる前に、なぜ戦うことになったのかを会話窓で見せる台詞。
// 選んだ行動 (あれば) → 事件の名前 → 敵ごとの台詞、の順で組み立てる。

import type { GameState } from "../types";
import type { L } from "../i18n";
import { enemy } from "./enemies";
import { eventDef } from "./events";
import { midBoss } from "./midbosses";
import { fightLine } from "../story";

const n = (ja: string, ko: string): L => ({ ja, ko });

export const ENGAGE: Record<string, L> = {
  wolves: n("血の匂いを嗅ぎつけた狼の群れが、まわりを囲む。退く道はない。", "피 냄새를 맡은 늑대 무리가 주위를 에워싼다. 물러설 길이 없다."),
  bandit: n("野盗たちが道をふさぎ、刃を抜く。「持ってるものを全部置いていけ！」", "도적들이 길을 막고 칼을 뽑는다. \"가진 걸 전부 내놔라!\""),
  pursuer: n("宰相の追っ手がこちらの顔に気づいた。「手配書のやつだ、捕らえろ！」", "재상의 추격대가 이쪽 얼굴을 알아본다. \"수배서의 그놈이다, 잡아라!\""),
  mercenary: n("金で雇われた傭兵が前に立ちはだかる。「恨むなよ。仕事なんでな」", "돈에 고용된 용병이 앞을 가로막는다. \"원망은 마라. 일이니까.\""),
  spy: n("正体を見抜かれた帝国の密偵が、短剣を抜く。口をふさぐつもりだ。", "정체가 들킨 제국의 밀정이 단검을 뽑아 든다. 입을 막으려는 것이다."),
  bear: n("茂みが割れ、飢えた大熊が立ち上がる。逃げる隙はない。", "수풀이 갈라지고 굶주린 큰곰이 일어선다. 도망칠 틈이 없다."),
  imperial_mage: n("帝国の魔術師が指先に雷を集める。「ここで見たものは、持ち帰らせない」", "제국의 마술사가 손끝에 번개를 모은다. \"여기서 본 것은 가지고 나갈 수 없다.\""),
  rou_duel: n("ロウが剣を抜く。「言葉じゃ信じない。剣で見せてみろ」", "로우가 검을 뽑는다. \"말로는 못 믿어. 검으로 보여 줘.\""),
  gate_guard: n("城門の衛兵たちが槍を向ける。「即位式まで、誰も通すなとの命令だ！」", "성문 경비병들이 창을 겨눈다. \"즉위식까지 아무도 들이지 말라는 명령이다!\""),
  tower_guard: n("北の塔の看守が灯りを突きつけて叫ぶ。「誰だ！ 脱獄だ！」", "북탑 간수가 등불을 들이대며 외친다. \"누구냐! 탈옥이다!\""),
  shade_hound: n("闇の奥で、影の猟犬が牙をむく。宰相が放った猟犬だ。", "어둠 속에서 그림자 들개가 이빨을 드러낸다. 재상이 풀어 놓은 사냥개다."),
  ash_possessed: n("灰に憑かれた者がよろめきながら迫ってくる。その目に、もう人の光はない。", "재에 홀린 자가 비틀거리며 다가온다. 그 눈에는 더 이상 사람의 빛이 없다."),
  black_hand: n("黒手が影を引きずって現れる。「その手のひら、見せてもらおうか」", "흑수가 그림자를 끌고 나타난다. \"그 손바닥, 좀 보여 줘야겠는데.\""),
  nameless: n("名をなくした者が行く手をふさぐ。何かを取り戻そうとするように、手を伸ばしてくる。", "이름을 잃은 자가 길을 막는다. 무언가를 되찾으려는 듯 손을 뻗어 온다."),
  ash_knight: n("封印石の部屋の前で、灰の騎士が剣を構える。ここを通るには、彼を倒すしかない。", "봉인석 방 앞에서 재의 기사가 검을 든다. 이곳을 지나려면 그를 쓰러뜨리는 수밖에 없다."),
  volg_demon: n("ヴォルグが王冠を手にしたまま振り返る。「ここまで来たか。ならば、止めるしかない」", "볼그가 왕관을 손에 든 채 돌아선다. \"여기까지 왔나. 그렇다면 막을 수밖에.\""),
  azrem_bound: n("封印石がひび割れ、半ば目覚めた灰の王が身を起こす。今止めなければ、すべてが終わる。", "봉인석이 갈라지고, 반쯤 깨어난 재의 왕이 몸을 일으킨다. 지금 막지 못하면 모든 것이 끝난다."),
  azrem: n("封印の解けた灰の王が姿を現す。もう逃げ場はない。", "봉인이 풀린 재의 왕이 모습을 드러낸다. 이제 도망칠 곳은 없다."),
};

export type CombatIntro = { title: string; choice: string | null; text: string };

/** 始まりの戦い: 直前の場面が追っ手 (看守) の台詞で終わるので、ここでは繰り返さず、主人公が構えるところだけを書く (始まりの場面が3種類あるので場所にも触れない) */
const OPENING_RIAN = n("あなたは布をほどく代わりに、剣の柄を握った。追っ手が槍を構えた。", "당신은 천을 푸는 대신 검자루를 잡았다. 추격대가 창을 겨눴다.");
const OPENING_MIRA = n("逃げ道は看守の向こうにあった。あなたの手のひらに、もう一度光が集まった。看守が棍棒を振り上げた。", "달아날 길은 간수 너머에 있었다. 당신의 손바닥에 다시 빛이 모였다. 간수가 곤봉을 치켜들었다.");

const MIDBOSS_LINES: L[] = [
  n("{name}が行く手をふさぐ。避けては通れない戦いだ。", "상대는 {name}. 피해 갈 수 없는 싸움이었다."),
  n("{name}は一歩も退かない。言葉で通れる相手ではなかった。", "상대는 {name}. 한 걸음도 물러서지 않았다. 말로 지나갈 수 있는 상대가 아니었다."),
  n("{name}との間に、もう逃げ込める物陰はない。あなたは武器を構えた。", "상대는 {name}. 이제 몸을 숨길 그늘도 없었다. 당신은 무기를 들었다."),
];
const midbossLine = (s: GameState, name: string) => MIDBOSS_LINES[s.tier % MIDBOSS_LINES.length][s.lang].replace("{name}", name);

/** 戦闘の前に会話窓に出す台詞 (見出しと本文) */
export function combatIntro(s: GameState, enemyId: string, choice?: string | null): CombatIntro {
  const lang = s.lang;
  const g = s.seg;
  let title = "";
  if (g.kind === "event" || g.kind === "align") {
    try {
      title = eventDef(g.id).title[lang];
    } catch {
      title = "";
    }
  }
  const mb = midBoss(enemyId);
  const opening = g.kind === "opening" ? (enemyId === "pursuer" ? OPENING_RIAN[lang] : enemyId === "tower_guard" ? OPENING_MIRA[lang] : null) : null;
  const line = fightLine(s) ?? opening ?? (mb ? midbossLine(s, mb.enemy.name[lang]) : ENGAGE[enemyId]?.[lang] ?? midbossLine(s, enemy(enemyId).name[lang]));
  if (!title) title = mb ? mb.enemy.name[lang] : enemy(enemyId).name[lang];
  return { title, choice: choice ?? null, text: line };
}
