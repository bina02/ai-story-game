// 場所 (背景の絵と、場所が変わるときの移動の台詞)。
// 絵は public/img/bg/bg_<場所 id>.png。なければ今までどおり絵なしで表示する。

import type { GameState } from "../types";
import type { L } from "../i18n";
import { MAPS } from "./world";

const n = (ja: string, ko: string): L => ({ ja, ko });

/** 수도의 장소 (지도가 아닌 곳) 의 이름 */
export const PLACE_NAMES: Record<string, L> = {
  castle_gate: n("王都の城門", "수도 성문"),
  drain: n("地下墓所の道", "지하 납골당 길"),
  north_tower: n("鐘楼の地下牢", "종탑 지하 감옥"),
  throne_hall: n("大聖堂の祭壇", "대성당 제단"),
  camp: n("野営地", "야영지"),
};

/** 그 장소에 닿았을 때의 이동 대사 */
export const PLACE_ARRIVE: Record<string, L> = {
  plague_village: n("街道を一日歩くと、戸に板を打ちつけた家の並ぶ村が見えてくる。", "가도를 하루 걷자, 문에 판자를 못질한 집들이 늘어선 마을이 보인다."),
  great_river: n("丘を下ると、向こう岸の見えない大河に出る。舟はみな岸に引き上げられている。", "언덕을 내려가자 건너편이 보이지 않는 큰 강이 나온다. 배는 모두 뭍에 끌어 올려져 있다."),
  ruined_abbey: n("川上の丘に、屋根の落ちた修道院が立っている。槌の音が聞こえる。", "강 위쪽 언덕에 지붕이 내려앉은 수도원이 서 있다. 망치 소리가 들린다."),
  black_forest: n("畑の畝がそのまま木の根に変わっている。森が、村のほうへ歩いてきているのだ。", "밭이랑이 그대로 나무뿌리로 바뀌어 있다. 숲이 마을 쪽으로 걸어오고 있는 것이다."),
  capital_ruins: n("王都の城壁が見えるところまで戻ってきた。崩れた鐘楼の上で、黒い渦が回っている。", "수도의 성벽이 보이는 곳까지 돌아왔다. 무너진 종탑 위에서 검은 소용돌이가 돌고 있다."),
  castle_gate: n("赤い月が昇りはじめた。城門の松明が、いつもの倍ともされている。", "붉은 달이 뜨기 시작했다. 성문의 횃불이 평소의 곱절로 밝혀져 있다."),
  drain: n("修道院の裏の石蓋を持ち上げ、棺の並ぶ暗い道へ降りる。", "수도원 뒤의 돌 뚜껑을 들어 올리고, 관이 늘어선 어두운 길로 내려간다."),
  north_tower: n("鐘楼の階段を、鐘ではなく下へ向かって降りる。", "종탑의 계단을, 종이 아니라 아래쪽으로 내려간다."),
  throne_hall: n("大聖堂の扉が開く。祭壇の上に、空の銀の皿が三つ並んでいる。", "대성당의 문이 열린다. 제단 위에 빈 은 접시 셋이 놓여 있다."),
  camp: n("街道を外れたところで火を起こし、夜を越す。", "가도를 벗어난 곳에 불을 피우고 밤을 보낸다."),
};

/** 今いる場所の id (背景の絵と移動の台詞に使う) */
export function placeOf(s: GameState): string | null {
  const g = s.seg;
  if (g.kind === "opening") return "castle_gate";
  if (g.kind === "interlude") return "camp";
  if (g.kind === "inside" && s.finale.route === "drain") return "drain";
  return g.map;
}

export function placeName(id: string, lang: "ja" | "ko"): string {
  return (MAPS.find((m) => m.id === id)?.name ?? PLACE_NAMES[id])?.[lang] ?? "";
}
