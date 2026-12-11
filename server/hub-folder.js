import { readFile } from "node:fs/promises";
import { bonusFile, episodeTag, listHubFolder, movieName, videoFile } from "./hub-listing.js";
import { normalizeTitle } from "./indexer/catalog-builder.js";

let titleIndex;
export function titleKey(title) {
  return normalizeTitle(title.replaceAll("&", " and ")).replaceAll(" ", "");
}

async function getTitleIndex() {
  if (!titleIndex) {
    titleIndex = JSON.parse(await readFile(new URL("./data/hub-titles.json", import.meta.url), "utf8"));
  }
  return titleIndex;
}

async function locationFiles(location, query, list) {
  const [type, title, year, folder, shared] = location;
  let parent = folder;
  if (type === "tv" && !shared) {
    const children = await list(folder);
    const season = children.find(item => item.type === "folder" &&
      Number(item.name.match(/^(?:S|Season[. _-]*)(\d+)$/i)?.[1]) === query.season);
    if (season) parent = season.path;
    else return children.filter(item => item.type === "file" && matchesEpisode(item.name, query));
  }
  // Shared month folders can contain hundreds of different titles. Ask the public
  // listing for candidates, then verify the full title and year locally.
  const entries = await list(parent, shared ? title.slice(0, 100) : "");
  if (!shared) {
    const versionFolders = entries.filter(item => item.type === "folder" &&
      /(?:^|[. _-])(?:\d{3,4}p|4k|dubbed|subbed|web-dl|bluray)(?:$|[. _-])/i.test(item.name));
    for (const children of await Promise.all(versionFolders.map(folder => list(folder.path)))) {
      entries.push(...children);
    }
  }
  if (type === "tv" && !shared && !year && query.episodeCount &&
      entries.some(item => {
        const tag = item.name.match(episodeTag);
        return tag && +tag[1] === query.season && +tag[2] > query.episodeCount;
      })) return [];
  return entries.filter(item => {
    if (item.type !== "file") return false;
    if (type === "tv") {
      const tag = item.name.match(episodeTag);
      if (!matchesEpisode(item.name, query)) return false;
      const prefix = item.name.slice(0, tag.index);
      return !shared || titleKey(prefix.match(movieName)?.[1] ?? prefix) === titleKey(title);
    }
    if (!shared) return true;
    const dated = item.name.match(movieName);
    return dated && +dated[2] === year && titleKey(dated[1]) === titleKey(title);
  });
}

function matchesEpisode(name, query) {
  const tag = name.match(episodeTag);
  return tag && +tag[1] === query.season && +tag[2] === query.episode;
}

export async function findHubPlayback(query, index, list = listHubFolder) {
  const names = [query.title, query.originalTitle].filter(name => typeof name === "string" && name.trim()).map(titleKey);
  const candidates = (index ?? await getTitleIndex()).filter(([type, title, year]) =>
    type === query.type && names.includes(titleKey(title)) && (!query.year || !year || Number(query.year) === year));
  // Keep newly published titles discoverable between index refreshes.
  if (!candidates.length && (query.type === "tv" || /^\d{4}$/.test(query.year))) {
    const root = query.type === "tv" ? "/s7/series/" : "/s7/movie/";
    const suffix = query.type === "tv" ? "" : "." + query.year;
    const folderNames = [query.title, query.originalTitle]
      .filter(name => typeof name === "string" && name.length <= 180)
      .map(name => name.trim().replace(/[^\p{L}\p{N}'&]+/gu, ".").replace(/^\.+|\.+$/g, ""))
      .filter(Boolean);
    for (const name of new Set(folderNames)) candidates.push([query.type, name, query.year, root + name + suffix, false]);
  }
  if (!query.year && new Set(candidates.map(item => item[2]).filter(Boolean)).size > 1) return null;
  const results = await Promise.allSettled(candidates.map(item => locationFiles(item, query, list)));
  const files = results.flatMap(result => result.status === "fulfilled" ? result.value : []);
  const sources = [];
  const subtitles = [];
  for (const { name: fileName, url } of new Map(files.map(file => [file.url, file])).values()) {
    if (bonusFile.test(fileName)) continue;
    if (videoFile.test(fileName)) {
      const quality = fileName.match(/(?:^|[^a-z0-9])(\d{3,4}p|4k|cam)(?=$|[^a-z0-9])/i)?.[1]?.toLowerCase() ?? "original";
      const label = { "4k": "2160p", cam: "CAM" }[quality] ?? quality;
      sources.push({ fileName, url, quality: label, container: fileName.split(".").pop().toLowerCase() });
    } else if (/\.vtt$/i.test(fileName)) {
      subtitles.push({ fileName, url, format: "vtt", language: /[._-]fa[._-]/i.test(fileName) ? "fa" : "und" });
    }
  }
  if (sources.length) return { sources, subtitles };
  const failed = results.find(result => result.status === "rejected");
  if (failed) throw failed.reason;
  return null;
}
