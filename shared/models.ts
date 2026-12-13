// 場面を書く AI モデルの選択肢 (設定画面で選べる)。サーバーはこの一覧にないモデルを受け付けない。
// 料金は 2026年11月時点の公開価格 (100万トークンあたりの米ドル)。

export type SceneModel = {
  id: string;
  label: string;
  inputPerM: number;
  outputPerM: number;
};

export const SCENE_MODELS: SceneModel[] = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", inputPerM: 0.1, outputPerM: 0.5 },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", inputPerM: 2, outputPerM: 10 },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", inputPerM: 4, outputPerM: 20 },
];

export const DEFAULT_SCENE_MODEL = "claude-haiku-5-5";

export function isSceneModel(id: unknown): id is string {
  return typeof id === "string" && SCENE_MODELS.some((m) => m.id === id);
}

/**
 * 1プレイ (25ターン) あたりの場面生成の目安 (円)。
 * 1ターン = 入力 5,000 + 出力 800 トークン、キャッシュ割引なし、1ドル = 150円で計算。
 */
export function yenPerPlay(m: SceneModel): number {
  const perTurnUsd = (5000 * m.inputPerM + 800 * m.outputPerM) / 1_000_000;
  return perTurnUsd * 25 * 150;
}

/** 画面から届いたモデル名を一覧で確かめる。一覧にないものは既定値 (fallback も一覧になければ Haiku)。 */
export function resolveSceneModel(requested: unknown, fallback?: string): string {
  if (isSceneModel(requested)) return requested;
  return isSceneModel(fallback) ? fallback : DEFAULT_SCENE_MODEL;
}
