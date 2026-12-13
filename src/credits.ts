// クレジット表記。音源を差し替えたら public/audio/README.md と一緒にここも更新する。
import type { Lang } from "../shared/i18n";

export type CreditSection = {
  role: Record<Lang, string>;
  name: string;
  url?: string;
  license?: { name: string; url: string };
  items?: string[];
};

export const CREDITS: CreditSection[] = [
  {
    role: { ja: "音楽", ko: "음악" },
    name: "Tanner Helland",
    url: "https://tannerhelland.com/music.html",
    license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
    items: ["Destiny", "Surreptitious", "Unknown", "Ominosity", "The Haunting", "Defiance", "Assault on Mist Castle", "Daybreak", "Hidden Tears"],
  },
  {
    role: { ja: "効果音", ko: "효과음" },
    name: "Kenney — Interface Sounds",
    url: "https://kenney.nl/assets/interface-sounds",
    license: { name: "CC0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  },
  { role: { ja: "物語生成AI", ko: "이야기 생성 AI" }, name: "Claude (Anthropic)" },
];
