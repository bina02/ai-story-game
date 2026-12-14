// ターン制の戦闘。選択肢は攻撃と逃走だけで、判定はすべてコードが行う (AI は呼ばない)。

import { josa } from "./josa";
import { DUO, enemy as enemyDef, SOLO_ATK, SOLO_ATK_BOSS, SOLO_HP, SOLO_HP_BOSS, TIERS } from "./data/enemies";
import { character } from "./data/world";
import type { Lang } from "./i18n";
import { chance, int } from "./rng";
import { clamp, derived, mindLoss, tryRevive, type ReviveKind } from "./rules";
import { canShake, SHAKE_ROUNDS } from "./deep";
import { ALLY_POTION_AT, allyActive, allyStats, FOLLOW_UP, HESITATE, TRUST_HIGH, TRUST_LOW } from "./companion";
import type { CombatFx, CombatMove, CombatState, GameState } from "./types";

export const MAX_ROUNDS = 10;
/** 보스 (재의 기사·볼그) 와의 싸움은 시간 제한 없이 끝까지 간다. 10번 만에 "도망"으로 끝나면 이기고 있던 싸움이 추방 결말이 되기 때문이다 */
export const NO_ROUND_LIMIT = 999;
/** アズレムの「灰の息」 */
export const BREATH_HP = 8;
export const BREATH_MIND = 10;
/** リアンの「王家の血で封印をつなぐ」: 体力を払い、敵の防御を 0 にする */
export const BLOOD_COST = 15;
export const BLOOD_ROUNDS = 2;

/** この戦闘でリアンが王家の血の行動を使えるか */
export function canBlood(s: GameState): boolean {
  const c = s.combat;
  return !!c && !c.result && s.characterId === "rian" && (c.enemy === "azrem" || c.enemy === "azrem_bound") && c.phase === 2 && s.hp > BLOOD_COST;
}

/** ヴォルグを揺さぶる: 手がかりが2つ以上あれば、第2段階の前に一度だけ「イレーネとソルの話をする」 */
export function canPlead(s: GameState): boolean {
  const c = s.combat;
  return !!c && !c.result && c.enemy === "volg_demon" && !c.phase && !c.pleaded && canShake(s.flags);
}

