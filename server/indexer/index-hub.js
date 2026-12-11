import { rename, writeFile } from "node:fs/promises";
import { bonusFile, episodeTag, listHubFolder, movieName, videoFile } from "../hub-listing.js";

// A title points to either its own folder or a shared folder containing dated movie files.
const titles = new Set();
function add(type, title, year, folder, shared = false) {
  const entry = [type, title, year, folder, shared];
  if (title.trim()) titles.add(JSON.stringify(entry));
}

const queue = [""];
async function scan(folder) {
  const entries = await listHubFolder(folder);
  for (const item of entries) {
    if (bonusFile.test(item.name)) continue;
    if (item.type === "folder") {
      if (!folder && !/^dl\d+$|^s\d+$/i.test(item.name)) continue;
      if (/^(?:gif|music|subtitles?|app|pv|users)$/i.test(item.name)) continue;
      if (/(?:^|\/)(?:series|serial(?:-khareji)?|tvshows?)$/i.test(folder) && !/^\d{2}$/.test(item.name)) {
        const dated = item.name.match(/^(.+)[. _(-]((?:19|20)\d{2})\)?$/);
        add("tv", item.name, null, item.path);
        if (!dated) continue;
        add("tv", dated[1], +dated[2], item.path);
      } else {
        const dated = item.name.match(/^(.+)[. _(-]((?:19|20)\d{2})\)?$/);
        if (dated) add("movie", dated[1], +dated[2], item.path);
        else queue.push(item.path);
      }
    } else if (videoFile.test(item.name)) {
      const tag = item.name.match(episodeTag);
      if (tag) {
        const prefix = item.name.slice(0, tag.index);
        const dated = prefix.match(movieName);
        add("tv", dated?.[1] ?? prefix, dated ? +dated[2] : null, folder, true);
      } else {
        const dated = item.name.match(movieName);
        if (dated) add("movie", dated[1], +dated[2], folder, true);
      }
    }
  }
}

let scanned = 0;
while (queue.length) {
  const batch = queue.splice(0, 5);
  await Promise.all(batch.map(scan));
  scanned += batch.length;
  if (scanned % 100 < batch.length) console.log(scanned, "folders read,", titles.size, "title locations");
}
if (!titles.size) throw new Error("Empty public archive listing");
const target = new URL("../data/hub-titles.json", import.meta.url);
const tmp = new URL("./hub-titles.json.tmp", target);
await writeFile(tmp, "[\n" + [...titles].sort().join(",\n") + "\n]\n");
await rename(tmp, target);
console.log("Indexed", titles.size, "title locations in", scanned, "folders");
