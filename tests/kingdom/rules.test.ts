import { describe, expect, it } from "vitest";
import { combatRound, startCombat } from "../../kingdom/shared/combat";
import { item } from "../../kingdom/shared/data/items";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { act, buildBrief, createInitialState, drawEvent, type AiPort } from "../../kingdom/shared/game";
import type { StateChange, TurnProposal } from "../../kingdom/shared/proposal";
import { betrayChance, decideFamily, derived, strongEvidence, tryRevive } from "../../kingdom/shared/rules";
import { buy, equip, giveItem, makeShop, sell, sellPrice } from "../../kingdom/shared/shop";
import { applyChanges, validateProposal } from "../../kingdom/shared/validate";

const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };
const base = { key: null, amount: null, value: null, name: null, desc: null };

describe("能力値と装備", () => {
  it("命中率は 65% + 精神力÷5 (最大90%)", () => {
    const s = createInitialState("rian", "ja", 1);
    expect(derived(s).hit).toBe(85);
    s.mind = 0;
    expect(derived(s).hit).toBe(65);
  });
  it("攻撃力・防御力は装備でだけ上がる。杖はミラ専用", () => {
    const s = createInitialState("rian", "ja", 1);
    giveItem(s, "knight_longsword");
    giveItem(s, "chainmail");
    expect(derived(s).atk).toEqual([12, 16]);
    expect(derived(s).def).toBe(6);
    giveItem(s, "oak_staff");
    expect(equip(s, "oak_staff")).toBe(false);
  });
  it("リアンの商店には杖が並ばず、1つは必ず消耗品", () => {
    for (let seed = 1; seed < 50; seed++) {
      const s = createInitialState("rian", "ja", seed);
      s.tier = 3;
      const shop = makeShop(s, { seed }, "map");
      // 3段階からは、良い装備 (エピック以上) がなければ1つ足す
      expect(shop.stock.length).toBeGreaterThanOrEqual(6);
      expect(shop.stock.length).toBeLessThanOrEqual(7);
      expect(shop.stock.some((x) => item(x.item).slot !== "consumable" && ["epic", "legendary"].includes(item(x.item).rarity))).toBe(true);
      expect(shop.stock.some((x) => item(x.item).slot === "consumable")).toBe(true);
      expect(shop.stock.some((x) => item(x.item).user === "mira")).toBe(false);
    }
  });
  it("商店では装備を半額で売れる (装備中なら外れる)。商店の外では売れない", () => {
    const s = createInitialState("rian", "ja", 1);
    const w = "iron_sword";
    s.gear.push(w);
    expect(equip(s, w)).toBe(true);
    expect(sell(s, w)).toBeNull();
    s.shop = makeShop(s, { seed: 1 }, "map");
    const gold = s.gold;
    const g = sell(s, w);
    expect(g).toBe(sellPrice(w));
    expect(s.gold).toBe(gold + g!);
    expect(s.equip.weapon).toBeNull();
    expect(s.gear).not.toContain(w);
  });
});

