import { readFile, stat } from "node:fs/promises";
import { findHubPlayback, titleKey } from "./hub-folder.js";
import { bonusFile } from "./hub-listing.js";

function mergeFiles(local = [], remote = []) {
  return [...new Map([...remote, ...local].map(file => [file.fileName.toLowerCase(), file])).values()];
}

export function matchHandler(store, lookup = findHubPlayback) {
  return async (request, response) => {
    const { type, title, originalTitle, year, season, episode, episodeCount } = request.query;
    if (typeof title !== "string" || !title.trim() || !["tv", "movie"].includes(type)) {
      return response.status(400).json({ message: "type and title are required" });
    }
    const scoped = type === "tv" && (season !== undefined || episode !== undefined);
    if (scoped && (!/^\d{1,2}$/.test(season) || !/^\d{1,3}$/.test(episode))) {
      return response.status(400).json({ message: "season and episode are required together" });
    }
    const query = { type, title, originalTitle, year, season: Number(season), episode: Number(episode),
      episodeCount: /^\d{1,4}$/.test(episodeCount) ? Number(episodeCount) : null };
    const match = await store.findMatch(query);
    if (type === "tv" && !scoped) {
      return match ? response.json(match) : response.status(404).json({ message: "Series not found" });
    }
    const local = scoped ? match?.seasons.find(s => s.number === query.season)?.episodes.find(e => e.number === query.episode) : match;
    const sources = local?.sources?.filter(file => !bonusFile.test(file.fileName)) ?? [];
    let hub;
    try {
      hub = await lookup(query);
    } catch {
      if (!sources.length) return response.status(503).json({ message: "Publisher lookup unavailable" });
    }
    if (!sources.length && !hub) return response.status(404).json({ message: "No feature video found" });
    response.setHeader("Cache-Control", "public, s-maxage=600");
    return response.json({ ...local, type, title, sources: mergeFiles(sources, hub?.sources), subtitles: mergeFiles(local?.subtitles, hub?.subtitles) });
  };
}

export class CatalogStore {
  constructor(catalogPath) {
    this.catalogPath = catalogPath;
    this.catalog = null;
    this.modifiedAt = 0;
  }

  async getCatalog() {
    const fileStat = await stat(this.catalogPath);
    if (!this.catalog || fileStat.mtimeMs > this.modifiedAt) {
      this.catalog = JSON.parse(await readFile(this.catalogPath, "utf8"));
      this.modifiedAt = fileStat.mtimeMs;
    }
    return this.catalog;
  }

  async findMatch({ type, title, originalTitle, year }) {
    const catalog = await this.getCatalog();
    const collection = type === "tv" ? catalog.series : catalog.movies;

    const names = [title, originalTitle].filter(name => typeof name === "string" && name.trim()).map(titleKey);
    const numericYear = year ? Number(year) : null;
    const titleMatches = collection.filter(item => names.includes(titleKey(item.title)));
    const exact = titleMatches.filter(item => numericYear && item.year === numericYear);
    if (exact.length === 1) return exact[0];
    return titleMatches.length === 1 ? titleMatches[0] : null;
  }
}
