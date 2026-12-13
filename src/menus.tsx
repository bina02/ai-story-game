// タイトル・設定・クレジットなど、ゲーム本編以外の画面
import { LANG_NAMES, LANGS, type Lang } from "../shared/i18n";
import { DEFAULT_SCENE_MODEL, SCENE_MODELS, yenPerPlay } from "../shared/models";
import { CREDITS } from "./credits";
import type { UIText } from "./i18n";
import { sound, type SoundSettings } from "./sound";

export function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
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

export function TitleScreen(props: {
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

export function SettingsScreen(props: {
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


export function formatYen(v: number): string {
  return v < 10 ? v.toFixed(1) : String(Math.round(v));
}

export function VolumeRow(props: {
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

export function CreditsScreen({ t, lang, onBack }: { t: UIText; lang: Lang; onBack: () => void }) {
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
