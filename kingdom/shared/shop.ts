// 商人ロッコ・装備・消耗品。AI は呼ばない。

import { TIERS } from "./data/enemies";
import { BAG_MAX, item, ITEMS, type ItemDef, type Rarity } from "./data/items";
import { chance, pick, weighted, type Rng } from "./rng";
import { derived } from "./rules";
import { giveToAlly } from "./companion";
import type { GameState, ShopState } from "./types";

const RARITIES: Rarity[] = ["common", "rare", "epic", "legendary"];
export const MERCHANT_CHANCE = 40;

/** 事件の後に商人が現れるか (2マップ続けて会えなければ必ず現れる) */
export function rollMerchant(s: GameState, rng: Rng): boolean {
  const hit = s.merchantMiss >= 2 || chance(rng, MERCHANT_CHANCE);
  s.merchantMiss = hit ? 0 : s.merchantMiss + 1;
  return hit;
}

function usable(s: GameState, it: ItemDef) {
  return !it.user || it.user === s.characterId;
}

/** 店に並べてよい装備: プレイヤーが使えるもの、または相棒に渡せる武器 */
function stockable(s: GameState, it: ItemDef) {
  const c = s.companion;
  return usable(s, it) || (!!c && c.joined && !c.left && it.user === c.id);
}

function price(s: GameState, it: ItemDef, half: boolean) {
  const disc = derived(s).discount;
  return Math.max(1, Math.round(it.price * (half ? 0.5 : 1) * (1 - disc / 100)));
}

/** 店に並ぶ品物の数と、そのうち必ず入る消耗品の数 */
export const SHOP_SIZE = 6;
export const SHOP_CONSUMABLES = 2;

/** 品物6つ (2つは必ず消耗品)。等級は段階ごとの確率で決まる */
export function makeShop(s: GameState, rng: Rng, then: ShopState["then"]): ShopState {
  const probs = TIERS[s.tier].shop;
  const stock: string[] = [];
  const pickOf = (pool: ItemDef[]) => {
    const fresh = pool.filter((x) => !stock.includes(x.id));
    return fresh.length ? pick(rng, fresh) : null;
  };
  const rarity = () => weighted(rng, RARITIES.map((r, i) => ({ item: r, weight: probs[i] }))) ?? "common";
  const cons = ITEMS.filter((x) => x.inShop && x.slot === "consumable");
  for (let tries = 0; stock.length < SHOP_CONSUMABLES && tries < 20; tries++) {
    const r = rarity();
    const it = pickOf(cons.filter((x) => x.rarity === r)) ?? pickOf(cons.filter((x) => x.rarity === "common"));
    if (it) stock.push(it.id);
  }
  const gear = ITEMS.filter((x) => x.inShop && x.slot !== "consumable" && stockable(s, x));
  for (let tries = 0; stock.length < SHOP_SIZE && tries < 40; tries++) {
    const r = rarity();
    const it = pickOf([...gear, ...cons].filter((x) => x.rarity === r));
    if (it) stock.push(it.id);
  }
  // 돈 쓸 곳: 3단계부터는 좋은 장비가 적어도 하나, 즉위식 전날에는 전설 장비 하나와 증거가 더 놓인다
  const owned = (x: ItemDef) => s.gear.includes(x.id) || stock.includes(x.id);
  const mine = gear.filter((x) => usable(s, x) && !owned(x));
  if (s.tier >= 3 && !stock.some((id) => item(id).slot !== "consumable" && ["epic", "legendary"].includes(item(id).rarity))) {
    const it = mine.filter((x) => x.rarity === "epic");
    if (it.length) stock.push(pick(rng, it).id);
  }
  if (then === "finale") {
    const it = mine.filter((x) => x.rarity === "legendary" && !stock.includes(x.id));
    if (it.length) stock.push(pick(rng, it).id);
    const f = s.flags;
    // 이미 확실한 증거 (재의 계약서) 가 있으면 팔지 않는다
    if (!f.treaty_proof) {
      if (!f.regent_order) stock.push("info_order");
      if (!f.spy_confession && !f.black_roster) stock.push("info_roster");
    }
  }
  return { stock: stock.map((id) => ({ item: id, price: price(s, item(id), false) })), dark: false, bought: [], then, arrival: merchantArrival(s, then, false) };
}

