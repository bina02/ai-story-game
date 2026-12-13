// ターン制の戦闘。選択肢は攻撃と逃走だけで、判定はすべてコードが行う (AI は呼ばない)。

import { enemy as enemyDef, SOLO_ATK, SOLO_HP, TIERS } from "./data/enemies";
import { character } from "./data/world";
import type { Lang } from "./i18n";
import { chance, int } from "./rng";
import { clamp, derived, mindLoss, tryRevive, type ReviveKind } from "./rules";
import type { CombatFx, CombatState, GameState } from "./types";

export const MAX_ROUNDS = 10;

const LOG = {
  ja: {
    start: (e: string) => `${e}が現れた！`,
    hitSword: (p: string, e: string, d: number) => `${p}の一撃が${e}を捉えた！（${d}ダメージ）`,
    hitMagic: (p: string, e: string, d: number) => `${p}の炎が${e}を包んだ！（${d}ダメージ）`,
    crit: "会心の一撃！",
    miss: (p: string) => `${p}の攻撃は外れた。`,
    enemyHit: (e: string, a: string, d: number) => `${e}の${a}！ ${d}ダメージを受けた。`,
    enemyMiss: (e: string) => `${e}の攻撃をかわした。`,
    win: (e: string) => `${e}を退けた！`,
    gold: (g: number) => `金貨 +${g}`,
    fleeOk: "うまく逃げ切った。",
    fleeSmoke: "煙玉で姿をくらました！",
    fleeFail: "逃げられなかった！",
    retreat: (e: string) => `${e}は引き上げていった。`,
    down: (p: string) => `${p}は気を失った……`,
    mindOut: (p: string) => `${p}の心が折れ、もう動けない……`,
    yield: (p: string) => `${p}は膝をついた。決闘は負けだ。`,
    revive: {
      charm: "女神の護符が光り、もう一度立ち上がった！",
      blessing: "女神の祝福が身を包み、もう一度立ち上がった！",
      ally: "仲間に引き起こされ、もう一度立ち上がった！",
      pact: "黒い取引の力が、無理やり体を動かした……",
    } as Record<ReviveKind, string>,
  },
  ko: {
    start: (e: string) => `${e}이(가) 나타났다!`,
    hitSword: (p: string, e: string, d: number) => `${p}의 일격이 ${e}을(를) 베었다! (${d} 피해)`,
    hitMagic: (p: string, e: string, d: number) => `${p}의 불꽃이 ${e}을(를) 감쌌다! (${d} 피해)`,
    crit: "회심의 일격!",
    miss: (p: string) => `${p}의 공격이 빗나갔다.`,
    enemyHit: (e: string, a: string, d: number) => `${e}의 ${a}! ${d} 피해를 입었다.`,
    enemyMiss: (e: string) => `${e}의 공격을 피했다.`,
    win: (e: string) => `${e}을(를) 물리쳤다!`,
    gold: (g: number) => `금화 +${g}`,
    fleeOk: "무사히 도망쳤다.",
    fleeSmoke: "연막탄으로 모습을 감췄다!",
    fleeFail: "도망치지 못했다!",
    retreat: (e: string) => `${e}은(는) 물러갔다.`,
    down: (p: string) => `${p}은(는) 정신을 잃었다……`,
    mindOut: (p: string) => `${p}의 마음이 꺾여 더는 움직일 수 없다……`,
    yield: (p: string) => `${p}은(는) 무릎을 꿇었다. 결투는 패배다.`,
    revive: {
      charm: "여신의 부적이 빛나며 다시 일어섰다!",
      blessing: "여신의 축복이 몸을 감싸 다시 일어섰다!",
      ally: "동료가 일으켜 세워 주어 다시 일어섰다!",
      pact: "검은 거래의 힘이 억지로 몸을 움직였다……",
    } as Record<ReviveKind, string>,
  },
} satisfies Record<Lang, unknown>;

export type CombatOpts = { hpMult?: number; fleeBonus?: number; fixedHp?: number };

/** 戦闘を始める。段階の倍率と1人プレイの補正をかけ、準備型の消耗品を使う */
export function startCombat(s: GameState, enemyId: string, opts: CombatOpts = {}): CombatState {
  const e = enemyDef(enemyId);
  const tier = TIERS[s.tier];
  const power = e.noScale ? 1 : tier.power;
  const hp = opts.fixedHp ?? Math.max(5, Math.round(e.hp * power * SOLO_HP * (opts.hpMult ?? 1)));
  const c: CombatState = {
    enemy: enemyId,
    hp,
    maxHp: hp,
    atk: [Math.max(1, Math.round(e.atk[0] * power * SOLO_ATK)), Math.max(1, Math.round(e.atk[1] * power * SOLO_ATK))],
    def: e.def,
    hit: e.hit,
    crit: e.crit,
    flee: e.flee + (opts.fleeBonus ?? 0),
    gold: e.gold ? Math.round(e.gold * tier.gold) : 0,
    round: 1,
    maxRounds: MAX_ROUNDS,
    log: [LOG[s.lang].start(e.name[s.lang])],
    result: null,
    duel: !!e.duel,
    boss: !!e.boss,
    smoke: s.buffs.smoke,
    whet: s.buffs.whet,
  };
  s.buffs.smoke = false;
  s.buffs.whet = false;
  s.combat = c;
  s.phase = "combat";
  return c;
}

