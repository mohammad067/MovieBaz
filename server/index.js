import "dotenv/config";
import express from "express";
import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CatalogStore } from "./catalog-store.js";
import { defaultCatalogPath, runIndexer } from "./indexer/index.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDirectory, "..");
const catalogPath = process.env.CATALOG_PATH ?? defaultCatalogPath;
const port = Number(process.env.PORT ?? 8787);

async function ensureCatalog() {
  try {
    await access(catalogPath);
  } catch {
    console.log("No catalog found; generating the initial catalog...");
    await runIndexer({ catalogPath });
  }
}

await ensureCatalog();

const app = express();
const store = new CatalogStore(catalogPath);

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", async (_request, response) => {
  const catalog = await store.getCatalog();
  response.json({
    ok: true,
    generatedAt: catalog.generatedAt,
    counts: catalog.counts,
  });
});

app.get("/api/catalog", async (_request, response) => {
  response.json(await store.getCatalog());
});

app.get("/api/catalog/movies", async (_request, response) => {
  const catalog = await store.getCatalog();
  response.json(catalog.movies);
});

app.get("/api/catalog/series", async (_request, response) => {
  const catalog = await store.getCatalog();
  response.json(catalog.series);
});

app.get("/api/catalog/match", async (request, response) => {
  const { type, title, year } = request.query;
  if (!title || !["movie", "tv"].includes(type)) {
    return response.status(400).json({ message: "type (movie|tv) and title are required" });
  }

  const match = await store.findMatch({ type, title, year });
  if (!match) return response.status(404).json({ message: "Media not found in catalog" });
  return response.json(match);
});

if (process.env.NODE_ENV === "production") {
  const distPath = path.join(projectRoot, "dist");
  app.use(express.static(distPath));
  app.use((request, response, next) => {
    if (request.method !== "GET" || request.path.startsWith("/api/")) return next();
    return response.sendFile(path.join(distPath, "index.html"));
  });
}

app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(500).json({ message: "Internal server error" });
});

app.listen(port, () => {
  console.log(`MovieBaz API listening on http://localhost:${port}`);
});
