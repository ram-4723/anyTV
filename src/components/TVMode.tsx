import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Channel } from "../types";
import { LiveHlsPlayer } from "./LiveHlsPlayer";
import { filterGuideChannels, guideCategory } from "../guide-logic.mjs";

const TV_CATEGORIES = ["All", "News", "Entertainment", "Movies", "Sports", "Kids", "Music", "Infotainment", "Other"] as const;

type Props = {
  catalogue: Channel[];
  selectedId: string;
  onSelect: (id: string) => void;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onPlaybackStart?: (channelId: string) => void;
  recentIds: string[];
  onExit: () => void;
  onMyChannels: () => void;
};

export function TVMode({ catalogue, selectedId, onSelect, favorites, onToggleFavorite, onPlaybackStart, recentIds, onExit, onMyChannels }: Props) {
  const reduceMotion = useReducedMotion();
  const [scope, setScope] = useState<"all" | "favorites" | "recent">("all");
  const [category, setCategory] = useState<(typeof TV_CATEGORIES)[number]>("All");
  const [language, setLanguage] = useState<"All" | "Tamil" | "Hindi" | "English" | "Multiple">("All");
  const [query, setQuery] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);

  const selected = catalogue.find((channel) => channel.id === selectedId) || catalogue[0];
  const categoryOptions = useMemo(() => TV_CATEGORIES.filter((item) => item === "All" || catalogue.some((channel) => guideCategory(channel.category) === item)), [catalogue]);
  const scopeChannels = useMemo(() => scope === "favorites" ? catalogue.filter((channel) => favorites.includes(channel.id)) : scope === "recent" ? recentIds.map((id) => catalogue.find((channel) => channel.id === id)).filter((channel): channel is Channel => Boolean(channel)) : catalogue, [catalogue, favorites, recentIds, scope]);
  const visible = useMemo(() => filterGuideChannels(scopeChannels, { search: query, category, language }), [scopeChannels, query, category, language]);

  useEffect(() => {
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    function handleTVKeys(event: KeyboardEvent) {
      const active = event.target instanceof HTMLElement ? event.target : null;
      if (!active) return;
      if (event.key === "Escape" || event.key === "Backspace") {
        if (active.matches("input,textarea,select,[contenteditable=true]")) return;
        event.preventDefault();
        onExit();
        return;
      }
      if (active.matches("input,textarea,select,[contenteditable=true],video,audio,iframe")) return;
      const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      const direction = directions[event.key];
      if (!direction || !active.matches("button,a,[data-tv-focus=true]")) return;
      const root = active.closest("[data-mode=tv]");
      if (!root) return;
      const rect = active.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      let best: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const item of root.querySelectorAll<HTMLElement>("[data-tv-focus=true]")) {
        if (item === active || item.hasAttribute("disabled") || item.offsetParent === null) continue;
        const box = item.getBoundingClientRect();
        const dx = box.left + box.width / 2 - x;
        const dy = box.top + box.height / 2 - y;
        if (direction[0] < 0 ? dx >= -4 : direction[0] > 0 ? dx <= 4 : direction[1] < 0 ? dy >= -4 : dy <= 4) continue;
        const primary = Math.abs(direction[0] ? dx : dy);
        const secondary = Math.abs(direction[0] ? dy : dx);
        const score = primary + secondary * 1.7;
        if (score < bestScore) { best = item; bestScore = score; }
      }
      if (best) { event.preventDefault(); best.focus(); }
    }
    window.addEventListener("keydown", handleTVKeys);
    return () => window.removeEventListener("keydown", handleTVKeys);
  }, [onExit]);

  function select(channel: Channel) {
    onSelect(channel.id);
    setAnnouncement(`Selected ${channel.name}. Playback status is shown in the player.`);
  }

  return <div className="tv-experience isolate min-h-screen antialiased" data-mode="tv">
    <header className="tv-topbar">
      <a className="tv-brand" href="#tv-live" onClick={(event) => { event.preventDefault(); document.querySelector("#tv-live")?.scrollIntoView({ behavior: "smooth" }); }} aria-label="AnyTV TV mode home">
        <img src="/art/brand-icon.svg" alt="" /><span><strong>AnyTV</strong><small>TV MODE</small></span>
      </a>
      <div className="tv-top-actions">
        <button className="tv-mode-link" type="button" data-tv-focus="true" data-tv-id="my-channels" onClick={onMyChannels}>My Channels</button>
        <button className="tv-exit" type="button" data-tv-focus="true" data-tv-id="exit-tv" onClick={onExit}>Exit TV Mode</button>
      </div>
    </header>
    <motion.main className="tv-main tv-live-main" id="tv-live" initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.25 }}>
      <div className="tv-screen-heading"><div><p className="tv-eyebrow">DIRECT HLS STREAMS</p><h1 ref={titleRef} tabIndex={-1} data-tv-focus="true">Live TV</h1><p>Choose a channel to switch the shared player.</p></div><span className="tv-channel-total">{catalogue.length} channels</span></div>
      <section className="tv-current-player" aria-label="Live channel player"><div className="tv-current-title"><div><p className="tv-eyebrow">NOW SELECTED</p><h2>{selected.name}</h2><span>{selected.language} · {guideCategory(selected.category)}</span></div><button className={`tv-favorite-action ${favorites.includes(selected.id) ? "saved" : ""}`} type="button" data-tv-focus="true" data-tv-id="selected-favorite" aria-pressed={favorites.includes(selected.id)} onClick={() => onToggleFavorite(selected.id)}>{favorites.includes(selected.id) ? "★ Saved" : "☆ Save"}</button></div>
        <LiveHlsPlayer channel={selected} onPlaybackStart={onPlaybackStart} />
      </section>
      <section className="tv-channel-browser" aria-label="Channel browser">
        <div className="tv-browser-toolbar"><div><h2>{scope === "favorites" ? "Favorites" : scope === "recent" ? "Recent" : "All channels"}</h2><span>{visible.length} channels</span></div><div className="tv-browser-controls">
          <label className="tv-search"><span className="sr-only">Search channels</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels" /></label>
          <button type="button" data-tv-focus="true" data-tv-id="tv-all-filter" aria-pressed={scope === "all"} className={scope === "all" ? "selected" : ""} onClick={() => setScope("all")}>Guide</button>
          <button type="button" data-tv-focus="true" data-tv-id="tv-favorites-filter" aria-pressed={scope === "favorites"} className={scope === "favorites" ? "selected" : ""} onClick={() => setScope("favorites")}>★ Favorites</button>
          <button type="button" data-tv-focus="true" data-tv-id="tv-recent-filter" aria-pressed={scope === "recent"} className={scope === "recent" ? "selected" : ""} onClick={() => setScope("recent")}>Recent</button>
        </div></div>
        <div className="tv-guide-filters">
          <div role="group" aria-label="Filter by language">{([["All", "All"], ["Tamil", "தமிழ்"], ["Hindi", "हिन्दी"], ["English", "English"], ["Multiple", "More"]] as const).map(([id, label]) => <button key={id} type="button" data-tv-focus="true" data-tv-id={`tv-language-${id}`} aria-pressed={language === id} className={language === id ? "selected" : ""} onClick={() => setLanguage(id)}>{label}</button>)}</div>
          <div role="group" aria-label="Filter by category">{categoryOptions.map((item) => <button key={item} type="button" data-tv-focus="true" data-tv-id={`tv-category-${item}`} aria-pressed={category === item} className={category === item ? "selected" : ""} onClick={() => setCategory(item)}>{item === "All" ? "All categories" : item}</button>)}</div>
        </div>
        {visible.length ? <div className="channel-grid tv-channel-grid">{visible.map((channel) => <article className={`channel-card ${selected.id === channel.id ? "currently-selected" : ""}`} data-channel-id={channel.id} data-route="shared-live-player" data-hls-url={channel.watchUrl} key={channel.id}>
          <button type="button" className="channel-select" data-tv-focus="true" data-tv-id={`channel-${channel.id}`} data-route="shared-live-player" data-hls-url={channel.watchUrl} aria-label={`Play ${channel.name}`} aria-current={selected.id === channel.id ? "true" : undefined} onClick={() => select(channel)}>
            <span className="channel-art"><img src={`/assets/anytv-guide/art/${guideCategory(channel.category).toLocaleLowerCase()}.svg`} alt="" /><span className="channel-initials">{channel.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</span></span><span className="channel-card-info"><span className="channel-title">{channel.name}</span><span className="channel-meta">{channel.language} <span>·</span> {guideCategory(channel.category)}{channel.browserOk === false && <span className="channel-browser-note"> · Limited browser support</span>}</span></span>
          </button><button className={`favorite-toggle ${favorites.includes(channel.id) ? "saved" : ""}`} data-tv-focus="true" data-tv-id={`favorite-${channel.id}`} type="button" aria-label={`${favorites.includes(channel.id) ? "Remove" : "Add"} ${channel.name} ${favorites.includes(channel.id) ? "from" : "to"} favorites`} aria-pressed={favorites.includes(channel.id)} onClick={() => onToggleFavorite(channel.id)}><img src="/icons/star.svg" alt="" /></button>
        </article>)}</div> : <div className="tv-empty"><h2>{scope === "favorites" && scopeChannels.length === 0 ? "No saved favorites" : scope === "recent" && scopeChannels.length === 0 ? "No recent channels" : "No matching channels"}</h2><p>Adjust the search or filters to find another channel.</p><button className="tv-secondary" type="button" data-tv-focus="true" data-tv-id="tv-empty-all" onClick={() => { setScope("all"); setCategory("All"); setLanguage("All"); setQuery(""); }}>Show all channels</button></div>}
      </section>
    </motion.main>
    <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    <footer className="tv-footer"><span>ANYTV · LIVE TV</span><span>Arrow keys move focus · Escape returns to desktop</span></footer>
  </div>;
}
