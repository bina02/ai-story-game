// ゲームの流れ (オープニング → 序盤・中盤・後半のマップ → 王都の最終章 → エンディング)。
// 状態の唯一の持ち主はこのコード。AI は「場面の文章と選択肢と小さな変化の提案」だけを書く (AiPort)。
// 地図・戦闘・商店・事件の抽選・裏切り判定・エンディング系列はすべてここでコードが決める。

import { josa } from "./josa";
import { combatIntro } from "./data/engage";
import { combatRound, startCombat, type CombatOpts } from "./combat";
import { endingFamily } from "./data/endings";
import { bMoral } from "./data/moral";
import { ALIGN_EVENTS, eventDef, EVENTS, QUIET_DAY, type Cond, type Effect, type EventDef, type OutcomeId } from "./data/events";
import { BAG_MAX, item, ITEMS } from "./data/items";
import { isBlackHandBoss, midBoss, MIDBOSSES, VOLG_PER_BLACKHAND } from "./data/midbosses";
import { TIERS, enemy as enemyDef } from "./data/enemies";
import { CAPITAL_PLACES, character, mapDef, MAPS, MEETING, MEETING_AFTER, OPENING, PREMISE, type PlayableId } from "./data/world";
import {
  ALLY_REST,
  ALLY_WAKE_HP,
  allyActive,
  allyName,
  allyStats,
  aloneExtra,
  beforeMeeting,
  CAMP_CHOICES,
  CAMP_TALK_MIND,
  CAMP_WATCH_HP,
  campConfession,
  campExtra,
  addTrust,
  giveToAlly,
  goneExtra,
  soloLabel,
  leaveExtra,
  moodExtra,
  newCompanion,
  preferExtra,
  preferLabel,
  rollPath,
  TRUST_EVIL,
  TRUST_HIGH,
  TRUST_LOW,
  TRUST_TALK,
  trustAfterFixed,
} from "./companion";
import { CHANGE_TEXT, FLAG_NAMES, STAT_NAMES, type L, type Lang } from "./i18n";
import type { EndingBrief, EndingProposal, SceneBrief, TurnProposal } from "./proposal";
import { chance, next, pick, weighted, type Rng } from "./rng";
import {
  affinityGainMult,
  alignStage,
  BASE,
  betrayChance,
  clamp,
  computeProgress,
  decideFamily,
  derived,
  initialAffinity,
  MAX_TURNS,
  mindLoss,
  OMENS_FEW,
  OMENS_SEAL,
  OMENS_WEAKNESS,
  strongEvidence,
  THRESHOLDS,
  truthStars,
  tryRevive,
} from "./rules";
import { QUIET_SIGNS, V2 } from "./data/eventsV2";
import { castBrief, castMember, castOf, rollCameo } from "./cast";
import { heroName, memoryBrief, remember, speechExamples, spreadRumors } from "./memory";
import { aftermathNotes, bChoice, bChoices, canShake, CRYSTAL_HP, drainGuided, gateAftermath, HIDDEN_NOTE, MOTIVE_WILE, motiveHide, motiveTwist } from "./deep";
import { storyLabel } from "./story";
import { bondList, pickReunion, recordBonds, reunionAt, reunionExtra } from "./reunion";
import { buy, equip, giveItem, makeDarkShop, makeShop, rollMerchant, sell, useItem } from "./shop";
import type { Action, ChangeView, Choice, EndReason, FixedChoice, GameState, Segment, TurnView } from "./types";
import { wantsChoices } from "./validate";

/** 事件の決断 (選択 B) で善悪どちらかを選んだときに動く性向 */
export const DECISION_ALIGN = 15;
export const RECENT_SCENES = 4;
export const PRE_CAPITAL_MERCHANT = true;
/** 即位式の前夜に野営して回復する体力 */
export const INTERLUDE_REST = 30;
/** 北の塔: 鍵があれば灰の騎士は手負い (この体力から) */
export const KNIGHT_KEY_HP = 60;
/** 北の塔で王を救うと、一行の体力が回復する */
export const TOWER_HEAL = 30;
/** マップの最後の段階 (後半) と王都の段階 */
export const LAST_STAGE = 5;
export const CAPITAL_TIER = 6;
export const SUMMARY_EVERY = 5;
export const SUMMARY_MAX = 400;

/** AI (またはデモ) の窓口。turn は検査・再生成まで済ませた提案を返す */
export type AiPort = {
  demo: boolean;
  model: string | null;
  turn(s: GameState, brief: SceneBrief): Promise<TurnProposal>;
  ending(s: GameState, brief: EndingBrief): Promise<EndingProposal>;
};

export class ActionError extends Error {}

