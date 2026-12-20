// 敵の正史。数値は序盤マップ基準。段階 (tier) の倍率は TIERS にある。

import type { L } from "../i18n";
import { MIDBOSS_ENEMIES } from "./midbosses";

export type EnemyDef = {
  id: string;
  name: L;
  hp: number;
  atk: [number, number];
  def: number;
  hit: number; // 命中率 (%)
  flee: number; // プレイヤーの逃走成功率 (%)
  gold: number;
  crit: number; // 会心率 (%)
  attack: L; // 攻撃の名前 (ログ用)
  boss?: boolean;
  duel?: boolean; // 負けても気絶ではなく決闘の敗北
  noScale?: boolean; // 段階の倍率をかけない
  magic?: boolean; // 魔法攻撃: プレイヤーの防御力を半分だけ適用
  demonic?: boolean; // 悪魔の系統 (光・聖剣・王家の血がよく効く)
  faints?: boolean; // 倒しても死なず気を失う
  /** 体力が最大の at (割合) 以下になると第2段階: 攻撃 +atk、防御 +def */
  phase2?: { at: number; atk?: number; def?: number; line: L };
  noFlee?: boolean; // 逃げられない
  breath?: number; // このラウンドごとに「灰の息」(命中判定なし、体力 -8・精神力 -10)
  maxRounds?: number; // 決着がつかず退くまでのラウンド数 (既定 10)
  solo?: [number, number];
  duo?: [number, number]; // 相棒と二人のときの [体力, 攻撃力] 倍率 (なければ DUO)
  wardMagic?: boolean; // 魔法でも防御の半分を無視できない // 1人プレイの補正 [体力, 攻撃] を個別に決める
};

const n = (ja: string, ko: string): L => ({ ja, ko });

export const ENEMIES: EnemyDef[] = [
  { id: "wolves", name: n("狼の群れ", "늑대 무리"), hp: 25, atk: [5, 8], def: 0, hit: 70, flee: 50, gold: 10, crit: 5, attack: n("牙", "송곳니") },
  { id: "bandit", name: n("野盗", "도적"), hp: 30, atk: [5, 9], def: 1, hit: 65, flee: 70, gold: 15, crit: 5, attack: n("短刀", "단도") },
  { id: "pursuer", name: n("宰相の追っ手", "재상의 추격대"), hp: 35, atk: [6, 10], def: 2, hit: 65, flee: 60, gold: 20, crit: 5, attack: n("槍", "창") },
  { id: "mercenary", name: n("傭兵", "용병"), hp: 45, atk: [7, 11], def: 3, hit: 70, flee: 55, gold: 25, crit: 5, attack: n("大剣", "대검") },
  { id: "spy", name: n("帝国の密偵", "제국의 밀정"), hp: 30, atk: [8, 12], def: 1, hit: 75, flee: 40, gold: 25, crit: 5, attack: n("毒の刃", "독 묻은 칼날") },
  { id: "bear", name: n("大熊", "큰곰"), hp: 50, atk: [9, 13], def: 1, hit: 65, flee: 60, gold: 20, crit: 5, attack: n("爪", "발톱") },
  { id: "imperial_mage", name: n("帝国の魔術師", "제국의 마술사"), hp: 30, atk: [10, 14], def: 1, hit: 75, flee: 45, gold: 30, crit: 5, attack: n("雷の魔術", "번개 마술"), magic: true },
  { id: "rou_duel", name: n("ロウ", "로우"), hp: 40, atk: [7, 11], def: 2, hit: 70, flee: 60, gold: 0, crit: 5, attack: n("剣", "검"), duel: true },
  { id: "gate_guard", name: n("城門の衛兵", "성문 경비병"), hp: 50, atk: [8, 12], def: 3, hit: 70, flee: 50, gold: 0, crit: 5, attack: n("槍", "창") },
  { id: "tower_guard", name: n("北の塔の看守", "북탑의 간수"), hp: 45, atk: [8, 12], def: 3, hit: 70, flee: 50, gold: 0, crit: 5, attack: n("棍棒", "곤봉") },
  { id: "shade_hound", name: n("影の猟犬", "그림자 들개"), hp: 28, atk: [6, 9], def: 0, hit: 75, flee: 55, gold: 10, crit: 5, attack: n("影の牙", "그림자 송곳니"), demonic: true },
  { id: "ash_possessed", name: n("灰に憑かれた者", "재에 홀린 자"), hp: 35, atk: [7, 11], def: 1, hit: 65, flee: 60, gold: 15, crit: 5, attack: n("つるはし", "곡괭이"), demonic: true, faints: true },
  // ヴォルグの下級の契約者「黒手」。黒い手袋の下に灰の印を隠し、影が一拍遅れてついてくる。倒すと契約が切れて気を失う
  { id: "black_hand", name: n("黒手", "흑수"), hp: 38, atk: [7, 11], def: 2, hit: 70, flee: 55, gold: 25, crit: 8, attack: n("黒い手袋の短剣", "검은 장갑의 단검"), demonic: true, faints: true },
  // 名前を刻まれた墓から歩き出す死者 (灰色の沼)。灰に憑かれた者より弱い
  { id: "nameless", name: n("名のない者", "이름 없는 자"), hp: 25, atk: [5, 8], def: 0, hit: 65, flee: 60, gold: 5, crit: 5, attack: n("冷たい手", "차가운 손"), demonic: true, faints: true },
  // 北の塔の中ボス。塔へ行かなければ玉座の間でヴォルグの前に立ちはだかる
  { id: "ash_knight", name: n("灰の騎士", "재의 기사"), hp: 80, atk: [10, 14], def: 4, hit: 70, flee: 40, gold: 0, crit: 10, attack: n("灰の剣", "재의 검"), boss: true, noScale: true, demonic: true, faints: true },
  // 最終ボス
  {
    id: "volg_demon", name: n("魔に堕ちたヴォルグ", "악마화한 볼그"), hp: 130, atk: [12, 17], def: 5, hit: 75, flee: 30, gold: 0, crit: 10, attack: n("灰の手", "재의 손"), boss: true, noScale: true, demonic: true,
    phase2: { at: 60 / 130, atk: 2, def: -1, line: n("影が立ち上がり、ヴォルグに重なる。「……器よ、まだ倒れるな」灰の王の声が、ヴォルグの口から響いた。", "그림자가 일어서 볼그와 겹친다. \"……그릇이여, 아직 쓰러지지 마라.\" 재의 왕의 목소리가 볼그의 입에서 울렸다.") },
  },
  // 隠しボス (王を救ったとき): 封印から抜けきれていない、まだ弱い灰の王。倒して封印し直す
  {
    id: "azrem_bound", name: n("半ば目覚めたアズレム", "반쯤 깨어난 아즈렘"), hp: 170, atk: [13, 18], def: 5, hit: 80, flee: 0, gold: 0, crit: 10, attack: n("灰の爪", "재의 발톱"), boss: true, noScale: true, demonic: true,
    noFlee: true, breath: 3, maxRounds: 20, solo: [0.7, 0.8], duo: [1.1, 1.05], wardMagic: false,
    phase2: { at: 0.5, atk: 2, line: n("封印の鎖を引きちぎろうと、アズレムが灰の冠をかぶる。力が増した。", "봉인의 사슬을 끊으려고 아즈렘이 재의 왕관을 쓴다. 힘이 커졌다.") },
  },
  // 隠しボス (王を救えなかったとき): 正午に王が息絶えて封印が解け、完全に目覚めた灰の王。倒せば滅びる
  {
    id: "azrem", name: n("封印が解けたアズレム", "봉인이 풀린 아즈렘"), hp: 200, atk: [14, 19], def: 6, hit: 80, flee: 0, gold: 0, crit: 10, attack: n("灰の爪", "재의 발톱"), boss: true, noScale: true, demonic: true,
    noFlee: true, breath: 3, maxRounds: 20, solo: [0.7, 0.8], duo: [1.0, 1.0], wardMagic: true,
    phase2: { at: 0.5, atk: 2, line: n("灰が冠の形に固まる。「灰の王冠」――アズレムの力が増した。", "재가 왕관 모양으로 굳는다. 「재의 왕관」―― 아즈렘의 힘이 커졌다.") },
  },
  // 段階ごとの中ボス (shared/data/midbosses.ts)
  ...MIDBOSS_ENEMIES,
];

