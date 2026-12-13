// 事件の骨組み (人が決め、コードが守る)。AI はこの中で場面・台詞・選択肢を書く。

import type { L } from "../i18n";

export type EventKind = "request" | "character" | "ambush" | "discovery" | "alignment" | "quiet";
export type OutcomeId = "success" | "fail" | "cooperate" | "refuse" | "betray" | "win" | "flee" | "found" | "accept" | "done";

export type Effect = {
  flags?: string[];
  gold?: number; // 段階の金貨倍率をかける
  hp?: number;
  mind?: number;
  mindFull?: boolean;
  alignment?: number;
  affinity?: number; // この事件の人物への好感度
  affinityAll?: number; // 出会った人物すべて
  kindAffinity?: number; // 善良な人物すべて
  halveGold?: boolean;
  items?: string[]; // 装備や消耗品 (性向イベントの報酬)
  randomEpicAccessory?: boolean;
  darkShop?: boolean; // レア〜エピック装備2つを半額で買える
};

export type Outcome = { label: L; effects: Effect; onWin?: Effect /* その事件の戦闘に勝ったときだけ */ };

/** 場面の途中でプレイヤーが結末を選ぶ事件 (固定の選択肢) */
export type Decision = {
  step: number; // この場面の終わりに選択肢を出す
  options: { outcome: OutcomeId; label: L; fight?: boolean /* 選ぶと ev.combat の敵と戦う */ }[];
};

export type Cond = { flags?: string[]; notFlags?: string[]; dayMin?: number };

export type EventDef = {
  id: string;
  map: string; // "any" = 性向イベント
  kind: EventKind;
  title: L;
  premise: L;
  goal: L;
  weight: number;
  requires?: Cond;
  weightMods?: { if: Cond; mult: number }[];
  npc?: string; // 協力・裏切りを判定する人物
  npcs: string[]; // 出てくる固定人物
  combat?: { enemy: string; start: "start" | "choice" | "betrayal" | "refuse" };
  outcomes: Partial<Record<OutcomeId, Outcome>>;
  decision?: Decision;
};

const n = (ja: string, ko: string): L => ({ ja, ko });

