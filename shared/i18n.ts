// 言語 (ゲーム全体の表示言語と AI の出力言語)。日本語が基本、韓国語を追加。

export type Lang = "ja" | "ko";
export const LANGS: Lang[] = ["ja", "ko"];
export const LANG_NAMES: Record<Lang, string> = { ja: "日本語", ko: "한국어" };

/** 言語ごとの文字列 (データ定義で使う) */
export type L = Record<Lang, string>;

export function asLang(v: unknown): Lang {
  return v === "ko" ? "ko" : "ja";
}

export const STAT_NAMES: Record<Lang, Record<"hp" | "mind" | "gold" | "atk" | "def" | "alignment", string>> = {
  ja: { hp: "体力", mind: "精神力", gold: "金貨", atk: "攻撃力", def: "防御力", alignment: "性向" },
  ko: { hp: "체력", mind: "정신력", gold: "금화", atk: "공격력", def: "방어력", alignment: "성향" },
};

export const ALIGN_NAMES: Record<Lang, { good: string; neutral: string; evil: string }> = {
  ja: { good: "善", neutral: "中立", evil: "悪" },
  ko: { good: "선", neutral: "중립", evil: "악" },
};

/** 状態変化の表示文 (エンジンが使う) */
export const CHANGE_TEXT = {
  ja: {
    trust: (n: string, d: string) => `${n}の好感度 ${d}`,
    fact: "新たな事実を知った",
    got: (i: string) => `入手: ${i}`,
    flag: (f: string) => `手がかり: ${f}`,
    align: (d: string) => `性向 ${d}`,
    rest: "地図を移動して一息ついた",
    newDay: (d: number) => `${d}日目`,
    revive: "もう一度立ち上がった",
    used: (i: string) => `使用: ${i}`,
  },
  ko: {
    trust: (n: string, d: string) => `${n}의 호감도 ${d}`,
    fact: "새로운 사실을 알았다",
    got: (i: string) => `획득: ${i}`,
    flag: (f: string) => `단서: ${f}`,
    align: (d: string) => `성향 ${d}`,
    rest: "맵을 옮기며 한숨 돌렸다",
    newDay: (d: number) => `${d}일째`,
    revive: "다시 한번 일어섰다",
    used: (i: string) => `사용: ${i}`,
  },
} satisfies Record<Lang, unknown>;

/** サーバーのエラー文 */
export const SERVER_ERRORS = {
  ja: {
    bad_request: "リクエストが正しくありません。",
    bad_character: "その人物は選べません。",
    bad_world: "その世界は存在しません。",
    bad_state: "セーブデータが壊れているか、古いバージョンです。新しく始めてください。",
    ended: "この物語はもう終わっています。",
    bad_action: "今はその行動はできません。",
  },
  ko: {
    bad_request: "요청이 올바르지 않습니다.",
    bad_character: "그 인물은 고를 수 없습니다.",
    bad_world: "그 세계는 존재하지 않습니다.",
    bad_state: "세이브 데이터가 손상되었거나 이전 버전입니다. 새로 시작해 주세요.",
    ended: "이 이야기는 이미 끝났습니다.",
    bad_action: "지금은 그 행동을 할 수 없습니다.",
  },
} satisfies Record<Lang, Record<string, string>>;

/** 物語の手がかり (フラグ) の表示名 */
export const FLAG_NAMES: Record<string, L> = {
  slain_nahal: { ja: "白蛇ナハルの心臓", ko: "흰 뱀 나할의 심장" },
  slain_orn: { ja: "火角の鹿オルンの心臓", ko: "불뿔 사슴 오른의 심장" },
  slain_bes: { ja: "鴉ベスの心臓", ko: "까마귀 베스의 심장" },
  spared_nahal: { ja: "生かしておいたナハル", ko: "살려 둔 나할" },
  spared_orn: { ja: "生かしておいたオルン", ko: "살려 둔 오른" },
  spared_bes: { ja: "生かしておいたベス", ko: "살려 둔 베스" },
  pv_moved: { ja: "納屋へ移した病人たち", ko: "헛간으로 옮긴 환자들" },
  pv_well: { ja: "埋めた井戸", ko: "메운 우물" },
  pv_burned: { ja: "焼かれた病の家", ko: "불탄 병든 집" },
  elia_past: { ja: "母だけが呼んだ名「エリ」", ko: "어머니만 부르던 이름 「엘리」" },
  hanna_pact: { ja: "ハンナとの約束", ko: "한나와의 약속" },
  hanna_doubt: { ja: "ハンナの疑い", ko: "한나의 의심" },
  hanna_betrayed: { ja: "ハンナの裏切り", ko: "한나의 배신" },
  jona_boat: { ja: "ヨナの舟", ko: "요나의 배" },
  irsa_trust: { ja: "イルサの信頼", ko: "이르사의 믿음" },
  irsa_sold: { ja: "引き渡したイルサ", ko: "넘겨준 이르사" },
  drain_route: { ja: "地下墓所の道", ko: "지하 납골당 길" },
  elia_prayer: { ja: "見習いエリアの祈り", ko: "수련생 엘리아의 기도" },
  mural_rubbing: { ja: "壁画の拓本", ko: "벽화 탁본" },
  bf_fire_stopped: { ja: "止めた森の火", ko: "막아 낸 숲의 불" },
  bf_burned: { ja: "焼かれた森", ko: "불탄 숲" },
  bf_reunited: { ja: "森の空き地の再会", ko: "숲 빈터의 재회" },
  tower_key: { ja: "鐘楼の鍵", ko: "종탑 열쇠" },
  saint_letter: { ja: "聖女の密書", ko: "성녀의 밀서" },
  elia_letter: { ja: "二つの筆跡", ko: "두 가지 필체" },
  gillen_safe: { ja: "かくまったギレン", ko: "숨겨 준 길렌" },
  gillen_sold: { ja: "引き渡したギレン", ko: "넘겨준 길렌" },
  keepers_join: { ja: "守り人たちの約束", ko: "지킴이들의 약속" },
  keeper_blessing: { ja: "最初の王の剣の加護", ko: "첫 왕의 검의 가호" },
  black_pact: { ja: "夢の声との取引", ko: "꿈속 목소리와의 거래" },
  irsa_freed: { ja: "イルサの救出", ko: "이르사 구출" },
};
