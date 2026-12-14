// AI の提案 (TurnProposal) を検査し、通ったものだけを状態に反映する。

import { CAPITAL_PLACES, CHARACTERS, DEMON_WORDS, FORBIDDEN, MAPS } from "./data/world";
import { CHANGE_TEXT, STAT_NAMES, type Lang } from "./i18n";
import type { SceneBrief, StateChange, TurnProposal } from "./proposal";
import { affinityGainMult, clamp, derived, mindLoss } from "./rules";
import type { ChangeView, GameState } from "./types";
import { characterTiers } from "./cast";
import { checkLines, isNamedId, resolveId } from "./memory";

export const MAX_REGISTER_PER_TURN = 2;
export const MAX_EXTRAS = 6;
export const IMPROV_GOLD_PER_MAP = 20;
const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;

/** fatal: 採用できない (書き直し、だめなら代わりの場面)。soft: 一度だけ書き直しを頼むが、直らなくても採用する */
export type Validation = { fatal: string[]; soft: string[]; accepted: StateChange[]; dropped: string[] };

/** 魔の正体を口にしてはいけない段階 (1〜3段階目) */
export const DEMON_HIDDEN_UNTIL_TIER = 3;

export function findForbidden(lang: Lang, texts: string[], tier = 99): string[] {
  const hits = new Set<string>();
  const words = tier <= DEMON_HIDDEN_UNTIL_TIER ? [...FORBIDDEN[lang], ...DEMON_WORDS[lang]] : FORBIDDEN[lang];
  for (const t of texts) for (const w of words) if (t.includes(w)) hits.add(w);
  return [...hits];
}

export function knownIds(s: GameState): Set<string> {
  return new Set<string>([
    "player",
    "none",
    ...CHARACTERS.map((c) => c.id),
    ...MAPS.map((m) => m.id),
    ...CAPITAL_PLACES.map((p) => p.id),
    ...s.extras.map((e) => e.id),
  ]);
}

/** まだ明かしてはいけない秘密の言い回し */
const SECRETS: Record<"king" | "heir", Record<Lang, string[]>> = {
  // 王が生きていること (ミラだけが知っている。リアンには打ち明けるまで言わない)
  king: { ja: ["王は生きて", "王が生きて", "陛下は生きて", "陛下が生きて", "王はご存命", "陛下はご存命"], ko: ["왕은 살아", "왕이 살아", "폐하는 살아", "폐하가 살아", "폐하께서는 살아", "폐하께서 살아"] },
  // リアンが王の子であること (出生の記録が出るまで誰も知らない)
  heir: { ja: ["王の子", "王の息子", "王家の血を引", "国王の息子", "王の隠し子"], ko: ["왕의 아들", "국왕의 아들", "왕가의 피를 이은", "왕의 숨겨진 아들", "왕의 핏줄"] },
};

export function findLeaks(s: GameState, b: SceneBrief, texts: string[]): string[] {
  if (s.tier >= 6) return [];
  const f = s.flags;
  // 言ってよいのは、コードが beats で渡した台詞・描写の中の言い回しだけ (extra の「明かさない」指示は数えない)
  const given = [b.premise, b.goal, ...b.beats].join("\n");
  const hide: string[] = [];
  // 告解でミラがすべてを話す場面 (明かさない指示がない) では、王が生きていると言ってよい
  const confessing = b.eventId === "mo_confession" && !b.extra.some((x) => x.includes("明かさない") || x.includes("밝히지 않는다"));
  if (s.characterId === "rian" && !f.mira_tells_truth && !confessing) hide.push(...SECRETS.king[s.lang]);
  // 洗礼の記録・告解・侍女名簿は、リアンの出生が明かされる事件
  const birthEvent = b.eventId === "mo_records" || b.eventId === "mo_confession" || b.eventId === "ar_ledger";
  if (!f.heir_proof && !f.heir_copy && !f.heir_witness && !f.ada_witness && !birthEvent) hide.push(...SECRETS.heir[s.lang]);
  const hits = new Set<string>();
  for (const w of hide) if (!given.includes(w) && texts.some((t) => t.includes(w))) hits.add(w);
  return [...hits];
}

