import type { Channel } from "../types";
import { VideoPlayer } from "./VideoPlayer";

export function OfficialSource({ channel }: { channel: Channel }) {
  const isVideoCandidate = Boolean(channel.candidateWatchUrl);
  const destination = channel.candidateWatchUrl || channel.watchUrl;
  const buttonLabel = channel.directHls ? "Open direct HLS playlist" : isVideoCandidate ? "Open official video" : channel.type === "platform-link" ? "Open platform details" : "Open official source";
  return (
    <div className="official-source-panel">
      <img className="source-art" src={channel.art} alt="" />
      <div className="source-glow" />
      <span className="source-kicker">{channel.directHls ? "DIRECT HLS · PLAYBACK UNVERIFIED" : channel.type === "live-candidate" ? "LIVE CANDIDATE" : channel.type === "replay" ? "OFFICIAL REPLAY" : "OFFICIAL SOURCE"}</span>
      <h3>{channel.name}</h3>
      <p>{channel.note}</p>
      {channel.directHls ? (
        <div className="direct-hls-panel">
          <VideoPlayer source="hls" hlsUrl={channel.watchUrl} />
          <a className="direct-hls-fallback inline-flex items-center gap-2 transition-colors hover:text-cyan-200" href={channel.watchUrl} target="_blank" rel="noopener noreferrer">Open direct playlist in a new tab <span aria-hidden="true">↗</span></a>
          <p className="direct-hls-disclaimer">Playback depends on the provider, browser, region and network. Reuse permission was not verified in the supplied pack.</p>
        </div>
      ) : channel.verifiedEmbedId ? (
        <div className="verified-embed">
          <iframe
            title={`${channel.name} official video`}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(channel.verifiedEmbedId)}?playsinline=1&rel=0`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      ) : (
        <a className="primary-action" href={destination} target="_blank" rel="noopener noreferrer">
          {buttonLabel}<span aria-hidden="true">↗</span>
        </a>
      )}
      <p className="source-footnote">{channel.directHls ? "The playlist is requested directly by your browser. Playback and reuse permission are not guaranteed." : "Playback opens at the provider. Live feeds, regional access, account requirements and embedding vary by source."}</p>
    </div>
  );
}
