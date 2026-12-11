# MovieBaz

MovieBaz is a React/Vite movie catalog with a Node.js media indexer and API. The indexer turns the files under `movie/` and `series/` into a normalized catalog that the detail page uses for playback.

## Local development

```bash
npm install
npm run index:media
npm run dev:full
```

- Web app: `http://localhost:5174`
- API: `http://localhost:8787`
- Health check: `http://localhost:8787/api/health`

`npm run dev:full` starts Vite and the API together. Vite proxies `/api` requests to port `8787`.

## Indexing modes

Copy `.env.example` to `.env` and choose one mode.

### Remote mode (development)

Remote mode reads an nginx directory listing:

```env
MEDIA_INDEX_MODE=remote
MEDIA_PUBLIC_BASE_URL=https://s8.hxdl.ir
```

```bash
npm run index:media
```

### Filesystem mode (recommended in production)

Run the API on the media server, point it at the local archive, and disable nginx directory listing:

```env
MEDIA_INDEX_MODE=filesystem
MEDIA_ROOT=/var/www/s8
MEDIA_PUBLIC_BASE_URL=https://s8.example.com
NODE_ENV=production
PORT=8787
```

Expected archive layout:

```text
/var/www/s8/
  movie/
    Movie.Name.2026/
      Movie.Name.2026.720p.Farsi.Subbed.mkv
      Movie.Name.2026.fa.vtt
  series/
    Series.Name/
      S01/
        Series.Name.2026.S01E01.720p.Farsi.Subbed.mkv
        Series.Name.2026.S01E01.fa.vtt
```

The catalog is written atomically to `server/data/catalog.json`. The API reloads it when the file changes.

Run `npm run index:hub` to refresh `server/data/hub-titles.json` from the publisher's public folder listings. Commit the refreshed title locations for Vercel. The match endpoint uses those locations to read the current files and qualities for the requested movie or TV episode. Shared movie folders are matched by filename and release year.

Example cron entry, executed every ten minutes:

```cron
*/10 * * * * cd /opt/moviebaz && /usr/bin/npm run index:media >> /var/log/moviebaz-indexer.log 2>&1
```

## API

```text
GET /api/health
GET /api/catalog
GET /api/catalog/movies
GET /api/catalog/series
GET /api/catalog/match?type=movie&title=Free%20Guy&year=2021
GET /api/catalog/match?type=tv&title=Dark&year=2017
GET /api/catalog/match?type=tv&title=Dark&year=2017&season=1&episode=2
```

The match endpoint first compares a normalized title and then prefers the requested year. A title-only fallback is intentional because older archive folder names are not always aligned with the release year.

## Production build

```bash
npm run index:media
npm run build
NODE_ENV=production npm start
```

In production the Express server serves both `/api` and the built Vite application from `dist/`.

Deployment samples are available in `deploy/`:

- `moviebaz.service.example` keeps the Node process running with systemd.
- `nginx-app.conf.example` proxies the public site to the Node process.
- `nginx-media.conf.example` fixes MIME types, CORS for WebVTT/HLS, byte-range playback, and disables public directory listing on the media host.

## Playback notes

- MP4 (`H.264/AAC`) has the broadest native browser support.
- HLS (`.m3u8`) is supported through `hls.js` and is recommended for multiple qualities.
- MKV support depends on the codecs inside the file and is not reliable on Safari/iPhone. The player displays a useful error when the browser rejects it.
- Keep `.vtt` subtitles next to the related movie or episode; `.srt` files are indexed but browsers require WebVTT for native subtitle tracks.

Only publish media that you are authorized to distribute.