/** 段階ごとの倍率と商人の等級確率。tier 6 = 王都 (最終章) */
export const TIERS: Record<1 | 2 | 3 | 4 | 5 | 6, { power: number; gold: number; shop: [number, number, number, number] }> = {
  1: { power: 1.1, gold: 1.0, shop: [70, 25, 5, 0] },
  2: { power: 1.3, gold: 1.25, shop: [55, 33, 10, 2] },
  3: { power: 1.4, gold: 1.5, shop: [45, 37, 15, 3] },
  4: { power: 1.6, gold: 1.75, shop: [30, 40, 24, 6] },
  5: { power: 1.8, gold: 2.0, shop: [20, 40, 30, 10] },
  6: { power: 1.8, gold: 2.0, shop: [20, 40, 30, 10] },
};

/** 1人プレイの補正: 雑魚の体力と攻撃力 (2人なら反撃が二人に分かれるため。プレイテストで「簡単すぎる」と言われて上げた) */
export const SOLO_HP = 0.6;
export const SOLO_ATK = 1.0;
/** 1人プレイの補正: ボス (灰の騎士・ヴォルグ・アズレム) */
export const SOLO_HP_BOSS = 0.6;
export const SOLO_ATK_BOSS = 0.7;

/**
 * AI の相棒と二人で戦うときの補正 (2人の基準 ×1.0 から、シミュレーションでヴォルグ勝率 約80% に合わせて上げた)。
 * 相棒は基本の能力値と段階の基本装備で戦い、敵の攻撃を半分引き受けるため、×1.0 だと 98% 勝ててしまう (×1.3・×1.2 で約 82%)。
 * 100판 플레이테스트 뒤: 싸움이 길고 위험하지 않다는 결과에 따라, 잡졸은 체력을 낮추고 (1.3 → 1.05) 공격을 올렸다 (1.2 → 1.5). 싸움은 짧아지고 한 번 한 번이 아프다.
 */
export const DUO = { hp: 1.05, atk: 1.5, bossHp: 1.3, bossAtk: 1.2 };

export function enemy(id: string): EnemyDef {
  const e = ENEMIES.find((x) => x.id === id);
  if (!e) throw new Error(`unknown enemy: ${id}`);
  return e;
}
