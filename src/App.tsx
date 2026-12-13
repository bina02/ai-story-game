import { useEffect, useRef, useState } from "react";
import { STAT_LABELS, TIME_SLOTS, type ServerResponse, type StatKey } from "../shared/types";
import { FALLEN_KINGDOM } from "../shared/world";
import { ApiError, chooseAction, startGame } from "./api";
import { addToDex, loadDex, loadLog, loadSave, writeLog, writeSave, type DexEntry, type LogEntry } from "./storage";

type Screen = "title" | "select" | "story" | "ending" | "dex" | "settings";

const CATEGORY_LABEL: Record<string, string> = {
  happy: "ハッピーエンド",
  tragic: "悲劇",
  twist: "どんでん返し",
  open: "余韻",
  bad: "バッドエンド",
};

const CHARACTER_BLURB: Record<string, string> = {
  rian: "解散させられた騎士団の最後の騎士。正直で短気、弱い者を見捨てられない。",
  mira: "王の侍女。手配中の身。賢く慎重で、王から託された指輪を隠し持つ。",
};

export default function App() {
  const [screen, setScreen] = useState<Screen>("title");
  const [save, setSave] = useState<ServerResponse | null>(() => loadSave());
  const [log, setLog] = useState<LogEntry[]>(() => loadLog());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [newDex, setNewDex] = useState(false);
  const [textSpeed, setTextSpeed] = useState<number>(() => Number(localStorage.getItem("asg.speed") ?? "25"));
  const [fontSize, setFontSize] = useState<number>(() => Number(localStorage.getItem("asg.font") ?? "17"));

  useEffect(() => {
    document.documentElement.style.setProperty("--story-font", `${fontSize}px`);
    localStorage.setItem("asg.font", String(fontSize));
  }, [fontSize]);
  useEffect(() => localStorage.setItem("asg.speed", String(textSpeed)), [textSpeed]);

  const canContinue = !!save && !save.state.ended;

  function persist(next: ServerResponse, choiceText: string | null) {
    setSave(next);
    writeSave(next);
    if (next.view.scene) {
      const nl = [...log, { turn: next.view.turn, choice: choiceText, scene: next.view.scene }];
      setLog(nl);
      writeLog(nl);
    }
    if (next.view.ending) {
      setNewDex(addToDex(next, next.view.ending, FALLEN_KINGDOM.keyFlags));
    }
  }

  async function begin(characterId: string) {
    setBusy(true);
    setErr(null);
    setLog([]);
    writeLog([]);
    setScreen("story");
    try {
      const res = await startGame(characterId);
      persist(res, null);
      if (res.view.ending) setScreen("ending");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "エラーが起きました。");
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
      const res = await chooseAction(save, choiceId);
      persist(res, text);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "エラーが起きました。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      {screen === "title" && (
        <TitleScreen
          canContinue={canContinue}
          onNew={() => setScreen("select")}
          onContinue={() => setScreen(save?.view.ending ? "ending" : "story")}
          onDex={() => setScreen("dex")}
          onSettings={() => setScreen("settings")}
        />
      )}
      {screen === "select" && (
        <SelectScreen error={err} onPick={begin} onBack={() => setScreen("title")} hasSave={canContinue} />
      )}
      {screen === "story" && (
        <StoryScreen
          save={save}
          log={log}
          busy={busy}
          error={err}
          textSpeed={textSpeed}
          onChoose={choose}
          onEnding={() => setScreen("ending")}
          onTitle={() => setScreen("title")}
        />
      )}
      {screen === "ending" && save?.view.ending && (
        <EndingScreen save={save} isNew={newDex} onTitle={() => setScreen("title")} onDex={() => setScreen("dex")} />
      )}
      {screen === "dex" && <DexScreen onBack={() => setScreen("title")} />}
      {screen === "settings" && (
        <SettingsScreen
          fontSize={fontSize}
          setFontSize={setFontSize}
          textSpeed={textSpeed}
          setTextSpeed={setTextSpeed}
          onBack={() => setScreen("title")}
        />
      )}
    </div>
  );
}

function TitleScreen(props: {
  canContinue: boolean;
  onNew: () => void;
  onContinue: () => void;
  onDex: () => void;
  onSettings: () => void;
}) {
  return (
    <main className="screen title-screen">
      <div className="title-block">
        <p className="eyebrow">AIが紡ぐ選択式ノベル</p>
        <h1>没落の王国</h1>
        <p className="tagline">死んだはずの王を、三日のうちに救い出せ。</p>
      </div>
      <nav className="menu">
        <button className="btn primary" onClick={props.onNew}>新しく始める</button>
        <button className="btn" onClick={props.onContinue} disabled={!props.canContinue}>続きから</button>
        <button className="btn" onClick={props.onDex}>エンディング図鑑</button>
        <button className="btn ghost" onClick={props.onSettings}>設定</button>
      </nav>
    </main>
  );
}