/** 1ラウンド進める。戻り値はこのラウンドのログ */
export function combatRound(s: GameState, move: "attack" | "flee"): string[] {
  const c = s.combat;
  if (!c || c.result) return [];
  const T = LOG[s.lang];
  const rng = { seed: s.rng };
  const d = derived(s);
  const me = character(s.characterId).name[s.lang];
  const foe = enemyDef(c.enemy).name[s.lang];
  const lines: string[] = [];
  const fx: CombatFx[] = [];

  const down = (why: "hp" | "mind"): boolean => {
    // 倒れた: 決闘なら負け、それ以外は一度だけの復活を試す
    lines.push(why === "mind" ? T.mindOut(me) : T.down(me));
    fx.push({ t: "down" });
    const r = tryRevive(s);
    if (r) {
      lines.push(T.revive[r]);
      fx.push({ t: "revive" });
      return false;
    }
    c.result = "lose";
    return true;
  };

  const enemyTurn = (): boolean => {
    if (!chance(rng, c.hit)) {
      lines.push(T.enemyMiss(foe));
      fx.push({ t: "atk", who: "foe", hit: false, dmg: 0, crit: false, magic: !!enemyDef(c.enemy).magic });
      return false;
    }
    // 魔法の攻撃は防御力を半分だけ受ける
    const foeMagic = !!enemyDef(c.enemy).magic;
    let dmg = Math.max(1, int(rng, c.atk[0], c.atk[1]) - (foeMagic ? Math.floor(d.def / 2) : d.def));
    const crit = chance(rng, c.crit);
    if (crit) {
      dmg = Math.max(2, dmg * 2);
      lines.push(T.crit);
    }
    if (c.boss && d.bossGuard) dmg = Math.max(1, Math.round(dmg * (1 - d.bossGuard / 100)));
    lines.push(T.enemyHit(foe, enemyDef(c.enemy).attack[s.lang], dmg));
    s.hp = Math.max(0, s.hp - dmg);
    fx.push({ t: "atk", who: "foe", hit: true, dmg, crit, magic: foeMagic });
    if (c.duel && s.hp <= 15) {
      s.hp = Math.max(1, s.hp);
      lines.push(T.yield(me));
      fx.push({ t: "yield" });
      c.result = "lose";
      return true;
    }
    if (s.hp <= 0) return down("hp");
    return false;
  };

  if (move === "flee") {
    if (c.smoke) {
      c.smoke = false;
      lines.push(T.fleeSmoke);
      fx.push({ t: "flee", ok: true, smoke: true });
      c.result = "flee";
    } else if (chance(rng, clamp(c.flee + d.flee, 5, 95))) {
      lines.push(T.fleeOk);
      fx.push({ t: "flee", ok: true, smoke: false });
      c.result = "flee";
    } else {
      lines.push(T.fleeFail);
      fx.push({ t: "flee", ok: false, smoke: false });
      enemyTurn();
    }
  } else {
    if (d.magic) s.mind = Math.max(0, s.mind - mindLoss(s, d.spellCost));
    if (chance(rng, d.hit)) {
      const base = int(rng, d.atk[0], d.atk[1]);
      let dmg = Math.max(1, d.magic ? base - Math.floor(c.def / 2) : base - c.def);
      const crit = chance(rng, d.crit);
      if (crit) dmg = Math.max(2, dmg * 2);
      if (crit) lines.push(T.crit);
      lines.push(d.magic ? T.hitMagic(me, foe, dmg) : T.hitSword(me, foe, dmg));
      c.hp = Math.max(0, c.hp - dmg);
      fx.push({ t: "atk", who: "me", hit: true, dmg, crit, magic: d.magic });
    } else {
      lines.push(T.miss(me));
      fx.push({ t: "atk", who: "me", hit: false, dmg: 0, crit: false, magic: d.magic });
    }
    if (c.hp <= 0) {
      lines.push(T.win(foe));
      fx.push({ t: "win" });
      c.result = "win";
      if (c.gold) {
        const g = Math.round(c.gold * (1 + d.goldBonus / 100));
        s.gold += g;
        lines.push(T.gold(g));
      }
    } else if (s.mind <= 0 && down("mind")) {
      // 魔法で心が尽きた
    } else {
      enemyTurn();
    }
  }

  if (!c.result) {
    c.round++;
    if (c.round > c.maxRounds) {
      lines.push(T.retreat(foe));
      fx.push({ t: "retreat" });
      c.result = "flee";
    }
  }
  s.rng = rng.seed;
  c.log = [...c.log, ...lines].slice(-12);
  c.fx = fx;
  return lines;
}
