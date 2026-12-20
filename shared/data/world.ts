// 세계관 「세 짐승의 봉인」의 정사 (canon). 표시되는 글만 언어마다 다르다 (L = { ja, ko }).
// 지도는 단계마다 여러 곳을 둘 수 있다 (지금은 단계마다 한 곳). 한 단계에 여러 곳이 있으면 그중 하나가 뽑힌다.

import type { L } from "../i18n";

export type Temperament = "kind" | "shady" | "enemy" | "neutral";

export type CanonCharacter = {
  id: string;
  name: L;
  age: L;
  role: L;
  speech: L; // 1인칭과 말투
  personality: L;
  maps: string[]; // 나오는 지도 ("any" = 어디서나, "capital" = 수도)
  betrayBase: number; // 배신 확률의 기본값 0~1
  temperament: Temperament;
  secret?: L;
};

/** 1 초반 → 2 → 3 중반 → 4 → 5 후반. 6 = 수도 (최종장) */
export type Stage = 1 | 2 | 3 | 4 | 5;

export type MapDef = {
  id: string;
  tier: Stage;
  day: number; // 도착하는 날
  name: L;
  desc: L;
  npcs: string[];
  gains: L; // 주로 얻는 것
};

const n = (ja: string, ko: string): L => ({ ja, ko });

export const WORLD_ID = "three_seals";

export const TITLE: L = n("三匹の獣の封印", "세 짐승의 봉인");

export const PREMISE: L = n(
  "グラーベン王国。三年前から、肉が黒く固まる疫病が広がり、怪物が現れるようになった。王都の大聖堂の聖女エリアは、祈りのなかで啓示を受けたと告げた。病の源は、大河の白い蛇、黒い森の火角の鹿、鐘楼の鴉という古い三匹の魔獣だという。三匹の心臓を大聖堂の祭壇の火で焼けば、病の根は断たれる。ただしその火が心臓を焼けるのは、六日後に昇る赤い月の夜だけ。その夜を逃せば、次の赤い月まで病は止まらない。聖女は、心臓を持ち帰った者に賞金を約束して狩人を集めた。",
  "그라벤 왕국. 3년 전부터 살이 검게 굳는 역병이 번지고 괴물이 나타나기 시작했다. 수도 대성당의 성녀 엘리아는 기도 중에 계시를 받았다고 말했다. 병의 근원은 큰 강의 흰 뱀, 검은 숲의 불뿔 사슴, 종탑의 까마귀라는 오래된 세 마수라고 했다. 세 마수의 심장을 대성당 제단의 불에 태우면 병의 뿌리가 끊어진다. 다만 그 불이 심장을 태울 수 있는 것은 엿새 뒤 붉은 달이 뜨는 밤뿐이다. 그 밤을 놓치면 다음 붉은 달이 뜰 때까지 병은 멈추지 않는다. 성녀는 심장을 가져오는 사람에게 현상금을 약속하고 사냥꾼을 모았다.",
);

export const OPENING: Record<"karel", L> = {
  karel: n(
    "一日目の朝、王都の大聖堂の広場。流れ者の怪物狩りカレルは、聖女エリアから三匹の魔獣を討てという召喚状を受け取る。城門を出たところで、疫病に狂った狼が襲いかかる。",
    "첫째 날 아침, 수도 대성당 광장. 떠돌이 괴물 사냥꾼 카렐은 성녀 엘리아에게서 세 마수를 베라는 소환장을 받는다. 성문을 나서자마자 역병에 미친 늑대가 덤벼든다.",
  ),
};

/** 4단계가 되기 전에는 이야기 글에 나오지 않는 말 (흑막은 끝까지 숨긴다) */
export const DEMON_WORDS: Record<"ja" | "ko", string[]> = {
  ja: ["悪魔"],
  ko: ["악마"],
};
/** 이 세계에 없는 말 (예전 세계관의 이름). 글 검사에서 쓴다 */
export const FORBIDDEN: Record<"ja" | "ko", string[]> = {
  ja: ["リアン", "ミラ", "ヴォルグ", "アズレム", "アルデリア", "黒手"],
  ko: ["리안", "미라", "볼그", "아즈렘", "아르델리아", "흑수"],
};

