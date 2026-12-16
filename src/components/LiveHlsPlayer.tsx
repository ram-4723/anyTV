import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import type { Channel } from "../types";

type Props = { channel: Channel; onPlaybackStart?: (channelId: string) => void };
type PlayerState = "loading" | "playing" | "blocked" | "failed";
type QualityLevel = { height: number; index: number; bitrate: number };

export function LiveHlsPlayer({ channel, onPlaybackStart }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [state, setState] = useState<PlayerState>("loading");
  const [attempt, setAttempt] = useState(0);
  const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([]);
  const [qualityChoice, setQualityChoice] = useState("auto");
  const onPlaybackStartRef = useRef(onPlaybackStart);
  const playbackReportedRef = useRef(false);
  useEffect(() => { onPlaybackStartRef.current = onPlaybackStart; }, [onPlaybackStart]);
  const reportPlaybackStart = () => {
    if (playbackReportedRef.current) return;
    playbackReportedRef.current = true;
    onPlaybackStartRef.current?.(channel.id);
  };
  const isAutoplayBlocked = (error: unknown) => (error as { name?: string } | null)?.name === "NotAllowedError";

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let active = true;
    let hls: Hls | null = null;
    let destroyed = false;
    const destroyHls = () => {
      if (!hls || destroyed) return;
      destroyed = true;
      hls.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
    };
    playbackReportedRef.current = false;
    setState("loading");
    setQualityLevels([]);
    setQualityChoice("auto");
    video.pause();
    video.removeAttribute("src");
    video.load();

    const startPlayback = () => {
      if (!active) return;
      void video.play().then(() => { if (active) { setState("playing"); reportPlaybackStart(); } }).catch((error: unknown) => { if (active) setState(isAutoplayBlocked(error) ? "blocked" : "failed"); });
    };
    const onCanPlay = () => { if (active && video.paused) startPlayback(); };
    const onPlaying = () => { if (active) { setState("playing"); reportPlaybackStart(); } };
    const onNativeError = () => { if (active) setState("failed"); };
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onNativeError);

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = channel.watchUrl;
      video.load();
      startPlayback();
    } else {
      void import("hls.js").then(({ default: HlsModule }) => {
        if (!active) return;
        if (!HlsModule.isSupported()) { setState("failed"); return; }
        hls = new HlsModule({ enableWorker: true, lowLatencyMode: true });
        hlsRef.current = hls;
        hls.attachMedia(video);
        hls.on(HlsModule.Events.MEDIA_ATTACHED, () => { if (active) hls?.loadSource(channel.watchUrl); });
        hls.on(HlsModule.Events.MANIFEST_PARSED, () => {
          if (!active || !hls) return;
          const bestByHeight = new Map<number, QualityLevel>();
          hls.levels.forEach((level, index) => {
            if (!Number.isInteger(level.height) || level.height < 1) return;
            const option = { height: level.height, index, bitrate: level.bitrate };
            const current = bestByHeight.get(level.height);
            if (!current || option.bitrate > current.bitrate) bestByHeight.set(level.height, option);
          });
          setQualityLevels([...bestByHeight.values()].sort((a, b) => a.height - b.height));
          startPlayback();
        });
        hls.on(HlsModule.Events.ERROR, (_event, data) => {
          if (!active || !data.fatal) return;
          setState("failed");
          destroyHls();
        });
      }).catch(() => { if (active) setState("failed"); });
    }

    return () => {
      active = false;
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onNativeError);
      video.pause();
      destroyHls();
      video.removeAttribute("src");
      video.load();
    };
  }, [channel.id, channel.watchUrl, attempt]);

  async function playFromGesture() {
    const video = videoRef.current;
    if (!video) return;
    try { await video.play(); setState("playing"); reportPlaybackStart(); }
    catch (error) { setState(isAutoplayBlocked(error) ? "blocked" : "failed"); }
  }

  function changeQuality(value: string) {
    setQualityChoice(value);
    const hls = hlsRef.current;
    if (hls) hls.currentLevel = value === "auto" ? -1 : Number(value);
  }

  return <div className="live-player" data-testid="shared-live-player" data-selected-channel={channel.id} data-source-url={channel.watchUrl} data-player-kind="direct-hls">
    <video ref={videoRef} data-testid="live-video" data-source-url={channel.watchUrl} controls playsInline preload="none" aria-label={`${channel.name} live stream`} poster="/art/brand-icon.svg" />
    {state !== "playing" && <div className={`player-overlay player-overlay-${state}`} aria-live="polite">
      {state === "loading" && <div className="player-overlay-message"><span className="player-spinner" /><span>Loading {channel.name}…</span></div>}
      {state === "blocked" && <div className="player-overlay-message"><span>{channel.name}</span><button className="player-overlay-button" data-tv-focus="true" data-tv-id="player-play" type="button" onClick={() => void playFromGesture()}>▶ Play</button></div>}
      {state === "failed" && <div className="player-overlay-message"><span>{channel.browserOk === false ? "This feed is not marked browser-ready and may need unsupported headers or CORS" : channel.requiresInsecureHttp && window.location.protocol === "https:" ? "This HTTP stream may be blocked on the secure AnyTV site" : "Stream unavailable right now"}</span><div><button className="player-overlay-button" data-tv-focus="true" data-tv-id="player-retry" type="button" onClick={() => setAttempt((value) => value + 1)}>Retry</button><span className="player-switch-hint">Choose another channel below</span></div></div>}
    </div>}
    <div className="live-player-caption"><span><i /> Direct HLS</span><div className="live-player-caption-tools">
      {qualityLevels.length > 0 ? <label className="live-quality-select">Quality<select aria-label={`${channel.name} playback quality`} value={qualityChoice} onChange={(event) => changeQuality(event.target.value)}><option value="auto">Auto</option>{qualityLevels.map((level) => <option key={level.height} value={level.index}>{level.height}p</option>)}</select></label> : <span className="live-quality-note">Quality: Auto</span>}
      <span>{channel.name} · {channel.language}</span>
    </div></div>
  </div>;
}