const TXT = {
  ja: {
    opening: "城門の夜",
    openingMira: "北の塔の夜",
    escaped: "追っ手を振り切り、王都を脱出した",
    escapedMira: "城壁の割れ目から、南の国境へ逃げ延びた",
    tutorial: {
      rian: "この場面ではまだ戦いにならない。旅人の列と、追っ手が手のひらをひとりずつ改める様子、自分の番が少しずつ近づく緊張を描く。選択肢は、この場をどう切り抜けようとするか（例: 列を抜けて別の門を探す、ほかの旅人に紛れて手を隠す、堂々と布を巻いたまま通ろうとする）。",
      mira: "この場面ではまだ戦いにならない。足音と松明の気配が近づく中、どう逃げるかを選ばせる（例: 城壁の割れ目へ走る、物陰でやり過ごす、光の魔法で目をくらませる）。",
    } as Record<PlayableId, string>,
    tutorialFound: {
      rian: "列はゆっくり進む。布を巻いた左手に、追っ手の視線が止まった。「おい、布を解け。左手を見せろ」",
      mira: "物陰を抜けた先で、松明の光が行く手をふさいだ。「いたぞ、脱獄だ！」",
    } as Record<PlayableId, string>,
    tutorialClash: {
      rian: "まずプレイヤーが選んだ行動とその結果を描く（途中まではうまくいく）。そのあと、布を巻いた左手が追っ手の目に留まり、「布を解け。左手を見せろ」と剣を抜かれるまでを書いて場面を終える。次は戦闘（チュートリアル）。選択肢は出さない。",
      mira: "まずプレイヤーが選んだ行動とその結果を描く（途中まではうまくいく）。そのあと、北の塔の看守に見つかり、「脱獄だ」と行く手をふさがれるまでを書いて場面を終える。次は戦闘（チュートリアル）。選択肢は出さない。",
    } as Record<PlayableId, string>,
    meeting: "出会い",
    midboss: (e: string) => `立ちはだかる${e}`,
    midbossGoal: (e: string) => `${e}を退けて先へ進む`,
    midbossWin: (e: string) => `${e}を退け、次の土地への道が開けた`,
    midbossFled: (e: string) => `${e}の前から逃れ、遠回りして次の土地へ向かう`,
    midbossBlackHand: "倒れた黒手の幹部の手袋の下で、灰の印がひび割れて崩れる。遠く王都のほうで、誰かの力がわずかに削れた気配がする。",
    meetingGoal: "追っ手を退け、ともに森へ向かう",
    meetingDone: "出会った二人は、ともに次の土地へ向かう",
    meetingCoop: "場面の終わりで、二人が初めて肩を並べて戦う（協力の戦闘）。",
    memo: (who: string, m: string) => `${who}が、自分のこの一日をひとことで話す（「${m}」）。`,
    wantedPoster: "村の掲示板に、ミラ自身の手配書が貼られている。顔を隠して動く。",
    pov: {
      bv_informant: "グレンの客は「手のひらに傷のある騎士」を探していたという。ヴォルグも自分と同じ人を探していると、ミラは気づく。",
      bv_pursuers: "命令書には、ミラ自身の手配と「左の手のひらに痣のある男」が並んで書かれている。その騎士はこの近くにいると、ミラは見当をつける。",
    } as Record<string, string>,
    povRian: {
      bv_pursuers: "命令書の「痣のある男」が自分のことだと、リアンは初めて意識する。",
    } as Record<string, string>,
    feverRian: "エルナに民間療法を尋ねる",
    trust: (who: string, d: number) => `${who}の信頼 ${d > 0 ? "+" : ""}${d}`,
    campTalk: "焚き火のそばで話をした",
    campWatch: "ひとりで見張りに立った",
    allyLeft: (who: string) => `${who}が去った`,
    allyJoin: (who: string) => `${who}が仲間になった`,
    allyWake: (who: string) => `${who}が目を覚ました`,
    interlude: "即位式の前夜",
    interludePremise: "五日目の夜。旅を終えて王都の近くへ戻り、明日の潜入に備える。",
    backNear: "王都の近くに戻り、夜明けを待つ",
    entry: "入城",
    inside: "城壁の内側",
    tower: "北の塔",
    throne: "戴冠の大広間",
    toTower: "北の塔へ向かい、王を救う",
    toThrone: "まっすぐ玉座の間へ向かう",
    moralReason: (t: string) => `「${t}」を選んだ`,
    mindRest: "マップを移って一息ついた",
    omenUp: "真相に一歩近づいた",
    fiveScenes: (n: number) =>
      [
        "",
        "① 導入: 状況と人物、最初の兆しを見せる。",
        "② 掘り下げ: 事情を深く掘る。場面の最後で、どう動くかの選択 (コードが出す) の直前で止める。",
        "③ 反転: 隠れていた事実が明らかになる。",
        "④ 決断: 反転を受けて、どうするかの選択 (コードが出す) の直前で止める。",
        "⑤ 結末と余韻: 結果、人物のひとこと、二つめの兆し。",
      ][Math.min(n, 5)],
    enact: (c: string, others: string[]) =>
      `この場面は、プレイヤーが選んだ行動「${c}」をそのとおりに実行するところから書き始め、beats の内容はその行動の結果として起きるように書く。選ばなかった行動（${others.map((x) => `「${x}」`).join("")}）は主人公にさせない。`,
    nextFixed: (cs: string[]) =>
      `次の場面の最後に、コードが決まった選択肢（${cs.map((x) => `「${x}」`).join("")}）を出す。この場面の選択肢は、それを先取りしたり、その場を離れたり、物を持ち去ったり、事件を終わらせたりしない小さな行動（尋ねる・調べる・様子を見る・一言かける）にする。`,
    approachNote: {
      front: "プレイヤーは正面から動いた。",
      probe: "プレイヤーは周りを注意深く探った。兆しに気づく描写を厚めに。",
      wile: "プレイヤーは策や説得で動いた。相手の心を動かす描写を入れる。",
    } as Record<string, string>,
    eclipse: "正午が近づき、太陽が少しずつ欠けていく。灰が濃くなる。",
    sealHint: "倒れたヴォルグの体から灰が剥がれ、床下へ吸い込まれていく。玉座の間の床が震え、北の塔の地下から灰が噴き上がる。器を失った灰の王が、弱った封印を内側から裂こうとしている。兆しを集めてきたあなたにだけ、それがわかる。",
    sealDown: "封印石へ降りる",
    sealFace: "玉座の間に残る",
    volgFall: "灰が剥がれ、ヴォルグは人の姿に戻って崩れ落ちる。最後に妻イレーネと娘ソルの名を呼び、静かに息を引き取る（死の描写はしない）。",
    volgThanks: "灰が剥がれ、ヴォルグは人の姿に戻って崩れ落ちる。妻と娘の名ではなく、あなたに「……ありがとう」とだけ言い、静かに息を引き取る（死の描写はしない）。",
    volgRise: "ヴォルグが王冠をかぶろうとした瞬間、一行が立ちはだかる。ヴォルグは左手の手袋を外す。灰の印から灰が広がり、その体を覆っていく。場面の終わりで最後の戦いが始まる。",
    knightThrone: "北の塔へ行かなかったので、灰の騎士 (灰に憑かれた近衛隊長ハルト) がヴォルグの前に立ちはだかる。場面の終わりで戦いが始まる。",
    towerKnight: "北の塔の地下、王が囚われた封印石の部屋の前を、灰の騎士 (灰に憑かれた近衛隊長ハルト) が守っている。場面の終わりで戦いが始まる。",
    towerKey: "鍵で裏口から入り、騎士が気づく前に斬りかかれる。",
    towerWin: "灰の騎士を倒し、地下牢の王を救い出した。王がリアンの手を取ると、温かな光が一行の傷を癒やす。",
    abyss: "封印石の部屋。王が生きているので封印は解けきっていない。灰の王アズレムが封印の裂け目から半身だけを現し、鎖を引きちぎろうともがいている。今なら倒して封印し直せる。場面の終わりで、逃げ場のない戦いが始まる。",
    abyssFull: "封印石の部屋。正午に王が息絶え、封印は完全に解けた。灰の王アズレムが、三百年ぶりにその全身を現す。もう封じることはできない。倒すしかない。場面の終わりで、逃げ場のない戦いが始まる。",
    abyssBreath: "一行は封印石の前で息を整え、最後の戦いに備える。",
    sealBroken: "倒れたヴォルグの体から灰が剥がれ、床下へ吸い込まれていく。日が完全に隠れた正午、北の塔の地下で、封印石から伸びた灰が、鎖につながれた王の命を奪う。封印が音を立てて解け、塔の地下から灰が噴き上がる。兆しを集めてきたあなたにだけ、灰の王が完全に目覚めたことがわかる。",
    abyssHeal: (who: string) => `${who}の光が一行を包み、体力と精神力が戻ってくる。`,
    merchantHint: "この場面の終わり近くに、流れの商人ロッコが近くまで来ている気配をさりげなく入れる（遠くの荷車の軋み、聞き覚えのある鈴の音、道端の新しい轍、噂話など）。ロッコ本人はまだ登場させない。",
    miraHalf: "ミラ「北の塔に、どうしても助けたい方がいるんです」——それ以上は言わず、唇を結んだ。",
    miraHalfRule: "ミラは王が生きていることをまだリアンに明かしていない。この場面でも明かさない（「助けたい方がいる」までにとどめる）。",
    miraClear: "ミラ「陛下をお救いするためです。陛下は北の塔の地下にいらっしゃいます。塔の造りを教えてください」",
    fated: (p: string) => `主人公は前の場所を発ち、追っ手を避けて歩くうちに「${p}」へ着いた。場面の冒頭の1文で、着いた様子を具体的に描く（道・時間・最初に目に入る物）。「運命」「自分で選んだのではない」とは書かない。前の場所の物（城門・見張りなど）はもう見えない。`,
    bagFull: (i: string) => `鞄がいっぱいで${i}を持てなかった`,
  },
  ko: {
    opening: "성문의 밤",
    openingMira: "북탑의 밤",
    escaped: "추격대를 따돌리고 왕도를 빠져나왔다",
    escapedMira: "성벽 틈으로 빠져나와 남쪽 국경으로 달아났다",
    tutorial: {
      rian: "이 장면에서는 아직 싸움이 되지 않는다. 여행자들의 줄, 추격대가 한 사람씩 손바닥을 살피는 모습, 자기 차례가 조금씩 다가오는 긴장을 그린다. 선택지는 이 자리를 어떻게 빠져나갈지(예: 줄을 빠져나와 다른 문을 찾는다, 다른 여행자들 틈에 섞여 손을 숨긴다, 천을 감은 채 당당하게 지나가려 한다).",
      mira: "이 장면에서는 아직 싸움이 되지 않는다. 발소리와 횃불의 기척이 다가오는 가운데 어떻게 달아날지 고르게 한다(예: 성벽 틈으로 달린다, 그늘에 숨어 지나가길 기다린다, 빛 마법으로 눈을 멀게 한다).",
    } as Record<PlayableId, string>,
    tutorialFound: {
      rian: "줄이 천천히 줄어든다. 천을 감은 왼손에 추격대의 시선이 멎는다. \"이봐, 그 천 풀어. 왼손을 보여.\"",
      mira: "그늘을 빠져나온 곳에서 횃불 빛이 길을 막는다. \"찾았다, 탈옥이다!\"",
    } as Record<PlayableId, string>,
    tutorialClash: {
      rian: "먼저 플레이어가 고른 행동과 그 결과를 그린다(중간까지는 잘 풀린다). 그 뒤 천을 감은 왼손이 추격대의 눈에 띄어 \"그 천 풀어. 왼손을 보여\" 하며 칼을 뽑는 데까지 쓰고 장면을 끝낸다. 다음은 전투(튜토리얼). 선택지는 내지 않는다.",
      mira: "먼저 플레이어가 고른 행동과 그 결과를 그린다(중간까지는 잘 풀린다). 그 뒤 북탑 간수에게 들켜 \"탈옥이다\" 하며 길이 막히는 데까지 쓰고 장면을 끝낸다. 다음은 전투(튜토리얼). 선택지는 내지 않는다.",
    } as Record<PlayableId, string>,
    meeting: "만남",
    midboss: (e: string) => `가로막는 ${e}`,
    midbossGoal: (e: string) => `${josa(e, "을")} 물리치고 앞으로 나아간다`,
    midbossWin: (e: string) => `${josa(e, "을")} 물리치고 다음 땅으로 가는 길이 열렸다`,
    midbossFled: (e: string) => `${e}에게서 벗어나 멀리 돌아 다음 땅으로 향한다`,
    midbossBlackHand: "쓰러진 흑수 간부의 장갑 밑에서 재의 인장이 금 가며 부서진다. 멀리 왕도 쪽에서 누군가의 힘이 조금 깎여 나간 기척이 든다.",
    meetingGoal: "추격대를 물리치고 함께 숲으로 향한다",
    meetingDone: "만난 두 사람은 함께 다음 땅으로 향한다",
    meetingCoop: "장면 끝에서 두 사람이 처음으로 어깨를 나란히 하고 싸운다(협동 전투).",
    memo: (who: string, m: string) => `${josa(who, "이")} 자기의 하루를 한마디로 이야기한다(「${m}」).`,
    wantedPoster: "마을 게시판에 미라 자신의 수배 전단이 붙어 있다. 얼굴을 가리고 움직인다.",
    pov: {
      bv_informant: "그렌의 손님은 \"손바닥에 흉터 있는 기사\"를 찾고 있었다고 한다. 볼그도 자기와 같은 사람을 찾고 있다는 걸 미라는 깨닫는다.",
      bv_pursuers: "명령서에 미라 자신의 수배와 \"왼 손바닥에 반점이 있는 남자\"가 나란히 적혀 있다. 그 기사가 이 근처에 있다고 미라는 짐작한다.",
    } as Record<string, string>,
    povRian: {
      bv_pursuers: "명령서의 \"반점이 있는 남자\"가 자기라는 것을 리안은 처음 의식한다.",
    } as Record<string, string>,
    feverRian: "엘나에게 민간요법을 묻는다",
    trust: (who: string, d: number) => `${who}의 신뢰 ${d > 0 ? "+" : ""}${d}`,
    campTalk: "모닥불 곁에서 이야기를 나눴다",
    campWatch: "혼자 경계를 섰다",
    allyLeft: (who: string) => `${josa(who, "이")} 떠났다`,
    allyJoin: (who: string) => `${josa(who, "이")} 동료가 되었다`,
    allyWake: (who: string) => `${josa(who, "이")} 정신을 차렸다`,
    interlude: "즉위식 전야",
    interludePremise: "다섯째 날 밤. 여정을 마치고 왕도 근처로 돌아와 내일의 잠입을 준비한다.",
    backNear: "왕도 근처로 돌아와 새벽을 기다린다",
    entry: "입성",
    inside: "성벽 안쪽",
    tower: "북탑",
    throne: "대관의 대전",
    toTower: "북탑으로 가서 왕을 구한다",
    toThrone: "곧장 왕좌의 간으로 간다",
    moralReason: (t: string) => `${josa(`「${t}」`, "을")} 골랐다`,
    mindRest: "맵을 옮기며 한숨 돌렸다",
    omenUp: "진상에 한 걸음 다가갔다",
    fiveScenes: (n: number) =>
      [
        "",
        "① 도입: 상황과 인물, 첫 번째 징후를 보여 준다.",
        "② 파고들기: 사정을 깊이 판다. 장면 끝은 어떻게 움직일지 고르는 선택(코드가 낸다) 직전에서 멈춘다.",
        "③ 반전: 숨어 있던 사실이 드러난다.",
        "④ 결단: 반전을 받아 어떻게 할지 고르는 선택(코드가 낸다) 직전에서 멈춘다.",
        "⑤ 결말과 여운: 결과, 인물의 한마디, 두 번째 징후.",
      ][Math.min(n, 5)],
    enact: (c: string, others: string[]) =>
      `이 장면은 플레이어가 고른 행동 ${josa(`「${c}」`, "을")} 그대로 실행하는 데서 시작하고, beats의 내용은 그 행동의 결과로 일어나게 쓴다. 고르지 않은 행동(${others.map((x) => `「${x}」`).join("")})은 주인공에게 시키지 않는다.`,
    nextFixed: (cs: string[]) =>
      `다음 장면 끝에 코드가 정해진 선택지(${cs.map((x) => `「${x}」`).join("")})를 낸다. 이 장면의 선택지는 그것을 앞질러 하거나, 자리를 떠나거나, 물건을 가져가 버리거나, 사건을 끝내지 않는 작은 행동(묻는다·살핀다·지켜본다·한마디 건넨다)으로 한다.`,
    approachNote: {
      front: "플레이어는 정면으로 움직였다.",
      probe: "플레이어는 주변을 꼼꼼히 살폈다. 징후를 알아채는 묘사를 두텁게.",
      wile: "플레이어는 꾀나 설득으로 움직였다. 상대의 마음을 움직이는 묘사를 넣는다.",
    } as Record<string, string>,
    eclipse: "정오가 다가오며 해가 조금씩 이지러진다. 재가 짙어진다.",
    sealHint: "쓰러진 볼그의 몸에서 재가 벗겨져 바닥 아래로 빨려 들어간다. 왕좌의 간 바닥이 떨리고, 북탑 지하에서 재가 솟구친다. 그릇을 잃은 재의 왕이 약해진 봉인을 안에서 찢으려 한다. 징후를 모아 온 당신만이 그것을 알아챈다.",
    sealDown: "봉인석으로 내려간다",
    sealFace: "왕좌의 간에 남는다",
    volgFall: "재가 벗겨지며 볼그는 사람의 모습으로 돌아와 쓰러진다. 마지막으로 아내 이레네와 딸 솔의 이름을 부르고 조용히 숨을 거둔다(죽음 묘사는 하지 않는다).",
    volgThanks: "재가 벗겨지며 볼그는 사람의 모습으로 돌아와 쓰러진다. 아내와 딸의 이름 대신 당신에게 \"……고맙다\"고만 말하고 조용히 숨을 거둔다(죽음 묘사는 하지 않는다).",
    volgRise: "볼그가 왕관을 쓰려는 순간 일행이 막아선다. 볼그가 왼손 장갑을 벗는다. 재의 인장에서 재가 번져 몸을 덮어 간다. 장면 끝에서 마지막 싸움이 시작된다.",
    knightThrone: "북탑에 가지 않았기 때문에 재의 기사(재에 홀린 근위대장 하르트)가 볼그 앞을 막아선다. 장면 끝에서 싸움이 시작된다.",
    towerKnight: "북탑 지하, 왕이 갇힌 봉인석 방 앞을 재의 기사(재에 홀린 근위대장 하르트)가 지키고 있다. 장면 끝에서 싸움이 시작된다.",
    towerKey: "열쇠로 뒷문을 열고 들어가, 기사가 알아채기 전에 먼저 벨 수 있다.",
    towerWin: "재의 기사를 쓰러뜨리고 지하 감옥의 왕을 구해 냈다. 왕이 리안의 손을 잡자 따뜻한 빛이 일행의 상처를 낫게 한다.",
    abyss: "봉인석 방. 왕이 살아 있어 봉인은 다 풀리지 않았다. 재의 왕 아즈렘이 봉인의 틈으로 몸의 절반만 드러낸 채 사슬을 끊으려 몸부림친다. 지금이라면 쓰러뜨리고 다시 봉인할 수 있다. 장면 끝에서 도망칠 곳 없는 싸움이 시작된다.",
    abyssFull: "봉인석 방. 정오에 왕이 숨을 거두어 봉인은 완전히 풀렸다. 재의 왕 아즈렘이 300년 만에 온전한 모습을 드러낸다. 이제 봉인할 수 없다. 쓰러뜨리는 수밖에 없다. 장면 끝에서 도망칠 곳 없는 싸움이 시작된다.",
    abyssBreath: "일행은 봉인석 앞에서 숨을 고르며 마지막 싸움에 대비한다.",
    sealBroken: "쓰러진 볼그의 몸에서 재가 벗겨져 바닥 아래로 빨려 들어간다. 해가 완전히 가려진 정오, 북탑 지하에서 봉인석에서 뻗어 나온 재가 사슬에 묶인 왕의 목숨을 빼앗는다. 봉인이 소리를 내며 풀리고, 탑 지하에서 재가 솟구친다. 징후를 모아 온 당신만이 재의 왕이 완전히 깨어났다는 것을 안다.",
    abyssHeal: (who: string) => `${who}의 빛이 일행을 감싸고, 체력과 정신력이 돌아온다.`,
    merchantHint: "이 장면 끝 무렵에 떠돌이 상인 로코가 근처까지 와 있다는 기척을 은근히 넣는다(멀리서 들리는 짐수레 삐걱임, 귀에 익은 방울 소리, 길가의 새 바퀴 자국, 소문 등). 로코 본인은 아직 등장시키지 않는다.",
    miraHalf: "미라 「북탑에, 꼭 구하고 싶은 분이 계세요」 — 그 이상은 말하지 않고 입술을 다물었다.",
    miraHalfRule: "미라는 왕이 살아 있다는 것을 아직 리안에게 밝히지 않았다. 이 장면에서도 밝히지 않는다(「구하고 싶은 분이 있다」까지만).",
    miraClear: "미라 「폐하를 구하기 위해서예요. 폐하는 북탑 지하에 계세요. 탑의 구조를 알려 주세요」",
    fated: (p: string) => `주인공은 앞의 장소를 떠나 추격을 피해 걷다가 「${p}」에 닿았다. 장면 첫 문장에서 도착한 모습을 구체적으로 그린다(길·시간·처음 눈에 들어온 것). "운명", "스스로 고른 길이 아니었다" 같은 말은 쓰지 않는다. 앞 장소의 사물(성문·파수 등)은 이제 보이지 않는다.`,
    bagFull: (i: string) => `가방이 가득 차서 ${josa(i, "을")} 가질 수 없었다`,
  },
} satisfies Record<Lang, unknown>;

const FINALE_ROUTE: Record<Lang, Record<string, string>> = {
  ja: {
    baren: "救われた娘の礼に、バレンが城門の小扉を開けて迎え入れる。戦闘はない。",
    drain: "地下水路を通って、ひそかに城壁の内側へ忍び込む。",
    pass: "通行証を見せて検問を通る。精神力が保たれていたので怪しまれずに通れた。戦闘はない。",
    pass_fail: "通行証を見せたが、疲れ切った様子を怪しまれ、城門の衛兵に囲まれる。この場面のあと戦闘になる。",
    force: "入る手立てがなく、城門を正面から突破するしかない。この場面のあと城門の衛兵との戦闘になる。",
  },
  ko: {
    baren: "구출된 딸의 보답으로 바렌이 성문 쪽문을 열어 맞아들인다. 전투는 없다.",
    drain: "지하 수로를 지나 몰래 성벽 안으로 숨어든다.",
    pass: "통행증을 보여 검문을 통과한다. 정신력이 유지되어 의심받지 않았다. 전투는 없다.",
    pass_fail: "통행증을 보였지만 지친 기색을 의심받아 성문 경비병에게 둘러싸인다. 이 장면 뒤 전투가 된다.",
    force: "들어갈 방법이 없어 성문을 정면으로 돌파할 수밖에 없다. 이 장면 뒤 성문 경비병과 전투가 된다.",
  },
};

// ---------------------------------------------------------------------------
// 初期状態
// ---------------------------------------------------------------------------

/** 시작 장면의 개수 (주인공마다 같다) */
export const OPENING_VARIANTS = 3;
/** 판마다 다른 시작 장면: 시드에서 고른다 (난수는 쓰지 않아 그 뒤의 전개는 그대로다) */
export function openingVariantOf(seed: number): number {
  const x = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return (x >>> 16) % OPENING_VARIANTS;
}

