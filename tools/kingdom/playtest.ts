// 성향이 다른 "가상 플레이어"로 여러 판을 돌리고, 판마다 기록을 남긴다 (AI 호출 없음).
// 사용법: npx tsx tools/kingdom/playtest.ts <출력 폴더> [주인공마다 판 수 = 50] [ko|ja]
import { mkdirSync, writeFileSync } from "node:fs";
import { act, startGame } from "../../kingdom/shared/game";
import { canPlead } from "../../kingdom/shared/combat";
import { item } from "../../kingdom/shared/data/items";
import { enemy as enemyDef } from "../../kingdom/shared/data/enemies";
import { storyWriter } from "../../kingdom/shared/story/port";
import { bChoices } from "../../kingdom/shared/deep";
import type { Action, Choice, GameState } from "../../kingdom/shared/types";

const [outDir = "/tmp/pt", perHeroStr = "50", lang = "ko"] = process.argv.slice(2);
const PER = Number(perHeroStr);
mkdirSync(outDir, { recursive: true });

/** 플레이어 유형: 착한 사람 / 악당 / 탐정(살피고 숨은 선택지) / 돌격(정면, 첫 선택지, 안 도망) / 변덕(무작위, 위험하면 도망) */
const PERSONAS = ["good", "evil", "detective", "brawler", "whim"] as const;
type Persona = (typeof PERSONAS)[number];

function rnd(seed: { v: number }): number {
  seed.v = (Math.imul(seed.v, 1664525) + 1013904223) | 0;
  return (seed.v >>> 8) / 0x1000000;
}

function pickChoice(s: GameState, p: Persona, r: { v: number }): number {
  const cs = s.choices;
  const fx = cs.map((c) => c.fixed ?? "");
  const idx = (f: string) => fx.indexOf(f as never);
  const any = () => Math.floor(rnd(r) * cs.length);
  if (fx.includes("to_tower")) return p === "brawler" || p === "evil" ? idx("to_throne") : p === "whim" ? any() : idx("to_tower");
  if (fx.includes("seal_down")) return p === "brawler" ? idx("seal_face") : p === "whim" ? any() : idx("seal_down");
  if (fx.includes("camp_talk")) return p === "good" || p === "detective" ? idx("camp_talk") : p === "whim" ? any() : idx("camp_watch");
  if (fx[0] === "a0") return p === "detective" ? 1 : p === "brawler" ? 0 : p === "evil" ? 2 : any();
  if (fx[0] === "b0") {
    const by = (m: Choice["moral"]) => cs.map((c, i) => (c.moral === m ? i : -1)).filter((i) => i >= 0);
    const hidden = bChoices(s, s.seg.id).findIndex((b) => b.hidden);
    if (p === "detective" && hidden >= 0) return hidden;
    // 착한 사람은 착한 길이 없으면 나쁘지 않은 길을, 나쁜 사람은 그 반대를 고른다
    if (p === "good") { const g = by("good").length ? by("good") : by("neutral"); if (g.length) return g[Math.floor(rnd(r) * g.length)]; }
    if (p === "evil") { const e = by("evil").length ? by("evil") : by("neutral"); if (e.length) return e[Math.floor(rnd(r) * e.length)]; }
    if (p === "brawler") return 0;
    return any();
  }
  return p === "brawler" ? 0 : any();
}

