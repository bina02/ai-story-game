// 미리 쓴 글로 장면과 엔딩을 만든다 (AI 를 부르지 않는다).
// 무슨 일이 일어나는지 (결과·싸움·선택지) 는 shared/game.ts 가 정하고, 여기서는 그에 맞는 글을 골라 잇는다.

import { allyActive, mood } from "../companion";
import { eventDef } from "../data/events";
import { midBoss } from "../data/midbosses";
import { V2 } from "../data/eventsV2";
import { bChoice } from "../deep";
import type { Lang } from "../i18n";
import type { EndingBrief, EndingProposal, ProposedChoice, SceneBrief, TurnProposal } from "../proposal";
import { bondList, reunionAt } from "../reunion";
import type { GameState, ReunionSlot } from "../types";
import { JA } from "./ja";
import { KO } from "./ko";
import { render } from "./render";
import type { EventStory, StoryPack } from "./types";

export const PACKS: Record<Lang, StoryPack> = { ja: JA, ko: KO };

const GOOD_END = (o: string | null) => !!o && !["fail", "flee", "betray", "refuse"].includes(o);

function rot(list: string[], s: GameState, salt = 0): string {
  return list.length ? list[(s.turn + salt) % list.length] : "";
}

/** 동료가 선택지 직전에 건네는 한마디 */
function preferLine(P: StoryPack, s: GameState, b: SceneBrief): string {
  if (b.prefer === undefined || !allyActive(s)) return "";
  const id = s.companion!.id;
  if (b.prefer === null) return rot(P.noPrefer[id], s);
  return rot(P.prefer[id][mood(s.companion!.trust)], s).replace("{x}", b.prefer);
}

function reunionLine(P: StoryPack, s: GameState, slot: ReunionSlot): string {
  const r = reunionAt(s, slot);
  if (!r) return "";
  return (slot === "throne" && r.id === "rou" ? P.reunion["rou.throne"] : P.reunion[`${r.id}.${r.kind}`]) ?? "";
}

/** 아직 글이 없는 사건은 뼈대 글 (도입·반전·여운) 을 그대로 쓴다 */
function skeleton(evId: string, lang: Lang): EventStory {
  const ev = eventDef(evId);
  const v = V2[evId];
  const t = v ? v.twist[lang] : "";
  return {
    intro: `${ev.premise[lang]} ${v ? v.hook[lang] : ""}`,
    a: [t, t, t],
    decide: "",
    b: [],
    after: v ? v.after[lang] : "",
  };
}

export function eventStory(evId: string, lang: Lang): EventStory {
  return PACKS[lang].events[evId] ?? skeleton(evId, lang);
}

/** 선택지의 글을 주인공·동료에 맞춰 바꾼 것 (없으면 null → 원래 글) */
export function storyLabel(s: GameState, evId: string, which: "a" | "b", i: number): string | null {
  const st = PACKS[s.lang].events[evId];
  const raw = (which === "a" ? st?.aLabel : st?.bLabel)?.[i];
  if (!raw) return null;
  return render(raw, s) || null;
}

/** 싸움 직전에 대화창으로 보여 주는 글 (없으면 null → 적마다의 기본 글) */
export function fightLine(s: GameState): string | null {
  const sg = s.seg;
  if (sg.kind !== "event") return null;
  const st = PACKS[s.lang].events[sg.id];
  if (sg.bPick !== undefined) return st?.fightB ? render(st.fightB, s) : null;
  const f = st?.fight;
  if (!f) return null;
  if (typeof f === "string") return render(f, s);
  const i = sg.approach ? ["front", "probe", "wile"].indexOf(sg.approach) : 0;
  return render(f[Math.max(0, i)], s);
}

