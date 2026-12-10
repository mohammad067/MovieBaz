import { readFile, stat } from "node:fs/promises";
import { normalizeTitle } from "./indexer/catalog-builder.js";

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

  async findMatch({ type, title, year }) {
    const catalog = await this.getCatalog();
    const collection = type === "tv" ? catalog.series : catalog.movies;
    const normalized = normalizeTitle(title ?? "");
    const numericYear = year ? Number(year) : null;
    const titleMatches = collection.filter((item) => item.normalizedTitle === normalized);

    if (!titleMatches.length) return null;
    if (!numericYear) return titleMatches[0];

    return titleMatches.find((item) => item.year === numericYear) ?? titleMatches[0];
  }
}