const LOG = {
  ja: {
    start: (e: string) => `${e}が現れた！`,
    hitSword: (p: string, e: string, d: number) => `${p}の一撃が${e}を捉えた！（${d}ダメージ）`,
    hitMagic: (p: string, e: string, d: number) => `${p}の炎が${e}を包んだ！（${d}ダメージ）`,
    hitStaff: (e: string, d: number) => `魔力が足りない。杖で${e}を打った。（${d}ダメージ）`,
    crit: "会心の一撃！",
    miss: (p: string) => `${p}の攻撃は外れた。`,
    enemyHit: (e: string, a: string, d: number) => `${e}の${a}！ ${d}ダメージを受けた。`,
    enemyMiss: (e: string) => `${e}の攻撃をかわした。`,
    win: (e: string) => `${e}を退けた！`,
    faint: (e: string) => `${e}は崩れ落ち、気を失った。息はある。`,
    holy: (e: string, d: number) => `聖水を浴びた${e}が身をよじる！（${d}ダメージ）`,
    salt: (e: string) => `塩袋がはじけ、${e}の一撃を押し返した！`,
    foeWait: (e: string) => `${e}は一瞬ためらい、動かない。`,
    breath: (e: string, hp: number, mind: number) => `${e}の「灰の息」が吹きつける！（体力 -${hp}・精神力 -${mind}）`,
    breathSalt: "塩袋がはじけ、灰の息を押し返した！",
    blood: (hp: number) => `王家の血を封印石へ注ぎ、封印をつなぐ。（体力 -${hp}）灰の王の守りが崩れた！`,
    noFlee: "逃げ場はない。",
    plead: "イレーネとソルの名を口にすると、ヴォルグの手が止まった。灰の奥で、アズレムが怒りの声を上げる。",
    prayer: "聖女の祈りの言葉を唱えると、灰の息が光に散った！",
    nameWard: "オルサに教わったとおり互いの名を呼び合うと、灰の息が半分ほどそれた。",
    candle: (e: string) => `${e}は娘の部屋の蝋燭を思い出し、ふと動きを止めた。`,
    foeFirst: (e: string) => `${e}が先に仕掛けてきた！`,
    gold: (g: number) => `金貨 +${g}`,
    allyHit: (a: string, e: string, d: number, magic: boolean) => (magic ? `${a}の炎が${e}を包んだ！（${d}ダメージ）` : `${a}の一撃が${e}を捉えた！（${d}ダメージ）`),
    allyMiss: (a: string) => `${a}の攻撃は外れた。`,
    allyStaff: (a: string, e: string, d: number) => `${a}が杖で${e}を打った。（${d}ダメージ）`,
    allyWait: (a: string) => `${a}は一瞬ためらい、動けなかった。`,
    allyPotion: (a: string, hp: number) => `${a}は回復薬を飲んだ。（体力 +${hp}）`,
    foeHitAlly: (e: string, a: string, atk: string, d: number) => `${e}の${atk}！ ${a}が${d}ダメージを受けた。`,
    foeMissAlly: (e: string, a: string) => `${a}は${e}の攻撃をかわした。`,
    allyDown: (a: string) => `${a}が倒れた！（戦いのあと目を覚ます）`,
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
      partner: "相棒に引きずり出され、もう一度立ち上がった！",
    } as Record<ReviveKind, string>,
  },
  ko: {
    start: (e: string) => `${josa(e, "이")} 나타났다!`,
    hitSword: (p: string, e: string, d: number) => `${p}의 일격이 ${josa(e, "을")} 베었다! (${d} 피해)`,
    hitMagic: (p: string, e: string, d: number) => `${p}의 불꽃이 ${josa(e, "을")} 감쌌다! (${d} 피해)`,
    hitStaff: (e: string, d: number) => `마력이 모자라다. 지팡이로 ${josa(e, "을")} 쳤다. (${d} 피해)`,
    crit: "회심의 일격!",
    miss: (p: string) => `${p}의 공격이 빗나갔다.`,
    enemyHit: (e: string, a: string, d: number) => `${e}의 ${a}! ${d} 피해를 입었다.`,
    enemyMiss: (e: string) => `${e}의 공격을 피했다.`,
    win: (e: string) => `${josa(e, "을")} 물리쳤다!`,
    faint: (e: string) => `${josa(e, "이")} 쓰러져 정신을 잃었다. 숨은 붙어 있다.`,
    holy: (e: string, d: number) => `성수를 뒤집어쓴 ${josa(e, "이")} 몸부림친다! (${d} 피해)`,
    salt: (e: string) => `소금 주머니가 터지며 ${e}의 일격을 밀어냈다!`,
    foeWait: (e: string) => `${josa(e, "이")} 한순간 망설이며 움직이지 않는다.`,
    breath: (e: string, hp: number, mind: number) => `${e}의 「재의 숨결」이 몰아친다! (체력 -${hp}·정신력 -${mind})`,
    breathSalt: "소금 주머니가 터지며 재의 숨결을 밀어냈다!",
    blood: (hp: number) => `왕가의 피를 봉인석에 흘려 봉인을 잇는다. (체력 -${hp}) 재의 왕의 방어가 무너졌다!`,
    noFlee: "도망칠 곳이 없다.",
    plead: "이레네와 솔의 이름을 꺼내자 볼그의 손이 멈췄다. 재 깊은 곳에서 아즈렘이 분노의 목소리를 낸다.",
    prayer: "성녀의 기도문을 외자 재의 숨결이 빛에 흩어졌다!",
    nameWard: "오르사에게 배운 대로 서로의 이름을 부르자 재의 숨결이 절반쯤 비껴갔다.",
    candle: (e: string) => `${josa(e, "이")} 딸의 방 촛불을 떠올리고 문득 움직임을 멈췄다.`,
    foeFirst: (e: string) => `${josa(e, "이")} 먼저 덤벼들었다!`,
    gold: (g: number) => `금화 +${g}`,
    allyHit: (a: string, e: string, d: number, magic: boolean) => (magic ? `${a}의 불꽃이 ${josa(e, "을")} 감쌌다! (${d} 피해)` : `${a}의 일격이 ${josa(e, "을")} 베었다! (${d} 피해)`),
    allyMiss: (a: string) => `${a}의 공격이 빗나갔다.`,
    allyStaff: (a: string, e: string, d: number) => `${josa(a, "이")} 지팡이로 ${josa(e, "을")} 쳤다. (${d} 피해)`,
    allyWait: (a: string) => `${josa(a, "이")} 한순간 망설이며 움직이지 못했다.`,
    allyPotion: (a: string, hp: number) => `${josa(a, "이")} 회복약을 마셨다. (체력 +${hp})`,
    foeHitAlly: (e: string, a: string, atk: string, d: number) => `${e}의 ${atk}! ${josa(a, "이")} ${d} 피해를 입었다.`,
    foeMissAlly: (e: string, a: string) => `${josa(a, "이")} ${e}의 공격을 피했다.`,
    allyDown: (a: string) => `${josa(a, "이")} 쓰러졌다! (싸움이 끝나면 깨어난다)`,
    fleeOk: "무사히 도망쳤다.",
    fleeSmoke: "연막탄으로 모습을 감췄다!",
    fleeFail: "도망치지 못했다!",
    retreat: (e: string) => `${josa(e, "은")} 물러갔다.`,
    down: (p: string) => `${josa(p, "은")} 정신을 잃었다……`,
    mindOut: (p: string) => `${p}의 마음이 꺾여 더는 움직일 수 없다……`,
    yield: (p: string) => `${josa(p, "은")} 무릎을 꿇었다. 결투는 패배다.`,
    revive: {
      charm: "여신의 부적이 빛나며 다시 일어섰다!",
      blessing: "여신의 축복이 몸을 감싸 다시 일어섰다!",
      ally: "동료가 일으켜 세워 주어 다시 일어섰다!",
      pact: "검은 거래의 힘이 억지로 몸을 움직였다……",
      partner: "동료가 끌어내 주어 다시 일어섰다!",
    } as Record<ReviveKind, string>,
  },
} satisfies Record<Lang, unknown>;