function eventScene(P: StoryPack, s: GameState, b: SceneBrief, parts: string[]) {
  const sg = s.seg;
  const st = eventStory(sg.id, s.lang);
  const status = sg.combat?.status ?? "none";
  const label = b.outcomeLabel ? `${b.outcomeLabel}.` : "";

  // 배신의 싸움이 끝난 뒤 (장면이 하나 늘어난다)
  if (b.isConclusion && b.outcome === "betray" && b.lastCombat) {
    parts.push(b.lastCombat.result === "win" ? P.betrayEnd.win : P.betrayEnd.flee);
    return;
  }
  if (b.isConclusion || b.outcome === "betray") {
    const k = sg.bPick;
    const opt = k !== undefined ? bChoice(sg.id, k) : undefined;
    const out = b.outcome ?? "";
    if ((status === "fled" || status === "lost") && st.fled) parts.push(st.fled);
    else if (k === undefined || !st.b[k]) parts.push(st.out?.[out as keyof typeof st.out] ?? label);
    else if (opt?.outcome && opt.outcome !== out) parts.push(st.out?.[out as keyof typeof st.out] ?? label);
    else {
      parts.push(st.b[k]);
      if (!opt?.outcome) parts.push(st.out?.[out as keyof typeof st.out] ?? "");
      if (GOOD_END(out) && st.after) parts.push(st.after);
    }
    return;
  }
  switch (sg.step) {
    case 1:
      parts.push(st.intro);
      break;
    case 2:
      // 동료의 조언은 결단 (선택 B) 앞에서만 한다. 선택 A 앞에서까지 하면 한 판에 열 번 가까이 같은 꼴의 말이 나온다
      if (st.ask) parts.push(st.ask);
      break;
    case 3: {
      const i = Math.max(0, ["front", "probe", "wile"].indexOf(sg.approach ?? "front"));
      parts.push(st.a[i]);
      break;
    }
    default:
      if (b.lastCombat) parts.push(rot(P.combat.win, s));
      parts.push(st.decide);
      if (b.tags.includes("hidden")) parts.push(rot(P.hiddenHint, s));
      parts.push(preferLine(P, s, b));
  }
}

