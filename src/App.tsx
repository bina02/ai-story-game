import { useEffect, useState } from "react";
import { ENDING_FAMILIES, ETERNAL_DAWN_TITLE } from "../shared/data/endings";
import { BASE } from "../shared/rules";
import { character, PLAYABLE, PREMISE } from "../shared/data/world";
import type { Lang } from "../shared/i18n";
import { DEFAULT_SCENE_MODEL, isSceneModel } from "../shared/models";
import type { Action, ServerResponse } from "../shared/types";
import { ApiError, sendAction, startGame } from "./api";
import { GameScreen } from "./game";
import { initialLang, UI, type UIText } from "./i18n";
import { CreditsScreen, SettingsScreen, TitleScreen } from "./menus";
import { endingBgm, loadSoundSettings, sound, storyBgm, type SeId, type SoundSettings } from "./sound";
import { addToDex, loadDex, loadLog, loadSave, writeLog, writeSave, type DexEntry, type LogEntry } from "./storage";

type Screen = "title" | "select" | "game" | "ending" | "dex" | "settings" | "credits";

const saveLang = (s: ServerResponse | null | undefined): Lang => s?.state.lang ?? "ja";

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
  const st = save?.state;
  const bgm =
    screen === "ending" && st?.ending
      ? endingBgm(st.ending.category)
      : screen === "game" && st
        ? storyBgm(st)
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
    // 効果音: 場面 → ページ/章、数値の上下、金貨
    const ses: SeId[] = [];
    const a = prev?.state;
    const b = next.state;
    if (next.view.scene) ses.push(!a || a.day !== b.day ? "chapter" : "page");
    // 戦闘中のラウンドは戦闘画面が自分で効果音を鳴らす
    const inCombat = a?.phase === "combat" && b.phase === "combat";
    if (a && !inCombat) {
      if (b.hp < a.hp || b.mind < a.mind) ses.push("down");
      else if (b.hp > a.hp || b.mind > a.mind) ses.push("up");
      if (b.gold > a.gold) ses.push("coin");
    }
    ses.forEach((x, i) => setTimeout(() => sound.playSe(x), i * 160));
    setSave(next);
    writeSave(next);
    if (next.view.scene) {
      const nl = [...log, { turn: b.turn, choice: choiceText, scene: next.view.scene }];
      setLog(nl);
      writeLog(nl);
    }
    if (b.ended && !a?.ended) setNewDex(addToDex(next));
  }

  async function begin(characterId: string) {
    setBusy(true);
    setErr(null);
    setLog([]);
    writeLog([]);
    setSave(null);
    setScreen("game");
    try {
      const res = await startGame(characterId, lang, model);
      persist(res, null, null);
    } catch (e) {
      setErr(errorText(e, t));
      setSave(loadSave());
      setScreen("select");
    } finally {
      setBusy(false);
    }
  }

  async function doAction(action: Action) {
    if (!save || busy) return;
    setBusy(true);
    setErr(null);
    const choiceText = action.type === "choose" ? save.state.choices.find((c) => c.id === action.choiceId)?.text ?? null : null;
    try {
      const res = await sendAction(save, action, model);
      persist(res, choiceText, save);
    } catch (e) {
      setErr(errorText(e, UI[saveLang(save)]));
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
          onContinue={() => setScreen(save?.state.ended ? "ending" : "game")}
          onDex={() => setScreen("dex")}
          onSettings={() => setScreen("settings")}
          onCredits={() => setScreen("credits")}
        />
      )}
      {screen === "select" && (
        <SelectScreen t={t} lang={lang} error={err} onPick={begin} onBack={() => setScreen("title")} hasSave={canContinue} />
      )}
      {screen === "game" &&
        (save ? (
          <GameScreen
            t={UI[saveLang(save)]}
            save={save}
            log={log}
            busy={busy}
            error={err}
            textSpeed={textSpeed}
            onAction={doAction}
            onTitle={() => setScreen("title")}
            onEnding={() => setScreen("ending")}
          />
        ) : (
          <main className="screen">
            <section className="scene loading" aria-live="polite">
              <span className="dots">{t.loading}</span>
            </section>
          </main>
        ))}
      {screen === "ending" && save?.state.ending && (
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

function SelectScreen(props: { t: UIText; lang: Lang; error: string | null; onPick: (id: string) => void; onBack: () => void; hasSave: boolean }) {
  const { t, lang } = props;
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" data-se="back" onClick={props.onBack}>{t.back}</button>
        <span>{t.pickCharacter}</span>
        <span />
      </header>
      <p className="lead">{PREMISE[lang]}</p>
      {props.hasSave && <p className="note">{t.overwriteNote}</p>}
      {props.error && <p className="error">{props.error}</p>}
      <div className="cards">
        {PLAYABLE.map((id) => {
          const c = character(id);
          const b = BASE[id];
          return (
            <button key={id} data-se="choice" className="card" onClick={() => props.onPick(id)}>
              <div className="portrait" aria-hidden>{c.name[lang].slice(0, 1)}</div>
              <div>
                <h2>
                  {c.name[lang]}
                  <small>{c.age[lang]}</small>
                </h2>
                <p>{t.blurbs[id]}</p>
                <p className="meta">
                  {t.atk} {b.atk[0]}–{b.atk[1]}・{t.def} {b.def}・{t.crit} {b.crit}%
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}

function EndingScreen(props: { t: UIText; save: ServerResponse; isNew: boolean; onTitle: () => void; onDex: () => void }) {
  const e = props.save.state.ending!;
  const { t } = props;
  useEffect(() => {
    sound.playSe(endingBgm(e.category) === "good" ? "endGood" : "endBad");
  }, [e.category]);
  return (
    <main className="screen ending">
      <p className="eyebrow">
        {t.categories[e.category] ?? e.category}・{e.familyTitle}
      </p>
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
  const seen = ENDING_FAMILIES.filter((f) => dex.some((d) => d.family === f.id)).length;
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" data-se="back" onClick={open ? () => setOpen(null) : onBack}>{t.back}</button>
        <span>{t.dex}</span>
        <span>
          {seen}/{ENDING_FAMILIES.length}
        </span>
      </header>
      {open ? (
        <article className="dex-detail">
          {[...open.variants].reverse().map((v, i) => (
            <section key={i}>
              <p className="eyebrow">
                {t.categories[v.category]}・{v.familyTitle}
              </p>
              <h2>{v.title}</h2>
              <p className="note">{t.reached(character(v.characterId).name[v.lang ?? lang])}</p>
              {v.text.split("\n").map((l, j) => (
                <p key={j}>{l}</p>
              ))}
            </section>
          ))}
        </article>
      ) : (
        <div className="dex">
          {ENDING_FAMILIES.map((f) => {
            const d = dex.find((x) => x.family === f.id);
            return (
              <button key={f.id} className={`dex-card cat-${f.category}${d ? "" : " locked"}`} disabled={!d} onClick={() => d && setOpen(d)}>
                <small>{d ? t.categories[f.category] : "？"}</small>
                <strong>{d ? f.title[lang] : t.unseen}</strong>
                {f.coopOnly && <small className="coop">{t.coopOnly}</small>}
                {f.hidden && !d && <small className="coop">{t.hiddenEnding}</small>}
                {d && d.variants.length > 1 && <span>{t.variants(d.variants.length)}</span>}
              </button>
            );
          })}
        </div>
      )}
      {!open && dex.some((d) => d.family === "eternal_dawn" || d.family === "azrem_slain") && <p className="honor">{t.honor(ETERNAL_DAWN_TITLE[lang])}</p>}
      {dex.length === 0 && !open && <p className="lead">{t.noEndings}</p>}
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
