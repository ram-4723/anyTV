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

test("requested channels are excluded from Live TV", () => {
  const excluded = new Set(exclusions.excludedIds);
  assert.equal(exclusions.schemaVersion, 1);
  assert.equal(excluded.size, 27);
  for (const id of excluded) assert.ok(!channels.some((channel) => channel.id === id), `${id} should be excluded`);
});

test("the runtime catalogue contains 220 unique direct HLS records from all packs", () => {
  assert.equal(channels.length, 220);
  assert.equal(channels.filter((channel) => channel.sourcePack === "direct-17").length, 17);
  assert.equal(channels.filter((channel) => channel.sourcePack === "expansion-29").length, 28);
  assert.equal(channels.filter((channel) => channel.sourcePack === "tamil-first-74").length, 67);
  assert.equal(channels.filter((channel) => channel.sourcePack === "anime-tamil-movies-football-101").length, 82);
  assert.equal(new Set(channels.map((channel) => channel.id)).size, 220);
  assert.equal(new Set(channels.map((channel) => channel.watchUrl)).size, 220);
  for (const channel of channels) {
    assert.equal(channel.type, "direct-hls");
    assert.equal(channel.directHls, true);
    assert.equal(channel.kind, "direct-hls");
    assert.equal(new URL(channel.watchUrl).protocol, "https:");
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
  }
  assert.match(player, /canPlayType\("application\/vnd\.apple\.mpegurl"\)/);
  assert.match(player, /HlsModule\.isSupported\(\)/);
  assert.match(player, /data-source-url=\{channel\.watchUrl\}/);
  assert.match(player, /video\.pause\(\)/);
  assert.match(player, /destroyHls\(\)/);
  assert.match(player, />Retry<\/button>/);
  assert.doesNotMatch(player, /<iframe|window\.open|target="_blank"/);
});
