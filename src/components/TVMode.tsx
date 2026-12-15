import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Channel } from "../types";
import { OfficialSource } from "./OfficialSource";
import { PlaybackLab } from "./PlaybackLab";
import { DEMO_PREVIEW_AT, formatGuideDate, formatGuideTime, nowAndNext, type ProgrammeChannel, type ProgrammeSlot } from "../tv/schedule";

type TVView = "home" | "guide" | "favourites" | "watch";
type Target = { channel: ProgrammeChannel | null; slot: ProgrammeSlot | null; mediaId: string; title: string };

type Props = {
  catalogue: Channel[];
  schedules: ProgrammeChannel[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onExit: () => void;
  onBrowseDesktop: () => void;
};

const viewTitles: Record<TVView, string> = {
  home: "Your TV, your schedule",
  guide: "TV Guide",
  favourites: "Favourites",
  watch: "Watch Now",
};

export function TVMode({ catalogue, schedules, favorites, onToggleFavorite, onExit, onBrowseDesktop }: Props) {
  const reduceMotion = useReducedMotion();
  const [view, setView] = useState<TVView>("home");
  const [returnView, setReturnView] = useState<TVView>("home");
  const [target, setTarget] = useState<Target>({ channel: null, slot: null, mediaId: "lab-mp4", title: "AnyTV Picture Check" });
  const [demoClock, setDemoClock] = useState(true);
  const [liveClock, setLiveClock] = useState(() => new Date());
  const [announcement, setAnnouncement] = useState("");
  const restoreFocus = useRef<string | null>(null);
  const playbackOrigin = useRef("home-watch");
  const pageTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setLiveClock(new Date()), 30_000);
    const onVisible = () => { if (!document.hidden) setLiveClock(new Date()); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  const clock = demoClock ? DEMO_PREVIEW_AT : liveClock;
  const favoriteChannels = useMemo(() => catalogue.filter((channel) => favorites.includes(channel.id)), [catalogue, favorites]);

  useEffect(() => {
    const preferred = restoreFocus.current;
    restoreFocus.current = null;
    requestAnimationFrame(() => {
      const destination = preferred ? document.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(preferred)}"]`) : null;
      (destination || pageTitle.current)?.focus({ preventScroll: true });
    });
  }, [view]);

  useEffect(() => {
    function handleTVKeys(event: KeyboardEvent) {
      const targetElement = event.target instanceof HTMLElement ? event.target : null;
      if (!targetElement || targetElement.closest("input,textarea,select,[contenteditable=true],video,audio,iframe,[role=dialog]")) return;
      if (event.key === "Escape" || event.key === "Backspace") {
        if (view === "watch") {
          event.preventDefault();
          restoreFocus.current = playbackOrigin.current;
          setView(returnView);
        } else if (view !== "home") {
          event.preventDefault();
          setView("home");
        }
        return;
      }
      const directions: Record<string, [number, number]> = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      };
      const direction = directions[event.key];
      if (!direction || !targetElement.matches("button,a,[data-tv-focus=true]")) return;
      const root = targetElement.closest("[data-mode=tv]");
      if (!root) return;
      const from = targetElement.getBoundingClientRect();
      const originX = from.left + from.width / 2;
      const originY = from.top + from.height / 2;
      const candidates = [...root.querySelectorAll<HTMLElement>("[data-tv-focus=true]")].filter((item) => {
        if (item === targetElement || item.hasAttribute("disabled") || item.getAttribute("aria-hidden") === "true") return false;
        const style = window.getComputedStyle(item);
        if (style.display === "none" || style.visibility === "hidden") return false;
        const rect = item.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - originX;
        const dy = rect.top + rect.height / 2 - originY;
        return direction[0] < 0 ? dx < -4 : direction[0] > 0 ? dx > 4 : direction[1] < 0 ? dy < -4 : dy > 4;
      });
      let best: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const candidate of candidates) {
        const rect = candidate.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - originX;
        const dy = rect.top + rect.height / 2 - originY;
        const primary = Math.abs(direction[0] ? dx : dy);
        const secondary = Math.abs(direction[0] ? dy : dx);
        const score = primary + secondary * 1.6;
        if (score < bestScore) { best = candidate; bestScore = score; }
      }
      if (best) { event.preventDefault(); best.focus(); }
    }
    window.addEventListener("keydown", handleTVKeys);
    return () => window.removeEventListener("keydown", handleTVKeys);
  }, [view, returnView, target]);

  function navigate(next: TVView) {
    setAnnouncement(viewTitles[next]);
    setView(next);
  }

  function play(mediaId: string, title: string, channel: ProgrammeChannel | null, slot: ProgrammeSlot | null, origin: string) {
    restoreFocus.current = origin;
    playbackOrigin.current = origin;
    setReturnView(view);
    setTarget({ channel, slot, mediaId, title });
    setAnnouncement(`Opening ${title}`);
    setView("watch");
  }

  function playNow(origin = "home-watch") {
    for (const schedule of schedules) {
      const current = nowAndNext(schedule, clock).now;
      if (current) { play(current.mediaId, current.title, schedule, current, origin); return; }
    }
    play("lab-mp4", "AnyTV Picture Check", null, null, origin);
  }

  function programSummary(schedule: ProgrammeChannel) {
    return nowAndNext(schedule, clock);
  }

  function openCatalogue(channel: Channel, origin: string) {
    play(channel.id, channel.name, null, null, origin);
  }

  const selectedSource = catalogue.find((channel) => channel.id === target.mediaId) || null;

  return (
    <div className="tv-experience isolate min-h-screen antialiased" data-mode="tv">
      <header className="tv-topbar">
        <a className="tv-brand" href="#tv-home" onClick={(event) => { event.preventDefault(); navigate("home"); }} aria-label="AnyTV TV home">
          <img src="/icons/tv.svg" alt="" /><span><strong>AnyTV</strong><small>TV MODE</small></span>
        </a>
        <div className="tv-top-actions">
          <button className="tv-mode-link transition-colors hover:border-cyan-200/70 hover:text-cyan-100" type="button" onClick={onBrowseDesktop}>Desktop guide</button>
          <button className="tv-exit" type="button" data-tv-focus="true" data-tv-id="exit-tv" onClick={onExit}>Exit TV Mode</button>
        </div>
      </header>

      <main className="tv-main" id="tv-home" aria-live="off">
        <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} className="tv-screen-content" initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }} transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }}>
        <div className="tv-screen-heading"><div><p className="tv-eyebrow">ANYTV · PERSONAL GUIDE</p><h1 ref={pageTitle} tabIndex={-1}>{viewTitles[view]}</h1></div>
          {view !== "home" && <button className="tv-back" type="button" data-tv-focus="true" data-tv-id="tv-back" onClick={() => {
            if (view === "watch") { restoreFocus.current = playbackOrigin.current; setView(returnView); }
            else navigate("home");
          }}>← Back</button>}
        </div>

        {view === "home" && <>
          <section className="tv-hero">
            <div className="tv-hero-copy"><p className="tv-eyebrow">YOUR CHANNELS · YOUR TIME</p><h2>Make tonight<br /><span>feel like TV.</span></h2>
              <p>Pick a programme, use the guide, and play it from its official source or the local demo.</p>
              <div className="tv-hero-actions">
                <button className="tv-primary" type="button" data-tv-focus="true" data-tv-id="home-watch" onClick={() => playNow("home-watch")}><img src="/icons/play.svg" alt="" />Watch Now</button>
                <button className="tv-secondary" type="button" data-tv-focus="true" data-tv-id="home-guide" onClick={() => navigate("guide")}>Open TV Guide <span aria-hidden="true">→</span></button>
              </div>
            </div>
            <motion.div className="tv-hero-art" aria-hidden="true" initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.94, rotate: reduceMotion ? 0 : -3 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: reduceMotion ? 0 : 0.7, ease: "easeOut" }}>
              <div className="tv-screen-visual"><span className="tv-screen-orbit" /><span className="tv-screen-play">▶</span><span className="tv-screen-bars"><i /><i /><i /></span><span className="tv-screen-chip">ANYTV · YOUR GUIDE</span></div>
            </motion.div>
          </section>
          <section className="tv-destinations" aria-label="TV destinations">
            <button className="group" type="button" data-tv-focus="true" data-tv-id="destination-watch" onClick={() => playNow("destination-watch")}><span className="tv-destination-icon"><img src="/icons/play.svg" alt="" /></span><span><strong>Watch Now</strong><small>Start the current programme or local demo</small></span><b className="transition-transform group-hover:translate-x-1" aria-hidden="true">↗</b></button>
            <button className="group" type="button" data-tv-focus="true" data-tv-id="destination-guide" onClick={() => navigate("guide")}><span className="tv-destination-icon"><img src="/icons/radio.svg" alt="" /></span><span><strong>TV Guide</strong><small>See what’s on and what comes next</small></span><b className="transition-transform group-hover:translate-x-1" aria-hidden="true">→</b></button>
            <button className="group" type="button" data-tv-focus="true" data-tv-id="destination-favourites" onClick={() => navigate("favourites")}><span className="tv-destination-icon"><img src="/icons/star.svg" alt="" /></span><span><strong>Favourites</strong><small>{favorites.length} saved official source{favorites.length === 1 ? "" : "s"}</small></span><b className="transition-transform group-hover:translate-x-1" aria-hidden="true">→</b></button>
          </section>
          <div className="tv-disclaimer"><span aria-hidden="true">i</span><p>Program times are your personal schedule examples, not broadcaster listings. AnyTV doesn’t host or relay TV streams.</p></div>
        </>}

        {view === "guide" && <section className="tv-guide-view">
          <div className="tv-guide-toolbar"><div><strong>{demoClock ? "Demo clock" : formatGuideDate(liveClock)}</strong><span>{formatGuideTime(clock)} IST · Asia/Kolkata</span></div>
            <button type="button" data-tv-focus="true" data-tv-id="clock-toggle" onClick={() => setDemoClock((value) => !value)}>{demoClock ? "Use current time" : "Use demo clock"}</button>
          </div>
          <p className="tv-guide-explainer">A personal viewing plan. A scheduled time never confirms that a provider is live.</p>
          <div className="tv-programme-list">
            {schedules.map((schedule) => {
              const state = programSummary(schedule);
              return <article className="tv-programme-row" key={schedule.id}>
                <div className="tv-channel-poster"><img src={schedule.cover} alt="" /></div>
                <div className="tv-programme-content"><div className="tv-programme-channel"><h2>{schedule.name}</h2><p>{schedule.description}</p></div>
                  <div className="tv-programme-states">
                    <div className="tv-programme-state now"><span>NOW · VIEWING WINDOW</span><strong>{state.now?.title || "Nothing scheduled"}</strong>
                      {state.now && <button type="button" data-tv-focus="true" data-tv-id={`guide-now-${schedule.id}`} onClick={() => play(state.now!.mediaId, state.now!.title, schedule, state.now, `guide-now-${schedule.id}`)}>Play this item <span aria-hidden="true">▶</span></button>}
                    </div>
                    <div className="tv-programme-state next"><span>NEXT · {state.nextAt ? formatGuideTime(state.nextAt) : "NO UPCOMING ITEM"}</span><strong>{state.next?.title || "Nothing scheduled"}</strong>
                      {state.next && <button type="button" data-tv-focus="true" data-tv-id={`guide-next-${schedule.id}`} onClick={() => play(state.next!.mediaId, state.next!.title, schedule, state.next, `guide-next-${schedule.id}`)}>Open next item <span aria-hidden="true">→</span></button>}
                    </div>
                  </div>
                </div>
              </article>;
            })}
          </div>
          <div className="tv-guide-footer"><span>Viewing guide timezone: <strong>Asia/Kolkata</strong></span><button type="button" data-tv-focus="true" data-tv-id="guide-desktop-editor" onClick={onBrowseDesktop}>Create or edit a channel in Desktop Mode</button></div>
        </section>}

        {view === "favourites" && <section className="tv-favourites-view">
          {favoriteChannels.length ? <div className="tv-favourite-grid">{favoriteChannels.map((channel) => <article className="tv-favourite-card" key={channel.id}>
            <img src={channel.badgeArt || channel.art} alt="" /><div><h2>{channel.name}</h2><p>{channel.language} · {channel.category} · official source</p></div>
            <button type="button" data-tv-focus="true" data-tv-id={`favourite-${channel.id}`} onClick={() => openCatalogue(channel, `favourite-${channel.id}`)}>Open source <span aria-hidden="true">↗</span></button>
            <button className="tv-remove-favorite" type="button" data-tv-focus="true" aria-label={`Remove ${channel.name} from favourites`} onClick={() => onToggleFavorite(channel.id)}>Remove</button>
          </article>)}</div> : <div className="tv-empty"><span>☆</span><h2>No favourites saved yet</h2><p>Save official sources from the desktop guide, then they’ll be ready here.</p><button className="tv-secondary" type="button" data-tv-focus="true" data-tv-id="favourites-desktop" onClick={onBrowseDesktop}>Browse official sources</button></div>}
        </section>}

        {view === "watch" && <section className="tv-watch-view">
          <div className="tv-watch-context"><div><p className="tv-eyebrow">{target.slot ? "VIEWING WINDOW · PERSONAL SCHEDULE" : "ANYTV LOCAL DEMO"}</p><h2>{target.title}</h2>
            {target.slot && <p>{target.channel?.name} · {daysLabelForSlot(target.slot)} · {target.slot.startLocal} IST</p>}
          </div><span className="tv-not-live">{target.slot ? "Scheduled item" : "Demo · not a broadcast"}</span></div>
          {selectedSource ? <OfficialSource channel={selectedSource} /> : <PlaybackLab initialSource={target.mediaId === "lab-hls" ? "hls" : "mp4"} />}
          <div className="tv-player-navigation"><button type="button" data-tv-focus="true" data-tv-id="watch-back" onClick={() => { restoreFocus.current = playbackOrigin.current; setView(returnView); }}>← Back to {viewTitles[returnView]}</button><button type="button" data-tv-focus="true" data-tv-id="watch-guide" onClick={() => { setReturnView("guide"); navigate("guide"); }}>Open TV Guide</button></div>
        </section>}
        </motion.div>
        </AnimatePresence>
        <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      </main>
      <footer className="tv-footer"><span>ANYTV · LOCAL GUIDE</span><span>Official playback stays with the provider. Demo schedules are examples only.</span></footer>
    </div>
  );
}

function daysLabelForSlot(slot: ProgrammeSlot): string {
  return [...slot.weekdays].sort((a, b) => a - b).map((day) => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day]).join(", ");
}