export function createInitialState(characterId: PlayableId, lang: Lang, seed: number): GameState {
  const b = BASE[characterId];
  const s: GameState = {
    v: 2,
    lang,
    worldId: "fallen_kingdom",
    characterId,
    rng: seed | 0,
    openingVariant: openingVariantOf(seed),
    turn: 0,
    day: 1,
    tier: 1,
    phase: "story",
    pending: null,
    seg: seg("opening", "opening", null, 3),
    queuedSeg: null,
    hp: 100,
    mind: b.mind,
    gold: b.gold,
    alignment: 0,
    alignPassed: [],
    pendingAlign: [],
    equip: { weapon: null, armor: null, accessory: null },
    gear: [],
    bag: ["potion"],
    buffs: { whet: false, smoke: false, torch: false },
    omens: 0,
    flags: {},
    npcs: {},
    extras: [],
    visited: [],
    seenEvents: [],
    history: [],
    merchantMiss: 0,
    shop: null,
    combat: null,
    lastCombat: null,
    revived: null,
    improvGold: 0,
    summary: "",
    recent: [],
    choices: [],
    keyChoices: [],
    knows:
      characterId === "mira"
        ? [
            lang === "ja" ? "王は生きていて、北の塔の地下に幽閉されている。" : "왕은 살아 있고, 북탑 지하에 갇혀 있다.",
            lang === "ja" ? "左の手のひらに印のある騎士が王の隠し子である（王本人から聞いた）。" : "왼 손바닥에 표식이 있는 기사가 왕의 숨겨진 아들이다(왕에게서 직접 들었다).",
          ]
        : [],
    progress: 0,
    finale: { route: null, tower: null },
    companion: newCompanion(characterId),
    endReason: null,
    ending: null,
    ended: false,
  };
  return s;
}

/** 中ボスに勝ったあとの回復 */
export const MIDBOSS_HEAL = 15;
/** 중간 보스가 서는 단계 */
export const MIDBOSS_TIERS: number[] = [2, 4, 5];

function seg(kind: Segment["kind"], id: string, map: string | null, total: number): Segment {
  return { kind, id, map, step: 0, total, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
}

export async function startGame(characterId: PlayableId, lang: Lang, seed: number, ai: AiPort) {
  const s = createInitialState(characterId, lang, seed);
  const changes: ChangeView[] = [];
  const scene = await storyStep(s, null, ai, changes);
  return { state: s, view: view(ai, scene, changes, []) };
}

function view(ai: AiPort, scene: string, changes: ChangeView[], combatLog: string[]): TurnView {
  return { scene, changes, combatLog, demo: ai.demo, model: scene ? ai.model : null };
}

// ---------------------------------------------------------------------------
// 行動
// ---------------------------------------------------------------------------

export async function act(prev: GameState, action: Action, ai: AiPort): Promise<{ state: GameState; view: TurnView }> {
  const s: GameState = structuredClone(prev);
  if (s.ended) throw new ActionError("ended");
  const changes: ChangeView[] = [];
  let scene = "";
  let combatLog: string[] = [];
  const fail = () => {
    throw new ActionError("bad_action");
  };

  switch (action.type) {
    case "choose": {
      if (s.phase !== "story") fail();
      const c = s.choices.find((x) => x.id === action.choiceId);
      if (!c) fail();
      scene = await onChoose(s, c!, ai, changes);
      break;
    }
    case "continue": {
      const combatDone = s.phase === "combat" && !!s.combat?.result;
      if (!(s.phase === "story" && s.choices.length === 0) && !combatDone) fail();
      if (combatDone) afterCombat(s, changes);
      scene = await onContinue(s, ai, changes);
      break;
    }
    case "combat": {
      if (s.phase !== "combat" || !s.combat || s.combat.result) fail();
      combatLog = combatRound(s, action.move);
      break;
    }
    case "buy": {
      if (s.phase !== "shop") fail();
      const r = buy(s, action.itemId);
      if (r !== "ok") throw new ActionError(r);
      changes.push({ label: CHANGE_TEXT[s.lang].got(item(action.itemId).name[s.lang]), reason: "", tone: "up" });
      break;
    }
    case "sell": {
      if (s.phase !== "shop") fail();
      const g = sell(s, action.itemId);
      if (g === null) fail();
      changes.push({ label: `${STAT_NAMES[s.lang].gold} +${g}`, reason: item(action.itemId).name[s.lang], tone: "up" });
      break;
    }
    case "leave_shop": {
      if (s.phase !== "shop" || !s.shop) fail();
      const then = s.shop!.then;
      s.shop = null;
      if (then === "map") scene = await travel(s, ai, changes);
      else {
        s.phase = "story";
        if (then === "finale") enterFinale(s);
        scene = await storyStep(s, null, ai, changes);
      }
      break;
    }
    case "equip": {
      if (s.phase === "combat" || !equip(s, action.itemId)) fail();
      break;
    }
    case "give": {
      if (s.phase === "combat" || !giveToAlly(s, action.itemId)) fail();
      changes.push({ label: CHANGE_TEXT[s.lang].got(item(action.itemId).name[s.lang]), reason: allyName(s), tone: "info" });
      break;
    }
    case "use": {
      if (s.phase === "combat") fail();
      const it = item(action.itemId);
      const before = { hp: s.hp, mind: s.mind };
      if (!useItem(s, action.itemId)) fail();
      changes.push({ label: CHANGE_TEXT[s.lang].used(it.name[s.lang]), reason: statDiff(s, before), tone: "up" });
      break;
    }
    default:
      fail();
  }
  s.progress = computeProgress(s);
  if (s.pending === "ending" && s.ended) s.progress = 100;
  return { state: s, view: view(ai, scene, changes, combatLog) };
}

function statDiff(s: GameState, before: { hp: number; mind: number }): string {
  const N = STAT_NAMES[s.lang];
  const p: string[] = [];
  if (s.hp !== before.hp) p.push(`${N.hp} ${s.hp - before.hp > 0 ? "+" : ""}${s.hp - before.hp}`);
  if (s.mind !== before.mind) p.push(`${N.mind} ${s.mind - before.mind > 0 ? "+" : ""}${s.mind - before.mind}`);
  return p.join(" / ");
}

/** 相棒の信頼が動いたことを画面に出す */
function trustNote(s: GameState, d: number, reason: string, changes: ChangeView[]) {
  if (!d || !s.companion) return;
  changes.push({ label: TXT[s.lang].trust(character(s.companion.id).name[s.lang], d), reason, tone: d > 0 ? "up" : "down" });
}

async function onChoose(s: GameState, c: Choice, ai: AiPort, changes: ChangeView[]): Promise<string> {
  s.keyChoices = [...s.keyChoices, { turn: s.turn, text: c.text }].slice(-12);
  s.choices = [];
  if (c.moral !== "neutral") {
    // 事件の決断は旅に5回しかないので、重く数える
    const d = (c.moral === "good" ? 1 : -1) * (c.fixed ? DECISION_ALIGN : c.moralSize === "big" ? 10 : 5);
    changeAlignment(s, d, TXT[s.lang].moralReason(c.text), changes);
  }
  // 事件の中で悪い手段を選んだら、その事件の人物は脅されたと覚えている
  if (c.moral === "evil" && s.seg.kind === "event" && !c.fixed) s.seg.threat = true;
  // 大きな悪行は相棒の信頼を損なう
  if (c.moral === "evil" && c.moralSize === "big" && !c.fixed) trustNote(s, addTrust(s, TRUST_EVIL), c.text, changes);
  if (c.fixed) {
    switch (c.fixed) {
      case "to_tower":
        s.seg = seg("tower", "tower", "north_tower", 1);
        return storyStep(s, c.text, ai, changes);
      case "to_throne":
        s.finale.tower = "skipped";
        s.seg = throneSeg(s);
        return storyStep(s, c.text, ai, changes);
      case "seal_down":
        s.seg = seg("throne", "azrem", "north_tower", 1);
        return storyStep(s, c.text, ai, changes);
      case "seal_face":
        // 玉座の間に残る: アズレムのことは知らないまま結末へ
        s.endReason = "boss_win";
        s.pending = "ending";
        return "";
      case "camp_talk":
      case "camp_watch": {
        // 野営 (AI は呼ばない): 話せば信頼と精神力、見張れば体力
        const T = TXT[s.lang];
        const N = STAT_NAMES[s.lang];
        s.seg.camped = true;
        s.campNote = campLine(s, c.fixed === "camp_talk");
        if (c.fixed === "camp_talk") {
          trustNote(s, addTrust(s, TRUST_TALK), T.campTalk, changes);
          const before = s.mind;
          s.mind = Math.min(100, s.mind + CAMP_TALK_MIND);
          if (s.mind > before) changes.push({ label: `${N.mind} +${s.mind - before}`, reason: T.campTalk, tone: "up" });
        } else {
          const before = s.hp;
          s.hp = Math.min(derived(s).maxHp, s.hp + CAMP_WATCH_HP);
          if (s.hp > before) changes.push({ label: `${N.hp} +${s.hp - before}`, reason: T.campWatch, tone: "up" });
        }
        return advance(s, ai, changes);
      }
      case "a0":
      case "a1":
      case "a2": {
        const i = Number(c.fixed[1]);
        trustNote(s, trustAfterFixed(s, "a", i), c.text, changes);
        // ミラはお尋ね者なので、検問所で正面から動くと見破られることがある
        if (s.characterId === "mira" && i === 0 && (s.seg.id === "bv_escort" || s.seg.id === "bv_pass")) s.seg.wanted = true;
        return onApproach(s, i, c.text, ai, changes);
      }
      case "b0":
      case "b1":
      case "b2":
      case "b3": {
        const ev = eventDef(s.seg.id);
        const i = Number(c.fixed[1]);
        const opt = bChoice(ev.id, i);
        if (!opt || (opt.hidden && !bChoices(s, ev.id)[i]?.hidden)) throw new ActionError("bad_action");
        s.seg.bPick = i;
        // 決断の代価はすぐ払う (楽な正解はない)
        if (opt.cost) {
          const { consume, ...eff } = opt.cost;
          if (consume) {
            const k = s.bag.indexOf(consume);
            if (k >= 0) {
              s.bag.splice(k, 1);
              changes.push({ label: CHANGE_TEXT[s.lang].used(item(consume).name[s.lang]), reason: c.text, tone: "info" });
            }
          }
          if (Object.keys(eff).length) applyEffects(s, ev, eff, c.text, changes, false);
        }
        trustNote(s, trustAfterFixed(s, "b", s.seg.bPick), c.text, changes);
        if (opt.outcome) s.seg.outcome = opt.outcome;
        // 相棒のミラの告解: 信頼が厚ければすべてを、薄ければ半分だけ話す
        if (ev.id === "mo_confession" && allyActive(s) && s.companion!.id === "mira") {
          if (s.companion!.trust >= TRUST_HIGH) s.seg.outcome = "cooperate";
          else if (s.companion!.trust < TRUST_LOW) s.seg.outcome = "half";
        }
        if (opt.omen) gainOmen(s, opt.omen, changes);
        if (opt.betray) {
          const rng = { seed: s.rng };
          if (opt.betray > 0 && !s.seg.betrayIntent && chance(rng, opt.betray)) s.seg.betrayIntent = true;
          if (opt.betray < 0 && s.seg.betrayIntent && chance(rng, -opt.betray)) s.seg.betrayIntent = false;
          s.rng = rng.seed;
        }
        if (ev.id === "bv_fever" && opt.outcome === "success") feverCost(s, changes);
        // 逃がした密偵の手紙でザイドはもう揺れている: 断っても護衛の魔術師は出てこない
        const noFight = ev.id === "rm_zaid" && !!s.flags.spy_freed;
        if (opt.fight && !noFight && ev.combat && s.seg.combat?.status === "none") {
          s.seg.combat.status = "pending";
          beginCombat(s, ev.combat.enemy, eventCombatOpts(s), c.text);
          return "";
        }
        return storyStep(s, c.text, ai, changes);
      }
    }
  }
  if (s.seg.kind === "opening" && s.seg.step === 1 && s.seg.total < 3) {
    // どの選択の後も追っ手が襲ってくる (チュートリアル戦闘。ミラは北の塔の看守)
    const foe = s.characterId === "mira" ? "tower_guard" : "pursuer";
    s.seg.combat = { enemy: foe, status: "pending" };
    beginCombat(s, foe, { fixedHp: 15 }, c.text);
    return "";
  }
  if (c.startsCombat && s.seg.combat && s.seg.combat.status === "none") {
    s.seg.combat.status = "pending";
    beginCombat(s, s.seg.combat.enemy, undefined, c.text);
    return "";
  }
  return storyStep(s, c.text, ai, changes);
}

async function onContinue(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const p = s.pending;
  s.pending = null;
  switch (p) {
    case "combat": {
      const sc = s.seg.combat;
      if (!sc) throw new ActionError("bad_action");
      sc.status = "pending";
      beginCombat(s, sc.enemy, s.seg.kind === "event" ? eventCombatOpts(s) : s.seg.kind === "opening" ? { fixedHp: 15 } : finaleCombatOpts(s, sc.enemy));
      return "";
    }
    case "story":
      return storyStep(s, null, ai, changes);
    case "advance":
      return advance(s, ai, changes);
    case "ending":
      await finishGame(s, s.endReason ?? "down", ai);
      return "";
    default:
      throw new ActionError("bad_action");
  }
}

function beginCombat(s: GameState, enemyId: string, opts?: CombatOpts, choice?: string | null) {
  const c = startCombat(s, enemyId, opts);
  c.intro = combatIntro(s, enemyId, choice);
  s.choices = [];
  s.pending = null;
}

export function finaleCombatOpts(s: GameState, enemyId: string): CombatOpts {
  const f = s.flags;
  if (enemyId === "gate_guard") {
    // 城門の再会: 恩なら衛兵が減る・先制、恨みなら衛兵が増える。事件の後を引くフラグも足す
    const after = gateAftermath(f);
    const r = reunionAt(s, "gate");
    const base: CombatOpts = (() => {
      if (!r) return {};
      const help = r.kind === "helped";
      if (r.id === "gren") return help ? { foeSkip: 1 } : { hpAdd: 15 };
      if (r.id === "lize") return help ? {} : { hpAdd: 15 };
      if (r.id === "elna") return help ? { hpAdd: -20 } : { hpAdd: 10 };
      return help ? { hpAdd: -20 } : {};
    })();
    return after ? { ...base, hpAdd: (base.hpAdd ?? 0) + after } : base;
  }
  if (enemyId === "shade_hound") {
    // 解き放った狼の遠吠え、坑道に残した印があれば先手を取れる
    const first = f.wolf_freed || f.drain_marks || f.bram_bell; // 砦の鐘を鳴らしていれば、猟犬が一瞬すくむ
    return reunionAt(s, "drain")?.kind === "wronged" ? { foeFirst: !first } : first ? { foeSkip: 1 } : {};
  }
  if (enemyId === "ash_knight") {
    // 鎖の馬車から解き放った騎士たち・マグダの騎士たちが加勢する (それぞれ体力 ×0.9、両方で ×0.8)
    const help = f.knights_freed && f.magda_join ? 0.8 : f.knights_freed || f.magda_join ? 0.9 : 1;
    if (s.seg.kind !== "tower") return help < 1 ? { hpMult: help } : {};
    // 鍵があれば裏口から先制、騎士は手負い (体力 60/80)。塔の構造を知っていれば先制だけ
    const o: CombatOpts = f.tower_key || f.baren_ally ? { foeSkip: 1, hpMult: KNIGHT_KEY_HP / enemyDef(enemyId).hp } : f.tower_layout || f.guard_family || f.tower_pass ? { foeSkip: 1 } : {};
    if (help < 1) o.hpMult = (o.hpMult ?? 1) * help;
    // 看守の一家が無事なら看守が扉を開ける (先制)。監督の名・塔に残した塩と鐘は防御 -1 ずつ
    if (f.guard_family) o.foeSkip = 1;
    const dm = (f.overseer_name ? -1 : 0) + (f.tower_salt ? -1 : 0);
    if (dm) o.defMod = dm;
    const r = reunionAt(s, "tower");
    if (r?.id === "oscar") return r.kind === "helped" ? { ...o, hpAdd: -10 } : { ...o, foeSkip: 0, foeFirst: true };
    if (r?.id === "anselm") return { ...o, foeSkip: 1 };
    return o;
  }
  if (enemyId === "azrem" || enemyId === "azrem_bound") return f.crystal_delivered ? { hpAdd: CRYSTAL_HP } : {};
  if (enemyId === "volg_demon")
    return {
      // 義賊・騎士の加勢 (裏切り者が残っていれば半分)、オーウェンを救えば騎士がさらに強い
      hpMult:
        (f.rebels_join ? (f.rebels_half && !f.rou_false_date ? 0.925 : 0.85) : 1) *
        // 鎖の馬車から解いた騎士とマグダの騎士がそろえば、騎士たちの誓いと同じ
        (f.knights_join || (f.knights_freed && f.magda_join) ? 0.9 : f.knights_half || f.knights_freed || f.magda_join ? 0.95 : 1) *
        (f.owen_located ? 0.95 : 1) *
        // 契約を分けた黒手の幹部が倒れるたびに、ヴォルグの力が削れる
        (1 - VOLG_PER_BLACKHAND * MIDBOSSES.filter((m) => f[`down_${m.enemy.id}`]).length),
      hpAdd: f.crystal_delivered ? CRYSTAL_HP : 0, // 黒魔石が届いている
      // 兆しを集めて弱点を知っている (-2)、玉座の間の再会で助けがある (-1)
      defMod: ((s.omens ?? 0) >= OMENS_WEAKNESS ? -2 : 0) + (reunionAt(s, "throne")?.kind === "helped" && ["elsa", "rou"].includes(reunionAt(s, "throne")!.id) ? -1 : 0),
      foeSkip: f.volg_note || f.volg_letter ? 1 : 0, // 娘の紙片・墓に置いた手紙を突きつけられたヴォルグが一瞬ためらう
      bell: !!f.silver_bell,
    };
  return {};
}

/** 隠しボス (封印が解けたアズレム) に挑めるか */
export function azremEligible(s: GameState): boolean {
  const f = s.flags;
  // 熊の巣穴の裂け目を下りていれば、兆しが1つ少なくてよい
  return (s.omens ?? 0) >= OMENS_SEAL - (f.bear_descent ? 1 : 0) && !!f.seal_lore && s.alignment > -60 && !f.black_pact;
}

/** 戦闘が終わった後 (「次へ」を押したとき) の処理 */
function afterCombat(s: GameState, changes: ChangeView[]) {
  const c = s.combat!;
  const result = c.result!;
  s.lastCombat = { enemy: c.enemy, result, rounds: c.round, revived: s.revived };
  s.combat = null;
  s.phase = "story";
  s.choices = [];
  const sc = s.seg.combat;
  if (sc) sc.status = result === "win" ? "won" : result === "flee" ? "fled" : "lost";
  // 倒れた相棒は、戦いのあと体力 10 で目を覚ます
  if (c.allyDown && s.companion) {
    s.companion.hp = Math.max(s.companion.hp, ALLY_WAKE_HP);
    changes.push({ label: TXT[s.lang].allyWake(allyName(s)), reason: "", tone: "info" });
  }

  // 隠しボスは負けても倒れても結末は変わらない (アズレムは北へ逃げ、灰の冬が始まる)
  if (c.enemy === "azrem" || c.enemy === "azrem_bound") {
    // 王が生きていれば封印し直す、王が息絶えていれば完全に目覚めた灰の王を滅ぼす
    if (result === "win") Object.assign(s.flags, c.enemy === "azrem_bound" ? { azrem_win: true, seal_restored: true } : { azrem_slain: true });
    else s.flags.azrem_fled = true;
    s.hp = Math.max(1, s.hp);
    s.endReason = "boss_win";
    s.pending = "ending";
    return;
  }
  if (result === "lose" && !c.duel) {
    s.endReason = "down";
    s.pending = "ending";
    return;
  }
  switch (s.seg.kind) {
    case "entry":
      if (result === "win" || s.finale.route === "drain") {
        s.seg = seg("inside", "inside", "castle_gate", 1);
        s.pending = "story";
      } else {
        s.endReason = "entry_fail";
        s.pending = "ending";
      }
      return;
    case "tower":
      if (result === "win") {
        s.flags.king_rescued = true;
        s.flags.knight_down = true;
        const before = s.hp;
        s.hp = Math.min(derived(s).maxHp, s.hp + TOWER_HEAL);
        changes.push({ label: CHANGE_TEXT[s.lang].flag(FLAG_NAMES.king_rescued[s.lang]), reason: "", tone: "up" });
        if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: FLAG_NAMES.king_rescued[s.lang], tone: "up" });
      }
      s.finale.tower = "fight";
      s.seg = throneSeg(s);
      s.pending = "story";
      return;
    case "throne":
      if (result !== "win") {
        s.endReason = "boss_flee";
        s.pending = "ending";
        return;
      }
      if (c.enemy === "ash_knight") {
        s.flags.knight_down = true;
        s.seg = throneSeg(s);
      } else {
        s.flags.boss_win = true;
        if (!azremEligible(s)) {
          s.endReason = "boss_win";
          s.pending = "ending";
          return;
        }
        s.seg = seg("throne", "seal", "throne_hall", 1);
      }
      s.pending = "story";
      return;
  }
  s.pending = "story";
}

