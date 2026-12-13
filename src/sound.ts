// BGM と効果音。
// - 最初のタップまでは何も鳴らさない (スマホの自動再生制限)
// - BGM は 2 つの <audio> を交互に使ってクロスフェード (iOS でも音量を変えられるよう Web Audio の GainNode を通す)
// - 効果音は小さいので AudioBuffer に読み込んでおく
// - 音声ファイルが無くてもエラーにせず、黙って鳴らないだけ
import type { GameState } from "../shared/types";

export const BGM_IDS = ["title", "ch1", "ch2", "ch3", "ch4", "ch5", "tense", "good", "bad"] as const;
export type BgmId = (typeof BGM_IDS)[number];

export const SE_IDS = ["tap", "choice", "back", "page", "chapter", "up", "down", "coin", "endGood", "endBad"] as const;
export type SeId = (typeof SE_IDS)[number];

const bgmUrl = (id: BgmId) => `/audio/bgm/${id}.mp3`;
const seUrl = (id: SeId) => `/audio/se/${id}.mp3`;

/** 章 (1〜5) = 時間帯から決める。一日目・夜 → 1章「城門の夜」… 三日目・正午 → 5章「即位式」 */
const CHAPTER_BY_TIME = [1, 2, 2, 3, 4, 4, 5];
export function chapterOf(s: Pick<GameState, "time">): number {
  return CHAPTER_BY_TIME[Math.max(0, Math.min(CHAPTER_BY_TIME.length - 1, s.time))];
}

/** 物語画面の BGM。体力・精神力が危ないときや危機の段階では緊迫曲 (即位式の章は専用曲のまま) */
export function storyBgm(s: Pick<GameState, "time" | "stats" | "stage">): BgmId {
  const ch = chapterOf(s);
  if (ch < 5 && (s.stats.hp <= 30 || s.stats.mental <= 30 || s.stage === "crisis" || s.stage === "climax")) return "tense";
  return `ch${ch}` as BgmId;
}

export function endingBgm(category: string): BgmId {
  return category === "tragic" || category === "bad" ? "bad" : "good";
}

export type SoundSettings = { bgm: number; se: number; bgmMuted: boolean; seMuted: boolean };
const KEY = "asg.sound.v1";
const DEFAULTS: SoundSettings = { bgm: 60, se: 70, bgmMuted: false, seMuted: false };

export function loadSoundSettings(): SoundSettings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

// 0.1 秒の無音 WAV。最初のタップで <audio> を「再生許可済み」にするために使う。
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

const FADE = 1.2; // 秒

type Deck = { el: HTMLAudioElement; gain: GainNode; id: BgmId | null };

class SoundManager {
  private ctx: AudioContext | null = null;
  private bgmBus: GainNode | null = null;
  private seBus: GainNode | null = null;
  private decks: Deck[] = [];
  private active = 0;
  private wanted: BgmId | null = null;
  private _settings: SoundSettings | null = null;
  private get settings(): SoundSettings {
    return (this._settings ??= loadSoundSettings());
  }
  private set settings(s: SoundSettings) {
    this._settings = s;
  }
  private se = new Map<SeId, Promise<AudioBuffer | null>>();

  get unlocked() {
    return this.ctx !== null;
  }

  /** 最初のユーザー操作の中で呼ぶ */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended" && !document.hidden) void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.bgmBus = ctx.createGain();
    this.seBus = ctx.createGain();
    this.bgmBus.connect(ctx.destination);
    this.seBus.connect(ctx.destination);
    this.applyVolumes();
    for (let i = 0; i < 2; i++) {
      const el = new Audio();
      el.loop = true;
      el.preload = "auto";
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain);
      gain.connect(this.bgmBus);
      // タップの中で一度 play() しておくと、後で src を替えても再生できる (iOS Safari)
      el.src = SILENCE;
      el.play().then(() => el.pause(), () => {});
      this.decks.push({ el, gain, id: null });
    }
    void ctx.resume();
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
    for (const id of SE_IDS) this.loadSe(id);
    const w = this.wanted;
    this.wanted = null;
    if (w) this.playBgm(w);
  }

  playBgm(id: BgmId | null) {
    if (this.wanted === id) return;
    this.wanted = id;
    const ctx = this.ctx;
    if (!ctx || this.decks.length < 2) return; // タップ後に unlock() が流す
    const now = ctx.currentTime;
    const cur = this.decks[this.active];
    if (cur.id === id) return;
    // 今の曲をフェードアウト
    if (cur.id) {
      fadeTo(cur.gain, 0, now);
      const el = cur.el;
      const stopId = cur.id;
      setTimeout(() => {
        if (this.decks[this.active].el !== el || this.decks[this.active].id !== stopId) el.pause();
      }, FADE * 1000 + 100);
    }
    if (!id) {
      cur.id = null;
      return;
    }
    // もう片方で次の曲をフェードイン
    this.active = 1 - this.active;
    const next = this.decks[this.active];
    next.id = id;
    if (!next.el.src.endsWith(bgmUrl(id))) {
      next.el.src = bgmUrl(id);
    }
    next.el.currentTime = 0;
    next.gain.gain.cancelScheduledValues(now);
    next.gain.gain.setValueAtTime(0, now);
    fadeTo(next.gain, 1, now);
    next.el.play().catch(() => {});
  }

  playSe(id: SeId) {
    const ctx = this.ctx;
    if (!ctx || !this.seBus || this.settings.seMuted || this.settings.se === 0) return;
    void this.loadSe(id).then((buf) => {
      if (!buf || !this.seBus) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.seBus);
      src.start();
    });
  }

  setSettings(s: SoundSettings) {
    this.settings = s;
    localStorage.setItem(KEY, JSON.stringify(s));
    this.applyVolumes();
  }

  private applyVolumes() {
    const { bgm, se, bgmMuted, seMuted } = this.settings;
    // 耳の感じ方に合わせて二乗カーブ
    if (this.bgmBus) this.bgmBus.gain.value = bgmMuted ? 0 : (bgm / 100) ** 2;
    if (this.seBus) this.seBus.gain.value = seMuted ? 0 : (se / 100) ** 2;
  }

  private loadSe(id: SeId): Promise<AudioBuffer | null> {
    let p = this.se.get(id);
    if (!p) {
      const ctx = this.ctx!;
      p = fetch(seUrl(id))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => new Promise<AudioBuffer>((ok, ng) => ctx.decodeAudioData(b, ok, ng)))
        .catch(() => null);
      this.se.set(id, p);
    }
    return p;
  }
}

function fadeTo(g: GainNode, v: number, now: number) {
  g.gain.cancelScheduledValues(now);
  g.gain.setValueAtTime(g.gain.value, now);
  g.gain.linearRampToValueAtTime(v, now + FADE);
}

export const sound = new SoundManager();
