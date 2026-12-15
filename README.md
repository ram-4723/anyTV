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
- TV Mode with a couch-sized home, Watch Now, TV Guide, Favourites, visible exit controls, arrow-key movement, Escape/Back navigation and focus restoration.
- Asia/Kolkata weekly guide with Now/Next, an explicitly labelled frozen Demo clock, empty schedule gaps and next-week rollover.
- Two starter personal schedules: AnyTV Demo Channel and Tamil Family TV. Their programme times are examples, not broadcaster listings.
- Desktop channel editor for personal channels and recurring programmes, with cover choices, catalogue items, overlap checks, midnight validation, edit/delete confirmation and versioned local storage.
- Official source links for live candidates and providers that do not have a verified embeddable video.
- 46 direct HLS entries from the supplied Complete Direct TV packs, with in-browser playback attempts through HLS.js/native HLS where supported.
- Local Playback Lab with a fixed 720p MP4 and adaptive 360p/480p/720p HLS sample. The sample is synthetic and is not a TV broadcast.
- A safe quality menu for known HLS levels. It uses an enforced 720p cap only when the manifest levels have known, ascending heights; otherwise it leaves quality to the source/browser.

## Source and playback limits

Channel links point to the broadcaster or rights-holder. A **Live candidate** label means the official source may offer live programming; it does not promise that a broadcast is active now. Public YouTube uploads are on-demand unless an individual live stream is verified. The catalogue currently has no verified embed IDs, so it opens those providers directly. Region, account, ad, embedding and scheduling rules are controlled by the provider.

AnyTV does not host or relay broadcaster streams. The app contains only the synthetic offline player sample from the kit. The supplied Lucide license notice is in `public/licenses/`.

## Verification status

`npm run build` passes after the TV Mode upgrade. Vite reports that the optional HLS player chunk is larger than 500 kB; this is a bundle-size warning, not a build failure. The upgrade has not been exercised on a real TV, a phone, or an Indian provider network. Official provider availability and playback remain controlled by each source. There is no automated test suite in this project.

## UI motion and direct feeds

The interface uses Motion for TV screen transitions and the hero entrance, GSAP ScrollTrigger for the channel-card reveal, Tailwind CSS v4 utilities alongside the existing component styles, and the browser View Transitions API when supported. Native page scrolling remains in place so keyboard and remote navigation keeps working. Reduced-motion preferences disable these transitions.

The 46 direct HLS URLs came from the supplied `AnyTV-Complete-Direct-TV-Pack.zip` and `AnyTV-Direct-HLS-Expansion.zip`. The packs report technical playlist checks, but device/region playback and reuse permission were not verified. AnyTV requests streams from each browser directly; it does not proxy or host them. Confirm permission before publishing a public copy of the feed list. Use the **Open direct playlist** fallback if the browser cannot play a provider feed.

## 90-second walkthrough

1. Run `npm run dev` and open the localhost address printed by Vite.
2. Choose **TV Mode**. The home screen has Watch Now, TV Guide and Favourites.
3. Open **TV Guide**. It starts with the labelled Demo clock at the sample schedule's preview time. “Now” and “Next” describe your viewing plan; they are not live listings.
4. Play the AnyTV local demo, then use **Back** or Escape to return to the guide. Catalogue items open their official provider page only after you choose them.
5. Exit TV Mode, then use **Create your own TV channel** to add a personal channel and weekly programme. Refreshing the page keeps it in this browser.

## Data and device limits

Schedules and custom channels stay in local browser storage; they do not sync to GitHub, Vercel, or other devices. The Demo clock is a fixed preview and never changes the device clock. Arrow-key handling is implemented for app controls, while Tab and Shift+Tab remain available. Keyboard behavior and focus return have not been checked in a browser automation run or on a television remote. Public provider playback may vary by region, network, account, and provider policy.
