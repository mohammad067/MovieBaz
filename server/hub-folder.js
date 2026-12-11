// The hub serves HTML even for missing folders. Verify a child video link
// before offering the publisher's folder as an external destination.
export async function findHubMovieFolder({ title, originalTitle, year }, request = fetch) {
  if (!/^\d{4}$/.test(year)) return null;
  const names = [title, originalTitle]
    .filter(name => typeof name === "string" && name.length <= 180)
    .map(name => name.trim().replace(/[^\p{L}\p{N}'&]+/gu, ".").replace(/^\.+|\.+$/g, ""))
    .filter(Boolean);
  for (const name of new Set(names)) {
    const url = new URL("/s7/movie/" + encodeURIComponent(name + "." + year), "https://hub.hxdl.ir");
    const response = await request(url, { signal: AbortSignal.timeout(3500), redirect: "error" });
    if (response.status === 404) continue;
    if (!response.ok) throw new Error("Hub folder lookup unavailable");
    const page = await response.text();
    for (const [, href] of page.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
      if (!href.startsWith(url.pathname + "/")) continue;
      const file = href.slice(url.pathname.length + 1);
      if (!file.includes("/") && /\.(mkv|mp4|webm|m3u8)$/i.test(file) &&
          !/(^|[._ -])(trailer|teaser|sample)([._ -]|$)/i.test(file)) return url.href;
    }
  }
  return null;
}
