import test from "node:test";
import assert from "node:assert/strict";
import {
  filterGuideChannels,
  guideCategory,
  normalizeSavedChannelIds,
  recordRecentChannelId,
  toggleSavedChannelId,
} from "../src/guide-logic.mjs";

const sample = [
  { id: "ta-news", name: "தமிழ் செய்திகள்", language: "Tamil", category: "News" },
  { id: "ta-comedy", name: "Comedy Tamil", language: "Tamil", category: "Comedy" },
  { id: "hi-news", name: "Hindi News", language: "Hindi", category: "News" },
  { id: "en-kids", name: "Kids English", language: "English", category: "Cartoons" },
  { id: "multi-docs", name: "World Documentary", language: "Multiple", category: "Documentaries" },
];

test("guide category aliases group records without changing source categories", () => {
  assert.equal(guideCategory("Comedy"), "Entertainment");
  assert.equal(guideCategory("Cartoons"), "Kids");
  assert.equal(guideCategory("Documentaries"), "Infotainment");
  assert.equal(sample[1].category, "Comedy");
});

test("language, category and Unicode search filters intersect and preserve source order", () => {
  assert.deepEqual(filterGuideChannels(sample, { language: "Tamil", category: "News" }).map(({ id }) => id), ["ta-news"]);
  assert.deepEqual(filterGuideChannels(sample, { category: "Entertainment" }).map(({ id }) => id), ["ta-comedy"]);
  assert.deepEqual(filterGuideChannels(sample, { search: "தமிழ்" }).map(({ id }) => id), ["ta-news"]);
  assert.deepEqual(filterGuideChannels(sample, { search: "NEWS" }).map(({ id }) => id), ["ta-news", "hi-news"]);
});

test("saved channel IDs migrate aliases, discard unknowns and deduplicate", () => {
  const ids = normalizeSavedChannelIds(["old-ta", "ta-news", "missing", 4], new Set(sample.map(({ id }) => id)), { "old-ta": "ta-news" });
  assert.deepEqual(ids, ["ta-news"]);
  assert.deepEqual(normalizeSavedChannelIds("invalid", new Set()), []);
});

test("favorite toggles are independent and recent history is newest-first with a limit", () => {
  assert.deepEqual(toggleSavedChannelId(["ta-news"], "ta-comedy"), ["ta-news", "ta-comedy"]);
  assert.deepEqual(toggleSavedChannelId(["ta-news", "ta-comedy"], "ta-news"), ["ta-comedy"]);
  const recent = recordRecentChannelId(Array.from({ length: 12 }, (_, index) => `id-${index}`), "id-11", 12);
  assert.equal(recent.length, 12);
  assert.equal(recent[0], "id-11");
  assert.equal(new Set(recent).size, 12);
});

test("mobile picker supports close, focus restoration and distinct play/favorite actions", async () => {
  const { readFile } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const { dirname, resolve } = await import("node:path");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const app = await readFile(resolve(root, "src/App.tsx"), "utf8");
  assert.match(app, /setPickerOpen\(false\)[\s\S]{0,110}pickerTriggerRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(app, /onSelect=\{\(\) => selectChannel\(channel\.id\)\}/);
  assert.match(app, /onToggleFavorite=\{\(\) => toggleFavorite\(channel\.id\)\}/);
  assert.match(app, /onPlaybackStart=\{recordPlaybackStart\}/);
});
