import assert from "node:assert/strict";
import test from "node:test";
import { findHubPlayback } from "./hub-folder.js";
import { listHubFolder, publisherPath } from "./hub-listing.js";
import { matchHandler } from "./catalog-store.js";

const file = name => ({ type: "file", name, url: "https://hub.hxdl.ir/" + name });

test("shared movie folders match title and year and exclude samples and trailers", async () => {
  const index = [["movie", "Test.Film", 2026, "/month", true]];
  const list = async () => ["Test.Film.2026.Trailer.mp4", "Test.Film.2025.480p.mp4",
    "Test.Film.II.2026.1080p.mp4", "Test.Film.2026.720p.mkv", "Test.Film.2026.fa.vtt"].map(file);
  const query = { type: "movie", title: "Test Film", year: "2026" };
  const media = await findHubPlayback(query, index, list);
  assert.deepEqual(media.sources.map(s => s.quality), ["720p"]);
  assert.equal(media.subtitles.length, 1);
  assert.equal(await findHubPlayback(query, index, async () => [file("Test.Film.2026.Teaser.mp4")]), null);
});

test("series lookup follows the selected season, reads later pages, and returns only the selected episode", async () => {
  const index = [["tv", "Test.Show", null, "/series/Test.Show", false]];
  const folder = index[0][3];
  const request = async url => {
    const path = url.searchParams.get("path");
    const page = Number(url.searchParams.get("page"));
    const isShow = path === publisherPath + folder;
    const name = isShow ? "S02" : page === 1 ? "Show.S02E01.720p.mp4" : "Show.S02E09.1080p.mkv";
    const item = { type: isShow ? "folder" : "file", name, public_path: path + "/" + name, status: "ready" };
    return Response.json({ data: { type: "folder", access: { can_download: true }, public_listing_enabled: true,
      contents: [item], contents_pagination: { current_page: page, has_more_pages: !isShow && page === 1 } } });
  };
  const list = (path, search) => listHubFolder(path, search, request);
  const media = await findHubPlayback({ type: "tv", title: "Test Show", season: 2, episode: 9 }, index, list);
  assert.deepEqual(media.sources.map(s => s.quality), ["1080p"]);
  assert.equal(await findHubPlayback({ type: "tv", title: "Test Show", season: 1, episode: 9 }, index, list), null);
  assert.equal(await findHubPlayback({ type: "tv", title: "Test Show", season: 2, episode: 1, episodeCount: 6 }, index, list), null);
});

test("a publisher outage preserves an indexed episode and distinguishes lookup failure from a missing file", async () => {
  const localFile = { fileName: "Local.S01E02.720p.mp4", quality: "720p" };
  const store = { findMatch: async () => ({ seasons: [{ number: 1, episodes: [{ number: 2, sources: [localFile] }] }] }) };
  const handler = matchHandler(store, async () => { throw new Error("offline"); });
  const response = { status(code) { this.code = code; return this; }, setHeader() {}, json(value) { return value; } };
  const query = { type: "tv", title: "Local", season: "1", episode: "2" };
  assert.deepEqual((await handler({ query }, response)).sources, [localFile]);
  await handler({ query: { ...query, episode: "3" } }, response);
  assert.equal(response.code, 503);
});