// ---------------------------------------------------------------------------
// 性向
// ---------------------------------------------------------------------------

function changeAlignment(s: GameState, delta: number, _reason: string, _changes: ChangeView[]) {
  const before = s.alignment;
  s.alignment = clamp(before + delta, -100, 100);
  const d = s.alignment - before;
  if (!d) return;
  // 性向の数値は画面に出さない (変化の一覧にも載せない)
  for (const t of THRESHOLDS) {
    const crossed = t > 0 ? s.alignment >= t : s.alignment <= t;
    if (crossed && !s.alignPassed.includes(t)) {
      s.alignPassed.push(t);
      const ev = ALIGN_EVENTS.find((e) => e.threshold === t);
      if (ev) s.pendingAlign.push(ev.id);
    }
  }
}

// ---------------------------------------------------------------------------
// 地図と事件の抽選
// ---------------------------------------------------------------------------

function condOk(s: GameState, c: Cond | undefined): boolean {
  if (!c) return true;
  if (c.flags?.some((f) => !s.flags[f])) return false;
  if (c.notFlags?.some((f) => s.flags[f])) return false;
  if (c.dayMin !== undefined && s.day < c.dayMin) return false;
  return true;
}

export function drawEvent(s: GameState, mapId: string, rng: Rng): EventDef {
  // 相棒のミラが去ったあとは、ミラの告解は起きない
  const noMira = s.characterId === "rian" && !!s.companion?.left;
  // 盗賊に依頼主を吐かせていれば、5段階 (王都の近く) では待ち伏せがない
  const noAmbush = mapDef(mapId).tier === 5 && !!s.flags.thieves_named;
  // 国境の砦で偽の手配書を流していれば、次の段階では待ち伏せが半分
  const decoy = mapDef(mapId).tier === 2 && !!s.flags.false_poster;
  const all = EVENTS.filter((e) => e.map === mapId && !s.seenEvents.includes(e.id) && condOk(s, e.requires) && !(noMira && e.id === "mo_confession"));
  const cands = noAmbush && all.some((e) => e.kind !== "ambush") ? all.filter((e) => e.kind !== "ambush") : all;
  // 黒手に居場所が漏れていると、次のマップで襲われやすい (一度だけ)
  const alert = !!s.flags.blackhand_alert;
  if (alert) s.flags.blackhand_alert = false;
  const picked = weighted(
    rng,
    cands.map((e) => ({
      item: e,
      weight: e.weight * (e.weightMods ?? []).reduce((m, w) => (condOk(s, w.if) ? m * w.mult : m), 1) * (alert && e.kind === "ambush" ? 2 : 1) * (decoy && e.kind === "ambush" ? 0.5 : 1),
    })),
  );
  return picked ?? QUIET_DAY;
}

/** 行き先はプレイヤーが選ばない。今の段階の3つのマップから運命 (乱数) で決まる */
export function pickMap(s: GameState, rng: { seed: number }): string {
  const cands = MAPS.filter((m) => m.tier === s.tier && !s.visited.includes(m.id));
  return pick(rng, cands).id;
}

async function travel(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  // マップを移るあいだに、前に会った人物へ噂が届く
  const last = s.history.at(-1);
  if (last) {
    const ev = eventDef(last.event);
    spreadRumors(s, last.map, ev.title[s.lang], (last.outcome ? ev.outcomes[last.outcome]?.label : undefined)?.[s.lang] ?? null);
  }
  const rng = { seed: s.rng };
  const mapId = pickMap(s, rng);
  s.rng = rng.seed;
  return arrive(s, mapId, ai, changes);
}

async function arrive(s: GameState, mapId: string, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const rng = { seed: s.rng };
  s.arrived = true;
  const prevDay = s.day;
  s.day = mapDef(mapId).day;
  s.visited.push(mapId);
  s.improvGold = 0;
  s.phase = "story";
  const before = s.mind;
  s.mind = Math.min(100, s.mind + 15);
  if (s.mind > before) changes.push({ label: `${STAT_NAMES[s.lang].mind} +${s.mind - before}`, reason: TXT[s.lang].mindRest, tone: "up" });
  allyRest(s, ALLY_REST.hp, ALLY_REST.mind);
  // 森で煙を読んでいれば、4段階で「地中の道」にすぐ気づく (水路の地図)
  if (mapDef(mapId).tier === 4 && s.flags.smoke_read && !s.flags.drain_route) {
    s.flags.drain_route = true;
    changes.push({ label: CHANGE_TEXT[s.lang].flag(FLAG_NAMES.drain_route?.[s.lang] ?? "drain_route"), reason: mapDef(mapId).name[s.lang], tone: "info" });
  }
  changes.push({ label: s.day !== prevDay ? CHANGE_TEXT[s.lang].newDay(s.day) : mapDef(mapId).name[s.lang], reason: s.day !== prevDay ? mapDef(mapId).name[s.lang] : "", tone: "info" });

  const ev = drawEvent(s, mapId, rng);
  s.seenEvents.push(ev.id);
  s.rng = rng.seed;
  const evSeg = makeEventSeg(s, ev, mapId);
  if (s.pendingAlign.length) {
    const al = s.pendingAlign.shift()!;
    s.seg = seg("align", al, mapId, 2);
    s.seg.queuedEvent = ev.id;
    s.queuedSeg = evSeg;
  } else {
    s.seg = evSeg;
  }
  return storyStep(s, null, ai, changes);
}

/** 相棒も休む (画面には相棒の体力として出る) */
function allyRest(s: GameState, hp: number, mind: number) {
  if (!allyActive(s)) return;
  const c = s.companion!;
  c.hp = Math.min(allyStats(s).maxHp, c.hp + hp);
  c.mind = Math.min(100, c.mind + mind);
}

function makeEventSeg(s: GameState, ev: EventDef, mapId: string): Segment {
  const rng = { seed: s.rng };
  const sg = seg("event", ev.id, mapId, V2[ev.id] ? 5 : 2);
  if (ev.combat) sg.combat = { enemy: ev.combat.enemy, status: "none" };
  for (const id of ev.npcs) {
    if (!s.npcs[id]) s.npcs[id] = { affinity: initialAffinity(s, id), met: true, relation: null };
  }
  if (ev.npc) sg.betrayIntent = chance(rng, betrayChance(s, ev.npc) * 100);
  if (V2[ev.id]) sg.cameo = rollCameo(ev.id, rng);
  s.rng = rng.seed;
  return sg;
}

// ---------------------------------------------------------------------------
// 区間の終わり → 次へ
// ---------------------------------------------------------------------------

