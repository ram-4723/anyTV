const categoryAliases = {
  Comedy: "Entertainment",
  Cartoons: "Kids",
  Documentaries: "Infotainment",
  Travel: "Infotainment",
};

export function guideCategory(category) {
  return categoryAliases[category] || (category === "News" || category === "Movies" || category === "Sports" || category === "Music" || category === "Infotainment" ? category : "Other");
}

export function normalizeGuideSearch(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase().trim();
}

export function resolveChannelId(id, aliases = {}) {
  return aliases[id] || id;
}

export function normalizeSavedChannelIds(value, knownIds, aliases = {}, limit = Number.POSITIVE_INFINITY) {
  if (!Array.isArray(value)) return [];
  const known = knownIds instanceof Set ? knownIds : new Set(knownIds);
  const ids = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = resolveChannelId(item, aliases);
    if (known.has(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= limit) break;
  }
  return ids;
}

export function toggleSavedChannelId(ids, id) {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function recordRecentChannelId(ids, id, limit = 12) {
  return [id, ...ids.filter((item) => item !== id)].slice(0, limit);
}

export function filterGuideChannels(channels, { search = "", category = "All", language = "All" } = {}) {
  const query = normalizeGuideSearch(search);
  return channels.filter((channel) => {
    const terms = normalizeGuideSearch(`${channel.name} ${channel.language} ${channel.category} ${guideCategory(channel.category)} ${channel.id}`);
    return (!query || terms.includes(query)) &&
      (category === "All" || guideCategory(channel.category) === category) &&
      (language === "All" || channel.language === language);
  });
}
