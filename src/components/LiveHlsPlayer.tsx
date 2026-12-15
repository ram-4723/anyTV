import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import type { Channel } from "../types";

type Props = { channel: Channel };
type PlayerState = "loading" | "playing" | "blocked" | "failed";

export function LiveHlsPlayer({ channel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [state, setState] = useState<PlayerState>("loading");
  const [attempt, setAttempt] = useState(0);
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
    setState("loading");
    video.pause();
    video.removeAttribute("src");
    video.load();

    const startPlayback = () => {
      if (!active) return;
      void video.play().then(() => { if (active) setState("playing"); }).catch((error: unknown) => { if (active) setState(isAutoplayBlocked(error) ? "blocked" : "failed"); });
    };
    const onCanPlay = () => { if (active && video.paused) startPlayback(); };
    const onPlaying = () => { if (active) setState("playing"); };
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
        hls.on(HlsModule.Events.MANIFEST_PARSED, startPlayback);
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
    try { await video.play(); setState("playing"); }
    catch (error) { setState(isAutoplayBlocked(error) ? "blocked" : "failed"); }
  }

  return <div className="live-player" data-testid="shared-live-player" data-selected-channel={channel.id} data-source-url={channel.watchUrl} data-player-kind="direct-hls">
    <video ref={videoRef} data-testid="live-video" data-source-url={channel.watchUrl} controls playsInline preload="none" aria-label={`${channel.name} live stream`} poster="/art/brand-gold.png" />
    {state !== "playing" && <div className={`player-overlay player-overlay-${state}`} aria-live="polite">
      {state === "loading" && <div className="player-overlay-message"><span className="player-spinner" /><span>Loading {channel.name}…</span></div>}
      {state === "blocked" && <div className="player-overlay-message"><span>{channel.name}</span><button className="player-overlay-button" data-tv-focus="true" data-tv-id="player-play" type="button" onClick={() => void playFromGesture()}>▶ Play</button></div>}
      {state === "failed" && <div className="player-overlay-message"><span>Stream unavailable right now</span><div><button className="player-overlay-button" data-tv-focus="true" data-tv-id="player-retry" type="button" onClick={() => setAttempt((value) => value + 1)}>Retry</button><span className="player-switch-hint">Choose another channel below</span></div></div>}
    </div>}
    <div className="live-player-caption"><span><i /> Direct HLS</span><span>{channel.name} · {channel.language}</span></div>
  </div>;
}
