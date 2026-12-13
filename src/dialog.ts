// 物語の文章を、画面下の会話ウィンドウに収まる「ページ」(3行ずつ) に分ける。
import { useLayoutEffect, useState, type RefObject } from "react";

export const DIALOG_LINES = 3;

/** 文の終わり (。！？ など) で区切る。閉じかっこは前の文に付ける */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  const cs = [...text];
  let cur = "";
  const push = () => {
    const t = cur.trim();
    if (t) out.push(t);
    cur = "";
  };
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (c === "\n") {
      push();
      continue;
    }
    cur += c;
    const end = /[。！？!?]/.test(c) || (c === "." && (i + 1 >= cs.length || /\s/.test(cs[i + 1])));
    if (end) {
      while (i + 1 < cs.length && /[」』"”）)。！？!?…]/.test(cs[i + 1])) cur += cs[++i];
      push();
    }
  }
  push();
  return out;
}

/**
 * 文をページに詰める。fits(テキスト) が「3行に収まるか」を返す。
 * 1文だけで収まらないときは、読点や空白のところで切る。
 */
export function paginate(text: string, sep: string, fits: (t: string) => boolean): string[] {
  const pages: string[] = [];
  let cur = "";
  const cut = (long: string): string[] => {
    const parts: string[] = [];
    let rest = long;
    while (rest && !fits(rest)) {
      const cs = [...rest];
      let lo = 1;
      let hi = cs.length - 1;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (fits(cs.slice(0, mid).join(""))) lo = mid;
        else hi = mid - 1;
      }
      // できれば読点・空白の直後で切る
      let at = lo;
      for (let k = lo; k > lo * 0.6; k--) {
        if (/[、，,\s]/.test(cs[k - 1])) {
          at = k;
          break;
        }
      }
      parts.push(cs.slice(0, at).join("").trim());
      rest = cs.slice(at).join("").trim();
    }
    if (rest) parts.push(rest);
    return parts;
  };
  for (const s of splitSentences(text)) {
    const next = cur ? cur + sep + s : s;
    if (fits(next)) {
      cur = next;
      continue;
    }
    if (cur) pages.push(cur);
    if (fits(s)) cur = s;
    else {
      const parts = cut(s);
      cur = parts.pop() ?? "";
      pages.push(...parts);
    }
  }
  if (cur) pages.push(cur);
  return pages.length ? pages : [""];
}

/** 会話ウィンドウの見えない計測用の要素で、実際の幅と文字の大きさに合わせてページを作る */
export function usePages(text: string, lang: string, measureRef: RefObject<HTMLElement | null>): string[] {
  const [pages, setPages] = useState<string[]>(() => [text]);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureRef]);
  const font = typeof document !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue("--story-font") : "";
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el || !text) {
      setPages([text]);
      return;
    }
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 30;
    const max = lh * DIALOG_LINES + 2;
    const fits = (t: string) => {
      el.textContent = t;
      return el.scrollHeight <= max;
    };
    setPages(paginate(text, lang === "ko" ? " " : "", fits));
    el.textContent = "";
  }, [text, lang, width, font, measureRef]);
  return pages;
}
