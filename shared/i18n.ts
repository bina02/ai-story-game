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
  guard_family: { ja: "看守の制服の一家", ko: "간수 제복의 일가" },
  blackhand_alert: { ja: "黒手に知られた", ko: "흑수에게 알려졌다" },
  gren_free: { ja: "借りのなくなったグレン", ko: "빚에서 풀려난 그렌" },
  gren_lie: { ja: "黒手に流した偽の話", ko: "흑수에게 흘린 거짓 정보" },
  commander_spared: { ja: "見逃した指揮官", ko: "놓아준 지휘관" },
  border_evacuated: { ja: "国境の村の避難の支度", ko: "국경 마을의 대피 준비" },
  fever_child: { ja: "名を呼ばれて目覚めた子", ko: "이름을 불러 깨운 아이" },
  crystal_delivered: { ja: "渡された黒い石の箱", ko: "건네진 검은 돌 상자" },
  wolf_freed: { ja: "放たれた狼の頭", ko: "풀려난 늑대 우두머리" },
  rebels_half: { ja: "義賊との約束", ko: "의적과의 약속" },
  rou_false_date: { ja: "偽の出陣の日", ko: "거짓 출정일" },
  smoke_read: { ja: "灰の来る方角", ko: "재가 오는 방향" },
  spy_freed: { ja: "放された帝国の密偵", ko: "풀려난 제국 밀정" },
  owen_located: { ja: "オーウェンのゆくえ", ko: "오웬의 행방" },
  bear_descent: { ja: "熊の穴の下の割れ目", ko: "곰 굴 아래의 틈" },
  lize_merc: { ja: "リーゼを守る傭兵マティアス", ko: "리제를 지키는 용병 마티아스" },
  overseer_name: { ja: "監督官の本当の名", ko: "감독관의 진짜 이름" },
  dolf_son: { ja: "目覚めたドルフの息子", ko: "깨어난 돌프의 아들" },
  drain_marks: { ja: "坑道の道しるべ", ko: "갱도의 길 표식" },
  hans_pickaxe: { ja: "ハンスのつるはし", ko: "한스의 곡괭이" },
  hans_words: { ja: "ハンスの最後の言葉", ko: "한스의 마지막 말" },
  miners_freed: { ja: "契約の印が消えた精錬工たち", ko: "계약의 인장이 지워진 제련공들" },
  wages_returned: { ja: "御者たちに戻った給金", ko: "마부들에게 돌아간 품삯" },
  irene_name: { ja: "石が呼んでいた名「イレーネ」", ko: "돌이 부르던 이름 「이레네」" },
  heir_copy: { ja: "洗礼の記録の写し", ko: "세례 기록의 사본" },
  thieves_named: { ja: "鐘を壊せと命じた者", ko: "종을 부수라고 시킨 자" },
  bandit_rebuild: { ja: "書架を直すグリゼル", ko: "서가를 고치는 그리젤" },
  volg_confession: { ja: "ヴォルグの告解の写し", ko: "볼그의 고해를 적은 종이" },
  pilgrim_son: { ja: "母のもとへ戻ったマルコ", ko: "어머니 곁으로 돌아온 마르코" },
  saint_prayer: { ja: "聖女の祈りの言葉", ko: "성녀의 기도문" },
  letters_both: { ja: "密約書と灰の契約書", ko: "밀약서와 재의 계약서" },
  elsa_safe: { ja: "守られたエルザ", ko: "무사한 엘자" },
  oscar_story: { ja: "オスカーの語った昔の主人", ko: "오스카가 들려준 옛 주인" },
  tower_salt: { ja: "塔に残された塩", ko: "탑에 남겨 둔 소금" },
  candle_lit: { ja: "娘の部屋にともした火", ko: "딸의 방에 켜 둔 촛불" },
  feast_alarm: { ja: "宴に広がった疑い", ko: "연회에 번진 의심" },
  irene_whisper: { ja: "ヴォルグにささやいた名", ko: "볼그에게 속삭인 이름" },
  empire_closed: { ja: "帝国への報告書", ko: "제국에 올릴 보고서" },
  daughter_location: { ja: "バレンの娘の居場所", ko: "바렌의 딸이 있는 곳" },
  gren_betrayed: { ja: "グレンの裏切り", ko: "그렌의 배신" },
  regent_order: { ja: "宰相の命令書", ko: "재상의 명령서" },
  forged_pass: { ja: "通行証", ko: "통행증" },
  rebels_join: { ja: "義賊の合流", ko: "의적의 합류" },
  spy_confession: { ja: "密偵の自白", ko: "밀정의 자백" },
  baren_ally: { ja: "リーゼ救出（バレンが味方に）", ko: "리제 구출(바렌이 아군으로)" },
  drain_route: { ja: "地下水路への道", ko: "지하 수로로 가는 길" },
  heir_proof: { ja: "リアンの出生記録", ko: "리안의 출생 기록" },
  tower_layout: { ja: "北の塔の構造", ko: "북탑의 구조" },
  treaty_proof: { ja: "灰の契約書", ko: "재의 계약서" },
  tower_key: { ja: "北の塔の鍵", ko: "북탑 열쇠" },
  public_doubt: { ja: "貴族たちの疑い", ko: "귀족들의 의심" },
  imperial_debt: { ja: "帝国への借り", ko: "제국에 진 빚" },
  knights_join: { ja: "騎士たちの誓い", ko: "기사들의 맹세" },
  goddess_blessing: { ja: "女神の祝福", ko: "여신의 축복" },
  black_pact: { ja: "黒い取引", ko: "검은 거래" },
  mira_tells_truth: { ja: "ミラの告白", ko: "미라의 고백" },
  king_rescued: { ja: "国王の救出", ko: "국왕 구출" },
  seal_lore: { ja: "封印の言い伝え", ko: "봉인의 전승" },
  silver_bell: { ja: "聖女の銀の鈴", ko: "성녀의 은방울" },
  volg_note: { ja: "娘の部屋の紙片", ko: "딸의 방에서 찾은 쪽지" },
  seal_restored: { ja: "封印の修復", ko: "봉인 복구" },
  // v4
  seba_left: { ja: "黒手の下っ端の離反", ko: "흑수 말단의 이탈" },
  ferry_swap: { ja: "川石に替えた箱", ko: "강돌로 바꾼 상자" },
  bram_bell: { ja: "砦の鐘の音", ko: "초소의 종소리" },
  false_poster: { ja: "偽の手配書", ko: "가짜 수배 전단" },
  fin_grudge: { ja: "フィンの恨み", ko: "핀의 원한" },
  orsa_trust: { ja: "名を呼ぶ守り", ko: "이름을 부르는 수호" },
  orsa_grudge: { ja: "オルサの恨み", ko: "오르사의 원한" },
  berta_safe: { ja: "山小屋の安全", ko: "산장의 안전" },
  ulf_hounds: { ja: "猟犬たちの目覚め", ko: "사냥개들의 깨어남" },
  furnace_out: { ja: "止まった炉", ko: "멈춘 화로" },
  knights_half: { ja: "一部の騎士の合流", ko: "일부 기사의 합류" },
  knights_freed: { ja: "解き放った騎士たち", ko: "풀어 준 기사들" },
  tower_pass: { ja: "北の塔の通行札", ko: "북탑 통행패" },
  teo_story: { ja: "テオの昔話", ko: "테오의 옛이야기" },
  ada_witness: { ja: "アダの証言", ko: "아다의 증언" },
  lena_story: { ja: "レナの思い出", ko: "레나의 추억" },
  magda_join: { ja: "マグダの騎士たち", ko: "마그다의 기사들" },
  volg_letter: { ja: "墓に置かれた手紙", ko: "무덤에 놓인 편지" },
  black_roster: { ja: "黒手の名簿", ko: "흑수 명부" },
  rine_witness: { ja: "リネの証言", ko: "리네의 증언" },
  fiona_route: { ja: "運河の抜け道", ko: "운하의 샛길" },
  fiona_known: { ja: "漏れた抜け道", ko: "새어 나간 샛길" },
};
