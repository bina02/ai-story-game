// 世界観「没落した王国」の正史 (canon)。
// AI はこのファイルを読むだけで、書き換えることはできない。
// キー順はプロンプトキャッシュのために固定 (実行中に変更しないこと)。
// id は言語に関係なく共通。表示される文だけが言語ごとに違う。

import type { Lang } from "./i18n";

export type CanonCharacter = {
  id: string;
  name: string;
  age: string;
  role: string;
  speech: string; // 一人称と語尾
  personality: string;
  goal: string;
  secret: string;
  secretFlag: string;
  startLocation: string;
};

export type CanonPlace = { id: string; name: string; desc: string };

export type EndingHook = {
  id: string;
  title: string;
  condition: string;
  category: "happy" | "tragic" | "twist" | "open";
  keyFlags: string[];
};

export type World = {
  id: string;
  title: string;
  premise: string;
  opening: string;
  playable: string[]; // プレイヤーが選べる人物 id
  characters: CanonCharacter[];
  places: CanonPlace[];
  items: { id: string; name: string; desc: string; owner: string }[];
  fixedFacts: string[];
  forbidden: string[];
  endingHooks: EndingHook[];
  keyFlags: string[];
};

export const FALLEN_KINGDOM_JA: World = {
  id: "fallen_kingdom",
  title: "没落の王国",
  premise:
    "アルデリア王国。三日前、国王エドリック三世の崩御が発表され、ヴォルグ宰相が摂政を宣言して城門を閉ざした。王立騎士団はひと月前に解散させられている。三日目の正午、ヴォルグの即位式が玉座の間で行われる。",
  opening:
    "一日目の夜。雨の降る城門前。リアンは城門の外に、ミラは城壁の割れ目から抜け出してきたところ。二人はここで初めて出会い、遠くからバレンの衛兵たちが近づいてくる。",
  playable: ["rian", "mira"],
  characters: [
    {
      id: "rian",
      name: "リアン",
      age: "22歳",
      role: "解散させられた騎士団の最後の騎士",
      speech: "一人称は「俺」。ぶっきらぼうな常体「〜だ」「〜だろう」。",
      personality: "正直で短気。弱い者を見捨てられない。",
      goal: "王を救い、騎士団の名誉を取り戻す。",
      secret: "本人も知らないが、国王の隠し子である。",
      secretFlag: "rian_is_heir",
      startLocation: "castle_gate",
    },
    {
      id: "mira",
      name: "ミラ",
      age: "17歳",
      role: "王の侍女。現在は手配中の身",
      speech: "一人称は「私」。丁寧語「〜です」「〜ます」。",
      personality: "賢く慎重。怖がりだが芯は強い。",
      goal: "王から託された印章の指輪を守り、王を救う。",
      secret: "リアンが王の息子であることを、王本人から聞いて知っている。",
      secretFlag: "mira_tells_truth",
      startLocation: "castle_gate",
    },
    {
      id: "baren",
      name: "バレン",
      age: "40代",
      role: "城門の衛兵隊長",
      speech: "一人称は「俺」。短く荒い命令口調「〜しろ」「〜だ」。",
      personality: "無骨で現実的。忠誠と生き残りの間で揺れている。",
      goal: "家族を守る。",
      secret: "宰相に娘を人質に取られている。娘を救えば味方になる。北の塔の鍵を持っている。",
      secretFlag: "baren_daughter_hostage",
      startLocation: "castle_gate",
    },
    {
      id: "volg",
      name: "ヴォルグ宰相",
      age: "50代",
      role: "摂政。黒幕",
      speech: "一人称は「私（わたくし）」。過剰に丁寧「〜ですな」。",
      personality: "冷静で計算高い。決して自分の手は汚さない。",
      goal: "三日目の正午に即位する。",
      secret: "隣国の帝国に王国を売り渡す密約書を持っている。",
      secretFlag: "treaty_exposed",
      startLocation: "regent_manor",
    },
    {
      id: "edric",
      name: "国王エドリック三世",
      age: "60代",
      role: "北の塔の地下に幽閉されている王",
      speech: "一人称は「余」。古風な口調「〜であろう」。",
      personality: "慈愛深いが衰弱している。",
      goal: "王国を正しい者に託す。",
      secret: "リアンは自分の息子である。",
      secretFlag: "rian_is_heir",
      startLocation: "north_tower",
    },
  ],
  places: [
    { id: "castle_gate", name: "城門", desc: "物語の始まりの場所。バレンが守っている。" },
    { id: "town", name: "城下町", desc: "住民、宿屋、噂が集まる場所。" },
    { id: "drain", name: "地下水路", desc: "城の内外をひそかに行き来できる道。" },
    { id: "north_tower", name: "北の塔", desc: "地下に王が幽閉されている。鍵はバレンが持つ。" },
    { id: "regent_manor", name: "宰相邸", desc: "密約書とバレンの娘がいる。" },
    { id: "throne_hall", name: "玉座の間", desc: "即位式が行われる場所。クライマックスの舞台。" },
  ],
  items: [
    { id: "royal_ring", name: "王の印章の指輪", desc: "王の命令を証明する唯一の品。", owner: "mira" },
    { id: "rian_sword", name: "騎士の剣", desc: "リアンが騎士団から受け継いだ剣。", owner: "rian" },
    { id: "tower_key", name: "北の塔の鍵", desc: "北の塔の地下牢を開ける鍵。", owner: "baren" },
  ],
  fixedFacts: [
    "王は生きていて、北の塔の地下にいる（最初はミラだけが知っている）。",
    "即位式は三日目の正午。それまでに王を救えなければヴォルグが王になる。",
    "王の印章の指輪はミラが持って始まる。王の命令を証明する唯一の品である。",
    "魔法は存在しない。信仰（暁の女神）はある。",
    "バレンは最初、宰相の側にいる。",
  ],
  forbidden: ["魔法", "魔術", "呪文", "銃", "火薬", "ドラゴン", "竜", "電気", "スマホ", "携帯電話", "爆弾", "ロボット"],
  endingHooks: [
    { id: "kings_return", title: "王の帰還", condition: "王を救出し、かつ密約書を暴く（treaty_exposed）", category: "happy", keyFlags: ["king_rescued", "treaty_exposed"] },
    { id: "regent_crowned", title: "宰相の即位", condition: "三日目の正午までに王を救えない", category: "tragic", keyFlags: [] },
    { id: "hidden_prince", title: "隠された王子", condition: "rian_is_heir が明かされ、王が亡くなるか譲位する", category: "twist", keyFlags: ["rian_is_heir"] },
    { id: "exile", title: "二人の亡命", condition: "二人が王国を捨てて去る", category: "open", keyFlags: ["left_kingdom"] },
  ],
  keyFlags: ["king_rescued", "treaty_exposed", "rian_is_heir", "mira_tells_truth", "baren_daughter_hostage", "baren_daughter_saved", "baren_ally", "left_kingdom"],
};


