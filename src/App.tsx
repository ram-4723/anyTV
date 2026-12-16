import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import liveData from "./data/live-channels.json";
import aliasesData from "./data/live-channel-aliases.json";
import { LiveHlsPlayer } from "./components/LiveHlsPlayer";
import { ChannelEditor } from "./components/ChannelEditor";
import { TVMode } from "./components/TVMode";
import { DEMO_CHANNELS, readCustomChannels, writeCustomChannels, type ProgrammeChannel } from "./tv/schedule";
import { filterGuideChannels, guideCategory, normalizeSavedChannelIds, recordRecentChannelId, resolveChannelId, toggleSavedChannelId } from "./guide-logic.mjs";
import type { Channel, Language } from "./types";

const channels = liveData as Channel[];
const aliases = aliasesData as Record<string, string>;
type GuideCategory = "News" | "Entertainment" | "Movies" | "Sports" | "Kids" | "Music" | "Infotainment" | "Other";
const categories: Array<"All" | GuideCategory> = ["All", "News", "Entertainment", "Movies", "Sports", "Kids", "Music", "Infotainment", "Other"];
const languages: Array<{ id: "All" | Language; label: string; ariaLabel: string }> = [
  { id: "All", label: "All", ariaLabel: "All languages" },
  { id: "Tamil", label: "தமிழ்", ariaLabel: "Tamil" },
  { id: "Hindi", label: "हिन्दी", ariaLabel: "Hindi" },
  { id: "English", label: "English", ariaLabel: "English" },
  { id: "Multiple", label: "More", ariaLabel: "More languages, including multilingual channels" },
];
const FAVORITES_KEY = "anytv:favorites:v1";
const LAST_SELECTION_KEY = "anytv:last-selection:v1";
const RECENTS_KEY = "anytv:recent:v1";
const LANGUAGE_KEY = "anytv:guide-language:v1";
const SCHEDULES_KEY = "anytv:channel-schedules:v1";
type Page = "live" | "favorites" | "recent" | "my-channels";

const categoryArt = (category: GuideCategory) => `/assets/anytv-guide/art/${category.toLocaleLowerCase()}.svg`;
const knownChannelIds = new Set(channels.map((channel) => channel.id));
const canonicalId = (id: string) => resolveChannelId(id, aliases);
const isLiveId = (id: string) => channels.some((channel) => channel.id === canonicalId(id));

function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return normalizeSavedChannelIds(parsed, knownChannelIds, aliases);
  } catch { return []; }
}

function readSelection(): string {
  try {
    const id = localStorage.getItem(LAST_SELECTION_KEY) || "";
    const resolved = canonicalId(id);
    return isLiveId(resolved) ? resolved : channels[0].id;
  } catch { return channels[0].id; }
}

function readRecentIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENTS_KEY) || "[]");
    return normalizeSavedChannelIds(parsed, knownChannelIds, aliases, 12);
  } catch { return []; }
}

function readLanguage(): "All" | Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return saved && ["Tamil", "Hindi", "English", "Multiple"].includes(saved) ? saved as Language : "All";
  } catch { return "All"; }
}

