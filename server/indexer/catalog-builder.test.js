import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildCatalogFromFilesystem, linksFromDirectoryListing } from "./catalog-builder.js";

test("nginx truncated labels preserve full decoded media names and encoded URLs", () => {
  const [file] = linksFromDirectoryListing('<a href="../">../</a><a href="A%20Long.S01E04.720p.mkv">A Long.S01E...&gt;</a>', 'https://media.example.com/series/S01/');
  assert.equal(file.name, 'A Long.S01E04.720p.mkv');
  assert.equal(file.url, 'https://media.example.com/series/S01/A%20Long.S01E04.720p.mkv');
});

test("filesystem indexer groups movie qualities and series episodes", async (context) => {
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), "moviebaz-indexer-"));
  context.after(() => rm(mediaRoot, { recursive: true, force: true }));

  const moviePath = path.join(mediaRoot, "movie", "Example.Movie.2025");
  const seasonPath = path.join(mediaRoot, "series", "Example.Show", "S01");
  await mkdir(moviePath, { recursive: true });
  await mkdir(seasonPath, { recursive: true });

  await Promise.all([
    writeFile(path.join(moviePath, "Example.Movie.2025.720p.mkv"), "movie"),
    writeFile(path.join(moviePath, "Example.Movie.2025.fa.vtt"), "subtitle"),
    writeFile(path.join(seasonPath, "Example.Show.2024.S01E02.1080p.mp4"), "episode"),
    writeFile(path.join(seasonPath, "Example.Show.2024.S01E02.fa.vtt"), "subtitle"),
  ]);

  const catalog = await buildCatalogFromFilesystem({
    mediaRoot,
    publicBaseUrl: "https://media.example.com",
  });

  assert.equal(catalog.counts.movies, 1);
  assert.equal(catalog.movies[0].title, "Example Movie");
  assert.equal(catalog.movies[0].year, 2025);
  assert.equal(catalog.movies[0].sources[0].quality, "720p");
  assert.equal(catalog.movies[0].subtitles[0].format, "vtt");

  assert.equal(catalog.counts.series, 1);
  assert.equal(catalog.series[0].year, 2024);
  assert.equal(catalog.series[0].seasons[0].number, 1);
  assert.equal(catalog.series[0].seasons[0].episodes[0].number, 2);
  assert.match(catalog.series[0].seasons[0].episodes[0].sources[0].url, /S01E02/);
});
