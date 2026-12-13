// ゲーム本編の画面: 物語・地図・戦闘・商店・持ち物
import { useEffect, useRef, useState } from "react";
import { enemy as enemyDef } from "../shared/data/enemies";
import { item, itemEffect, type ItemDef } from "../shared/data/items";
import { character, MAPS } from "../shared/data/world";
import { ALIGN_NAMES, STAT_NAMES, type Lang } from "../shared/i18n";
import { SCENE_MODELS } from "../shared/models";
import { alignZone, derived, truthStars } from "../shared/rules";
import type { Action, ChangeView, GameState, ServerResponse } from "../shared/types";
import type { UIText } from "./i18n";
import { sound } from "./sound";
import type { LogEntry } from "./storage";
import { usePages } from "./dialog";
import { canBlood, canPlead } from "../shared/combat";
import { allyActive, allyGear, allyStats, canGive, mood, MOOD_FACE, MOOD_NAME } from "../shared/companion";
import { sellPrice } from "../shared/shop";
import { castOf } from "../shared/cast";
import { eventDef } from "../shared/data/events";
import { placeOf } from "../shared/data/places";
import { Backdrop, IMG, Portrait, TravelCard, useImage } from "./scene";

export function useTypewriter(text: string, speed: number) {
  // 何文字目まで出したかは「どの文のぶんか」と一緒に持つ。
  // 文が変わった最初の描画で、前の文字数のまま新しい文が全部見えてしまうのを防ぐ
  const [st, setSt] = useState({ text, n: 0 });
  const instant = !text || speed <= 0;
  const n = instant ? text.length : st.text === text ? st.n : 0;
  useEffect(() => {
    if (instant) return;
    setSt({ text, n: 0 });
    const id = setInterval(() => {
      setSt((v) => {
        if (v.text !== text) return { text, n: 1 };
        if (v.n >= text.length) {
          clearInterval(id);
          return v;
        }
        return { text, n: v.n + 1 };
      });
    }, speed);
    return () => clearInterval(id);
  }, [text, speed, instant]);
  return { shown: text.slice(0, n), done: n >= text.length, skip: () => setSt({ text, n: text.length }) };
}

type GameProps = {
  t: UIText;
  save: ServerResponse;
  log: LogEntry[];
  busy: boolean;
  error: string | null;
  textSpeed: number;
  onAction: (a: Action) => void;
  onTitle: () => void;
  onEnding: () => void;
};

export function GameScreen(props: GameProps) {
  const { save, t } = props;
  const s = save.state;
  const [bagOpen, setBagOpen] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const lastScene = s.recent.at(-1)?.scene ?? "";
  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lastScene, s.phase]);

  const place = placeOf(s);
  return (
    <main className={`screen game phase-${s.phase}`}>
      <Backdrop place={place} dim={s.phase !== "story"} />
      {s.phase === "story" && !showLog && !props.busy && <Portrait id={sceneCharacter(s)} />}
      <TravelCard place={place} day={s.day} lang={s.lang} />
      <div ref={topRef} />
      <StatusBar t={t} s={s} onTitle={props.onTitle} onBag={() => setBagOpen(true)} onLog={() => setShowLog((v) => !v)} showLog={showLog} />
      {save.view.demo && <p className="demo">{t.demo}</p>}
      {showLog ? (
        <section className="log">
          {props.log.map((l, i) => (
            <article key={i}>
              {l.choice && <p className="log-choice">▶ {l.choice}</p>}
              <p>{l.scene}</p>
            </article>
          ))}
        </section>
      ) : props.busy && s.phase !== "combat" && s.phase !== "shop" ? (
        <section className="scene loading" aria-live="polite">
          <span className="dots">{t.loading}</span>
        </section>
      ) : s.phase === "combat" ? (
        <CombatView t={t} s={s} busy={props.busy} lines={save.view.combatLog} onAction={props.onAction} />
      ) : s.phase === "shop" ? (
        <ShopView t={t} s={s} busy={props.busy} changes={save.view.changes} onAction={props.onAction} />
      ) : (
        <StoryView {...props} />
      )}
      {props.error && <p className="error">{props.error}</p>}
      {bagOpen && <BagPanel t={t} s={s} busy={props.busy} onAction={props.onAction} onClose={() => setBagOpen(false)} />}
    </main>
  );
}

