# AnyTV

AnyTV is a responsive Live TV catalogue with one shared in-page HLS player and a black-and-gold theme built around the supplied Golden TV Play logo. Channel lists and playback selection use direct HLS URLs from five supplied source packs.

## Run locally

Use Node.js 22.12 or newer. From this `app` folder:

```powershell
npm install
npm run dev
```

Vite prints the local URL. Build and run the catalogue checks with:

```powershell
npm test
npm run build
```

The build regenerates the runtime catalogue from the five source JSON files. It stops with an error if a file is missing, a source schema/count is invalid, an HLS URL is invalid, or the combined unique record count is not 247.

## Live TV

- The same 247 direct HLS channels appear on desktop, Favorites, and TV Mode.
- Selecting a channel replaces the current source in the shared in-page player. The old media and audio are stopped on every switch.
- The player prefers native HLS and lazy-loads HLS.js only when native HLS is unavailable and HLS.js is supported.
- Playback starts automatically when allowed. The player shows **Play** when browser autoplay is blocked and **Retry** when playback fails.
- Search, language and category filters are available. Favorites and the last selected channel stay in local browser storage.
- TV Mode supports keyboard arrow navigation and Escape to return to desktop. My Channels keeps personal viewing schedules separate from Live TV.

Live TV does not use iframes, YouTube, outbound provider links, new tabs or a server-side stream proxy. AnyTV does not host the feeds. Their availability and permission to redistribute the URLs remain controlled by the source providers.

## Source data

The source-of-truth files are copied into `src/data/sources/`:

- `anytv-direct-channels.json` — 17-channel pack
- `anytv-expansion.json` — 29-channel expansion
- `anytv-wide-new-channels.json` — 74-channel Tamil-first add-on
- `anytv-anime-tamil-movies-football.json` — 101 direct-HLS candidates
- `anytv-patchtv-top-45.json` — ranked 45-channel research list; 26 eligible direct-HLS candidates are included. Entries without HLS URLs and region-flagged entries stay out of Live TV.

`npm run build-live-catalogue` regenerates `src/data/live-channels.json` and `src/data/live-channel-aliases.json`. Aliases migrate matching older favorite and selection IDs to the canonical IDs in these packs. The old catalogue is read only by the build-time alias generator; it is not bundled or used for playback.

## Verification

`npm test` validates all five pack counts and record fields, all 247 HTTPS `.m3u8` URLs, unique IDs and URLs, migration aliases, and shared-player routing from desktop and TV views. The two new archives report candidate and manifest/sample checks, not verified end-to-end playback; their 127 included feeds have not been individually playback-tested from this app.

During the initial 46-channel pass, browser verification from `http://localhost:5173/` checked every desktop and TV Mode tile against the shared player's selected ID and source URL. Keyboard arrow focus, Escape back navigation and focus return were also checked. The current local preview renders all 247 channels; the added packs are schema and URL checked, but their feeds have not been individually playback-tested.

Direct playback was verified by observing video time advance from the app origin for DD Tamil, Raj Digital Plus, Good News Today, DW English, Kartoon Channel!, Red Bull TV, and WildEarth. WildEarth first showed an unavailable state, then played after its player was remounted. The other 39 feeds were route-checked but not individually tested for playback. Playback can vary with provider uptime, browser support, regional access and CORS.
