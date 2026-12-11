import { readFile, stat } from "node:fs/promises";
import { normalizeTitle } from "./indexer/catalog-builder.js";
import { findHubMovieFolder } from "./hub-folder.js";

export function matchHandler(store) {
  return async (request, response) => {
    const { type, title, originalTitle, year } = request.query;
    if (typeof title !== "string" || !title.trim() || !["tv", "movie"].includes(type)) {
      return response.status(400).json({ message: "type and title are required" });
    }
    const match = await store.findMatch({ type, title, originalTitle, year });
    if (type === "movie" && !match?.sources?.some(s => !/(^|[._ -])(trailer|teaser|sample)([._ -]|$)/i.test(s.fileName))) {
      try {
        const publisherUrl = await findHubMovieFolder({ title, originalTitle, year });
        if (publisherUrl) {
          response.setHeader("Cache-Control", "public, s-maxage=1800");
          return response.json({ ...match, type, title, publisherUrl });
        }
      } catch {
        return response.status(503).json({ message: "Publisher lookup unavailable" });
      }
    }
    return match ? response.json(match) : response.status(404).json({ message: "Media not found in catalog" });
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
    const key = value => normalizeTitle(value.replaceAll("&", " and ")).replaceAll(" ", "");
    const names = [title, originalTitle].filter(name => typeof name === "string" && name.trim()).map(key);
    const numericYear = year ? Number(year) : null;
    const titleMatches = collection.filter(item => names.includes(key(item.title)));
    const exact = titleMatches.filter(item => numericYear && item.year === numericYear);
    if (exact.length === 1) return exact[0];
    return titleMatches.length === 1 ? titleMatches[0] : null;
  }
}