export function scriptTurn(s: GameState, b: SceneBrief): TurnProposal {
  const P = PACKS[s.lang];
  const sg = s.seg;
  const f = P.finale;
  const parts: string[] = [];
  let choices: ProposedChoice[] = [];
  if (b.campNote) parts.push(b.campNote);
  if (b.tags.includes("arrived") && sg.map && P.arrive[sg.map]) parts.push(P.arrive[sg.map]);

  switch (sg.kind) {
    case "opening": {
      const list = P.opening[s.characterId];
      const o = list[(s.openingVariant ?? 0) % list.length];
      if (b.isConclusion) parts.push(o.escaped);
      else if (sg.step === 1) {
        parts.push(o.intro);
        const tags = ["careful", "social", "bold"] as const;
        choices = o.choices.map((text, i) => ({ text, tag: tags[i], action: "move", target: "none", moral: "neutral", moral_size: "small", starts_combat: false }));
      } else {
        const i = Math.max(0, o.choices.indexOf(b.choiceText ?? ""));
        parts.push(o.result[i]);
      }
      break;
    }
    case "meeting":
      if (b.isConclusion) {
        parts.push(P.meeting.after);
        const path = s.companion?.path;
        if (path) {
          // 동료가 겪은 하루: 사건 제목이나 기록 문장이 아니라, 들은 이야기로 쓴다
          const good = ["success", "cooperate", "found", "half", "win"].includes(path.outcome);
          parts.push(P.meeting.memo.replace("{path}", P.meeting.path[path.event] ?? "").replace("{tail}", good ? P.meeting.pathGood : P.meeting.pathBad).replace(/ {2,}/g, " "));
        }
      } else parts.push(P.meeting.intro);
      break;
    case "midboss": {
      const m = P.midboss[sg.id];
      const def = midBoss(sg.id);
      if (!b.isConclusion) parts.push(m?.intro ?? def?.intro[s.lang] ?? b.premise);
      else {
        const won = sg.combat?.status === "won";
        const t = Math.min(s.tier, 5) - 1;
        // 중간 보스가 없는 단계: 싸움 없이 그 땅을 떠나 밤을 맞는다
        if (sg.quiet) parts.push(P.camp.road[t === 0 ? 0 : 1] ?? "");
        else parts.push(won ? (m?.win ?? def?.after[s.lang] ?? "") : (m?.fled ?? rot(P.combat.flee, s)));
        if (b.tags.includes("blackhand")) {
          const n = Object.keys(s.flags).filter((k) => k.startsWith("down_mb_") && s.flags[k]).length;
          parts.push(P.blackhandDown[Math.max(0, n - 1) % P.blackhandDown.length]);
        }
        if (b.tags.includes("leave")) parts.push(P.camp.leave);
        if (b.tags.includes("camp")) parts.push(P.camp.night[t % P.camp.night.length]);
        else if (sg.quiet && !b.tags.includes("leave")) parts.push(P.camp.alone);
        if (b.tags.includes("confess")) parts.push(P.camp.confess);
      }
      break;
    }
    case "align":
      if (sg.step === 1) parts.push(P.simple[sg.id] ?? b.premise);
      break;
    case "event":
      if (!V2[sg.id]) {
        if (sg.step === 1) parts.push(P.simple[sg.id] ?? b.premise, P.quietSigns[Math.min(s.tier, 5) - 1] ?? "");
      } else eventScene(P, s, b, parts);
      break;
    case "interlude":
      parts.push(P.interlude);
      break;
    case "entry": {
      const route = s.finale.route ?? "force";
      parts.push(f[`route_${route}`], reunionLine(P, s, route === "drain" ? "drain" : "gate"));
      if (b.combatNext) parts.push(f[route === "drain" ? "drain_hound" : "gate_fight"]);
      else parts.push(f.choose);
      break;
    }
    case "inside":
      parts.push(f[s.finale.route === "drain" ? "inside_drain" : "inside_gate"], f.choose);
      break;
    case "tower":
      parts.push(f.tower, b.tags.includes("tower_key") ? f.tower_key : "", reunionLine(P, s, "tower"), f.tower_knight);
      break;
    case "throne":
      if (sg.id === "knight") parts.push(b.lastCombat ? f.throne_after_tower_flee : f.throne_enter, f.eclipse, f.throne_knight);
      else if (sg.id === "volg") {
        if (b.tags.includes("tower_win")) parts.push(f.tower_win);
        if (b.lastCombat?.result === "win" && !b.tags.includes("tower_win")) parts.push(f.knight_down);
        else parts.push(f.throne_enter);
        // 대전에서 재의 기사와 먼저 싸웠다면 일식은 이미 그 장면에서 시작됐다 (같은 문장을 두 번 쓰지 않는다)
        if (!(b.lastCombat?.result === "win" && !b.tags.includes("tower_win"))) parts.push(f.eclipse);
        for (const t of ["evidence_strong", "evidence_weak", "evidence_none", "king", "heir", "ada", "rine", "sera_letter", "rebels", "knights"]) if (b.tags.includes(t)) parts.push(f[t]);
        parts.push(reunionLine(P, s, "throne"));
        for (const t of ["volg_note", "volg_letter"]) if (b.tags.includes(t)) parts.push(f[t]);
        parts.push(f.volg_rise);
      } else if (sg.id === "seal") {
        parts.push(s.flags.volg_thanks ? f.volg_thanks : f.volg_fall, s.flags.king_rescued ? f.seal_hint : f.seal_broken);
      } else {
        parts.push(s.flags.king_rescued ? f.abyss : f.abyss_full);
        for (const t of ["heal_king", "heal_mira", "heal_none"]) if (b.tags.includes(t)) parts.push(f[t]);
      }
      break;
  }
  if (b.lastCombat?.revived) parts.push(P.combat.revived);
  if (b.tags.includes("merchant") && (b.isConclusion || sg.kind === "interlude")) parts.push(P.merchant[sg.kind === "interlude" ? P.merchant.length - 1 : (Math.min(s.tier, 5) - 1) % P.merchant.length]);
  const scene = render(parts.filter(Boolean).join("\n"), s);
  return { scene, mentions: [], state_changes: [], choices, summary_update: null };
}

export function scriptEnding(s: GameState, b: EndingBrief): EndingProposal {
  const P = PACKS[s.lang];
  const pickText = (id: string): string => {
    const e = P.endings[id as keyof typeof P.endings];
    if (!e) return b.skeleton;
    if (typeof e === "string") return e;
    return (b.reasonId ? e[b.reasonId] : undefined) ?? e.default;
  };
  const parts: string[] = [pickText(b.family)];
  if (b.base && b.base !== b.family && P.coda[b.base as keyof typeof P.coda]) parts.push(P.coda[b.base as keyof typeof P.coda]!);
  const bonds = bondList(s)
    .map((x) => P.bonds[x.id]?.[x.bond] ?? "")
    .filter(Boolean);
  const tail = [...bonds, ...(b.afterLines ?? [])];
  if (b.pickaxe) tail.push(P.pickaxe);
  const text = [render(parts.join("\n\n"), s), ...(tail.length ? [render(tail.join("\n"), s)] : [])].join("\n\n");
  return { title: b.familyTitle, text, key_choice: s.keyChoices[s.keyChoices.length - 1]?.text ?? "" };
}
