// 画面の文言 (日本語 / 韓国語)
import type { Lang } from "../shared/i18n";

export const UI = {
  ja: {
    appTagline: "AIが紡ぐ選択式ノベル",
    title: "没落の王国",
    hook: "死んだはずの王を、三日のうちに救い出せ。",
    newGame: "新しく始める",
    continue: "続きから",
    dex: "エンディング図鑑",
    settings: "設定",
    back: "← 戻る",
    pickCharacter: "人物を選ぶ",
    overwriteNote: "※ 新しく始めると、今の続きは消えます。",
    loading: "物語を紡いでいます",
    log: "これまで",
    close: "閉じる",
    demo: "デモモード: AIの代わりに固定の文章で動いています",
    toEnding: "結末へ",
    finalChoice: "― 最後の決断 ―",
    toTitle: "タイトルへ",
    newInDex: "図鑑に新しく登録されました",
    keyChoice: "決定的な選択",
    noEndings: "まだエンディングを見ていません。",
    reached: (name: string, n: number) => `${name}で到達・${n}回`,
    fontSize: (n: number) => `文字の大きさ: ${n}px`,
    textSpeed: "文字の速さ",
    speeds: ["ゆっくり", "ふつう", "はやい", "一瞬で表示"],
    language: "言語 / 언어",
    languageNote: "言語は新しく始めた物語から反映されます。",
    accountNote: "アカウント連携は今後追加予定です。現在、セーブはこの端末にだけ保存されます。",
    error: "エラーが起きました。",
    network: "通信できませんでした。電波の良い場所でもう一度お試しください。",
    server: "サーバーでエラーが起きました。少し待ってからお試しください。",
    toTitleAria: "タイトルへ",
    categories: { happy: "ハッピーエンド", tragic: "悲劇", twist: "どんでん返し", open: "余韻", bad: "バッドエンド" } as Record<string, string>,
    blurbs: {
      rian: "解散させられた騎士団の最後の騎士。正直で短気、弱い者を見捨てられない。",
      mira: "王の侍女。手配中の身。賢く慎重で、王から託された指輪を隠し持つ。",
    } as Record<string, string>,
  },
  ko: {
    appTagline: "AI가 엮어 가는 선택형 노벨",
    title: "몰락한 왕국",
    hook: "죽었다던 왕을, 사흘 안에 구해 내라.",
    newGame: "새로 시작하기",
    continue: "이어하기",
    dex: "엔딩 도감",
    settings: "설정",
    back: "← 뒤로",
    pickCharacter: "인물 고르기",
    overwriteNote: "※ 새로 시작하면 지금 이어하던 이야기는 사라집니다.",
    loading: "이야기를 엮는 중",
    log: "지난 이야기",
    close: "닫기",
    demo: "데모 모드: AI 대신 정해진 문장으로 움직이고 있습니다",
    toEnding: "결말로",
    finalChoice: "― 마지막 결단 ―",
    toTitle: "타이틀로",
    newInDex: "도감에 새로 등록되었습니다",
    keyChoice: "결정적인 선택",
    noEndings: "아직 본 엔딩이 없습니다.",
    reached: (name: string, n: number) => `${name}(으)로 도달 · ${n}회`,
    fontSize: (n: number) => `글자 크기: ${n}px`,
    textSpeed: "글자 속도",
    speeds: ["느리게", "보통", "빠르게", "한 번에 표시"],
    language: "言語 / 언어",
    languageNote: "언어는 새로 시작한 이야기부터 적용됩니다.",
    accountNote: "계정 연동은 앞으로 추가될 예정입니다. 지금은 세이브가 이 기기에만 저장됩니다.",
    error: "오류가 발생했습니다.",
    network: "통신할 수 없습니다. 전파가 잘 잡히는 곳에서 다시 시도해 주세요.",
    server: "서버에서 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
    toTitleAria: "타이틀로",
    categories: { happy: "해피 엔딩", tragic: "비극", twist: "반전", open: "여운", bad: "배드 엔딩" } as Record<string, string>,
    blurbs: {
      rian: "해산된 기사단의 마지막 기사. 정직하고 성급하며, 약한 사람을 두고 보지 못한다.",
      mira: "왕의 시녀. 수배 중인 몸. 영리하고 신중하며, 왕이 맡긴 반지를 숨겨 가지고 있다.",
    } as Record<string, string>,
  },
} satisfies Record<Lang, unknown>;

export type UIText = (typeof UI)["ja"];

export function initialLang(): Lang {
  const saved = localStorage.getItem("asg.lang");
  if (saved === "ja" || saved === "ko") return saved;
  return navigator.language?.toLowerCase().startsWith("ko") ? "ko" : "ja";
}
