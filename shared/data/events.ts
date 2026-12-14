// 事件の骨組み (人が決め、コードが守る)。AI はこの中で場面・台詞・選択肢を書く。

import type { L } from "../i18n";

export type EventKind = "request" | "character" | "ambush" | "discovery" | "alignment" | "quiet";
export type OutcomeId = "success" | "fail" | "cooperate" | "refuse" | "betray" | "win" | "flee" | "found" | "accept" | "done" | "half";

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
  npcAffinity?: Record<string, number>; // 名指しの人物への好感度
  omen?: number; // 悪魔の兆し
};

export type Outcome = { label: L; effects: Effect; onWin?: Effect /* その事件の戦闘に勝ったときだけ */ };



export type Cond = { flags?: string[]; notFlags?: string[]; dayMin?: number };

export type EventDef = {
  id: string;
  map: string; // "any" = 性向イベント
  kind: EventKind;
  title: L;
  /** 한 줄 설명 (글 묶음에 글이 없을 때만 쓴다) */
  premise: L;
  goal: L;
  weight: number;
  requires?: Cond;
  weightMods?: { if: Cond; mult: number }[];
  npc?: string; // 協力・裏切りを判定する人物
  npcs: string[]; // 出てくる固定人物
  combat?: { enemy: string; start: "start" | "choice" | "betrayal" | "refuse" };
  outcomes: Partial<Record<OutcomeId, Outcome>>;
};

const n = (ja: string, ko: string): L => ({ ja, ko });

/**
 * 지도의 사건. 한 지도에 여러 개를 둘 수 있고, 한 번 들를 때 그중 하나만 겪는다 (weight 로 추첨).
 * 사건을 늘리려면: 여기에 뼈대를 넣고, eventsV2·eventsV3 에 선택지를, story/ko·ja 에 글을 넣는다.
 */
