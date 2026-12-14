// 사건의 결단 (선택 B) 에 겹치는 것:
// 1) 쉬운 정답이 없는 결단: 어느 선택지든 무언가를 잃는다 (cost 는 고르는 순간 치른다)
// 2) 살폈을 때만 열리는 숨은 선택지 (hidden): 직접 대가를 치르고 더 나은 길을 연다
// 3) 뒤끝 플래그: 짐승과의 싸움, 최종장, 결말의 후일담을 조금 바꾼다 (shared/deep.ts, shared/beasts.ts)

import type { L } from "../i18n";
import type { Effect, OutcomeId } from "./events";
import type { BOption } from "./eventsV2";

const n = (ja: string, ko: string): L => ({ ja, ko });

/** 고르는 순간 치르는 대가 (consume = 가방에서 사라지는 소모품) */
export type Cost = Effect & { consume?: string };

export type BOverride = Partial<BOption> & { cost?: Cost };

export type HiddenOption = {
  label: L;
  cost: Cost;
  outcome?: OutcomeId;
  extra?: Effect;
  replace?: Effect;
  omen?: number;
  fight?: boolean;
  betray?: number;
  needs?: { item?: string; flag?: string }; // 열리는 조건
};

export type EventV3 = { motive?: L; b: BOverride[]; hidden: HiddenOption };

export const V3: Record<string, EventV3> = {
  pv_house: {
    b: [{ cost: { hp: -10 } }, {}, {}],
    hidden: { label: n("井戸を石と塩で埋める", "우물을 돌과 소금으로 메운다"), cost: { mind: -5, gold: -10 }, outcome: "success", omen: 1, extra: { affinity: 25, flags: ["pv_moved", "pv_well", "elia_past"] } },
  },
  gr_hanna: {
    b: [{}, { cost: { gold: -15 } }],
    hidden: { label: n("教会の引き揚げ船の鉤をハンナに突きつける", "교회 인양선의 갈고리를 한나에게 들이민다"), cost: { mind: -5 }, outcome: "cooperate", betray: -100, omen: 1, extra: { flags: ["hanna_doubt"] } },
  },
  ab_mural: {
    b: [{ cost: { hp: -10 } }, { cost: { mind: -5 } }, {}],
    hidden: { label: n("拓本を取り、イルサも逃がす", "탁본을 뜨고, 이르사도 빼낸다"), cost: { hp: -10, mind: -10 }, outcome: "success", extra: { affinity: 25, flags: ["irsa_trust", "drain_route", "elia_prayer", "mural_rubbing"] } },
  },
  bf_roots: {
    b: [{ cost: { hp: -5 } }, {}],
    hidden: { label: n("空き地の人々を村人たちと会わせる", "빈터의 사람들을 마을 사람들과 만나게 한다"), cost: { mind: -10 }, omen: 1, extra: { alignment: 5, flags: ["bf_fire_stopped", "bf_reunited"] } },
  },
  cr_gillen: {
    b: [{ cost: { gold: -10 } }, { cost: { mind: -5 } }, {}],
    hidden: { label: n("鍵も密書も受け取り、ギレンを廃墟の人々の中に隠す", "열쇠와 밀서를 모두 받고, 길렌을 폐허 사람들 틈에 숨긴다"), cost: { gold: -30 }, outcome: "success", extra: { affinity: 25, flags: ["tower_key", "saint_letter", "elia_letter", "gillen_safe"] } },
  },
};