export type CombatOpts = { hpMult?: number; hpAdd?: number; fleeBonus?: number; fixedHp?: number; defMod?: number; foeSkip?: number; foeFirst?: boolean; bell?: boolean };

/** 敵を倒したときの金貨の倍率 (商店をもっと使えるように 1.0 → 1.6) */
export const KILL_GOLD = 1.6;

/** 戦闘を始める。段階の倍率と1人プレイの補正をかけ、準備型の消耗品を使う */
export function startCombat(s: GameState, enemyId: string, opts: CombatOpts = {}): CombatState {
  const e = enemyDef(enemyId);
  const tier = TIERS[s.tier];
  const power = e.noScale ? 1 : tier.power;
  // AI の相棒がいれば 2人の基準 (補正なし)
  const ally = allyActive(s);
  const soloHp = ally ? e.duo?.[0] ?? (e.boss ? DUO.bossHp : DUO.hp) : e.solo?.[0] ?? (e.boss ? SOLO_HP_BOSS : SOLO_HP);
  const soloAtk = ally ? e.duo?.[1] ?? (e.boss ? DUO.bossAtk : DUO.atk) : e.solo?.[1] ?? (e.boss ? SOLO_ATK_BOSS : SOLO_ATK);
  const hp = opts.fixedHp ?? Math.max(5, Math.round(e.hp * power * soloHp * (opts.hpMult ?? 1)) + (opts.hpAdd ?? 0));
  const c: CombatState = {
    enemy: enemyId,
    hp,
    maxHp: hp,
    atk: [Math.max(1, Math.round(e.atk[0] * power * soloAtk)), Math.max(1, Math.round(e.atk[1] * power * soloAtk))],
    def: Math.max(0, e.def + (opts.defMod ?? 0)),
    hit: e.hit,
    crit: e.crit,
    flee: e.flee + (opts.fleeBonus ?? 0),
    gold: e.gold ? Math.round(e.gold * tier.gold * KILL_GOLD) : 0,
    round: 1,
    maxRounds: e.maxRounds ?? (e.boss ? NO_ROUND_LIMIT : MAX_ROUNDS),
    log: [LOG[s.lang].start(e.name[s.lang])],
    result: null,
    duel: !!e.duel,
    boss: !!e.boss,
    smoke: s.buffs.smoke,
    whet: s.buffs.whet,
    demonic: !!e.demonic,
    salt: !!e.demonic && !e.breath && !!s.buffs.salt,
    saltBreath: !!e.breath && !!s.buffs.salt,
    prayer: !!e.breath && !!s.flags.saint_prayer,
    nameWard: !!e.breath && !!s.flags.orsa_trust,
    noFlee: !!e.noFlee,
    foeFirst: !!opts.foeFirst,
    foeSkip: opts.foeSkip ?? 0,
    bell: !!opts.bell,
    ally,
  };
  s.buffs.smoke = false;
  s.buffs.whet = false;
  if (e.demonic) s.buffs.salt = false;
  s.combat = c;
  s.phase = "combat";
  return c;
}