/** 闇取引: レア〜エピックの装備2つを半額で */
export function makeDarkShop(s: GameState, rng: Rng, then: ShopState["then"]): ShopState {
  const pool = ITEMS.filter((x) => x.inShop && x.slot !== "consumable" && stockable(s, x) && (x.rarity === "rare" || x.rarity === "epic"));
  const stock: string[] = [];
  for (let tries = 0; stock.length < 2 && tries < 20; tries++) {
    const it = pick(rng, pool);
    if (!stock.includes(it.id)) stock.push(it.id);
  }
  return { stock: stock.map((id) => ({ item: id, price: price(s, item(id), true) })), dark: true, bought: [], then, arrival: merchantArrival(s, then, true) };
}

/** 店が開く前の台詞。ロッコは初めてなら名乗り、2回目からは名前で出る */
export function merchantArrival(s: GameState, then: ShopState["then"], dark: boolean): { title: string; text: string } {
  const a = merchantArrivalBody(s, then, dark);
  // 直前の野営の一文があれば、商人の台詞の前に置く
  if (s.campNote) {
    a.text = `${s.campNote}\n${a.text}`;
    s.campNote = undefined;
  }
  return a;
}

function merchantArrivalBody(s: GameState, then: ShopState["then"], dark: boolean): { title: string; text: string } {
  const ja = s.lang === "ja";
  if (dark) {
    return ja
      ? { title: "闇の行商", text: "物陰から、外套の襟を立てた男が手招きする。荷を解くと、紋章を削り取った武具が並んでいた。" }
      : { title: "뒷골목 행상", text: "그늘에서 외투 깃을 세운 남자가 손짓한다. 보따리를 풀자 문장을 깎아 낸 무구들이 나온다." };
  }
  const known = (s.introduced ?? []).includes("roko");
  if (!known) s.introduced = [...(s.introduced ?? []), "roko"];
  const title = ja ? "流れの商人" : "떠돌이 상인";
  if (then === "finale") {
    return ja
      ? { title, text: known ? "王都の城門が見える丘で、ロッコの荷車が待っていた。「最後の買い物でさぁ、旦那。悔いのないように」" : "王都の城門が見える丘に、鈴をつけた荷車が止まっている。「おいらは流れの商人ロッコでさぁ。最後の買い物、悔いのないように」" }
      : { title, text: known ? "왕도 성문이 보이는 언덕에서 로코의 짐수레가 기다리고 있었다. \"마지막 장보기입죠, 나리. 후회 없도록 고르십쇼.\"" : "왕도 성문이 보이는 언덕에 방울 달린 짐수레가 서 있다. \"이 몸은 떠돌이 상인 로코입죠. 마지막 장보기, 후회 없도록 고르십쇼.\"" };
  }
  return ja
    ? { title, text: known ? "聞き覚えのある鈴の音が近づいてくる。ロッコが荷車の上から手を振った。「旦那、まだご無事で！ 新しい品が入ってるんでさぁ」" : "道の向こうから、鈴の音と荷車の軋みが近づいてくる。荷を山ほど積んだ小男が、帽子を取って頭を下げた。「おいらは流れの商人ロッコでさぁ。旦那、ちょいと見ていきなせぇ」" }
    : { title, text: known ? "귀에 익은 방울 소리가 가까워진다. 로코가 짐수레 위에서 손을 흔든다. \"나리, 무사하셨습죠! 새 물건 들어왔습니다요.\"" : "길 저편에서 방울 소리와 짐수레 삐걱임이 다가온다. 짐을 산더미처럼 실은 작은 남자가 모자를 벗고 고개를 숙인다. \"이 몸은 떠돌이 상인 로코입죠. 나리, 잠깐 구경하고 가십쇼.\"" };
}

