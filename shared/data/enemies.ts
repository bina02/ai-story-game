// 적의 정사. 수치는 초반 지도 기준이고, 단계 (tier) 의 배율은 TIERS 에 있다.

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
  // 시작의 싸움
  { id: "plague_wolf", name: n("疫病に狂った狼", "역병에 미친 늑대"), hp: 25, atk: [5, 8], def: 0, hit: 70, flee: 50, gold: 10, crit: 5, attack: n("牙", "송곳니") },
  // 1단계: 검게 굳은 살을 파먹는 것
  { id: "ghoul", name: n("屍喰らい", "시체 파먹는 것"), hp: 32, atk: [6, 9], def: 1, hit: 68, flee: 60, gold: 15, crit: 5, attack: n("爪", "발톱"), demonic: true },
  // 2단계: 한나가 돈으로 부린 일꾼들
  { id: "river_thug", name: n("ハンナの雇われ者", "한나의 일꾼들"), hp: 34, atk: [6, 10], def: 1, hit: 68, flee: 65, gold: 20, crit: 5, attack: n("櫂", "노") },
  // 3·5단계: 지킴이를 잡으러 다니는 성기사
  { id: "paladin", name: n("聖騎士", "성기사"), hp: 42, atk: [7, 11], def: 3, hit: 70, flee: 55, gold: 25, crit: 5, attack: n("戦棍", "철퇴") },
  // 4단계: 봉인에서 새어 나온 기운이 덩굴에 씐 것
  { id: "thornling", name: n("茨の獣", "가시 짐승"), hp: 30, atk: [5, 8], def: 2, hit: 68, flee: 55, gold: 15, crit: 8, attack: n("茨の鞭", "가시 채찍"), demonic: true },
  // 최종장
  { id: "gate_guard", name: n("城門の聖騎士", "성문 성기사"), hp: 50, atk: [8, 12], def: 3, hit: 70, flee: 50, gold: 0, crit: 5, attack: n("槍", "창") },
  { id: "shade_hound", name: n("墓所の死者", "납골당의 죽은 자"), hp: 28, atk: [6, 9], def: 0, hit: 75, flee: 55, gold: 10, crit: 5, attack: n("冷たい手", "차가운 손"), demonic: true },
  // 종탑의 중간 보스. 종탑에 가지 않으면 제단 앞에서 막아선다
  { id: "walter", name: n("聖騎士長ヴァルター", "성기사 대장 발터"), hp: 80, atk: [10, 14], def: 4, hit: 70, flee: 40, gold: 0, crit: 10, attack: n("聖剣", "성검"), boss: true, noScale: true, faints: true },
  // 최종 보스: 성녀의 몸을 빌린 악마. 짐승을 벤 만큼 강해진다 (shared/beasts.ts)
  {
    id: "devil", name: n("聖女の口を借りるもの", "성녀의 입을 빌린 것"), hp: 130, atk: [12, 17], def: 5, hit: 75, flee: 30, gold: 0, crit: 10, attack: n("見えない手", "보이지 않는 손"), boss: true, noScale: true, demonic: true,
    phase2: { at: 60 / 130, atk: 2, def: -1, line: n("聖女の影が立ち上がり、聖女より先に動いた。「……よく運んでくれた、狩人」その声はもう、エリアのものではなかった。", "성녀의 그림자가 일어서더니 성녀보다 먼저 움직였다. \"……잘 날라 주었다, 사냥꾼.\" 그 목소리는 이미 엘리아의 것이 아니었다.") },
  },
  // 숨은 보스 (이르사를 구했을 때): 이르사가 묶는 말을 외는 동안의, 아직 반쯤 묶인 악마
  {
    id: "devil_bound", name: n("半ば縛られた悪魔", "반쯤 묶인 악마"), hp: 170, atk: [13, 18], def: 5, hit: 80, flee: 0, gold: 0, crit: 10, attack: n("黒い爪", "검은 발톱"), boss: true, noScale: true, demonic: true,
    noFlee: true, breath: 3, maxRounds: 20, solo: [0.7, 0.8], wardMagic: false,
    phase2: { at: 0.5, atk: 2, line: n("悪魔がイルサの言葉の鎖を引きちぎろうと身をよじる。力が増した。", "악마가 이르사의 말로 엮은 사슬을 끊으려고 몸을 뒤튼다. 힘이 커졌다.") },
  },
  // 숨은 보스 (이르사를 구하지 못했을 때): 눈과 손과 심장을 모두 되찾은 악마
  {
    id: "devil_true", name: n("解き放たれた悪魔", "풀려난 악마"), hp: 200, atk: [14, 19], def: 6, hit: 80, flee: 0, gold: 0, crit: 10, attack: n("黒い爪", "검은 발톱"), boss: true, noScale: true, demonic: true,
    noFlee: true, breath: 3, maxRounds: 20, solo: [0.7, 0.8], wardMagic: true,
    phase2: { at: 0.5, atk: 2, line: n("悪魔が三つの心臓の最後のひとつを呑み込む。力が増した。", "악마가 세 심장의 마지막 하나를 삼킨다. 힘이 커졌다.") },
  },
  // 단계 끝의 중간 보스 (shared/data/midbosses.ts)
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
