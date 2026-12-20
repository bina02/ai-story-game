// 사건의 다섯 장면 뼈대: ① 도입 → ② 선택 A → ③ 반전 → ④ 선택 B → ⑤ 결말.
// 선택 A 는 정면 / 살핀다 (징조 +1, 숨은 선택지가 열린다) / 꾀 (1~2단계 싸움에서 선공) 의 세 가지로, 효과의 틀은 모든 사건이 같다.
// 장면의 글은 shared/story/ko·ja 에 있다.

import type { L } from "../i18n";
import type { Effect, OutcomeId } from "./events";

const n = (ja: string, ko: string): L => ({ ja, ko });

/** 선택 B 하나 */
export type BOption = {
  label: L;
  outcome?: OutcomeId; // 없으면 코드가 정한다 (싸움의 승패·호감도·배신)
  extra?: Effect; // 결과에 더한다 (달아났거나 실패했으면 더하지 않는다)
  replace?: Effect; // 결과의 효과를 이것으로 바꾼다
  omen?: number; // 징조
  betray?: number; // 배신 확률을 ±%p 움직인다
  fight?: boolean; // 고르면 사건의 적과 싸운다
};

export type EventV2 = {
  a: [L, L, L]; // 정면 / 살핀다 / 꾀
  wile?: Effect; // 꾀를 골랐을 때 바로 더하는 작은 효과
  twistEffect?: Effect;
  b: BOption[];
  /** AI 가 장면을 쓰던 때의 지시문. 지금은 쓰지 않는다 */
  hook?: L;
  twist?: L;
  after?: L;
};

export const V2: Record<string, EventV2> = {
  pv_house: {
    a: [n("獣が逃げ込んだ穀物倉へまっすぐ入る", "짐승이 숨어든 곡식 창고로 곧장 들어간다"), n("板をはがして病の家の中を調べる", "판자를 뜯고 병든 집 안을 살핀다"), n("餌を置いて屋根の上で待つ", "미끼를 놓고 지붕 위에서 기다린다")],
    b: [
      { label: n("病人たちを村の外の納屋へ移す", "환자들을 마을 밖 헛간으로 옮긴다"), outcome: "success", extra: { affinity: 25, flags: ["pv_moved", "elia_past"] } },
      { label: n("村人たちが家を焼くのに任せる", "마을 사람들이 집을 태우게 둔다"), outcome: "success", replace: { gold: 40, npcAffinity: { dora: -30 }, flags: ["pv_burned"] } },
      { label: n("獣の代金だけ受け取って去る", "짐승 값만 받고 떠난다"), outcome: "success" },
    ],
  },
  gr_hanna: {
    a: [n("ハンナの話を最後まで聞く", "한나의 제안을 끝까지 들어 본다"), n("沈められた舟の残骸を調べる", "뒤집힌 배들의 잔해를 살핀다"), n("渡し守ヨナに酒をおごって川の話を聞く", "뱃사공 요나에게 술을 사며 강 이야기를 듣는다")],
    b: [
      { label: n("ハンナと手を組む", "한나와 손잡는다") },
      { label: n("ハンナを帰し、ヨナの舟を借りる", "한나를 돌려보내고 요나의 배를 빌린다"), outcome: "refuse", extra: { flags: ["jona_boat"] } },
    ],
  },
  ab_mural: {
    a: [n("聖騎士たちの前に立ちふさがる", "성기사들 앞을 막아선다"), n("削りかけの壁画を調べる", "긁히다 만 벽화를 살핀다"), n("聖女の召喚状を見せて聖騎士を下がらせる", "성녀의 소환장을 내밀어 성기사들을 물린다")],
    b: [
      { label: n("イルサを裏口から逃がす", "이르사를 뒷문으로 빼낸다"), outcome: "success", extra: { affinity: 25, flags: ["irsa_trust", "drain_route", "elia_prayer"] } },
      { label: n("壁画の拓本を取る", "벽화의 탁본을 뜬다"), outcome: "success", extra: { flags: ["mural_rubbing"] } },
      { label: n("イルサを聖騎士に引き渡す", "이르사를 성기사에게 넘긴다"), outcome: "success", replace: { gold: 60, npcAffinity: { irsa: -30 }, flags: ["irsa_sold"] } },
    ],
  },
  bf_roots: {
    a: [n("急いで森の奥へ入る", "서둘러 숲 깊이 들어간다"), n("消えた人々の跡をたどる", "사라진 사람들의 흔적을 따라간다"), n("木こりのブランに森の道を聞く", "나무꾼 브란에게 숲의 길을 묻는다")],
    b: [
      { label: n("木こりたちが火をかけるのを止める", "나무꾼들이 불을 놓지 못하게 막는다"), extra: { flags: ["bf_fire_stopped"] } },
      { label: n("火をかけるのを手伝う", "불을 놓는 것을 돕는다"), extra: { gold: 30, flags: ["bf_burned"] } },
    ],
  },
  cr_gillen: {
    a: [n("追ってくる聖騎士たちを斬る", "쫓아오는 성기사들을 벤다"), n("ギレンが落とした手紙を読む", "길렌이 떨어뜨린 편지를 읽는다"), n("鴉の群れが降りるほうへギレンを引いて隠れる", "까마귀 떼가 내려앉는 쪽으로 길렌을 끌고 숨는다")],
    b: [
      { label: n("鐘楼の鍵を受け取り、ギレンを行かせる", "종탑 열쇠를 받고 길렌을 보낸다"), outcome: "success", extra: { affinity: 25, flags: ["tower_key"] } },
      { label: n("聖女の密書をもらう", "성녀의 밀서를 챙긴다"), outcome: "success", extra: { flags: ["saint_letter", "elia_letter"] } },
      { label: n("ギレンを聖騎士団に引き渡す", "길렌을 성기사단에 넘긴다"), outcome: "success", replace: { gold: 80, npcAffinity: { gillen: -30 }, flags: ["gillen_sold"] } },
    ],
  },
};

/** 조용한 하루에 넣는 작은 징조 (단계마다) */
export const QUIET_SIGNS: Record<number, L> = {
  1: n("遠くで、誰も鳴らしていない鐘の音がする。", "멀리서 아무도 치지 않는 종소리가 들린다."),
  2: n("川の水が、一瞬だけ逆に流れた。", "강물이 잠깐 거꾸로 흘렀다."),
  3: n("足もとで、低い地鳴りがする。", "발밑에서 낮은 땅울림이 난다."),
  4: n("うたた寝の夢のなかで、誰かがあなたの名を呼ぶ。", "선잠 속 꿈에서 누군가 당신의 이름을 부른다."),
  5: n("真昼なのに、月が赤くにじんで見える。", "한낮인데 달이 붉게 번져 보인다."),
};
