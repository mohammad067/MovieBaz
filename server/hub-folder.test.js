import assert from "node:assert/strict";
import test from "node:test";
import { findHubMovieFolder } from "./hub-folder.js";

test("offer the matching public folder only when it lists a feature video", async () => {
  const query = { title: "Test Film", year: "2026" };
  const path = "/s7/movie/Test.Film.2026";
  for (const [file, expected] of [["Movie.Trailer.mp4", null], ["Movie.fa.vtt", null], ["Movie.720p.mkv", "https://hub.hxdl.ir" + path]]) {
    const request = async () => new Response('<a href="' + path + '/' + file + '">file</a>');
    assert.equal(await findHubMovieFolder(query, request), expected);
  }
  assert.equal(await findHubMovieFolder(query, async () => new Response("این لینک در دسترس نیست")), null);
});
