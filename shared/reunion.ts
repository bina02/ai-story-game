// 最終章の再会: マップで出会った人物が王都に戻り、プレイヤーがその人にしたことに応じて助けたり邪魔したりする。
// 場面は増やさない。最終章の既存の場面の中に「席」が3つ (城門 or 地下水路、北の塔、玉座の間) あり、
// 席ごとに順番どおりで条件に合う最初の1人だけが出る。

import { josa } from "./josa";
import type { EventDef, OutcomeId } from "./data/events";
import { character } from "./data/world";
import type { L, Lang } from "./i18n";
import type { Bond, BondKind, GameState, Reunion, ReunionSlot } from "./types";

const n = (ja: string, ko: string): L => ({ ja, ko });

/** 恨みを持たない人物 (原恨が生じない) */
const NO_GRUDGE = ["anselm", "martha", "elsa", "sera"];
/** 性向 -60 以下では現れない善い人物 */
const KIND = ["elna", "martha", "sera", "anselm", "lize"];
/** 席ごとの順番 */
export const SLOT_ORDER: Record<ReunionSlot, string[]> = {
  gate: ["lize", "rou", "elna", "gren"],
  drain: ["dolf"],
  tower: ["oscar", "anselm", "martha"],
  throne: ["elsa", "sera", "zaid"],
};

/** 恩とみなす結末 */
const GOOD: OutcomeId[] = ["success", "cooperate", "found", "half", "win"];
export const HELP_AFFINITY = 20;
export const GRUDGE_AFFINITY = -10;

/** 調整用 (シミュレーションで効果を切って比べる) */
export const REUNION = { effects: true };

/** 事件が終わったとき、その事件の人物ごとに縁を記録する */
export function recordBonds(s: GameState, ev: EventDef, outcome: OutcomeId, threat: boolean, wonFight: boolean) {
  if (ev.kind === "alignment") return;
  const o = ev.outcomes[outcome];
  if (!o) return;
  s.bonds ??= {};
  // 修道院の献金箱を空けたことは、セラの耳に入る (再会の席には出ないが、結末で触れる)
  if (ev.id === "mo_shrine" && outcome === "done") s.bonds.sera = { kind: "wronged", memo: `${ev.title[s.lang]}: ${o.label[s.lang]}`, event: ev.id };
  for (const id of ev.npcs) {
    const aff = s.npcs[id]?.affinity ?? 0;
    let kind: BondKind = "none";
    if (id === "rou" && ev.id === "fo_outlaws") {
      // 決闘に勝って認められれば恩。断られたロウは現れない (恨みもない)
      kind = outcome === "cooperate" ? "helped" : "none";
    } else if (id === "zaid") {
      kind = outcome === "accept" ? "wronged" : wonFight ? "helped" : "none";
    } else if (id === "lize") {
      kind = outcome === "success" ? "helped" : outcome === "fail" ? "wronged" : "none";
    } else {
      const betrayed = outcome === "betray" && id === ev.npc;
      if (betrayed || outcome === "fail" || threat || aff <= GRUDGE_AFFINITY) kind = "wronged";
      else if (GOOD.includes(outcome) && aff >= HELP_AFFINITY) kind = "helped";
    }
    if (kind === "wronged" && NO_GRUDGE.includes(id)) kind = "none";
    const memo = `${ev.title[s.lang]}: ${o.label[s.lang]}${threat ? (s.lang === "ja" ? "（脅して従わせた）" : "(협박해서 따르게 했다)") : ""}`;
    s.bonds[id] = { kind, memo, event: ev.id };
  }
}

/** 席に出る人物を決める (一度決めたら変えない) */
export function pickReunion(s: GameState, slot: ReunionSlot): Reunion | null {
  if (!REUNION.effects) return null;
  s.finale.reunion ??= {};
  const done = s.finale.reunion[slot];
  if (done !== undefined) return done;
  const bonds = s.bonds ?? {};
  const evil = s.alignment <= -60;
  let r: Reunion | null = null;
  // 悪の道: 城門にはグレン、玉座の間にはロウ (恨みがなければ手を貸す)
  const rogue = slot === "gate" ? "gren" : slot === "throne" ? "rou" : null;
  if (evil && rogue && bonds[rogue] && bonds[rogue].kind !== "wronged") r = { id: rogue, kind: "helped" };
  // 偽の書類で守ったエルザは、玉座の間に必ず現れる
  if (!r && slot === "throne" && s.flags.elsa_safe && !evil) r = { id: "elsa", kind: "helped" };
  if (!r)
    for (const id of SLOT_ORDER[slot]) {
      const b = bonds[id];
      if (!b || b.kind === "none") continue;
      if (evil && KIND.includes(id)) continue;
      if (!SCENE[id]?.[b.kind as "helped" | "wronged"]) continue; // その縁で起きることがない (席に出ない)
      r = { id, kind: b.kind as "helped" | "wronged" };
      break;
    }
  s.finale.reunion[slot] = r;
  return r;
}

export function reunionAt(s: GameState, slot: ReunionSlot): Reunion | null {
  if (!REUNION.effects) return null;
  return s.finale.reunion?.[slot] ?? null;
}

