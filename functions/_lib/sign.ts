// 状態の改ざん防止。サーバーだけが知る鍵で HMAC 署名する。
// 試作版では状態をクライアントに預けるので、署名で「サーバーが作った状態」だけを受け付ける。

import type { GameState } from "../../shared/types";

const enc = new TextEncoder();

async function key(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function toB64(buf: ArrayBuffer) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s);
}

export async function signState(state: GameState, secret: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(JSON.stringify(state)));
  return toB64(sig);
}

export async function verifyState(state: GameState, sig: string, secret: string): Promise<boolean> {
  try {
    const raw = Uint8Array.from(atob(sig), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify("HMAC", await key(secret), raw, enc.encode(JSON.stringify(state)));
  } catch {
    return false;
  }
}
