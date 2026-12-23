
"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type Chapter = {
  id: string;
  chapter_number: string;
  title: string | null;
  description: string | null;
  status: string;
  published_at: string | null;
};

type SeriesData = {
  id: string;
  title: string;
  description: string;
  genres: string[];
  language: string;
  reading_direction: string;
};

function chapterSlug(value: string) {
  const match = value.match(/(\d+)/);
  if (match) return `chapter-${Number(match[1])}`;
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function chapterLabel(chapter: Chapter) {
  return chapter.title?.trim() || chapter.chapter_number;
}

export default function MangaDetails() {
  const [coverUrl, setCoverUrl] = useState("/covers/pearl-of-wishes.png");
  const [series, setSeries] = useState<SeriesData | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadManga() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          "/api/public/series?slug=the-pearl-of-wishes",
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Could not load manga information."
          );
        }

        if (!active) return;

        setSeries(result.series);
        setChapters(
          Array.isArray(result.chapters) ? result.chapters : []
        );

        const creatorResponse = await fetch("/api/series", {
          cache: "no-store",
        });

        if (creatorResponse.ok) {
          const creatorData = await creatorResponse.json();

          const savedSeries = creatorData.series?.find(
            (item: { title: string }) =>
              item.title === "The Pearl of Wishes"
          );

          if (savedSeries?.id && savedSeries.cover_path) {
            const coverResponse = await fetch(
              `/api/series/cover?seriesId=${encodeURIComponent(savedSeries.id)}`,
              { cache: "no-store" }
            );

            if (coverResponse.ok) {
              const coverData = await coverResponse.json();

              if (active && coverData.url) {
                setCoverUrl(coverData.url);
              }
            }
          }
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load manga."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadManga();

    return () => {
      active = false;
    };
  }, []);

  const publishedCount = chapters.length;
  const firstChapter = chapters[0];

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">

      {/* NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#09090b]/95 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <a href="/" className="text-2xl font-black tracking-tighter">
            MANGA<span className="text-violet-500">.</span>HORIZON
          </a>

          <div className="flex items-center gap-7 text-sm text-zinc-400">
            <a href="/" className="transition hover:text-violet-400">Home</a>
            <a href="/#browse" className="transition hover:text-violet-400">Browse</a>
            <a href="/#latest" className="transition hover:text-violet-400">Latest</a>
          </div>
        </nav>
      </header>

      {/* BREADCRUMB */}
      <div className="mx-auto max-w-7xl px-6 pt-8">
        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <a href="/" className="hover:text-violet-400">Home</a>
          <span>/</span>
          <span className="text-violet-400">The Pearl of Wishes</span>
        </div>
      </div>

      {/* MANGA INFORMATION */}
      <section className="relative overflow-hidden">
        <div className="absolute -right-40 top-0 h-[500px] w-[500px] rounded-full bg-violet-700/15 blur-[130px]" />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-[320px_1fr] md:gap-16">

          {/* OFFICIAL COVER */}
          <div className="mx-auto w-full max-w-[320px]">
            <div className="relative overflow-hidden rounded-xl border border-violet-400/20 shadow-2xl shadow-violet-950/30">
              <Image
                src={coverUrl}
                alt="The Pearl of Wishes official manga cover"
                width={1000}
                height={1400}
                priority
                unoptimized={coverUrl.startsWith("http")}
                className="h-auto w-full object-contain"
              />
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-zinc-500">
              <span className="h-2 w-2 rounded-full bg-violet-500" />
              Original work
            </div>
          </div>

          {/* DETAILS */}
          <div className="flex flex-col justify-center">

            <div className="mb-5 flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-violet-500/15 px-3 py-1.5 text-[10px] font-bold tracking-widest text-violet-400">
                MANGA
              </span>

              <span className="rounded-full border border-emerald-500/30 px-3 py-1.5 text-[10px] font-bold tracking-widest text-emerald-400">
                ORIGINAL
              </span>

              <span className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] font-bold tracking-widest text-zinc-400">
                {publishedCount > 0 ? "PUBLISHING" : "IN PRODUCTION"}
              </span>
            </div>

            <h1 className="text-4xl font-black tracking-tight md:text-6xl">
              The Pearl of Wishes
            </h1>

            <p className="mt-5 max-w-2xl text-sm leading-8 text-zinc-400">
              A mysterious relic. A forgotten past. A journey that
              goes beyond the boundaries of life itself.

              <br /><br />

              Enter a world of secrets, difficult choices and
              extraordinary destinies in this original fantasy manga.
            </p>

            {/* GENRES */}
            <div className="mt-8">
              <p className="mb-3 text-[10px] font-bold tracking-[0.25em] text-zinc-500">
                GENRES
              </p>

              <div className="flex flex-wrap gap-2">
                {["Fantasy", "Mystery", "Drama", "Adventure"].map((genre) => (
                  <span
                    key={genre}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 text-xs text-zinc-300"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            </div>

            {/* INFORMATION */}
            <div className="mt-9 grid max-w-xl grid-cols-2 gap-6 border-y border-white/10 py-6 sm:grid-cols-3">
              <div>
                <p className="text-[10px] tracking-widest text-zinc-500">
                  AUTHOR
                </p>
                <p className="mt-2 text-sm font-semibold">Ashomir</p>
              </div>

              <div>
                <p className="text-[10px] tracking-widest text-zinc-500">
                  LANGUAGE
                </p>
                <p className="mt-2 text-sm font-semibold">
                  {series?.language || "English"}
                </p>
              </div>

              <div>
                <p className="text-[10px] tracking-widest text-zinc-500">
                  FORMAT
                </p>
                <p className="mt-2 text-sm font-semibold">Black & White</p>
              </div>
            </div>

            {/* BUTTONS */}
            <div className="mt-8 flex flex-wrap gap-4">
              {loading ? (
                <button
                  disabled
                  className="cursor-wait rounded-full bg-violet-600/50 px-7 py-3.5 text-sm font-bold text-white/70"
                >
                  Loading Chapters...
                </button>
              ) : firstChapter ? (
                <a
                  href={`/read/the-pearl-of-wishes/${chapterSlug(firstChapter.chapter_number)}`}
                  className="rounded-full bg-violet-600 px-7 py-3.5 text-sm font-bold text-white transition hover:bg-violet-500"
                >
                  Start Reading
                </a>
              ) : (
                <button
                  disabled
                  className="cursor-not-allowed rounded-full bg-violet-600/50 px-7 py-3.5 text-sm font-bold text-white/70"
                >
                  Chapters Coming Soon
                </button>
              )}

              <a
                href="/"
                className="rounded-full border border-white/15 px-7 py-3.5 text-sm font-semibold transition hover:bg-white/10"
              >
                Back to Library
              </a>
            </div>

            {error && (
              <p className="mt-4 text-sm text-amber-400">
                {error}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* CHAPTER LIST */}
      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="border-t border-white/10 pt-12">

          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="mb-3 text-xs font-bold tracking-[0.3em] text-violet-500">
                FOLLOW THE STORY
              </p>

              <h2 className="text-3xl font-black">Chapters</h2>
            </div>

            <span className="text-xs text-zinc-500">
              {loading
                ? "Loading chapters..."
                : `${publishedCount} published ${publishedCount === 1 ? "chapter" : "chapters"}`}
            </span>
          </div>

          <div className="mt-8 space-y-3">
            {!loading && !error && chapters.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-8 text-center">
                <p className="font-semibold text-zinc-300">
                  No chapters published yet.
                </p>
                <p className="mt-2 text-sm text-zinc-500">
                  Check back soon for new chapters.
                </p>
              </div>
            )}

            {chapters.map((chapter) => (
              <a
                key={chapter.id}
                href={`/read/the-pearl-of-wishes/${chapterSlug(chapter.chapter_number)}`}
                className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-white/10 bg-white/[0.025] p-5 transition hover:border-violet-500/50 hover:bg-violet-500/[0.04]"
              >
                <div className="flex items-center gap-5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-violet-500/10 text-sm font-black text-violet-400">
                    {chapter.chapter_number.match(/\d+/)?.[0]?.padStart(2, "0") || "—"}
                  </div>

                  <div>
                    <h3 className="text-sm font-bold">
                      {chapterLabel(chapter)}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500">
                      {chapter.published_at
                        ? `Published ${new Date(chapter.published_at).toLocaleDateString()}`
                        : "Published"}
                    </p>
                  </div>
                </div>

                <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[10px] font-bold tracking-wider text-emerald-400">
                  READ NOW →
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 px-6 py-9">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5">
          <span className="font-black tracking-tight">
            MANGA<span className="text-violet-500">.</span>HORIZON
          </span>

          <span className="text-xs text-zinc-500">
            © 2026 Manga Horizon. All rights reserved.
          </span>
        </div>
      </footer>

    </main>
  );
}