export const CHARACTERS: CanonCharacter[] = [
  {
    id: "karel",
    name: n("カレル", "카렐"),
    age: n("30歳", "30세"),
    role: n("金で怪物を狩る流れ者の狩人", "돈을 받고 괴물을 잡는 떠돌이 사냥꾼"),
    speech: n("一人称「俺」。口数の少ない常体", "1인칭 「나」. 말수 적은 반말"),
    personality: n("仕事には手を抜かないが、殺さなくていいものは殺したくない", "일은 허투루 하지 않지만, 죽이지 않아도 되는 것은 죽이고 싶지 않다"),
    maps: ["any"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "elia",
    name: n("聖女エリア", "성녀 엘리아"),
    age: n("24歳", "24세"),
    role: n("王都の大聖堂の聖女。三年前、祈りのさなかに声を聞くようになった", "수도 대성당의 성녀. 3년 전 기도하다가 목소리를 듣기 시작했다"),
    speech: n("一人称「わたくし」。静かな敬体", "1인칭 「저」. 조용한 존댓말"),
    personality: n("穏やかで疑いを知らない。ときおり、別人のような目をする", "온화하고 의심을 모른다. 이따금 다른 사람 같은 눈을 한다"),
    maps: ["capital"],
    betrayBase: 0,
    temperament: "neutral",
    secret: n("エリアが聞いている声は神ではなく、三匹の獣に封じられた悪魔のもの", "엘리아가 듣는 목소리는 신이 아니라, 세 짐승이 가둔 악마의 것이다"),
  },
  {
    id: "walter",
    name: n("聖騎士長ヴァルター", "성기사 대장 발터"),
    age: n("45歳", "45세"),
    role: n("大聖堂の聖騎士団を率いる。獣を祀る「守り人」を異端として狩る", "대성당 성기사단을 이끈다. 짐승을 섬기는 「지킴이」를 이단으로 잡으러 다닌다"),
    speech: n("一人称「私」。硬い常体", "1인칭 「나」. 딱딱한 반말"),
    personality: n("聖女の言葉を疑わない。疫病で妻子を失った", "성녀의 말을 의심하지 않는다. 역병으로 아내와 아이를 잃었다"),
    maps: ["capital"],
    betrayBase: 0,
    temperament: "enemy",
  },
  {
    id: "dora",
    name: n("ドーラ", "도라"),
    age: n("50代", "50대"),
    role: n("疫病の村ヘルンの薬師", "역병 마을 헤른의 의원"),
    speech: n("一人称「あたし」。きっぱりした常体", "1인칭 「나」. 딱 부러지는 반말"),
    personality: n("病人を最後まで見捨てない。村人を恐れてはいない", "환자를 끝까지 버리지 않는다. 마을 사람들을 겁내지 않는다"),
    maps: ["plague_village"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "hanna",
    name: n("赤いハンナ", "붉은 한나"),
    age: n("28歳", "28세"),
    role: n("同じ賞金を狙う狩人。赤い外套と弩", "같은 현상금을 노리는 사냥꾼. 붉은 외투와 석궁"),
    speech: n("一人称「あたし」。軽口の常体", "1인칭 「나」. 농담 섞인 반말"),
    personality: n("金に正直。借りは返すが、先に取れるなら取る", "돈에 솔직하다. 빚은 갚지만, 먼저 챙길 수 있으면 챙긴다"),
    maps: ["great_river"],
    betrayBase: 0.35,
    temperament: "shady",
  },
  {
    id: "irsa",
    name: n("イルサ", "이르사"),
    age: n("70代", "70대"),
    role: n("獣に仕えてきた古い人々「守り人」の老婆", "짐승을 섬겨 온 옛 사람들 「지킴이」의 노파"),
    speech: n("一人称「わし」。ゆっくりした常体", "1인칭 「나」. 느릿한 반말"),
    personality: n("怒らず、急がない。聞かれたことにだけ答える", "화내지 않고 서두르지 않는다. 묻는 말에만 답한다"),
    maps: ["ruined_abbey", "capital"],
    betrayBase: 0,
    temperament: "kind",
  },
  {
    id: "gillen",
    name: n("ギレン", "길렌"),
    age: n("19歳", "19세"),
    role: n("聖騎士団から逃げ出した若い従士", "성기사단에서 달아난 젊은 종자"),
    speech: n("一人称「僕」。おびえた敬体", "1인칭 「저」. 겁먹은 존댓말"),
    personality: n("命令に従ってきたが、もう従えなくなった", "명령을 따라 왔지만 더는 따를 수 없게 되었다"),
    maps: ["capital_ruins"],
    betrayBase: 0,
    temperament: "kind",
  },
];

export const PLAYABLE = ["karel"] as const;
export type PlayableId = (typeof PLAYABLE)[number];

export const MAPS: MapDef[] = (
  [
    {
      id: "plague_village",
      tier: 1,
      day: 1,
      name: n("疫病の村ヘルン", "역병 마을 헤른"),
      desc: n("聖女エリアの生まれた村。病人の家に板が打ちつけられている", "성녀 엘리아가 태어난 마을. 환자의 집에 판자가 못질되어 있다"),
      npcs: ["dora"],
      gains: n("依頼の金貨・聖女の昔の話", "의뢰 금화·성녀의 옛이야기"),
    },
    {
      id: "great_river",
      tier: 2,
      day: 2,
      name: n("大河の渡し", "큰 강 나루"),
      desc: n("白い蛇が舟を沈める大河。渡しの村は飢えている", "흰 뱀이 배를 뒤집는 큰 강. 나루 마을은 굶주리고 있다"),
      npcs: ["hanna"],
      gains: n("蛇の巣の場所・最初の獣", "뱀 굴의 위치·첫 번째 짐승"),
    },
    {
      id: "ruined_abbey",
      tier: 3,
      day: 3,
      name: n("崩れた修道院", "무너진 수도원"),
      desc: n("エリアが見習いだった古い修道院。壁画が削り取られている", "엘리아가 수련하던 옛 수도원. 벽화가 긁혀 나가고 있다"),
      npcs: ["irsa"],
      gains: n("壁画の拓本・地下墓所の道", "벽화 탁본·지하 납골당 길"),
    },
    {
      id: "black_forest",
      tier: 4,
      day: 4,
      name: n("黒い森", "검은 숲"),
      desc: n("年ごとに広がって村を呑む森。入った者は戻らない", "해마다 넓어져 마을을 삼키는 숲. 들어간 사람은 돌아오지 않는다"),
      npcs: [],
      gains: n("森の奥の秘密・二匹目の獣", "숲 안쪽의 비밀·두 번째 짐승"),
    },
    {
      id: "capital_ruins",
      tier: 5,
      day: 5,
      name: n("王都の前の廃墟", "수도 앞 폐허"),
      desc: n("鴉の群れが渦を巻く、崩れた鐘楼の町。聖騎士団が陣を張っている", "까마귀 떼가 소용돌이치는 무너진 종탑의 마을. 성기사단이 진을 치고 있다"),
      npcs: ["gillen"],
      gains: n("鐘楼の鍵・聖女の密書・三匹目の獣", "종탑 열쇠·성녀의 밀서·세 번째 짐승"),
    },
  ] satisfies MapDef[]
).sort((a, b) => a.tier - b.tier);

export const CAPITAL_PLACES: { id: string; name: L; desc: L }[] = [
  { id: "castle_gate", name: n("王都の城門", "수도 성문"), desc: n("赤い月の夜、聖騎士が固める城門", "붉은 달 밤, 성기사들이 지키는 성문") },
  { id: "drain", name: n("地下墓所の道", "지하 납골당 길"), desc: n("修道院から大聖堂の地下へ続く古い墓所", "수도원에서 대성당 지하로 이어지는 옛 납골당") },
  { id: "north_tower", name: n("鐘楼の地下牢", "종탑 지하 감옥"), desc: n("守り人たちが閉じ込められている", "지킴이들이 갇혀 있다") },
  { id: "throne_hall", name: n("大聖堂の祭壇", "대성당 제단"), desc: n("三つの心臓を待つ祭壇", "세 개의 심장을 기다리는 제단") },
];

export function character(id: string): CanonCharacter {
  const c = CHARACTERS.find((x) => x.id === id);
  if (!c) throw new Error(`unknown character: ${id}`);
  return c;
}

export function mapDef(id: string): MapDef {
  const m = MAPS.find((x) => x.id === id);
  if (!m) throw new Error(`unknown map: ${id}`);
  return m;
}

export const isPlayable = (id: unknown): id is PlayableId => id === "karel";