describe("戦闘", () => {
  it("段階で敵が強くなり、1人プレイは雑魚の体力 ×0.6・ボスは ×0.6", () => {
    const s = createInitialState("rian", "ja", 1);
    s.tier = 1;
    expect(startCombat(s, "bandit").maxHp).toBe(Math.round(30 * 1.1 * 0.6));
    s.tier = 3;
    expect(startCombat(s, "bandit").maxHp).toBe(Math.round(30 * 1.4 * 0.6));
    s.tier = 5;
    expect(startCombat(s, "bandit").maxHp).toBe(Math.round(30 * 1.8 * 0.6));
    expect(startCombat(s, "volg_demon").maxHp).toBe(Math.round(130 * 0.6));
  });
  it("ミラの攻撃は精神力を3使う", () => {
    const s = createInitialState("mira", "ja", 7);
    startCombat(s, "bandit");
    const before = s.mind;
    combatRound(s, "attack");
    expect(s.mind).toBe(before - 3);
  });
  it("煙玉があれば最初の逃走は必ず成功", () => {
    const s = createInitialState("rian", "ja", 3);
    s.buffs.smoke = true;
    startCombat(s, "spy");
    combatRound(s, "flee");
    expect(s.combat!.result).toBe("flee");
  });
  it("10ラウンドで決着がつかなければ敵が退く (ボスは時間切れにならない)", () => {
    const s = createInitialState("rian", "ja", 5);
    s.tier = 4;
    startCombat(s, "mercenary");
    s.combat!.atk = [1, 1];
    s.combat!.hp = 9999;
    for (let i = 0; i < 10; i++) combatRound(s, "attack");
    expect(s.combat!.result).toBe("flee");
    // 灰の騎士・ヴォルグは最後まで戦う (10ラウンドで「逃げた」ことになり追放の結末になっていた)
    for (const boss of ["ash_knight", "volg_demon"]) {
      const b = createInitialState("rian", "ja", 5);
      b.tier = 6;
      startCombat(b, boss);
      b.combat!.atk = [1, 1];
      b.combat!.hp = 9999;
      for (let i = 0; i < 25; i++) combatRound(b, "attack");
      expect(b.combat!.result).toBeNull();
    }
  });
  it("倒れたとき女神の護符で一度だけ復活する", () => {
    const s = createInitialState("rian", "ja", 1);
    giveItem(s, "goddess_charm");
    s.hp = 0;
    expect(tryRevive(s)).toBe("charm");
    expect(s.hp).toBe(30);
    expect(s.gear).not.toContain("goddess_charm");
    s.hp = 0;
    expect(tryRevive(s)).toBeNull();
  });
});

describe("事件と性向", () => {
  it("同じ種なら同じ事件が出る。出た事件は二度と出ない", () => {
    const s = createInitialState("rian", "ja", 1);
    const a = drawEvent(s, "old_mine", { seed: 99 }).id;
    expect(drawEvent(s, "old_mine", { seed: 99 }).id).toBe(a);
    s.seenEvents = ["mi_rescue", "mi_guide", "mi_cavein", "mi_bandits", "mi_wages", "mi_crystal"];
    expect(drawEvent(s, "old_mine", { seed: 1 }).id).toBe("quiet_day");
  });
  it("娘の居場所を知っていると救出の依頼が出やすい", () => {
    const count = (flag: boolean) => {
      let n = 0;
      for (let seed = 0; seed < 400; seed++) {
        const s = createInitialState("rian", "ja", 1);
        if (flag) s.flags.daughter_location = true;
        if (drawEvent(s, "old_mine", { seed }).id === "mi_rescue") n++;
      }
      return n;
    };
    expect(count(true)).toBeGreaterThan(count(false) * 1.5);
  });
  it("悪に傾くと裏切られやすく、善に傾くと裏切られにくい", () => {
    const s = createInitialState("rian", "ja", 1);
    expect(betrayChance(s, "gren")).toBeCloseTo(0.5);
    s.alignment = -65;
    expect(betrayChance(s, "gren")).toBeCloseTo(0.7);
    s.alignment = 35;
    expect(betrayChance(s, "gren")).toBeCloseTo(0.4);
    expect(betrayChance(s, "elna")).toBe(0);
  });
  it("悪い選択で文턱を越えると、次のマップで性向イベントが起きる", async () => {
    let s = createInitialState("rian", "ja", 1);
    s.alignment = -28;
    s.phase = "story";
    s.choices = [{ id: "x", text: "奪う", tag: "wild", action: "use", target: "none", moral: "evil", moralSize: "big", startsCombat: false }];
    s.seg.step = 1;
    s.seg.kind = "event";
    s.seg.id = "bv_pass";
    s.seg.total = 3;
    s = (await act(s, { type: "choose", choiceId: "x" }, demo)).state;
    expect(s.alignment).toBe(-38);
    expect(s.pendingAlign).toEqual(["al_evil30"]);
  });
});

