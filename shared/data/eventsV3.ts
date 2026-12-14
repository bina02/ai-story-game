// 事件の深掘り v3 (設計文書「사건 심화 v3」)。v2 の5場面の骨組みの上に4つを重ねる:
// 1) 人物の事情 (motive): ① では隠し、③ 反転で明かす。正面なら半分だけ
// 2) 楽な正解のない決断 B: どの選択肢も何かを失う (cost は選んだときにすぐ払う)
// 3) 探ったときだけ開く3つめの選択肢 (hidden): プレイヤー自身が代価を払って人物を救う
// 4) 後を引くフラグ: 最終章・エンディングの後日談を少しだけ変える (効果は game.ts / reunion.ts)

import type { L } from "../i18n";
import type { Effect, OutcomeId } from "./events";
import type { BOption } from "./eventsV2";
import { MOVED, NEW_V3 } from "./eventsV4";

const n = (ja: string, ko: string): L => ({ ja, ko });

/** 選んだときにすぐ払う代価 (consume = 鞄から消える消耗品) */
export type Cost = Effect & { consume?: string };

export type BOverride = Partial<BOption> & { cost?: Cost };

export type HiddenOption = {
  label: L;
  cost: Cost;
  outcome?: OutcomeId;
  extra?: Effect;
  replace?: Effect;
  omen?: number;
  fight?: boolean;
  betray?: number;
  needs?: { item?: string; flag?: string }; // 開く条件 (塩袋を持っている、など)
};

export type EventV3 = { motive: L; b: BOverride[]; hidden: HiddenOption };

