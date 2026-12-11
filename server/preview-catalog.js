import path from "node:path";
import { CatalogStore } from "./catalog-store.js";

export const store = new CatalogStore(path.join(process.cwd(), "server/data/catalog.json"));
