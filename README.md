# AnyTV

A local TV-guide style React app for official channel pages, public videos and replays, with an offline playback lab.

## Run on Windows

Use Node.js 22.12 or newer. From this `app` folder, run:

```powershell
npm install
npm run dev
```

Open the localhost URL Vite prints. To create a production build locally, run:

```powershell
npm run build
```

Vite binds to `localhost`; it does not expose the development server to your network by default.

## What is included

- Responsive channel guide with category, language, search, free-online and favorites filters.
- Versioned, guarded localStorage for favorites and the last selected channel. No account or personal information is collected.
- Official source links for live candidates and providers that do not have a verified embeddable video.
- Local Playback Lab with a fixed 720p MP4 and adaptive 360p/480p/720p HLS sample. The sample is synthetic and is not a TV broadcast.
- A safe quality menu for known HLS levels. It uses an enforced 720p cap only when the manifest levels have known, ascending heights; otherwise it leaves quality to the source/browser.

## Source and playback limits

Channel links point to the broadcaster or rights-holder. A **Live candidate** label means the official source may offer live programming; it does not promise that a broadcast is active now. Public YouTube uploads are on-demand unless an individual live stream is verified. The catalogue currently has no verified embed IDs, so it opens those providers directly. Region, account, ad, embedding and scheduling rules are controlled by the provider.

AnyTV does not host or relay broadcaster streams. The app contains only the synthetic offline player sample from the kit. The supplied Lucide license notice is in `public/licenses/`.

## Verification status

This first project pass has not yet been run or tested in a browser. Official provider playback, YouTube embeds, mobile layout on physical devices and the build command still need local verification. No test suite is included in this pass.
