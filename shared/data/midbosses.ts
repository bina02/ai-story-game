// 단계 끝에 서는 중간 보스. 한 단계에 후보가 여럿이면 그중 하나가 뽑히고, 후보가 없는 단계는 싸움 없이 밤을 맞는다.
// beast = 세 짐승 (악마를 가둔 수호자). 이기면 「심장을 벤다 / 칼을 거둔다」를 고른다 (shared/beasts.ts).

import type { L } from "../i18n";
import type { EnemyDef } from "./enemies";

const n = (ja: string, ko: string): L => ({ ja, ko });

export type MidBoss = {
  tier: 1 | 2 | 3 | 4 | 5;
  enemy: EnemyDef;
  beast?: boolean;
  story: L; // 내력
  intro: L; // 막아서는 장면 (글 묶음에 글이 없을 때 쓴다)
  after: L; // 쓰러뜨린 뒤
};

export const MIDBOSSES: MidBoss[] = [
  {
    tier: 2,
    beast: true,
    enemy: { id: "nahal", name: n("白蛇ナハル", "흰 뱀 나할"), hp: 46, atk: [7, 10], def: 2, hit: 75, flee: 45, gold: 0, crit: 8, solo: [0.5, 0.9], attack: n("締めつけ", "휘감기"), faints: true, maxRounds: 14 },
    story: n("大河の底で悪魔の目を抱いている白い水蛇。封印へ近づく舟だけを沈める", "큰 강바닥에서 악마의 눈을 감싸고 있는 흰 물뱀. 봉인 쪽으로 다가오는 배만 뒤집는다"),
    intro: n("川面が割れ、舟より長い白い蛇が身を起こす。", "강물이 갈라지고, 배보다 긴 흰 뱀이 몸을 일으킨다."),
    after: n("白い蛇は浅瀬に身を横たえ、荒い息をついている。", "흰 뱀이 얕은 물에 몸을 누이고 거친 숨을 쉰다."),
  },
  {
    tier: 4,
    beast: true,
    enemy: { id: "orn", name: n("火角の鹿オルン", "불뿔 사슴 오른"), hp: 50, atk: [8, 11], def: 3, hit: 62, flee: 40, gold: 0, crit: 10, solo: [0.6, 1.0], attack: n("突進", "돌진"), faints: true, maxRounds: 14 },
    story: n("黒い森の根の下に悪魔の手を押さえている大鹿。封印を隠すために森を育てる", "검은 숲의 뿌리 밑에 악마의 손을 눌러 두고 있는 큰 사슴. 봉인을 가리려고 숲을 키운다"),
    intro: n("木々が道を開け、角の先に火を灯した家ほどもある鹿が歩み出る。", "나무들이 길을 열고, 뿔 끝에 불이 타는 집채만 한 사슴이 걸어 나온다."),
    after: n("大鹿は膝を折り、角の火が小さくなる。", "큰 사슴이 무릎을 꿇고, 뿔의 불이 작아진다."),
  },
  {
    tier: 5,
    beast: true,
    enemy: { id: "bes", name: n("鐘楼の鴉ベス", "종탑의 까마귀 베스"), hp: 50, atk: [6, 9], def: 2, hit: 85, flee: 35, gold: 0, crit: 18, solo: [0.6, 1.0], attack: n("無数のくちばし", "수많은 부리"), faints: true, maxRounds: 14 },
    story: n("崩れた鐘楼の上で悪魔の心臓を守る、数千羽の鴉がひとつになった大きな鳥。疫病の来る村へ先に飛んで知らせる", "무너진 종탑 위에서 악마의 심장을 지키는, 까마귀 수천 마리가 하나로 뭉친 큰 새. 역병이 올 마을에 먼저 날아가 알린다"),
    intro: n("鐘楼の上の黒い渦がほどけ、ひとつの大きな鳥の形になって降りてくる。", "종탑 위의 검은 소용돌이가 풀리더니, 커다란 새 한 마리의 모습이 되어 내려온다."),
    after: n("鴉たちは地面に散らばり、羽を震わせている。", "까마귀들이 땅에 흩어져 날개를 떨고 있다."),
  },
];

export const MIDBOSS_ENEMIES: EnemyDef[] = MIDBOSSES.map((m) => m.enemy);

export function midBoss(id: string): MidBoss | undefined {
  return MIDBOSSES.find((m) => m.enemy.id === id);
}
