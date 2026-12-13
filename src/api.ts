import type { Lang } from "../shared/i18n";
import type { ServerResponse } from "../shared/types";

export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function post(path: string, body: unknown): Promise<ServerResponse> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("network", "");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const e = data?.error;
    throw new ApiError(e?.code ?? "server", e?.message ?? "");
  }
  return data as ServerResponse;
}

export const startGame = (characterId: string, lang: Lang, model: string) =>
  post("/api/start", { worldId: "fallen_kingdom", characterId, lang, model });

export const chooseAction = (save: ServerResponse, choiceId: string, model: string) =>
  post("/api/turn", { state: save.state, sig: save.sig, choiceId, model });
