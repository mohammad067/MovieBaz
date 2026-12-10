import "dotenv/config";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildCatalogFromFilesystem,
  buildCatalogFromRemote,
} from "./catalog-builder.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverDirectory = path.resolve(currentDirectory, "..");

export const defaultCatalogPath = path.join(serverDirectory, "data", "catalog.json");

export async function runIndexer(options = {}) {
  const mode = options.mode ?? process.env.MEDIA_INDEX_MODE ?? "remote";
  const publicBaseUrl =
    options.publicBaseUrl ?? process.env.MEDIA_PUBLIC_BASE_URL ?? "https://s8.hxdl.ir";
  const mediaRoot = options.mediaRoot ?? process.env.MEDIA_ROOT;
  const catalogPath = options.catalogPath ?? process.env.CATALOG_PATH ?? defaultCatalogPath;

  if (mode === "filesystem" && !mediaRoot) {
    throw new Error("MEDIA_ROOT is required when MEDIA_INDEX_MODE=filesystem");
  }

  const catalog =
    mode === "filesystem"
      ? await buildCatalogFromFilesystem({ mediaRoot, publicBaseUrl })
      : await buildCatalogFromRemote({ publicBaseUrl });

  await mkdir(path.dirname(catalogPath), { recursive: true });
  const temporaryPath = `${catalogPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  await rename(temporaryPath, catalogPath);

  return { catalog, catalogPath };
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runIndexer()
    .then(({ catalog, catalogPath }) => {
      console.log(
        `Catalog generated at ${catalogPath} (${catalog.counts.movies} movies, ${catalog.counts.series} series)`,
      );
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
