// 世界観「没落した王国」の正史 (canon)。
// AI はこのファイルを読むだけで、書き換えることはできない。
// キー順はプロンプトキャッシュのために固定 (実行中に変更しないこと)。

export type CanonCharacter = {
  id: string;
  name: string;
  age: string;
  role: string;
  speech: string; // 一人称と語尾
  personality: string;
  goal: string;
  secret: string;
  secretFlag: string;
  startLocation: string;
};

export type CanonPlace = { id: string; name: string; desc: string };

export type EndingHook = {
  id: string;
  title: string;
  condition: string;
  category: "happy" | "tragic" | "twist" | "open";
  keyFlags: string[];
};

export type World = {
  id: string;
  title: string;
  premise: string;
  opening: string;
  playable: string[]; // プレイヤーが選べる人物 id
  characters: CanonCharacter[];
  places: CanonPlace[];
  items: { id: string; name: string; desc: string; owner: string }[];
  fixedFacts: string[];
  forbidden: string[];
  endingHooks: EndingHook[];
  keyFlags: string[];
};

export const FALLEN_KINGDOM: World = {
  id: "fallen_kingdom",
  title: "没落の王国",
  premise:
    "アルデリア王国。三日前、国王エドリック三世の崩御が発表され、ヴォルグ宰相が摂政を宣言して城門を閉ざした。王立騎士団はひと月前に解散させられている。三日目の正午、ヴォルグの即位式が玉座の間で行われる。",
  opening:
    "一日目の夜。雨の降る城門前。リアンは城門の外に、ミラは城壁の割れ目から抜け出してきたところ。二人はここで初めて出会い、遠くからバレンの衛兵たちが近づいてくる。",
  playable: ["rian", "mira"],
  characters: [
    {
      id: "rian",
      name: "リアン",
      age: "22歳",
      role: "解散させられた騎士団の最後の騎士",
      speech: "一人称は「俺」。ぶっきらぼうな常体「〜だ」「〜だろう」。",
      personality: "正直で短気。弱い者を見捨てられない。",
      goal: "王を救い、騎士団の名誉を取り戻す。",
      secret: "本人も知らないが、国王の隠し子である。",
      secretFlag: "rian_is_heir",
      startLocation: "castle_gate",
    },
    {
      id: "mira",
      name: "ミラ",
      age: "17歳",
      role: "王の侍女。現在は手配中の身",
      speech: "一人称は「私」。丁寧語「〜です」「〜ます」。",
      personality: "賢く慎重。怖がりだが芯は強い。",
      goal: "王から託された印章の指輪を守り、王を救う。",
      secret: "リアンが王の息子であることを、王本人から聞いて知っている。",
      secretFlag: "mira_tells_truth",
      startLocation: "castle_gate",
    },
    {
      id: "baren",
      name: "バレン",
      age: "40代",
      role: "城門の衛兵隊長",
      speech: "一人称は「俺」。短く荒い命令口調「〜しろ」「〜だ」。",
      personality: "無骨で現実的。忠誠と生き残りの間で揺れている。",
      goal: "家族を守る。",
      secret: "宰相に娘を人質に取られている。娘を救えば味方になる。北の塔の鍵を持っている。",
      secretFlag: "baren_daughter_hostage",
      startLocation: "castle_gate",
    },
    {
      id: "volg",
      name: "ヴォルグ宰相",
      age: "50代",
      role: "摂政。黒幕",
      speech: "一人称は「私（わたくし）」。過剰に丁寧「〜ですな」。",
      personality: "冷静で計算高い。決して自分の手は汚さない。",
      goal: "三日目の正午に即位する。",
      secret: "隣国の帝国に王国を売り渡す密約書を持っている。",
      secretFlag: "treaty_exposed",
      startLocation: "regent_manor",
    },
    {
      id: "edric",
      name: "国王エドリック三世",
      age: "60代",
      role: "北の塔の地下に幽閉されている王",
      speech: "一人称は「余」。古風な口調「〜であろう」。",
      personality: "慈愛深いが衰弱している。",
      goal: "王国を正しい者に託す。",
      secret: "リアンは自分の息子である。",
      secretFlag: "rian_is_heir",
      startLocation: "north_tower",
    },
  ],
  places: [
    { id: "castle_gate", name: "城門", desc: "物語の始まりの場所。バレンが守っている。" },
    { id: "town", name: "城下町", desc: "住民、宿屋、噂が集まる場所。" },
    { id: "drain", name: "地下水路", desc: "城の内外をひそかに行き来できる道。" },
    { id: "north_tower", name: "北の塔", desc: "地下に王が幽閉されている。鍵はバレンが持つ。" },
    { id: "regent_manor", name: "宰相邸", desc: "密約書とバレンの娘がいる。" },
    { id: "throne_hall", name: "玉座の間", desc: "即位式が行われる場所。クライマックスの舞台。" },
  ],
  items: [
    { id: "royal_ring", name: "王の印章の指輪", desc: "王の命令を証明する唯一の品。", owner: "mira" },
    { id: "rian_sword", name: "騎士の剣", desc: "リアンが騎士団から受け継いだ剣。", owner: "rian" },
    { id: "tower_key", name: "北の塔の鍵", desc: "北の塔の地下牢を開ける鍵。", owner: "baren" },
  ],
  fixedFacts: [
    "王は生きていて、北の塔の地下にいる（最初はミラだけが知っている）。",
    "即位式は三日目の正午。それまでに王を救えなければヴォルグが王になる。",
    "王の印章の指輪はミラが持って始まる。王の命令を証明する唯一の品である。",
    "魔法は存在しない。信仰（暁の女神）はある。",
    "バレンは最初、宰相の側にいる。",
  ],
  forbidden: ["魔法", "魔術", "呪文", "銃", "火薬", "ドラゴン", "竜", "電気", "スマホ", "携帯電話", "爆弾", "ロボット"],
  endingHooks: [
    { id: "kings_return", title: "王の帰還", condition: "王を救出し、かつ密約書を暴く（treaty_exposed）", category: "happy", keyFlags: ["king_rescued", "treaty_exposed"] },
    { id: "regent_crowned", title: "宰相の即位", condition: "三日目の正午までに王を救えない", category: "tragic", keyFlags: [] },
    { id: "hidden_prince", title: "隠された王子", condition: "rian_is_heir が明かされ、王が亡くなるか譲位する", category: "twist", keyFlags: ["rian_is_heir"] },
    { id: "exile", title: "二人の亡命", condition: "二人が王国を捨てて去る", category: "open", keyFlags: ["left_kingdom"] },
  ],
  keyFlags: ["king_rescued", "treaty_exposed", "rian_is_heir", "mira_tells_truth", "baren_daughter_hostage", "baren_daughter_saved", "baren_ally", "left_kingdom"],
};

export const WORLDS: Record<string, World> = { [FALLEN_KINGDOM.id]: FALLEN_KINGDOM };