function Bar({ label, v, max, cls }: { label: string; v: number; max: number; cls: string }) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  return (
    <div className={`stat ${cls}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {v}
        <small>/{max}</small>
      </span>
      <span className="meter">
        <span style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

function StatusBar(props: { t: UIText; s: GameState; onTitle: () => void; onBag: () => void; onLog: () => void; showLog: boolean }) {
  const { t, s } = props;
  const N = STAT_NAMES[s.lang];
  const d = derived(s);
  const zone = alignZone(s.alignment);
  const stars = truthStars(s);
  const place = s.seg.map ? MAPS.find((m) => m.id === s.seg.map)?.name[s.lang] : null;
  return (
    <header className="status">
      <div className="status-row">
        <button className="link" data-se="back" onClick={props.onTitle} aria-label={t.toTitleAria}>≡</button>
        <Bar label={N.hp} v={s.hp} max={d.maxHp} cls="stat-hp" />
        <Bar label={N.mind} v={s.mind} max={100} cls="stat-mind" />
        <div className="stat stat-gold">
          <span className="stat-label">{N.gold}</span>
          <span className="stat-value">{s.gold}</span>
        </div>
        <button className="bag-btn" onClick={props.onBag} aria-label={t.bag}>🎒</button>
      </div>
      <div className="status-row2">
        <span className="chip">{t.atk} {d.atk[0]}–{d.atk[1]}</span>
        <span className="chip">{t.def} {d.def}</span>
        <span className={`chip align-${zone}`} title={t.alignment}>
          {ALIGN_NAMES[s.lang][zone]} {s.alignment > 0 ? "+" : ""}{s.alignment}
        </span>
        <span className="chip truth" title={t.truth}>
          {t.truth} {"●".repeat(stars)}{"○".repeat(5 - stars)}
        </span>
        {allyActive(s) && (
          <span className="chip ally" title={`${character(s.companion!.id).name[s.lang]}: ${MOOD_NAME[mood(s.companion!.trust)][s.lang]}`}>
            {MOOD_FACE[mood(s.companion!.trust)]}
          </span>
        )}
        <button className="link small" onClick={props.onLog}>{props.showLog ? t.close : t.log}</button>
      </div>
      <div className="progress" aria-label={t.progress}>
        <span style={{ width: `${s.progress}%` }} />
        <em>
          {t.day(s.day)}・{t.days(6 - s.day)}{place ? `・${place}` : ""}　{s.progress}%
        </em>
      </div>
    </header>
  );
}

function Changes({ changes }: { changes: ChangeView[] }) {
  if (!changes.length) return null;
  return (
    <ul className="changes">
      {changes.map((c, i) => (
        <li key={i} className={c.tone}>
          <strong>{c.label}</strong>
          {c.reason && <span>{c.reason}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 場面に立たせる人物 (事件の人物、出会いなら相棒) */
function sceneCharacter(s: GameState): string | null {
  const g = s.seg;
  if (g.kind === "event") {
    try {
      return castOf(g.id)[0]?.id ?? eventDef(g.id).npc ?? eventDef(g.id).npcs[0] ?? null;
    } catch {
      return null;
    }
  }
  if (g.kind === "meeting") return s.companion?.id ?? null;
  return null;
}

function StoryView(props: GameProps) {
  const { save, t } = props;
  const s = save.state;
  const scene = s.recent.at(-1)?.scene ?? "";
  const measureRef = useRef<HTMLParagraphElement>(null);
  const pages = usePages(scene, s.lang, measureRef);
  // 何ページ目かも場面と一緒に持つ (場面が変わった最初の描画から1ページ目を出す)
  const [pg, setPg] = useState({ scene, page: 0 });
  const page = pg.scene === scene ? pg.page : 0;
  const setPage = (p: number) => setPg({ scene, page: p });
  const cur = Math.min(page, pages.length - 1);
  const tw = useTypewriter(pages[cur] ?? "", props.textSpeed);
  const last = cur >= pages.length - 1;
  const finished = last && tw.done;
  const tap = () => {
    if (!tw.done) tw.skip();
    else if (!last) {
      sound.playSe("page");
      setPage(cur + 1);
    }
  };
  // 大きなボタン・選択肢・持ち物の窓以外なら、画面のどこをタップしても次へ進む
  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    if (finished) return;
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (el?.closest?.("button, a, input, select, label, .overlay")) return;
      tapRef.current();
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [finished]);
  const label = s.pending === "combat" ? t.fight : s.pending === "ending" ? t.toEnding : t.next;
  return (
    <>
      <section className="story-stage">
        {finished && <Changes changes={save.view.changes} />}
        {finished && s.ended && (
          <button className="btn primary" onClick={props.onEnding}>{t.toEnding}</button>
        )}
        {finished && !s.ended && s.choices.length > 0 && (
          <div className="choices">
            {s.choices.map((c) => (
              <button
                key={c.id}
                data-se="choice"
                disabled={props.busy}
                className={`choice tag-${c.tag}${c.startsCombat ? " combat" : ""}${c.fixed ? " fixed" : ""}`}
                onClick={() => props.onAction({ type: "choose", choiceId: c.id })}
              >
                {c.startsCombat && <span className="sword">⚔ </span>}
                {c.text}
              </button>
            ))}
          </div>
        )}
        {finished && !s.ended && s.choices.length === 0 && s.pending && (
          <button className={`btn primary${s.pending === "combat" ? " danger" : ""}`} disabled={props.busy} onClick={() => props.onAction({ type: "continue" })}>
            {label}
          </button>
        )}
      </section>
      <section className={`dialog${finished ? " done" : ""}`} aria-live="polite">
        <p className="dialog-text">{tw.shown}</p>
        <p className="dialog-text dialog-measure" ref={measureRef} aria-hidden="true" />
        <span className="dialog-foot">
          {finished && save.view.model && save.view.scene && (
            <span className="written-by">{t.writtenBy(SCENE_MODELS.find((m) => m.id === save.view.model)?.label ?? save.view.model)}</span>
          )}
          {pages.length > 1 && <span className="dialog-page">{cur + 1}/{pages.length}</span>}
          {tw.done && !last && <span className="dialog-next">▼</span>}
        </span>
      </section>
    </>
  );
}

/** ボス戦だけの専用背景 (public/img/battle/) */
const BATTLE_BG: Record<string, string> = {
  ash_knight: "tower_depths",
  volg_demon: "throne_eclipse",
  azrem_bound: "sealstone",
  azrem: "sealstone_broken",
};

const ENEMY_ICON: Record<string, string> = {
  wolves: "🐺",
  mb_hagel: "🏇",
  mb_collector: "🧤",
  mb_greywolf: "🐺",
  mb_hunter: "🏹",
  mb_fenlord: "👤",
  mb_scout: "🗡️",
  mb_foreman: "🔨",
  mb_firemage: "🔥",
  mb_warden: "⛓️",
  mb_monk: "🔕",
  mb_scribe: "🖋️",
  mb_instructor: "⚔️",
  mb_captain: "🛡️",
  mb_priest: "🕯️",
  mb_righthand: "🖐️",
  black_hand: "🧤",
  nameless: "👻",
  bandit: "🪓",
  pursuer: "🏹",
  mercenary: "⚔️",
  spy: "🗡️",
  rou_duel: "🤺",
  gate_guard: "🛡️",
  tower_guard: "⛓️",
  ash_knight: "👹",
  volg_demon: "😈",
  azrem: "🌑",
  azrem_bound: "🌘",
  shade_hound: "🐕‍🦺",
  ash_possessed: "🧟",
  bear: "🐻",
  imperial_mage: "🔮",
};

type Side = "me" | "foe" | "ally";
type Float = { id: number; side: Side; text: string; kind: "dmg" | "crit" | "miss" | "info" | "heal" };
type Anim = { me: string; foe: string; ally: string; stage: string; flash: string; shot: string };
const IDLE: Anim = { me: "", foe: "", ally: "", stage: "", flash: "", shot: "" };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 戦闘ラウンドの出来事 (state.combat.fx) を順に演出する */
function useCombatPlayback(s: GameState, t: UIText) {
  const c = s.combat!;
  const allyHp = s.companion?.hp ?? 0;
  const sig = `${c.enemy}:${c.round}:${c.hp}:${s.hp}:${allyHp}:${c.result ?? ""}:${c.log.length}`;
  const prev = useRef<{ sig: string; meHp: number; foeHp: number; allyHp: number } | null>(null);
  const [anim, setAnim] = useState<Anim>(IDLE);
  const [floats, setFloats] = useState<Float[]>([]);
  const [disp, setDisp] = useState({ me: s.hp, foe: c.hp, ally: allyHp });
  const [playing, setPlaying] = useState(false);
  const fid = useRef(0);

  useEffect(() => {
    const before = prev.current;
    prev.current = { sig, meHp: s.hp, foeHp: c.hp, allyHp };
    const fx = c.fx ?? [];
    // 初めて表示したとき (再読み込み・戦闘開始) は演出しない
    if (!before || before.sig === sig || fx.length === 0) {
      setDisp({ me: s.hp, foe: c.hp, ally: allyHp });
      return;
    }
    let alive = true;
    let me = before.meHp;
    let foe = before.foeHp;
    let ally = before.allyHp;
    const float = (side: Side, text: string, kind: Float["kind"]) => {
      const id = ++fid.current;
      setFloats((f) => [...f.slice(-5), { id, side, text, kind }]);
    };
    const set = (a: Partial<Anim>) => alive && setAnim((x) => ({ ...x, ...a }));
    setDisp({ me, foe, ally });
    setPlaying(true);
    (async () => {
      for (const e of fx) {
        if (!alive) return;
        set(IDLE);
        await wait(30);
        if (e.t === "atk" && e.who === "ally") {
          set({ ally: "lunge", shot: e.magic ? "orb" : "slash" });
          sound.playFx(e.magic ? "magic" : "slash");
          await wait(e.magic ? 360 : 220);
          if (e.hit) {
            foe = Math.max(0, foe - e.dmg);
            setDisp({ me, foe, ally });
            set({ foe: e.crit ? "hurt crit" : "hurt", flash: e.crit ? "white" : "" });
            float("foe", e.crit ? `${e.dmg} ${t.fx.crit}` : String(e.dmg), e.crit ? "crit" : "dmg");
            sound.playFx(e.crit ? "crit" : "hit");
          } else {
            set({ foe: "dodge" });
            float("foe", t.fx.miss, "miss");
            sound.playFx("miss");
          }
          await wait(480);
        } else if (e.t === "atk" && e.who === "foe" && e.at === "ally") {
          set({ foe: "lunge", shot: e.magic ? "orb-foe" : "" });
          await wait(e.magic ? 360 : 220);
          if (e.hit) {
            ally = Math.max(0, ally - e.dmg);
            setDisp({ me, foe, ally });
            set({ ally: "hurt", flash: e.crit ? "red" : "", stage: e.crit ? "shake" : "" });
            float("ally", e.crit ? `${e.dmg} ${t.fx.crit}` : String(e.dmg), e.crit ? "crit" : "dmg");
            sound.playFx(e.crit ? "crit" : "hit");
          } else {
            set({ ally: "dodge" });
            float("ally", t.fx.miss, "miss");
            sound.playFx("miss");
          }
          await wait(480);
        } else if (e.t === "ally_heal") {
          ally += e.hp;
          setDisp({ me, foe, ally });
          set({ ally: "revive" });
          float("ally", `+${e.hp}`, "heal");
          await wait(500);
        } else if (e.t === "ally_wait") {
          float("ally", t.fx.wait, "info");
          await wait(450);
        } else if (e.t === "ally_down") {
          set({ ally: "down" });
          float("ally", t.fx.down, "miss");
          await wait(550);
        } else if (e.t === "atk" && e.who === "me") {
          set({ me: "lunge", shot: e.magic ? "orb" : "slash" });
          sound.playFx(e.magic ? "magic" : "slash");
          await wait(e.magic ? 360 : 220);
          if (e.hit) {
            foe = Math.max(0, foe - e.dmg);
            setDisp({ me, foe, ally });
            set({ foe: e.crit ? "hurt crit" : "hurt", flash: e.crit ? "white" : "", stage: e.crit ? "shake-big" : "" });
            float("foe", e.crit ? `${e.dmg} ${t.fx.crit}` : String(e.dmg), e.crit ? "crit" : "dmg");
            sound.playFx(e.crit ? "crit" : "hit");
          } else {
            set({ foe: "dodge" });
            float("foe", t.fx.miss, "miss");
            sound.playFx("miss");
          }
          await wait(520);
        } else if (e.t === "atk") {
          set({ foe: "lunge", shot: e.magic ? "orb-foe" : "" });
          if (e.magic) sound.playFx("magic");
          await wait(e.magic ? 360 : 220);
          if (e.hit) {
            me = Math.max(0, me - e.dmg);
            setDisp({ me, foe, ally });
            set({ me: "hurt", flash: e.crit ? "red-big" : "red", stage: e.crit ? "shake-big" : "shake" });
            float("me", e.crit ? `${e.dmg} ${t.fx.crit}` : String(e.dmg), e.crit ? "crit" : "dmg");
            sound.playFx(e.crit ? "crit" : "hit");
          } else {
            set({ me: "dodge" });
            float("me", t.fx.miss, "miss");
            sound.playFx("miss");
          }
          await wait(520);
        } else if (e.t === "flee") {
          sound.playFx("flee");
          if (e.ok) {
            set({ me: "escape", shot: e.smoke ? "smoke" : "dust" });
            float("me", e.smoke ? t.fx.smoke : t.fx.escape, "info");
          } else {
            set({ me: "stumble" });
            float("me", t.fx.fail, "miss");
          }
          await wait(600);
        } else if (e.t === "down" || e.t === "yield") {
          set({ me: "down" });
          if (e.t === "down") float("me", t.fx.down, "miss");
          await wait(600);
        } else if (e.t === "revive") {
          set({ me: "revive" });
          float("me", t.fx.revive, "heal");
          await wait(700);
        } else if (e.t === "win") {
          set({ foe: "defeat" });
          sound.playFx("win");
          await wait(700);
        } else if (e.t === "block") {
          set({ foe: "lunge" });
          await wait(200);
          float("me", t.fx.block, "info");
          sound.playFx("miss");
          await wait(450);
        } else if (e.t === "wait") {
          float("foe", t.fx.wait, "info");
          await wait(450);
        } else if (e.t === "holy") {
          set({ shot: "orb" });
          sound.playFx("magic");
          await wait(360);
          foe = Math.max(0, foe - e.dmg);
          setDisp({ me, foe, ally });
          set({ foe: "hurt crit", flash: "white" });
          float("foe", String(e.dmg), "crit");
          sound.playFx("crit");
          await wait(520);
        } else if (e.t === "breath") {
          set({ foe: "lunge", shot: "orb-foe" });
          sound.playFx("magic");
          await wait(360);
          me = Math.max(0, me - e.hp);
          if (c.ally && ally > 0) ally = Math.max(0, ally - e.hp);
          setDisp({ me, foe, ally });
          set({ me: "hurt", ally: c.ally ? "hurt" : "", flash: "red-big", stage: "shake-big" });
          float("me", `${e.hp}`, "crit");
          sound.playFx("crit");
          await wait(600);
        } else if (e.t === "phase") {
          set({ foe: "hurt crit", flash: "red-big", stage: "shake-big" });
          sound.playFx("crit");
          await wait(700);
        } else if (e.t === "blood") {
          me = Math.max(0, me - e.hp);
          setDisp({ me, foe, ally });
          set({ me: "revive", flash: "white" });
          float("me", `-${e.hp}`, "dmg");
          sound.playFx("magic");
          await wait(650);
        } else if (e.t === "retreat") {
          set({ foe: "escape" });
          await wait(600);
        }
      }
      if (!alive) return;
      // 最後の姿勢は残す (倒れた・逃げた・倒した)
      setAnim((x) => ({ ...IDLE, me: /down|escape/.test(x.me) ? x.me : "", foe: /defeat|escape/.test(x.foe) ? x.foe : "", ally: /down/.test(x.ally) ? x.ally : "" }));
      setDisp({ me: s.hp, foe: c.hp, ally: allyHp });
      setPlaying(false);
    })();
    return () => {
      alive = false;
      setPlaying(false);
      setDisp({ me: s.hp, foe: c.hp, ally: allyHp });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return { anim, floats, disp, playing };
}

function CombatView({ t, s, busy, lines, onAction }: { t: UIText; s: GameState; busy: boolean; lines: string[]; onAction: (a: Action) => void }) {
  const c = s.combat!;
  const e = enemyDef(c.enemy);
  const d = derived(s);
  const fleeP = c.smoke ? 100 : Math.max(5, Math.min(95, c.flee + d.flee));
  const N = STAT_NAMES[s.lang];
  const { anim, floats, disp, playing } = useCombatPlayback(s, t);
  const foeImg = useImage(
    c.enemy === "volg_demon" && c.phase === 2 ? IMG.enemy("volg_demon_p2") : null,
    c.enemy === "rou_duel" ? IMG.char("rou") : IMG.enemy(c.enemy),
  );
  const meImg = useImage(IMG.char(s.characterId));
  const allyImg = useImage(s.companion ? IMG.char(s.companion.id) : null);
  const place = placeOf(s);
  // 戦う理由を先に見せる (1ラウンド目の前だけ。「戦う」を押すと戦闘の画面になる)
  const introKey = `${s.day}-${s.seg.kind}-${s.seg.id}-${c.enemy}-${c.maxHp}`;
  const [introDone, setIntroDone] = useState<string | null>(null);
  const showIntro = !!c.intro && c.round === 1 && !c.fx?.length && !c.result && introDone !== introKey;
  const stageBg = useImage(BATTLE_BG[c.enemy] ? IMG.battle(BATTLE_BG[c.enemy]) : null, place ? IMG.bg(place) : null);
  // 演出が終わるまで、新しい記録と結果は出さない
  const shown = playing ? c.log.slice(0, c.log.length - lines.length) : c.log;
  const recent = shown.slice(-5);
  const meName = character(s.characterId).name[s.lang];
  const pct = (a: number, b: number) => `${Math.max(0, Math.min(100, (a / b) * 100))}%`;
  const fl = (side: Side) =>
    floats
      .filter((f) => f.side === side)
      .map((f) => (
        <span key={f.id} className={`float float-${f.kind}`}>
          {f.text}
        </span>
      ));
  return (
    <section className="combat">
      <div className={`stage ${anim.stage}${c.boss ? " boss" : ""}${stageBg ? " has-bg" : ""}`} key={c.enemy} style={stageBg ? { backgroundImage: `url(${stageBg})` } : undefined}>
        <div className="stage-round">{t.round(Math.min(c.round, c.maxRounds))}/{c.maxRounds}</div>
        <div className="plate plate-foe">
          <strong>{e.name[s.lang]}</strong>
          <span className="meter enemy-hp">
            <span style={{ width: pct(disp.foe, c.maxHp) }} />
          </span>
          <small>
            {N.hp} {disp.foe}/{c.maxHp}
          </small>
        </div>
        <div className={`fighter foe ${anim.foe}`}>
          <div className={`sprite sprite-foe${c.boss ? " boss" : ""}`} aria-hidden>
            {foeImg ? <img className="sprite-img" src={foeImg} alt="" /> : ENEMY_ICON[c.enemy] ?? e.name[s.lang].slice(0, 1)}
          </div>
          <div className="shadow" />
          {fl("foe")}
        </div>
        <div className={`fighter me ${anim.me}`}>
          <div className={`sprite sprite-me sprite-${s.characterId}`} aria-hidden>
            {meImg ? <img className="sprite-img" src={meImg} alt="" /> : meName.slice(0, 1)}
          </div>
          <div className="shadow" />
          {fl("me")}
        </div>
        {c.ally && s.companion && (
          <div className={`fighter ally ${c.allyDown && !playing ? "down" : anim.ally}`}>
            <div className={`sprite sprite-me sprite-ally sprite-${s.companion.id}`} aria-hidden>
              {allyImg ? <img className="sprite-img" src={allyImg} alt="" /> : character(s.companion.id).name[s.lang].slice(0, 1)}
            </div>
            <div className="shadow" />
            {fl("ally")}
          </div>
        )}
        <div className="plate plate-me">
          {c.ally && s.companion && (
            <div className="ally-line">
              <small>
                {MOOD_FACE[mood(s.companion.trust)]} {character(s.companion.id).name[s.lang]} {N.hp} {disp.ally}/{allyStats(s).maxHp}
              </small>
              <span className="meter hp">
                <span style={{ width: pct(disp.ally, allyStats(s).maxHp) }} />
              </span>
            </div>
          )}
          <strong>{meName}</strong>
          <span className="meter hp">
            <span style={{ width: pct(disp.me, 100) }} />
          </span>
          <small>
            {N.hp} {disp.me}/100{d.magic ? `・${N.mind} ${s.mind}` : ""}
          </small>
        </div>
        {anim.shot && <div className={`shot shot-${anim.shot}`} key={`${anim.shot}-${floats.length}`} />}
        {anim.flash && <div className={`flash flash-${anim.flash}`} key={`f-${floats.length}`} />}
      </div>
      {showIntro && c.intro ? (
        <>
          <section className="dialog-box combat-intro" aria-live="polite">
            <strong className="combat-intro-title">⚔ {c.intro.title}</strong>
            {c.intro.choice && <p className="combat-intro-choice">▶ {c.intro.choice}</p>}
            <p className="combat-intro-text">{c.intro.text}</p>
          </section>
          <button className="btn primary danger combat-intro-go" onClick={() => setIntroDone(introKey)}>{t.fight}</button>
        </>
      ) : (
      <>
      <ul className="combat-log" aria-live="polite">
        {recent.map((l, i) => (
          <li key={`${c.round}-${i}`} className={!playing && lines.includes(l) && i >= recent.length - lines.length ? "new" : ""}>{l}</li>
        ))}
      </ul>
      {c.result && !playing ? (
        <div className="combat-result">
          <p className={`result result-${c.result}`}>
            {c.result === "win" ? t.win : c.result === "flee" ? t.fled : c.duel ? t.duelLose : t.lose}
          </p>
          <button className="btn primary" disabled={busy} onClick={() => onAction({ type: "continue" })}>{t.next}</button>
        </div>
      ) : (
        <div className="combat-buttons">
          <button className="btn attack" data-se="none" disabled={busy || playing || !!c.result} onClick={() => onAction({ type: "combat", move: "attack" })}>
            {d.magic ? t.attackMagic : t.attack}
            <small>
              {t.hitRate(d.hit)}
              {d.magic ? `・${t.spellCost(d.spellCost)}` : ""}
            </small>
          </button>
          {c.noFlee ? (
            <button className="btn flee" data-se="none" disabled>
              {t.flee}
              <small>{t.noFlee}</small>
            </button>
          ) : (
            <button className="btn flee" data-se="none" disabled={busy || playing || !!c.result} onClick={() => onAction({ type: "combat", move: "flee" })}>
              {t.flee}
              <small>{t.fleeRate(fleeP)}</small>
            </button>
          )}
          {canBlood(s) && (
            <button className="btn blood" data-se="none" disabled={busy || playing} onClick={() => onAction({ type: "combat", move: "blood" })}>
              {t.blood}
              <small>{t.bloodNote}</small>
            </button>
          )}
          {canPlead(s) && (
            <button className="btn blood" data-se="none" disabled={busy || playing} onClick={() => onAction({ type: "combat", move: "plead" })}>
              {t.plead}
              <small>{t.pleadNote}</small>
            </button>
          )}
          {c.demonic && s.bag.includes("holy_water") && (
            <button className="btn holy" data-se="none" disabled={busy || playing || !!c.result} onClick={() => onAction({ type: "combat", move: "holy" })}>
              {t.holyWater}
              <small>{t.holyNote}</small>
            </button>
          )}
        </div>
      )}
      </>
      )}
      <p className="note">{t.combatNote}</p>
    </section>
  );
}

function ItemLine({ it, lang, t }: { it: ItemDef; lang: Lang; t: UIText }) {
  return (
    <div className={`item rarity-${it.rarity}`}>
      <strong>{it.name[lang]}</strong>
      <small className="rarity">{t.rarity[it.rarity]}</small>
      <small className="effect">{itemEffect(it, lang)}</small>
    </div>
  );
}

function ShopView({ t, s, busy, changes, onAction }: { t: UIText; s: GameState; busy: boolean; changes: ChangeView[]; onAction: (a: Action) => void }) {
  const shop = s.shop!;
  // 店を開く前に、商人が来たことを会話窓で知らせる (何も買っていないときだけ)
  const arrivalKey = `${s.turn}-${shop.then}-${shop.stock.map((x) => x.item).join(",")}`;
  const [arrived, setArrived] = useState<string | null>(null);
  if (shop.arrival && !shop.bought.length && arrived !== arrivalKey) {
    return (
      <section className="shop">
        <section className="dialog-box combat-intro" aria-live="polite">
          <strong className="combat-intro-title">🔔 {shop.arrival.title}</strong>
          <p className="combat-intro-text">{shop.arrival.text}</p>
        </section>
        <button className="btn primary combat-intro-go" onClick={() => setArrived(arrivalKey)}>{t.openShop}</button>
      </section>
    );
  }
  return (
    <section className="shop">
      <h2>{shop.dark ? t.darkShopTitle : t.shopTitle}</h2>
      <p className="lead">{shop.dark ? t.darkHello : t.shopHello}</p>
      <p className="gold-line">
        {t.yourGold}: <strong>{s.gold}</strong>
      </p>
      <Changes changes={changes} />
      <ul className="stock">
        {shop.stock.map(({ item: id, price }) => {
          const it = item(id);
          const sold = it.slot !== "consumable" && (shop.bought.includes(id) || s.gear.includes(id));
          const bagFull = it.slot === "consumable" && s.bag.length >= 5;
          const poor = s.gold < price;
          return (
            <li key={id}>
              <ItemLine it={it} lang={s.lang} t={t} />
              <button
                className="btn buy"
                data-se="none"
                disabled={busy || sold || poor || bagFull}
                onClick={() => onAction({ type: "buy", itemId: id })}
              >
                {sold ? t.sold : `${t.buy} ${price}G`}
                {!sold && (poor || bagFull) && <small>{poor ? t.notEnough : t.bagFull}</small>}
              </button>
            </li>
          );
        })}
      </ul>
      {s.gear.length > 0 && (
        <>
          <h3>{t.sellTitle}</h3>
          <ul className="stock">
            {s.gear.map((id) => {
              const it = item(id);
              const on = Object.values(s.equip).includes(id);
              return (
                <li key={`sell-${id}`}>
                  <ItemLine it={it} lang={s.lang} t={t} />
                  <button className="btn buy" data-se="none" disabled={busy} onClick={() => onAction({ type: "sell", itemId: id })}>
                    {`${t.sell} ${sellPrice(id)}G`}
                    {on && <small>{t.equipped}</small>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <button className="btn primary" disabled={busy} onClick={() => onAction({ type: "leave_shop" })}>{t.leave}</button>
    </section>
  );
}

function BagPanel({ t, s, busy, onAction, onClose }: { t: UIText; s: GameState; busy: boolean; onAction: (a: Action) => void; onClose: () => void }) {
  const d = derived(s);
  const N = STAT_NAMES[s.lang];
  const inCombat = s.phase === "combat";
  const slots = ["weapon", "armor", "accessory"] as const;
  return (
    <div className="overlay" role="dialog" aria-modal onClick={onClose}>
      <div className="panel" onClick={(e) => e.stopPropagation()}>
        <header className="bar">
          <span>{t.bag}</span>
          <button className="link" data-se="back" onClick={onClose}>{t.close}</button>
        </header>
        <h3>{t.stats}</h3>
        <p className="stats-line">
          {N.atk} {d.atk[0]}–{d.atk[1]}・{N.def} {d.def}・{t.hit} {d.hit}%・{t.crit} {d.crit}%・{t.fleeBonus} {d.flee >= 0 ? "+" : ""}
          {d.flee}%
        </p>
        <h3>{t.equipment}</h3>
        {slots.map((slot) => {
          const owned = s.gear.filter((id) => item(id).slot === slot);
          return (
            <div key={slot} className="slot">
              <span className="slot-name">{t[slot]}</span>
              {owned.length === 0 && <span className="note">{t.none}</span>}
              {owned.map((id) => {
                const it = item(id);
                const on = s.equip[slot] === id;
                const usable = !it.user || it.user === s.characterId;
                const give = canGive(s, id);
                return (
                  <div key={id} className="slot-item">
                    <ItemLine it={it} lang={s.lang} t={t} />
                    {on ? (
                      <span className="equipped">{t.equipped}</span>
                    ) : usable ? (
                      <button className="btn small" disabled={busy || inCombat} onClick={() => onAction({ type: "equip", itemId: id })}>
                        {t.equip}
                      </button>
                    ) : null}
                    {give && !on && (
                      <button className="btn small" disabled={busy || inCombat} onClick={() => onAction({ type: "give", itemId: id })}>
                        {t.giveAlly(character(s.companion!.id).name[s.lang])}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
        {allyActive(s) && <AllyGear t={t} s={s} />}
        <h3>
          {t.consumables} ({s.bag.length}/5)
        </h3>
        {s.bag.length === 0 && <p className="note">{t.none}</p>}
        {s.bag.map((id, i) => (
          <div key={`${id}-${i}`} className="slot-item">
            <ItemLine it={item(id)} lang={s.lang} t={t} />
            <button className="btn small" disabled={busy || inCombat} onClick={() => onAction({ type: "use", itemId: id })}>
              {t.use}
            </button>
          </div>
        ))}
        {inCombat && <p className="note">{t.combatNote}</p>}
      </div>
    </div>
  );
}

function AllyGear({ t, s }: { t: UIText; s: GameState }) {
  const c = s.companion!;
  const g = allyGear(s);
  const st = allyStats(s);
  const name = character(c.id).name[s.lang];
  const N = STAT_NAMES[s.lang];
  return (
    <>
      <h3>
        {MOOD_FACE[mood(c.trust)]} {t.allyGear(name)}
      </h3>
      <p className="stats-line">
        {N.hp} {c.hp}/{st.maxHp}・{N.atk} {st.atk[0]}–{st.atk[1]}・{N.def} {st.def}
      </p>
      {[g.weapon, g.armor].map((it, i) =>
        it ? (
          <div key={i} className="slot-item">
            <ItemLine it={it} lang={s.lang} t={t} />
            {!(i === 0 ? c.weapon : c.armor) && <small className="note">{t.allyDefault}</small>}
          </div>
        ) : null,
      )}
    </>
  );
}