// 韓国語版の正史。id・フラグ・構造は日本語版と同じ。
export const FALLEN_KINGDOM_KO: World = {
  id: "fallen_kingdom",
  title: "몰락한 왕국",
  premise:
    "아르델리아 왕국. 사흘 전 국왕 에드릭 3세의 붕어가 발표되었고, 볼그 재상이 섭정을 선포하며 성문을 닫았다. 왕실 기사단은 한 달 전에 해산되었다. 셋째 날 정오, 옥좌의 방에서 볼그의 즉위식이 열린다.",
  opening:
    "첫째 날 밤. 비 내리는 성문 앞. 리안은 성문 밖에, 미라는 성벽 틈으로 막 빠져나온 참이다. 두 사람은 여기서 처음 만나고, 멀리서 바렌의 경비병들이 다가온다.",
  playable: ["rian", "mira"],
  characters: [
    {
      id: "rian",
      name: "리안",
      age: "22세",
      role: "해산된 기사단의 마지막 기사",
      speech: "1인칭은 「나」. 무뚝뚝한 반말 「~다」「~겠지」.",
      personality: "정직하고 성급하다. 약한 사람을 두고 보지 못한다.",
      goal: "왕을 구하고 기사단의 명예를 되찾는다.",
      secret: "본인도 모르지만, 국왕의 숨겨진 아들이다.",
      secretFlag: "rian_is_heir",
      startLocation: "castle_gate",
    },
    {
      id: "mira",
      name: "미라",
      age: "17세",
      role: "왕의 시녀. 현재 수배 중인 몸",
      speech: "1인칭은 「저」. 정중한 존댓말 「~요」「~습니다」.",
      personality: "영리하고 신중하다. 겁이 많지만 고집이 있다.",
      goal: "왕이 맡긴 인장 반지를 지키고, 왕을 구한다.",
      secret: "리안이 왕의 아들이라는 것을 왕에게서 직접 들어 알고 있다.",
      secretFlag: "mira_tells_truth",
      startLocation: "castle_gate",
    },
    {
      id: "baren",
      name: "바렌",
      age: "40대",
      role: "성문 경비대장",
      speech: "1인칭은 「나」. 짧고 거친 명령조 「~해라」「~다」.",
      personality: "무뚝뚝하고 현실적이다. 충성과 생존 사이에서 흔들린다.",
      goal: "가족을 지킨다.",
      secret: "재상이 딸을 인질로 잡고 있다. 딸을 구하면 아군이 된다. 북탑의 열쇠를 가지고 있다.",
      secretFlag: "baren_daughter_hostage",
      startLocation: "castle_gate",
    },
    {
      id: "volg",
      name: "볼그 재상",
      age: "50대",
      role: "섭정. 흑막",
      speech: "1인칭은 「소인」. 지나치게 정중함 「~이옵니다」「~하시지요」.",
      personality: "침착하고 계산적이다. 절대 직접 손을 더럽히지 않는다.",
      goal: "셋째 날 정오에 즉위한다.",
      secret: "이웃 제국에 왕국을 넘기는 밀약서를 가지고 있다.",
      secretFlag: "treaty_exposed",
      startLocation: "regent_manor",
    },
    {
      id: "edric",
      name: "국왕 에드릭 3세",
      age: "60대",
      role: "북탑 지하에 갇힌 왕",
      speech: "1인칭은 「짐」. 예스러운 말투 「~하노라」「~이로다」.",
      personality: "자상하지만 쇠약하다.",
      goal: "왕국을 올바른 사람에게 맡긴다.",
      secret: "리안은 자신의 아들이다.",
      secretFlag: "rian_is_heir",
      startLocation: "north_tower",
    },
  ],
  places: [
    { id: "castle_gate", name: "성문", desc: "이야기가 시작되는 곳. 바렌이 지킨다." },
    { id: "town", name: "성하 마을", desc: "주민, 여관, 소문이 모이는 곳." },
    { id: "drain", name: "지하 수로", desc: "성 안팎을 몰래 드나들 수 있는 길." },
    { id: "north_tower", name: "북탑", desc: "지하에 왕이 갇혀 있다. 열쇠는 바렌이 가지고 있다." },
    { id: "regent_manor", name: "재상 저택", desc: "밀약서와 바렌의 딸이 있다." },
    { id: "throne_hall", name: "옥좌의 방", desc: "즉위식이 열리는 곳. 클라이맥스의 무대." },
  ],
  items: [
    { id: "royal_ring", name: "왕의 인장 반지", desc: "왕의 명령을 증명하는 유일한 물건.", owner: "mira" },
    { id: "rian_sword", name: "기사의 검", desc: "리안이 기사단에서 물려받은 검.", owner: "rian" },
    { id: "tower_key", name: "북탑 열쇠", desc: "북탑 지하 감옥을 여는 열쇠.", owner: "baren" },
  ],
  fixedFacts: [
    "왕은 살아 있고, 북탑 지하에 있다(처음에는 미라만 알고 있다).",
    "즉위식은 셋째 날 정오다. 그때까지 왕을 구하지 못하면 볼그가 왕이 된다.",
    "왕의 인장 반지는 미라가 가지고 시작한다. 왕의 명령을 증명하는 유일한 물건이다.",
    "마법은 존재하지 않는다. 신앙(새벽의 여신)은 있다.",
    "바렌은 처음에는 재상의 편이다.",
  ],
  forbidden: ["마법", "마술", "권총", "소총", "총알", "화약", "드래곤", "스마트폰", "휴대폰", "폭탄", "로봇", "전기"],
  endingHooks: [
    { id: "kings_return", title: "왕의 귀환", condition: "왕을 구출하고, 밀약서를 폭로한다(treaty_exposed)", category: "happy", keyFlags: ["king_rescued", "treaty_exposed"] },
    { id: "regent_crowned", title: "재상의 즉위", condition: "셋째 날 정오까지 왕을 구하지 못한다", category: "tragic", keyFlags: [] },
    { id: "hidden_prince", title: "숨겨진 왕자", condition: "rian_is_heir가 밝혀지고, 왕이 죽거나 양위한다", category: "twist", keyFlags: ["rian_is_heir"] },
    { id: "exile", title: "두 사람의 망명", condition: "두 사람이 왕국을 버리고 떠난다", category: "open", keyFlags: ["left_kingdom"] },
  ],
  keyFlags: FALLEN_KINGDOM_JA.keyFlags,
};

export const WORLDS: Record<string, Record<Lang, World>> = {
  fallen_kingdom: { ja: FALLEN_KINGDOM_JA, ko: FALLEN_KINGDOM_KO },
};
