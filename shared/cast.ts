// 事件ごとの人物 (cast) と、同じ段階の人物のカメオ出演。
// 人物は自分の段階 (マップの tier) の中でだけ場面に出る。ほかの段階には出ない (最終章の再会・後日談は別)。

import { EVENTS } from "./data/events";
import { CAST, type CastMember } from "./data/eventsV4";
import { CHARACTERS, MAPS } from "./data/world";
import type { Lang } from "./i18n";
import { chance, pick, type Rng } from "./rng";

/** カメオが出る確率 (%)。出なくてもよい。出たときにプレイヤーが「あ、あの人だ」と嬉しくなる程度 */
export const CAMEO_CHANCE = 30;

const tierOfMap = (id: string): number | null => MAPS.find((m) => m.id === id)?.tier ?? null;
const eventTier = (evId: string): number | null => {
  const e = EVENTS.find((x) => x.id === evId);
  return e ? tierOfMap(e.map) : null;
};

const ALL_CAST: { member: CastMember; event: string }[] = Object.entries(CAST).flatMap(([event, ms]) => ms.map((member) => ({ member, event })));

export function castOf(evId: string): CastMember[] {
  return CAST[evId] ?? [];
}

export function castMember(id: string): CastMember | null {
  return ALL_CAST.find((x) => x.member.id === id)?.member ?? null;
}

/** この事件の場面に、同じ段階の別の事件の人物が顔を出すか (出るならその人物の id) */
export function rollCameo(evId: string, rng: Rng): string | null {
  const tier = eventTier(evId);
  if (tier === null) return null;
  const cands = ALL_CAST.filter((x) => x.event !== evId && eventTier(x.event) === tier);
  if (!cands.length || !chance(rng, CAMEO_CHANCE)) return null;
  return pick(rng, cands).member.id;
}

/**
 * 正史の人物が属する段階 (出てくるマップの tier)。どこにでも出る人物・王都の人物・最終章だけの人物は null (制限なし)。
 * 事件の人物 (cast) は、その事件のマップの段階。
 */
export function characterTiers(id: string): Set<number> | null {
  const c = CHARACTERS.find((x) => x.id === id);
  if (c) {
    const tiers = c.maps.map(tierOfMap).filter((t): t is number => t !== null);
    return tiers.length ? new Set(tiers) : null;
  }
  const cm = ALL_CAST.find((x) => x.member.id === id);
  if (cm) {
    const t = eventTier(cm.event);
    return t === null ? null : new Set([t]);
  }
  return null;
}

export function castBrief(m: CastMember, lang: Lang) {
  return { id: m.id, name: m.name[lang], story: m.story[lang] };
}