function SelectScreen(props: { error: string | null; onPick: (id: string) => void; onBack: () => void; hasSave: boolean }) {
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" onClick={props.onBack}>← 戻る</button>
        <span>人物を選ぶ</span>
        <span />
      </header>
      <p className="lead">{FALLEN_KINGDOM.premise}</p>
      {props.hasSave && <p className="note">※ 新しく始めると、今の続きは消えます。</p>}
      {props.error && <p className="error">{props.error}</p>}
      <div className="cards">
        {FALLEN_KINGDOM.playable.map((id) => {
          const c = FALLEN_KINGDOM.characters.find((x) => x.id === id)!;
          return (
            <button key={id} className="card" onClick={() => props.onPick(id)}>
              <div className="portrait" aria-hidden>{c.name.slice(0, 1)}</div>
              <div>
                <h2>{c.name}<small>{c.age}</small></h2>
                <p>{CHARACTER_BLURB[id]}</p>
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
  save: ServerResponse | null;
  log: LogEntry[];
  busy: boolean;
  error: string | null;
  textSpeed: number;
  onChoose: (id: string, text: string) => void;
  onEnding: () => void;
  onTitle: () => void;
}) {
  const { save, busy } = props;
  const scene = save?.view.scene ?? "";
  const tw = useTypewriter(busy ? "" : scene, props.textSpeed);
  const [showLog, setShowLog] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [scene]);

  const s = save?.state;
  const ending = save?.view.ending;
  const finalChoice = s?.endAfterChoice && !s.ended;

  return (
    <main className="screen story">
      <div ref={topRef} />
      <header className="status">
        <button className="link" onClick={props.onTitle} aria-label="タイトルへ">≡</button>
        {s ? (
          <>
            <Stat k="hp" v={s.stats.hp} />
            <Stat k="mental" v={s.stats.mental} />
            <Stat k="money" v={s.stats.money} />
          </>
        ) : (
          <span />
        )}
      </header>
      {s && (
        <div className="where">
          <span>{TIME_SLOTS[s.time]}</span>
          <span>・{s.places[s.location]?.name ?? ""}</span>
          <button className="link small" onClick={() => setShowLog((v) => !v)}>
            {showLog ? "閉じる" : "これまで"}
          </button>
        </div>
      )}
      {save?.view.demo && <p className="demo">デモモード: AIの代わりに固定の文章で動いています</p>}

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
          <span className="dots">物語を紡いでいます</span>
        </section>
      ) : (
        <>
          <section className="scene" onClick={tw.skip}>
            <p>{tw.shown}</p>
          </section>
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
            <button className="btn primary" onClick={props.onEnding}>結末へ</button>
          )}
          {tw.done && !ending && s && s.choices.length > 0 && (
            <div className="choices">
              {finalChoice && <p className="final">― 最後の決断 ―</p>}
              {s.choices.map((c) => (
                <button key={c.id} className={`choice tag-${c.tag}`} onClick={() => props.onChoose(c.id, c.text)}>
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

function Stat({ k, v }: { k: StatKey; v: number }) {
  const pct = k === "money" ? null : Math.max(0, Math.min(100, v));
  return (
    <div className={`stat stat-${k}`}>
      <span className="stat-label">{STAT_LABELS[k]}</span>
      <span className="stat-value">{v}</span>
      {pct !== null && (
        <span className="meter">
          <span style={{ width: `${pct}%` }} />
        </span>
      )}
    </div>
  );
}

function EndingScreen(props: { save: ServerResponse; isNew: boolean; onTitle: () => void; onDex: () => void }) {
  const e = props.save.view.ending!;
  return (
    <main className="screen ending">
      <p className="eyebrow">{CATEGORY_LABEL[e.category] ?? e.category}</p>
      <h1>{e.title}</h1>
      {props.isNew && <p className="badge">図鑑に新しく登録されました</p>}
      <section className="scene">
        {e.text.split("\n").map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </section>
      {e.keyChoice && (
        <p className="key-choice">
          決定的な選択: <strong>{e.keyChoice}</strong>
        </p>
      )}
      <nav className="menu">
        <button className="btn primary" onClick={props.onTitle}>タイトルへ</button>
        <button className="btn" onClick={props.onDex}>エンディング図鑑</button>
      </nav>
    </main>
  );
}

function DexScreen({ onBack }: { onBack: () => void }) {
  const [dex] = useState<DexEntry[]>(() => loadDex());
  const [open, setOpen] = useState<DexEntry | null>(null);
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" onClick={open ? () => setOpen(null) : onBack}>← 戻る</button>
        <span>エンディング図鑑</span>
        <span>{dex.length}</span>
      </header>
      {open ? (
        <article className="dex-detail">
          <p className="eyebrow">{CATEGORY_LABEL[open.category]}</p>
          <h2>{open.title}</h2>
          <p className="note">
            {FALLEN_KINGDOM.characters.find((c) => c.id === open.characterId)?.name}で到達・{open.count}回
          </p>
          {open.text.split("\n").map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </article>
      ) : dex.length === 0 ? (
        <p className="lead">まだエンディングを見ていません。</p>
      ) : (
        <div className="dex">
          {dex.map((d) => (
            <button key={d.key} className={`dex-card cat-${d.category}`} onClick={() => setOpen(d)}>
              <small>{CATEGORY_LABEL[d.category]}</small>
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
  fontSize: number;
  setFontSize: (n: number) => void;
  textSpeed: number;
  setTextSpeed: (n: number) => void;
  onBack: () => void;
}) {
  return (
    <main className="screen">
      <header className="bar">
        <button className="link" onClick={props.onBack}>← 戻る</button>
        <span>設定</span>
        <span />
      </header>
      <label className="setting">
        文字の大きさ: {props.fontSize}px
        <input type="range" min={14} max={24} value={props.fontSize} onChange={(e) => props.setFontSize(Number(e.target.value))} />
      </label>
      <label className="setting">
        文字の速さ
        <select value={props.textSpeed} onChange={(e) => props.setTextSpeed(Number(e.target.value))}>
          <option value={45}>ゆっくり</option>
          <option value={25}>ふつう</option>
          <option value={10}>はやい</option>
          <option value={0}>一瞬で表示</option>
        </select>
      </label>
      <p className="note">アカウント連携は今後追加予定です。現在、セーブはこの端末にだけ保存されます。</p>
    </main>
  );
}
