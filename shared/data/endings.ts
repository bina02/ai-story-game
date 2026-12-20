// 결말 계열 (어느 계열인지는 코드가 정한다: shared/rules.ts decideFamily, shared/game.ts finishGame). 글은 shared/story 에 있다.

import type { L } from "../i18n";

export type EndingCategory = "happy" | "dark" | "twist" | "open" | "tragic";
export type EndingFamilyId = "seal_kept" | "devil_slain" | "elia_saved" | "fourth_guardian" | "new_beast" | "walk_away" | "devil_freed" | "true_slain";

export type EndingFamily = {
  id: EndingFamilyId;
  order: number;
  title: L;
  category: EndingCategory;
  hidden?: boolean; // 숨은 결말 (보기 전에는 도감에 제목도 나오지 않는다)
  skeleton: L; // 한 줄 요약
};

const n = (ja: string, ko: string): L => ({ ja, ko });

export const ENDING_FAMILIES: EndingFamily[] = [
  { id: "seal_kept", order: 1, title: n("守られた封印", "지켜진 봉인"), category: "happy", skeleton: n("三匹の獣をすべて生かし、聖女の体に宿ったものを倒して、千年の封印を守り抜く。", "세 짐승을 모두 살리고, 성녀의 몸에 든 것을 쓰러뜨려 천 년의 봉인을 지켜 낸다.") },
  { id: "devil_slain", order: 2, title: n("獣のいない朝", "짐승 없는 아침"), category: "happy", skeleton: n("獣は失ったが、聖女の口を借りるものを自分の手で倒す。", "짐승은 잃었지만, 성녀의 입을 빌린 것을 제 손으로 쓰러뜨린다.") },
  { id: "elia_saved", order: 3, title: n("エリという名", "엘리라는 이름"), category: "twist", skeleton: n("本当の名で呼ばれた聖女エリアが、声から自分を取り戻す。", "진짜 이름으로 불린 성녀 엘리아가 목소리에게서 자신을 되찾는다.") },
  { id: "fourth_guardian", order: 4, title: n("四匹目の守り手", "네 번째 수호자"), category: "twist", skeleton: n("解き放たれた悪魔をイルサの言葉で縛り直し、カレル自身が四匹目の守り手として封印のそばに残る。", "풀려난 악마를 이르사의 말로 다시 묶고, 카렐 자신이 네 번째 수호자가 되어 봉인 곁에 남는다.") },
  { id: "new_beast", order: 5, title: n("新しい魔獣", "새로운 마수"), category: "dark", skeleton: n("倒したものの力を受け入れ、カレルが新しい魔獣になる。", "쓰러뜨린 것의 힘을 받아들여, 카렐이 새로운 마수가 된다.") },
  { id: "walk_away", order: 6, title: n("背中の赤い月", "등 뒤의 붉은 달"), category: "open", skeleton: n("最後の戦いに背を向けて去る。背中に赤い月が昇る。", "마지막 싸움에 등을 돌리고 떠난다. 등 뒤로 붉은 달이 뜬다.") },
  { id: "devil_freed", order: 7, title: n("三つの心臓", "세 개의 심장"), category: "tragic", skeleton: n("狩人は倒れ、悪魔が解き放たれる。", "사냥꾼은 쓰러지고, 악마가 풀려난다.") },
  { id: "true_slain", order: 8, title: n("悪魔を斬る", "악마를 베다"), category: "happy", hidden: true, skeleton: n("目も手も心臓も取り戻した悪魔を、ひとりで斬り伏せる。", "눈과 손과 심장을 모두 되찾은 악마를 혼자서 베어 넘긴다.") },
];

/** 숨은 보스를 쓰러뜨린 사람의 칭호 */
export const ETERNAL_DAWN_TITLE = n("悪魔を斬った者", "악마를 벤 자");

export function endingFamily(id: string): EndingFamily {
  const f = ENDING_FAMILIES.find((x) => x.id === id);
  if (!f) throw new Error(`unknown ending family: ${id}`);
  return f;
}