/** 再会したときの出来事 (AI への指示。効果はコードが別に反映する) */
const SCENE: Record<string, { helped?: L; wronged?: L }> = {
  lize: {
    helped: n("リーゼが父バレンに「灰が降ったら戸を閉めろ」と伝え、バレンが城門を開ける。", "리제가 아버지 바렌에게 \"재가 내리면 문을 닫아라\"를 전하고, 바렌이 성문을 열어 준다."),
    wronged: n("娘を救えなかったバレンは宰相の側に残り、城門の守りを固めている。", "딸을 구하지 못한 바렌은 재상 편에 남아 성문 수비를 굳히고 있다."),
  },
  rou: {
    helped: n("ロウの義賊たちが加勢に来て、城門の衛兵を引きつける。", "로우의 의적들이 가세하러 와서 성문 경비병을 끌어낸다."),
  },
  elna: {
    helped: n("エルナと避難民たちが城門の前で騒ぎを起こし、衛兵を引きつける。", "엘나와 피난민들이 성문 앞에서 소란을 피워 경비병을 끌어낸다."),
    wronged: n("見捨てられた避難民たちが「あの人だ」と叫び、衛兵が集まってくる。", "버려진 피난민들이 \"저 사람이다\"라고 외쳐 경비병이 몰려든다."),
  },
  gren: {
    helped: n("グレンが衛兵の交代の時刻をこっそり教える。", "그렌이 경비 교대 시간을 몰래 알려 준다."),
    wronged: n("グレンが情報を流したため、城門の警備が厚い。", "그렌이 정보를 흘려 성문 경비가 삼엄하다."),
  },
  dolf: {
    helped: n("ドルフが目を覚ました鉱夫たちを連れて水路を案内し、影の猟犬を避けて進める。", "돌프가 깨어난 광부들을 데리고 수로를 안내해, 그림자 들개를 피해 나아간다."),
    wronged: n("裏切ったドルフが水路で待ち伏せていて、影の猟犬をけしかける。", "배신한 돌프가 수로에서 매복하고 있다가 그림자 들개를 풀어 놓는다."),
  },
  oscar: {
    helped: n("オスカーが看守たちを別の場所へ行かせ、灰の騎士を手負いにしておいた。", "오스카가 간수들을 다른 곳으로 보내고, 재의 기사를 다치게 해 두었다."),
    wronged: n("オスカーが警鐘を鳴らし、灰の騎士が待ち構えている。", "오스카가 경종을 울려 재의 기사가 기다리고 있다."),
  },
  anselm: {
    helped: n("アンセルムが封印石の部屋へ続く秘密の階段へ案内する。", "안셀름이 봉인석 방으로 이어지는 비밀 계단으로 안내한다."),
  },
  martha: {
    helped: n("マーサが孫に持たせた塩の袋を二つ届けてくれる。", "마사가 손주 편에 소금 주머니 두 개를 보내온다."),
  },
  elsa: {
    helped: n("エルザが使用人たちと広間の鏡の布を取り払い、ヴォルグの遅れる影を貴族たちの前にさらす。", "엘자가 하인들과 함께 대전의 거울 천을 걷어, 볼그의 늦게 따라오는 그림자를 귀족들 앞에 드러낸다."),
  },
  sera: {
    helped: n("セラが王の遺言を掲げ、それが本物だと証言する。", "세라가 왕의 유언장을 들고 나서서 그것이 진짜임을 증언한다."),
  },
  zaid: {
    helped: n("断られて敗れたザイドが、帝国と黒魔石の取引を証言する。", "거절당하고 패한 자이드가 제국과 흑마석 거래를 증언한다."),
    wronged: n("金を受け取ったことを持ち出し、ザイドが主人公を「帝国の手先」だと告発する。", "돈을 받은 일을 꺼내며 자이드가 주인공을 \"제국의 끄나풀\"이라고 고발한다."),
  },
};
const ROGUE_THRONE = n("ロウが即位式の混乱に紛れて貴族の宝を奪いながら、道を開く。", "로우가 즉위식의 혼란을 틈타 귀족들의 보물을 털며 길을 열어 준다.");

/** 席に人物が出るなら、AI への指示を返す */
export function reunionExtra(s: GameState, slot: ReunionSlot): string | null {
  const r = pickReunion(s, slot);
  if (!r) return null;
  const lang: Lang = s.lang;
  const text = slot === "throne" && r.id === "rou" ? ROGUE_THRONE[lang] : SCENE[r.id]?.[r.kind]?.[lang];
  if (!text) return null;
  const name = character(r.id).name[lang];
  const memo = s.bonds?.[r.id]?.memo ?? "";
  return lang === "ja"
    ? `再会: ${name}が現れる。${text}${memo ? `以前の出来事「${memo}」に、${name}の言葉で具体的に触れること。` : ""}`
    : `재회: ${josa(name, "이")} 나타난다. ${text}${memo ? ` 예전 일 ${josa(`「${memo}」`, "을")} ${name}의 말로 구체적으로 언급할 것.` : ""}`;
}

/** エンディングに渡す、出会った人物の縁 */
export function bondList(s: GameState): { id: string; name: string; bond: BondKind; memo: string }[] {
  return Object.entries(s.bonds ?? {}).map(([id, b]: [string, Bond]) => ({ id, name: character(id).name[s.lang], bond: b.kind, memo: b.memo }));
}
