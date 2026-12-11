import { readdir, stat } from "node:fs/promises";
import path from "node:path";

const VIDEO_EXTENSIONS = new Set([".mkv", ".mp4", ".webm", ".m3u8"]);
const SUBTITLE_EXTENSIONS = new Set([".vtt", ".srt"]);
const QUALITY_PATTERN = /(?:^|[. _-])(2160p|1440p|1080p|720p|480p|360p)(?:[. _-]|$)/i;
const EPISODE_PATTERN = /S(\d{1,2})E(\d{1,3})/i;

function htmlDecode(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

export function slugify(value) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeTitle(value) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[._-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function humanizeTitle(value) {
  return value.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
}

function parseMovieFolder(folderName) {
  const match = folderName.match(/^(.*?)[._ -](\d{4})$/);
  const rawTitle = match?.[1] ?? folderName;

  return {
    title: humanizeTitle(rawTitle),
    year: match ? Number(match[2]) : null,
  };
}

function parseSeriesName(folderName, fileNames = []) {
  const yearFromFile = fileNames
    .map((fileName) => fileName.match(/(?:^|[. _-])(19\d{2}|20\d{2})(?:[. _-]|$)/)?.[1])
    .find(Boolean);

  return {
    title: humanizeTitle(folderName),
    year: yearFromFile ? Number(yearFromFile) : null,
  };
}

function getExtension(fileName) {
  return path.extname(fileName).toLowerCase();
}

function getQuality(fileName) {
  return fileName.match(QUALITY_PATTERN)?.[1]?.toLowerCase() ?? "original";
}

function qualityScore(quality) {
  const numeric = Number.parseInt(quality, 10);
  return Number.isNaN(numeric) ? Number.MAX_SAFE_INTEGER : numeric;
}

function sortSources(sources) {
  return sources.sort((a, b) => qualityScore(a.quality) - qualityScore(b.quality));
}

function sourceFromFile(file) {
  const extension = getExtension(file.name);
  return {
    quality: getQuality(file.name),
    container: extension.slice(1),
    url: file.url,
    size: file.size ?? null,
    fileName: file.name,
  };
}

function subtitleFromFile(file) {
  const extension = getExtension(file.name);
  const language = /(?:^|[._-])fa(?:[._-]|$)/i.test(file.name) ? "fa" : "und";
  return {
    language,
    format: extension.slice(1),
    url: file.url,
    fileName: file.name,
  };
}

function encodeRelativePath(relativePath) {
  return relativePath
    .split(path.sep)
    .map((part) => encodeURIComponent(part))
    .join("/");
}

async function localFiles(directoryPath, mediaRoot, publicBaseUrl) {
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const absolutePath = path.join(directoryPath, entry.name);
    const fileStat = await stat(absolutePath);
    const relativePath = path.relative(mediaRoot, absolutePath);
    files.push({
      name: entry.name,
      size: fileStat.size,
      url: `${publicBaseUrl.replace(/\/$/, "")}/${encodeRelativePath(relativePath)}`,
    });
  }

  return files;
}

function buildMovie(folderName, files) {
  const { title, year } = parseMovieFolder(folderName);
  const sources = sortSources(
    files.filter((file) => VIDEO_EXTENSIONS.has(getExtension(file.name))).map(sourceFromFile),
  );
  const subtitles = files
    .filter((file) => SUBTITLE_EXTENSIONS.has(getExtension(file.name)))
    .map(subtitleFromFile);

  if (!sources.length) return null;

  return {
    id: `movie-${slugify(`${title}-${year ?? "unknown"}`)}`,
    type: "movie",
    title,
    normalizedTitle: normalizeTitle(title),
    year,
    slug: slugify(`${title}-${year ?? ""}`),
    sources,
    subtitles,
  };
}

function buildSeries(folderName, seasonGroups) {
  const allFileNames = seasonGroups.flatMap((season) => season.files.map((file) => file.name));
  const { title, year } = parseSeriesName(folderName, allFileNames);
  const seasons = seasonGroups
    .map(({ seasonNumber, files }) => {
      const episodeNumbers = [
        ...new Set(
          files
            .map((file) => file.name.match(EPISODE_PATTERN)?.[2])
            .filter(Boolean)
            .map(Number),
        ),
      ].sort((a, b) => a - b);

      const episodes = episodeNumbers
        .map((episodeNumber) => {
          const episodeFiles = files.filter(
            (file) => Number(file.name.match(EPISODE_PATTERN)?.[2]) === episodeNumber,
          );
          const sources = sortSources(
            episodeFiles
              .filter((file) => VIDEO_EXTENSIONS.has(getExtension(file.name)))
              .map(sourceFromFile),
          );
          const subtitles = episodeFiles
            .filter((file) => SUBTITLE_EXTENSIONS.has(getExtension(file.name)))
            .map(subtitleFromFile);

          if (!sources.length) return null;
          return { number: episodeNumber, sources, subtitles };
        })
        .filter(Boolean);

      return { number: seasonNumber, episodes };
    })
    .filter((season) => season.episodes.length)
    .sort((a, b) => a.number - b.number);

  if (!seasons.length) return null;

  return {
    id: `series-${slugify(title)}`,
    type: "tv",
    title,
    normalizedTitle: normalizeTitle(title),
    year,
    slug: slugify(title),
    seasons,
  };
}

export async function buildCatalogFromFilesystem({ mediaRoot, publicBaseUrl }) {
  const moviesRoot = path.join(mediaRoot, "movie");
  const seriesRoot = path.join(mediaRoot, "series");
  const movies = [];
  const series = [];

  for (const entry of await readdir(moviesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = await localFiles(path.join(moviesRoot, entry.name), mediaRoot, publicBaseUrl);
    const movie = buildMovie(entry.name, files);
    if (movie) movies.push(movie);
  }

  for (const entry of await readdir(seriesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const seriesPath = path.join(seriesRoot, entry.name);
    const seasonGroups = [];

    for (const seasonEntry of await readdir(seriesPath, { withFileTypes: true })) {
      const seasonMatch = seasonEntry.name.match(/^S(\d{1,2})$/i);
      if (!seasonEntry.isDirectory() || !seasonMatch) continue;
      seasonGroups.push({
        seasonNumber: Number(seasonMatch[1]),
        files: await localFiles(path.join(seriesPath, seasonEntry.name), mediaRoot, publicBaseUrl),
      });
    }

    const show = buildSeries(entry.name, seasonGroups);
    if (show) series.push(show);
  }

  return createCatalog(movies, series, "filesystem");
}

export function linksFromDirectoryListing(html, directoryUrl) {
  const links = [];
  const anchorPattern = /<a\s+href="([^"]+)">([^<]*)<\/a>/gi;
  let match;

  while ((match = anchorPattern.exec(html))) {
    const href = htmlDecode(match[1]);
    if (href === "../" || href.startsWith("?")) continue;
    // nginx shortens long anchor labels. Only the href retains the filename and extension.
    const url = new URL(href, directoryUrl);
    if (url.origin !== new URL(directoryUrl).origin || !url.href.startsWith(directoryUrl)) continue;
    const name = decodeURIComponent(url.pathname.replace(/\/$/, "").split("/").at(-1));
    links.push({
      name,
      url: url.href,
      isDirectory: href.endsWith("/"),
    });
  }

  return links;
}

async function fetchText(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new Error(`Failed to read ${url}: ${lastError?.message ?? "unknown error"}`);
}

async function readRemoteDirectory(url, required = false) {
  const html = await fetchText(url);
  if (!/<h1>Index of /i.test(html)) {
    if (required) throw new Error(`Missing nginx directory listing: ${url}`);
    return [];
  }
  return linksFromDirectoryListing(html, url);
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function buildCatalogFromRemote({ publicBaseUrl }) {
  const baseUrl = publicBaseUrl.replace(/\/$/, "");
  const movieFolders = (await readRemoteDirectory(`${baseUrl}/movie/`, true)).filter(
    (entry) => entry.isDirectory,
  );
  const seriesFolders = (await readRemoteDirectory(`${baseUrl}/series/`, true)).filter(
    (entry) => entry.isDirectory,
  );

  const movies = (
    await mapLimit(movieFolders, 6, async (folder) => {
      const files = (await readRemoteDirectory(folder.url)).filter((entry) => !entry.isDirectory);
      return buildMovie(folder.name, files);
    })
  ).filter(Boolean);

  const series = (
    await mapLimit(seriesFolders, 4, async (folder) => {
      const seasonFolders = (await readRemoteDirectory(folder.url)).filter(
        (entry) => entry.isDirectory && /^S\d{1,2}$/i.test(entry.name),
      );
      const seasonGroups = await mapLimit(seasonFolders, 4, async (seasonFolder) => ({
        seasonNumber: Number(seasonFolder.name.slice(1)),
        files: (await readRemoteDirectory(seasonFolder.url)).filter((entry) => !entry.isDirectory),
      }));
      return buildSeries(folder.name, seasonGroups);
    })
  ).filter(Boolean);

  return createCatalog(movies, series, "remote");
}

function createCatalog(movies, series, source) {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    source,
    counts: { movies: movies.length, series: series.length },
    movies: movies.sort((a, b) => a.title.localeCompare(b.title)),
    series: series.sort((a, b) => a.title.localeCompare(b.title)),
  };
}