describe("AI の提案の検査", () => {
  const s = createInitialState("rian", "ja", 1);
  const brief = buildBrief(createInitialState("rian", "ja", 1), null, []);
  const p = (changes: StateChange[]): TurnProposal => ({
    scene: "雨が石畳を叩いている。".repeat(10),
    mentions: [{ id: "mira", acting: true }],
    state_changes: changes,
    choices: [
      { text: "名乗り出る", tag: "bold", action: "talk", target: "none", moral: "neutral", moral_size: "small", starts_combat: false },
      { text: "隠れる", tag: "careful", action: "move", target: "none", moral: "neutral", moral_size: "small", starts_combat: false },
      { text: "手を組む", tag: "social", action: "talk", target: "mira", moral: "good", moral_size: "small", starts_combat: false },
    ],
    summary_update: null,
  });
  it("正しい提案は通る", () => {
    expect(validateProposal(s, brief, p([])).fatal).toEqual([]);
  });
  it("禁止語 (銃) や新しい名前の人物は再生成", () => {
    expect(validateProposal(s, brief, { ...p([]), scene: "銃声が響いた。".repeat(15) }).fatal.join()).toContain("銃");
    // 名前のない呼び名 (new_hero, guard) は落とすだけ。ほかの事件の名前のある人物は再生成
    expect(validateProposal(s, brief, { ...p([]), mentions: [{ id: "new_hero", acting: true }] }).fatal.length).toBe(0);
    expect(validateProposal(s, brief, { ...p([]), mentions: [{ id: "maren", acting: true }] }).fatal.length).toBe(1);
  });
  it("即興の金貨はマップごとに20まで、体力は±10まで", () => {
    const v = validateProposal(s, brief, p([
      { ...base, op: "stat", target: "player", key: "gold", amount: 50, reason: "財布を拾った" },
      { ...base, op: "stat", target: "player", key: "hp", amount: -40, reason: "転んだ" },
    ]));
    expect(v.accepted.map((c) => c.amount)).toEqual([20, -10]);
  });
  it("場面にいない人物の好感度や、ev_ 以外のフラグは捨てる", () => {
    const v = validateProposal(s, brief, p([
      { ...base, op: "affinity", target: "gren", amount: 10, reason: "笑った" },
      { ...base, op: "flag", target: "player", key: "treaty_proof", value: "true", reason: "見つけた" },
      { ...base, op: "flag", target: "player", key: "ev_door_open", value: "true", reason: "開けた" },
    ]));
    expect(v.accepted.map((c) => c.key ?? c.target)).toEqual(["ev_door_open"]);
    const s2 = structuredClone(s);
    applyChanges(s2, v.accepted);
    expect(s2.flags.treaty_proof).toBeUndefined();
  });
});

describe("エンディング系列", () => {
  const s = () => createInitialState("rian", "ja", 1);
  it("王を救い強い証拠があってボスに勝てば「王の帰還」", () => {
    const x = s();
    Object.assign(x.flags, { king_rescued: true, treaty_proof: true });
    expect(decideFamily(x, "boss_win")).toBe("kings_return");
    x.flags.imperial_debt = true; // 帝国への借りがあると証拠が一段下がる
    expect(decideFamily(x, "boss_win")).toBe("exile");
  });
  it("悪 -60 以下で黒い取引があれば「闇の王冠」", () => {
    const x = s();
    x.alignment = -70;
    x.flags.black_pact = true;
    expect(decideFamily(x, "boss_win")).toBe("dark_crown");
  });
  it("王を救えなくても王の遺言があれば「王の遺言」(ミラの告白は要らない)", () => {
    const x = s();
    Object.assign(x.flags, { heir_proof: true });
    expect(decideFamily(x, "boss_win")).toBe("hidden_prince");
  });
  it("ボスから逃げれば「二人の亡命」、倒れれば「宰相の即位」", () => {
    expect(decideFamily(s(), "boss_flee")).toBe("exile");
    expect(decideFamily(s(), "down")).toBe("regent_crowned");
    expect(decideFamily(s(), "entry_fail")).toBe("regent_crowned");
  });
});