async function advance(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const rng = { seed: s.rng };
  const k = s.seg.kind;
  let out = "";
  if (k === "opening") {
    s.tier = 1;
    s.rng = rng.seed;
    return travel(s, ai, changes);
  } else if (k === "align") {
    // 続けて次の性向イベント、なければ予約していたマップの事件
    const evSeg = s.queuedSeg!;
    if (s.pendingAlign.length) {
      const al = s.pendingAlign.shift()!;
      s.seg = seg("align", al, evSeg.map, 2);
      s.seg.queuedEvent = evSeg.id;
    } else {
      s.seg = evSeg;
      s.queuedSeg = null;
    }
    if (s.shop) s.phase = "shop";
    else out = await storyStep(s, null, ai, changes);
  } else if (k === "event" && beforeMeeting(s)) {
    // 1段階のマップの終わり: 相棒との出会い (区間を1つ足す。商人はその後)
    s.seg = seg("meeting", "meeting", s.seg.map, 2);
    s.rng = rng.seed;
    return storyStep(s, null, ai, changes);
  } else if ((k === "event" || k === "meeting") && s.tier <= LAST_STAGE) {
    // 段階の終わり: 3人の候補から1人の中ボスが立ちはだかる (商人はその後)
    const boss = pick(rng, MIDBOSSES.filter((m) => m.tier === s.tier));
    s.seg = seg("midboss", boss.enemy.id, s.seg.map, 2);
    // 중간 보스는 2·4·5단계에만 선다. 1·3단계는 싸움 없이 밤을 맞는다 (싸움이 너무 잦다는 플레이테스트 결과)
    if (!MIDBOSS_TIERS.includes(s.tier)) {
      s.seg.quiet = true;
      s.seg.step = 1;
    }
    s.rng = rng.seed;
    return storyStep(s, null, ai, changes);
  } else if (k === "midboss") {
    if (s.tier < LAST_STAGE) {
      // ロッコが来るかは結末の場面で決めてある (その場面で匂わせるため)
      const shop = s.merchantNext ?? rollMerchant(s, rng);
      s.merchantNext = undefined;
      if (shop) s.shop = makeShop(s, rng, "map");
      s.tier = (s.tier + 1) as GameState["tier"];
      s.rng = rng.seed;
      if (s.shop) s.phase = "shop";
      else return travel(s, ai, changes);
    } else {
      s.tier = CAPITAL_TIER;
      s.day = 5;
      const inter = seg("interlude", "interlude", null, 1);
      if (s.pendingAlign.length) {
        // 마지막 사건에서 넘은 선악의 문턱도 놓치지 않는다 (예전에는 다음 지도에 도착할 때만 일어나서 왕도 앞에서는 사라졌다)
        const al = s.pendingAlign.shift()!;
        s.seg = seg("align", al, s.seg.map, 2);
        s.seg.queuedEvent = "interlude";
        s.queuedSeg = inter;
      } else s.seg = inter;
      s.rng = rng.seed;
      return storyStep(s, null, ai, changes);
    }
  } else if (k === "interlude") {
    // 王都の前では必ずロッコが待っている (最後の準備。プレイテストで調整)
    if (PRE_CAPITAL_MERCHANT) {
      s.shop = makeShop(s, rng, "finale");
      s.phase = "shop";
    } else {
      s.rng = rng.seed;
      enterFinale(s);
      return storyStep(s, null, ai, changes);
    }
  } else if (k === "tower") {
    s.seg = throneSeg(s);
    s.rng = rng.seed;
    return storyStep(s, null, ai, changes);
  }
  s.rng = rng.seed;
  return out;
}

function enterFinale(s: GameState) {
  s.day = 6;
  s.tier = CAPITAL_TIER;
  s.seg = seg("entry", "entry", "castle_gate", 1);
}

// ---------------------------------------------------------------------------
// 事件の結果 (コードが決める)
// ---------------------------------------------------------------------------

/** 熱病の子: ミラは光の魔法、薬があれば薬、なければ夜通しの看病 */
function feverCost(s: GameState, changes: ChangeView[]) {
  const N = STAT_NAMES[s.lang];
  const potion = s.bag.find((x) => x === "potion" || x === "hi_potion");
  if (s.characterId !== "mira" && potion) {
    s.bag.splice(s.bag.indexOf(potion), 1);
    changes.push({ label: CHANGE_TEXT[s.lang].used(item(potion).name[s.lang]), reason: "", tone: "info" });
  } else {
    s.mind = Math.max(1, s.mind - 10);
    changes.push({ label: `${N.mind} -10`, reason: "", tone: "down" });
  }
}

function decideOutcome(s: GameState, ev: EventDef): OutcomeId {
  const sc = s.seg.combat?.status;
  const chosen = s.seg.bPick !== undefined ? bChoice(ev.id, s.seg.bPick)?.outcome : undefined;
  if (chosen) {
    // 戦って負けた・逃げた依頼は失敗。協力を選んでも、裏切るつもりの人物は裏切る
    if (ev.kind === "request" && (sc === "fled" || sc === "lost")) return "fail";
    if (chosen === "cooperate" && ev.npc && s.seg.betrayIntent && (s.npcs[ev.npc]?.affinity ?? 0) < 30) return "betray";
    if (chosen === "success" && s.seg.wanted && ev.outcomes.fail) {
      // お尋ね者のミラが検問所で正面から動いた: 成功判定 -10%
      const rng = { seed: s.rng };
      const caught = chance(rng, WANTED_RISK);
      s.rng = rng.seed;
      if (caught) return "fail";
    }
    return chosen;
  }
  switch (ev.kind) {
    case "request":
      return sc === "fled" || sc === "lost" ? "fail" : "success";
    case "ambush":
      return sc === "won" ? "win" : "flee";
    case "discovery":
      return "found";
    case "quiet":
    case "alignment":
      return "done";
    case "character": {
      if (s.seg.outcome) return s.seg.outcome;
      if (ev.id === "fo_outlaws" && sc && sc !== "none") return sc === "won" ? "cooperate" : "refuse";
      const npc = ev.npc!;
      const aff = s.npcs[npc]?.affinity ?? 0;
      if (s.seg.betrayIntent && aff < 30) return "betray";
      if (aff < -30) return "refuse";
      if (character(npc).temperament === "kind" && s.alignment <= -60) return "refuse";
      return "cooperate";
    }
  }
}

function applyEffects(s: GameState, ev: EventDef, eff: Effect, reason: string, changes: ChangeView[], scaleGold: boolean) {
  const T = CHANGE_TEXT[s.lang];
  const N = STAT_NAMES[s.lang];
  const rng = { seed: s.rng };
  for (const f of eff.flags ?? []) {
    if (!s.flags[f]) changes.push({ label: T.flag(FLAG_NAMES[f]?.[s.lang] ?? f), reason, tone: "info" });
    s.flags[f] = true;
  }
  if (eff.halveGold) {
    const lost = Math.floor(s.gold / 2);
    s.gold -= lost;
    if (lost) changes.push({ label: `${N.gold} -${lost}`, reason, tone: "down" });
  }
  if (eff.gold) {
    const g = eff.gold > 0 && scaleGold ? Math.round(eff.gold * TIERS[s.tier].gold) : eff.gold;
    const before = s.gold;
    s.gold = Math.max(0, s.gold + g);
    const d = s.gold - before;
    if (d) changes.push({ label: `${N.gold} ${d > 0 ? "+" : ""}${d}`, reason, tone: d > 0 ? "up" : "down" });
  }
  let hp = eff.hp ?? 0;
  let mind = eff.mind ?? 0;
  if (ev.kind === "discovery" && s.buffs.torch) {
    hp = Math.round(hp / 2);
    mind = Math.round(mind / 2);
    s.buffs.torch = false;
  }
  // 策 (選択 A) で慎重に動いた発見事件は、けがが半分
  if (ev.kind === "discovery" && s.seg.approach === "wile" && hp < 0) hp = Math.round(hp / 2);
  if (eff.omen) gainOmen(s, eff.omen, changes);
  if (hp) {
    const before = s.hp;
    s.hp = clamp(s.hp + hp, 0, derived(s).maxHp);
    if (s.hp !== before) changes.push({ label: `${N.hp} ${s.hp - before > 0 ? "+" : ""}${s.hp - before}`, reason, tone: s.hp > before ? "up" : "down" });
  }
  if (mind) {
    const before = s.mind;
    s.mind = clamp(s.mind + (mind < 0 ? -mindLoss(s, -mind) : mind), 0, 100);
    if (s.mind !== before) changes.push({ label: `${N.mind} ${s.mind - before > 0 ? "+" : ""}${s.mind - before}`, reason, tone: s.mind > before ? "up" : "down" });
  }
  if (eff.mindFull && s.mind < 100) {
    changes.push({ label: `${N.mind} +${100 - s.mind}`, reason, tone: "up" });
    s.mind = 100;
  }
  if (eff.alignment) changeAlignment(s, eff.alignment, reason, changes);
  const bump = (id: string, d: number) => {
    const rel = s.npcs[id];
    if (!rel) return;
    const amt = d > 0 ? Math.round(d * affinityGainMult(s)) : d;
    rel.affinity = clamp(rel.affinity + amt, -100, 100);
    changes.push({ label: T.trust(character(id).name[s.lang], `${amt > 0 ? "+" : ""}${amt}`), reason, tone: amt > 0 ? "up" : "down" });
  };
  if (eff.affinity && ev.npc) bump(ev.npc, eff.affinity);
  for (const [id, d] of Object.entries(eff.npcAffinity ?? {})) {
    if (!s.npcs[id]) s.npcs[id] = { affinity: initialAffinity(s, id), met: false, relation: null };
    bump(id, d);
  }
  if (eff.affinityAll) for (const id of Object.keys(s.npcs)) bump(id, eff.affinityAll);
  if (eff.kindAffinity) for (const id of Object.keys(s.npcs)) if (character(id).temperament === "kind") bump(id, eff.kindAffinity);
  const items = [...(eff.items ?? [])];
  if (eff.randomEpicAccessory) {
    items.push(pick(rng, ITEMS.filter((x) => x.slot === "accessory" && x.rarity === "epic")).id);
  }
  for (const id of items) {
    const name = item(id).name[s.lang];
    if (giveItem(s, id) === "ok") changes.push({ label: T.got(name), reason, tone: "up" });
    else changes.push({ label: TXT[s.lang].bagFull(name), reason, tone: "down" });
  }
  if (eff.darkShop) s.shop = makeDarkShop(s, rng, "event");
  s.rng = rng.seed;
}

function concludeEvent(s: GameState, ev: EventDef, outcome: OutcomeId, changes: ChangeView[]) {
  const o = ev.outcomes[outcome];
  s.seg.outcome = outcome;
  if (!o) return;
  if (ev.npc && s.npcs[ev.npc] && (outcome === "cooperate" || outcome === "refuse" || outcome === "betray")) {
    s.npcs[ev.npc].relation = outcome === "betray" ? "betrayed" : outcome;
  }
  // 選択 B の上乗せ・置き換えは、失敗・逃走・裏切りのときは使わない
  const opt = s.seg.bPick !== undefined ? bChoice(ev.id, s.seg.bPick) : undefined;
  const good = !["fail", "flee", "betray"].includes(outcome);
  applyEffects(s, ev, good && opt?.replace ? opt.replace : o.effects, o.label[s.lang], changes, ev.kind !== "alignment");
  if (good && opt?.extra) applyEffects(s, ev, opt.extra, o.label[s.lang], changes, true);
  if (o.onWin && s.seg.combat?.status === "won") applyEffects(s, ev, o.onWin, o.label[s.lang], changes, true);
  // マップの事件を終えるたびに兆しが1つ
  if (V2[ev.id]) gainOmen(s, 1, changes);
  recordBonds(s, ev, outcome, !!s.seg.threat, s.seg.combat?.status === "won");
  // 記憶カード: この事件の人物 (正史の人物・事件の人物) と相棒が、結果を覚える
  if (ev.kind !== "alignment") {
    const ja = s.lang === "ja";
    const t = ev.title[s.lang];
    const lbl = o.label[s.lang] + (s.seg.threat ? (ja ? "（脅されて従った）" : "(협박을 받아 따랐다)") : "");
    for (const id of [...ev.npcs, ...castOf(ev.id).map((c) => c.id)]) remember(s, id, ja ? `${heroName(s)}と「${t}」: ${lbl}` : `${heroName(s)}와 「${t}」: ${lbl}`);
    if (allyActive(s)) remember(s, s.companion!.id, ja ? `いっしょに「${t}」: ${lbl}` : `함께 「${t}」: ${lbl}`);
  }
  if (ev.kind !== "alignment") s.history.push({ day: s.day, map: s.seg.map ?? "", event: ev.id, outcome });
}

/** 悪魔の兆し (真相の星は兆し2つで1つ) */
function gainOmen(s: GameState, n: number, _changes: ChangeView[]) {
  // 真相の段階は画面に出さない (兆しの数だけ数える)
  s.omens = (s.omens ?? 0) + n;
}

/** 選択 A: 正面 / 探る / 策・説得 */
async function onApproach(s: GameState, i: number, text: string, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const sg = s.seg;
  const ev = eventDef(sg.id);
  const v = V2[ev.id];
  sg.approach = (["front", "probe", "wile"] as const)[i];
  if (sg.approach === "probe") gainOmen(s, 1, changes);
  if (sg.approach === "wile") {
    if (v?.wile) applyEffects(s, ev, v.wile, text, changes, true);
    // 策で動くと、その人物が割を食う (深掘り v3: 好感度 -5)
    if (ev.npc && s.npcs[ev.npc]) s.npcs[ev.npc].affinity = clamp(s.npcs[ev.npc].affinity + WILE_AFFINITY, -100, 100);
    if (sg.betrayIntent) {
      const rng = { seed: s.rng };
      if (chance(rng, 20)) sg.betrayIntent = false;
      s.rng = rng.seed;
    }
  }
  // 正面から行くと、その場で戦いになる
  if (sg.approach === "front" && ev.combat?.start === "choice" && sg.combat?.status === "none") {
    sg.combat.status = "pending";
    beginCombat(s, ev.combat.enemy, eventCombatOpts(s), text);
    return "";
  }
  return storyStep(s, text, ai, changes);
}

/** 事件の戦闘: 策で回り込んだなら先制 (敵は1ラウンド動かない) */
export const WILE_FIRST_STRIKE_UNTIL = 2;
/** 策で動いたとき、その事件の人物の好感度 */
export const WILE_AFFINITY = -5;
/** お尋ね者のミラが検問所で正面から動いたとき、見破られる確率 (%) */
export const WANTED_RISK = 10;
function eventCombatOpts(s: GameState): CombatOpts {
  // 策で回り込んだ先制は序盤 (1〜2段階) だけ。後半の敵は油断しない
  return s.seg.approach === "wile" && s.tier <= WILE_FIRST_STRIKE_UNTIL ? { foeSkip: 1 } : {};
}

