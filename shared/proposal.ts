// AI が返す「提案」の形と、コードが AI に渡す「この場面の条件」。
// AI は状態を直接変えず、この JSON を返すだけ。

import type { ChoiceAction, ChoiceTag, EndReason, FixedChoice, Moral } from "./types";

export const OPS = ["stat", "affinity", "flag", "register_npc", "reveal_fact"] as const;
export type Op = (typeof OPS)[number];

export type StateChange = {
  op: Op;
  target: string;
  key: string | null;
  amount: number | null;
  value: string | null;
  name: string | null;
  desc: string | null;
  reason: string;
};

export type ProposedChoice = {
  text: string;
  tag: ChoiceTag;
  action: ChoiceAction;
  target: string;
  moral: Moral;
  moral_size: "small" | "big";
  starts_combat: boolean;
};

export type DialogueLine = { speaker: string; text: string; memory_refs: string[] };

export type TurnProposal = {
  scene: string;
  /** scene の中の台詞を話し手ごとに (記憶カードの検査に使う) */
  lines?: DialogueLine[];
  mentions: { id: string; acting: boolean }[];
  state_changes: StateChange[];
  choices: ProposedChoice[];
  summary_update: string | null;
};

export type EndingProposal = { title: string; text: string; key_choice: string };

/** コードが決めた「この場面で書くこと」。AI への入力とデモの文章の両方に使う */
export type SceneBrief = {
  segKind: string;
  eventId: string | null;
  eventKind: string | null;
  title: string;
  premise: string;
  goal: string;
  place: string;
  step: number;
  total: number;
  isConclusion: boolean; // この場面で区間が終わる (選択肢は不要)
  outcomeLabel: string | null; // 終わり方 (コードが決めた結果)
  outcome: string | null;
  needsCombatChoice: boolean; // 戦闘につながる選択肢 (starts_combat) を1つ入れる
  combatNext: string | null; // この場面のあと戦闘が始まる (敵の名前)
  fixedChoices: string[] | null; // コードが選択肢を出す (AI は choices を空にする)
  fixedIds?: FixedChoice[] | null; // (AI には渡さない) 固定の選択肢の種類
  fixedMoral?: Moral[] | null; // 決断の善悪 (性向が動く)
  npcs: { id: string; name: string; role: string; speech: string; personality: string; affinity: number; betrayHint: boolean; memory?: { id: string; text: string }[]; examples?: string[]; firstMeet?: boolean }[];
  enemy: string | null;
  lastCombat: { enemy: string; result: string; rounds: number; revived: string | null } | null;
  choiceText: string | null; // 直前のプレイヤーの選択
  extra: string[]; // その他の指示 (最終章の状況など)
  /** この場面に必ず入れる描写・台詞 (AIは言い回しを整えてよい。デモはそのまま出す) */
  beats: string[];
  /** この事件だけの人物 (名前と身の上)。名前のある人物として出してよい */
  cast?: { id: string; name: string; story: string; memory?: { id: string; text: string }[]; firstMeet?: boolean }[];
  /** 同じ段階の別の場所の人物。一度だけ短く顔を出してもよい (必須ではない) */
  cameo?: { id: string; name: string; story: string; firstMeet?: boolean } | null;
  /** 미리 쓴 글이 골라 쓰는 표시 (도착함·상인이 온다·야영·증거의 세기 등) */
  tags: string[];
  /** 동료가 선택지 직전에 권하는 선택지 (null = 맡긴다, undefined = 동료의 한마디 없음) */
  prefer?: string | null;
  /** 지난밤 야영을 어떻게 보냈는지 (다음 장면 첫머리에 한 번) */
  campNote?: string;
};

/** エンディングの入力 */
export type EndingBrief = {
  family: string;
  familyTitle: string;
  category: string;
  skeleton: string;
  reason: string;
  /** 結末に必ず入れること (再会した人物の後日談など) */
  notes?: string[];
  /** 숨은 엔딩일 때, 그 밑에 있는 원래 계열 */
  base?: string;
  reasonId?: EndReason;
  /** 사건의 뒤끝으로 붙는 후일담 문장 */
  afterLines?: string[];
  /** 한스의 곡괭이를 엘나에게 건네는 장면을 넣는다 */
  pickaxe?: boolean;
};
