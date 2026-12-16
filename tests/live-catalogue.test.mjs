import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = (name) => readFile(path.join(root, name), "utf8").then(JSON.parse);
const source17 = await json("src/data/sources/anytv-direct-channels.json");
const source29 = await json("src/data/sources/anytv-expansion.json");
const source74 = await json("src/data/sources/anytv-wide-new-channels.json");
const source101 = await json("src/data/sources/anytv-anime-tamil-movies-football.json");
const patchTv45 = await json("src/data/sources/anytv-patchtv-top-45.json");
const userAdditions = await json("src/data/sources/anytv-user-additions.json");
const channelPack = await json("src/data/sources/anytv-channel-pack.json");
const exclusions = await json("src/data/live-channel-exclusions.json");
const channels = await json("src/data/live-channels.json");
const aliases = await json("src/data/live-channel-aliases.json");

test("all five source packs are present and contain the declared direct-HLS records", () => {
  assert.equal(source17.schemaVersion, 1);
  assert.equal(source29.schemaVersion, 1);
  assert.equal(source74.schemaVersion, 1);
  assert.equal(source101.schemaVersion, 1);
  assert.equal(source17.sources.length, 17);
  assert.equal(source29.sources.length, 29);
  assert.equal(source74.sources.length, 74);
  assert.equal(source101.sources.length, 101);
  for (const entry of [...source17.sources, ...source29.sources, ...source74.sources, ...source101.sources]) {
    assert.equal(entry.kind, "direct-hls");
    assert.ok(entry.id && entry.name && entry.language && entry.category);
    const url = new URL(entry.url);
    assert.equal(url.protocol, "https:");
    assert.match(url.pathname.toLowerCase(), /\.m3u8$/);
    assert.doesNotMatch(url.hostname, /youtube\.com|youtu\.be/i);
  }
});

test("PatchTV ranked records only contribute eligible direct-HLS candidates", () => {
  assert.equal(patchTv45.schemaVersion, 1);
  assert.equal(patchTv45.totalRanked, 45);
  assert.equal(patchTv45.channels.length, 45);
  assert.equal(patchTv45.channels.filter((channel) => channel.hlsUrl).length, 28);
  assert.equal(patchTv45.channels.filter((channel) => channel.status === "TEST CANDIDATE" && channel.hlsUrl).length, 26);
  assert.equal(channels.filter((channel) => channel.sourcePack === "patchtv-26").length, 26);
  assert.ok(channels.every((channel) => !channel.technicalStatus.startsWith("REGION FLAG")));
});

test("user-provided Sports Channel HLS addition is present with playback identity caveat", () => {
  assert.equal(userAdditions.schemaVersion, 1);
  assert.equal(userAdditions.sources.length, 1);
  const sportsSource = userAdditions.sources.find((source) => source.id === "sports-channel");
  assert.equal(sportsSource.name, "Sports Channel");
  assert.equal(sportsSource.kind, "direct-hls");
  assert.equal(new URL(sportsSource.url).protocol, "https:");
  assert.match(new URL(sportsSource.url).pathname.toLowerCase(), /\.m3u8$/);
  const sportsChannel = channels.find((item) => item.id === sportsSource.id);
  assert.ok(sportsChannel, "Sports Channel should be in the runtime catalogue");
  assert.equal(sportsChannel.sourcePack, "user-additions-1");
  assert.equal(sportsChannel.category, "Sports");
  assert.equal(sportsChannel.playbackOnUserDevice, "played in local preview; identity unverified");
  assert.match(sportsChannel.technicalStatus, /ACI Sport TV/);
});

test("supplied channel ZIP records are validated and imported, including browser-readiness status", () => {
  assert.equal(channelPack.length, 1231);
  assert.equal(channelPack.filter((channel) => channel.browser_ok).length, 1185);
  for (const source of channelPack) {
    assert.equal(typeof source.browser_ok, "boolean");
    const url = new URL(source.url);
    assert.equal(url.protocol, "https:");
    assert.match(url.pathname.toLowerCase(), /\.m3u8$/);
  }
  assert.equal(channels.filter((channel) => channel.sourcePack === "anytv-channel-pack-1231").length, 1157);
  assert.ok(channels.some((channel) => channel.name === "EET TV (CA)" && channel.browserOk === true));
  assert.ok(channels.some((channel) => channel.name === "Malai Murasu TV (IN)" && channel.browserOk === false));
});