export const EVENTS: EventDef[] = [
  // ---- 1단계: 역병 마을 헤른 ----
  {
    id: "pv_house",
    map: "plague_village",
    kind: "request",
    title: n("病の家", "병든 집"),
    premise: n("村人たちが病人を閉じ込めた家に火をかけようとしている。薬師ドーラは、夜ごと家のまわりをうろつく獣を狩ってくれと頼む。", "마을 사람들이 환자를 가둔 집에 불을 지르려 한다. 의원 도라는 밤마다 그 집 주위를 맴도는 짐승을 잡아 달라고 부탁한다."),
    goal: n("病の家の夜を越す", "병든 집의 밤을 넘긴다"),
    weight: 1,
    npc: "dora",
    npcs: ["dora"],
    combat: { enemy: "ghoul", start: "choice" },
    outcomes: {
      success: { label: n("病の家の夜が明けた", "병든 집의 밤이 지나갔다"), effects: { gold: 25, items: ["potion"] } },
      fail: { label: n("獣を逃がし、村を離れた", "짐승을 놓치고 마을을 떠났다"), effects: { mind: -5 } },
    },
  },
  // ---- 2단계: 큰 강 나루 ----
  {
    id: "gr_hanna",
    map: "great_river",
    kind: "character",
    title: n("赤いハンナの誘い", "붉은 한나의 제안"),
    premise: n("同じ賞金を狙う狩人ハンナが、蛇の巣へ一緒に行こうと持ちかける。渡しの村は舟を出せずに飢えている。", "같은 현상금을 노리는 사냥꾼 한나가 뱀 굴까지 같이 가자고 제안한다. 나루 마을은 배를 띄우지 못해 굶주리고 있다."),
    goal: n("蛇の巣へ行く手立てを決める", "뱀 굴로 갈 방법을 정한다"),
    weight: 1,
    npc: "hanna",
    npcs: ["hanna"],
    combat: { enemy: "river_thug", start: "betrayal" },
    outcomes: {
      cooperate: { label: n("ハンナと蛇の巣の場所を分け合った", "한나와 뱀 굴의 위치를 나눴다"), effects: { gold: 20, affinity: 25, flags: ["hanna_pact"] } },
      refuse: { label: n("ハンナはひとりで川へ出ていった", "한나는 혼자 강으로 나갔다"), effects: {} },
      betray: { label: n("ハンナが餌と財布を持って消えた", "한나가 미끼와 돈주머니를 들고 사라졌다"), effects: { halveGold: true, flags: ["hanna_betrayed"] } },
    },
  },
  // ---- 3단계: 무너진 수도원 ----
  {
    id: "ab_mural",
    map: "ruined_abbey",
    kind: "request",
    title: n("削られる壁画", "지워지는 벽화"),
    premise: n("聖騎士たちが修道院の古い壁画を削り、守り人の老婆イルサを引き立てようとしている。", "성기사들이 수도원의 옛 벽화를 긁어내고, 지킴이 노파 이르사를 끌어가려 한다."),
    goal: n("壁画が何を描いていたのかを知る", "벽화가 무엇을 그렸는지 알아낸다"),
    weight: 1,
    npc: "irsa",
    npcs: ["irsa"],
    combat: { enemy: "paladin", start: "choice" },
    outcomes: {
      success: { label: n("壁画が何を描いていたのかを知った", "벽화가 무엇을 그렸는지 알았다"), effects: {} },
      fail: { label: n("聖騎士に追われ、修道院を離れた", "성기사들에게 쫓겨 수도원을 떠났다"), effects: { mind: -5 } },
    },
  },
  // ---- 4단계: 검은 숲 ----
  {
    id: "bf_roots",
    map: "black_forest",
    kind: "ambush",
    title: n("呑まれた村", "삼켜진 마을"),
    premise: n("森に呑まれかけた村のはずれで、茨の獣が襲いかかる。木こりたちは森に火をかける支度をしている。", "숲에 삼켜져 가는 마을 어귀에서 가시 짐승이 덮쳐 온다. 나무꾼들은 숲에 불을 놓을 채비를 하고 있다."),
    goal: n("森の奥へ入る道を開く", "숲 안쪽으로 들어갈 길을 연다"),
    weight: 1,
    npcs: [],
    combat: { enemy: "thornling", start: "start" },
    outcomes: {
      win: { label: n("茨の獣を斬り、森の道を開いた", "가시 짐승을 베고 숲의 길을 열었다"), effects: {} },
      flee: { label: n("森のはずれまで退いた", "숲 가장자리까지 물러났다"), effects: {} },
    },
  },
  // ---- 5단계: 수도 앞 폐허 ----
  {
    id: "cr_gillen",
    map: "capital_ruins",
    kind: "request",
    title: n("逃げた従士", "달아난 종자"),
    premise: n("聖騎士団から逃げ出した若い従士ギレンが、追っ手に追われて廃墟へ転がり込む。懐には鐘楼の鍵と聖女の密書がある。", "성기사단에서 달아난 젊은 종자 길렌이 추격조에게 쫓겨 폐허로 굴러든다. 품에는 종탑 열쇠와 성녀의 밀서가 있다."),
    goal: n("ギレンをどうするか決める", "길렌을 어떻게 할지 정한다"),
    weight: 1,
    npc: "gillen",
    npcs: ["gillen"],
    combat: { enemy: "paladin", start: "choice" },
    outcomes: {
      success: { label: n("逃げた従士の件に片がついた", "달아난 종자의 일이 매듭지어졌다"), effects: {} },
      fail: { label: n("聖騎士に押され、廃墟を抜け出した", "성기사들에게 밀려 폐허를 빠져나왔다"), effects: { mind: -5 } },
    },
  },
];

/** 사건마다 그 사건에만 나오는 인물 (이름과 내력) */
export type CastMember = { id: string; name: L; story: L };
const c = (id: string, ja: string, ko: string, sja: string, sko: string): CastMember => ({ id, name: n(ja, ko), story: n(sja, sko) });
export const CAST: Record<string, CastMember[]> = {
  pv_house: [c("marta", "マルタ", "마르타", "病の家に閉じ込められた老女。聖女エリアの母", "병든 집에 갇힌 노파. 성녀 엘리아의 어머니")],
  gr_hanna: [c("jona", "ヨナ", "요나", "息子を蛇に呑まれたと信じている老いた渡し守", "아들을 뱀에게 잃었다고 믿는 늙은 뱃사공")],
  ab_mural: [],
  bf_roots: [c("bran", "ブラン", "브란", "妻が森へ入ったきり戻らない木こり", "아내가 숲에 들어간 뒤 돌아오지 않는 나무꾼")],
  cr_gillen: [],
};

