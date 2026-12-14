// アイテムの正史。AI はアイテムを作ったり渡したりできない (商人と事件の結果だけで手に入る)。

import type { L } from "../i18n";

export type Rarity = "common" | "rare" | "epic" | "legendary";
export type Slot = "weapon" | "armor" | "accessory" | "consumable";

export type ItemDef = {
  id: string;
  name: L;
  rarity: Rarity;
  slot: Slot;
  price: number;
  inShop: boolean; // false = 性向イベント専用
  user?: "rian" | "mira"; // 武器の使い手 (剣・短剣・斧はリアン、杖はミラ)
  atk?: number;
  def?: number;
  hit?: number; // 命中率 (%)
  crit?: number; // 会心率 (%)
  flee?: number; // 逃走成功率 (%)
  maxHp?: number;
  mindSave?: boolean; // 精神力が減る量 -30%
  goldBonus?: number; // 敵からの金貨 (%)
  discount?: number; // ロッコの値段 (%)
  revive?: boolean; // 倒れたとき一度だけ復活
  spellCost?: number; // 魔法の精神力消費
  bossGuard?: number; // ボスから受ける被害 (%)
  mindOnGet?: number; // 手に入れたとき精神力が減る
  // 消耗品
  heal?: number;
  mind?: number;
  full?: boolean;
  smoke?: boolean; // 次の戦闘の最初の逃走は必ず成功
  whet?: boolean; // 次の戦闘で攻撃力 +3
  torch?: boolean; // 暗い場所の発見事件で被害を半分に
  holy?: number; // 悪魔の系統の敵への攻撃 +
  salt?: boolean; // 次の戦闘で、悪魔の系統の敵の最初の攻撃を防ぐ
  holyWater?: number; // 戦闘中に使う: 悪魔の系統の敵に防御無視の被害
  // 로코가 즉위식 전날에만 파는 증거: 사면 가방에 들어가지 않고 단서 (flag) 가 된다
  flag?: string;
  note?: L;
};

const n = (ja: string, ko: string): L => ({ ja, ko });

