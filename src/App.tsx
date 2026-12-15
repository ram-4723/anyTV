import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import channelData from "./data/channels.json";
import { OfficialSource } from "./components/OfficialSource";
import { PlaybackLab } from "./components/PlaybackLab";
import { ChannelEditor } from "./components/ChannelEditor";
import { TVMode } from "./components/TVMode";
import type { Category, Channel, Language } from "./types";
import { DEMO_CHANNELS, readCustomChannels, writeCustomChannels, type ProgrammeChannel } from "./tv/schedule";

const channels = channelData as Channel[];
const categories: Array<"All" | Category> = ["All", "News", "Cartoons", "Sports", "Infotainment", "Movies"];
const languages: Array<"All" | Language> = ["All", "Tamil", "Hindi", "English", "Multiple"];
const FAVORITES_KEY = "anytv:favorites:v1";
const LAST_SELECTION_KEY = "anytv:last-selection:v1";
const SCHEDULES_KEY = "anytv:channel-schedules:v1";

function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function accessLabel(channel: Channel): string {
  if (channel.access === "free-selected-official-videos") return "Free official videos";
  if (channel.access === "free-supported-platform") return "Free on supported devices";
  if (channel.access === "free-official-platform") return "Free official platform";
  if (channel.access === "platform-access-not-verified") return "Platform access varies";
  return "Official link · access may vary";
}

function typeLabel(channel: Channel): string {
  if (channel.directHls) return "Direct HLS · unverified";
  if (channel.type === "live-candidate") return "Live candidate";
  if (channel.type === "replay") return "Replay";
  if (channel.type === "on-demand") return "On demand";
  if (channel.type === "platform-link") return "Platform link";
  return "Official link";
}

function readSelection(): string {
  try {
    const value = localStorage.getItem(LAST_SELECTION_KEY);
    return value && (value === "playback-lab" || channels.some((channel) => channel.id === value))
      ? value
      : "playback-lab";
  } catch {
    return "playback-lab";
  }
}

