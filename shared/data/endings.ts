// エンディング系列 (どの系列かはコードがフラグで決め、AI はその中で文章と題名を書く)

import type { L } from "../i18n";

export type EndingCategory = "happy" | "dark" | "twist" | "open" | "tragic";
export type EndingFamilyId = "dawn_coronation" | "dark_crown" | "kings_return" | "hidden_prince" | "exile" | "regent_crowned";

export type EndingFamily = {
  id: EndingFamilyId;
  order: number;
  title: L;
  category: EndingCategory;
  coopOnly?: boolean;
  skeleton: L; // 人が書いた骨組みの文
};

const n = (ja: string, ko: string): L => ({ ja, ko });

export const ENDING_FAMILIES: EndingFamily[] = [
  {
    id: "dawn_coronation",
    order: 1,
    title: n("暁の戴冠式", "새벽의 대관식"),
    category: "happy",
    coopOnly: true,
    skeleton: n("二人が力を合わせて王を救い、真実を明かし、リアンが王の子として認められる。", "두 사람이 힘을 합쳐 왕을 구하고 진실을 밝히며, 리안이 왕의 아들로 인정받는다."),
  },
  {
    id: "dark_crown",
    order: 2,
    title: n("闇の王冠", "어둠의 왕관"),
    category: "dark",
    skeleton: n("宰相を倒したのは主人公だったが、その手に残ったのは闇に染まった王冠だった。主人公自身が新たな支配者となる。", "재상을 쓰러뜨린 것은 주인공이었지만, 그 손에 남은 것은 어둠에 물든 왕관이었다. 주인공 자신이 새로운 지배자가 된다."),
  },
  {
    id: "kings_return",
    order: 3,
    title: n("王の帰還", "왕의 귀환"),
    category: "happy",
    skeleton: n("救い出された王が玉座の間に姿を現し、密約は人々の前で暴かれ、宰相の陰謀は終わる。", "구출된 왕이 왕좌의 간에 모습을 드러내고, 밀약이 사람들 앞에서 폭로되며, 재상의 음모는 끝난다."),
  },
  {
    id: "hidden_prince",
    order: 4,
    title: n("隠された王子", "숨겨진 왕자"),
    category: "twist",
    skeleton: n("王は救えなかったが、出生の記録とミラの告白によって、リアンこそが王の血を継ぐ者だと明かされる。", "왕은 구하지 못했지만, 출생 기록과 미라의 고백으로 리안이야말로 왕의 핏줄임이 밝혀진다."),
  },
  {
    id: "exile",
    order: 5,
    title: n("二人の亡命", "두 사람의 망명"),
    category: "open",
    skeleton: n("宰相の即位は止めきれず、二人は王国を離れる。いつか戻る日を誓って。", "재상의 즉위를 끝내 막지 못하고, 두 사람은 왕국을 떠난다. 언젠가 돌아올 날을 맹세하며."),
  },
  {
    id: "regent_crowned",
    order: 6,
    title: n("宰相の即位", "재상의 즉위"),
    category: "tragic",
    skeleton: n("主人公たちは力尽き、六日目の正午、ヴォルグが王冠を戴く。王国は帝国の影に沈んでいく。", "주인공들은 힘이 다하고, 여섯째 날 정오 볼그가 왕관을 쓴다. 왕국은 제국의 그림자 속으로 가라앉는다."),
  },
];

export function endingFamily(id: string): EndingFamily {
  const f = ENDING_FAMILIES.find((x) => x.id === id);
  if (!f) throw new Error(`unknown ending: ${id}`);
  return f;
}