/** 玉座の間: 兆しが十分なら、封印石へ降りる選択が先に出る */
function throneSeg(s: GameState): Segment {
  // 灰の騎士が残っていれば、ヴォルグの前に立ちはだかる
  return seg("throne", s.flags.knight_down ? "volg" : "knight", "throne_hall", 1);
}

// ---------------------------------------------------------------------------
// 物語の1場面 (AI を1回呼ぶ)
// ---------------------------------------------------------------------------

function npcBrief(s: GameState, ids: string[], betrayer: string | null) {
  return ids.map((id) => {
    const c = character(id);
    return {
      id,
      name: c.name[s.lang],
      role: c.role[s.lang],
      speech: c.speech[s.lang],
      personality: c.personality[s.lang],
      affinity: s.npcs[id]?.affinity ?? 0,
      betrayHint: id === betrayer,
      memory: memoryBrief(s, id),
      examples: speechExamples(id, s.lang),
    };
  });
}

/** 修道院の告解: ミラがなぜ塔の造りを知りたいのかを見せる */
function confessionBeats(s: GameState, b: SceneBrief) {
  const T = TXT[s.lang];
  // 相棒のミラは、信頼が厚ければここですべてを話す
  const trusted = allyActive(s) && s.companion!.id === "mira" && s.companion!.trust >= TRUST_HIGH;
  const secret = s.characterId === "rian" && !s.flags.mira_tells_truth && !trusted;
  if (secret) {
    b.beats.push(T.miraHalf);
    b.extra.push(T.miraHalfRule);
  } else b.beats.push(T.miraClear);
}

function blankBrief(s: GameState, title: L | string, premise: L | string, goal: L | string, place: string): SceneBrief {
  const t = (x: L | string) => (typeof x === "string" ? x : x[s.lang]);
  return {
    segKind: s.seg.kind,
    eventId: null,
    eventKind: null,
    title: t(title),
    premise: t(premise),
    goal: t(goal),
    place,
    step: s.seg.step,
    total: s.seg.total,
    isConclusion: false,
    outcomeLabel: null,
    outcome: null,
    needsCombatChoice: false,
    combatNext: null,
    fixedChoices: null,
    fixedIds: null,
    npcs: [],
    enemy: null,
    lastCombat: s.lastCombat
      ? { enemy: enemyDef(s.lastCombat.enemy).name[s.lang], result: s.lastCombat.result, rounds: s.lastCombat.rounds, revived: s.lastCombat.revived }
      : null,
    choiceText: null,
    extra: [],
    beats: [],
    tags: [],
  };
}

function placeName(s: GameState, id: string | null): string {
  if (!id) return "";
  const m = MAPS.find((x) => x.id === id);
  if (m) return m.name[s.lang];
  return CAPITAL_PLACES.find((p) => p.id === id)?.name[s.lang] ?? id;
}

/** 名前を含む文を外す (合流前の視点の描写) */
function dropName(text: string, name: string): string {
  const parts = text.split(/(?<=[。．.!?！？])\s*/);
  const kept = parts.filter((x) => !x.includes(name));
  return kept.length ? kept.join(s_sep(text)) : text;
}
const s_sep = (t: string) => (/[가-힣]/.test(t) ? " " : "");

/** 段階の終わり (中ボスのあと) の場面は野営の夜。信頼が尽きていれば相棒が去る、そうでなければ野営の選択肢を出す */
function campBrief(s: GameState, b: SceneBrief, changes: ChangeView[]) {
  if (!allyActive(s) || s.seg.camped) return;
  const c = s.companion!;
  if (c.trust <= 0) {
    b.extra.push(leaveExtra(s));
    b.tags.push("leave");
    changes.push({ label: TXT[s.lang].allyLeft(allyName(s)), reason: "", tone: "down" });
    c.left = true;
    s.seg.camped = true;
    return;
  }
  b.extra.push(campExtra(s));
  b.tags.push("camp");
  const confess = campConfession(s);
  if (confess) {
    b.beats.push(confess);
    b.tags.push("confess");
    changes.push({ label: CHANGE_TEXT[s.lang].flag(FLAG_NAMES.mira_tells_truth[s.lang]), reason: allyName(s), tone: "up" });
  }
  b.fixedChoices = CAMP_CHOICES(s.lang);
  b.fixedIds = ["camp_talk", "camp_watch"];
}