/** 1ラウンド進める。戻り値はこのラウンドのログ */
export function combatRound(s: GameState, move: CombatMove): string[] {
  // eslint-disable-next-line no-param-reassign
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

  // ボスの第2段階
  const checkPhase = () => {
    const p2 = enemyDef(c.enemy).phase2;
    if (!p2 || c.phase || c.hp <= 0 || c.hp > c.maxHp * p2.at) return;
    c.phase = 2;
    c.atk = [c.atk[0] + (p2.atk ?? 0), c.atk[1] + (p2.atk ?? 0)];
    c.def = Math.max(0, c.def + (p2.def ?? 0));
    lines.push(p2.line[s.lang]);
    fx.push({ t: "phase" });
    // 娘の部屋の蝋燭をともしておいたなら、第2段階でももう一度ためらう
    if (c.enemy === "volg_demon" && s.flags.candle_lit) {
      c.foeSkip = Math.max(c.foeSkip ?? 0, c.round);
      lines.push(T.candle(foe));
    }
  };

  const al = s.companion;
  const allyUp = () => !!c.ally && !!al && !c.allyDown;
  const allyName = al ? character(al.id).name[s.lang] : "";

  const allyHurt = (dmg: number) => {
    al!.hp = Math.max(0, al!.hp - dmg);
    if (al!.hp <= 0) {
      c.allyDown = true;
      lines.push(T.allyDown(allyName));
      fx.push({ t: "ally_down" });
    }
  };

  const enemyTurn = (): boolean => {
    if (c.round <= (c.foeSkip ?? 0)) {
      lines.push(T.foeWait(foe));
      fx.push({ t: "wait" });
      return false;
    }
    const ed = enemyDef(c.enemy);
    if (ed.breath && c.round % ed.breath === 0) {
      // 灰の息: 命中判定なし。相棒にも吹きつける
      if (c.saltBreath) {
        c.saltBreath = false;
        lines.push(T.breathSalt);
        fx.push({ t: "block" });
        return false;
      }
      if (c.prayer) {
        // 聖女の祈りの言葉が、灰の息を一度だけ散らす
        c.prayer = false;
        lines.push(T.prayer);
        fx.push({ t: "block" });
        return false;
      }
      let hp = BREATH_HP;
      let mind = BREATH_MIND;
      if (c.nameWard) {
        c.nameWard = false;
        hp = Math.ceil(hp / 2);
        mind = Math.ceil(mind / 2);
        lines.push(T.nameWard);
      }
      s.hp = Math.max(0, s.hp - hp);
      s.mind = Math.max(0, s.mind - mind);
      lines.push(T.breath(foe, hp, mind));
      fx.push({ t: "breath", hp, mind });
      if (allyUp()) allyHurt(hp);
      if (s.hp <= 0) return down("hp");
      if (s.mind <= 0) return down("mind");
      return false;
    }
    if (c.salt) {
      c.salt = false;
      lines.push(T.salt(foe));
      fx.push({ t: "block" });
      return false;
    }
    const foeMagic = !!ed.magic;
    // 相棒がいれば、どちらを狙うかは半々
    const atAlly = allyUp() && chance(rng, 50);
    if (!chance(rng, c.hit - (c.bell && c.round === 1 ? 20 : 0))) {
      lines.push(atAlly ? T.foeMissAlly(foe, allyName) : T.enemyMiss(foe));
      fx.push({ t: "atk", who: "foe", hit: false, dmg: 0, crit: false, magic: foeMagic, ...(atAlly ? { at: "ally" as const } : {}) });
      return false;
    }
    // 魔法の攻撃は防御力を半分だけ受ける
    const tdef = atAlly ? allyStats(s).def : d.def;
    let dmg = Math.max(1, int(rng, c.atk[0], c.atk[1]) - (foeMagic ? Math.floor(tdef / 2) : tdef));
    const crit = chance(rng, c.crit);
    if (crit) {
      dmg = Math.max(2, dmg * 2);
      lines.push(T.crit);
    }
    if (atAlly) {
      lines.push(T.foeHitAlly(foe, allyName, ed.attack[s.lang], dmg));
      fx.push({ t: "atk", who: "foe", hit: true, dmg, crit, magic: foeMagic, at: "ally" });
      allyHurt(dmg);
      return false;
    }
    if (c.boss && d.bossGuard) dmg = Math.max(1, Math.round(dmg * (1 - d.bossGuard / 100)));
    lines.push(T.enemyHit(foe, ed.attack[s.lang], dmg));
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

  const defeated = () => {
    lines.push(enemyDef(c.enemy).faints ? T.faint(foe) : T.win(foe));
    fx.push({ t: "win" });
    c.result = "win";
    if (c.gold) {
      const g = Math.round(c.gold * (1 + d.goldBonus / 100));
      s.gold += g;
      lines.push(T.gold(g));
    }
  };

  /** 相棒の番 (コードが決める): リアンは攻撃 (危なければ回復薬)、ミラは精神力があれば魔法、なければ杖 */
  const allyTurn = () => {
    if (!allyUp() || c.result || c.hp <= 0) return;
    const a = al!;
    const st = allyStats(s);
    if (a.trust < TRUST_LOW && chance(rng, HESITATE)) {
      lines.push(T.allyWait(allyName));
      fx.push({ t: "ally_wait" });
      return;
    }
    if (a.id === "rian" && a.hp < st.maxHp * ALLY_POTION_AT) {
      const p = s.bag.find((x) => x === "hi_potion" || x === "potion");
      if (p) {
        s.bag.splice(s.bag.indexOf(p), 1);
        const before = a.hp;
        a.hp = Math.min(st.maxHp, a.hp + (p === "hi_potion" ? 60 : 30));
        lines.push(T.allyPotion(allyName, a.hp - before));
        fx.push({ t: "ally_heal", hp: a.hp - before });
        return;
      }
    }
    const magic = st.magic && a.mind >= st.spellCost;
    if (magic) a.mind = Math.max(0, a.mind - st.spellCost);
    if (!chance(rng, st.hit)) {
      lines.push(T.allyMiss(allyName));
      fx.push({ t: "atk", who: "ally", hit: false, dmg: 0, crit: false, magic });
      return;
    }
    const base = int(rng, st.atk[0], st.atk[1]);
    const def = c.exposed ? 0 : c.def;
    let dmg: number;
    if (st.magic && !magic) dmg = Math.max(1, Math.floor(base / 2) - def); // 杖で弱く打つ
    else {
      const half = magic && !enemyDef(c.enemy).wardMagic;
      dmg = Math.max(1, (half ? base - Math.floor(def / 2) : base - def) + (c.demonic ? st.holy : 0));
    }
    if (a.trust >= TRUST_HIGH) dmg += FOLLOW_UP;
    const crit = chance(rng, st.crit);
    if (crit) {
      dmg = Math.max(2, dmg * 2);
      lines.push(T.crit);
    }
    lines.push(st.magic && !magic ? T.allyStaff(allyName, foe, dmg) : T.allyHit(allyName, foe, dmg, magic));
    c.hp = Math.max(0, c.hp - dmg);
    fx.push({ t: "atk", who: "ally", hit: true, dmg, crit, magic });
    checkPhase();
    if (c.hp <= 0) defeated();
  };

  // 敵の先制: 1ラウンド目だけ、こちらより先に動く
  if (c.foeFirst && c.round === 1) {
    c.foeFirst = false;
    lines.push(T.foeFirst(foe));
    if (enemyTurn()) {
      s.rng = rng.seed;
      c.log = [...c.log, ...lines].slice(-12);
      c.fx = fx;
      return lines;
    }
  }
  // 王家の血で封印をつなぐ: 体力を払って守りを崩し、そのまま斬りかかる (このラウンドと次のラウンドは防御 0)
  if (move === "blood") {
    if (!canBlood(s)) return [];
    s.hp -= BLOOD_COST;
    c.exposed = BLOOD_ROUNDS;
    lines.push(T.blood(BLOOD_COST));
    fx.push({ t: "blood", hp: BLOOD_COST });
    move = "attack";
  }
  if (move === "plead") {
    if (!canPlead(s)) return [];
    // 話しかけるあいだは攻撃しない。ヴォルグはこのラウンドと次のラウンド手を止める
    c.pleaded = true;
    s.flags.volg_thanks = true;
    c.foeSkip = Math.max(c.foeSkip ?? 0, c.round + SHAKE_ROUNDS - 1);
    c.maxRounds += 1; // 話していたラウンドは戦いの時間に数えない
    lines.push(T.plead);
    enemyTurn(); // 相棒も手を止めて見守る
  } else if (move === "flee" && c.noFlee) {
    lines.push(T.noFlee);
    allyTurn();
    if (!c.result) enemyTurn();
  } else if (move === "holy") {
    const i = s.bag.indexOf("holy_water");
    if (i >= 0 && c.demonic) {
      s.bag.splice(i, 1);
      const dmg = 20;
      c.hp = Math.max(0, c.hp - dmg);
      lines.push(T.holy(foe, dmg));
      fx.push({ t: "holy", dmg });
      checkPhase();
      if (c.hp <= 0) defeated();
      else {
        allyTurn();
        if (!c.result) enemyTurn();
      }
    }
  } else if (move === "flee") {
    // 逃げるときは相棒もついてくる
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
    // 魔法は精神力を使う。足りなくなったら杖で弱く打つ (魔法の撃ちすぎで倒れることはない)
    const cost = d.magic ? mindLoss(s, d.spellCost) : 0;
    const cast = d.magic && s.mind > cost;
    if (cast) s.mind -= cost;
    if (chance(rng, d.hit)) {
      const base = int(rng, d.atk[0], d.atk[1]);
      const def = c.exposed ? 0 : c.def;
      const half = cast && !enemyDef(c.enemy).wardMagic;
      let dmg = Math.max(1, (half ? base - Math.floor(def / 2) : base - def) + (c.demonic ? d.holy : 0));
      if (d.magic && !cast) dmg = Math.max(1, Math.floor(base / 2) - def);
      const crit = chance(rng, d.crit);
      if (crit) dmg = Math.max(2, dmg * 2);
      if (crit) lines.push(T.crit);
      lines.push(d.magic ? (cast ? T.hitMagic(me, foe, dmg) : T.hitStaff(foe, dmg)) : T.hitSword(me, foe, dmg));
      c.hp = Math.max(0, c.hp - dmg);
      fx.push({ t: "atk", who: "me", hit: true, dmg, crit, magic: cast });
    } else {
      lines.push(T.miss(me));
      fx.push({ t: "atk", who: "me", hit: false, dmg: 0, crit: false, magic: cast });
    }
    checkPhase();
    if (c.hp <= 0) defeated();
    else if (s.mind <= 0 && down("mind")) {
      // 魔法で心が尽きた
    } else {
      allyTurn();
      if (!c.result) enemyTurn();
    }
    if (c.exposed) c.exposed--;
  }

  if (!c.result) {
    c.round++;
    // 예전 저장분 (maxRounds 10 인 보스 싸움) 도 제한 없이 이어 간다
    const ed = enemyDef(c.enemy);
    if (ed.boss && !ed.maxRounds) c.maxRounds = NO_ROUND_LIMIT;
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
