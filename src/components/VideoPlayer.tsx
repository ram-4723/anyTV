import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";

type Source = "mp4" | "hls";
type HlsLevel = { height?: number; bitrate?: number };

function safe720Cap(levels: HlsLevel[]): number | null {
  const heights = levels.map((level) => level.height ?? 0);
  if (!heights.length || heights.some((height) => height <= 0)) return null;
  if (heights.some((height, index) => index > 0 && height < heights[index - 1])) return null;
  const eligible = heights.map((height, index) => height <= 720 ? index : -1).filter((index) => index >= 0);
  return eligible.length ? Math.max(...eligible) : null;
}

type VideoPlayerProps = { source: Source; hlsUrl?: string };

export function VideoPlayer({ source, hlsUrl }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [quality, setQuality] = useState("720p demo");
  const [qualityChoice, setQualityChoice] = useState("Auto (up to 720p)");
  const [actualQuality, setActualQuality] = useState("");
  const [levels, setLevels] = useState<HlsLevel[]>([]);
  const [cap, setCap] = useState<number | null>(null);
  const [status, setStatus] = useState("Ready to play");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let hls: Hls | null = null;
    setError("");
    setLevels([]);
    setCap(null);
    setActualQuality("");
    setStatus(source === "mp4" ? "Offline demo" : hlsUrl ? "Connecting to direct HLS feed…" : "Loading adaptive playlist…");
    setQuality(source === "mp4" ? "720p fixed" : hlsUrl ? "Auto (provider controlled)" : "Adaptive demo");

    if (source === "mp4") {
      video.src = "/demo/offline-720p.mp4";
      setQuality("720p fixed");
    } else {
      void (async () => {
        try {
          const { default: HlsConstructor } = await import("hls.js");
          if (cancelled) return;
          if (HlsConstructor.isSupported()) {
            hls = new HlsConstructor({ startLevel: -1, capLevelToPlayerSize: false });
            hlsRef.current = hls;
            hls.loadSource(hlsUrl || "/demo/hls/master.m3u8");
            hls.attachMedia(video);
            hls.on(HlsConstructor.Events.MANIFEST_PARSED, () => {
              if (cancelled || !hls) return;
              const available = hls.levels.map((level) => ({ height: level.height, bitrate: level.bitrate }));
              const safeCap = hlsUrl ? null : safe720Cap(available);
              setLevels(available);
              setCap(safeCap);
              if (safeCap !== null) hls.autoLevelCapping = safeCap;
              hls.currentLevel = -1;
              const autoLabel = safeCap === null ? "Auto (source managed)" : "Auto (up to 720p)";
              setQuality(autoLabel);
              setQualityChoice(autoLabel);
              setStatus("Ready to play");
            });
            hls.on(HlsConstructor.Events.LEVEL_SWITCHED, (_event, data) => {
              if (cancelled || !hls) return;
              const height = hls.levels[data.level]?.height;
              if (height) {
                setActualQuality(`${height}p`);
                setStatus(`Playing · ${height}p`);
              }
            });
            hls.on(HlsConstructor.Events.ERROR, (_event, data) => {
              if (cancelled || !data.fatal) return;
              setStatus("Playback unavailable");
              setError(hlsUrl ? "The direct feed could not play here. Try the playlist link below." : "The local HLS sample could not load in this browser.");
            });
          } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = hlsUrl || "/demo/hls/master.m3u8";
            setQuality("Provider auto");
            setStatus(hlsUrl ? "Direct HLS · provider controlled" : "Native HLS · provider controlled");
          } else {
            setError(hlsUrl ? "This browser cannot play HLS. Try the direct playlist link below." : "HLS is not supported here. Choose the Offline 720p sample instead.");
            setStatus("Unsupported browser");
          }
        } catch {
          if (!cancelled) {
            setError(hlsUrl ? "The direct feed could not be loaded. Try the playlist link below." : "The adaptive player could not be loaded. Try the offline MP4 sample.");
            setStatus("Playback unavailable");
          }
        }
      })();
    }

    return () => {
      cancelled = true;
      if (hls) hls.destroy();
      hlsRef.current = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [source, hlsUrl, retry]);

  function selectQuality(value: string) {
    const hls = hlsRef.current;
    if (value === "Auto (up to 720p)" || value === "Auto (source managed)") {
      if (hls) {
        hls.autoLevelCapping = cap ?? -1;
        hls.currentLevel = -1;
      }
      setQuality(value);
      setQualityChoice(value);
    } else if (value.startsWith("level:")) {
      const levelIndex = Number(value.slice("level:".length));
      const selected = levels[levelIndex];
      if (hls && selected?.height) {
        hls.currentLevel = levelIndex;
        setQuality(`${selected.height}p`);
        setQualityChoice(value);
      }
    }
  }

  return (
    <div className="video-wrap">
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        poster="/art/demo-poster.svg"
        onLoadedMetadata={(event) => {
          const height = event.currentTarget.videoHeight;
          if (height) {
            setActualQuality(`${height}p`);
            if (source === "mp4") setStatus(`Offline demo · ${height}p`);
          }
        }}
        onPlaying={() => setStatus(actualQuality ? `Playing · ${actualQuality}` : "Playing")}
        onWaiting={() => setStatus("Buffering…")}
        onError={() => {
          setStatus("Playback unavailable");
          setError(hlsUrl ? "The feed is unavailable in this browser or network. Try the direct playlist link below." : "This browser could not play the selected local sample.");
        }}
        aria-label={source === "mp4" ? "Offline 720p playback sample" : "Adaptive HLS playback sample"}
      />
      <div className="video-toolbar">
        <span className="quality-label">Mode · {quality}</span>
        <span className="playback-status" role="status">{status}</span>
        {source === "hls" && levels.length > 0 && cap !== null && (
          <label className="quality-select">Quality
            <select value={qualityChoice} onChange={(event) => selectQuality(event.target.value)}>
              <option value="Auto (up to 720p)">Auto (up to 720p)</option>
              {levels.map((level, index) => level.height && level.height <= 720 ? (
                <option key={`${level.height}-${index}`} value={`level:${index}`}>
                  {level.height}p
                </option>
              ) : null)}
            </select>
          </label>
        )}
        {source === "hls" && levels.length > 0 && cap === null && <span className="quality-note">Auto · source controls quality</span>}
      </div>
      {error && <div className="player-error" role="status">{error}<button type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></div>}
    </div>
  );
}
