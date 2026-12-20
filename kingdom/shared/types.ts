// クライアントとサーバーで共有する型。
import type { EndingCategory, EndingFamilyId } from "./data/endings";
import type { OutcomeId } from "./data/events";
import type { PlayableId } from "./data/world";
import type { Lang } from "./i18n";

export type ChoiceTag = "bold" | "careful" | "social" | "wild";
export type ChoiceAction = "attack" | "move" | "talk" | "observe" | "use";
export type Moral = "good" | "neutral" | "evil";

/** コードが用意する選択肢 (AI の選択肢の代わりに出す) */
export type FixedChoice = "to_tower" | "to_throne" | "a0" | "a1" | "a2" | "b0" | "b1" | "b2" | "b3" | "seal_down" | "seal_face" | "camp_talk" | "camp_watch";

export type Choice = {
  id: string;
  text: string;
  tag: ChoiceTag;
  action: ChoiceAction;
  target: string;
  moral: Moral;
  moralSize: "small" | "big";
  startsCombat: boolean;
  fixed?: FixedChoice;
};

export type Phase = "story" | "combat" | "shop" | "ended";
/** 選択肢がないとき「次へ」ボタンが何をするか */
export type Pending = "combat" | "advance" | "story" | "ending" | null;

export type SegKind = "opening" | "align" | "event" | "meeting" | "midboss" | "interlude" | "entry" | "inside" | "tower" | "throne";

export type Segment = {
  kind: SegKind;
  id: string; // 事件 id (event / align) か、種類名
  map: string | null;
  step: number; // この区間で書いた場面の数
  total: number; // 予定の場面数
  combat: { enemy: string; status: "none" | "pending" | "won" | "fled" | "lost" } | null;
  outcome: OutcomeId | null;
  betrayIntent: boolean;
  queuedEvent: string | null; // 性向イベントの後に起きるマップの事件
  applied: boolean; // 事件の結果の効果を反映済み
  approach?: "front" | "probe" | "wile"; // 選択 A
  bPick?: number; // 選択 B (v2 の b の何番目か)
  twisted?: boolean; // 反転の効果を反映済み
  threat?: boolean; // この事件で人物を脅した (悪の選択をした)
  wanted?: boolean; // ミラが検問所で正面から動いた (お尋ね者なので成功判定 -10%)
  quiet?: boolean; // 중간 보스가 없는 단계의 끝 (싸움 없이 야영만 한다)
  camped?: boolean; // この区間の野営を済ませた
  cameo?: string | null;
  cameoSeen?: boolean; // カメオの人物が記憶を得た // 同じ段階の別の事件の人物が顔を出す (出なくてもよい)
};

/** 1人プレイの AI の相棒 (選ばなかったほうの主人公) */
export type Companion = {
  id: "rian" | "mira";
  joined: boolean; // 出会いの場面で合流した
  left: boolean; // 信頼が尽きて去った
  hp: number;
  mind: number;
  trust: number; // 0〜100 (画面には表情だけ)
  weapon: string | null; // プレイヤーが渡した装備 (なければ段階の基本装備)
  armor: string | null;
  path: { event: string; outcome: OutcomeId; memo: string } | null; // 合流する前の一日
};

/** 最終章の再会: マップで出会った人物との縁 */
export type BondKind = "helped" | "wronged" | "none";
export type Bond = { kind: BondKind; memo: string; event: string };
export type ReunionSlot = "gate" | "drain" | "tower" | "throne";
export type Reunion = { id: string; kind: "helped" | "wronged" };

/** 1ラウンドで起きたこと (画面の演出用) */
export type CombatFx =
  | { t: "atk"; who: "me" | "foe" | "ally"; hit: boolean; dmg: number; crit: boolean; magic: boolean; at?: "ally" }
  | { t: "ally_heal"; hp: number }
  | { t: "ally_wait" }
  | { t: "ally_down" }
  | { t: "flee"; ok: boolean; smoke: boolean }
  | { t: "down" }
  | { t: "revive" }
  | { t: "win" }
  | { t: "yield" }
  | { t: "retreat" }
  | { t: "block" }
  | { t: "wait" }
  | { t: "holy"; dmg: number }
  | { t: "breath"; hp: number; mind: number }
  | { t: "phase" }
  | { t: "blood"; hp: number };

export type CombatMove = "attack" | "flee" | "holy" | "blood" | "plead";

export type CombatState = {
  enemy: string;
  hp: number;
  maxHp: number;
  atk: [number, number];
  def: number;
  hit: number;
  crit: number;
  flee: number;
  gold: number;
  round: number;
  maxRounds: number;
  log: string[];
  result: "win" | "flee" | "lose" | null;
  duel: boolean;
  boss: boolean;
  smoke: boolean; // 煙玉 (最初の逃走は必ず成功)
  whet: boolean; // 研ぎ石 (攻撃力 +3)
  fx?: CombatFx[]; // 直前のラウンドの出来事
  demonic?: boolean; // 悪魔の系統
  salt?: boolean; // 塩袋: 最初の攻撃を防ぐ
  foeSkip?: number; // 敵が動かないラウンド数 (先制・ヴォルグのためらい)
  bell?: boolean; // 銀の鈴: 1ラウンド目の敵の命中 -20
  phase?: 2; // ボスの第2段階に入った
  saltBreath?: boolean; // 塩袋: アズレムの「灰の息」を一度防ぐ
  exposed?: number; // 王家の血で封印をつないだ: 残りラウンドのあいだ敵の防御 0
  noFlee?: boolean; // 逃げられない
  foeFirst?: boolean; // 敵の先制 (1ラウンド目、こちらより先に動く)
  ally?: boolean; // AI の相棒も一緒に戦う
  prayer?: boolean; // 聖女の祈りの言葉: 灰の息をもう一度防ぐ
  nameWard?: boolean; // 沼の産婆オルサに教わった「名を呼ぶ」守り: 灰の息の被害を一度だけ半分にする
  pleaded?: boolean; // ヴォルグに妻と娘の話をした
  intro?: { title: string; choice: string | null; text: string }; // 戦う理由 (戦闘の前に会話窓で見せる)
  allyDown?: boolean; // 相棒が倒れた (戦闘のあと体力 10 で目を覚ます)
};

