import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PlaybackPicker from "../components/PlaybackPicker";
import { featureSources, getMediaMatch } from "../services/mediaCatalog";

const fieldClass = "rounded bg-stone-800 p-2 text-white border border-stone-600";

function ArchivePlayer({ item }) {
  const [seasonNumber, setSeason] = useState(item.seasons?.[0]?.number);
  const season = item.seasons?.find(s => s.number === seasonNumber);
  const [episodeNumber, setEpisode] = useState(season?.episodes[0]?.number);
  const episode = season?.episodes.find(e => e.number === episodeNumber);
  const sources = featureSources(episode ?? item);
  const qualities = [...new Set(sources.map(source => source.quality).filter(Boolean))];
  return <>
    <Link to="/archive" className="underline">بازگشت به آرشیو</Link>
    <h1 className="my-4 text-3xl font-bold">{item.title}</h1>
    <div className="mb-4 flex flex-wrap gap-4">
      {season && <>
        <label>فصل <select className={fieldClass} value={seasonNumber} onChange={event => {
          const next = item.seasons.find(s => s.number === Number(event.target.value));
          setSeason(next.number);
          setEpisode(next.episodes[0].number);
        }}>{item.seasons.map(s => <option key={s.number}>{s.number}</option>)}</select></label>
        <label>قسمت <select className={fieldClass} value={episodeNumber} onChange={event => setEpisode(Number(event.target.value))}>
          {season.episodes.map(e => <option key={e.number}>{e.number}</option>)}
        </select></label>
      </>}
    </div>
    {qualities.length > 0 && <p className="mb-4 text-stone-300">کیفیت‌های موجود: <bdi>{qualities.join(" · ")}</bdi></p>}
    <PlaybackPicker key={`${seasonNumber}-${episodeNumber}`} sources={sources} title={item.title}
      subtitles={(episode ?? item).subtitles} unavailable="هنوز فایل پخش این عنوان موجود نیست." />
  </>;
}

function ArchiveContent({ id, year, title }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        if (title) {
          const movie = await getMediaMatch({ type: "movie", title, year, signal: controller.signal });
          if (!controller.signal.aborted) setItems(movie ? [movie] : []);
          return;
        }
        const response = await fetch("/api/catalog", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { movies, series } = await response.json();
        setItems([...movies.filter(m => featureSources(m).length), ...series]);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    load();
    return () => controller.abort();
  }, [title, year]);
  const item = title ? items?.[0] : items?.find(entry => entry.id === id);
  return <main dir="rtl" className="mx-auto min-h-screen max-w-5xl px-5 pb-12 pt-28">
    {error ? <p role="alert">دریافت آرشیو ناموفق بود.</p> : !items ? <p>در حال دریافت آرشیو…</p> : id || title ? (
      item ? <ArchivePlayer key={item.id} item={item} /> : <Link to="/archive">عنوان پیدا نشد. بازگشت به آرشیو</Link>
    ) : <>
      <h1 className="mb-6 text-3xl font-bold">آرشیو پخش</h1>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(entry => <li key={entry.id}><Link to={`/archive/${entry.id}`} className="block rounded bg-stone-800 p-3 hover:bg-stone-700">
          <strong dir="auto">{entry.title}</strong><span className="block text-sm text-stone-300">{entry.type === "tv" ? "سریال" : "فیلم"} {entry.year}</span>
        </Link></li>)}
      </ul>
    </>}
  </main>;
}

export default function Archive() {
  const { id, year, title } = useParams();
  return <ArchiveContent key={JSON.stringify([id, year, title])} id={id} year={year} title={title} />;
}
