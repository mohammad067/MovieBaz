import { setTimeout as delay } from "node:timers/promises";

export const publisherPath = "/u/494b7b566936";
const archiveOrigin = "https://hub.hxdl.ir";

export async function listHubFolder(path, search = "", request = fetch) {
  const entries = [];
  for (let page = 1; ; page++) {
    const url = new URL("/api/public-path", "https://boxera.cloud");
    url.search = new URLSearchParams({ path: publisherPath + path, page, per_page: 50, search });
    let response;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await request(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
        if (response.status !== 429 && response.status < 500) break;
      } catch (error) {
        if (attempt === 2) throw error;
      }
      if (attempt < 2) await delay(500 * (attempt + 1));
    }
    if (response.status === 404) return [];
    if (!response.ok) throw new Error("Archive listing failed: " + response.status);
    const { data } = await response.json();
    if (data?.type !== "folder" || !data.public_listing_enabled || !data.access?.can_download) return [];
    for (const item of data.contents) {
      if (!item.name || /[\\/]/.test(item.name) || [".", ".."].includes(item.name)) continue;
      const childPath = path + "/" + item.name;
      if (item.public_path !== publisherPath + childPath || (item.type === "file" && item.status !== "ready")) continue;
      entries.push({ name: item.name, type: item.type, path: childPath, url: archiveOrigin + childPath.split("/").map(encodeURIComponent).join("/") });
    }
    if (!data.contents_pagination?.has_more_pages) return entries;
    if (data.contents_pagination.current_page !== page) throw new Error("Unexpected archive pagination");
  }
}

export const bonusFile = /(?:^|[^\p{L}\p{N}])(?:trailers?|triler|teasers?|sample|behind.the.scenes|featurette|music.video)(?=$|[^\p{L}\p{N}])/iu;
export const movieName = /^(.+)[. _(-]((?:19|20)\d{2})(?=$|[^\da-z])/i;
export const episodeTag = /(?:^|[. _-])S(\d{1,2})[. _-]*E(\d{1,3})(?!\d)/i;
export const videoFile = /\.(?:mp4|mkv|webm|m3u8)$/i;