test("requested channels are excluded from Live TV", () => {
  const excluded = new Set(exclusions.excludedIds);
  assert.equal(exclusions.schemaVersion, 1);
  assert.equal(excluded.size, 27);
  for (const id of excluded) assert.ok(!channels.some((channel) => channel.id === id), `${id} should be excluded`);
  assert.equal(exclusions.excludedNames.length, 13);
  const excludedNames = new Set(exclusions.excludedNames.map((name) => name.toLowerCase().replace(/[^a-z0-9]/g, "")));
  for (const channel of channels) assert.ok(!excludedNames.has(channel.name.toLowerCase().replace(/[^a-z0-9]/g, "")), `${channel.name} should be excluded`);
});

test("the runtime catalogue contains 1378 unique direct HLS records after exclusions and URL deduplication", () => {
  assert.equal(channels.length, 1378);
  assert.equal(channels.filter((channel) => channel.sourcePack === "direct-17").length, 17);
  assert.equal(channels.filter((channel) => channel.sourcePack === "expansion-29").length, 28);
  assert.equal(channels.filter((channel) => channel.sourcePack === "tamil-first-74").length, 67);
  assert.equal(channels.filter((channel) => channel.sourcePack === "anime-tamil-movies-football-101").length, 82);
  assert.equal(channels.filter((channel) => channel.sourcePack === "user-additions-1").length, 1);
  assert.equal(channels.filter((channel) => channel.sourcePack === "anytv-channel-pack-1231").length, 1161);
  assert.equal(new Set(channels.map((channel) => channel.id)).size, 1378);
  assert.equal(new Set(channels.map((channel) => channel.watchUrl)).size, 1378);
  assert.equal(new Set(channels.map((channel) => channel.name.toLowerCase().replace(/[^a-z0-9]/g, ""))).size, 1378);
  for (const channel of channels) {
    assert.equal(channel.type, "direct-hls");
    assert.equal(channel.directHls, true);
    assert.equal(channel.kind, "direct-hls");
    const protocol = new URL(channel.watchUrl).protocol;
    assert.ok(protocol === "https:" || (protocol === "http:" && channel.requiresInsecureHttp === true));
    assert.match(new URL(channel.watchUrl).pathname.toLowerCase(), /\.m3u8$/);
  }
});

test("legacy favorite and selection aliases resolve to canonical records", () => {
  const ids = new Set(channels.map((channel) => channel.id));
  assert.ok(Object.keys(aliases).length >= 1);
  for (const canonicalId of Object.values(aliases)) assert.ok(ids.has(canonicalId), `${canonicalId} is missing`);
});

test("desktop and TV catalogue entries route to the shared in-page player", async () => {
  const app = await readFile(path.join(root, "src/App.tsx"), "utf8");
  const tv = await readFile(path.join(root, "src/components/TVMode.tsx"), "utf8");
  const player = await readFile(path.join(root, "src/components/LiveHlsPlayer.tsx"), "utf8");
  for (const view of [app, tv]) {
    assert.match(view, /LiveHlsPlayer/);
    assert.match(view, /data-route="shared-live-player"/);
    assert.match(view, /data-hls-url=\{channel\.watchUrl\}/);
    assert.doesNotMatch(view, /OfficialSource|PlaybackLab/);
    assert.match(view, /channel\.browserOk === false/);
  }
  assert.match(player, /canPlayType\("application\/vnd\.apple\.mpegurl"\)/);
  assert.match(player, /HlsModule\.isSupported\(\)/);
  assert.match(player, /channel\.browserOk === false/);
  assert.match(player, /data-source-url=\{channel\.watchUrl\}/);
  assert.match(player, /video\.pause\(\)/);
  assert.match(player, /destroyHls\(\)/);
  assert.match(player, />Retry<\/button>/);
  assert.doesNotMatch(player, /<iframe|window\.open|target="_blank"/);
});
