// 世界観「没落の王国」の正史 (canon)。AI は読むだけで、書き換えることはできない。
// id とフラグは言語に関係なく共通。表示される文だけが言語ごとに違う (L = { ja, ko })。
// キー順はプロンプトキャッシュのために固定 (実行中に変更しないこと)。

import type { L } from "../i18n";

export type Temperament = "kind" | "shady" | "enemy" | "neutral";

export type CanonCharacter = {
  id: string;
  name: L;
  age: L;
  role: L;
  speech: L; // 一人称と語尾
  personality: L;
  maps: string[]; // 出てくるマップ ("any" = どこでも、"capital" = 王都)
  betrayBase: number; // 裏切り確率の基本値 0〜1
  temperament: Temperament;
  secret?: L;
};

export type MapDef = {
  id: string;
  tier: 1 | 2 | 3;
  name: L;
  desc: L;
  npcs: string[];
  gains: L; // 主に得られるもの (地図画面のヒント)
};

export const WORLD_ID = "fallen_kingdom";

export const TITLE: L = { ja: "没落の王国", ko: "몰락한 왕국" };

export const PREMISE: L = {
  ja: "アルデリア王国。三日前、国王エドリック三世の崩御が発表され、ヴォルグ宰相が摂政を宣言して王都の城門を閉ざした。王立騎士団はひと月前に解散させられている。六日目の正午、ヴォルグの即位式が開かれる。ヴォルグは王国を隣の帝国に売り渡す密約を結び、帝国の使節ザイドが港に来ている。",
  ko: "아르델리아 왕국. 사흘 전 국왕 에드릭 3세의 붕어가 발표되었고, 볼그 재상이 섭정을 선포하며 왕도의 성문을 닫았다. 왕실 기사단은 한 달 전에 해산되었다. 여섯째 날 정오, 볼그의 즉위식이 열린다. 볼그는 왕국을 이웃 제국에 넘기는 밀약을 맺었고, 제국 사절 자이드가 항구에 와 있다.",
};

export const OPENING: L = {
  ja: "一日目の夜、雨の降る王都の城門前。リアンは城門の外に、ミラは城壁の割れ目から兵士たちと魔法で戦いながら抜け出してきたところで、力を使い果たしている。二人はここで初めて出会い、すぐに宰相の追っ手が迫ってくる。",
  ko: "첫째 날 밤, 비 내리는 왕도의 성문 앞. 리안은 성문 밖에, 미라는 성벽 틈으로 병사들과 마법으로 싸우며 막 빠져나와 힘이 바닥난 상태다. 두 사람은 여기서 처음 만나고, 곧 재상의 추격대가 덮쳐 온다.",
};

export const FIXED_FACTS: L[] = [
  { ja: "王は生きていて、北の塔の地下に幽閉されている（最初はミラだけが知っている）。", ko: "왕은 살아 있고, 북탑 지하에 갇혀 있다(처음에는 미라만 알고 있다)." },
  { ja: "即位式は六日目の正午。それまでに止められなければヴォルグが王になる。", ko: "즉위식은 여섯째 날 정오다. 그때까지 막지 못하면 볼그가 왕이 된다." },
  { ja: "王の印章の指輪はミラが持って始まる。王の命令を証明する唯一の品である。", ko: "왕의 인장 반지는 미라가 가지고 시작한다. 왕의 명령을 증명하는 유일한 물건이다." },
  { ja: "魔法は存在するが稀で、生まれつきの少数だけが使える。精神力を削って使い、火・光・風などの小さな力にとどまる。死者の蘇生、瞬間移動、読心、時間の巻き戻しは誰にもできない。信仰（暁の女神）もある。", ko: "마법은 존재하지만 드물다. 타고난 소수만 쓸 수 있고, 정신력을 깎아 쓰며, 불·빛·바람 같은 작은 힘에 그친다. 죽은 사람을 살리기, 순간이동, 마음 읽기, 시간 되돌리기는 누구도 할 수 없다. 신앙(새벽의 여신)도 있다." },
  { ja: "バレンは最初は宰相の側にいる。娘リーゼが廃坑の傭兵に人質に取られているからだ。", ko: "바렌은 처음에는 재상의 편이다. 딸 리제가 폐광의 용병에게 인질로 잡혀 있기 때문이다." },
  { ja: "密約書の写しは港に停泊した帝国の船にあり、原本は宰相の別邸の書斎にある。", ko: "밀약서의 사본은 항구에 정박한 제국 배에, 원본은 재상의 별장 서재에 있다." },
];

