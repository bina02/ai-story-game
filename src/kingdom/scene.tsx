// 会話窓の上を埋める絵 (背景・人物・敵) と、場所が変わるときの移動の台詞。
// 絵は public/img/ に置く。ファイルがなければ何も出さず、今までどおりの画面になる。
import { useEffect, useState } from "react";
import { PLACE_ARRIVE, placeName } from "../../kingdom/shared/data/places";
import type { Lang } from "../../kingdom/shared/i18n";

export const IMG = {
  bg: (place: string) => `/img/bg/bg_${place}.png`,
  char: (id: string) => `/img/char/char_${id}.png`,
  enemy: (id: string) => `/img/enemy/enemy_${id}.png`,
  battle: (id: string) => `/img/battle/battle_${id}.png`,
};

// 読めたか / 読めなかったかを覚えておく (同じ絵を何度も取りに行かない)
const known = new Map<string, boolean>();
const waiting = new Map<string, Promise<boolean>>();

function probe(src: string): Promise<boolean> {
  const k = known.get(src);
  if (k !== undefined) return Promise.resolve(k);
  let p = waiting.get(src);
  if (!p) {
    p = new Promise<boolean>((res) => {
      const im = new Image();
      im.onload = () => res(im.naturalWidth > 0);
      im.onerror = () => res(false);
      im.src = src;
    }).then((ok) => {
      known.set(src, ok);
      waiting.delete(src);
      return ok;
    });
    waiting.set(src, p);
  }
  return p;
}

/** 絵があれば src、なければ null (候補を順に試す) */
export function useImage(...cands: (string | null | undefined)[]): string | null {
  const list = cands.filter((x): x is string => !!x);
  const key = list.join("|");
  const first = list.find((x) => known.get(x) === true) ?? null;
  const [src, setSrc] = useState<{ key: string; src: string | null }>({ key, src: first });
  useEffect(() => {
    let alive = true;
    (async () => {
      for (const c of list) {
        if (await probe(c)) {
          if (alive) setSrc({ key, src: c });
          return;
        }
      }
      if (alive) setSrc({ key, src: null });
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return src.key === key ? src.src : first;
}

/** 画面いっぱいの背景。場所が変わると前の絵から溶けるように切り替わる */
export function Backdrop({ place, dim }: { place: string | null; dim?: boolean }) {
  const src = useImage(place ? IMG.bg(place) : null);
  const [layers, setLayers] = useState<string[]>([]);
  useEffect(() => {
    if (!src) return void setLayers([]);
    setLayers((ls) => (ls.at(-1) === src ? ls : [...ls.slice(-1), src]));
  }, [src]);
  if (!layers.length) return null;
  return (
    <div className={`backdrop${dim ? " dim" : ""}`} aria-hidden>
      {layers.map((l) => (
        <div key={l} className="backdrop-layer" style={{ backgroundImage: `url(${l})` }} />
      ))}
    </div>
  );
}

/** 会話窓の上に立つ人物の絵 */
export function Portrait({ id }: { id: string | null }) {
  const src = useImage(id ? IMG.char(id) : null);
  if (!src) return null;
  return <img key={src} className="scene-portrait" src={src} alt="" aria-hidden />;
}

/** 場所が変わったときに出る移動の台詞 (少し待つか、タップで消える) */
export function TravelCard({ place, day, lang }: { place: string | null; day: number; lang: Lang }) {
  const [shown, setShown] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  if (place !== last) {
    setLast(place);
    if (place) setShown(place);
  }
  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(null), 3200);
    return () => clearTimeout(id);
  }, [shown]);
  if (!shown) return null;
  const line = PLACE_ARRIVE[shown]?.[lang];
  return (
    <div className="overlay travel" onClick={() => setShown(null)} role="status">
      <div className="travel-card">
        <small>{lang === "ja" ? `${day}日目` : `${day}일째`}</small>
        <strong>{placeName(shown, lang)}</strong>
        {line && <p>{line}</p>}
      </div>
    </div>
  );
}
