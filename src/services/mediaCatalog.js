export function featureSources(item) {
  return (item?.sources || []).filter(source => !/(^|[._ -])(trailer|teaser|sample)([._ -]|$)/i.test(source.fileName));
}

export async function getMediaMatch({ type, title, originalTitle, year, season, episode, episodeCount, signal }) {
  if (!title) return null;

  const params = new URLSearchParams({ type, title });
  if (originalTitle && originalTitle !== title) params.set("originalTitle", originalTitle);
  if (year) params.set("year", String(year));

  if (type === "tv" && season != null && episode != null) {
    params.set("season", String(season));
    params.set("episode", String(episode));
    if (episodeCount) params.set("episodeCount", String(episodeCount));
  }

  const response = await fetch(`/api/catalog/match?${params}`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Failed to load playable media");
  return response.json();
}