/** リアンの左の手のひらは生まれつきの痣。傷と書いたら直させる (コードが「傷」と渡した場面は除く) */
const MARK_AS_SCAR: Record<Lang, RegExp> = {
  ja: /(左手|左の手|手のひら|掌)[^。！？]{0,10}(傷|傷跡)|(傷|傷跡)[^。！？]{0,6}(左手|左の手|手のひら|掌)/,
  ko: /(왼손|왼 손|손바닥)[^.!?。]{0,10}(흉터|상처)|(흉터|상처)[^.!?。]{0,6}(왼손|왼 손|손바닥)/,
};
export function findMarkAsScar(s: GameState, b: SceneBrief, texts: string[]): boolean {
  const given = [b.premise, b.goal, ...b.beats, ...b.extra].join("\n");
  if (MARK_AS_SCAR[s.lang].test(given)) return false;
  return texts.some((t) => MARK_AS_SCAR[s.lang].test(t));
}

/**
 * 初めて会う人物 (firstMeet) の名前を、名乗る前に地の文で使っていないか。
 * 名前が最初に出てくる場所が台詞 (「」や "" の中) の外なら不合格。名前を出さなければ合格。
 */
export function findNamedBeforeIntro(s: GameState, b: SceneBrief, scene: string): string[] {
  // 相棒 (もう一人の主人公) は出会いの場面をコードが決めているので見ない
  const ally = s.characterId === "rian" ? "mira" : "rian";
  const fresh = [...b.npcs, ...(b.cast ?? []), ...(b.cameo ? [b.cameo] : [])].filter((x) => x.firstMeet && x.id !== ally);
  const word = s.lang === "ko" ? /[가-힣]/u : /[ァ-ヶー]/u;
  const out: string[] = [];
  for (const p of fresh) {
    const name = p.name;
    // 中ボスなどの「名前」は役目の呼び名 (黒手の取り立て人 など) なので見ない
    if (!name || name === b.enemy || /\s/u.test(name)) continue;
    let i = -1;
    for (let from = 0; ; from = i + 1) {
      i = scene.indexOf(name, from);
      if (i < 0 || i === 0 || !word.test(scene[i - 1])) break;
    }
    if (i < 0) continue;
    // その位置が台詞の中か (開き括弧・引用符の数で数える)
    const before = scene.slice(0, i);
    const openJa = (before.match(/[「『]/gu) ?? []).length - (before.match(/[」』]/gu) ?? []).length;
    const dq = (before.match(/["“”]/gu) ?? []).length;
    if (openJa > 0 || dq % 2 === 1) continue;
    out.push(name);
  }
  return out;
}

/** 人物は自分の段階 (マップの tier) の中でだけ場面に出る。最終章 (tier 6) とコードが渡した npcs は除く */
export function findOffTier(s: GameState, b: SceneBrief, mentions: { id: string; acting: boolean }[]): string[] {
  if (s.tier >= 6) return [];
  const given = new Set(b.npcs.map((n) => n.id));
  const out: string[] = [];
  for (const m of mentions) {
    if (!m.acting || given.has(m.id)) continue;
    const tiers = characterTiers(m.id);
    if (tiers && !tiers.has(s.tier)) out.push(m.id);
  }
  return out;
}

/** 2つの短い文がどれだけ似ているか (空白を除いた2文字ずつの重なり。0〜1) */
export function similarity(a: string, b: string): number {
  const grams = (x: string) => {
    const c = [...x.replace(/[\s、。,.!?！？]/gu, "")];
    return c.length < 2 ? c : c.slice(0, -1).map((ch, i) => ch + c[i + 1]);
  };
  const ga = grams(a);
  const rest = grams(b);
  if (!ga.length || !rest.length) return 0;
  const total = ga.length + rest.length;
  let hit = 0;
  for (const g of ga) {
    const i = rest.indexOf(g);
    if (i >= 0) {
      hit++;
      rest.splice(i, 1);
    }
  }
  return (2 * hit) / total;
}

/**
 * 次の場面でコードが出す選択肢と、ほぼ同じ文の選択肢。
 * 先に選ばせると、同じ行動を2回選んで同じ場面を2回読むことになる。
 */
export function findPreempted(b: SceneBrief, choices: string[]): string[] {
  const next = b.upcomingFixed ?? [];
  return choices.filter((c) => next.some((f) => similarity(c, f) >= 0.6));
}

/** この場面で AI が選択肢を書く必要があるか */
export function wantsChoices(b: SceneBrief): boolean {
  return !b.isConclusion && !b.fixedChoices && !b.combatNext;
}

export function validateProposal(s: GameState, b: SceneBrief, p: TurnProposal): Validation {
  const fatal: string[] = [];
  const soft: string[] = [];
  const dropped: string[] = [];
  const accepted: StateChange[] = [];

  const len = [...p.scene].length;
  if (len < 60) fatal.push(`場面が短すぎる (${len}文字)。150〜220文字で書くこと。`);
  if (len > 500) fatal.push(`場面が長すぎる (${len}文字)。150〜220文字で書くこと。`);

  if (wantsChoices(b)) {
    if (p.choices.length !== 3) fatal.push(`選択肢は必ず3つ (今は${p.choices.length}つ)。`);
    if (new Set(p.choices.map((c) => c.tag)).size < 2) fatal.push("選択肢のタグは2種類以上にすること。");
    for (const c of p.choices) {
      const l = [...c.text].length;
      if (l === 0 || l > 40) fatal.push(`選択肢「${c.text}」は1〜25文字程度にすること。`);
    }
    const pre = findPreempted(b, p.choices.map((c) => c.text));
    if (pre.length) soft.push(`選択肢${pre.map((x) => `「${x}」`).join("")}は、次の場面でコードが出す選択肢（${(b.upcomingFixed ?? []).map((x) => `「${x}」`).join("")}）とほぼ同じ。この場面では、それとは別の小さな行動（尋ねる・調べる・様子を見る・一言かける）に替えること。`);
  }

  const bad = findForbidden(s.lang, [p.scene, ...(wantsChoices(b) ? p.choices.map((c) => c.text) : [])], s.tier);
  if (bad.length) fatal.push(`世界観にない語を使った: ${bad.join("、")}`);

  // まだ明かしてはいけない秘密を先に言っていないか (beats や extra で渡した場面だけは言ってよい)
  const leaks = findLeaks(s, b, [p.scene, ...(wantsChoices(b) ? p.choices.map((c) => c.text) : [])]);
  if (leaks.length) fatal.push(`まだ明かしてはいけない秘密を書いた: ${leaks.join("、")}。この場面では匂わせるだけにすること。`);

  const early = findNamedBeforeIntro(s, b, p.scene);
  if (early.length) soft.push(`初めて会う人物「${early.join("、")}」の名前を、名乗る前の地の文で使った。まず見た目や仕事で書き、名前は本人が名乗るか、ほかの人がその名で呼ぶ台詞で初めて出すこと。`);

  if (findMarkAsScar(s, b, [p.scene])) fatal.push("リアンの左の手のひらにあるのは生まれつきの痣（반점）。傷・흉터・상처と書かないこと。");

  // 端役の登録 (1ターン最大2つ、1プレイ最大6人)。名前のある人物は正史の人物しか出せない
  const ids = knownIds(s);
  for (const c of [...(b.cast ?? []), ...(b.cameo ? [b.cameo] : [])]) ids.add(c.id);
  const canonNames = new Set(CHARACTERS.map((c) => c.name[s.lang]));
  const registeredNow = new Set<string>();
  let regCount = 0;
  for (const ch of p.state_changes) {
    if (ch.op !== "register_npc") continue;
    const why = (msg: string) => dropped.push(`${ch.op} ${ch.target}: ${msg}`);
    if (!ID_RE.test(ch.target)) { why("id形式が不正"); continue; }
    if (ids.has(ch.target) || registeredNow.has(ch.target)) { why("既存のidと重複"); continue; }
    if (!ch.name || canonNames.has(ch.name)) { why("nameが不正"); continue; }
    if (regCount >= MAX_REGISTER_PER_TURN || s.extras.length + regCount >= MAX_EXTRAS) { why("登録の上限"); continue; }
    if (findForbidden(s.lang, [ch.name, ch.desc ?? ""], s.tier).length) { why("禁止語"); continue; }
    regCount++;
    registeredNow.add(ch.target);
    accepted.push(ch);
  }
  const all = new Set([...ids, ...registeredNow]);
  // 登場の id を直す (companion→相棒、npc_ada→ada、名前→id)。名前のない呼び名 (guard など) は落とすだけ
  p.mentions = p.mentions.flatMap((m) => {
    if (all.has(m.id)) return [m];
    const r = resolveId(s, m.id, all);
    if (all.has(r) && r !== "none") return [{ ...m, id: r }];
    if (isNamedId(r)) {
      fatal.push(`この場面にいない人物「${m.id}」を登場させた。`);
      return [m];
    }
    dropped.push(`mention ${m.id}: 名前のない呼び名なので無視`);
    return [];
  });
  // 記憶カード: 話し手・記憶の番号・話し方・知らないはずの名前
  fatal.push(...checkLines(s, b, p));
  const offTier = findOffTier(s, b, p.mentions);
  if (offTier.length) fatal.push(`ほかの段階の人物「${offTier.join("、")}」を場面に登場させた。人物は自分の段階の場所でしか登場しない（名前を話題に出すだけならよい）。`);

  const npcIds = new Set(b.npcs.map((n) => n.id));
  let goldBudget = Math.max(0, IMPROV_GOLD_PER_MAP - s.improvGold);
  for (const ch of p.state_changes) {
    if (ch.op === "register_npc") continue;
    const why = (msg: string) => dropped.push(`${ch.op} ${ch.target}: ${msg}`);
    if (!ch.reason || !ch.reason.trim()) { why("reasonがない"); continue; }
    switch (ch.op) {
      case "stat": {
        const amt = ch.amount;
        if (amt === null || !Number.isFinite(amt) || amt === 0) { why("amountが不正"); continue; }
        if (ch.key === "hp" || ch.key === "mind") {
          accepted.push({ ...ch, target: "player", amount: clamp(Math.round(amt), -10, 10) });
        } else if (ch.key === "gold") {
          let a = clamp(Math.round(amt), -10, 20);
          if (a > 0) {
            a = Math.min(a, goldBudget);
            goldBudget -= a;
          }
          if (a === 0) { why("金貨の予算を超えた"); continue; }
          accepted.push({ ...ch, target: "player", amount: a });
        } else why("statのkeyが不正");
        break;
      }
      case "affinity": {
        if (!npcIds.has(ch.target)) { why("この場面の人物ではない"); continue; }
        if (ch.amount === null || !Number.isFinite(ch.amount) || ch.amount === 0) { why("amountが不正"); continue; }
        accepted.push({ ...ch, amount: clamp(Math.round(ch.amount), -15, 15) });
        break;
      }
      case "flag": {
        if (!ch.key || !/^ev_[a-z0-9_]{1,30}$/.test(ch.key)) { why("ev_で始まる一時フラグだけ"); continue; }
        accepted.push(ch);
        break;
      }
      case "reveal_fact": {
        if (!ch.value || !ch.value.trim()) { why("事実の内容がない"); continue; }
        accepted.push(ch);
        break;
      }
      default:
        why("許可されていないop");
    }
  }
  return { fatal, soft, accepted, dropped };
}

/** 検査済みの変更を反映し、画面に出す変化 (理由つき) を返す */
export function applyChanges(s: GameState, changes: StateChange[]): ChangeView[] {
  const views: ChangeView[] = [];
  const T = CHANGE_TEXT[s.lang];
  for (const ch of changes) {
    switch (ch.op) {
      case "register_npc":
        s.extras.push({ id: ch.target, name: ch.name!, desc: ch.desc ?? "" });
        break;
      case "stat": {
        const k = ch.key as "hp" | "mind" | "gold";
        let amt = ch.amount!;
        if (k === "mind" && amt < 0) amt = -mindLoss(s, -amt);
        const before = s[k];
        const max = k === "gold" ? Number.MAX_SAFE_INTEGER : k === "hp" ? derived(s).maxHp : 100;
        s[k] = clamp(before + amt, 0, max);
        const d = s[k] - before;
        if (k === "gold" && d > 0) s.improvGold += d;
        if (d !== 0) views.push({ label: `${STAT_NAMES[s.lang][k]} ${d > 0 ? "+" : ""}${d}`, reason: ch.reason, tone: d > 0 ? "up" : "down" });
        break;
      }
      case "affinity": {
        const rel = s.npcs[ch.target];
        if (!rel) break;
        const amt = ch.amount! > 0 ? Math.round(ch.amount! * affinityGainMult(s)) : ch.amount!;
        if (amt === 0) break;
        rel.affinity = clamp(rel.affinity + amt, -100, 100);
        const name = CHARACTERS.find((c) => c.id === ch.target)!.name[s.lang];
        views.push({ label: T.trust(name, `${amt > 0 ? "+" : ""}${amt}`), reason: ch.reason, tone: amt > 0 ? "up" : "down" });
        break;
      }
      case "flag":
        s.flags[ch.key!] = ch.value !== "false";
        break;
      case "reveal_fact":
        if (!s.knows.includes(ch.value!)) {
          s.knows.push(ch.value!);
          views.push({ label: T.fact, reason: ch.value!, tone: "info" });
        }
        break;
    }
  }
  return views;
}
