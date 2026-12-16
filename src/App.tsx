import { useEffect, useMemo, useRef, useState } from "react";
import liveData from "./data/live-channels.json";
import aliasesData from "./data/live-channel-aliases.json";
import { LiveHlsPlayer } from "./components/LiveHlsPlayer";
import { ChannelEditor } from "./components/ChannelEditor";
import { TVMode } from "./components/TVMode";
import { DEMO_CHANNELS, readCustomChannels, writeCustomChannels, type ProgrammeChannel } from "./tv/schedule";
import type { Category, Channel, Language } from "./types";

const channels = liveData as Channel[];
const aliases = aliasesData as Record<string, string>;
const categories: Array<"All" | Category> = ["All", "News", "Music", "Comedy", "Infotainment", "Cartoons", "Sports", "Movies", "Documentaries", "Travel"];
const languages: Array<"All" | Language> = ["All", "Tamil", "Hindi", "English", "Multiple"];
const FAVORITES_KEY = "anytv:favorites:v1";
const LAST_SELECTION_KEY = "anytv:last-selection:v1";
const SCHEDULES_KEY = "anytv:channel-schedules:v1";
type Page = "live" | "favorites" | "my-channels";

const canonicalId = (id: string) => aliases[id] || id;
const isLiveId = (id: string) => channels.some((channel) => channel.id === canonicalId(id));

function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((item): item is string => typeof item === "string").map(canonicalId))];
  } catch { return []; }
}

function readSelection(): string {
  try {
    const id = localStorage.getItem(LAST_SELECTION_KEY) || "";
    const resolved = canonicalId(id);
    return isLiveId(resolved) ? resolved : channels[0].id;
  } catch { return channels[0].id; }
}

