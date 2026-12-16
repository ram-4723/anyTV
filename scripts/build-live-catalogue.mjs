import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const directPath = path.join(root, "src/data/sources/anytv-direct-channels.json");
const expansionPath = path.join(root, "src/data/sources/anytv-expansion.json");
const tamilFirstPath = path.join(root, "src/data/sources/anytv-wide-new-channels.json");
const animePath = path.join(root, "src/data/sources/anytv-anime-tamil-movies-football.json");
const patchTvPath = path.join(root, "src/data/sources/anytv-patchtv-top-45.json");
const exclusionsPath = path.join(root, "src/data/live-channel-exclusions.json");
const outputPath = path.join(root, "src/data/live-channels.json");
const aliasPath = path.join(root, "src/data/live-channel-aliases.json");

async function readSource(filePath, label, expectedCount) {
  try {
    await access(filePath);
  } catch {
    throw new Error(`Required ${label} is missing: ${filePath}`);
  }
  const value = JSON.parse(await readFile(filePath, "utf8"));
  if (value.schemaVersion !== 1 || !Array.isArray(value.sources)) {
    throw new Error(`${label} must have schemaVersion 1 and a sources array.`);
  }
  if (value.sources.length !== expectedCount) {
    throw new Error(`${label} expected ${expectedCount} entries; found ${value.sources.length}.`);
  }
  return value.sources;
}

function normalizedName(name) {
  return name.normalize("NFKD").toLocaleLowerCase("en").replace(/[^a-z0-9]/g, "");
}

function mappedCategory(value) {
  const category = value.toLocaleLowerCase("en");
  if (category.includes("news")) return "News";
  if (category.includes("music")) return "Music";
  if (category.includes("comedy")) return "Comedy";
  if (category.includes("document")) return "Documentaries";
  if (category.includes("travel")) return "Travel";
  if (["cartoon", "kid", "anime", "animation"].some((word) => category.includes(word))) return "Cartoons";
  if (["sport", "football", "motor"].some((word) => category.includes(word))) return "Sports";
  if (["movie", "film"].some((word) => category.includes(word))) return "Movies";
  return "Infotainment";
}

