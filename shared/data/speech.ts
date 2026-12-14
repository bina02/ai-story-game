// 正史の人物の話し方: 例の台詞 (AI の手本) と、コードが台詞を検査するための規則。
// register: plain = 반말・常体 (丁寧な語尾で終わったら不合格), polite = 존댓말・敬語 (くだけた語尾で終わったら不合格)

import type { L } from "../i18n";

const n = (ja: string, ko: string): L => ({ ja, ko });

export type Register = "plain" | "polite";
export type SpeechCard = { register: Register | null; examples: L[] };

export const SPEECH: Record<string, SpeechCard> = {
  karel: { register: "plain", examples: [n("……下がってろ。俺がやる", "……물러나 있어. 내가 한다")] },
  dora: { register: "plain", examples: [n("病人を見捨てる薬師がどこにいるんだい", "환자를 버리는 의원이 어디 있어")] },
  hanna: { register: "plain", examples: [n("半分ずつ。悪い話じゃないだろ？", "반반. 나쁜 얘기 아니잖아?")] },
  irsa: { register: "plain", examples: [n("急ぐな。獣は急がん", "서두르지 마라. 짐승은 서두르지 않는다")] },
  gillen: { register: "polite", examples: [n("僕は、もう従えません", "저는 더는 따를 수 없습니다")] },
};

/** 台詞の最後の文の語尾 (句読点・括弧・…を除いて) */
function ending(line: string): string {
  return line.replace(/[\s。．.！!？?…」』”"）)〜~ー-]+$/u, "");
}

/** 최종 받침이 ㅂ인 음절 (합니다·갑니다의 「합」「갑」) */
const hasBieup = (ch: string) => {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 === 17;
};
/** 존댓말 어미인가 (「아니다」「있으니까」 같은 반말은 아님) */
function koPolite(e: string): boolean {
  if (/(어요|아요|에요|예요|해요|여요|세요|죠|지요|옵니다|옵소서|사옵니다|입죠|습죠|읍죠|굽쇼|옵쇼|습니다|습니까|십시오|시오)$/u.test(e)) return true;
  const m = e.match(/(.)니(다|까)$/u);
  return !!m && hasBieup(m[1]);
}
/** 분명한 반말 어미 (존댓말 인물이 이것으로 끝나면 어긋남). 「~라고」「~이나」 같은 말끝 생략은 봐준다 */
const KO_PLAIN = /(해|야|냐|니|자|거든|잖아|구나|군|네|래|줘|봐|어|아|지|라|걸|게|마)$/u;
const JA_POLITE = /(です|ます|でした|ました|ません|でしょう|ください|ございます|ござる|でさぁ|ですな|ですよね|ですか|ますか)$/u;

/**
 * 話し方の規則に合わない台詞か。
 * plain (반말) の人物が丁寧な語尾で終わる、polite (존댓말) の人物がくだけた語尾で終わる、を見る (はっきり分かるときだけ)。
 */
export function speechViolation(id: string, lang: "ja" | "ko", line: string): boolean {
  const card = SPEECH[id];
  if (!card?.register) return false;
  const e = ending(line);
  if (!e) return false;
  if (lang === "ko") {
    if (card.register === "plain") return koPolite(e);
    // 존댓말의 人物: はっきりした반말の語尾 (~해, ~야, ~지, ~냐) で終わり、丁寧な語尾でもないとき
    return KO_PLAIN.test(e) && !koPolite(e) && !/요$/u.test(e);
  }
  if (card.register === "plain") return JA_POLITE.test(e);
  return false;
}
