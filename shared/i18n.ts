// 言語 (ゲーム全体の表示言語と AI の出力言語)。日本語が基本、韓国語を追加。
import type { StatKey } from "./types";

export type Lang = "ja" | "ko";
export const LANGS: Lang[] = ["ja", "ko"];
export const LANG_NAMES: Record<Lang, string> = { ja: "日本語", ko: "한국어" };

export function asLang(v: unknown): Lang {
  return v === "ko" ? "ko" : "ja";
}

export const TIME_SLOT_NAMES: Record<Lang, string[]> = {
  ja: ["一日目・夜", "二日目・朝", "二日目・昼", "二日目・夕", "二日目・夜", "三日目・朝", "三日目・正午"],
  ko: ["첫째 날 밤", "둘째 날 아침", "둘째 날 낮", "둘째 날 저녁", "둘째 날 밤", "셋째 날 아침", "셋째 날 정오"],
};

export const STAT_NAMES: Record<Lang, Record<StatKey, string>> = {
  ja: { hp: "体力", mental: "精神力", money: "金貨" },
  ko: { hp: "체력", mental: "정신력", money: "금화" },
};

/** 状態変化の表示文 (エンジンが使う) */
export const CHANGE_TEXT = {
  ja: {
    newNpc: (n: string) => `新たな人物: ${n}`,
    newPlace: (n: string) => `新たな場所: ${n}`,
    trust: (n: string, d: string) => `${n}の信頼 ${d}`,
    moved: (p: string) => `移動: ${p}`,
    got: (i: string) => `入手: ${i}`,
    gave: (i: string, o: string) => `${i} → ${o}`,
    lost: (i: string) => `失った: ${i}`,
    fell: (n: string) => `${n}が倒れた`,
    fact: "新たな事実を知った",
    time: (t: string) => `時が過ぎた: ${t}`,
    you: "あなた",
  },
  ko: {
    newNpc: (n: string) => `새 인물: ${n}`,
    newPlace: (n: string) => `새 장소: ${n}`,
    trust: (n: string, d: string) => `${n}의 신뢰 ${d}`,
    moved: (p: string) => `이동: ${p}`,
    got: (i: string) => `획득: ${i}`,
    gave: (i: string, o: string) => `${i} → ${o}`,
    lost: (i: string) => `잃음: ${i}`,
    fell: (n: string) => `${n}이(가) 쓰러졌다`,
    fact: "새로운 사실을 알았다",
    time: (t: string) => `시간이 흘렀다: ${t}`,
    you: "당신",
  },
} satisfies Record<Lang, unknown>;

/** エンディングに入る理由 (AI への入力にも使う) */
export const ENDING_REASON = {
  ja: { hp: "体力が尽きた", mental: "精神力が尽きた", maxTurns: "物語の長さの上限", final: "クライマックスの最終局面", coronation: "即位式の時刻が来た", natural: "物語が結末に達した", lastChoice: "クライマックスでの最後の決断" },
  ko: { hp: "체력이 다했다", mental: "정신력이 다했다", maxTurns: "이야기 길이의 상한", final: "클라이맥스의 마지막 국면", coronation: "즉위식 시각이 되었다", natural: "이야기가 결말에 이르렀다", lastChoice: "클라이맥스에서의 마지막 결단" },
} satisfies Record<Lang, unknown>;

/** サーバーのエラー文 */
export const SERVER_ERRORS = {
  ja: {
    bad_request: "リクエストが正しくありません。",
    bad_character: "その人物は選べません。",
    bad_world: "その世界は存在しません。",
    bad_state: "セーブデータが壊れているか、古いバージョンです。新しく始めてください。",
    ended: "この物語はもう終わっています。",
    bad_choice: "その選択肢は選べません。",
  },
  ko: {
    bad_request: "요청이 올바르지 않습니다.",
    bad_character: "그 인물은 고를 수 없습니다.",
    bad_world: "그 세계는 존재하지 않습니다.",
    bad_state: "세이브 데이터가 손상되었거나 이전 버전입니다. 새로 시작해 주세요.",
    ended: "이 이야기는 이미 끝났습니다.",
    bad_choice: "그 선택지는 고를 수 없습니다.",
  },
} satisfies Record<Lang, Record<string, string>>;
