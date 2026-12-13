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
import type { LogEntry } from "./storage";

export function useTypewriter(text: string, speed: number) {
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

  return (
    <main className={`screen game phase-${s.phase}`}>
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
      ) : s.phase === "map" ? (
        <MapView t={t} s={s} changes={save.view.changes} onAction={props.onAction} />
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
  const stars = truthStars(s.flags);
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

function StoryView(props: GameProps) {
  const { save, t } = props;
  const s = save.state;
  const scene = s.recent.at(-1)?.scene ?? "";
  const tw = useTypewriter(scene, props.textSpeed);
  const label = s.pending === "combat" ? t.fight : s.pending === "ending" ? t.toEnding : t.next;
  return (
    <>
      <section className="scene" onClick={tw.skip}>
        <p>{tw.shown}</p>
      </section>
      {tw.done && save.view.model && save.view.scene && (
        <p className="written-by">{t.writtenBy(SCENE_MODELS.find((m) => m.id === save.view.model)?.label ?? save.view.model)}</p>
      )}
      {tw.done && <Changes changes={save.view.changes} />}
      {tw.done && s.ended && (
        <button className="btn primary" onClick={props.onEnding}>{t.toEnding}</button>
      )}
      {tw.done && !s.ended && s.choices.length > 0 && (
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
      {tw.done && !s.ended && s.choices.length === 0 && s.pending && (
        <button className={`btn primary${s.pending === "combat" ? " danger" : ""}`} disabled={props.busy} onClick={() => props.onAction({ type: "continue" })}>
          {label}
        </button>
      )}
    </>
  );
}

function CombatView({ t, s, busy, lines, onAction }: { t: UIText; s: GameState; busy: boolean; lines: string[]; onAction: (a: Action) => void }) {
  const c = s.combat!;
  const e = enemyDef(c.enemy);
  const d = derived(s);
  const fleeP = c.smoke ? 100 : Math.max(5, Math.min(95, c.flee + d.flee));
  const N = STAT_NAMES[s.lang];
  const recent = c.log.slice(-5);
  return (
    <section className="combat">
      <div className={`enemy${c.boss ? " boss" : ""}`}>
        <div className="enemy-portrait" aria-hidden>{e.name[s.lang].slice(0, 1)}</div>
        <div className="enemy-info">
          <h2>{e.name[s.lang]}</h2>
          <span className="meter enemy-hp">
            <span style={{ width: `${(c.hp / c.maxHp) * 100}%` }} />
          </span>
          <small>
            {N.hp} {c.hp}/{c.maxHp}・{t.round(Math.min(c.round, c.maxRounds))}/{c.maxRounds}
          </small>
        </div>
      </div>
      <ul className="combat-log" aria-live="polite">
        {recent.map((l, i) => (
          <li key={`${c.round}-${i}`} className={lines.includes(l) && i >= recent.length - lines.length ? "new" : ""}>{l}</li>
        ))}
      </ul>
      {c.result ? (
        <div className="combat-result">
          <p className={`result result-${c.result}`}>
            {c.result === "win" ? t.win : c.result === "flee" ? t.fled : c.duel ? t.duelLose : t.lose}
          </p>
          <button className="btn primary" disabled={busy} onClick={() => onAction({ type: "continue" })}>{t.next}</button>
        </div>
      ) : (
        <div className="combat-buttons">
          <button className="btn attack" data-se="choice" disabled={busy} onClick={() => onAction({ type: "combat", move: "attack" })}>
            {d.magic ? t.attackMagic : t.attack}
            <small>
              {t.hitRate(d.hit)}
              {d.magic ? `・${t.spellCost(d.spellCost)}` : ""}
            </small>
          </button>
          <button className="btn flee" disabled={busy} onClick={() => onAction({ type: "combat", move: "flee" })}>
            {t.flee}
            <small>{t.fleeRate(fleeP)}</small>
          </button>
        </div>
      )}
      <p className="note">{t.combatNote}</p>
    </section>
  );
}

function MapView({ t, s, changes, onAction }: { t: UIText; s: GameState; changes: ChangeView[]; onAction: (a: Action) => void }) {
  const maps = MAPS.filter((m) => m.tier === s.tier);
  return (
    <section className="map">
      <Changes changes={changes} />
      <h2 className="map-title">{t.mapTitle(s.tier)}</h2>
      <p className="note">{t.mapNote}</p>
      <div className="cards">
        {maps.map((m) => (
          <button key={m.id} className="card map-card" data-se="choice" onClick={() => onAction({ type: "map", mapId: m.id })}>
            <div>
              <h3>{m.name[s.lang]}</h3>
              <p>{m.desc[s.lang]}</p>
              <p className="meta">
                {t.people}: {m.npcs.map((id) => character(id).name[s.lang]).join("・")}
              </p>
              <p className="meta">
                {t.gains}: {m.gains[s.lang]}
              </p>
            </div>
            <span className="go">{t.go} →</span>
          </button>
        ))}
      </div>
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
                return (
                  <div key={id} className="slot-item">
                    <ItemLine it={it} lang={s.lang} t={t} />
                    {on ? (
                      <span className="equipped">{t.equipped}</span>
                    ) : (
                      <button className="btn small" disabled={busy || inCombat || !usable} onClick={() => onAction({ type: "equip", itemId: id })}>
                        {t.equip}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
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
