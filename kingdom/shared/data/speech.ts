// 正史の人物の話し方: 例の台詞 (AI の手本) と、コードが台詞を検査するための規則。
// register: plain = 반말・常体 (丁寧な語尾で終わったら不合格), polite = 존댓말・敬語 (くだけた語尾で終わったら不合格)

import type { L } from "../i18n";

const n = (ja: string, ko: string): L => ({ ja, ko });

export type Register = "plain" | "polite";
export type SpeechCard = { register: Register | null; examples: L[] };

export const SPEECH: Record<string, SpeechCard> = {
  rian: { register: "plain", examples: [n("……下がってろ。俺がやる", "……물러나 있어. 내가 한다"), n("礼はいらない。騎士の務めだ", "고마워할 것 없다. 기사의 일이다")] },
  mira: { register: "polite", examples: [n("大丈夫です。私の光で照らします", "괜찮아요. 제 빛으로 비출게요"), n("……今は、まだ言えません", "……지금은 아직 말할 수 없어요")] },
  elna: { register: "plain", examples: [n("腹が減ってるなら、まず食べな。話はそれからだよ", "배고프면 일단 먹어. 얘기는 그다음이야"), n("あんた、本気で言ってるんだね？", "너, 진심으로 하는 말이지?")] },
  gren: { register: "plain", examples: [n("タダで教えるほど、俺はお人好しじゃないぜ", "공짜로 알려 줄 만큼 난 착하지 않거든"), n("金さえ払えば、誰の味方にもなるさ", "돈만 내면 누구 편이든 된다고")] },
  rou: { register: "plain", examples: [n("いい腕だ！気に入ったぞ！", "좋은 솜씨로군! 마음에 들었다!"), n("森の掟は一つ。仲間を見捨てるな", "숲의 법은 하나다. 동료를 버리지 마라")] },
  martha: { register: "plain", examples: [n("急ぐでない。草は逃げはせんのじゃ", "서두르지 말게나. 풀은 도망가지 않는구먼"), n("この婆にも、昔は若い頃があったんじゃよ", "이 늙은이도 옛날엔 젊었던 적이 있었구먼")] },
  dolf: { register: "plain", examples: [n("坑道のことなら、わしに任せるべ", "갱도 일이라면 나한테 맡기랑께"), n("あの奥は、もう誰も戻ってこねえべ", "그 안쪽은 이제 아무도 못 돌아온당께")] },
  lize: { register: "polite", examples: [n("助けていただき、ありがとうございます", "구해 주셔서 감사합니다"), n("父は、城門の警備隊長です", "아버지는 성문 경비대장입니다")] },
  sera: { register: "polite", examples: [n("記録は、嘘をつかないものでございます", "기록은 거짓을 말하지 않는 것이옵니다"), n("どうか、お静かに願います", "부디 조용히 해 주시옵소서")] },
  anselm: { register: "plain", examples: [n("恐れることはない。ゆっくり話しなさい", "두려워할 것 없단다. 천천히 말하거라"), n("罪を知る者だけが、赦しを知るのだよ", "죄를 아는 자만이 용서를 아는 법이란다")] },
  zaid: { register: "polite", examples: [n("賢明なご判断を期待していますよ", "현명한 판단을 기대하겠지요"), n("帝国は、恩を忘れませんでしょう", "제국은 은혜를 잊지 않겠지요")] },
  oscar: { register: "polite", examples: [n("旦那様は、まだお休みでございます", "주인 나리께서는 아직 쉬고 계시옵니다"), n("差し出がましいことを申しました", "주제넘은 말씀을 드렸사옵니다")] },
  elsa: { register: "polite", examples: [n("あの……ミラさん、ですよね…？", "저기…… 미라 씨, 맞죠…?"), n("私、見てしまったんです…", "저, 봐 버렸어요…")] },
  roko: { register: "polite", examples: [n("へい、いらっしゃい！掘り出し物でさぁ", "어서 옵쇼! 귀한 물건입죠"), n("おいらの勘は外れたことがねえんでさぁ", "이 몸 감은 틀린 적이 없습죠")] },
  baren: { register: "plain", examples: [n("止まれ。名を言え", "멈춰라. 이름을 대라"), n("娘が無事なら、門は俺が開ける", "딸이 무사하면 문은 내가 연다")] },
  volg: { register: "polite", examples: [n("おやおや、これは珍しいお客様ですな", "이런, 이거 귀한 손님이시옵니다"), n("どうぞ、お引き取りいただけますかな", "부디 돌아가 주시지요")] },
  edric: { register: null, examples: [n("余の血を継ぐ者よ、よくぞ来た", "짐의 피를 이은 자여, 잘 왔노라"), n("この国の夜明けは、そなたに託そう", "이 나라의 새벽은 그대에게 맡기노라")] },
  azrem: { register: null, examples: [n("……器よ。まだ倒れるな", "……그릇이여. 아직 쓰러지지 마라")] },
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