/** この場面でコードが決めること (結果・戦闘・固定の選択肢) をまとめる。結果の効果もここで反映する */
export function buildBrief(s: GameState, choiceText: string | null, changes: ChangeView[]): SceneBrief {
  const T = TXT[s.lang];
  const sg = s.seg;
  const enemyName = (id: string) => enemyDef(id).name[s.lang];
  let b: SceneBrief;

  switch (sg.kind) {
    case "opening": {
      // 二人は別々に始まる: リアンは閉ざされた城門の外、ミラは北の塔の地下
      const mira = s.characterId === "mira";
      b = blankBrief(s, mira ? T.openingMira : T.opening, OPENING[s.characterId], PREMISE, placeName(s, mira ? "north_tower" : "castle_gate"));
      if (s.companion) b.extra.push(aloneExtra(s));
      if (sg.step === 1 && sg.total >= 3) {
        b.extra.push(T.tutorial[s.characterId]);
      } else if (sg.step === 2 && sg.total >= 3) {
        // 選んだ行動の結果 → 見つかって戦いになるまで (次は戦闘)
        const foe = mira ? "tower_guard" : "pursuer";
        sg.combat = { enemy: foe, status: "none" };
        b.enemy = enemyName(foe);
        b.combatNext = enemyName(foe);
        b.extra.push(T.tutorialClash[s.characterId]);
        b.beats.push(T.tutorialFound[s.characterId]);
      } else if (sg.step === 1) {
        // 古いセーブ (2場面の始まり): 選べばすぐ戦闘
        b.enemy = enemyName(mira ? "tower_guard" : "pursuer");
        b.extra.push(T.tutorial[s.characterId]);
      } else {
        b.isConclusion = true;
        b.outcomeLabel = mira ? T.escapedMira : T.escaped;
        b.outcome = "done";
      }
      break;
    }
    case "midboss": {
      // 段階の終わりの中ボス: 1 立ちはだかる → 戦闘 → 2 余韻
      const mb = midBoss(sg.id)!;
      const foe = mb.enemy.name[s.lang];
      b = blankBrief(s, T.midboss(foe), mb.intro, T.midbossGoal(foe), placeName(s, sg.map));
      b.cast = [{ id: mb.enemy.id, name: foe, story: mb.story[s.lang] }];
      if (allyActive(s)) b.npcs = npcBrief(s, [s.companion!.id], null);
      if (sg.step === 1) {
        b.beats.push(mb.intro[s.lang]);
        sg.combat = { enemy: mb.enemy.id, status: "none" };
        b.enemy = foe;
        b.combatNext = foe;
      } else {
        const won = sg.combat?.status === "won";
        if (won) b.beats.push(mb.after[s.lang]);
        b.isConclusion = true;
        b.outcome = sg.quiet ? "done" : won ? "win" : "flee";
        b.outcomeLabel = sg.quiet ? "" : won ? T.midbossWin(foe) : T.midbossFled(foe);
        if (sg.quiet) b.cast = [];
        // 段階の終わりの夜は野営 (中ボスのあと)
        campBrief(s, b, changes);
        if (won && !sg.applied) {
          sg.applied = true;
          // 勝てば一息つける (体力・精神力 +15) うえに、回復薬を1つ拾う
          const before = s.hp;
          s.hp = Math.min(derived(s).maxHp, s.hp + MIDBOSS_HEAL);
          if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: foe, tone: "up" });
          const mBefore = s.mind;
          s.mind = Math.min(100, s.mind + MIDBOSS_HEAL);
          if (s.mind > mBefore) changes.push({ label: `${STAT_NAMES[s.lang].mind} +${s.mind - mBefore}`, reason: foe, tone: "up" });
          if (allyActive(s)) remember(s, s.companion!.id, s.lang === "ja" ? `いっしょに${foe}を退けた` : `함께 ${josa(foe, "을")} 물리쳤다`);
          if (isBlackHandBoss(mb.enemy.id)) {
            s.flags[`down_${mb.enemy.id}`] = true;
            b.extra.push(T.midbossBlackHand);
            b.tags.push("blackhand");
          }
          const reward = s.tier <= 2 ? "potion" : "hi_potion";
          if (s.bag.length < BAG_MAX) {
            s.bag.push(reward);
            changes.push({ label: CHANGE_TEXT[s.lang].got(item(reward).name[s.lang]), reason: foe, tone: "up" });
          }
        }
      }
      break;
    }
    case "meeting": {
      // 1段階のマップの終わり: 追い詰められたミラのところへリアンが割って入り、二人で戦う
      const c = s.companion!;
      b = blankBrief(s, T.meeting, MEETING, T.meetingGoal, placeName(s, sg.map));
      if (!c.joined) {
        const rng = { seed: s.rng };
        rollPath(s, rng);
        s.rng = rng.seed;
        c.joined = true;
        changes.push({ label: T.allyJoin(allyName(s)), reason: "", tone: "info" });
      }
      b.npcs = npcBrief(s, [c.id], null);
      if (sg.step === 1) {
        b.extra.push(T.meetingCoop);
        sg.combat = { enemy: "pursuer", status: "none" };
        b.enemy = enemyName("pursuer");
        b.combatNext = enemyName("pursuer");
      } else {
        b.beats.push(MEETING_AFTER[s.lang]);
        if (c.path) b.extra.push(T.memo(allyName(s), c.path.memo));
        b.isConclusion = true;
        b.outcome = "done";
        b.outcomeLabel = T.meetingDone;
      }
      break;
    }
    case "align": {
      const ev = eventDef(sg.id);
      b = blankBrief(s, ev.title, ev.premise, ev.goal, placeName(s, sg.map));
      b.eventId = ev.id;
      b.eventKind = ev.kind;
      b.npcs = npcBrief(s, ev.npcs, null);
      if (sg.step >= sg.total && !sg.applied) {
        sg.applied = true;
        concludeEvent(s, ev, "done", changes);
        b.isConclusion = true;
        b.outcome = "done";
        b.outcomeLabel = ev.outcomes.done!.label[s.lang];
      }
      break;
    }
    case "event": {
      const ev = eventDef(sg.id);
      b = blankBrief(s, ev.title, ev.premise, ev.goal, placeName(s, sg.map));
      b.eventId = ev.id;
      b.eventKind = ev.kind;
      b.npcs = npcBrief(s, ev.npcs, sg.betrayIntent ? ev.npc ?? null : null);
      b.cast = castOf(ev.id).map((m) => ({ ...castBrief(m, s.lang), memory: memoryBrief(s, m.id) }));
      // 同じ段階の別の事件の人物は、途中の場面 (2〜4) にだけ顔を出せる
      const cm = sg.cameo && sg.step >= 2 && sg.step <= 4 ? castMember(sg.cameo) : null;
      if (cm) {
        b.cameo = castBrief(cm, s.lang);
        if (!sg.cameoSeen) {
          // 顔を出した同じ段階の人物も、主人公たちのことを覚える
          sg.cameoSeen = true;
          remember(s, cm.id, s.lang === "ja" ? `「${ev.title.ja}」の場で、${heroName(s)}たちとすれ違った` : `「${ev.title.ko}」 자리에서 ${heroName(s)} 일행과 마주쳤다`);
        }
      }
      const cmb = ev.combat;
      if (cmb) b.enemy = enemyName(cmb.enemy);
      const status = sg.combat?.status ?? "none";
      const v = V2[ev.id];
      // 이 사건의 싸움에서 이기지 못했으면 (도망·패배) 남은 장면을 건너뛰고 바로 결말로 간다
      if (v && (status === "fled" || status === "lost") && sg.step < sg.total) sg.step = sg.total;
      if (ev.kind === "quiet" && sg.step === 1) b.beats.push(QUIET_SIGNS[Math.min(s.tier, 5)][s.lang]);
      // 合流前 (1段階): 相棒はまだいない。相棒の名が出る描写は外し、その人の視点の描写に替える
      const alone = beforeMeeting(s);
      const pov = (x: string) => (alone ? dropName(x, character(s.companion!.id).name[s.lang]) : x);
      if (alone) {
        b.extra.push(aloneExtra(s));
        if (s.characterId === "mira" && sg.step === 1) b.extra.push(T.wantedPoster);
      }
      const mx = moodExtra(s);
      if (mx) b.extra.push(mx);
      if (s.companion?.left) b.extra.push(goneExtra(s));
      if (v) {
        b.extra.push(T.fiveScenes(sg.step));
        // 選んだ行動と場面を食い違わせない: 選んだ行動をそのまま実行させ、次に出る決まった選択肢を先取りさせない
        const aLabels = v.a.map((x, i) => (storyLabel(s, ev.id, "a", i) ?? (alone && ev.id === "bv_fever" && i === 2 && s.characterId === "rian" ? T.feverRian : soloLabel(s, ev.id, "a", i) ?? x[s.lang])));
        const bLabels = bChoices(s, ev.id).map((x, i) => storyLabel(s, ev.id, "b", i) ?? soloLabel(s, ev.id, "b", i) ?? x.label[s.lang]);
        if (sg.step === 1) b.extra.push(T.nextFixed(aLabels));
        if (sg.step === 3 && sg.approach) {
          const chosen = aLabels[["front", "probe", "wile"].indexOf(sg.approach)];
          if (chosen) b.extra.push(T.enact(chosen, aLabels.filter((x) => x !== chosen)));
          b.extra.push(T.nextFixed(bLabels));
        }
        if (sg.step === 5 && sg.bPick !== undefined) {
          const chosen = bLabels[sg.bPick] ?? bChoice(ev.id, sg.bPick)?.label[s.lang];
          if (chosen) b.extra.push(T.enact(chosen, bLabels.filter((x) => x !== chosen)));
        }
        if (sg.step === 1) b.beats.push(pov(v.hook[s.lang]));
        if (sg.step <= 2) {
          const mh = motiveHide(ev.id, s.lang);
          if (mh) b.extra.push(mh);
        }
        if (sg.step === 2 && ev.id === "mo_confession") confessionBeats(s, b);
        if (sg.step === 3) {
          b.beats.push(pov(v.twist[s.lang]));
          const mt = motiveTwist(s, ev.id);
          if (mt) b.beats.push(mt);
          if (sg.approach === "wile" && ev.npc) b.extra.push(MOTIVE_WILE(s.lang));
          if (alone) {
            const extraPov = s.characterId === "mira" ? T.pov[ev.id] : T.povRian[ev.id];
            if (extraPov) b.beats.push(extraPov);
          }
          if (v.twistEffect && !sg.twisted) applyEffects(s, ev, v.twistEffect, ev.title[s.lang], changes, false);
          sg.twisted = true;
        }
        if (sg.step >= sg.total) b.beats.push(pov(v.after[s.lang]));
        if (sg.approach) b.extra.push(T.approachNote[sg.approach]);
      }

      if (cmb?.start === "start" && sg.step === 1 && status === "none") {
        b.combatNext = enemyName(cmb.enemy);
        break;
      }
      if (v && sg.step === 2 && !sg.approach) {
        // 相棒を前提にした選択肢は、合流前なら替えの文にする
        b.fixedChoices = v.a.map((x, i) => (storyLabel(s, ev.id, "a", i) ?? (alone && ev.id === "bv_fever" && i === 2 && s.characterId === "rian" ? T.feverRian : soloLabel(s, ev.id, "a", i) ?? x[s.lang])));
        b.fixedIds = ["a0", "a1", "a2"];
        const px = preferExtra(s, b.fixedChoices, "a");
        if (px) b.extra.push(px);
        b.prefer = preferLabel(s, b.fixedChoices, "a");
        break;
      }
      // 正面から行かなかったなら、反転の場面の終わりに戦いになる
      if (v && sg.step === 3 && cmb?.start === "choice" && status === "none") {
        b.combatNext = enemyName(cmb.enemy);
        break;
      }
      if (v && sg.step === 4 && sg.bPick === undefined) {
        const bs = bChoices(s, ev.id);
        b.fixedChoices = bs.map((x, i) => storyLabel(s, ev.id, "b", i) ?? soloLabel(s, ev.id, "b", i) ?? x.label[s.lang]);
        b.fixedIds = bs.map((_, i) => `b${i}` as FixedChoice);
        b.fixedMoral = bs.map((_, i) => bMoral(ev.id, i));
        if (bs.some((x) => x.hidden)) {
          b.extra.push(HIDDEN_NOTE(s.lang));
          b.tags.push("hidden");
        }
        const px = preferExtra(s, b.fixedChoices, "b");
        if (px) b.extra.push(px);
        b.prefer = preferLabel(s, b.fixedChoices, "b");
        break;
      }
      if (sg.step >= sg.total) {
        // 事件のあとに商人が来るなら、この場面でそれとなく匂わせる
        if (s.merchantNext === undefined && s.tier < LAST_STAGE) {
          const rng = { seed: s.rng };
          s.merchantNext = rollMerchant(s, rng);
          s.rng = rng.seed;
        }
        if (s.merchantNext) {
          b.extra.push(T.merchantHint);
          b.tags.push("merchant");
        }
        const outcome = sg.applied && sg.outcome ? sg.outcome : decideOutcome(s, ev);
        const betrayFight = outcome === "betray" && cmb?.start === "betrayal" && status === "none";
        if (!sg.applied) {
          concludeEvent(s, ev, outcome, changes);
          sg.applied = true;
        }
        b.outcome = outcome;
        b.outcomeLabel = ev.outcomes[outcome]?.label[s.lang] ?? null;
        if (betrayFight) {
          // 裏切りの場面 → 戦闘 → 余韻の場面 (区間を1つ延ばす)
          sg.total += 1;
          sg.combat = { enemy: cmb!.enemy, status: "none" };
          b.combatNext = enemyName(cmb!.enemy);
        } else {
          b.isConclusion = true;
        }
        break;
      }
      b.needsCombatChoice = !v && cmb?.start === "choice" && status === "none";
      break;
    }
    case "interlude": {
      b = blankBrief(s, T.interlude, T.interludePremise, T.backNear, placeName(s, "castle_gate"));
      const before = s.hp;
      s.hp = Math.min(derived(s).maxHp, s.hp + INTERLUDE_REST);
      allyRest(s, INTERLUDE_REST, INTERLUDE_REST);
      if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: T.backNear, tone: "up" });
      b.isConclusion = true;
      b.outcome = "done";
      b.outcomeLabel = T.backNear;
      // 王都の前にはロッコが必ず来る。この夜の場面で匂わせておく
      if (PRE_CAPITAL_MERCHANT) {
        b.extra.push(T.merchantHint);
        b.tags.push("merchant");
      }
      break;
    }
    case "entry": {
      const f = s.flags;
      const route = f.baren_ally ? "baren" : f.drain_route ? "drain" : f.forged_pass ? (s.mind >= 40 ? "pass" : "pass_fail") : "force";
      s.finale.route = route;
      b = blankBrief(s, T.entry, PREMISE, T.entry, placeName(s, route === "drain" ? "drain" : "castle_gate"));
      b.extra.push(FINALE_ROUTE[s.lang][route]);
      // 再会の席: 地下水路ならドルフ、それ以外は城門
      const slot = route === "drain" ? "drain" : "gate";
      const met = pickReunion(s, slot);
      const rx = reunionExtra(s, slot);
      if (rx) b.extra.push(rx);
      if (met?.id === "rou" && met.kind === "helped") f.rebels_join = true;
      b.npcs = npcBrief(s, [...(route === "baren" || met?.id === "lize" ? ["baren"] : []), ...(met ? [met.id] : [])], null);
      if (route === "pass_fail" || route === "force") {
        sg.combat = { enemy: "gate_guard", status: "none" };
        b.combatNext = enemyName("gate_guard");
      } else if (route === "drain" && !(met?.id === "dolf" && met.kind === "helped") && !drainGuided(f)) {
        // 地下水路には影の猟犬がうろつく (逃げても先へ進める。ドルフの案内があれば避けられる)
        sg.combat = { enemy: "shade_hound", status: "none" };
        b.combatNext = enemyName("shade_hound");
      } else {
        b.fixedChoices = [T.toTower, T.toThrone];
      }
      break;
    }
    case "inside": {
      b = blankBrief(s, T.inside, PREMISE, T.inside, placeName(s, "castle_gate"));
      b.fixedChoices = [T.toTower, T.toThrone];
      break;
    }
    case "tower": {
      const f = s.flags;
      b = blankBrief(s, T.tower, PREMISE, T.toTower, placeName(s, "north_tower"));
      b.npcs = npcBrief(s, ["edric"], null);
      if (f.tower_key || f.baren_ally) s.finale.tower = "key";
      sg.combat = { enemy: "ash_knight", status: "none" };
      b.combatNext = enemyName("ash_knight");
      b.extra.push(T.towerKnight);
      if (f.tower_key || f.baren_ally || f.tower_layout) {
        b.extra.push(T.towerKey);
        b.tags.push("tower_key");
      }
      const met = pickReunion(s, "tower");
      const rx = reunionExtra(s, "tower");
      if (rx) b.extra.push(rx);
      if (met) b.npcs.push(...npcBrief(s, [met.id], null));
      if (met?.id === "martha" && met.kind === "helped" && !sg.applied) {
        sg.applied = true;
        for (let i = 0; i < 2; i++) if (giveItem(s, "salt_pouch") === "ok") changes.push({ label: CHANGE_TEXT[s.lang].got(item("salt_pouch").name[s.lang]), reason: character("martha").name[s.lang], tone: "up" });
      }
      break;
    }
    case "throne": {
      const f = s.flags;
      const ja = s.lang === "ja";
      b = blankBrief(s, T.throne, PREMISE, T.throne, placeName(s, sg.map ?? "throne_hall"));
      if (sg.id === "knight") {
        b.npcs = npcBrief(s, ["volg"], null);
        b.beats.push(T.eclipse);
        b.extra.push(T.knightThrone);
        sg.combat = { enemy: "ash_knight", status: "none" };
        b.combatNext = enemyName("ash_knight");
        break;
      }
      if (sg.id === "volg") {
        const met = pickReunion(s, "throne");
        if (met && !sg.applied) {
          sg.applied = true;
          if (met.kind === "helped" && met.id === "elsa") f.public_doubt = true;
          if (met.kind === "helped" && met.id === "sera") f.heir_witness = true;
          if (met.kind === "helped" && met.id === "zaid") f.spy_confession = true;
        }
        // 侍女名簿のアダが証人として立つ。地下礼拝堂のリネが黒手の名簿を自分の口で読み上げる
        if (f.ada_witness && !f.heir_witness) {
          f.heir_witness = true;
          b.tags.push("ada");
          b.extra.push(ja ? "侍女名簿のアダが人々の前に進み出て、レナとリアンのことを証言する。" : "궁녀 명부의 아다가 사람들 앞에 나서서 레나와 리안에 대해 증언한다.");
        }
        if (f.rine_witness && !f.public_doubt) {
          f.public_doubt = true;
          b.tags.push("rine");
          b.extra.push(ja ? "救貧院育ちのリネが、礼拝堂の祭壇の下にあった黒手の名簿を読み上げる。人々がざわめく。" : "구빈원에서 자란 리네가 예배당 제단 밑에 있던 흑수 명부를 읽어 내려간다. 사람들이 술렁인다.");
        }
        // 写しだけ受け取った出生記録は、セラの証言があってはじめて認められる
        if (f.heir_copy && !f.heir_witness && s.bonds?.sera?.kind === "helped") {
          f.heir_witness = true;
          if (met?.id !== "sera") b.tags.push("sera_letter");
          if (met?.id !== "sera") b.extra.push(ja ? "セラの書いた証言の手紙が届き、洗礼の記録の写しが本物だと裏付けられる。" : "세라가 쓴 증언 편지가 도착해, 세례 기록 사본이 진짜임이 뒷받침된다.");
        }
        b.npcs = npcBrief(s, [...(f.king_rescued ? ["volg", "edric"] : ["volg"]), ...(met ? [met.id] : [])], null);
        const rx = reunionExtra(s, "throne");
        if (rx) b.extra.push(rx);
        if (s.lastCombat?.enemy === "ash_knight" && s.lastCombat.result === "win" && f.king_rescued) {
          b.beats.push(T.towerWin);
          b.tags.push("tower_win");
        }
        b.tags.push(strongEvidence(f) ? "evidence_strong" : f.regent_order || f.spy_confession || f.black_roster || f.treaty_proof ? "evidence_weak" : "evidence_none");
        if (f.king_rescued) b.tags.push("king");
        if ((f.heir_proof || f.heir_witness) && (f.mira_tells_truth || s.characterId === "mira")) b.tags.push("heir");
        if (f.rebels_join) b.tags.push("rebels");
        if (f.knights_join) b.tags.push("knights");
        if (f.volg_note) b.tags.push("volg_note");
        else if (f.volg_letter) b.tags.push("volg_letter");
        b.beats.push(T.eclipse);
        b.extra.push(
          strongEvidence(f)
            ? ja ? "強い証拠（灰の契約書など）を人々の前に突きつける。" : "강한 증거(재의 계약서 등)를 사람들 앞에 내민다."
            : f.regent_order || f.spy_confession || f.black_roster || f.treaty_proof
              ? ja ? "証拠は弱く、人々は半信半疑だ。" : "증거가 약해 사람들은 반신반의한다."
              : ja ? "証拠はない。" : "증거는 없다.",
        );
        if (f.king_rescued) b.extra.push(ja ? "救い出した王が姿を現す。" : "구해 낸 왕이 모습을 드러낸다.");
        if ((f.heir_proof || f.heir_witness) && (f.mira_tells_truth || s.characterId === "mira")) b.extra.push(ja ? "リアンの出生の秘密が明かされる。" : "리안의 출생의 비밀이 밝혀진다.");
        if (f.rebels_join) b.extra.push(ja ? "ロウの義賊たちが加勢に駆けつける。" : "로우의 의적들이 가세하러 달려온다.");
        if (f.knights_join) b.extra.push(ja ? "騎士団の生き残りが隣に並ぶ。" : "기사단의 생존자들이 곁에 선다.");
        if (f.volg_note) b.extra.push(ja ? "娘の部屋の紙片のことを突きつけると、ヴォルグが一瞬ためらう。" : "딸의 방에서 찾은 쪽지 이야기를 꺼내자 볼그가 한순간 망설인다.");
        else if (f.volg_letter) b.extra.push(ja ? "墓に置かれていた手紙の一節を口にすると、ヴォルグが一瞬ためらう。" : "무덤에 놓여 있던 편지 한 구절을 입에 올리자 볼그가 한순간 망설인다.");
        b.beats.push(T.volgRise);
        sg.combat = { enemy: "volg_demon", status: "none" };
        b.combatNext = enemyName("volg_demon");
        break;
      }
      if (sg.id === "seal") {
        // ヴォルグを倒した。兆しを集めた者だけが、封印が裂けかけていることに気づく
        b.npcs = npcBrief(s, f.king_rescued ? ["edric"] : [], null);
        b.beats.push(f.volg_thanks ? T.volgThanks : T.volgFall, f.king_rescued ? T.sealHint : T.sealBroken);
        b.fixedChoices = [T.sealDown, T.sealFace];
        b.fixedIds = ["seal_down", "seal_face"];
        break;
      }
      // sg.id === "azrem": 封印石の部屋。戦う前に体力と精神力が半分戻る
      b.npcs = [];
      const foe = f.king_rescued ? "azrem_bound" : "azrem";
      b.beats.push(f.king_rescued ? T.abyss : T.abyssFull);
      if (!sg.applied) {
        sg.applied = true;
        const max = derived(s).maxHp;
        const before = { hp: s.hp, mind: s.mind };
        s.hp = Math.min(max, s.hp + Math.round(max / 2));
        s.mind = Math.min(100, s.mind + 50);
        if (allyActive(s)) allyRest(s, Math.round(allyStats(s).maxHp / 2), 50);
        // 癒やすのは救った王か、そばにいるミラ。どちらもいなければ自分で息を整える
        const miraHere = s.characterId === "mira" || (allyActive(s) && s.companion!.id === "mira");
        const who = f.king_rescued ? character("edric").name[s.lang] : miraHere ? character("mira").name[s.lang] : null;
        const why = who ? T.abyssHeal(who) : T.abyssBreath;
        b.beats.push(why);
        b.tags.push(f.king_rescued ? "heal_king" : miraHere ? "heal_mira" : "heal_none");
        const N = STAT_NAMES[s.lang];
        changes.push({ label: `${N.hp} +${s.hp - before.hp}・${N.mind} +${s.mind - before.mind}`, reason: why, tone: "up" });
      }
      sg.combat = { enemy: foe, status: "none" };
      b.combatNext = enemyName(foe);
      break;
    }
  }
  b!.step = sg.step;
  b!.total = sg.total;
  b!.choiceText = choiceText;
  return b!;
}

