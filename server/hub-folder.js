export async function findHubMovieSources({ title, originalTitle, year }, request = fetch) {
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
    const sources = [];
    const subtitles = [];
    const seen = new Set();
    for (const [, href] of page.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
      if (!href.startsWith(url.pathname + "/")) continue;
      const child = new URL(href, url);
      if (child.origin !== url.origin || !child.pathname.startsWith(url.pathname + "/")) continue;
      const fileName = decodeURIComponent(child.pathname.slice(url.pathname.length + 1));
      if (/[\\/]/.test(fileName) || seen.has(child.href) || /(^|[._ -])(trailer|teaser|sample)([._ -]|$)/i.test(fileName)) continue;
      seen.add(child.href);
      const container = fileName.split(".").pop().toLowerCase();
      if (container === "vtt") {
        subtitles.push({ fileName, url: child.href, format: "vtt", language: /[._-]fa[._-]/i.test(fileName) ? "fa" : "und" });
      } else if (["mkv", "mp4", "webm", "m3u8"].includes(container)) {
        const quality = fileName.match(/\b(\d{3,4}p)\b/i)?.[1] ?? (/\bCAM\b/i.test(fileName) ? "CAM" : "original");
        sources.push({ fileName, quality, container, url: child.href });
      }
    }
    if (sources.length) return { sources, subtitles };
  }
  return null;
}