function ChannelCard({ channel, selected, favorite, onSelect, onToggleFavorite }: {
  channel: Channel; selected: boolean; favorite: boolean; onSelect: () => void; onToggleFavorite: () => void;
}) {
  return <article className={`channel-card ${selected ? "currently-selected" : ""}`} data-channel-id={channel.id} data-route="shared-live-player" data-hls-url={channel.watchUrl}>
    <button className="channel-select" type="button" data-tv-focus="true" data-tv-id={`channel-${channel.id}`} data-route="shared-live-player" data-hls-url={channel.watchUrl} aria-label={`Play ${channel.name}`} aria-current={selected ? "true" : undefined} onClick={onSelect}>
      <span className="channel-art"><img src={channel.art} alt="" /><span className="channel-initials">{channel.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</span></span>
      <span className="channel-card-info"><span className="channel-title">{channel.name}</span><span className="channel-meta">{channel.language} <span>·</span> {channel.category}</span></span>
      <span className="channel-live-mark"><i /> HLS</span>
    </button>
    <button className={`favorite-toggle ${favorite ? "saved" : ""}`} type="button" aria-label={`${favorite ? "Remove" : "Add"} ${channel.name} ${favorite ? "from" : "to"} favorites`} aria-pressed={favorite} onClick={onToggleFavorite}><img src="/icons/star.svg" alt="" /></button>
  </article>;
}

function App() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"All" | Category>("All");
  const [language, setLanguage] = useState<"All" | Language>("All");
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [selection, setSelection] = useState(readSelection);
  const [page, setPage] = useState<Page>("live");
  const [mode, setMode] = useState<"desktop" | "tv">("desktop");
  const [customChannels, setCustomChannels] = useState<ProgrammeChannel[]>(readCustomChannels);
  const searchRef = useRef<HTMLInputElement>(null);
  const playerRef = useRef<HTMLElement>(null);
  const previousMode = useRef(mode);
  const schedules = useMemo(() => [...DEMO_CHANNELS, ...customChannels], [customChannels]);
  const selectedChannel = channels.find((channel) => channel.id === canonicalId(selection)) || channels[0];
  const pageChannels = useMemo(() => page === "favorites" ? channels.filter((channel) => favorites.includes(channel.id)) : channels, [favorites, page]);
  const categoryCounts = useMemo(() => new Map(categories.map((item) => [item, item === "All" ? pageChannels.length : pageChannels.filter((channel) => channel.category === item).length])), [pageChannels]);
  const languageCounts = useMemo(() => new Map(languages.map((item) => [item, item === "All" ? pageChannels.length : pageChannels.filter((channel) => channel.language === item).length])), [pageChannels]);

  useEffect(() => { try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch { /* Storage may be disabled. */ } }, [favorites]);
  useEffect(() => { try { localStorage.setItem(LAST_SELECTION_KEY, selectedChannel.id); } catch { /* Storage may be disabled. */ } }, [selectedChannel.id]);
  useEffect(() => writeCustomChannels(customChannels), [customChannels]);
  useEffect(() => {
    if (previousMode.current === "tv" && mode === "desktop") requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-tv-id="enter-tv-mode"]')?.focus({ preventScroll: true }));
    previousMode.current = mode;
  }, [mode]);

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

  const shownChannels = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return pageChannels.filter((channel) => {
      return (!query || `${channel.name} ${channel.language} ${channel.category}`.toLocaleLowerCase().includes(query)) &&
        (category === "All" || channel.category === category) && (language === "All" || channel.language === language);
    });
  }, [search, category, language, pageChannels]);

  function toggleFavorite(id: string) {
    const resolved = canonicalId(id);
    setFavorites((current) => current.includes(resolved) ? current.filter((favorite) => favorite !== resolved) : [...current, resolved]);
  }

  function selectChannel(id: string) {
    const resolved = canonicalId(id);
    if (!isLiveId(resolved)) return;
    setSelection(resolved);
    if (page === "my-channels") setPage("live");
    requestAnimationFrame(() => playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function saveCustomChannel(channel: ProgrammeChannel) {
    setCustomChannels((current) => {
      const next = current.some((item) => item.id === channel.id) ? current.map((item) => item.id === channel.id ? channel : item) : [...current, channel];
      try { localStorage.setItem(SCHEDULES_KEY, JSON.stringify({ version: 1, channels: next })); } catch { /* Keep session changes. */ }
      return next;
    });
  }

  function changeMode(next: "desktop" | "tv") { setMode(next); }

  if (mode === "tv") return <TVMode catalogue={channels} selectedId={selectedChannel.id} onSelect={selectChannel} favorites={favorites} onToggleFavorite={toggleFavorite} onExit={() => changeMode("desktop")} onMyChannels={() => { changeMode("desktop"); setPage("my-channels"); }} />;

  return <div className="app-shell anytv-shell">
    <header className="topbar anytv-topbar">
      <a className="brand" href="#live" onClick={(event) => { event.preventDefault(); setPage("live"); }} aria-label="AnyTV home">
        <img src="/art/brand-gold.png" alt="" /><span><strong>AnyTV</strong><small>LIVE TV</small></span>
      </a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === "live" ? "active" : ""} type="button" onClick={() => setPage("live")}>Live TV</button>
        <button className={page === "favorites" ? "active" : ""} type="button" onClick={() => setPage("favorites")}>Favorites <span>{favorites.filter(isLiveId).length}</span></button>
        <button className={page === "my-channels" ? "active" : ""} type="button" onClick={() => setPage("my-channels")}>My Channels</button>
      </nav>
      <button className="tv-launch" type="button" data-tv-id="enter-tv-mode" onClick={() => changeMode("tv")}><img src="/icons/tv.svg" alt="" /> TV Mode</button>
    </header>

    {page !== "my-channels" ? <main id="live" className="live-home">
      <section className="live-player-section" ref={playerRef} aria-label="Live TV player">
        <div className="live-section-head"><div><p className="eyebrow">LIVE TV</p><h1>{selectedChannel.name}</h1><p>{selectedChannel.language} · {selectedChannel.category}</p></div><span className="live-count"><i /> {channels.length} DIRECT STREAMS</span></div>
        <LiveHlsPlayer channel={selectedChannel} />
      </section>
      <section className="catalogue live-catalogue" id="catalogue" aria-label={page === "favorites" ? "Favorite channels" : "Channel list"}>
        <div className="catalogue-head"><div><p className="eyebrow">{page === "favorites" ? "YOUR PICKS" : "CHANNELS"}</p><h2>{page === "favorites" ? "Favorites" : "Find a channel"}<span>{shownChannels.length}</span></h2></div>
          <label className="search-box catalogue-search"><img src="/icons/search.svg" alt="" /><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search channels, language, genre" aria-label="Search channels" /><kbd>/</kbd></label>
        </div>
        <div className="filter-block channel-filters">
          <div className="filter-row" role="group" aria-label="Filter by genre"><span className="filter-label">GENRE</span><div className="category-row">{categories.map((item) => <button key={item} className={`filter-chip ${category === item ? "selected" : ""}`} aria-pressed={category === item} onClick={() => setCategory(item)} type="button"><span>{item === "All" ? "All genres" : item}</span><small>{categoryCounts.get(item) ?? 0}</small></button>)}</div></div>
          <div className="filter-row" role="group" aria-label="Filter by language"><span className="filter-label">LANGUAGE</span><div className="category-row">{languages.map((item) => <button key={item} className={`filter-chip ${language === item ? "selected" : ""}`} aria-pressed={language === item} onClick={() => setLanguage(item)} type="button"><span>{item === "All" ? "All languages" : item}</span><small>{languageCounts.get(item) ?? 0}</small></button>)}</div></div>
          {(category !== "All" || language !== "All" || search) && <button className="clear-filters" type="button" onClick={() => { setCategory("All"); setLanguage("All"); setSearch(""); }}>Clear filters</button>}
        </div>
        {shownChannels.length ? <div className="channel-grid">{shownChannels.map((channel) => <ChannelCard key={channel.id} channel={channel} selected={selectedChannel.id === channel.id} favorite={favorites.includes(channel.id)} onSelect={() => selectChannel(channel.id)} onToggleFavorite={() => toggleFavorite(channel.id)} />)}</div> : <div className="empty-state"><h3>{page === "favorites" && !favorites.some(isLiveId) ? "No favorites yet" : "No channels match"}</h3><p>{page === "favorites" && !favorites.some(isLiveId) ? "Save a channel with the star to find it here." : "Try a different search or filter."}</p><button className="secondary-action" type="button" onClick={() => { setCategory("All"); setLanguage("All"); setSearch(""); if (page === "favorites") setPage("live"); }}>Browse Live TV</button></div>}
      </section>
    </main> : <main className="my-channels-page">
      <section className="my-channels-heading"><p className="eyebrow">YOUR SCHEDULES</p><h1>My Channels</h1><p>Personal viewing schedules saved on this device.</p></section>
      <section className="saved-schedules" aria-label="Saved schedules"><div className="saved-schedules-head"><h2>Saved schedules</h2><span>{schedules.length}</span></div>
        {schedules.length ? schedules.map((schedule) => <article className="saved-schedule" key={schedule.id}><img src={schedule.cover} alt="" /><div><h3>{schedule.name}</h3><p>{schedule.description}</p>{schedule.slots.length ? <ul>{schedule.slots.map((slot) => { const source = channels.find((item) => item.id === canonicalId(slot.mediaId)); return <li key={slot.id}><strong>{slot.title}</strong><span>{slot.weekdays.map((day) => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day]).join(", ")} · {slot.startLocal} · {slot.durationMinutes} min{source ? ` · ${source.name}` : ""}</span></li>; })}</ul> : <small>No programme entries yet.</small>}</div></article>) : <p className="schedule-empty">No schedules saved yet.</p>}
      </section>
      <ChannelEditor catalogue={channels} channels={schedules} onSave={saveCustomChannel} onDelete={(id) => setCustomChannels((current) => current.filter((channel) => channel.id !== id))} />
    </main>}
    <footer className="footer"><span>ANYTV <i>•</i> LIVE TV</span><span>Direct HLS streams play in the AnyTV player.</span></footer>
  </div>;
}

export default App;
