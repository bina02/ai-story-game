// 미리 쓴 글 (AI 없이 진행되는 이야기)의 형태.
// 글 안의 [조건:문장] 은 조건이 맞을 때만 나온다 (shared/story/render.ts).
//   R = 주인공이 리안, M = 주인공이 미라, A = 동료가 곁에 있다, S = 혼자다, +flag / -flag = 단서의 유무

import type { EndingFamilyId } from "../data/endings";
import type { OutcomeId } from "../data/events";
import type { EndReason } from "../types";

/** 지도 사건 하나 (5장면: 도입 → 선택 A → 반전 → 선택 B → 결말) */
export type EventStory = {
  /** ① 도착해서 보는 상황. 싸움으로 시작하는 사건은 싸움 직전에서 끝난다 */
  intro: string;
  /** ② 선택 A 직전 (싸움으로 시작하는 사건은 싸움에서 이긴 뒤) */
  ask?: string;
  /** ③ 선택 A (정면 / 살핀다 / 꾀) 를 그대로 실행한 결과와 드러나는 사실 */
  a: [string, string, string];
  /** ④ 선택 B 직전 */
  decide: string;
  /** ⑤ 선택 B 를 그대로 실행한 결말 (기본 선택지 순서대로, 마지막은 숨은 선택지) */
  b: string[];
  /** 선택 B 가 결과를 정하지 않을 때 덧붙이는 결과, 또는 고른 것과 다른 결과가 났을 때의 결말 */
  out?: Partial<Record<OutcomeId, string>>;
  /** 이 사건의 싸움에서 이기지 못했을 때 (도망·패배) 의 결말 */
  fled?: string;
  /** 좋은 결말 뒤에 덧붙이는 여운 */
  after?: string;
  /** 싸움이 시작되기 직전에 대화창으로 보여 주는 글 (선택 A 의 순서대로 따로 쓸 수 있다) */
  fight?: string | [string, string, string];
  /** 선택 B 를 고른 뒤에 벌어지는 싸움 (배신·거절) 직전의 글 */
  fightB?: string;
  /** 선택지의 글을 주인공·동료에 맞춰 바꿀 때 (빈 글은 원래 글 그대로) */
  aLabel?: string[];
  bLabel?: string[];
};

export type OpeningStory = { intro: string; choices: [string, string, string]; result: [string, string, string]; escaped: string };

/** 없는 글은 중간 보스 자료 (shared/data/midbosses.ts) 의 글을 쓴다 */
export type MidbossStory = { intro?: string; win?: string; fled?: string };

export type BondStory = { helped?: string; wronged?: string; none?: string };

export type StoryPack = {
  events: Record<string, EventStory>;
  /** 선악 사건·조용한 하루: 한 장면으로 끝난다 */
  simple: Record<string, string>;
  /** 조용한 하루에 덧붙이는 단계별 징조 (1~5) */
  quietSigns: string[];
  /** 지도에 도착했을 때의 첫 문장 */
  arrive: Record<string, string>;
  /** 주인공마다 시작 장면이 여러 개 있고, 판마다 하나가 뽑힌다 (GameState.openingVariant) */
  opening: { rian: OpeningStory[]; mira: OpeningStory[] };
  /** memo: 동료가 헤어져 있던 하루를 들려주는 글 ({path} = 무슨 일이었나, {tail} = 잘 풀렸나). 사건 제목이나 기록 문장을 그대로 내보이지 않는다 */
  meeting: { intro: string; after: string; memo: string; path: Record<string, string>; pathGood: string; pathBad: string };
  midboss: Record<string, MidbossStory>;
  /** 흑수 간부를 쓰러뜨렸을 때 */
  /** 여러 번 쓰러뜨릴 수 있으므로 차례대로 다른 글 */
  blackhandDown: string[];
  /** night: 단계마다 다른 밤 (1~5). road: 중간 보스가 없는 단계에서 그 땅을 떠나는 글. alone: 동료 없이 맞는 밤 */
  camp: { night: string[]; road: string[]; alone: string; leave: string; confess: string };
  /** 동료가 선택지 직전에 건네는 한마디 ({x} = 선택지). trust / normal / cold */
  prefer: { rian: Record<"trust" | "normal" | "cold", string[]>; mira: Record<"trust" | "normal" | "cold", string[]> };
  noPrefer: { rian: string[]; mira: string[] };
  hiddenHint: string[];
  combat: { win: string[]; flee: string[]; lose: string[]; revived: string };
  betrayEnd: { win: string; flee: string };
  /** 상인이 가까이 왔다는 귀띔 (단계마다 다른 글, 마지막은 즉위식 전야) */
  merchant: string[];
  interlude: string;
  finale: Record<string, string>;
  /** 최종장에서 다시 만나는 인물 (id.helped / id.wronged) */
  reunion: Record<string, string>;
  endings: Record<EndingFamilyId, string | ({ default: string } & Partial<Record<EndReason, string>>)>;
  /** 숨은 엔딩 뒤에 붙는, 원래 결말의 한 문단 */
  coda: Partial<Record<EndingFamilyId, string>>;
  /** 엔딩의 후일담: 만난 인물마다 한 문장 */
  bonds: Record<string, BondStory>;
  pickaxe: string;
};