function shopAction(s: GameState, p: Persona): Action {
  if (p === "brawler") return { type: "leave_shop" };
  const shop = s.shop!;
  const left = shop.stock.filter((x) => !shop.bought.includes(x.item) && x.price <= s.gold);
  const potions = s.bag.filter((x) => x === "potion" || x === "hi_potion").length;
  // 증거를 파는 날에는 증거부터 산다 (평범한 플레이어라면 그럴 것이다)
  const info = left.find((x) => item(x.item).flag);
  if (info) return { type: "buy", itemId: info.item };
  const pot = left.find((x) => item(x.item).heal && s.bag.length < 5);
  if (pot && potions < 2) return { type: "buy", itemId: pot.item };
  const score = (id: string) => { const it = item(id); return (it.atk ?? 0) * 2 + (it.def ?? 0) * 2 + (it.maxHp ?? 0) / 10 + (it.crit ?? 0) / 5 + (it.hit ?? 0) / 5; };
  let best: { item: string; gain: number } | null = null;
  for (const x of left) {
    const it = item(x.item);
    if (it.slot === "consumable" || (it.user && it.user !== s.characterId) || s.gear.includes(x.item)) continue;
    const cur = s.equip[it.slot as "weapon" | "armor" | "accessory"];
    const gain = score(x.item) - (cur ? score(cur) : 0);
    if (gain > 0 && (!best || gain > best.gain)) best = { item: x.item, gain };
  }
  if (best) return { type: "buy", itemId: best.item };
  return { type: "leave_shop" };
}

type Rec = Record<string, unknown>;