export const EVENTS: EventDef[] = [
  // ---- 国境の村 ----
  {
    id: "bv_escort",
    map: "border_village",
    kind: "request",
    title: n("エルナの頼み", "엘나의 부탁"),
    premise: n("宿の女将エルナが、避難民の一家を検問所の向こうへ案内してほしいと頼んでくる。追っ手が村を見張っている。", "여관 안주인 엘나가 피난민 가족을 검문소 너머로 안내해 달라고 부탁한다. 추격대가 마을을 감시하고 있다."),
    goal: n("避難民を無事に検問所の向こうへ送り届ける", "피난민을 무사히 검문소 너머로 보낸다"),
    weight: 3,
    npc: "elna",
    npcs: ["elna"],
    combat: { enemy: "pursuer", start: "choice" },
    outcomes: {
      success: { label: n("避難民は国境を越えた", "피난민은 국경을 넘었다"), effects: { gold: 40, affinity: 15, alignment: 5 } },
      fail: { label: n("一家は村に引き返した", "가족은 마을로 되돌아갔다"), effects: { mind: -5 } },
    },
  },
  {
    id: "bv_informant",
    map: "border_village",
    kind: "character",
    title: n("情報屋グレン", "정보상 그렌"),
    premise: n("元傭兵の情報屋グレンが「いい話がある」と近づいてくる。値段次第で何でも売る男だ。", "전직 용병 정보상 그렌이 \"좋은 얘기가 있다\"며 다가온다. 값만 맞으면 뭐든 파는 사내다."),
    goal: n("グレンから情報を引き出す", "그렌에게서 정보를 얻어 낸다"),
    weight: 2,
    npc: "gren",
    npcs: ["gren"],
    combat: { enemy: "pursuer", start: "betrayal" },
    outcomes: {
      cooperate: { label: n("バレンの娘が廃坑にいると聞き出した", "바렌의 딸이 폐광에 있다는 정보를 얻었다"), effects: { flags: ["daughter_location"], gold: -10 } },
      refuse: { label: n("グレンは肩をすくめて去った", "그렌은 어깨를 으쓱하고 떠났다"), effects: {} },
      betray: { label: n("グレンは追っ手を呼んでいた", "그렌은 추격대를 불러 놓았다"), effects: { flags: ["gren_betrayed"] } },
    },
  },
  {
    id: "bv_pursuers",
    map: "border_village",
    kind: "ambush",
    title: n("追っ手の捜索", "추격대의 수색"),
    premise: n("宰相の追っ手が村を一軒ずつ調べ始めた。隠れ場所が見つかるのは時間の問題だ。", "재상의 추격대가 마을을 한 집씩 뒤지기 시작했다. 숨은 곳이 들키는 건 시간 문제다."),
    goal: n("追っ手を退ける", "추격대를 물리친다"),
    weight: 2,
    weightMods: [{ if: { dayMin: 4 }, mult: 2 }],
    npcs: ["elna"],
    combat: { enemy: "pursuer", start: "start" },
    outcomes: {
      win: { label: n("追っ手の懐から宰相の命令書を見つけた", "추격대 품에서 재상의 명령서를 찾았다"), effects: { flags: ["regent_order"] } },
      flee: { label: n("村を抜け出した", "마을을 빠져나왔다"), effects: {} },
    },
  },
  {
    id: "bv_pass",
    map: "border_village",
    kind: "request",
    title: n("届けられた手紙", "전해진 편지"),
    premise: n("エルナが検問所の役人あての手紙を託す。届ければ通行証を用意してくれるという。", "엘나가 검문소 관리에게 보내는 편지를 맡긴다. 전해 주면 통행증을 마련해 준다고 한다."),
    goal: n("手紙を役人に届ける", "편지를 관리에게 전한다"),
    weight: 2,
    npc: "elna",
    npcs: ["elna"],
    outcomes: {
      success: { label: n("通行証を手に入れた", "통행증을 얻었다"), effects: { flags: ["forged_pass"], gold: 20, affinity: 10 } },
      fail: { label: n("手紙は届かなかった", "편지는 전해지지 않았다"), effects: {} },
    },
  },
  {
    id: "bv_fever",
    map: "border_village",
    kind: "request",
    title: n("熱病の子", "열병 걸린 아이"),
    premise: n("避難民の子どもが熱病で苦しんでいる。この村では薬は貴重だ。エルナが心配そうに見守っている。", "피난민 아이가 열병으로 앓고 있다. 이 마을에서 약은 귀하다. 엘나가 걱정스럽게 지켜보고 있다."),
    goal: n("子どもを助ける", "아이를 살린다"),
    weight: 2,
    npc: "elna",
    npcs: ["elna"],
    decision: {
      step: 2,
      options: [
        { outcome: "success", label: n("できる手を尽くして熱を下げる", "할 수 있는 걸 다해 열을 내린다") },
        { outcome: "fail", label: n("先を急ぐ。ここで足を止められない", "갈 길이 급하다. 여기서 지체할 수 없다") },
      ],
    },
    outcomes: {
      success: { label: n("子どもの熱が下がった", "아이의 열이 내렸다"), effects: { alignment: 10, kindAffinity: 5 } },
      fail: { label: n("子どもを置いて村を出た", "아이를 두고 마을을 떠났다"), effects: { mind: -5 } },
    },
  },
  {
    id: "bv_smuggle",
    map: "border_village",
    kind: "character",
    title: n("グレンの荷", "그렌의 짐"),
    premise: n("グレンが「検問所の向こうへ箱を一つ運んでくれれば金貨六十枚」と持ちかける。中身は帝国製の武器らしい。", "그렌이 \"검문소 너머로 상자 하나만 옮겨 주면 금화 육십 닢\"이라고 제안한다. 내용물은 제국제 무기인 듯하다."),
    goal: n("箱をどうするか決める", "상자를 어떻게 할지 정한다"),
    weight: 2,
    npc: "gren",
    npcs: ["gren"],
    combat: { enemy: "pursuer", start: "betrayal" },
    decision: {
      step: 2,
      options: [
        { outcome: "cooperate", label: n("黙って箱を運ぶ", "말없이 상자를 옮긴다") },
        { outcome: "refuse", label: n("箱を開けて中を確かめる", "상자를 열어 안을 확인한다") },
      ],
    },
    outcomes: {
      cooperate: { label: n("箱を届け、金貨を受け取った", "상자를 전하고 금화를 받았다"), effects: { gold: 60, alignment: -10 } },
      refuse: { label: n("箱の中に宰相の封印入りの武器目録を見つけた", "상자 속에서 재상의 봉인이 찍힌 무기 목록을 찾았다"), effects: { flags: ["regent_order"], alignment: 5 } },
      betray: { label: n("箱は罠だった。追っ手が待ち伏せていた", "상자는 미끼였다. 추격대가 기다리고 있었다"), effects: {} },
    },
  },
  // ---- 黒の森 ----
  {
    id: "fo_wolves",
    map: "forest",
    kind: "ambush",
    title: n("狼の群れ", "늑대 무리"),
    premise: n("森の奥で、腹を空かせた狼の群れに囲まれた。", "숲 깊은 곳에서 굶주린 늑대 무리에 둘러싸였다."),
    goal: n("狼を追い払う", "늑대를 쫓아낸다"),
    weight: 3,
    npcs: ["martha"],
    combat: { enemy: "wolves", start: "start" },
    outcomes: {
      win: { label: n("狼の毛皮を売れそうだ", "늑대 털가죽을 팔 수 있겠다"), effects: { gold: 10 } },
      flee: { label: n("森の外れまで逃げ切った", "숲 가장자리까지 도망쳤다"), effects: {} },
    },
  },
  {
    id: "fo_outlaws",
    map: "forest",
    kind: "character",
    title: n("義賊ロウの試し", "의적 로우의 시험"),
    premise: n("義賊の頭ロウが行く手を塞ぐ。「仲間にしてほしけりゃ、腕を見せな」。", "의적 두목 로우가 앞을 막는다. \"한패가 되고 싶으면 실력을 보여 봐라.\""),
    goal: n("ロウに認められる", "로우에게 인정받는다"),
    weight: 3,
    npc: "rou",
    npcs: ["rou"],
    combat: { enemy: "rou_duel", start: "choice" },
    outcomes: {
      cooperate: { label: n("義賊たちが王都での戦いに加わると誓った", "의적들이 왕도의 싸움에 함께하기로 맹세했다"), effects: { flags: ["rebels_join"], affinity: 10 } },
      refuse: { label: n("ロウは背を向けた", "로우는 등을 돌렸다"), effects: {} },
      betray: { label: n("荷を荒らされ、金貨の半分が消えていた", "짐이 털려 금화 절반이 사라졌다"), effects: { halveGold: true } },
    },
  },
  {
    id: "fo_herbs",
    map: "forest",
    kind: "request",
    title: n("マーサの薬草", "마사의 약초"),
    premise: n("薬草採りの老婆マーサが、狼の巣の近くに生える薬草を採ってきてほしいと頼む。", "약초꾼 노파 마사가 늑대 굴 근처에 자라는 약초를 캐다 달라고 부탁한다."),
    goal: n("薬草を持ち帰る", "약초를 가져온다"),
    weight: 2,
    npc: "martha",
    npcs: ["martha"],
    combat: { enemy: "wolves", start: "choice" },
    outcomes: {
      success: { label: n("マーサの薬で体が軽くなった", "마사의 약으로 몸이 가벼워졌다"), effects: { gold: 30, hp: 30, affinity: 15, alignment: 5 } },
      fail: { label: n("薬草は手に入らなかった", "약초를 구하지 못했다"), effects: {} },
    },
  },
  {
    id: "fo_spy",
    map: "forest",
    kind: "ambush",
    title: n("森の密偵", "숲의 밀정"),
    premise: n("森の小道で、帝国の密偵と鉢合わせた。密偵は口封じに刃を抜く。", "숲길에서 제국의 밀정과 마주쳤다. 밀정은 입을 막으려 칼을 뽑는다."),
    goal: n("密偵を捕らえる", "밀정을 붙잡는다"),
    weight: 1,
    weightMods: [{ if: { notFlags: ["treaty_proof"] }, mult: 2 }],
    npcs: [],
    combat: { enemy: "spy", start: "start" },
    outcomes: {
      win: { label: n("密偵が宰相との取引を白状した", "밀정이 재상과의 거래를 자백했다"), effects: { flags: ["spy_confession"] } },
      flee: { label: n("密偵を振り切った", "밀정을 따돌렸다"), effects: {} },
    },
  },
  {
    id: "fo_courier",
    map: "forest",
    kind: "discovery",
    title: n("倒れた伝令", "쓰러진 전령"),
    premise: n("罠にかかって傷ついた騎士団の伝令が倒れている。懐には財布と、散った騎士たちへの招集命令書がある。", "덫에 걸려 다친 기사단 전령이 쓰러져 있다. 품에는 지갑과 흩어진 기사들에게 보내는 소집 명령서가 있다."),
    goal: n("伝令をどうするか決める", "전령을 어떻게 할지 정한다"),
    weight: 1,
    npcs: [],
    decision: {
      step: 2,
      options: [
        { outcome: "found", label: n("手当てして命令書を代わりに届ける", "치료해 주고 명령서를 대신 전한다") },
        { outcome: "done", label: n("財布だけ抜いて立ち去る", "지갑만 챙겨 떠난다") },
      ],
    },
    outcomes: {
      found: { label: n("命令書を届け、騎士団の生き残りが動き出した", "명령서를 전했고, 기사단의 생존자들이 움직이기 시작했다"), effects: { hp: -10, alignment: 10, flags: ["knights_join"] } },
      done: { label: n("財布の金貨を手に入れた", "지갑의 금화를 손에 넣었다"), effects: { gold: 20, alignment: -10 } },
    },
  },
  {
    id: "fo_bear",
    map: "forest",
    kind: "ambush",
    title: n("大熊", "큰곰"),
    premise: n("冬眠から覚めた飢えた大熊が道をふさぐ。薬草摘みのマーサが木陰で震えている。", "겨울잠에서 깬 굶주린 큰곰이 길을 막는다. 약초를 캐던 마사가 나무 그늘에서 떨고 있다."),
    goal: n("熊を退ける", "곰을 물리친다"),
    weight: 2,
    npcs: ["martha"],
    combat: { enemy: "bear", start: "start" },
    outcomes: {
      win: { label: n("熊を倒し、マーサから携帯食を分けてもらった", "곰을 쓰러뜨리고 마사에게서 휴대 식량을 나눠 받았다"), effects: { gold: 20, items: ["ration", "ration"] } },
      flee: { label: n("熊から逃げ切った", "곰에게서 도망쳤다"), effects: {} },
    },
  },
  // ---- 廃坑 ----
  {
    id: "mi_rescue",
    map: "old_mine",
    kind: "request",
    title: n("囚われの少女", "갇힌 소녀"),
    premise: n("元鉱夫のドルフが、傭兵に捕らわれた少女リーゼを救ってほしいと頼む。リーゼはバレンの娘だ。", "옛 광부 돌프가 용병에게 잡힌 소녀 리제를 구해 달라고 부탁한다. 리제는 바렌의 딸이다."),
    goal: n("リーゼを救い出す", "리제를 구해 낸다"),
    weight: 3,
    weightMods: [{ if: { flags: ["daughter_location"] }, mult: 3 }],
    npc: "dolf",
    npcs: ["dolf", "lize"],
    combat: { enemy: "mercenary", start: "choice" },
    outcomes: {
      success: { label: n("リーゼを救い出した。バレンが味方になる", "리제를 구해 냈다. 바렌이 아군이 된다"), effects: { flags: ["baren_ally"], gold: 50, alignment: 15, affinity: 15 } },
      fail: { label: n("リーゼを連れ出せなかった", "리제를 데리고 나오지 못했다"), effects: { mind: -10 } },
    },
  },
  {
    id: "mi_guide",
    map: "old_mine",
    kind: "character",
    title: n("ドルフの案内", "돌프의 안내"),
    premise: n("ドルフが古い坑道を案内すると言い出す。坑道の先は王都の地下へ続いているらしい。", "돌프가 옛 갱도를 안내하겠다고 한다. 갱도 끝은 왕도 지하로 이어져 있다고 한다."),
    goal: n("王都の地下水路への道を見つける", "왕도 지하 수로로 가는 길을 찾는다"),
    weight: 2,
    npc: "dolf",
    npcs: ["dolf"],
    combat: { enemy: "mercenary", start: "betrayal" },
    outcomes: {
      cooperate: { label: n("王都の地下水路へ続く道を見つけた", "왕도 지하 수로로 이어지는 길을 찾았다"), effects: { flags: ["drain_route"] } },
      refuse: { label: n("ドルフは案内をやめた", "돌프는 안내를 그만두었다"), effects: {} },
      betray: { label: n("ドルフは傭兵に居場所を売っていた", "돌프는 용병에게 위치를 팔았다"), effects: {} },
    },
  },
  {
    id: "mi_cavein",
    map: "old_mine",
    kind: "discovery",
    title: n("崩れた坑道", "무너진 갱도"),
    premise: n("落盤が起きた坑道の奥に、何かが光っている。天井はいつ崩れてもおかしくない。", "낙반이 일어난 갱도 안쪽에서 무언가 빛나고 있다. 천장은 언제 무너져도 이상하지 않다."),
    goal: n("隠された銀貨を持ち出す", "숨겨진 은화를 가지고 나온다"),
    weight: 2,
    npcs: ["dolf"],
    outcomes: {
      found: { label: n("隠された金貨を見つけたが、落盤で傷を負った", "숨겨진 금화를 찾았지만 낙반에 다쳤다"), effects: { gold: 40, hp: -15, mind: -10 } },
    },
  },
  {
    id: "mi_bandits",
    map: "old_mine",
    kind: "ambush",
    title: n("坑道の野盗", "갱도의 도적"),
    premise: n("坑道に潜んでいた野盗が襲いかかってきた。", "갱도에 숨어 있던 도적이 덮쳐 왔다."),
    goal: n("野盗を退ける", "도적을 물리친다"),
    weight: 2,
    npcs: [],
    combat: { enemy: "bandit", start: "start" },
    outcomes: {
      win: { label: n("野盗の隠し財布を見つけた", "도적이 숨긴 지갑을 찾았다"), effects: { gold: 15 } },
      flee: { label: n("坑道の外へ逃げた", "갱도 밖으로 도망쳤다"), effects: {} },
    },
  },
  {
    id: "mi_wages",
    map: "old_mine",
    kind: "request",
    title: n("奪われた賃金", "빼앗긴 품삯"),
    premise: n("宰相の監督官が鉱夫たちの賃金を横取りした。帳簿は傭兵が見張っている。ドルフが悔しそうに打ち明ける。", "재상의 감독관이 광부들의 품삯을 가로챘다. 장부는 용병이 지키고 있다. 돌프가 분한 듯 털어놓는다."),
    goal: n("帳簿を取り戻す", "장부를 되찾는다"),
    weight: 2,
    npc: "dolf",
    npcs: ["dolf"],
    combat: { enemy: "mercenary", start: "choice" },
    outcomes: {
      success: { label: n("帳簿の中に宰相の指示書を見つけた", "장부 속에서 재상의 지시서를 찾았다"), effects: { flags: ["regent_order"], gold: 40, affinity: 10 } },
      fail: { label: n("帳簿は取り戻せなかった", "장부를 되찾지 못했다"), effects: { mind: -5 } },
    },
  },
  {
    id: "mi_crystal",
    map: "old_mine",
    kind: "discovery",
    title: n("光る魔石", "빛나는 마석"),
    premise: n("坑道の奥で、かすかに光る魔石の鉱脈を見つけた。天井の岩はもろい。", "갱도 깊은 곳에서 희미하게 빛나는 마석 광맥을 찾았다. 천장 바위는 약하다."),
    goal: n("魔石を掘る", "마석을 캔다"),
    weight: 1,
    npcs: [],
    decision: {
      step: 2,
      options: [
        { outcome: "found", label: n("一つだけ掘って手を止める", "하나만 캐고 손을 멈춘다") },
        { outcome: "done", label: n("欲張ってもっと掘る", "욕심내서 더 캔다") },
      ],
    },
    outcomes: {
      found: { label: n("魔石の光で心が満ちた", "마석의 빛으로 마음이 채워졌다"), effects: { mindFull: true, gold: 30 } },
      done: { label: n("魔石をたくさん掘ったが、落盤に巻き込まれた", "마석을 잔뜩 캤지만 낙반에 휘말렸다"), effects: { gold: 80, hp: -20 } },
    },
  },
  // ---- 修道院跡 ----
  {
    id: "mo_records",
    map: "monastery",
    kind: "character",
    title: n("洗礼の記録", "세례 기록"),
    premise: n("修道女セラが、崩れた書庫で洗礼の記録を守っている。見知らぬ者には決して見せないという。", "수녀 세라가 무너진 서고에서 세례 기록을 지키고 있다. 낯선 이에게는 절대 보여 주지 않는다고 한다."),
    goal: n("セラの信頼を得て記録を見せてもらう", "세라의 신뢰를 얻어 기록을 본다"),
    weight: 2,
    npc: "sera",
    npcs: ["sera"],
    outcomes: {
      cooperate: { label: n("リアンの出生記録を手に入れた", "리안의 출생 기록을 얻었다"), effects: { flags: ["heir_proof"] } },
      refuse: { label: n("セラは書庫の扉を閉ざした", "세라는 서고 문을 닫았다"), effects: {} },
    },
  },
  {
    id: "mo_relic",
    map: "monastery",
    kind: "request",
    title: n("地下墓所の聖物", "지하 묘소의 성물"),
    premise: n("老司祭アンセルムが、地下墓所に残された聖物を取り戻してほしいと頼む。墓所には野盗が出入りしている。", "노사제 안셀름이 지하 묘소에 남은 성물을 되찾아 달라고 부탁한다. 묘소에는 도적이 드나든다."),
    goal: n("聖物を取り戻す", "성물을 되찾는다"),
    weight: 2,
    npc: "anselm",
    npcs: ["anselm"],
    combat: { enemy: "bandit", start: "choice" },
    outcomes: {
      success: { label: n("聖物と一緒に古い水路の地図が見つかった", "성물과 함께 옛 수로 지도를 찾았다"), effects: { flags: ["drain_route"], gold: 50, affinity: 15, alignment: 5 } },
      fail: { label: n("聖物は取り戻せなかった", "성물을 되찾지 못했다"), effects: {} },
    },
  },
  {
    id: "mo_bandits",
    map: "monastery",
    kind: "ambush",
    title: n("廃墟の野盗", "폐허의 도적"),
    premise: n("修道院跡を根城にした野盗たちが、侵入者に気づいた。", "수도원 폐허를 근거지로 삼은 도적들이 침입자를 알아챘다."),
    goal: n("野盗を追い払う", "도적을 쫓아낸다"),
    weight: 2,
    npcs: [],
    combat: { enemy: "bandit", start: "start" },
    outcomes: {
      win: { label: n("野盗の盗品から金貨を取り戻した", "도적의 장물에서 금화를 되찾았다"), effects: { gold: 15 } },
      flee: { label: n("廃墟を後にした", "폐허를 떠났다"), effects: {} },
    },
  },
  {
    id: "mo_confession",
    map: "monastery",
    kind: "character",
    title: n("告解", "고해"),
    premise: n("老司祭アンセルムは、かつて北の塔の牢で告解を聞いていた。塔の造りを知る唯一の人物だ。", "노사제 안셀름은 예전에 북탑 감옥에서 고해를 들었다. 탑의 구조를 아는 유일한 사람이다."),
    goal: n("北の塔の構造を聞き出す", "북탑의 구조를 알아낸다"),
    weight: 2,
    npc: "anselm",
    npcs: ["anselm"],
    outcomes: {
      cooperate: { label: n("北の塔の構造を教わった。ミラは秘密を打ち明ける決意をした", "북탑의 구조를 알게 되었다. 미라는 비밀을 털어놓기로 마음먹었다"), effects: { flags: ["tower_layout", "mira_tells_truth"] } },
      refuse: { label: n("アンセルムは黙して語らなかった", "안셀름은 입을 다물었다"), effects: {} },
    },
  },
  {
    id: "mo_pilgrims",
    map: "monastery",
    kind: "request",
    title: n("巡礼者の護衛", "순례자 호위"),
    premise: n("修道女セラが、野盗に狙われている巡礼者たちを守ってほしいと頼む。", "수녀 세라가 도적에게 노려지는 순례자들을 지켜 달라고 부탁한다."),
    goal: n("巡礼者を守る", "순례자를 지킨다"),
    weight: 2,
    npc: "sera",
    npcs: ["sera"],
    combat: { enemy: "bandit", start: "choice" },
    outcomes: {
      success: { label: n("巡礼者たちは無事に旅立った", "순례자들은 무사히 길을 떠났다"), effects: { gold: 40, items: ["potion", "potion"], alignment: 5, affinity: 10 } },
      fail: { label: n("巡礼者たちは散り散りになった", "순례자들은 뿔뿔이 흩어졌다"), effects: { mind: -10 } },
    },
  },
  {
    id: "mo_shrine",
    map: "monastery",
    kind: "discovery",
    title: n("女神の祭壇", "여신의 제단"),
    premise: n("鐘楼の下の隠し部屋に、暁の女神の祭壇と献金箱が残っている。", "종탑 아래 숨은 방에 새벽의 여신 제단과 헌금함이 남아 있다."),
    goal: n("祭壇の前で何をするか決める", "제단 앞에서 무엇을 할지 정한다"),
    weight: 1,
    npcs: [],
    decision: {
      step: 2,
      options: [
        { outcome: "found", label: n("ひざまずいて祈る", "무릎 꿇고 기도한다") },
        { outcome: "done", label: n("献金箱を空ける", "헌금함을 턴다") },
      ],
    },
    outcomes: {
      found: { label: n("祈りのあと、体と心が軽くなった", "기도를 마치자 몸과 마음이 가벼워졌다"), effects: { hp: 20, mind: 20, alignment: 5 } },
      done: { label: n("献金箱の金貨を持ち出した", "헌금함의 금화를 가지고 나왔다"), effects: { gold: 40, alignment: -10 } },
    },
  },
  // ---- 宰相の別邸 ----
  {
    id: "rm_letters",
    map: "regent_manor",
    kind: "request",
    title: n("書斎の密約書", "서재의 밀약서"),
    premise: n("侍女エルザが、書斎に隠された密約書の原本を持ち出す手伝いを頼む。警備の追っ手が巡回している。", "하녀 엘자가 서재에 숨겨진 밀약서 원본을 꺼내 오는 것을 도와 달라고 한다. 경비 추격대가 순찰 중이다."),
    goal: n("密約書の原本を持ち出す", "밀약서 원본을 가지고 나온다"),
    weight: 3,
    npc: "elsa",
    npcs: ["elsa"],
    combat: { enemy: "pursuer", start: "choice" },
    outcomes: {
      success: { label: n("密約書の原本を手に入れた", "밀약서 원본을 손에 넣었다"), effects: { flags: ["treaty_proof"], gold: 60, affinity: 10 } },
      fail: { label: n("書斎から逃げ出すしかなかった", "서재에서 도망칠 수밖에 없었다"), effects: {} },
    },
  },
  {
    id: "rm_steward",
    map: "regent_manor",
    kind: "character",
    title: n("老執事の迷い", "늙은 집사의 망설임"),
    premise: n("老執事オスカーは、かつて王に仕えていた。主人を裏切るべきか、迷っている。", "늙은 집사 오스카는 예전에 왕을 섬겼다. 주인을 배신해야 할지 망설이고 있다."),
    goal: n("オスカーを味方につける", "오스카를 아군으로 만든다"),
    weight: 2,
    npc: "oscar",
    npcs: ["oscar"],
    combat: { enemy: "pursuer", start: "betrayal" },
    outcomes: {
      cooperate: { label: n("オスカーが北の塔の鍵を託してくれた", "오스카가 북탑 열쇠를 맡겨 주었다"), effects: { flags: ["tower_key"] } },
      refuse: { label: n("オスカーは何も見なかったことにした", "오스카는 아무것도 못 본 척했다"), effects: {} },
      betray: { label: n("オスカーは警備を呼んだ", "오스카는 경비를 불렀다"), effects: {} },
    },
  },
  {
    id: "rm_guards",
    map: "regent_manor",
    kind: "ambush",
    title: n("警備の巡回", "경비의 순찰"),
    premise: n("別邸の警備の巡回に見つかった。", "별장 경비의 순찰에 들켰다."),
    goal: n("警備を退ける", "경비를 물리친다"),
    weight: 2,
    npcs: [],
    combat: { enemy: "pursuer", start: "start" },
    outcomes: {
      win: { label: n("警備の隊長から宰相の命令書を奪った", "경비 대장에게서 재상의 명령서를 빼앗았다"), effects: { flags: ["regent_order"] } },
      flee: { label: n("別邸の塀を越えて逃げた", "별장 담을 넘어 도망쳤다"), effects: {} },
    },
  },
  {
    id: "rm_vault",
    map: "regent_manor",
    kind: "discovery",
    title: n("地下の宝物庫", "지하 보물고"),
    premise: n("別邸の地下に宝物庫がある。床には罠の仕掛けが見える。", "별장 지하에 보물고가 있다. 바닥에 함정 장치가 보인다."),
    goal: n("罠をくぐり抜けて宝を持ち出す", "함정을 피해 보물을 가지고 나온다"),
    weight: 1,
    npcs: [],
    outcomes: {
      found: { label: n("たくさんの金貨を持ち出したが、罠で傷を負った", "많은 금화를 가지고 나왔지만 함정에 다쳤다"), effects: { gold: 60, hp: -20 } },
    },
  },
  {
    id: "rm_feast",
    map: "regent_manor",
    kind: "character",
    title: n("晩餐会への潜入", "만찬회 잠입"),
    premise: n("侍女エルザが召使いの服を貸してくれる。貴族たちの晩餐会では、宰相を疑うささやきが交わされている。", "하녀 엘자가 하인 옷을 빌려준다. 귀족들의 만찬에서 재상을 의심하는 수군거림이 오간다."),
    goal: n("貴族たちの疑いを大きくする", "귀족들의 의심을 키운다"),
    weight: 2,
    npc: "elsa",
    npcs: ["elsa"],
    outcomes: {
      cooperate: { label: n("貴族たちの間に宰相への疑いが広がった", "귀족들 사이에 재상에 대한 의심이 퍼졌다"), effects: { flags: ["public_doubt"], affinity: 10 } },
      refuse: { label: n("晩餐会から何も持ち帰れなかった", "만찬회에서 아무것도 얻지 못했다"), effects: {} },
    },
  },
  {
    id: "rm_zaid",
    map: "regent_manor",
    kind: "character",
    title: n("ザイドの誘い", "자이드의 회유"),
    premise: n("別邸を密かに訪れていた帝国の使節ザイドが、金貨の袋を見せて囁く。「王都から手を引けば、金貨百枚を差し上げましょう」。", "별장을 몰래 찾아온 제국 사절 자이드가 금화 자루를 보이며 속삭인다. \"왕도에서 손을 떼면 금화 백 닢을 드리지요.\""),
    goal: n("ザイドの誘いにどう応えるか決める", "자이드의 회유에 어떻게 답할지 정한다"),
    weight: 2,
    npc: "zaid",
    npcs: ["zaid"],
    combat: { enemy: "imperial_mage", start: "refuse" },
    decision: {
      step: 2,
      options: [
        { outcome: "accept", label: n("金貨を受け取る", "금화를 받는다") },
        { outcome: "refuse", label: n("誘いを断る", "회유를 거절한다"), fight: true },
      ],
    },
    outcomes: {
      accept: { label: n("金貨百枚を受け取り、帝国に借りができた", "금화 백 닢을 받고 제국에 빚을 졌다"), effects: { gold: 100, flags: ["imperial_debt"], alignment: -20 } },
      refuse: {
        label: n("ザイドの誘いを断り、護衛の魔術師と刃を交えた", "자이드의 회유를 거절하고 호위 마술사와 맞섰다"),
        effects: { alignment: 5 },
        onWin: { flags: ["spy_confession"] },
      },
    },
  },
];

