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
    throw new ApiError("network", "通信できませんでした。電波の良い場所でもう一度お試しください。");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const e = data?.error;
    throw new ApiError(e?.code ?? "server", e?.message ?? "サーバーでエラーが起きました。少し待ってからお試しください。");
  }
  return data as ServerResponse;
}

export const startGame = (characterId: string) => post("/api/start", { worldId: "fallen_kingdom", characterId });

export const chooseAction = (save: ServerResponse, choiceId: string) =>
  post("/api/turn", { state: save.state, sig: save.sig, choiceId });
