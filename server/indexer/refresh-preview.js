import { readFile } from "node:fs/promises";
import { defaultCatalogPath, runIndexer } from "./index.js";

// Keep the checked-in snapshot available when the media host is unreachable at build time.
try {
  const { catalog } = await runIndexer({ mode: "remote" });
  console.log("Refreshed preview catalog", catalog.counts);
} catch (error) {
  const saved = JSON.parse(await readFile(defaultCatalogPath, "utf8"));
  if (!saved.movies?.length && !saved.series?.length) throw error;
  console.warn("Using catalog from", saved.generatedAt, error.message);
}