export const ITEMS: ItemDef[] = [
  // 武器: 剣 (バランス)
  { id: "iron_sword", name: n("鉄の剣", "철검"), rarity: "common", slot: "weapon", user: "rian", atk: 2, price: 25, inShop: true },
  { id: "knight_longsword", name: n("騎士の長剣", "기사의 장검"), rarity: "rare", slot: "weapon", user: "rian", atk: 4, price: 70, inShop: true },
  { id: "eagle_sword", name: n("鷲紋の剣", "독수리 문장의 검"), rarity: "epic", slot: "weapon", user: "rian", atk: 7, price: 165, inShop: true },
  { id: "royal_blade", name: n("王家の宝剣", "왕가의 보검"), rarity: "legendary", slot: "weapon", user: "rian", atk: 11, price: 360, inShop: true },
  // 短剣 (会心)
  { id: "travel_dagger", name: n("旅の短剣", "여행자의 단검"), rarity: "common", slot: "weapon", user: "rian", atk: 1, crit: 5, price: 25, inShop: true },
  { id: "shadow_dagger", name: n("影の短剣", "그림자 단검"), rarity: "rare", slot: "weapon", user: "rian", atk: 3, crit: 8, price: 70, inShop: true },
  { id: "viper_fang", name: n("毒蛇の牙", "독사의 송곳니"), rarity: "epic", slot: "weapon", user: "rian", atk: 5, crit: 12, price: 165, inShop: true },
  { id: "moon_twinblades", name: n("月影の双剣", "월영의 쌍검"), rarity: "legendary", slot: "weapon", user: "rian", atk: 8, crit: 15, price: 360, inShop: true },
  // 斧・槌 (高攻撃・低命中)
  { id: "woodcutter_axe", name: n("木こりの斧", "나무꾼의 도끼"), rarity: "common", slot: "weapon", user: "rian", atk: 3, hit: -5, price: 25, inShop: true },
  { id: "iron_hammer", name: n("鉄槌", "쇠망치"), rarity: "rare", slot: "weapon", user: "rian", atk: 6, hit: -5, price: 70, inShop: true },
  { id: "war_axe_gram", name: n("戦斧グラム", "전투 도끼 그람"), rarity: "epic", slot: "weapon", user: "rian", atk: 9, hit: -8, price: 165, inShop: true },
  { id: "giant_maul", name: n("巨人の大槌", "거인의 큰 망치"), rarity: "legendary", slot: "weapon", user: "rian", atk: 14, hit: -10, price: 360, inShop: true },
  // 杖 (ミラ専用。魔力を上げる)
  { id: "oak_staff", name: n("樫の杖", "떡갈나무 지팡이"), rarity: "common", slot: "weapon", user: "mira", atk: 2, price: 25, inShop: true },
  { id: "star_staff", name: n("星詠みの杖", "별읽기 지팡이"), rarity: "rare", slot: "weapon", user: "mira", atk: 4, price: 70, inShop: true },
  { id: "blueflame_staff", name: n("蒼炎の杖", "푸른 불꽃 지팡이"), rarity: "epic", slot: "weapon", user: "mira", atk: 7, price: 165, inShop: true },
  { id: "sage_staff", name: n("賢者の杖", "현자의 지팡이"), rarity: "legendary", slot: "weapon", user: "mira", atk: 11, spellCost: 2, price: 360, inShop: true },
  // 防具: 軽装 (逃走↑)
  { id: "leather_vest", name: n("革の胸当て", "가죽 흉갑"), rarity: "common", slot: "armor", def: 1, flee: 5, price: 22, inShop: true },
  { id: "hunter_leather", name: n("狩人の革鎧", "사냥꾼의 가죽 갑옷"), rarity: "rare", slot: "armor", def: 2, flee: 10, price: 65, inShop: true },
  { id: "shadow_cloak", name: n("影織りの外衣", "그림자 직물 외투"), rarity: "epic", slot: "armor", def: 4, flee: 10, price: 155, inShop: true },
  { id: "windspirit_robe", name: n("風精の衣", "바람 정령의 옷"), rarity: "legendary", slot: "armor", def: 6, flee: 15, price: 330, inShop: true },
  // 重装 (防御↑ 逃走↓)
  { id: "iron_armor", name: n("鉄の鎧", "철 갑옷"), rarity: "common", slot: "armor", def: 2, flee: -5, price: 28, inShop: true },
  { id: "chainmail", name: n("鎖帷子", "사슬 갑옷"), rarity: "rare", slot: "armor", def: 4, flee: -5, price: 75, inShop: true },
  { id: "heavy_knight_armor", name: n("重騎士の鎧", "중기사의 갑옷"), rarity: "epic", slot: "armor", def: 6, flee: -5, price: 175, inShop: true },
  { id: "silver_armor", name: n("白銀の鎧", "백은의 갑옷"), rarity: "legendary", slot: "armor", def: 9, flee: -5, price: 380, inShop: true },
  // 装身具
  { id: "hunter_ring", name: n("狩人の指輪", "사냥꾼의 반지"), rarity: "common", slot: "accessory", hit: 5, crit: 5, price: 30, inShop: true },
  { id: "lucky_coin", name: n("幸運のコイン", "행운의 동전"), rarity: "common", slot: "accessory", goldBonus: 20, price: 28, inShop: true },
  { id: "traveler_cloak", name: n("旅人の外套", "여행자의 외투"), rarity: "rare", slot: "accessory", flee: 15, price: 65, inShop: true },
  { id: "steel_bracelet", name: n("鋼の腕輪", "강철 팔찌"), rarity: "rare", slot: "accessory", def: 2, price: 70, inShop: true },
  { id: "focus_earring", name: n("集中の耳飾り", "집중의 귀걸이"), rarity: "rare", slot: "accessory", mindSave: true, price: 75, inShop: true },
  { id: "guard_necklace", name: n("守りの首飾り", "수호의 목걸이"), rarity: "epic", slot: "accessory", maxHp: 20, price: 160, inShop: true },
  { id: "hawk_brooch", name: n("鷹の目のブローチ", "매의 눈 브로치"), rarity: "epic", slot: "accessory", crit: 10, price: 160, inShop: true },
  { id: "merchant_seal", name: n("商人の印章", "상인의 인장"), rarity: "epic", slot: "accessory", discount: 20, price: 150, inShop: true },
  { id: "goddess_charm", name: n("女神の護符", "여신의 부적"), rarity: "legendary", slot: "accessory", revive: true, price: 320, inShop: true },
  { id: "kings_ring", name: n("王者の指輪", "왕자의 반지"), rarity: "legendary", slot: "accessory", atk: 3, def: 3, hit: 5, price: 380, inShop: true },
  // 消耗品
  { id: "potion", name: n("回復薬", "회복약"), rarity: "common", slot: "consumable", heal: 30, price: 15, inShop: true },
  { id: "ration", name: n("携帯食", "휴대 식량"), rarity: "common", slot: "consumable", heal: 15, mind: 5, price: 8, inShop: true },
  { id: "torch", name: n("松明", "횃불"), rarity: "common", slot: "consumable", torch: true, price: 10, inShop: true },
  { id: "hi_potion", name: n("上級回復薬", "상급 회복약"), rarity: "rare", slot: "consumable", heal: 60, price: 40, inShop: true },
  { id: "smelling_salts", name: n("気付け薬", "각성제"), rarity: "rare", slot: "consumable", mind: 30, price: 30, inShop: true },
  { id: "smoke_ball", name: n("煙玉", "연막탄"), rarity: "rare", slot: "consumable", smoke: true, price: 35, inShop: true },
  { id: "elixir", name: n("霊薬", "영약"), rarity: "epic", slot: "consumable", full: true, price: 120, inShop: true },
  { id: "salt_pouch", name: n("塩袋", "소금 주머니"), rarity: "common", slot: "consumable", salt: true, price: 25, inShop: true },
  { id: "holy_water", name: n("聖水", "성수"), rarity: "rare", slot: "consumable", holyWater: 20, price: 60, inShop: true },
  { id: "whetstone", name: n("研ぎ石", "숫돌"), rarity: "epic", slot: "consumable", whet: true, price: 60, inShop: true },
  // 性向イベント専用 (売っていない)
  // 国境の砦の老騎士ブラムが託す見張り台の小さな鐘 (v4)
  // 증거 (즉위식 전날의 로코에게서만 살 수 있다. 약한 증거 둘이 모이면 강한 증거가 된다)
  { id: "info_order", name: n("宰相の命令書の写し", "재상의 명령서 사본"), rarity: "epic", slot: "consumable", price: 240, inShop: false, flag: "regent_order", note: n("玉座の間で突きつける証拠になる (弱い証拠。二つそろえば強い証拠)", "대전에서 내밀 증거가 된다 (약한 증거. 둘이 모이면 강한 증거)") },
  { id: "info_roster", name: n("黒手の名簿の写し", "흑수 명부 사본"), rarity: "epic", slot: "consumable", price: 240, inShop: false, flag: "black_roster", note: n("玉座の間で突きつける証拠になる (弱い証拠。二つそろえば強い証拠)", "대전에서 내밀 증거가 된다 (약한 증거. 둘이 모이면 강한 증거)") },
  { id: "post_bell", name: n("砦の鐘", "초소의 종"), rarity: "rare", slot: "accessory", holy: 1, price: 0, inShop: false },
  { id: "dawn_sword", name: n("夜明けの聖剣", "새벽의 성검"), rarity: "legendary", slot: "weapon", atk: 12, holy: 3, price: 0, inShop: false },
  { id: "guard_armor", name: n("近衛の鎧", "근위대의 갑옷"), rarity: "epic", slot: "armor", def: 6, bossGuard: 15, price: 0, inShop: false },
  { id: "black_eagle", name: n("灰喰らいの大剣", "재 먹은 대검"), rarity: "legendary", slot: "weapon", atk: 14, mindOnGet: 20, price: 0, inShop: false },
];

