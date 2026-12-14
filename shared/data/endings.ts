// エンディング系列 (どの系列かはコードがフラグで決め、AI はその中で文章と題名を書く)

import type { L } from "../i18n";

export type EndingCategory = "happy" | "dark" | "twist" | "open" | "tragic";
export type EndingFamilyId = "dawn_coronation" | "dark_crown" | "kings_return" | "hidden_prince" | "exile" | "regent_crowned" | "eternal_dawn" | "azrem_slain";

export type EndingFamily = {
  id: EndingFamilyId;
  order: number;
  title: L;
  category: EndingCategory;
  coopOnly?: boolean;
  hidden?: boolean; // 隠しエンディング (見るまで図鑑に題名も出さない)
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
    skeleton: n("二人が力を合わせて王を救い、真実を明かす。王は暁の鐘の下でふたたび王冠を戴き、騎士団を立て直す。", "두 사람이 힘을 합쳐 왕을 구하고 진실을 밝힌다. 왕은 새벽의 종 아래에서 다시 왕관을 쓰고 기사단을 다시 세운다."),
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
    title: n("王の遺言", "왕의 유언"),
    category: "twist",
    skeleton: n("王は救えなかったが、王が残した遺言によって宰相の企ては退けられ、次の王を選ぶまで玉座は空けておかれる。", "왕은 구하지 못했지만, 왕이 남긴 유언으로 재상의 뜻은 꺾이고, 다음 왕을 뽑을 때까지 왕좌는 비워 둔다."),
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
  {
    id: "eternal_dawn",
    order: 7,
    title: n("結び直された封印", "다시 맺은 봉인"),
    category: "happy",
    hidden: true,
    skeleton: n("救い出した王が生きていたので、封印は解けきらなかった。封印石の部屋で、まだ封印から抜けきれない灰の王アズレムを打ち倒し、王家の血で封印を結び直す。日食が終わり、太陽が戻る。灰の王は眠りに戻ったが、滅びたわけではない。", "구해 낸 왕이 살아 있었기에 봉인은 다 풀리지 않았다. 봉인석 방에서 아직 봉인을 벗어나지 못한 재의 왕 아즈렘을 쓰러뜨리고, 왕가의 피로 봉인을 다시 맺는다. 일식이 끝나고 해가 돌아온다. 재의 왕은 다시 잠들었을 뿐, 사라진 것은 아니다."),
  },
  {
    id: "azrem_slain",
    order: 8,
    title: n("永遠の夜明け", "영원한 새벽"),
    category: "twist",
    hidden: true,
    skeleton: n("正午、王は封印石の上で息絶え、封印は完全に解けた。目覚めきった灰の王アズレムと戦い、封じるのではなく滅ぼす。王は帰らなかったが、もう誰も封印を守る必要はない。三百年続いた灰の冬は、永遠に終わった。", "정오, 왕은 봉인석 위에서 숨을 거두고 봉인은 완전히 풀렸다. 완전히 깨어난 재의 왕 아즈렘과 싸워, 봉인하는 대신 없애 버린다. 왕은 돌아오지 못했지만, 이제 누구도 봉인을 지킬 필요가 없다. 300년 이어진 재의 겨울은 영원히 끝났다."),
  },
];

/** 隠しエンディングを見た人の称号 */
export const ETERNAL_DAWN_TITLE = n("灰を払いし者", "재를 걷어낸 자");

export function endingFamily(id: string): EndingFamily {
  const f = ENDING_FAMILIES.find((x) => x.id === id);
  if (!f) throw new Error(`unknown ending: ${id}`);
  return f;
}