function stableId(value) {
  return value.normalize("NFKD").toLocaleLowerCase("en").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function mappedLanguage(value) {
  return ["Tamil", "Hindi", "English"].includes(value) ? value : "Multiple";
}

async function artworkFor(source, category) {
  const basename = typeof source.art === "string" ? path.basename(source.art) : "";
  if (basename && basename.endsWith(".svg")) {
    const candidate = path.join(root, "public/art/channels", basename);
    try {
      await access(candidate);
      return { art: `/art/channels/${basename}`, badgeArt: `/art/channels/${basename}` };
    } catch {
      // Expansion sources have no artwork. Use the app's original category tile.
    }
  }
  const categoryArt = {
    News: "/art/news.svg",
    Music: "/art/science.svg",
    Comedy: "/art/science.svg",
    Cartoons: "/art/kids.svg",
    Sports: "/art/sports.svg",
    Movies: "/art/movies.svg",
    Documentaries: "/art/science.svg",
    Travel: "/art/science.svg",
    Infotainment: "/art/science.svg",
  }[category];
  return { art: categoryArt, badgeArt: null };
}

function validateEntry(source, origin) {
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new Error(`${origin}: expected a channel object.`);
  if (!source || source.kind !== "direct-hls") throw new Error(`${origin}: non-direct source encountered.`);
  if (typeof source.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(source.id)) throw new Error(`${origin}: invalid channel id.`);
  if (typeof source.name !== "string" || !source.name.trim()) throw new Error(`${origin}/${source.id}: missing channel name.`);
  if (typeof source.language !== "string" || !source.language.trim()) throw new Error(`${origin}/${source.id}: missing language.`);
  if (typeof source.category !== "string" || !source.category.trim()) throw new Error(`${origin}/${source.id}: missing category.`);
  for (const field of ["art", "technicalStatus", "test", "testOrigin", "browserPlayback", "playbackOnUserDevice", "publicReusePermission", "publicEmbeddingPermission", "notes", "note", "status"]) {
    if (source[field] !== undefined && source[field] !== null && typeof source[field] !== "string") {
      throw new Error(`${origin}/${source.id}: ${field} must be a string when present.`);
    }
  }
  if (source.checkedOn != null && (typeof source.checkedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(source.checkedOn))) {
    throw new Error(`${origin}/${source.id}: checkedOn must use YYYY-MM-DD.`);
  }
  const sampledHeight = source.sampledVariantHeight ?? source.sampledHeight;
  if (sampledHeight != null && (!Number.isInteger(sampledHeight) || sampledHeight < 1)) {
    throw new Error(`${origin}/${source.id}: sampled height must be a positive integer when present.`);
  }
  let url;
  try {
    url = new URL(source.url);
  } catch {
    throw new Error(`${origin}/${source.id}: invalid HLS URL.`);
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash || !url.pathname.toLocaleLowerCase("en").endsWith(".m3u8")) {
    throw new Error(`${origin}/${source.id}: expected an HTTPS .m3u8 URL, got ${source.url}.`);
  }
  if (/youtube\.com|youtu\.be/i.test(url.hostname)) throw new Error(`${origin}/${source.id}: YouTube is not accepted in Live TV.`);
  return url.toString();
}

const directSources = await readSource(directPath, "17-channel direct pack", 17);
const expansionSources = await readSource(expansionPath, "29-channel expansion", 29);
const tamilFirstSources = await readSource(tamilFirstPath, "74-channel Tamil-first add-on", 74);
const animeSources = await readSource(animePath, "101-channel Anime/Tamil/Movies/Football pack", 101);

async function readPatchTvCandidates() {
  try {
    await access(patchTvPath);
  } catch {
    throw new Error(`Required 45-entry PatchTV source is missing: ${patchTvPath}`);
  }
  const value = JSON.parse(await readFile(patchTvPath, "utf8"));
  if (value.schemaVersion !== 1 || value.totalRanked !== 45 || !Array.isArray(value.channels) || value.channels.length !== 45) {
    throw new Error("PatchTV source must have schemaVersion 1 and 45 ranked channel records.");
  }
  const candidates = [];
  for (const item of value.channels) {
    if (!item || typeof item.name !== "string" || !item.name.trim() || typeof item.language !== "string" || typeof item.category !== "string" || typeof item.status !== "string") {
      throw new Error("PatchTV source contains a record with missing name, language, category, or status.");
    }
    if (item.hlsUrl == null || item.hlsUrl === "") continue;
    const source = {
      id: stableId(`${item.language}-${item.name}`),
      name: item.name,
      language: item.language,
      category: item.category,
      kind: "direct-hls",
      url: item.hlsUrl,
      status: item.status,
      note: item.note,
      sampledHeight: item.sampledHeight,
      browserPlaybackInIndia: item.browserPlaybackInIndia,
      publicEmbeddingPermission: item.publicEmbeddingPermission,
    };
    validateEntry(source, "patchtv-ranked-45");
    if (item.status === "TEST CANDIDATE") candidates.push(source);
  }
  if (candidates.length !== 26) throw new Error(`Expected 26 eligible PatchTV direct-HLS candidates; found ${candidates.length}.`);
  return candidates;
}

const patchTvSources = await readPatchTvCandidates();
const exclusions = JSON.parse(await readFile(exclusionsPath, "utf8"));
if (exclusions.schemaVersion !== 1 || !Array.isArray(exclusions.excludedIds) || exclusions.excludedIds.some((id) => typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) {
  throw new Error("Live channel exclusions must have schemaVersion 1 and a list of valid channel IDs.");
}
const excludedIds = new Set(exclusions.excludedIds);
if (excludedIds.size !== exclusions.excludedIds.length) throw new Error("Live channel exclusions contain duplicate IDs.");
const seenIds = new Map();
const seenUrls = new Map();
const seenNames = new Map();
const records = [];

const sourceEntries = [
  ...directSources.map((item) => ["direct-17", item]),
  ...expansionSources.map((item) => ["expansion-29", item]),
  ...tamilFirstSources.map((item) => ["tamil-first-74", item]),
  ...animeSources.map((item) => ["anime-tamil-movies-football-101", item]),
  ...patchTvSources.map((item) => ["patchtv-26", item]),
];
const sourceIds = new Set(sourceEntries.map(([, source]) => source.id));
for (const id of excludedIds) {
  if (!sourceIds.has(id)) throw new Error(`Excluded channel ${id} is not present in any source pack.`);
}

for (const [origin, source] of sourceEntries) {
  if (excludedIds.has(source.id)) continue;
  const url = validateEntry(source, origin);
  const nameKey = normalizedName(source.name);
  const existing = seenIds.get(source.id) || seenUrls.get(url) || seenNames.get(nameKey);
  if (existing) {
    if (existing.watchUrl !== url || existing.id !== source.id) {
      throw new Error(`Conflicting duplicate between ${existing.name} (${existing.watchUrl}) and ${source.name} (${url}).`);
    }
    continue;
  }

  const category = mappedCategory(source.category);
  const art = await artworkFor(source, category);
  const sampledHeight = source.sampledVariantHeight ?? source.sampledHeight;
  const testedVariant = Number.isInteger(sampledHeight) ? sampledHeight : null;
  const testDetail = source.test || source.technicalStatus || source.status || "No playback test is recorded in the source file.";
  const qualityNote = testedVariant ? ` Sampled variant ${testedVariant}p is not a maximum-quality guarantee.` : "";
  const record = {
    id: source.id,
    name: source.name.trim(),
    category,
    language: mappedLanguage(source.language),
    type: "direct-hls",
    directHls: true,
    kind: "direct-hls",
    watchUrl: url,
    ...art,
    note: `Direct HLS source. Browser playback and regional availability are not verified. ${testDetail}${qualityNote}`,
    sampledVariantHeight: testedVariant,
    sourcePack: origin,
    checkedOn: source.checkedOn || source.testedOn || null,
    technicalStatus: testDetail,
    publicReusePermission: source.publicReusePermission || source.publicEmbeddingPermission || "not-verified",
    playbackOnUserDevice: source.userPlayback || source.playbackOnUserDevice || source.browserPlayback || source.browserPlaybackInIndia || "not-tested",
  };
  records.push(record);
  seenIds.set(record.id, record);
  seenUrls.set(record.watchUrl, record);
  seenNames.set(nameKey, record);
}

const expectedRecordCount = 247 - excludedIds.size;
if (records.length !== expectedRecordCount) throw new Error(`Expected ${expectedRecordCount} unique direct HLS records after exclusions and deduplication; found ${records.length}.`);

const aliases = {};
const legacyPath = path.join(root, "src/data/channels.json");
try {
  const legacy = JSON.parse(await readFile(legacyPath, "utf8"));
  const byName = new Map(records.map((channel) => [normalizedName(channel.name), channel.id]));
  for (const old of legacy) {
    const canonical = byName.get(normalizedName(old.name));
    if (canonical && canonical !== old.id) aliases[old.id] = canonical;
  }
} catch {
  // The source packs remain authoritative; legacy data is optional for migration only.
}

await writeFile(outputPath, `${JSON.stringify(records, null, 2)}\n`, "utf8");
await writeFile(aliasPath, `${JSON.stringify(aliases, null, 2)}\n`, "utf8");
console.log(`Built ${records.length} unique Live TV channels from five source packs (${excludedIds.size} excluded); wrote ${Object.keys(aliases).length} favorite/selection aliases.`);
