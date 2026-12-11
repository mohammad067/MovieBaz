import { useRef, useState } from "react";
import VideoPlayer from "./VideoPlayer";

export default function PlaybackPicker({ sources, subtitles, title, poster, unavailable }) {
  const dialog = useRef(null);
  const [selectedUrl, setSelectedUrl] = useState("");
  const selected = sources.find(item => item.url === selectedUrl);
  return <>
    <button type="button" disabled={!sources.length} onClick={() => {
      setSelectedUrl("");
      dialog.current.showModal();
    }} className="rounded-2xl bg-red-600 px-8 py-3.5 text-lg font-semibold text-white hover:bg-red-700 disabled:bg-stone-600">
      {sources.length ? "مشاهده" : unavailable}
    </button>
    <dialog ref={dialog} onClose={() => setSelectedUrl("")} aria-label={title} dir="rtl"
      className="m-auto w-[min(94vw,60rem)] rounded-xl bg-stone-900 p-4 text-white backdrop:bg-black/90">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <strong>{title}</strong>
        <div className="flex gap-4">
          {selected && <button onClick={() => setSelectedUrl("")}>تغییر نسخه</button>}
          <button onClick={() => dialog.current.close()}>بستن</button>
        </div>
      </header>
      {selected ? <VideoPlayer key={selected.url} source={selected} subtitles={subtitles} poster={poster} title={title}/> : <>
        <h2 className="mb-3">کدام نسخه را می‌خواهی ببینی؟</h2>
        <div className="flex flex-wrap gap-3">
          {sources.map(item => <button key={item.url} onClick={() => setSelectedUrl(item.url)}
            className="rounded-lg border border-stone-500 px-4 py-2 hover:bg-stone-700">
            <bdi>{item.quality} · {item.container.toUpperCase()}</bdi>
            {/dubbed/i.test(item.fileName) ? " · دوبله" : /subbed/i.test(item.fileName) ? " · زیرنویس" : ""}
          </button>)}
        </div>
      </>}
    </dialog>
  </>;
}