export type NpcRel = { affinity: number; met: boolean; relation: "cooperate" | "refuse" | "betrayed" | null };

export type SceneRecord = { turn: number; choice: string | null; scene: string };

export type ShopState = {
  stock: { item: string; price: number }[];
  dark: boolean; // 闇取引 (半額)
  bought: string[];
  then: "map" | "finale" | "event";
  arrival?: { title: string; text: string }; // 店が開く前に会話窓で見せる、商人が来る台詞
};

export type EndingView = {
  family: EndingFamilyId;
  familyTitle: string;
  category: EndingCategory;
  title: string;
  text: string;
  keyChoice: string;
  baseFamily?: EndingFamilyId; // 隠しエンディングのとき、その下にある元の系列
};

export type GameState = {
  v: 2;
  lang: Lang;
  worldId: string;
  characterId: PlayableId;
  rng: number;
  /** 몇 번째 시작 장면인가 (없으면 첫 번째. 예전 저장분) */
  openingVariant?: number;
  turn: number; // 書いた物語の場面の数 (戦闘ラウンド・商店は数えない)
  day: number; // 1〜6
  tier: 1 | 2 | 3 | 4 | 5 | 6; // 1〜5 = マップの段階、6 = 王都
  phase: Phase;
  pending: Pending;
  seg: Segment;
  queuedSeg: Segment | null; // 性向イベントの後に始まるマップの事件
  hp: number;
  mind: number;
  gold: number;
  alignment: number; // -100〜100
  alignPassed: number[];
  pendingAlign: string[];
  equip: { weapon: string | null; armor: string | null; accessory: string | null };
  gear: string[]; // 持っている装備 (装備中も含む)
  bag: string[]; // 消耗品 (最大5)
  buffs: { whet: boolean; smoke: boolean; torch: boolean; salt?: boolean };
  omens: number; // 悪魔の兆し
  campNote?: string; // 野営の一文 (次の商人の台詞か、次の場面の頭に出す)
  merchantNext?: boolean; // 事件のあとロッコが来る (前の場面で匂わせる)
  flags: Record<string, boolean>;
  npcs: Record<string, NpcRel>;
  extras: { id: string; name: string; desc: string }[]; // AI が登録した名前のない端役
  visited: string[];
  seenEvents: string[];
  history: { day: number; map: string; event: string; outcome: OutcomeId | null }[];
  merchantMiss: number;
  /** マップに着いた直後 (次の場面で到着の経緯を描く) */
  arrived?: boolean;
  shop: ShopState | null;
  combat: CombatState | null;
  lastCombat: { enemy: string; result: "win" | "flee" | "lose"; rounds: number; revived: string | null } | null;
  revived: string | null; // 使った復活の条件
  improvGold: number; // このマップで AI が渡した金貨
  summary: string;
  recent: SceneRecord[];
  choices: Choice[];
  keyChoices: { turn: number; text: string }[];
  knows: string[];
  progress: number; // 0〜100
  finale: {
    route: "baren" | "drain" | "pass" | "pass_fail" | "force" | null;
    tower: "key" | "fight" | "skipped" | null;
    reunion?: Partial<Record<ReunionSlot, Reunion | null>>; // 席ごとに出た人物 (決めたら変えない)
  };
  introduced?: string[]; // 主人公が名前を知った人物 (初めて会う場面では名前から出さない)
  /** 名前がまだ場面に出ていない初対面の人物 (一度だけ次の場面へ持ち越す) */
  introPending?: string[];
  memories?: Record<string, { id: string; text: string; day: number }[]>; // 人物ごとの記憶カード (コードだけが書く)
  memSeq?: number; // 記憶の通し番号
  memoryOff?: boolean; // 記憶カードを使わない (元の版の動き)
  bonds?: Record<string, Bond>; // 出会った人物との縁 (事件が終わるたびに記録)
  companion?: Companion; // 1人プレイの AI の相棒 (古い状態にはない)
  endReason: EndReason | null;
  ending: EndingView | null;
  ended: boolean;
};

export type EndReason = "boss_win" | "boss_flee" | "down" | "entry_fail" | "turn_limit";

export type ChangeView = { label: string; reason: string; tone: "up" | "down" | "info" };

export type TurnView = {
  scene: string; // 今回書かれた場面 (なければ "")
  changes: ChangeView[];
  combatLog: string[]; // 今回の戦闘ラウンドのログ
  demo: boolean;
  model?: string | null;
};

export type ServerResponse = { state: GameState; sig: string; view: TurnView };

export type Action =
  | { type: "choose"; choiceId: string }
  | { type: "continue" }
  | { type: "combat"; move: CombatMove }
  | { type: "buy"; itemId: string }
  | { type: "sell"; itemId: string }
  | { type: "leave_shop" }
  | { type: "equip"; itemId: string }
  | { type: "use"; itemId: string }
  | { type: "give"; itemId: string };
