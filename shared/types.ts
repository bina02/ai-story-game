// クライアントとサーバーで共有する型。

export type StatKey = "hp" | "mental" | "money";
export type Stats = Record<StatKey, number>;

export type ChoiceTag = "bold" | "careful" | "social" | "wild";
export type ChoiceAction = "attack" | "move" | "talk" | "observe" | "use";

export type Choice = {
  id: string;
  text: string;
  tag: ChoiceTag;
  action: ChoiceAction;
  target: string;
};

export type Stage = "intro" | "rising" | "crisis" | "climax";

export type NpcState = {
  id: string;
  name: string;
  desc: string;
  alive: boolean;
  location: string;
  affinity: number; // -100〜100 (プレイヤーへの好感度)
  origin: "canon" | "registered";
};

export type PlaceState = { id: string; name: string; desc: string; origin: "canon" | "registered" };
export type ItemState = { id: string; name: string; owner: string; origin: "canon" | "registered" };

export type SceneRecord = { turn: number; choice: string | null; scene: string };

export type GameState = {
  v: 1;
  worldId: string;
  characterId: string; // プレイヤーが演じる人物
  turn: number; // 次に生成するターン番号 (オープニング = 1)
  time: number; // TIME_SLOTS の添字
  stats: Stats;
  location: string;
  knows: string[];
  npcs: Record<string, NpcState>;
  places: Record<string, PlaceState>;
  items: Record<string, ItemState>;
  flags: Record<string, boolean>;
  summary: string;
  recentScenes: SceneRecord[];
  choices: Choice[];
  stage: Stage;
  approachingSince: number | null;
  finalTurn: number | null; // コードが「この番号のターンが最後の場面」と決めたもの
  endAfterChoice: boolean; // true なら次の選択の後はエンディングへ
  keyChoices: { turn: number; text: string; flags: string[] }[];
  registeredNpcCount: number;
  ended: boolean;
};

export type ChangeView = { label: string; reason: string; tone: "up" | "down" | "info" };

export type EndingView = {
  title: string;
  category: "happy" | "tragic" | "twist" | "open" | "bad";
  text: string;
  keyChoice: string;
};

export type TurnView = {
  turn: number;
  scene: string;
  changes: ChangeView[];
  choices: Choice[];
  ending: EndingView | null;
  demo: boolean;
};

export type ServerResponse = {
  state: GameState;
  sig: string;
  view: TurnView;
};

export const TIME_SLOTS = [
  "一日目・夜",
  "二日目・朝",
  "二日目・昼",
  "二日目・夕",
  "二日目・夜",
  "三日目・朝",
  "三日目・正午",
];

export const STAT_LABELS: Record<StatKey, string> = { hp: "体力", mental: "精神力", money: "金貨" };