/** 후보가 없을 때의 기본 사건 */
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

/** 선악 사건 (문턱을 처음 넘으면 다음 지도에서 사건보다 먼저 일어난다) */
const align = (id: string, threshold: number, title: L, premise: L, goal: L, label: L, effects: Effect): EventDef & { threshold: number } => ({
  id, threshold, map: "any", kind: "alignment", title, premise, goal, weight: 1, npcs: [], outcomes: { done: { label, effects } },
});
export const ALIGN_EVENTS: (EventDef & { threshold: number })[] = [
  align("al_good30", 30, n("守り人の礼", "지킴이의 보답"), n("噂を聞いた守り人たちが、道ばたに薬と金貨を置いていく。", "소문을 들은 지킴이들이 길가에 약과 금화를 두고 간다."), n("礼を受け取る", "보답을 받는다"),
    n("回復薬2つと金貨30枚を受け取った", "회복약 2개와 금화 30닢을 받았다"), { items: ["potion", "potion"], gold: 30, affinityAll: 10 }),
  align("al_good60", 60, n("守り人の鎖帷子", "지킴이의 사슬 갑옷"), n("守り人たちが、赤い月の夜には王都へ行くと約束し、古い鎖帷子を差し出す。", "지킴이들이 붉은 달 밤에 수도로 가겠다고 약속하며 오래된 사슬 갑옷을 내민다."), n("鎖帷子を受け取る", "사슬 갑옷을 받는다"),
    n("「守り人の鎖帷子」を受け取り、守り人たちが最後の夜に加わる", "「지킴이의 사슬 갑옷」을 받고, 지킴이들이 마지막 밤에 함께한다"), { items: ["guard_armor"], flags: ["keepers_join"] }),
  align("al_good90", 90, n("最初の王の剣", "첫 왕의 검"), n("守り人の長老が、千年守ってきた最初の王の剣を預ける。", "지킴이의 장로가 천 년 동안 지켜 온 첫 왕의 검을 맡긴다."), n("剣を受け取る", "검을 받는다"),
    n("「最初の王の剣」を受け取り、心が満たされた", "「첫 왕의 검」을 받고, 마음이 충만해졌다"), { items: ["dawn_sword"], mindFull: true, flags: ["keeper_blessing"] }),
  align("al_evil30", -30, n("闇取引", "뒷거래"), n("故買屋が近づいてきて、盗品の装備を半値で売ってやると囁く。", "장물아비가 다가와 훔친 장비를 반값에 팔겠다고 속삭인다."), n("盗品を見てみる", "장물을 살펴본다"),
    n("盗品の装備を半値で買える", "장물 장비를 반값에 살 수 있다"), { darkShop: true }),
  align("al_evil60", -60, n("死者の家あらし", "죽은 집 털이"), n("疫病で絶えた家を荒らす連中が、仲間に入れと持ちかける。", "역병으로 대가 끊긴 집을 터는 무리가 한패가 되자고 제안한다."), n("死者の家を荒らす", "죽은 집을 턴다"),
    n("金貨120枚と装身具を手に入れたが、善良な人々の目が冷たくなった", "금화 120닢과 장신구를 얻었지만, 선량한 사람들의 눈길이 차가워졌다"), { gold: 120, randomEpicAccessory: true, kindAffinity: -10 }),
  align("al_evil90", -90, n("夢の中の声", "꿈속의 목소리"), n("夢のなかで、聖女と同じ声が囁く。「力をやろう。代わりに、お前の影をよこせ」。", "꿈속에서 성녀와 똑같은 목소리가 속삭인다. \"힘을 주마. 대신 네 그림자를 다오.\""), n("声に応えるか決める", "목소리에 답할지 정한다"),
    n("「黒い手の大剣」を手にし、声の力を分けられた", "「검은 손의 대검」을 손에 넣고, 목소리의 힘을 나눠 받았다"), { items: ["black_eagle"], flags: ["black_pact"] }),
];

export function eventDef(id: string): EventDef {
  const e = EVENTS.find((x) => x.id === id) ?? ALIGN_EVENTS.find((x) => x.id === id) ?? (id === QUIET_DAY.id ? QUIET_DAY : null);
  if (!e) throw new Error(`unknown event: ${id}`);
  return e;
}
