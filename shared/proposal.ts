// AI が返す「提案」の形。AI は状態を直接変えず、この JSON を返すだけ。

export const OPS = [
  "stat",
  "affinity",
  "flag",
  "move",
  "item_give",
  "item_remove",
  "npc_dead",
  "register_npc",
  "register_place",
  "register_item",
  "reveal_fact",
  "time_advance",
] as const;
export type Op = (typeof OPS)[number];

export type StateChange = {
  op: Op;
  target: string;
  key: string | null;
  amount: number | null;
  value: string | null;
  name: string | null;
  desc: string | null;
  reason: string;
};

export type ProposedChoice = {
  text: string;
  tag: "bold" | "careful" | "social" | "wild";
  action: "attack" | "move" | "talk" | "observe" | "use";
  target: string;
};

export type TurnProposal = {
  scene: string;
  mentions: { id: string; acting: boolean }[];
  state_changes: StateChange[];
  choices: ProposedChoice[];
  ending_signal: "none" | "approaching" | "now";
  ending_reason: string;
  summary_update: string | null;
};

export type EndingProposal = {
  title: string;
  category: "happy" | "tragic" | "twist" | "open" | "bad";
  text: string;
  key_choice: string;
};
