import { store } from "../server/preview-catalog.js";

export default async function handler(_request, response) {
  response.json(await store.getCatalog());
}