export const BAG_MAX = 5;

export const RARITY_NAMES: Record<Rarity, L> = {
  common: n("コモン", "일반"),
  rare: n("レア", "레어"),
  epic: n("エピック", "에픽"),
  legendary: n("レジェンダリー", "레전더리"),
};

export function item(id: string): ItemDef {
  const it = ITEMS.find((x) => x.id === id);
  if (!it) throw new Error(`unknown item: ${id}`);
  return it;
}
export const isItem = (id: unknown): id is string => typeof id === "string" && ITEMS.some((x) => x.id === id);

/** 効果の短い説明 (画面と AI 入力で使う) */
export function itemEffect(it: ItemDef, lang: "ja" | "ko"): string {
  const J = lang === "ja";
  const p: string[] = [];
  const sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  if (it.atk) p.push(`${J ? "攻撃" : "공격"}${sign(it.atk)}`);
  if (it.def) p.push(`${J ? "防御" : "방어"}${sign(it.def)}`);
  if (it.hit) p.push(`${J ? "命中" : "명중"}${sign(it.hit)}%`);
  if (it.crit) p.push(`${J ? "会心" : "크리"}${sign(it.crit)}%`);
  if (it.flee) p.push(`${J ? "逃走" : "도망"}${sign(it.flee)}%`);
  if (it.maxHp) p.push(`${J ? "最大体力" : "최대 체력"}+${it.maxHp}`);
  if (it.mindSave) p.push(J ? "精神力の消耗-30%" : "정신력 소모 -30%");
  if (it.goldBonus) p.push(`${J ? "敵の金貨" : "적의 금화"}+${it.goldBonus}%`);
  if (it.discount) p.push(`${J ? "ロッコの値段" : "로코 가격"}-${it.discount}%`);
  if (it.revive) p.push(J ? "倒れたとき一度復活" : "쓰러지면 한 번 부활");
  if (it.spellCost) p.push(J ? `魔法の消耗${it.spellCost}` : `마법 소모 ${it.spellCost}`);
  if (it.bossGuard) p.push(J ? `ボスの被害-${it.bossGuard}%` : `보스 피해 -${it.bossGuard}%`);
  if (it.mindOnGet) p.push(J ? `入手時 精神力-${it.mindOnGet}` : `얻을 때 정신력 -${it.mindOnGet}`);
  if (it.heal) p.push(`${J ? "体力" : "체력"}+${it.heal}`);
  if (it.mind) p.push(`${J ? "精神力" : "정신력"}+${it.mind}`);
  if (it.full) p.push(J ? "体力・精神力を全回復" : "체력·정신력 전부 회복");
  if (it.smoke) p.push(J ? "次の戦闘の最初の逃走が必ず成功" : "다음 전투 첫 도망 반드시 성공");
  if (it.whet) p.push(J ? "次の戦闘で攻撃+3" : "다음 전투 공격 +3");
  if (it.torch) p.push(J ? "暗い場所の発見で被害半減" : "어두운 곳 발견 사건 피해 절반");
  if (it.holy) p.push(J ? `闇の者に攻撃+${it.holy}` : `어둠의 존재에게 공격 +${it.holy}`);
  if (it.salt) p.push(J ? "次の戦闘で闇の者の最初の攻撃を防ぐ" : "다음 전투에서 어둠의 존재의 첫 공격을 막음");
  if (it.holyWater) p.push(J ? `戦闘中に使う: 闇の者に防御無視${it.holyWater}の被害` : `전투 중 사용: 어둠의 존재에게 방어 무시 ${it.holyWater} 피해`);
  if (it.note) p.push(it.note[lang]);
  if (it.user) p.push(it.user === "mira" ? (J ? "ミラ専用" : "미라 전용") : J ? "リアン専用" : "리안 전용");
  return p.join(" / ");
}