function toChoices(s: GameState, b: SceneBrief, p: TurnProposal): Choice[] {
  const prefix = `t${s.turn}c`;
  if (b.fixedChoices) {
    const kinds: Choice["fixed"][] = b.fixedIds ?? ["to_tower", "to_throne"];
    return b.fixedChoices.map((text, i) => ({
      id: `${prefix}${i + 1}`,
      text,
      tag: i === 0 ? "bold" : "careful",
      action: "move",
      target: "none",
      moral: b.fixedMoral?.[i] ?? "neutral",
      moralSize: b.fixedMoral?.[i] && b.fixedMoral[i] !== "neutral" ? "big" : "small",
      startsCombat: false,
      fixed: kinds[i],
    }));
  }
  if (!wantsChoices(b)) return [];
  const cs: Choice[] = p.choices.slice(0, 3).map((c, i) => ({
    id: `${prefix}${i + 1}`,
    text: c.text,
    tag: c.tag,
    action: c.action,
    target: c.target,
    moral: c.moral,
    moralSize: c.moral_size,
    startsCombat: b.needsCombatChoice && c.starts_combat,
  }));
  // 戦闘が「選択」の事件では、戦闘につながる選択肢を必ず1つ入れる (なければコードが直す)
  if (b.needsCombatChoice && !cs.some((c) => c.startsCombat) && cs.length) {
    const i = Math.max(0, cs.findIndex((c) => c.action === "attack" || c.tag === "bold"));
    cs[i].startsCombat = true;
  }
  if (b.needsCombatChoice) {
    let seen = false;
    for (const c of cs) {
      if (c.startsCombat && seen) c.startsCombat = false;
      if (c.startsCombat) seen = true;
    }
  }
  return cs;
}

/** 初めて会う人物に印をつけ、この場面のあとは名前を知っていることにする */
function markFirstMeet(s: GameState, b: SceneBrief) {
  const known = new Set(s.introduced ?? []);
  const people = [...b.npcs, ...(b.cast ?? []), ...(b.cameo ? [b.cameo] : [])];
  const pending = new Set(s.introPending ?? []);
  for (const p of people) {
    p.firstMeet = !known.has(p.id);
    known.add(p.id);
    // 前の場面で名前が出なかった人物は、この場面で名乗らせる
    if (p.firstMeet && pending.has(p.id)) {
      b.beats.push(
        s.lang === "ja"
          ? `主人公はまだ${p.name}の名前を知らない。この場面で、本人が「${p.name}」と名乗るか、誰かがその名で呼ぶ台詞を入れる（その台詞より前の地の文では名前を使わない）。`
          : `주인공은 아직 ${p.name}의 이름을 모른다. 이 장면에서 본인이 "${p.name}"(이)라고 이름을 대거나, 누군가 그 이름으로 부르는 대사를 넣는다(그 대사보다 앞의 지문에서는 이름을 쓰지 않는다).`,
      );
    }
  }
  s.introduced = [...known];
}

/** 野営をどう過ごしたかの一文 (AI を呼ばない野営でも、何があったかを会話窓に残す) */
function campLine(s: GameState, talk: boolean): string {
  const ally = allyActive(s) ? allyName(s) : null;
  const k = (Math.min(Math.max(s.tier, 1), 5) - 1) % 5; // 밤마다 다른 글 (야영은 다섯 번)
  if (s.lang === "ja") {
    if (!ally) return talk ? "焚き火を見つめながら、これまでのことを思い返した。" : "ひとりで夜通し見張りに立った。何事もなく夜が明けた。";
    return talk
      ? [
          `焚き火のそばで、${ally}と遅くまで話した。少しだけ、互いのことがわかった気がする。`,
          `ゆうべは火が消えるまで、${ally}と話した。たいした話ではなかったが、足が少し軽くなった。`,
          `${ally}と交わしたゆうべの話が、歩いているあいだも頭に残っていた。`,
          `ゆうべ火のそばで${ally}と交わした言葉のいくつかは、まだ耳に残っていた。`,
          `${ally}と夜ふけまで話したせいで眠りは足りなかったが、心は前の日より軽かった。`,
        ][k]
      : [
          `${ally}を休ませ、ひとりで夜通し見張りに立った。何事もなく夜が明けた。`,
          `ゆうべはひとりで火の番をした。${ally}の寝息は静かで、夜が明けるまでだれも来なかった。`,
          `夜通し見張りに立ったせいで、目が重かった。それでも体は前の日より軽かった。`,
          `ゆうべは${ally}を先に休ませて、火のそばを守った。明け方に少し眠っただけで、体はずいぶん楽になった。`,
          `ひとりで守った夜は静かだった。夜が明けると、${ally}が先に起きて荷をまとめていた。`,
        ][k];
  }
  if (!ally) return talk ? "모닥불을 바라보며 지금까지의 일을 되짚었다." : "혼자 밤새 망을 봤다. 별일 없이 날이 밝았다.";
  return talk
    ? [
        `모닥불 곁에서 ${josa(ally, "과")} 늦게까지 이야기를 나눴다. 서로를 조금은 알게 된 것 같다.`,
        `지난밤에는 ${josa(ally, "과")} 불이 꺼질 때까지 이야기했다. 대단한 이야기는 아니었지만 걸음이 조금 가벼워졌다.`,
        `${josa(ally, "과")} 나눈 지난밤의 이야기가 걷는 동안에도 머리에 남았다.`,
        `지난밤 불 곁에서 ${josa(ally, "과")} 나눈 말 가운데 몇 마디는 아직 귀에 남아 있었다.`,
        `${josa(ally, "과")} 밤늦도록 이야기한 탓에 잠은 모자랐지만, 마음은 전날보다 덜 무거웠다.`,
      ][k]
    : [
        `${josa(ally, "을")} 재우고 혼자 밤새 망을 봤다. 별일 없이 날이 밝았다.`,
        `지난밤에는 혼자 불을 지켰다. ${ally}의 숨소리는 고르게 들렸고, 날이 밝을 때까지 아무도 오지 않았다.`,
        `밤새 망을 본 탓에 눈이 뻑뻑했다. 그래도 몸은 전날보다 가벼웠다.`,
        `지난밤에는 ${josa(ally, "을")} 먼저 재우고 불 곁을 지켰다. 새벽녘에 잠깐 눈을 붙인 것만으로도 몸이 한결 나았다.`,
        `혼자 지킨 밤은 조용했다. 날이 밝자 ${josa(ally, "이")} 먼저 일어나 짐을 꾸리고 있었다.`,
      ][k];
}

/**
 * 이야기 장면을 한 번 보여 준다. 선택지도 싸움도 결말도 없는 장면 (도입, 반전) 은
 * 그다음 장면과 이어서 한 화면에 낸다 (읽는 사람이 고를 것이 있을 때만 멈춘다).
 */
async function storyStep(s: GameState, choiceText: string | null, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const scenes: string[] = [];
  let choice = choiceText;
  for (let i = 0; i < 4; i++) {
    const more = await oneScene(s, choice, ai, changes, scenes);
    if (!more) break;
    choice = null;
  }
  return scenes.filter(Boolean).join("\n");
}

/** 한 장면. 돌려주는 값이 true 면 이어서 다음 장면을 쓴다 */
async function oneScene(s: GameState, choiceText: string | null, ai: AiPort, changes: ChangeView[], scenes: string[]): Promise<boolean> {
  s.phase = "story";
  s.seg.step += 1;
  s.turn += 1;
  const b = buildBrief(s, choiceText, changes);
  markFirstMeet(s, b);
  if (s.campNote) {
    // 野営の夜のことを、次の場面の頭で一言ふれる
    b.campNote = s.campNote;
    s.campNote = undefined;
  }
  if (s.arrived) {
    b.tags.push("arrived");
    s.arrived = false;
  }
  const p = await ai.turn(s, b);
  scenes.push(p.scene);
  s.recent = [...s.recent, { turn: s.turn, choice: choiceText, scene: p.scene }].slice(-RECENT_SCENES);
  s.lastCombat = null;
  s.choices = toChoices(s, b, p);
  const narration = !s.choices.length && !b.combatNext && !b.isConclusion;
  s.pending = s.choices.length ? null : b.combatNext ? "combat" : narration ? "story" : "advance";

  // 物語の場面でも体力・精神力が尽きれば倒れる
  let over = false;
  if (s.hp <= 0 || s.mind <= 0) {
    const r = tryRevive(s);
    if (r) changes.push({ label: CHANGE_TEXT[s.lang].revive, reason: "", tone: "up" });
    else {
      s.choices = [];
      s.endReason = "down";
      s.pending = "ending";
      over = true;
    }
  }
  if (s.turn >= MAX_TURNS && s.pending !== "ending" && s.seg.kind !== "throne") {
    s.choices = [];
    s.endReason = "turn_limit";
    s.pending = "ending";
    over = true;
  }
  s.progress = computeProgress(s);
  return narration && !over;
}

export function needsSummaryUpdate(s: GameState): boolean {
  return s.turn > 1 && s.turn % SUMMARY_EVERY === 0;
}

// ---------------------------------------------------------------------------
// エンディング
// ---------------------------------------------------------------------------

const END_REASON: Record<Lang, Record<EndReason, string>> = {
  ja: { boss_win: "魔に堕ちたヴォルグを倒した", boss_flee: "最後の戦いから逃れた", down: "力尽きて倒れた", entry_fail: "王都に入れなかった", turn_limit: "時間切れで即位式に間に合わなかった" },
  ko: { boss_win: "악마화한 볼그를 쓰러뜨렸다", boss_flee: "마지막 싸움에서 빠져나왔다", down: "힘이 다해 쓰러졌다", entry_fail: "왕도에 들어가지 못했다", turn_limit: "시간이 다해 즉위식에 늦었다" },
};

export async function finishGame(s: GameState, reason: EndReason, ai: AiPort) {
  const base = endingFamily(decideFamily(s, reason));
  // アズレムに勝てば、隠しエンディング「永遠の夜明け」が元の系列の上に重なる
  const fam = s.flags.azrem_slain ? endingFamily("azrem_slain") : s.flags.azrem_win ? endingFamily("eternal_dawn") : base;
  const brief: EndingBrief = {
    family: fam.id,
    familyTitle: fam.title[s.lang],
    category: fam.category,
    skeleton: fam === base ? base.skeleton[s.lang] : `${fam.skeleton[s.lang]}\n${base.title[s.lang]}: ${base.skeleton[s.lang]}`,
    reason: END_REASON[s.lang][reason],
    notes: endingNotes(s),
    base: base.id,
    reasonId: reason,
    afterLines: aftermathNotes(s).filter((x) => (x.includes("ヴォルグ") || x.includes("볼그") ? !!s.flags.boss_win : true)),
    pickaxe: !!(s.flags.boss_win && s.bonds?.elna?.kind === "helped" && s.flags.hans_pickaxe),
  };
  const e = await ai.ending(s, brief);
  s.ending = {
    family: fam.id,
    familyTitle: fam.title[s.lang],
    category: fam.category,
    title: e.title || fam.title[s.lang],
    text: e.text + epilogue(s),
    keyChoice: e.key_choice,
    ...(fam !== base ? { baseFamily: base.id } : {}),
  };
  s.endReason = reason;
  s.ended = true;
  s.phase = "ended";
  s.pending = null;
  s.choices = [];
  s.progress = 100;
}

/** 結末に必ず入れること: 出会った人物の後日談、ハンスのつるはし */
function endingNotes(s: GameState): string[] {
  const ja = s.lang === "ja";
  const notes: string[] = [];
  const bonds = bondList(s);
  if (bonds.length)
    notes.push(ja ? "結末の終わりに、旅で出会った人物 (meet) ごとに、その後の姿を一文ずつ書く。縁 (helped=恩、wronged=恨み) と出来事 (memo) を踏まえる。" : "결말 끝에 여행에서 만난 인물(meet)마다 그 뒤의 모습을 한 문장씩 쓴다. 인연(helped=은혜, wronged=원한)과 일(memo)을 반영한다.");
  if (s.flags.boss_win && s.bonds?.elna?.kind === "helped" && s.flags.hans_pickaxe)
    notes.push(ja ? "廃坑で見つけたハンスのつるはしを、エルナに手渡す場面を入れる。" : "폐광에서 찾은 한스의 곡괭이를 엘나에게 건네는 장면을 넣는다.");
  // 事件の後を引くフラグの後日談 (一文ずつ)
  for (const x of aftermathNotes(s)) if (x.includes("ヴォルグ") || x.includes("볼그") ? s.flags.boss_win : true) notes.push(x);
  return notes;
}

/** 結末の余韻 (結末の系列は変えない) */
function epilogue(s: GameState): string {
  const ja = s.lang === "ja";
  if (s.flags.azrem_win || s.flags.azrem_slain) return "";
  if (s.flags.azrem_fled)
    return ja ? "\n\nアズレムは灰をまとって北へ逃れた。灰の冬が、また始まろうとしている。" : "\n\n아즈렘은 재를 두르고 북쪽으로 달아났다. 재의 겨울이 다시 시작되려 한다.";
  if ((s.omens ?? 0) <= OMENS_FEW) return ja ? "\n\n北の空には、まだ灰が降っている。" : "\n\n북쪽 하늘에는 아직 재가 내린다.";
  return "";
}

/** 乱数を使う小さな関数 (テスト用に公開) */
export const _internal = { next, alignStage };
