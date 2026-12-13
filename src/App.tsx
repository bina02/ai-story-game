import { useEffect, useRef, useState } from "react";
import { LANG_NAMES, LANGS, STAT_NAMES, TIME_SLOT_NAMES, type Lang } from "../shared/i18n";
import type { ServerResponse, StatKey } from "../shared/types";
import { WORLDS } from "../shared/world";
import { ApiError, chooseAction, startGame } from "./api";
import { initialLang, UI, type UIText } from "./i18n";
import { DEFAULT_SCENE_MODEL, isSceneModel, SCENE_MODELS, yenPerPlay } from "../shared/models";
import { chapterOf, endingBgm, loadSoundSettings, sound, storyBgm, type SeId, type SoundSettings } from "./sound";
import { CREDITS } from "./credits";
import { addToDex, loadDex, loadLog, loadSave, writeLog, writeSave, type DexEntry, type LogEntry } from "./storage";

type Screen = "title" | "select" | "story" | "ending" | "dex" | "settings" | "credits";

const world = (lang: Lang) => WORLDS.fallen_kingdom[lang];
const saveLang = (s: ServerResponse | null | undefined): Lang => s?.state.lang ?? "ja";

function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="lang-toggle" role="group" aria-label="言語 / 언어">
      {LANGS.map((l) => (
        <button key={l} className={l === lang ? "on" : ""} aria-pressed={l === lang} onClick={() => setLang(l)}>
          {LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("title");
  const [save, setSave] = useState<ServerResponse | null>(() => loadSave());
  const [log, setLog] = useState<LogEntry[]>(() => loadLog());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [newDex, setNewDex] = useState(false);
  const [textSpeed, setTextSpeed] = useState<number>(() => Number(localStorage.getItem("asg.speed") ?? "25"));
  const [fontSize, setFontSize] = useState<number>(() => Number(localStorage.getItem("asg.font") ?? "17"));
  const [lang, setLang] = useState<Lang>(() => initialLang());
  const [model, setModel] = useState<string>(() => {
    const m = localStorage.getItem("asg.model");
    return isSceneModel(m) ? m : DEFAULT_SCENE_MODEL;
  });
  useEffect(() => localStorage.setItem("asg.model", model), [model]);
  const t = UI[lang];
  const [soundSettings, setSoundSettingsState] = useState<SoundSettings>(() => loadSoundSettings());
  const setSoundSettings = (s: SoundSettings) => {
    setSoundSettingsState(s);
    sound.setSettings(s);
  };
  // 物語の場面が出たときに鳴らす効果音 (数値の上下など)
  const [pendingSe, setPendingSe] = useState<SeId[]>([]);

  // 最初のタップで音を解禁。ボタンを押したら効果音 (data-se で種類を指定、"none" で鳴らさない)
  useEffect(() => {
    const unlock = () => sound.unlock();
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.("button");
      if (!b || b.disabled) return;
      const se = b.dataset.se ?? "tap";
      if (se !== "none") sound.playSe(se as SeId);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  // 画面と物語の状況に合わせて BGM を切り替える
  const bgm =
    screen === "ending" && save?.view.ending
      ? endingBgm(save.view.ending.category)
      : screen === "story"
        ? save?.state && !save.view.ending
          ? storyBgm(save.state)
          : save?.view.ending
            ? "ch5"
            : "ch1"
        : "title";
  useEffect(() => sound.playBgm(bgm), [bgm]);

  useEffect(() => {
    localStorage.setItem("asg.lang", lang);
    document.documentElement.lang = lang;
    document.title = lang === "ko" ? "몰락한 왕국 — AI 노벨" : "没落の王国 — AIノベル";
  }, [lang]);

  useEffect(() => {
    document.documentElement.style.setProperty("--story-font", `${fontSize}px`);
    localStorage.setItem("asg.font", String(fontSize));
  }, [fontSize]);
  useEffect(() => localStorage.setItem("asg.speed", String(textSpeed)), [textSpeed]);

  const canContinue = !!save && !save.state.ended;

  function persist(next: ServerResponse, choiceText: string | null, prev: ServerResponse | null) {
    const ses: SeId[] = [];
    if (next.view.scene) ses.push(!prev || chapterOf(prev.state) !== chapterOf(next.state) ? "chapter" : "page");
    if (prev) {
      const a = prev.state.stats;
      const b = next.state.stats;
      if (b.hp < a.hp || b.mental < a.mental || b.money < a.money) ses.push("down");
      else if (b.hp > a.hp || b.mental > a.mental) ses.push("up");
      if (b.money > a.money) ses.push("coin");
    }
    setPendingSe(ses);
    setSave(next);
    writeSave(next);
    if (next.view.scene) {
      const nl = [...log, { turn: next.view.turn, choice: choiceText, scene: next.view.scene }];
      setLog(nl);
      writeLog(nl);
    }
    if (next.view.ending) {
      setNewDex(addToDex(next, next.view.ending, world(saveLang(next)).keyFlags));
    }
  }

  async function begin(characterId: string) {
    setBusy(true);
    setErr(null);
    setLog([]);
    writeLog([]);
    setSave(null);
    setScreen("story");
    try {
      const res = await startGame(characterId, lang, model);
      persist(res, null, null);
      if (res.view.ending) setScreen("ending");
    } catch (e) {
      setErr(errorText(e, t));
      setSave(loadSave());
      setScreen("select");
    } finally {
      setBusy(false);
    }
  }

  async function choose(choiceId: string, text: string) {
    if (!save || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await chooseAction(save, choiceId, model);
      persist(res, text, save);
    } catch (e) {
      setErr(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      {screen === "title" && (
        <TitleScreen
          t={t}
          lang={lang}
          setLang={setLang}
          canContinue={canContinue}
          onNew={() => setScreen("select")}
          onContinue={() => setScreen(save?.view.ending ? "ending" : "story")}
          onDex={() => setScreen("dex")}
          onSettings={() => setScreen("settings")}
          onCredits={() => setScreen("credits")}
        />
      )}
      {screen === "select" && (
        <SelectScreen t={t} lang={lang} error={err} onPick={begin} onBack={() => setScreen("title")} hasSave={canContinue} />
      )}
      {screen === "story" && (
        <StoryScreen
          t={UI[save ? saveLang(save) : lang]}
          save={save}
          log={log}
          busy={busy}
          error={err}
          textSpeed={textSpeed}
          pendingSe={pendingSe}
          clearPendingSe={() => setPendingSe([])}
          onChoose={choose}
          onEnding={() => setScreen("ending")}
          onTitle={() => setScreen("title")}
        />
      )}
      {screen === "ending" && save?.view.ending && (
        <EndingScreen t={UI[saveLang(save)]} save={save} isNew={newDex} onTitle={() => setScreen("title")} onDex={() => setScreen("dex")} />
      )}
      {screen === "dex" && <DexScreen t={t} lang={lang} onBack={() => setScreen("title")} />}
      {screen === "settings" && (
        <SettingsScreen
          t={t}
          lang={lang}
          setLang={setLang}
          model={model}
          setModel={setModel}
          demo={!!save?.view.demo}
          fontSize={fontSize}
          setFontSize={setFontSize}
          textSpeed={textSpeed}
          setTextSpeed={setTextSpeed}
          sound={soundSettings}
          setSound={setSoundSettings}
          onCredits={() => setScreen("credits")}
          onBack={() => setScreen("title")}
        />
      )}
      {screen === "credits" && <CreditsScreen t={t} lang={lang} onBack={() => setScreen("title")} />}
    </div>
  );
}

function TitleScreen(props: {
  t: UIText;
  lang: Lang;
  setLang: (l: Lang) => void;
  canContinue: boolean;
  onNew: () => void;
  onContinue: () => void;
  onDex: () => void;
  onSettings: () => void;
  onCredits: () => void;
}) {
  const { t } = props;
  return (
    <main className="screen title-screen">
      <LangToggle lang={props.lang} setLang={props.setLang} />
      <div className="title-block">
        <p className="eyebrow">{t.appTagline}</p>
        <h1 className={props.lang === "ko" ? "ko" : ""}>{t.title}</h1>
        <p className="tagline">{t.hook}</p>
      </div>
      <nav className="menu">
        <button className="btn primary" onClick={props.onNew}>{t.newGame}</button>
        <button className="btn" onClick={props.onContinue} disabled={!props.canContinue}>{t.continue}</button>
        <button className="btn" onClick={props.onDex}>{t.dex}</button>
        <button className="btn ghost" onClick={props.onSettings}>{t.settings}</button>
        <button className="link credits-link" onClick={props.onCredits}>{t.credits}</button>
      </nav>
    </main>
  );
}

function SelectScreen(props: { t: UIText; lang: Lang; error: string | null; onPick: (id: string) => void; onBack: () => void; hasSave: boolean }) {
  const { t } = props;
  const w = world(props.lang);
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" data-se="back" onClick={props.onBack}>{t.back}</button>
        <span>{t.pickCharacter}</span>
        <span />
      </header>
      <p className="lead">{w.premise}</p>
      {props.hasSave && <p className="note">{t.overwriteNote}</p>}
      {props.error && <p className="error">{props.error}</p>}
      <div className="cards">
        {w.playable.map((id) => {
          const c = w.characters.find((x) => x.id === id)!;
          return (
            <button key={id} data-se="choice" className="card" onClick={() => props.onPick(id)}>
              <div className="portrait" aria-hidden>{c.name.slice(0, 1)}</div>
              <div>
                <h2>{c.name}<small>{c.age}</small></h2>
                <p>{t.blurbs[id]}</p>
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}

function useTypewriter(text: string, speed: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!text || speed <= 0) {
      setN(text.length);
      return;
    }
    const id = setInterval(() => {
      setN((v) => {
        if (v >= text.length) {
          clearInterval(id);
          return v;
        }
        return v + 1;
      });
    }, speed);
    return () => clearInterval(id);
  }, [text, speed]);
  return { shown: text.slice(0, n), done: n >= text.length, skip: () => setN(text.length) };
}

function StoryScreen(props: {
  t: UIText;
  save: ServerResponse | null;
  log: LogEntry[];
  busy: boolean;
  error: string | null;
  textSpeed: number;
  pendingSe: SeId[];
  clearPendingSe: () => void;
  onChoose: (id: string, text: string) => void;
  onEnding: () => void;
  onTitle: () => void;
}) {
  const { save, busy, t } = props;
  const gl = saveLang(save);
  const scene = save?.view.scene ?? "";
  const tw = useTypewriter(busy ? "" : scene, props.textSpeed);
  const [showLog, setShowLog] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [scene]);

  // 場面が出た瞬間にページ/章の音、文字を出し終えたら数値の上下の音
  const { pendingSe, clearPendingSe } = props;
  const sceneSe = pendingSe.find((x) => x === "page" || x === "chapter");
  useEffect(() => {
    if (!busy && sceneSe) sound.playSe(sceneSe);
  }, [busy, scene, sceneSe]);
  useEffect(() => {
    if (busy || !tw.done || pendingSe.length === 0) return;
    const rest = pendingSe.filter((x) => x !== "page" && x !== "chapter");
    clearPendingSe();
    rest.forEach((x, i) => setTimeout(() => sound.playSe(x), i * 180));
  }, [busy, tw.done, pendingSe, clearPendingSe]);

  const s = save?.state;
  const ending = save?.view.ending;
  const finalChoice = s?.endAfterChoice && !s.ended;

  return (
    <main className="screen story">
      <div ref={topRef} />
      <header className="status">
        <button className="link" data-se="back" onClick={props.onTitle} aria-label={t.toTitleAria}>≡</button>
        {s ? (
          <>
            <Stat lang={gl} k="hp" v={s.stats.hp} />
            <Stat lang={gl} k="mental" v={s.stats.mental} />
            <Stat lang={gl} k="money" v={s.stats.money} />
          </>
        ) : (
          <span />
        )}
      </header>
      {s && (
        <div className="where">
          <span>{TIME_SLOT_NAMES[gl][s.time]}</span>
          <span>・{s.places[s.location]?.name ?? ""}</span>
          <button className="link small" onClick={() => setShowLog((v) => !v)}>
            {showLog ? t.close : t.log}
          </button>
        </div>
      )}
      {save?.view.demo && <p className="demo">{t.demo}</p>}

      {showLog ? (
        <section className="log">
          {props.log.map((l, i) => (
            <article key={i}>
              {l.choice && <p className="log-choice">▶ {l.choice}</p>}
              <p>{l.scene}</p>
            </article>
          ))}
        </section>
      ) : busy ? (
        <section className="scene loading" aria-live="polite">
          <span className="dots">{t.loading}</span>
        </section>
      ) : (
        <>
          <section className="scene" onClick={tw.skip}>
            <p>{tw.shown}</p>
          </section>
          {tw.done && save?.view.model && (
            <p className="written-by">{t.writtenBy(SCENE_MODELS.find((m) => m.id === save.view.model)?.label ?? save.view.model)}</p>
          )}
          {tw.done && save && save.view.changes.length > 0 && (
            <ul className="changes">
              {save.view.changes.map((c, i) => (
                <li key={i} className={c.tone}>
                  <strong>{c.label}</strong>
                  <span>{c.reason}</span>
                </li>
              ))}
            </ul>
          )}
          {props.error && <p className="error">{props.error}</p>}
          {tw.done && ending && (
            <button className="btn primary" onClick={props.onEnding}>{t.toEnding}</button>
          )}
          {tw.done && !ending && s && s.choices.length > 0 && (
            <div className="choices">
              {finalChoice && <p className="final">{t.finalChoice}</p>}
              {s.choices.map((c) => (
                <button key={c.id} data-se="choice" className={`choice tag-${c.tag}`} onClick={() => props.onChoose(c.id, c.text)}>
                  {c.text}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function Stat({ lang, k, v }: { lang: Lang; k: StatKey; v: number }) {
  const pct = k === "money" ? null : Math.max(0, Math.min(100, v));
  return (
    <div className={`stat stat-${k}`}>
      <span className="stat-label">{STAT_NAMES[lang][k]}</span>
      <span className="stat-value">{v}</span>
      {pct !== null && (
        <span className="meter">
          <span style={{ width: `${pct}%` }} />
        </span>
      )}
    </div>
  );
}

function EndingScreen(props: { t: UIText; save: ServerResponse; isNew: boolean; onTitle: () => void; onDex: () => void }) {
  const e = props.save.view.ending!;
  const { t } = props;
  useEffect(() => {
    sound.playSe(endingBgm(e.category) === "good" ? "endGood" : "endBad");
  }, [e.category]);
  return (
    <main className="screen ending">
      <p className="eyebrow">{t.categories[e.category] ?? e.category}</p>
      <h1>{e.title}</h1>
      {props.isNew && <p className="badge">{t.newInDex}</p>}
      <section className="scene">
        {e.text.split("\n").map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </section>
      {e.keyChoice && (
        <p className="key-choice">
          {t.keyChoice}: <strong>{e.keyChoice}</strong>
        </p>
      )}
      <nav className="menu">
        <button className="btn primary" onClick={props.onTitle}>{t.toTitle}</button>
        <button className="btn" onClick={props.onDex}>{t.dex}</button>
      </nav>
    </main>
  );
}

function DexScreen({ t, lang, onBack }: { t: UIText; lang: Lang; onBack: () => void }) {
  const [dex] = useState<DexEntry[]>(() => loadDex());
  const [open, setOpen] = useState<DexEntry | null>(null);
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" data-se="back" onClick={open ? () => setOpen(null) : onBack}>{t.back}</button>
        <span>{t.dex}</span>
        <span>{dex.length}</span>
      </header>
      {open ? (
        <article className="dex-detail">
          <p className="eyebrow">{t.categories[open.category]}</p>
          <h2>{open.title}</h2>
          <p className="note">
            {t.reached(world(open.lang ?? lang).characters.find((c) => c.id === open.characterId)?.name ?? "", open.count)}
          </p>
          {open.text.split("\n").map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </article>
      ) : dex.length === 0 ? (
        <p className="lead">{t.noEndings}</p>
      ) : (
        <div className="dex">
          {dex.map((d) => (
            <button key={d.key} className={`dex-card cat-${d.category}`} onClick={() => setOpen(d)}>
              <small>{t.categories[d.category]}</small>
              <strong>{d.title}</strong>
              {d.count > 1 && <span>×{d.count}</span>}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}

function SettingsScreen(props: {
  t: UIText;
  lang: Lang;
  setLang: (l: Lang) => void;
  model: string;
  setModel: (m: string) => void;
  demo: boolean;
  fontSize: number;
  setFontSize: (n: number) => void;
  textSpeed: number;
  setTextSpeed: (n: number) => void;
  sound: SoundSettings;
  setSound: (s: SoundSettings) => void;
  onCredits: () => void;
  onBack: () => void;
}) {
  const { t, sound: snd, setSound } = props;
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" data-se="back" onClick={props.onBack}>{t.back}</button>
        <span>{t.settings}</span>
        <span />
      </header>
      <div className="setting">
        {t.language}
        <LangToggle lang={props.lang} setLang={props.setLang} />
        <span className="note">{t.languageNote}</span>
      </div>
      <label className="setting">
        {t.model}
        <select value={props.model} onChange={(e) => props.setModel(e.target.value)}>
          {SCENE_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
              {m.id === DEFAULT_SCENE_MODEL ? ` (${t.modelDefault})` : ""} — {t.modelCost(formatYen(yenPerPlay(m)))}
            </option>
          ))}
        </select>
        <span className="note">{t.modelNote}</span>
        {props.demo && <span className="note demo-note">{t.modelDemoNote}</span>}
      </label>
      <label className="setting">
        {t.fontSize(props.fontSize)}
        <input type="range" min={14} max={24} value={props.fontSize} onChange={(e) => props.setFontSize(Number(e.target.value))} />
      </label>
      <label className="setting">
        {t.textSpeed}
        <select value={props.textSpeed} onChange={(e) => props.setTextSpeed(Number(e.target.value))}>
          <option value={45}>{t.speeds[0]}</option>
          <option value={25}>{t.speeds[1]}</option>
          <option value={10}>{t.speeds[2]}</option>
          <option value={0}>{t.speeds[3]}</option>
        </select>
      </label>
      <VolumeRow
        label={t.bgmVolume}
        value={snd.bgm}
        muted={snd.bgmMuted}
        muteLabel={t.mute}
        onValue={(v) => setSound({ ...snd, bgm: v, bgmMuted: false })}
        onMuted={(m) => setSound({ ...snd, bgmMuted: m })}
      />
      <VolumeRow
        label={t.seVolume}
        value={snd.se}
        muted={snd.seMuted}
        muteLabel={t.mute}
        onValue={(v) => setSound({ ...snd, se: v, seMuted: false })}
        onMuted={(m) => setSound({ ...snd, seMuted: m })}
        onRelease={() => sound.playSe("tap")}
      />
      <p className="note">{t.accountNote}</p>
      <button className="btn ghost" onClick={props.onCredits}>{t.credits}</button>
    </main>
  );
}

function errorText(e: unknown, t: UIText): string {
  if (e instanceof ApiError) {
    if (e.code === "network") return t.network;
    return e.message || t.server;
  }
  return t.error;
}

function formatYen(v: number): string {
  return v < 10 ? v.toFixed(1) : String(Math.round(v));
}

function VolumeRow(props: {
  label: string;
  value: number;
  muted: boolean;
  muteLabel: string;
  onValue: (v: number) => void;
  onMuted: (m: boolean) => void;
  onRelease?: () => void;
}) {
  return (
    <div className="setting">
      <span>
        {props.label}: {props.muted ? "—" : props.value}
      </span>
      <div className="volume">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={props.value}
          aria-label={props.label}
          onChange={(e) => props.onValue(Number(e.target.value))}
          onPointerUp={props.onRelease}
          onKeyUp={props.onRelease}
          className={props.muted ? "muted" : ""}
        />
        <button
          className={`mute ${props.muted ? "on" : ""}`}
          data-se="none"
          aria-pressed={props.muted}
          onClick={() => props.onMuted(!props.muted)}
        >
          {props.muted ? "🔇" : "🔊"} {props.muteLabel}
        </button>
      </div>
    </div>
  );
}

function CreditsScreen({ t, lang, onBack }: { t: UIText; lang: Lang; onBack: () => void }) {
  return (
    <main className="screen credits">
      <header className="bar">
        <button className="link" data-se="back" onClick={onBack}>{t.back}</button>
        <span>{t.credits}</span>
        <span />
      </header>
      {CREDITS.map((sec) => (
        <section key={sec.role.ja}>
          <h2>{sec.role[lang]}</h2>
          <p className="credit-name">
            {sec.url ? (
              <a href={sec.url} target="_blank" rel="noreferrer">{sec.name}</a>
            ) : (
              sec.name
            )}
          </p>
          {sec.license && (
            <p className="note">
              <a href={sec.license.url} target="_blank" rel="noreferrer">{sec.license.name}</a>
              {sec.license.name.startsWith("CC BY") && ` — ${t.creditsChanged}`}
            </p>
          )}
          {sec.items && (
            <ul>
              {sec.items.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p className="note">{t.creditsNote}</p>
    </main>
  );
}