function App() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"All" | Category>("All");
  const [language, setLanguage] = useState<"All" | Language>("All");
  const [freeOnly, setFreeOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [selection, setSelection] = useState(readSelection);
  const [mode, setMode] = useState<"desktop" | "tv">("desktop");
  const [customChannels, setCustomChannels] = useState<ProgrammeChannel[]>(readCustomChannels);
  const searchRef = useRef<HTMLInputElement>(null);
  const schedules = useMemo(() => [...DEMO_CHANNELS, ...customChannels], [customChannels]);

  useEffect(() => {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch { /* Storage may be disabled. */ }
  }, [favorites]);

  useEffect(() => {
    try { localStorage.setItem(LAST_SELECTION_KEY, selection); } catch { /* Storage may be disabled. */ }
  }, [selection]);

  useEffect(() => writeCustomChannels(customChannels), [customChannels]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isTyping = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (event.key === "/" && !isTyping) { event.preventDefault(); searchRef.current?.focus(); }
      if (event.key === "Escape" && target === searchRef.current) { setSearch(""); searchRef.current?.blur(); }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const selectedChannel = channels.find((channel) => channel.id === selection) || null;
  const filteredChannels = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return channels.filter((channel) => {
      const matchesSearch = !query || `${channel.name} ${channel.language} ${channel.category}`.toLocaleLowerCase().includes(query);
      const matchesCategory = category === "All" || channel.category === category;
      const matchesLanguage = language === "All" || channel.language === language;
      const matchesFree = !freeOnly || channel.access.startsWith("free-");
      const matchesFavorite = !favoritesOnly || favorites.includes(channel.id);
      return matchesSearch && matchesCategory && matchesLanguage && matchesFree && matchesFavorite;
    });
  }, [search, category, language, freeOnly, favoritesOnly, favorites]);

  useEffect(() => {
    if (mode !== "desktop" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const grid = document.querySelector<HTMLElement>(".channel-grid");
    if (!grid) return;
    let cancelled = false;
    let animationContext: { revert: () => void } | undefined;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([gsapModule, scrollTriggerModule]) => {
      if (cancelled) return;
      const gsap = gsapModule.gsap;
      gsap.registerPlugin(scrollTriggerModule.ScrollTrigger);
      animationContext = gsap.context(() => {
        gsap.fromTo(grid.querySelectorAll(".channel-card"),
          { y: 18, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.42, stagger: 0.045, ease: "power2.out", clearProps: "opacity,visibility,transform",
            scrollTrigger: { trigger: grid, start: "top 88%", once: true } },
        );
      }, grid);
    }).catch(() => {
      // The guide still works if a browser blocks optional animation modules.
    });
    return () => { cancelled = true; animationContext?.revert(); };
  }, [mode, filteredChannels.length]);

  function toggleFavorite(id: string) {
    setFavorites((current) => current.includes(id) ? current.filter((favorite) => favorite !== id) : [...current, id]);
  }

  function resetDemoSettings() {
    setFavorites([]);
    setFavoritesOnly(false);
    setSelection("playback-lab");
    clearFilters();
    try { localStorage.removeItem(FAVORITES_KEY); localStorage.removeItem(LAST_SELECTION_KEY); } catch { /* Storage may be disabled. */ }
  }

  function clearFilters() {
    setSearch(""); setCategory("All"); setLanguage("All"); setFreeOnly(false); setFavoritesOnly(false);
  }

  function saveCustomChannel(channel: ProgrammeChannel) {
    setCustomChannels((current) => {
      const next = current.some((item) => item.id === channel.id)
        ? current.map((item) => item.id === channel.id ? channel : item)
        : [...current, channel];
      try { localStorage.setItem(SCHEDULES_KEY, JSON.stringify({ version: 1, channels: next })); } catch { /* Keep the session state if storage is unavailable. */ }
      return next;
    });
  }

  function deleteCustomChannel(id: string) {
    setCustomChannels((current) => current.filter((channel) => channel.id !== id));
  }

  function changeMode(next: "desktop" | "tv") {
    if (next === mode) return;
    const transitionDocument = document as Document & { startViewTransition?: (update: () => void) => unknown };
    if (transitionDocument.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      transitionDocument.startViewTransition(() => flushSync(() => setMode(next)));
    } else {
      setMode(next);
    }
  }

  return (
    <>
    {mode === "tv" ? <TVMode catalogue={channels} schedules={schedules} favorites={favorites} onToggleFavorite={toggleFavorite} onExit={() => changeMode("desktop")} onBrowseDesktop={() => changeMode("desktop")} /> :
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="AnyTV home">
          <img src="/art/brand.svg" alt="" />
          <span><strong>AnyTV</strong><small>OFFICIAL WATCH GUIDE</small></span>
        </a>
        <div className="topbar-actions">
          <label className="search-box">
            <img src="/icons/search.svg" alt="" />
            <input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a channel or language" aria-label="Search channels" />
            <kbd>/</kbd>
          </label>
          <button className={`nav-favorite ${favoritesOnly ? "active" : ""}`} type="button" onClick={() => setFavoritesOnly((value) => !value)} aria-pressed={favoritesOnly}>
            <img src="/icons/star.svg" alt="" /> Favorites <span>{favorites.length}</span>
          </button>
          <button className="tv-launch" type="button" onClick={() => changeMode("tv")}><img src="/icons/tv.svg" alt="" /> TV Mode</button>
        </div>
      </header>

      <main id="top">
        <section className="intro-row">
          <div>
            <p className="eyebrow">YOUR SCREEN, YOUR PICKS</p>
            <h1>Find something <span>worth watching.</span></h1>
            <p className="intro-copy">A simple guide to official streams, shows and replays in Tamil, Hindi and English.</p>
          </div>
          <div className="intro-note"><span className="live-dot" /> Official sources only <span className="note-divider">·</span> No subscriptions sold here</div>
        </section>

        <section className="feature-layout" aria-label="Featured player and selected source">
          <article className="player-card">
            <div className="player-card-head">
              <div><p className="eyebrow">{selectedChannel ? typeLabel(selectedChannel).toUpperCase() : "PLAYBACK LAB"}</p><h2>{selectedChannel?.name || "Try the local player"}</h2></div>
              <span className="source-badge">{selectedChannel ? selectedChannel.language : "OFFLINE DEMO"}</span>
            </div>
            {selectedChannel ? <OfficialSource channel={selectedChannel} /> : <PlaybackLab />}
          </article>
          <aside className="side-card">
            <div className="side-head"><div><p className="eyebrow">A QUICK START</p><h2>Up next</h2></div><img src="/icons/orbit.svg" alt="" /></div>
            <div className="up-next-list">
              {channels.filter((channel) => ["thanthi", "chuchu-tamil", "nasa-plus"].includes(channel.id)).map((channel, index) => (
                <button className="up-next-item" key={channel.id} onClick={() => setSelection(channel.id)} type="button">
                  <span className="up-index">0{index + 1}</span><img src={channel.art} alt="" /><span className="up-next-copy"><strong>{channel.name}</strong><small>{channel.language} · {typeLabel(channel)}</small></span><span className="up-arrow" aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
            <div className="source-note"><span className="note-icon">i</span><p>AnyTV points to official providers. Their schedules, live status and playback rules can change.</p></div>
            <button className="quiet-button" type="button" onClick={() => setSelection("playback-lab")}>Open Playback Lab <span aria-hidden="true">→</span></button>
          </aside>
        </section>

        <section className="catalogue" id="catalogue">
          <div className="catalogue-head">
            <div><p className="eyebrow">THE GUIDE</p><h2>Browse channels <span>{filteredChannels.length}</span></h2></div>
            <button className="reset-button" type="button" onClick={resetDemoSettings}>Reset demo settings</button>
          </div>
          <div className="filter-block">
            <div className="category-row" role="group" aria-label="Filter by category">
              {categories.map((item) => <button key={item} className={`filter-chip ${category === item ? "selected" : ""}`} aria-pressed={category === item} onClick={() => setCategory(item)} type="button">{item}</button>)}
            </div>
            <div className="filter-secondary">
              <label className="select-filter">Language<select value={language} onChange={(event) => setLanguage(event.target.value as "All" | Language)}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
              <button className={`filter-chip compact ${freeOnly ? "selected" : ""}`} aria-pressed={freeOnly} onClick={() => setFreeOnly((value) => !value)} type="button"><span className="checkmark">✓</span> Free online</button>
              <button className={`filter-chip compact ${favoritesOnly ? "selected" : ""}`} aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((value) => !value)} type="button"><img src="/icons/star.svg" alt="" /> Favorites</button>
              <button className="clear-filters" type="button" onClick={clearFilters}>Clear filters</button>
            </div>
          </div>

          {filteredChannels.length ? (
            <div className="channel-grid">
              {filteredChannels.map((channel) => {
                const isFavorite = favorites.includes(channel.id);
                return (
                  <article className={`channel-card ${selection === channel.id ? "currently-selected" : ""}`} key={channel.id}>
                    <button className="channel-select" type="button" onClick={() => { setSelection(channel.id); document.querySelector(".feature-layout")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} aria-label={`Show ${channel.name}`}>
                      <span className="channel-art"><img src={channel.art} alt="" /><span className="channel-initials">{channel.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</span></span>
                      <span className="channel-card-info"><span className="channel-title">{channel.name}</span><span className="channel-meta">{channel.language} <span>·</span> {channel.category}</span></span>
                    </button>
                    <div className="channel-card-foot"><span className={`type-tag ${channel.type === "live-candidate" ? "live-tag" : ""}`}>{typeLabel(channel)}</span><span className="access-tag">{accessLabel(channel)}</span></div>
                    <button className={`favorite-toggle ${isFavorite ? "saved" : ""}`} type="button" aria-label={`${isFavorite ? "Remove" : "Add"} ${channel.name} ${isFavorite ? "from" : "to"} favorites`} aria-pressed={isFavorite} onClick={() => toggleFavorite(channel.id)}><img src="/icons/star.svg" alt="" /></button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state"><img src="/icons/search.svg" alt="" /><h3>No channels match these filters</h3><p>Try another language or clear a filter to see more sources.</p><button className="secondary-action" onClick={clearFilters} type="button">Clear filters</button></div>
          )}
        </section>

        <ChannelEditor catalogue={channels} channels={schedules} onSave={saveCustomChannel} onDelete={deleteCustomChannel} />

        <section className="honesty-strip"><span className="honesty-mark">✓</span><div><strong>Watch with context</strong><p>Live candidates are links, not confirmed streams. AnyTV doesn’t host TV video or promise that a provider allows embedding.</p></div><a href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">About official playback <span aria-hidden="true">↗</span></a></section>
      </main>
      <footer className="footer"><span>ANYTV <i>•</i> LOCAL DEMO</span><span>Made for official sources, replays and a little channel surfing.</span></footer>
    </div>}
    </>
  );
}

export default App;