describe("修道院の告解: ミラが塔の造りを知りたい理由", () => {
  const brief = (char: "rian" | "mira", told: boolean, step = 2) => {
    const s = createInitialState(char, "ja", 5);
    if (told) s.flags.mira_tells_truth = true;
    s.seg = { kind: "event", id: "mo_confession", map: "monastery", step, total: 5, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
    return buildBrief(s, null, []);
  };
  it("アンセルムが北の塔の元告解司祭だと先に示す", () => {
    expect(brief("rian", false, 1).beats.join()).toContain("北の塔の牢");
  });
  it("リアンがまだ知らないうちは半分だけ話す", () => {
    const b = brief("rian", false);
    expect(b.beats.join()).toContain("助けたい方");
    expect(b.beats.join()).not.toContain("陛下");
  });
  it("打ち明けた後やミラで遊ぶときははっきり言う", () => {
    expect(brief("rian", true).beats.join()).toContain("陛下をお救い");
    expect(brief("mira", false).beats.join()).toContain("陛下をお救い");
  });
});

describe("15のマップと事件", () => {
  it("マップは段階ごとに3つ、計15。どのマップにも事件が3つ", async () => {
    const { MAPS } = await import("../../kingdom/shared/data/world");
    const { EVENTS } = await import("../../kingdom/shared/data/events");
    expect(MAPS.map((m) => m.tier)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5]);
    for (const m of MAPS) expect(EVENTS.filter((e) => e.map === m.id)).toHaveLength(3);
    expect(EVENTS).toHaveLength(45);
  });
  it("貴族の疑いがあれば弱い証拠1つでも強い証拠になる", async () => {
    const { strongEvidence } = await import("../../kingdom/shared/rules");
    expect(strongEvidence({ regent_order: true })).toBe(false);
    expect(strongEvidence({ regent_order: true, public_doubt: true })).toBe(true);
    expect(strongEvidence({ regent_order: true, public_doubt: true, imperial_debt: true })).toBe(false);
  });
  it("魔術師の攻撃は防御力を半分だけ受ける", () => {
    let maxDmg = 0;
    for (let seed = 1; seed < 200; seed++) {
      const s = createInitialState("rian", "ja", seed);
      s.tier = 1;
      s.gear = [];
      s.equip = { weapon: null, armor: null, accessory: null } as typeof s.equip;
      startCombat(s, "imperial_mage");
      const before = s.hp;
      combatRound(s, "attack");
      maxDmg = Math.max(maxDmg, before - s.hp);
    }
    // 攻撃 10〜14 ×0.7 (1人) = 7〜10、防御 2 の半分 1 → 最大 9、会心で 18
    expect(maxDmg).toBeGreaterThanOrEqual(9);
  });
});

describe("100판 플레이테스트 뒤의 수정", () => {
  it("즉위식 전날의 로코는 증거 두 가지를 팔고, 둘 다 사면 강한 증거가 된다", () => {
    const s = createInitialState("rian", "ko", 3);
    s.tier = 6;
    s.gold = 1000;
    s.shop = makeShop(s, { seed: 3 }, "finale");
    const ids = s.shop.stock.map((x) => x.item);
    expect(ids).toContain("info_order");
    expect(ids).toContain("info_roster");
    expect(strongEvidence(s.flags)).toBe(false);
    expect(buy(s, "info_order")).toBe("ok");
    expect(buy(s, "info_order")).toBe("sold");
    expect(buy(s, "info_roster")).toBe("ok");
    expect(s.bag).not.toContain("info_order");
    expect(strongEvidence(s.flags)).toBe(true);
    // 이미 재의 계약서가 있으면 팔지 않는다
    const t = createInitialState("rian", "ko", 3);
    t.tier = 6;
    t.flags.treaty_proof = true;
    expect(makeShop(t, { seed: 3 }, "finale").stock.some((x) => item(x.item).flag)).toBe(false);
    // 길 위의 상점에는 나오지 않는다
    const u = createInitialState("rian", "ko", 3);
    u.tier = 4;
    expect(makeShop(u, { seed: 3 }, "map").stock.some((x) => item(x.item).flag)).toBe(false);
  });
  it("악한 길을 끝까지 걸어 재상을 쓰러뜨리면 검은 왕관", () => {
    const s = createInitialState("rian", "ko", 3);
    s.alignment = -60;
    expect(decideFamily(s, "boss_win")).toBe("dark_crown");
    s.alignment = -45;
    expect(decideFamily(s, "boss_win")).not.toBe("dark_crown");
    s.alignment = -60;
    expect(decideFamily(s, "down")).toBe("regent_crowned");
  });
});