/** 候補がないときの既定事件 */
export const QUIET_DAY: EventDef = {
  id: "quiet_day",
  map: "any",
  kind: "quiet",
  title: n("静かな一日", "조용한 하루"),
  premise: n("この地では何事も起こらなかった。束の間の休息だ。", "이곳에서는 아무 일도 일어나지 않았다. 잠깐의 휴식이다."),
  goal: n("体を休める", "몸을 쉰다"),
  weight: 1,
  npcs: [],
  outcomes: { done: { label: n("少し体を休めた", "조금 몸을 쉬었다"), effects: { hp: 10, mind: 10 } } },
};

/** 性向イベント (文턱を初めて越えたとき、次のマップで事件より先に起きる) */
export const ALIGN_EVENTS: (EventDef & { threshold: number })[] = [
  {
    id: "al_good30",
    threshold: 30,
    map: "any",
    kind: "alignment",
    title: n("恩返し", "은혜 갚기"),
    premise: n("以前に助けた人々が噂を聞きつけて訪ねてきて、ささやかなお礼を差し出す。", "예전에 도와준 사람들이 소문을 듣고 찾아와 작은 보답을 내민다."),
    goal: n("人々の感謝を受け取る", "사람들의 감사를 받는다"),
    weight: 1,
    npcs: [],
    outcomes: { done: { label: n("回復薬2つと金貨30枚を受け取った", "회복약 2개와 금화 30닢을 받았다"), effects: { items: ["potion", "potion"], gold: 30, affinityAll: 10 } } },
  },
  {
    id: "al_good60",
    threshold: 60,
    map: "any",
    kind: "alignment",
    title: n("騎士たちの誓い", "기사들의 맹세"),
    premise: n("解散させられた騎士団の生き残りたちが噂を聞いて集まり、剣を捧げる。", "해산된 기사단의 생존자들이 소문을 듣고 모여 검을 바친다."),
    goal: n("騎士たちの誓いを受ける", "기사들의 맹세를 받는다"),
    weight: 1,
    npcs: [],
    outcomes: { done: { label: n("「近衛の鎧」を授かり、騎士たちが最終決戦に加わる", "「근위대의 갑옷」을 받고, 기사들이 최후의 결전에 함께한다"), effects: { items: ["guard_armor"], flags: ["knights_join"] } } },
  },
  {
    id: "al_good90",
    threshold: 90,
    map: "any",
    kind: "alignment",
    title: n("女神の祝福", "여신의 축복"),
    premise: n("暁の女神の巡礼者たちが現れ、代々守ってきた聖剣を託す。", "새벽의 여신의 순례자들이 나타나 대대로 지켜 온 성검을 맡긴다."),
    goal: n("聖剣を受け取る", "성검을 받는다"),
    weight: 1,
    npcs: [],
    outcomes: { done: { label: n("「夜明けの聖剣」を授かり、心が満たされた", "「새벽의 성검」을 받고, 마음이 충만해졌다"), effects: { items: ["dawn_sword"], mindFull: true, flags: ["goddess_blessing"] } } },
  },
  {
    id: "al_evil30",
    threshold: -30,
    map: "any",
    kind: "alignment",
    title: n("闇取引", "뒷거래"),
    premise: n("故買屋が近づいてきて、盗品の装備を半値で売ってやると囁く。", "장물아비가 다가와 훔친 장비를 반값에 팔겠다고 속삭인다."),
    goal: n("盗品を見てみる", "장물을 살펴본다"),
    weight: 1,
    npcs: [],
    outcomes: { done: { label: n("盗品の装備を半値で買える", "장물 장비를 반값에 살 수 있다"), effects: { darkShop: true } } },
  },
  {
    id: "al_evil60",
    threshold: -60,
    map: "any",
    kind: "alignment",
    title: n("影の組合", "그림자 조합"),
    premise: n("盗賊の組合が、宰相の税の馬車を襲う仕事を持ちかける。", "도적 조합이 재상의 세금 마차를 털자고 제안한다."),
    goal: n("税の馬車を襲う", "세금 마차를 턴다"),
    weight: 1,
    npcs: [],
    outcomes: { done: { label: n("金貨120枚と装身具を手に入れたが、善良な人々の目が冷たくなった", "금화 120닢과 장신구를 얻었지만, 선량한 사람들의 눈길이 차가워졌다"), effects: { gold: 120, randomEpicAccessory: true, kindAffinity: -10 } } },
  },
  {
    id: "al_evil90",
    threshold: -90,
    map: "any",
    kind: "alignment",
    title: n("黒い取引", "검은 거래"),
    premise: n("帝国の使節ザイドがひそかに現れ、帝国の側に付けと持ちかける。", "제국 사절 자이드가 은밀히 나타나 제국 편에 서라고 제안한다."),
    goal: n("ザイドと取引する", "자이드와 거래한다"),
    weight: 1,
    npcs: ["zaid"],
    outcomes: { done: { label: n("「黒鷲の大剣」を手にし、帝国と手を結んだ", "「흑독수리 대검」을 손에 넣고, 제국과 손을 잡았다"), effects: { items: ["black_eagle"], flags: ["black_pact"] } } },
  },
];

export function eventDef(id: string): EventDef {
  const e = EVENTS.find((x) => x.id === id) ?? ALIGN_EVENTS.find((x) => x.id === id) ?? (id === QUIET_DAY.id ? QUIET_DAY : null);
  if (!e) throw new Error(`unknown event: ${id}`);
  return e;
}