export type GiveResult = "ok" | "bag_full";

/** 品物を手に入れる (装備は持ち物に、消耗品は鞄に)。空いている装備欄には自動で装備する */
export function giveItem(s: GameState, id: string): GiveResult {
  const it = item(id);
  if (it.slot === "consumable") {
    if (s.bag.length >= BAG_MAX) return "bag_full";
    s.bag.push(id);
    return "ok";
  }
  if (!s.gear.includes(id)) s.gear.push(id);
  if (it.mindOnGet) s.mind = Math.max(1, s.mind - it.mindOnGet);
  const slot = it.slot as "weapon" | "armor" | "accessory";
  if (!s.equip[slot] && usable(s, it)) equip(s, id);
  return "ok";
}

export type BuyResult = "ok" | "no_gold" | "bag_full" | "not_in_stock" | "sold";

export function buy(s: GameState, id: string): BuyResult {
  const shop = s.shop;
  const entry = shop?.stock.find((x) => x.item === id);
  if (!shop || !entry) return "not_in_stock";
  if (shop.bought.includes(id) && (item(id).slot !== "consumable" || item(id).flag)) return "sold";
  if (s.gold < entry.price) return "no_gold";
  const flag = item(id).flag;
  if (flag) {
    // 증거는 가방에 넣지 않고 단서로 남긴다
    s.gold -= entry.price;
    shop.bought.push(id);
    s.flags[flag] = true;
    return "ok";
  }
  if (item(id).slot === "consumable" && s.bag.length >= BAG_MAX) return "bag_full";
  s.gold -= entry.price;
  shop.bought.push(id);
  giveItem(s, id);
  // 相棒の武器はプレイヤーには使えないので、そのまま相棒に渡す
  const c = s.companion;
  if (c && item(id).user === c.id) giveToAlly(s, id);
  return "ok";
}

/** 売り値: 値段の半分 (売っていない品は等級の目安から) */
const RARITY_VALUE: Record<Rarity, number> = { common: 30, rare: 70, epic: 150, legendary: 300 };
export function sellPrice(id: string): number {
  const it = item(id);
  return Math.max(5, Math.round((it.price || RARITY_VALUE[it.rarity]) * 0.5));
}

/** 持ち物の装備を売る (装備中なら外れる)。消耗品と相棒に渡した装備は売れない */
export function sell(s: GameState, id: string): number | null {
  const it = item(id);
  if (!s.shop || it.slot === "consumable" || !s.gear.includes(id)) return null;
  const slot = it.slot as "weapon" | "armor" | "accessory";
  if (s.equip[slot] === id) s.equip[slot] = null;
  s.gear.splice(s.gear.indexOf(id), 1);
  const g = sellPrice(id);
  s.gold += g;
  s.hp = Math.min(s.hp, derived(s).maxHp);
  return g;
}

/** 装備する (同じ欄の装備は持ち物に戻る)。体力の上限が変わったら合わせる */
export function equip(s: GameState, id: string): boolean {
  const it = item(id);
  if (it.slot === "consumable" || !s.gear.includes(id) || !usable(s, it)) return false;
  s.equip[it.slot] = id;
  s.hp = Math.min(s.hp, derived(s).maxHp);
  return true;
}

/** 消耗品を使う (戦闘中は使えない) */
export function useItem(s: GameState, id: string): boolean {
  const i = s.bag.indexOf(id);
  if (i < 0 || s.phase === "combat") return false;
  const it = item(id);
  if (it.holyWater) return false; // 戦闘中にだけ使う
  const max = derived(s).maxHp;
  if (it.heal) s.hp = Math.min(max, s.hp + it.heal);
  if (it.mind) s.mind = Math.min(100, s.mind + it.mind);
  if (it.full) {
    s.hp = max;
    s.mind = 100;
  }
  if (it.smoke) s.buffs.smoke = true;
  if (it.whet) s.buffs.whet = true;
  if (it.torch) s.buffs.torch = true;
  if (it.salt) s.buffs.salt = true;
  s.bag.splice(i, 1);
  return true;
}