const BASE_V3: Record<string, EventV3> = {
  // ===== 1 国境の村 =====
  bv_escort: {
    motive: n("母親の夫は北の塔の看守で、まだ生きている。灰に憑かれる寸前だ。", "어머니의 남편은 북탑 간수이고, 아직 살아 있다. 재에 홀리기 직전이다."),
    b: [
      { cost: { hp: -15 }, extra: { flags: ["guard_family"] } },
      { label: n("母親が残って追っ手を引きつけると言う", "어머니가 남아 추격대를 끌고 가겠다고 한다"), cost: { mind: -10 } },
      {},
    ],
    hidden: { label: n("看守の制服の紋章を借りて通る", "간수 제복의 문장을 빌려 통과한다"), cost: { mind: -5 }, outcome: "success", extra: { flags: ["guard_family", "blackhand_alert"] } },
  },
  bv_informant: {
    motive: n("グレンは黒手に借りがあり、情報を売らなければ契約を強いられる。", "그렌은 흑수에게 빚이 있어, 정보를 팔지 않으면 계약을 강요당한다."),
    b: [
      { label: n("グレンの借金まで払ってやる", "그렌의 빚까지 갚아 준다"), cost: { gold: -60 }, betray: -100, extra: { affinity: 20, flags: ["gren_free"] } },
      { cost: { mind: -5 } },
      { cost: { npcAffinity: { gren: -10 } } },
    ],
    hidden: { label: n("黒手に偽の情報を流させる", "흑수에게 거짓 정보를 흘리게 한다"), cost: { gold: -20 }, outcome: "cooperate", extra: { flags: ["gren_lie"] } },
  },
  bv_pursuers: {
    motive: n("指揮官は騎士団の出で、家族を人質に取られている。", "지휘관은 기사단 출신이고, 가족이 인질로 잡혀 있다."),
    b: [
      { label: n("命令書を取り、指揮官を村に引き渡す", "명령서를 챙기고 지휘관을 마을에 넘긴다"), cost: { mind: -5 } },
      { label: n("指揮官を逃がしてやる", "지휘관을 놓아준다"), replace: { flags: ["commander_spared"], kindAffinity: 5 } },
    ],
    hidden: { label: n("命令書を書き写し、原本は戻しておく", "명령서를 베끼고 원본은 돌려놓는다"), cost: { mind: -5 }, extra: { flags: ["commander_spared"] } },
  },
  bv_pass: {
    motive: n("役人は灰のことを報告したせいで、家族を脅されている。", "관리는 재를 보고했다가 가족이 협박받고 있다."),
    b: [{ cost: { mind: -5 } }, { cost: { npcAffinity: { elna: -10 } } }, {}],
    hidden: { label: n("一覧の写しをエルナに預け、村の避難を備える", "목록 사본을 엘나에게 맡겨 마을 대피를 준비한다"), cost: { gold: -20 }, outcome: "success", omen: 1, extra: { flags: ["border_evacuated"] } },
  },
  bv_fever: {
    motive: n("子どもの母親はもう灰に憑かれ、北へ消えた。", "아이의 엄마는 이미 홀려 북쪽으로 사라졌다."),
    b: [
      { cost: { hp: -5 }, extra: { flags: ["fever_child"] } },
      { label: n("エルナに預けて先を急ぐ", "엘나에게 맡기고 떠난다") },
    ],
    hidden: { label: n("子どもの名を呼び続けて起こす", "아이의 이름을 계속 불러 깨운다"), cost: { mind: -5 }, outcome: "success", omen: 1, extra: { flags: ["fever_child"] } },
  },
  bv_smuggle: {
    motive: n("箱を運ばなければ、グレンは黒手に指を落とされる。", "상자를 안 옮기면 그렌이 흑수에게 손가락을 잃는다."),
    b: [{ extra: { flags: ["crystal_delivered"] } }, { cost: { npcAffinity: { gren: -20 } } }],
    hidden: {
      label: n("箱を川に捨て、グレンの逃げ道を作る", "상자를 강에 버리고 그렌의 도망길을 만든다"),
      cost: { mind: -5 },
      outcome: "refuse",
      replace: { affinity: 20, flags: ["gren_free", "blackhand_alert"] },
    },
  },

  // ===== 2 黒の森 =====
  fo_wolves: {
    motive: n("群れの頭が灰に憑かれ、群れを駆り立てている。", "무리의 우두머리가 재에 홀려 무리를 몰고 다닌다."),
    b: [{ cost: { hp: -5 }, omen: 1 }, { cost: { mind: -5 } }, { cost: { mind: -5 } }],
    hidden: { label: n("塩をまいて頭を解き放つ", "소금을 뿌려 우두머리를 풀어 준다"), cost: { consume: "salt_pouch" }, extra: { flags: ["wolf_freed"] }, needs: { item: "salt_pouch" } },
  },
  fo_outlaws: {
    motive: n("ロウの部下の半分が黒手に買収されている。", "로우의 부하 절반이 흑수에게 매수되어 있다."),
    b: [
      { label: n("そのまま手を組む", "그대로 손잡는다"), extra: { flags: ["rebels_half"] } },
      { label: n("裏切り者を探すのを手伝う", "배신자 색출을 돕는다"), outcome: "cooperate", cost: { hp: -15 } },
    ],
    hidden: { label: n("裏切り者を使って黒手に偽の出陣日を流す", "배신자를 이용해 흑수에게 거짓 출정일을 흘린다"), cost: { mind: -10 }, outcome: "cooperate", extra: { flags: ["rou_false_date"] } },
  },
  fo_herbs: {
    motive: n("マーサの孫娘が、灰の降る北の村にいる。", "마사의 손녀가 재가 내리는 북쪽 마을에 있다."),
    b: [
      { label: n("薬草を全部マーサに渡す", "약초를 전부 마사에게 준다"), replace: { affinity: 15, alignment: 5 } },
      { label: n("半分は自分たちの分にする", "절반은 우리 몫으로 챙긴다"), cost: { npcAffinity: { martha: -10 } }, extra: { items: ["potion", "potion"] } },
      {},
    ],
    hidden: { label: n("枯れた薬草を焚き、煙で灰の来る向きを読む", "마른 약초를 태워 연기로 재가 오는 방향을 읽는다"), cost: { mind: -5 }, outcome: "success", omen: 1, extra: { flags: ["smoke_read"] } },
  },
  fo_spy: {
    motive: n("密偵は帝国の職人の息子で、父親が名前を忘れかけている。", "밀정은 제국 장인의 아들이고, 아버지가 이름을 잊어 가고 있다."),
    b: [{ cost: { alignment: -5 } }, { replace: { alignment: 5, flags: ["spy_freed"] } }],
    hidden: { label: n("黒魔石の害を書き残させて逃がす", "흑마석의 해악을 글로 남기게 하고 놓아준다"), cost: { mind: -5 }, extra: { flags: ["spy_freed"] } },
  },
  fo_courier: {
    motive: n("伝令は、ゆくえ知れずの騎士団長オーウェンの息子だ。", "전령은 사라진 기사단장 오웬의 아들이다."),
    b: [
      {},
      { label: n("伝令を村へ連れていく", "전령을 마을로 데려간다"), outcome: "found", replace: { alignment: 10, flags: ["knights_half"] }, cost: { gold: -10 } },
    ],
    hidden: { label: n("命令書の裏からオーウェンの居場所を探す", "명령서 뒷면에서 오웬의 행방을 찾는다"), cost: { hp: -10 }, outcome: "found", extra: { flags: ["owen_located"] } },
  },
  fo_bear: {
    motive: n("熊は子を守ろうとして、巣穴の下から上がってきた灰を吸った。", "곰은 새끼를 지키다 굴 밑에서 올라온 재를 마셨다."),
    b: [{ cost: { hp: -5 } }, { label: n("裂け目を下りてみる", "틈을 따라 내려가 본다"), cost: { hp: -10 }, omen: 2, extra: { flags: ["bear_descent"] } }],
    hidden: { label: n("子熊をマーサに預ける", "새끼 곰을 마사에게 맡긴다"), cost: { gold: -10 }, replace: { npcAffinity: { martha: 10 } } },
  },

  // ===== 3 廃坑 =====
  mi_rescue: {
    motive: n("リーゼを見張る傭兵のひとりが、ひそかに彼女を助けてきた。", "리제를 지키던 용병 하나가 몰래 리제를 도와 왔다."),
    b: [
      { cost: { alignment: -5 } },
      { label: n("その傭兵も連れていく", "그 용병도 데려간다"), outcome: "success", cost: { hp: -15 }, extra: { flags: ["lize_merc"] } },
      {},
    ],
    hidden: { label: n("監督の本当の名を突きとめる", "감독관의 진짜 이름을 알아낸다"), cost: { mind: -10 }, outcome: "success", omen: 1, extra: { flags: ["overseer_name"] } },
  },
  mi_guide: {
    motive: n("ドルフの息子が憑かれて、いちばん深い坑道にいる。", "돌프의 아들이 홀려 가장 깊은 갱도에 있다."),
    b: [
      { label: n("ドルフの息子を起こしに行く", "돌프의 아들을 깨우러 간다"), cost: { mind: -10 }, betray: -100, extra: { flags: ["dolf_son"] } },
      { label: n("道案内だけ頼む", "길만 안내받는다"), cost: { gold: -10 } },
      {},
    ],
    hidden: { label: n("歌の出どころに印を残す", "노래의 출처에 표식을 남긴다"), cost: { hp: -5 }, omen: 1, extra: { flags: ["drain_marks"] } },
  },
  mi_cavein: {
    motive: n("ハンスはエルナのもとへ帰ろうとしてここで力尽きた。壁にエルナの名が刻まれている。", "한스는 엘나에게 돌아가려다 여기서 멈췄다. 벽에 엘나의 이름이 새겨져 있다."),
    b: [{ cost: { mind: -5 } }, { label: n("見なかったことにする", "모른 척한다"), cost: { alignment: -5 } }],
    hidden: { label: n("壁の最後の言葉を書き写しておく", "벽의 마지막 글을 베껴 둔다"), cost: { mind: -5 }, outcome: "found", extra: { flags: ["hans_pickaxe", "hans_words"], npcAffinity: { elna: 10 } } },
  },
  mi_bandits: {
    motive: n("坑夫たちは、死んだ家族を返してもらうために契約した。", "광부들은 죽은 가족을 돌려받으려고 계약했다."),
    b: [{}, { cost: { alignment: -5 } }],
    hidden: { label: n("塩で契約の印を消す", "소금으로 계약 인장을 지운다"), cost: { consume: "salt_pouch" }, extra: { flags: ["miners_freed"], alignment: 5 }, needs: { item: "salt_pouch" } },
  },
  mi_wages: {
    motive: n("帳簿を守る傭兵は、病気の子の薬代のために残っている。", "장부를 지키는 용병은 병든 아이의 약값 때문에 남아 있다."),
    b: [{ cost: { kindAffinity: -5 } }, { extra: { flags: ["wages_returned"] } }, {}],
    hidden: { label: n("帳簿を写し、賃金も返す", "장부를 베끼고 품삯도 돌려준다"), cost: { hp: -10 }, outcome: "success", extra: { flags: ["wages_returned"], kindAffinity: 10 } },
  },
  mi_crystal: {
    motive: n("魔石が呼んでいる名は、ヴォルグの妻「イレーネ」だ。", "마석이 부르는 이름은 볼그의 아내 「이레네」다."),
    b: [
      { label: n("手を触れずに置いていく", "손대지 않고 두고 간다"), replace: {}, cost: { mind: -5 } },
      { cost: { mind: -10 } },
    ],
    hidden: { label: n("聞こえた名をそのまま書き留める", "들린 이름을 그대로 적어 둔다"), cost: { mind: -10 }, outcome: "found", omen: 1, replace: { gold: 30, flags: ["irene_name"] } },
  },

  // ===== 4 修道院跡 =====
  mo_records: {
    motive: n("セラは四か月前、王が遺言を残す場に立ち会い、証人の侍女レナを見ている。", "세라는 넉 달 전 왕이 유언을 남기는 자리를 지켜보았고, 증인인 시녀 레나를 보았다."),
    b: [{ cost: { affinity: -10 } }, { replace: { flags: ["seal_lore", "heir_copy"], affinity: 10 } }, {}],
    hidden: {
      label: n("レナのことを尋ね、写しを受け取る", "레나에 대해 묻고 사본을 받는다"),
      cost: { hp: -5 },
      outcome: "cooperate",
      replace: { flags: ["seal_lore", "heir_copy", "lena_story"], mind: 20, affinity: 10 },
    },
  },
  mo_relic: {
    motive: n("ノエルはアンセルムから預かった銀の鈴をなくしたことを、誰にも言えずにいる。", "노엘은 안셀름에게서 맡은 은방울을 잃어버린 일을 아무에게도 말하지 못하고 있다."),
    b: [{ cost: { gold: -20 } }, {}],
    hidden: { label: n("盗賊に依頼主を吐かせる", "도적들에게 의뢰인을 불게 한다"), cost: { hp: -10 }, outcome: "success", extra: { flags: ["thieves_named"] } },
  },
  mo_bandits: {
    motive: n("護符を手放せば、頭目が憑かれていたあいだ忘れていた記憶が一度に戻る。", "부적을 버리면 두목이 홀린 동안 잊었던 기억이 한꺼번에 돌아온다."),
    b: [{ cost: { mind: -5 } }, {}],
    hidden: { label: n("頭目が自分で護符を捨てるよう手を貸す", "두목이 스스로 부적을 버리게 돕는다"), cost: { mind: -10 }, extra: { flags: ["bandit_rebuild"], alignment: 5 } },
  },
  mo_confession: {
    motive: n("アンセルムは、十二年前に宰相を止められなかったことを悔やんでいる。", "안셀름은 12년 전 재상을 막지 못한 일을 후회하고 있다."),
    b: [{ cost: { mind: -5 } }, { cost: { affinity: -5 } }],
    hidden: { label: n("あの日なぜヴォルグを止められなかったのか、アンセルムに問う", "그날 왜 볼그를 막지 못했는지 안셀름에게 묻는다"), cost: { mind: -10 }, outcome: "half", extra: { flags: ["volg_confession"] } },
  },
  mo_pilgrims: {
    motive: n("盗賊のひとりは、巡礼の老婆の憑かれた息子だ。", "도적 중 하나는 순례자 할머니의 홀린 아들이다."),
    b: [{ cost: { hp: -10 }, extra: { flags: ["pilgrim_son"] } }, { cost: { mind: -5 } }, {}],
    hidden: { label: n("老婆に息子の名を呼ばせる", "할머니가 직접 아들의 이름을 부르게 한다"), cost: { hp: -5 }, outcome: "success", extra: { flags: ["pilgrim_son"], alignment: 5 } },
  },
  mo_shrine: {
    motive: n("この祭壇は、三百年前に聖女が最後に祈った場所だ。", "이 제단은 300년 전 성녀가 마지막으로 기도한 곳이다."),
    b: [{ cost: { gold: -10 } }, {}],
    hidden: { label: n("聖女の祈りの言葉を覚えておく", "성녀의 기도문을 외워 둔다"), cost: { mind: -5 }, outcome: "found", extra: { flags: ["saint_prayer"] } },
  },

  // ===== 5 宰相の別邸 =====
  rm_letters: {
    motive: n("エルザはこの件が終われば、追い出されるか、もっとひどい目にあう。", "엘자는 이 일이 끝나면 쫓겨나거나 그보다 나쁜 일을 당한다."),
    b: [{ cost: { affinity: -5 }, extra: { flags: ["letters_both"] } }, { cost: { gold: -20 } }, {}],
    hidden: { label: n("偽の書類を入れておき、エルザを守る", "가짜 문서를 넣어 두어 엘자를 지킨다"), cost: { gold: -30 }, outcome: "success", extra: { flags: ["elsa_safe"], affinity: 10 } },
  },
  rm_steward: {
    motive: n("オスカーは記録官だったころからヴォルグを大切に思ってきた。", "오스카는 볼그를 기록관 시절부터 아꼈다."),
    b: [{ label: n("塔の鍵を頼む", "열쇠를 부탁한다"), cost: { affinity: -10 } }, { outcome: "refuse" }],
    hidden: { label: n("オスカーにヴォルグの昔の姿を語らせる", "오스카에게 볼그의 옛 모습을 이야기하게 한다"), cost: { mind: -5 }, omen: 1, extra: { flags: ["oscar_story"] } },
  },
  rm_guards: {
    motive: n("警備隊長は、塩と鐘を片づけろという命令が気味悪くてならない。", "경비대장은 소금과 종을 치우라는 명령이 꺼림칙하다."),
    b: [{ cost: { mind: -5 } }, { label: n("命令に従うなと説得する", "명령을 따르지 말라고 설득한다"), replace: { flags: ["tower_salt"] }, omen: 0 }],
    hidden: { label: n("塩の一部だけ、こっそり残させる", "소금 일부만 몰래 남겨 두게 한다"), cost: { gold: -20 }, extra: { flags: ["tower_salt"] } },
  },
  rm_vault: {
    motive: n("ヴォルグは毎晩、娘の部屋に寄って蝋燭をともす。", "볼그는 매일 밤 딸의 방에 들러 촛불을 켠다."),
    b: [{ cost: { mind: -5 } }, {}],
    hidden: { label: n("娘の部屋の蝋燭をともしておく", "딸의 방 촛불을 켜 둔다"), cost: { mind: -5 }, outcome: "found", replace: { gold: 30, hp: -20, flags: ["candle_lit"] } },
  },
  rm_feast: {
    motive: n("ギルドの者たちはヴォルグを疑っているが、クララが疑いを抑えてきた。", "길드원들은 볼그를 의심하지만, 클라라가 그 의심을 막아 왔다."),
    b: [{ extra: { flags: ["feast_alarm"] } }, { cost: { mind: -5 } }],
    hidden: {
      label: n("ヴォルグに、妻の名をそっとささやく", "볼그에게 아내의 이름을 속삭인다"),
      cost: { mind: -10 },
      outcome: "cooperate",
      replace: { flags: ["irene_whisper"], affinity: 10 },
      needs: { flag: "irene_name" },
    },
  },
  rm_zaid: {
    motive: n("ザイドも本国で、自分の名を忘れはじめている。", "자이드도 본국에서 이름을 잊어 가기 시작했다."),
    b: [{}, { cost: { mind: -5 } }],
    hidden: {
      label: n("帝国に黒魔石をすべて回収させるよう説き伏せる", "제국이 흑마석을 모두 회수하도록 설득한다"),
      cost: { mind: -10 },
      outcome: "refuse",
      fight: true,
      replace: { flags: ["spy_confession", "empire_closed"], alignment: 5 },
    },
  },
};

/** v4: 移した事件の選択肢の文を差し替え (夜の渡し舟は中身ごと)、新しい事件15個を足す */
export const V3: Record<string, EventV3> = { ...BASE_V3, ...NEW_V3 };
for (const [id, m] of Object.entries(MOVED)) {
  const base = BASE_V3[id];
  if (!base || !m.v3) continue;
  const { bLabels, hiddenLabel, motive, b, hidden } = m.v3;
  const bs = (b ?? base.b).map((o, i) => (bLabels?.[i] ? { ...o, label: bLabels[i]! } : o));
  const h = hidden ?? base.hidden;
  V3[id] = { motive: motive ?? base.motive, b: bs, hidden: hiddenLabel ? { ...h, label: hiddenLabel } : h };
}
