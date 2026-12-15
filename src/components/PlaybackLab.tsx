import { useState } from "react";
import { VideoPlayer } from "./VideoPlayer";

export function PlaybackLab() {
  const [source, setSource] = useState<"mp4" | "hls">("mp4");
  return (
    <div className="playback-lab">
      <div className="lab-switch" aria-label="Choose demo source">
        <button className={source === "mp4" ? "selected" : ""} onClick={() => setSource("mp4")} type="button">Offline 720p</button>
        <button className={source === "hls" ? "selected" : ""} onClick={() => setSource("hls")} type="button">Adaptive HLS</button>
      </div>
      <VideoPlayer source={source} />
      <p className="player-caption">Synthetic local sample · no TV broadcast · plays without an internet stream</p>
    </div>
  );
}
