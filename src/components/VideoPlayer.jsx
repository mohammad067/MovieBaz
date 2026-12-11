import { useEffect, useRef, useState } from "react";

function VideoPlayer({ source, subtitles = [], poster, title }) {
  const videoRef = useRef(null);
  const [playbackError, setPlaybackError] = useState("");

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !source) return undefined;

    setPlaybackError("");
    const isHls = source.container === "m3u8" || source.url.toLowerCase().includes(".m3u8");
    let hls;
    let cancelled = false;

    async function setupPlayback() {
      if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
        const { default: Hls } = await import("hls.js");
        if (cancelled) return;
        if (!Hls.isSupported()) {
          setPlaybackError("این مرورگر از HLS پشتیبانی نمی‌کند.");
          return;
        }

        hls = new Hls({ enableWorker: true });
        hls.loadSource(source.url);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) setPlaybackError("پخش HLS با خطا مواجه شد.");
        });
        return;
      }

      video.src = source.url;
      video.load();
    }

    setupPlayback().catch(() => {
      if (!cancelled) setPlaybackError("راه‌اندازی پخش ناموفق بود.");
    });

    return () => {
      cancelled = true;
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [source]);

  if (!source) return null;

  return (
    <div>
      <video
        ref={videoRef}
        controls
        autoPlay
        playsInline
        preload="metadata"
        poster={poster}
        className="aspect-video max-h-[70vh] w-full bg-black"
        onError={() =>
          setPlaybackError(
            source.container === "mkv"
              ? "این مرورگر از کدک فایل MKV پشتیبانی نمی‌کند؛ نسخه MP4 یا HLS لازم است."
              : "مرورگر نتوانست این فایل را پخش کند.",
          )
        }
      >
        {subtitles
          .filter((subtitle) => subtitle.format === "vtt")
          .map((subtitle, index) => (
            <track
              key={subtitle.url}
              kind="subtitles"
              src={subtitle.url}
              srcLang={subtitle.language === "fa" ? "fa" : "und"}
              label={subtitle.language === "fa" ? "فارسی" : "Subtitle"}
              default={index === 0}
            />
          ))}
        مرورگر شما از پخش ویدئو پشتیبانی نمی‌کند.
      </video>

      {playbackError && (
        <p className="bg-red-950 px-4 py-3 text-center text-sm text-red-200" role="alert">
          {playbackError}
          {" "}<a className="underline" href={source.url}>باز کردن فایل اصلی</a>
        </p>
      )}
      <p className="sr-only">در حال پخش {title}</p>
    </div>
  );
}

export default VideoPlayer;
