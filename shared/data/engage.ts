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
  plague_wolf: n("目の濁った狼が、泡を吹いて飛びかかってくる。", "눈이 흐린 늑대가 거품을 물고 달려든다."),
  ghoul: n("黒く固まった肉をくわえたまま、屍喰らいが顔を上げる。", "검게 굳은 살점을 문 채, 시체 파먹는 것이 고개를 든다."),
  river_thug: n("櫂を握った男たちが岸をふさぐ。「恨むなよ。赤い姐さんの言いつけでな」", "노를 쥔 사내들이 기슭을 막는다. \"원망은 마라. 붉은 누님이 시킨 일이라.\""),
  paladin: n("聖騎士が戦棍を構える。「聖女様の狩人でも、異端をかばうなら同じことだ」", "성기사가 철퇴를 든다. \"성녀님의 사냥꾼이라도, 이단을 감싸면 마찬가지다.\""),
  thornling: n("茨の束がほどけ、獣の形になって立ち上がる。", "가시덤불 뭉치가 풀리더니 짐승의 모습으로 일어선다."),
  gate_guard: n("城門の聖騎士たちが槍を向ける。「心臓を持たぬ狩人は通すなとの仰せだ！」", "성문 성기사들이 창을 겨눈다. \"심장 없는 사냥꾼은 들이지 말라는 분부다!\""),
  shade_hound: n("棺の列のあいだから、黒く固まった死者が起き上がる。", "늘어선 관 사이에서, 검게 굳은 죽은 자가 일어선다."),
  walter: n("ヴァルターが聖剣を抜く。「聖女様のもとへは、私を越えてから行け」", "발터가 성검을 뽑는다. \"성녀님께는 나를 넘고 나서 가라.\""),
  devil: n("祭壇の前で、聖女がゆっくりと振り返る。その影だけが、先に笑った。", "제단 앞에서 성녀가 천천히 돌아선다. 그 그림자만이 먼저 웃었다."),
  devil_bound: n("イルサの声が地の底に響く。鎖のような言葉をまとったまま、悪魔が身を起こす。", "이르사의 목소리가 땅 밑에 울린다. 사슬 같은 말을 두른 채, 악마가 몸을 일으킨다."),
  nahal: n("目のない白い蛇が、川面を割って鎌首をもたげる。", "눈 없는 흰 뱀이 강물을 가르며 머리를 쳐든다."),
  orn: n("大鹿が角の火を揺らし、ひづめで地を掻く。", "큰 사슴이 뿔의 불을 흔들며 발굽으로 땅을 긁는다."),
  bes: n("数千羽の鴉がひとつの翼になって、頭上から降ってくる。", "까마귀 수천 마리가 하나의 날개가 되어 머리 위에서 쏟아진다."),
  devil_true: n("目も、手も、心臓もそろった悪魔が立ち上がる。もう逃げ場はない。", "눈도, 손도, 심장도 갖춘 악마가 일어선다. 이제 도망칠 곳은 없다."),
};

export type CombatIntro = { title: string; choice: string | null; text: string };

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
  const line = fightLine(s) ?? ENGAGE[enemyId]?.[lang] ?? midbossLine(s, (mb?.enemy ?? enemy(enemyId)).name[lang]);
  if (!title) title = mb ? mb.enemy.name[lang] : enemy(enemyId).name[lang];
  return { title, choice: choice ?? null, text: line };
}
