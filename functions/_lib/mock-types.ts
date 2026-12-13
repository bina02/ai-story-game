import type { ProposedChoice } from "../../shared/proposal";
import type { ChoiceTag } from "../../shared/types";

export type DemoChoice = ProposedChoice & { result: string };
export type DemoScene = { scene: string; choices: DemoChoice[] };

export const c = (text: string, tag: ChoiceTag, action: ProposedChoice["action"], result: string): DemoChoice => ({
  text,
  tag,
  action,
  target: "none",
  result,
});