export const FORBIDDEN: Record<"ja" | "ko", string[]> = {
  ja: ["死者蘇生", "蘇生魔法", "瞬間移動", "テレポート", "読心", "時間を巻き戻", "銃", "火薬", "ドラゴン", "電気", "スマホ", "携帯電話", "爆弾", "ロボット"],
  ko: ["죽은 자를 되살", "부활 마법", "순간이동", "텔레포트", "독심술", "시간을 되돌", "권총", "소총", "총알", "화약", "드래곤", "스마트폰", "휴대폰", "폭탄", "로봇", "전기"],
};

export const CHARACTERS: CanonCharacter[] = [
  {
    id: "rian",
    name: { ja: "リアン", ko: "리안" },
    age: { ja: "22歳", ko: "22세" },
    role: { ja: "解散させられた騎士団の最後の騎士", ko: "해산된 기사단의 마지막 기사" },
    speech: { ja: "一人称「俺」。ぶっきらぼうな常体「〜だ」「〜だろう」", ko: "1인칭 「나」. 무뚝뚝한 반말 「~다」「~겠지」" },
    personality: { ja: "正直で短気。弱い者を見捨てられない", ko: "정직하고 성급하다. 약한 사람을 두고 보지 못한다" },
    maps: ["any"],
    betrayBase: 0,
    temperament: "kind",
    secret: { ja: "本人も知らないが国王の隠し子（rian_is_heir）", ko: "본인도 모르지만 국왕의 숨겨진 아들(rian_is_heir)" },
  },
  {
    id: "mira",
    name: { ja: "ミラ", ko: "미라" },
    age: { ja: "17歳", ko: "17세" },
    role: { ja: "宮廷魔法使いの見習い。手配中の身。火と光の魔法を使う", ko: "궁정 마법사 견습. 수배 중인 몸. 불과 빛의 마법을 쓴다" },
    speech: { ja: "一人称「私」。丁寧語「〜です」「〜ます」", ko: "1인칭 「저」. 정중한 존댓말 「~요」「~습니다」" },
    personality: { ja: "賢く慎重。怖がりだが芯は強い", ko: "영리하고 신중하다. 겁이 많지만 고집이 있다" },
    maps: ["any"],
    betrayBase: 0,
    temperament: "kind",
    secret: { ja: "リアンが王の息子だと王本人から聞いて知っている（mira_tells_truth）", ko: "리안이 왕의 아들임을 왕에게 직접 들어 알고 있다(mira_tells_truth)" },
  },
  {
    id: "elna",
    name: { ja: "エルナ", ko: "엘나" },
    age: { ja: "40代", ko: "40대" },
    role: { ja: "国境の村の宿の女将。避難民の世話をしている", ko: "국경 마을 여관 안주인. 피난민을 돌본다" },
    speech: { ja: "一人称「あたし」。さっぱりした口調「〜だよ」", ko: "1인칭 「나」. 시원시원한 말투 「~라고」「~해」" },
    personality: { ja: "義理堅い", ko: "의리가 있다" },
    maps: ["border_village"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "gren",
    name: { ja: "グレン", ko: "그렌" },
    age: { ja: "30代", ko: "30대" },
    role: { ja: "元傭兵の情報屋", ko: "전직 용병 정보상" },
    speech: { ja: "一人称「俺」。皮肉っぽい「〜だぜ」", ko: "1인칭 「나」. 비꼬는 말투 「~라고」「~거든」" },
    personality: { ja: "金の匂いについていく", ko: "돈 냄새를 따라간다" },
    maps: ["border_village"],
    betrayBase: 0.5,
    temperament: "shady",
  },
  {
    id: "rou",
    name: { ja: "ロウ", ko: "로우" },
    age: { ja: "30代", ko: "30대" },
    role: { ja: "黒の森の義賊の頭。解散した騎士団の出身", ko: "검은 숲 의적 두목. 해산된 기사단 출신" },
    speech: { ja: "一人称「俺」。豪快「〜だな！」", ko: "1인칭 「나」. 호탕한 말투 「~로군!」" },
    personality: { ja: "誇り高い", ko: "자존심이 세다" },
    maps: ["forest"],
    betrayBase: 0.25,
    temperament: "neutral",
  },
  {
    id: "martha",
    name: { ja: "マーサ", ko: "마사" },
    age: { ja: "70代", ko: "70대" },
    role: { ja: "薬草採りの老婆", ko: "약초꾼 노파" },
    speech: { ja: "一人称「わし」。のんびり「〜じゃ」", ko: "1인칭 「이 늙은이」. 느릿한 말투 「~구먼」「~하게나」" },
    personality: { ja: "無愛想だが優しい", ko: "무뚝뚝하지만 다정하다" },
    maps: ["forest"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "dolf",
    name: { ja: "ドルフ", ko: "돌프" },
    age: { ja: "50代", ko: "50대" },
    role: { ja: "元鉱夫の頭", ko: "옛 광부 우두머리" },
    speech: { ja: "一人称「わし」。素朴な訛り「〜だべ」", ko: "1인칭 「나」. 투박한 사투리 「~여」「~했당께」" },
    personality: { ja: "傭兵に借りがある", ko: "용병에게 빚이 있다" },
    maps: ["old_mine"],
    betrayBase: 0.35,
    temperament: "neutral",
  },
  {
    id: "lize",
    name: { ja: "リーゼ", ko: "리제" },
    age: { ja: "14歳", ko: "14세" },
    role: { ja: "バレンの娘。廃坑の傭兵に捕らわれている", ko: "바렌의 딸. 폐광의 용병에게 갇혀 있다" },
    speech: { ja: "一人称「私」。はきはき「〜です」", ko: "1인칭 「저」. 또박또박 「~입니다」" },
    personality: { ja: "気丈で裏切らない", ko: "당차고 배신하지 않는다" },
    maps: ["old_mine"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "sera",
    name: { ja: "セラ", ko: "세라" },
    age: { ja: "20代", ko: "20대" },
    role: { ja: "修道院跡で記録を守る修道女", ko: "수도원 폐허에서 기록을 지키는 수녀" },
    speech: { ja: "一人称「私」。静かな敬語「〜でございます」", ko: "1인칭 「저」. 조용한 경어 「~하옵니다」" },
    personality: { ja: "疑い深いが正直", ko: "의심이 많지만 정직하다" },
    maps: ["monastery"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "anselm",
    name: { ja: "アンセルム", ko: "안셀름" },
    age: { ja: "60代", ko: "60대" },
    role: { ja: "老司祭。北の塔の牢の元告解司祭", ko: "노사제. 북탑 감옥의 옛 고해 사제" },
    speech: { ja: "一人称「私」。穏やか「〜なさい」", ko: "1인칭 「나」. 온화한 말투 「~하거라」「~란다」" },
    personality: { ja: "正直", ko: "정직하다" },
    maps: ["monastery"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "karina",
    name: { ja: "カリナ", ko: "카리나" },
    age: { ja: "20代", ko: "20대" },
    role: { ja: "密輸船の船長", ko: "밀수선 선장" },
    speech: { ja: "一人称「あたし」。商売人口調「〜じゃない？」", ko: "1인칭 「나」. 장사꾼 말투 「~잖아?」" },
    personality: { ja: "利益優先", ko: "이익이 우선이다" },
    maps: ["port"],
    betrayBase: 0.4,
    temperament: "shady",
  },
  {
    id: "zaid",
    name: { ja: "ザイド", ko: "자이드" },
    age: { ja: "40代", ko: "40대" },
    role: { ja: "帝国の使節。ヴォルグの取引相手", ko: "제국 사절. 볼그의 거래 상대" },
    speech: { ja: "一人称「私」。冷たい敬語「〜でしょう」", ko: "1인칭 「나」. 냉정한 경어 「~겠지요」" },
    personality: { ja: "敵。協力しない", ko: "적. 협력하지 않는다" },
    maps: ["port"],
    betrayBase: 0,
    temperament: "enemy",
  },
  {
    id: "oscar",
    name: { ja: "オスカー", ko: "오스카" },
    age: { ja: "60代", ko: "60대" },
    role: { ja: "ヴォルグの老執事。かつての王室の侍従", ko: "볼그의 늙은 집사. 옛 왕실 시종" },
    speech: { ja: "一人称「私」。丁寧な執事口調「〜でございます」", ko: "1인칭 「저」. 정중한 집사 말투 「~이옵니다」" },
    personality: { ja: "旧王への忠誠と恐れの間で揺れる", ko: "옛 왕에 대한 충성과 두려움 사이에서 흔들린다" },
    maps: ["regent_manor"],
    betrayBase: 0.4,
    temperament: "neutral",
  },
  {
    id: "elsa",
    name: { ja: "エルザ", ko: "엘자" },
    age: { ja: "10代後半", ko: "10대 후반" },
    role: { ja: "別邸の侍女。ミラの昔の同僚", ko: "별장의 하녀. 미라의 옛 동료" },
    speech: { ja: "一人称「私」。控えめな敬語「〜です…」", ko: "1인칭 「저」. 수줍은 존댓말 「~요…」" },
    personality: { ja: "ミラを信じている", ko: "미라를 믿는다" },
    maps: ["regent_manor"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "roko",
    name: { ja: "ロッコ", ko: "로코" },
    age: { ja: "年齢不詳", ko: "나이 불명" },
    role: { ja: "流れの商人", ko: "떠돌이 상인" },
    speech: { ja: "一人称「おいら」。おしゃべり「〜でさぁ」", ko: "1인칭 「이 몸」. 수다스러움 「~입죠」" },
    personality: { ja: "商売しかしない", ko: "장사만 한다" },
    maps: ["any"],
    betrayBase: 0,
    temperament: "neutral",
  },
  {
    id: "baren",
    name: { ja: "バレン", ko: "바렌" },
    age: { ja: "40代", ko: "40대" },
    role: { ja: "城門の衛兵隊長", ko: "성문 경비대장" },
    speech: { ja: "一人称「俺」。短く荒い命令口調「〜しろ」「〜だ」", ko: "1인칭 「나」. 짧고 거친 명령조 「~해라」「~다」" },
    personality: { ja: "無骨で現実的。忠誠と生き残りの間で揺れる", ko: "무뚝뚝하고 현실적. 충성과 생존 사이에서 흔들린다" },
    maps: ["capital"],
    betrayBase: 0,
    temperament: "neutral",
    secret: { ja: "宰相に娘を人質に取られている", ko: "재상이 딸을 인질로 잡고 있다" },
  },
  {
    id: "volg",
    name: { ja: "ヴォルグ宰相", ko: "볼그 재상" },
    age: { ja: "50代", ko: "50대" },
    role: { ja: "摂政。黒幕", ko: "섭정. 흑막" },
    speech: { ja: "一人称「私（わたくし）」。過剰に丁寧「〜ですな」", ko: "1인칭 「소인」. 지나치게 정중함 「~이옵니다」「~하시지요」" },
    personality: { ja: "冷静で計算高い。決して自分の手は汚さない", ko: "침착하고 계산적. 절대 직접 손을 더럽히지 않는다" },
    maps: ["capital"],
    betrayBase: 0,
    temperament: "enemy",
    secret: { ja: "帝国に王国を売り渡す密約書", ko: "제국에 왕국을 넘기는 밀약서" },
  },
  {
    id: "edric",
    name: { ja: "国王エドリック三世", ko: "국왕 에드릭 3세" },
    age: { ja: "60代", ko: "60대" },
    role: { ja: "北の塔の地下に幽閉された王", ko: "북탑 지하에 갇힌 왕" },
    speech: { ja: "一人称「余」。古風「〜であろう」", ko: "1인칭 「짐」. 예스러운 말투 「~하노라」「~이로다」" },
    personality: { ja: "慈愛深いが衰弱している", ko: "자상하지만 쇠약하다" },
    maps: ["capital"],
    betrayBase: 0,
    temperament: "kind",
    secret: { ja: "リアンは自分の息子", ko: "리안은 자신의 아들" },
  },
];

export const PLAYABLE = ["rian", "mira"] as const;
export type PlayableId = (typeof PLAYABLE)[number];

export const MAPS: MapDef[] = [
  {
    id: "border_village",
    tier: 1,
    name: { ja: "国境の村", ko: "국경 마을" },
    desc: { ja: "避難民と追っ手が行き交う国境の宿場町", ko: "피난민과 추격대가 오가는 국경의 여관 마을" },
    npcs: ["elna", "gren"],
    gains: { ja: "通行証・弱い証拠・依頼の金貨", ko: "통행증·약한 증거·의뢰 금화" },
  },
  {
    id: "forest",
    tier: 1,
    name: { ja: "黒の森", ko: "검은 숲" },
    desc: { ja: "狼と義賊が棲む深い森", ko: "늑대와 의적이 사는 깊은 숲" },
    npcs: ["rou", "martha"],
    gains: { ja: "義賊の合流・弱い証拠・回復", ko: "의적 합류·약한 증거·회복" },
  },
  {
    id: "old_mine",
    tier: 2,
    name: { ja: "廃坑", ko: "폐광" },
    desc: { ja: "傭兵が潜む打ち捨てられた銀山", ko: "용병이 숨어든 버려진 은광" },
    npcs: ["dolf", "lize"],
    gains: { ja: "バレンの娘の救出・地下水路の道", ko: "바렌의 딸 구출·지하 수로 길" },
  },
  {
    id: "monastery",
    tier: 2,
    name: { ja: "修道院跡", ko: "수도원 폐허" },
    desc: { ja: "暁の女神を祀っていた崩れた修道院", ko: "새벽의 여신을 모시던 무너진 수도원" },
    npcs: ["sera", "anselm"],
    gains: { ja: "リアンの出生記録・水路の地図・北の塔の情報", ko: "리안의 출생 기록·수로 지도·북탑 정보" },
  },
  {
    id: "port",
    tier: 3,
    name: { ja: "港町", ko: "항구 마을" },
    desc: { ja: "帝国の船が停泊している港", ko: "제국의 배가 정박한 항구" },
    npcs: ["karina", "zaid"],
    gains: { ja: "密約書の写し・北の塔の鍵・脱出船", ko: "밀약서 사본·북탑 열쇠·탈출선" },
  },
  {
    id: "regent_manor",
    tier: 3,
    name: { ja: "宰相の別邸", ko: "재상의 별장" },
    desc: { ja: "王都の近く、宰相が秘密を隠した豪華な別邸", ko: "왕도 근교, 재상이 비밀을 숨겨 둔 호화 별장" },
    npcs: ["oscar", "elsa"],
    gains: { ja: "密約書の原本・北の塔の鍵・弱い証拠", ko: "밀약서 원본·북탑 열쇠·약한 증거" },
  },
];

export const CAPITAL_PLACES: { id: string; name: L; desc: L }[] = [
  { id: "castle_gate", name: { ja: "王都の城門", ko: "왕도 성문" }, desc: { ja: "最終章の入城地点。バレンが守る", ko: "최종장 입성 지점. 바렌이 지킨다" } },
  { id: "drain", name: { ja: "地下水路", ko: "지하 수로" }, desc: { ja: "王都に忍び込むもう一つの道", ko: "왕도로 몰래 들어가는 다른 길" } },
  { id: "north_tower", name: { ja: "北の塔", ko: "북탑" }, desc: { ja: "地下に王が幽閉されている", ko: "지하에 왕이 갇혀 있다" } },
  { id: "throne_hall", name: { ja: "玉座の間", ko: "왕좌의 간" }, desc: { ja: "即位式が開かれる場所", ko: "즉위식이 열리는 곳" } },
];

export function character(id: string): CanonCharacter {
  const c = CHARACTERS.find((x) => x.id === id);
  if (!c) throw new Error(`unknown character: ${id}`);
  return c;
}

export function mapDef(id: string): MapDef {
  const m = MAPS.find((x) => x.id === id);
  if (!m) throw new Error(`unknown map: ${id}`);
  return m;
}

export const isPlayable = (id: unknown): id is PlayableId => id === "rian" || id === "mira";
export const companionOf = (id: PlayableId): PlayableId => (id === "rian" ? "mira" : "rian");
