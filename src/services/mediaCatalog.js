export async function getMediaMatch({ type, title, year, signal }) {
  if (!title) return null;

  const params = new URLSearchParams({ type, title });
  if (year) params.set("year", String(year));

  const response = await fetch(`/api/catalog/match?${params}`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Failed to load playable media");
  return response.json();
}