async function playOne(hero: "rian" | "mira", p: Persona, seed: number, keepText: boolean): Promise<Rec> {
  const r = { v: seed * 7919 + PERSONAS.indexOf(p) };
  let { state, view } = await startGame(hero, lang as "ko" | "ja", seed, storyWriter);
  const tr: string[] = [];
  const say = (x: string) => { if (keepText) tr.push(x); };
  const scenes: { where: string; text: string }[] = [];
  const events: Rec[] = [];
  const combats: Rec[] = [];
  let clicks = 0, continues = 0, chars = 0, shops = 0, bought = 0, potionsUsed = 0, hiddenOffered = 0, hiddenTaken = 0, minHp = 100;
  let lastSeg = "", curCombat: Rec | null = null, diedAt = "";
  const trust: number[] = [];
  for (let i = 0; i < 900 && !state.ended; i++) {
    const tag = `${state.seg.kind}:${state.seg.id}`;
    if (tag !== lastSeg) { say(`\n===== ${tag} (${state.tier}단계) 체력 ${state.hp} 정신 ${state.mind} 금화 ${state.gold} 성향 ${state.alignment} 신뢰 ${state.companion?.trust ?? "-"} =====`); lastSeg = tag; }
    if (view.scene) { say(view.scene); scenes.push({ where: tag, text: view.scene }); chars += view.scene.length; }
    if (view.changes.length) say(`  〔${view.changes.map((c) => c.label).join(" / ")}〕`);
    minHp = Math.min(minHp, state.hp);
    let a: Action;
    if (state.phase === "combat") {
      const c = state.combat!;
      if (!curCombat) { curCombat = { enemy: c.enemy, where: tag, tier: state.tier, hpStart: state.hp, foeHp: c.maxHp }; if (c.intro) say(`  ⚔ [${c.intro.title}] ${c.intro.text}`); }
      if (c.result) {
        Object.assign(curCombat, { result: c.result, rounds: c.round, hpEnd: state.hp });
        combats.push(curCombat); say(`  ⚔ ${enemyName(c.enemy)} → ${c.result} (${c.round}라운드, 체력 ${curCombat.hpStart}→${state.hp})`);
        if (c.result === "lose") diedAt = tag;
        curCombat = null; a = { type: "continue" };
      } else if (canPlead(state)) a = { type: "combat", move: "plead" };
      else if (c.demonic && state.bag.includes("holy_water")) a = { type: "combat", move: "holy" };
      else if (p !== "brawler" && !c.noFlee && !c.boss && state.hp < 25) a = { type: "combat", move: "flee" };
      else a = { type: "combat", move: "attack" };
    } else if (state.phase === "shop") {
      a = shopAction(state, p);
      if (a.type === "leave_shop") shops++; else bought++;
    } else {
      const pot = state.bag.find((x) => x === "potion" || x === "hi_potion");
      const better = state.gear.find((g) => { const it = item(g); return it.slot !== "consumable" && (!it.user || it.user === hero) && state.equip[it.slot as "weapon"] !== g && ((it.atk ?? 0) + (it.def ?? 0)) > (state.equip[it.slot as "weapon"] ? (item(state.equip[it.slot as "weapon"]!).atk ?? 0) + (item(state.equip[it.slot as "weapon"]!).def ?? 0) : -1); });
      if (p !== "brawler" && pot && state.hp <= 55) { a = { type: "use", itemId: pot }; potionsUsed++; }
      else if (better) a = { type: "equip", itemId: better };
      else if (state.choices.length) {
        const k = pickChoice(state, p, r);
        const c = state.choices[k];
        say(state.choices.map((x, j) => `  ${j === k ? "▶" : "・"} ${x.text}`).join("\n"));
        if (c.fixed?.startsWith("b") && state.seg.kind === "event") {
          const hid = bChoices(state, state.seg.id).findIndex((b) => b.hidden);
          if (hid >= 0) hiddenOffered++;
          if (hid === k) hiddenTaken++;
          events.push({ id: state.seg.id, tier: state.tier, a: state.seg.approach, b: k, hidden: hid === k, n: state.choices.length });
        }
        a = { type: "choose", choiceId: c.id };
        clicks++;
      } else { say("  ▽"); a = { type: "continue" }; continues++; }
    }
    if (state.companion) trust.push(state.companion.trust);
    ({ state, view } = await act(state, a, storyWriter));
  }
  const e = state.ending;
  if (e) say(`\n===== 결말: ${e.title} (${e.family}) =====\n${e.text}`);
  // 한 판 안에서 같은 문장이 두 번 이상 나온 것 (20자 이상)
  const count = new Map<string, number>();
  for (const sc of scenes) for (const sen of new Set(sc.text.split(/(?<=[.!?。！？"」])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length >= 20))) count.set(sen, (count.get(sen) ?? 0) + 1);
  const repeats = [...count].filter(([, n]) => n >= 2).map(([t, n]) => ({ t, n }));
  const f = state.flags;
  const rec: Rec = {
    hero, persona: p, seed, opening: state.openingVariant, ended: state.ended, family: e?.family, base: e?.baseFamily ?? e?.family, reason: state.endReason, diedAt, tierAtEnd: state.tier,
    turns: state.turn, clicks, continues, chars, sceneCount: scenes.length, shops, bought, potionsUsed, hiddenOffered, hiddenTaken, minHp,
    alignment: state.alignment, trust: state.companion?.trust ?? null, trustMax: trust.length ? Math.max(...trust) : null, left: !!state.companion?.left, omens: state.omens ?? 0, gold: state.gold, hp: state.hp, revived: state.revived ?? null,
    route: state.finale?.route ?? null, tower: state.finale?.tower ?? null, king: !!f.king_rescued, bossWin: !!f.boss_win,
    flags: Object.keys(f).filter((k) => f[k]), events, combats, repeats, endingLen: e?.text.length ?? 0, equip: state.equip,
    longest: scenes.reduce((m, x) => Math.max(m, x.text.length), 0), shortest: scenes.reduce((m, x) => Math.min(m, x.text.length), 9999),
  };
  if (keepText) writeFileSync(`${outDir}/tr_${hero}_${p}_${seed}.txt`, tr.join("\n"));
  return rec;
}

function enemyName(id: string): string {
  try { return enemyDef(id).name[lang as "ko"]; } catch { return id; }
}

async function main() {
  const recs: Rec[] = [];
  for (const hero of ["rian", "mira"] as const)
    for (let i = 0; i < PER; i++) {
      const p = PERSONAS[i % PERSONAS.length];
      const seed = 1000 + i * 37 + (hero === "mira" ? 5 : 0);
      recs.push(await playOne(hero, p, seed, i < 10));
    }
  writeFileSync(`${outDir}/games.json`, JSON.stringify(recs));
  console.log(`${recs.length}판 완료 → ${outDir}/games.json`);
}
main();