function ChannelCard({ channel, selected, favorite, onSelect, onToggleFavorite }: {
  channel: Channel; selected: boolean; favorite: boolean; onSelect: () => void; onToggleFavorite: () => void;
}) {
  const displayCategory = guideCategory(channel.category);
  return <article className={`channel-card ${selected ? "currently-selected" : ""}`} data-channel-id={channel.id} data-route="shared-live-player" data-hls-url={channel.watchUrl}>
    <button className="channel-select" type="button" data-tv-focus="true" data-tv-id={`channel-${channel.id}`} data-route="shared-live-player" data-hls-url={channel.watchUrl} aria-label={`Play ${channel.name}`} aria-current={selected ? "true" : undefined} onClick={onSelect}>
      <span className="channel-art"><img src={categoryArt(displayCategory)} alt="" /><span className="channel-initials">{channel.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</span></span>
      <span className="channel-card-info"><span className="channel-title">{channel.name}</span><span className="channel-meta">{channel.language} <span>·</span> {displayCategory}{channel.browserOk === false && <span className="channel-browser-note"> · Limited browser support</span>}</span></span>
    </button>
    <button className={`favorite-toggle ${favorite ? "saved" : ""}`} type="button" data-tv-focus="true" data-tv-id={`favorite-${channel.id}`} aria-label={`${favorite ? "Remove" : "Add"} ${channel.name} ${favorite ? "from" : "to"} favorites`} aria-pressed={favorite} onClick={onToggleFavorite}><img src="/assets/anytv-guide/icons/star.svg" alt="" /></button>
  </article>;
}

function App() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"All" | GuideCategory>("All");
  const [language, setLanguage] = useState<"All" | Language>(readLanguage);
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [selection, setSelection] = useState(readSelection);
  const [lastChannel, setLastChannel] = useState<string | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>(readRecentIds);
  const [page, setPage] = useState<Page>("live");
  const [mode, setMode] = useState<"desktop" | "tv">("desktop");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customChannels, setCustomChannels] = useState<ProgrammeChannel[]>(readCustomChannels);
  const searchRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLElement>(null);
  const pickerTriggerRef = useRef<HTMLButtonElement>(null);
  const previousMode = useRef(mode);
  const schedules = useMemo(() => [...DEMO_CHANNELS, ...customChannels], [customChannels]);
  const selectedChannel = channels.find((channel) => channel.id === canonicalId(selection)) || channels[0];
  const pageChannels = useMemo(() => {
    if (page === "favorites") return channels.filter((channel) => favorites.includes(channel.id));
    if (page === "recent") return recentIds.map((id) => channels.find((channel) => channel.id === id)).filter((channel): channel is Channel => Boolean(channel));
    return channels;
  }, [favorites, page, recentIds]);
  const searchableChannels = useMemo(() => filterGuideChannels(pageChannels, { search }), [pageChannels, search]);
  const categoryCounts = useMemo(() => new Map(categories.map((item) => [item, filterGuideChannels(searchableChannels, { language, category: item }).length])), [language, searchableChannels]);
  const languageCounts = useMemo(() => new Map(languages.map((item) => [item.id, filterGuideChannels(searchableChannels, { category, language: item.id }).length])), [category, searchableChannels]);
  const shownChannels = useMemo(() => filterGuideChannels(searchableChannels, { category, language }), [category, language, searchableChannels]);
  const groupedChannels = useMemo(() => categories.slice(1).map((group) => ({ group, channels: shownChannels.filter((channel) => guideCategory(channel.category) === group) })).filter((item) => item.channels.length > 0), [shownChannels]);
  const scopeTitle = page === "favorites" ? "Favorites" : page === "recent" ? "Recent" : "Guide";

  useEffect(() => { try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch { /* Storage may be disabled. */ } }, [favorites]);
  useEffect(() => { try { localStorage.setItem(LAST_SELECTION_KEY, selectedChannel.id); } catch { /* Storage may be disabled. */ } }, [selectedChannel.id]);
  useEffect(() => { try { localStorage.setItem(RECENTS_KEY, JSON.stringify(recentIds)); } catch { /* Storage may be disabled. */ } }, [recentIds]);
  useEffect(() => { try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Storage may be disabled. */ } }, [language]);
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
      if (event.key === "Escape" && pickerOpen) {
        event.preventDefault(); setPickerOpen(false);
        requestAnimationFrame(() => pickerTriggerRef.current?.focus({ preventScroll: true }));
      } else if (event.key === "Escape" && target === searchRef.current) { setSearch(""); searchRef.current?.blur(); }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [pickerOpen]);

  useEffect(() => {
    if (!pickerOpen) return;
    requestAnimationFrame(() => pickerRef.current?.querySelector<HTMLElement>("[data-picker-start]")?.focus({ preventScroll: true }));
    function containTab(event: KeyboardEvent) {
      if (event.key !== "Tab" || !pickerRef.current) return;
      const focusable = [...pickerRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus(); }
    }
    window.addEventListener("keydown", containTab);
    return () => window.removeEventListener("keydown", containTab);
  }, [pickerOpen]);

  function toggleFavorite(id: string) {
    const resolved = canonicalId(id);
    setFavorites((current) => toggleSavedChannelId(current, resolved));
  }

  function selectChannel(id: string) {
    const resolved = canonicalId(id);
    if (!isLiveId(resolved)) return;
    if (resolved !== selectedChannel.id) setLastChannel(selectedChannel.id);
    setSelection(resolved);
    if (page === "my-channels") setPage("live");
    if (pickerOpen) {
      setPickerOpen(false);
      requestAnimationFrame(() => pickerTriggerRef.current?.focus({ preventScroll: true }));
    }
  }

  const recordPlaybackStart = useCallback((id: string) => {
    const resolved = canonicalId(id);
    if (!isLiveId(resolved)) return;
    setRecentIds((current) => recordRecentChannelId(current, resolved, 12));
  }, []);

  function openChannelPicker() {
    if (window.matchMedia("(max-width: 760px)").matches) setPickerOpen(true);
    else pickerRef.current?.querySelector<HTMLElement>('[data-tv-id^="channel-"]')?.focus({ preventScroll: true });
  }

  function saveCustomChannel(channel: ProgrammeChannel) {
    setCustomChannels((current) => {
      const next = current.some((item) => item.id === channel.id) ? current.map((item) => item.id === channel.id ? channel : item) : [...current, channel];
      try { localStorage.setItem(SCHEDULES_KEY, JSON.stringify({ version: 1, channels: next })); } catch { /* Keep session changes. */ }
      return next;
    });
  }

  function changeMode(next: "desktop" | "tv") { setMode(next); }

  if (mode === "tv") return <TVMode catalogue={channels} selectedId={selectedChannel.id} onSelect={selectChannel} favorites={favorites} onToggleFavorite={toggleFavorite} recentIds={recentIds} onPlaybackStart={recordPlaybackStart} onExit={() => changeMode("desktop")} onMyChannels={() => { changeMode("desktop"); setPage("my-channels"); }} />;

  const pageChannelsEmpty = pageChannels.length === 0;
  const visibleCategories = categories.filter((item) => item === "All" || item === category || (categoryCounts.get(item) ?? 0) > 0);
  const visibleLanguages = languages.filter((item) => item.id === "All" || item.id === language || (languageCounts.get(item.id) ?? 0) > 0);
  const clearFilters = () => { setCategory("All"); setLanguage("All"); setSearch(""); };

  return <div className="app-shell anytv-shell guide-shell">
    <header className="topbar anytv-topbar">
      <a className="brand" href="#live" onClick={(event) => { event.preventDefault(); setPage("live"); clearFilters(); }} aria-label="AnyTV home">
        <img src="/art/brand-icon.svg" alt="" /><span><strong>AnyTV</strong><small>LIVE TV</small></span>
      </a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={page === "live" ? "active" : ""} type="button" aria-current={page === "live" ? "page" : undefined} onClick={() => setPage("live")}>Guide</button>
        <button className={page === "favorites" ? "active" : ""} type="button" aria-current={page === "favorites" ? "page" : undefined} onClick={() => setPage("favorites")}>Favorites <span>{favorites.filter(isLiveId).length}</span></button>
        <button className={page === "recent" ? "active" : ""} type="button" aria-current={page === "recent" ? "page" : undefined} onClick={() => setPage("recent")}>Recent</button>
        <button className={page === "my-channels" ? "active" : ""} type="button" aria-current={page === "my-channels" ? "page" : undefined} onClick={() => setPage("my-channels")}>My Channels</button>
      </nav>
      <label className="search-box guide-search"><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-search" /></svg><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search channels" aria-label="Search channels" /><kbd>/</kbd></label>
      <button className="tv-launch" type="button" data-tv-id="enter-tv-mode" onClick={() => changeMode("tv")}><img src="/icons/tv.svg" alt="" /> TV Mode</button>
    </header>

    {page !== "my-channels" ? <main id="live" className="live-home guide-home">
      <div className="guide-workspace">
        <section className="live-player-section guide-watch-panel" aria-label="Live TV player">
          <div className="live-section-head"><div><p className="eyebrow">NOW SELECTED</p><h1>{selectedChannel.name}</h1><p>{selectedChannel.language} · {guideCategory(selectedChannel.category)}</p></div><div className="guide-player-actions"><span className="live-count">{channels.length} channels</span><button ref={pickerTriggerRef} className="channel-picker-trigger" type="button" aria-label="Open channel picker" onClick={openChannelPicker}><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-guide" /></svg><span>Channels</span></button></div></div>
          <LiveHlsPlayer channel={selectedChannel} onPlaybackStart={recordPlaybackStart} />
          <div className="guide-last-row"><p>Direct streams play in the AnyTV player.</p>{lastChannel && <button type="button" className="last-channel-button" onClick={() => selectChannel(lastChannel)}><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-back" /></svg> Last channel</button>}</div>
        </section>
        <div className={`mobile-picker-backdrop ${pickerOpen ? "visible" : ""}`} aria-hidden="true" onClick={() => { setPickerOpen(false); requestAnimationFrame(() => pickerTriggerRef.current?.focus({ preventScroll: true })); }} />
        <aside id="channel-picker" className={`guide-picker-panel ${pickerOpen ? "mobile-open" : ""}`} ref={pickerRef} aria-label="Channel guide" aria-modal={pickerOpen ? true : undefined} role={pickerOpen ? "dialog" : undefined}>
          <div className="guide-picker-head"><div><p className="eyebrow">{scopeTitle.toLocaleUpperCase()}</p><h2>{scopeTitle === "Guide" ? "Channels" : scopeTitle}<span>{shownChannels.length}</span></h2></div><button className="channel-picker-close" type="button" data-picker-start aria-label="Close channel picker" onClick={() => { setPickerOpen(false); requestAnimationFrame(() => pickerTriggerRef.current?.focus({ preventScroll: true })); }}><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-close" /></svg></button></div>
          <div className="guide-language-tabs" role="group" aria-label="Filter by language">{visibleLanguages.map((item) => <button key={item.id} type="button" aria-label={item.ariaLabel} aria-pressed={language === item.id} className={language === item.id ? "selected" : ""} onClick={() => setLanguage(item.id)}><span>{item.label}</span><small>{languageCounts.get(item.id) ?? 0}</small></button>)}</div>
          <div className="guide-category-filter" role="group" aria-label="Filter by category">{visibleCategories.map((item) => <button key={item} type="button" aria-pressed={category === item} className={category === item ? "selected" : ""} onClick={() => setCategory(item)}>{item === "All" ? "All categories" : item}<small>{categoryCounts.get(item) ?? 0}</small></button>)}</div>
          {(category !== "All" || language !== "All" || search) && <button className="guide-clear-filters" type="button" onClick={clearFilters}>Clear filters</button>}
          <div className="guide-channel-list" aria-live="polite" aria-label={`${shownChannels.length} ${scopeTitle.toLocaleLowerCase()} channels`}>
            {pageChannelsEmpty ? <div className="guide-empty-state"><h3>{page === "favorites" ? "No favorites yet." : "No recent channels yet."}</h3><p>{page === "favorites" ? "Save a channel with the star to find it here." : "Recently watched channels appear after playback starts."}</p><button type="button" onClick={() => { setPage("live"); clearFilters(); }}>Browse channels</button></div> : shownChannels.length === 0 ? <div className="guide-empty-state"><h3>No channels match.</h3><p>Try a different search or clear the selected filters.</p><button type="button" onClick={clearFilters}>Clear filters</button></div> : groupedChannels.map(({ group, channels: groupChannels }) => <section className="guide-channel-group" key={group}><h3>{group}</h3>{groupChannels.map((channel) => <ChannelCard key={channel.id} channel={channel} selected={selectedChannel.id === channel.id} favorite={favorites.includes(channel.id)} onSelect={() => selectChannel(channel.id)} onToggleFavorite={() => toggleFavorite(channel.id)} />)}</section>)}
          </div>
        </aside>
      </div>
    </main> : <main className="my-channels-page">
      <section className="my-channels-heading"><p className="eyebrow">YOUR SCHEDULES</p><h1>My Channels</h1><p>Personal viewing schedules saved on this device.</p></section>
      <section className="saved-schedules" aria-label="Saved schedules"><div className="saved-schedules-head"><h2>Saved schedules</h2><span>{schedules.length}</span></div>
        {schedules.length ? schedules.map((schedule) => <article className="saved-schedule" key={schedule.id}><img src={schedule.cover} alt="" /><div><h3>{schedule.name}</h3><p>{schedule.description}</p>{schedule.slots.length ? <ul>{schedule.slots.map((slot) => { const source = channels.find((item) => item.id === canonicalId(slot.mediaId)); return <li key={slot.id}><strong>{slot.title}</strong><span>{slot.weekdays.map((day) => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day]).join(", ")} · {slot.startLocal} · {slot.durationMinutes} min{source ? ` · ${source.name}` : ""}</span></li>; })}</ul> : <small>No programme entries yet.</small>}</div></article>) : <p className="schedule-empty">No schedules saved yet.</p>}
      </section>
      <ChannelEditor catalogue={channels} channels={schedules} onSave={saveCustomChannel} onDelete={(id) => setCustomChannels((current) => current.filter((channel) => channel.id !== id))} />
    </main>}
    <nav className="guide-mobile-tabs" aria-label="Main navigation">
      <button type="button" className={page === "live" ? "active" : ""} aria-current={page === "live" ? "page" : undefined} onClick={() => setPage("live")}><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-guide" /></svg><span>Guide</span></button>
      <button type="button" className={page === "favorites" ? "active" : ""} aria-current={page === "favorites" ? "page" : undefined} onClick={() => setPage("favorites")}><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-star" /></svg><span>Favorites</span></button>
      <button type="button" className={page === "recent" ? "active" : ""} aria-current={page === "recent" ? "page" : undefined} onClick={() => setPage("recent")}><svg aria-hidden="true"><use href="/assets/anytv-guide/icons/anytv-icons.svg#i-history" /></svg><span>Recent</span></button>
    </nav>
    <footer className="footer"><span>ANYTV <i>•</i> LIVE TV</span><span>Direct streams play in the AnyTV player.</span></footer>
  </div>;
}

export default App;
