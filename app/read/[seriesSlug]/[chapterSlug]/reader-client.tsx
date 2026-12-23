
"use client";

import { useEffect, useState } from "react";

type ReaderPage = {
  id: string;
  page_number: number;
  url: string;
};

type ChapterNavigation = {
  chapter_number: string;
  slug: string;
};

type ReaderData = {
  series: {
    title: string;
    reading_direction: string;
  };
  chapter: {
    id: string;
    chapter_number: string;
    title?: string | null;
  };
  pages: ReaderPage[];
  navigation: {
    previous: ChapterNavigation | null;
    next: ChapterNavigation | null;
  };
};

type ReaderClientProps = {
  seriesSlug: string;
  chapterSlug: string;
};

export default function MangaReaderClient({
  seriesSlug,
  chapterSlug,
}: ReaderClientProps) {
  const [mode, setMode] = useState<"vertical" | "horizontal">("vertical");
  const [currentPage, setCurrentPage] = useState(0);
  const [readerData, setReaderData] = useState<ReaderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadChapter() {
      setLoading(true);
      setError("");
      setReaderData(null);
      setCurrentPage(0);

      try {
        const response = await fetch(
          `/api/reader/chapter?series=${encodeURIComponent(
            seriesSlug
          )}&chapter=${encodeURIComponent(chapterSlug)}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to load this chapter."
          );
        }

        if (!cancelled) {
          setReaderData(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong while loading the chapter."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadChapter();

    return () => {
      cancelled = true;
    };
  }, [seriesSlug, chapterSlug]);

  const pages = readerData?.pages ?? [];
  const currentPageData = pages[currentPage];

  // Keyboard navigation between pages
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (mode !== "horizontal" || pages.length === 0) return;

      if (
        event.key !== "ArrowLeft" &&
        event.key !== "ArrowRight"
      ) {
        return;
      }

      event.preventDefault();

      if (event.key === "ArrowLeft") {
        setCurrentPage((current) =>
          Math.min(pages.length - 1, current + 1)
        );
      } else {
        setCurrentPage((current) =>
          Math.max(0, current - 1)
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [mode, pages.length]);

  function previousPage() {
    setCurrentPage((page) => Math.max(0, page - 1));
  }

  function nextPage() {
    setCurrentPage((page) =>
      Math.min(pages.length - 1, page + 1)
    );
  }

  function openChapter(slug: string) {
    window.location.href = `/read/${encodeURIComponent(
      seriesSlug
    )}/${encodeURIComponent(slug)}`;
  }

  function backToManga() {
    window.location.href = `/manga/${encodeURIComponent(seriesSlug)}`;
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-sm text-gray-400">
          Loading chapter...
        </p>
      </main>
    );
  }

  if (error || !readerData) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
        <h1 className="text-2xl font-semibold">
          Chapter unavailable
        </h1>

        <p className="max-w-md text-sm text-gray-400">
          {error || "The requested chapter could not be found."}
        </p>

        <button
          onClick={() => window.history.back()}
          className="rounded-lg bg-white px-5 py-2 text-sm font-medium text-black hover:bg-gray-200"
        >
          Go Back
        </button>
      </main>
    );
  }

  const previousChapter = readerData.navigation?.previous ?? null;
  const nextChapter = readerData.navigation?.next ?? null;

  return (
    <main className="min-h-screen bg-black text-white">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold sm:text-base">
              {readerData.series.title}
            </h1>

            <p className="truncate text-xs text-gray-400">
              {readerData.chapter.title ||
                readerData.chapter.chapter_number}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => setMode("vertical")}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                mode === "vertical"
                  ? "bg-white text-black"
                  : "bg-white/10 text-gray-300 hover:bg-white/20"
              }`}
            >
              Vertical
            </button>

            <button
              onClick={() => setMode("horizontal")}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                mode === "horizontal"
                  ? "bg-white text-black"
                  : "bg-white/10 text-gray-300 hover:bg-white/20"
              }`}
            >
              Horizontal
            </button>
          </div>
        </div>
      </header>

      {pages.length === 0 ? (
        <div className="flex min-h-[70vh] items-center justify-center px-6 text-center text-gray-400">
          No pages are available in this chapter yet.
        </div>
      ) : mode === "vertical" ? (
        <section className="mx-auto flex max-w-5xl flex-col items-center">
          {pages.map((page) => (
            <img
              key={page.id}
              src={page.url}
              alt={`Page ${page.page_number}`}
              className="mx-auto block h-auto w-auto max-w-full"
              loading={page.page_number <= 2 ? "eager" : "lazy"}
            />
          ))}
        </section>
      ) : (
        <section className="flex min-h-[calc(100vh-65px)] flex-col items-center justify-center px-4 py-6">
          <div className="flex w-full max-w-6xl flex-1 items-center justify-center">
            {currentPageData && (
              <img
                key={currentPageData.id}
                src={currentPageData.url}
                alt={`Page ${currentPageData.page_number}`}
                className="max-h-[85vh] w-auto max-w-full object-contain"
              />
            )}
          </div>

          <div className="mt-5 flex w-full max-w-xl items-center justify-between gap-4">
            <button
              onClick={previousPage}
              disabled={currentPage === 0}
              className="rounded-lg bg-white/10 px-5 py-3 text-sm font-medium hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
            >
              Previous
            </button>

            <span className="text-sm text-gray-400">
              Page {currentPage + 1} / {pages.length}
            </span>

            <button
              onClick={nextPage}
              disabled={currentPage >= pages.length - 1}
              className="rounded-lg bg-white/10 px-5 py-3 text-sm font-medium hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
            >
              Next
            </button>
          </div>
        </section>
      )}

      {/* Chapter navigation */}
      <footer className="border-t border-white/10 bg-zinc-950 px-4 py-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <button
            onClick={() =>
              previousChapter &&
              openChapter(previousChapter.slug)
            }
            disabled={!previousChapter}
            className="rounded-lg border border-white/15 px-5 py-3 text-sm font-medium transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
          >
            ← Previous Chapter
          </button>

          <span className="text-center text-xs text-gray-500">
            {readerData.chapter.chapter_number}
          </span>

          {nextChapter ? (
            <button
              onClick={() => openChapter(nextChapter.slug)}
              className="rounded-lg border border-white/15 px-5 py-3 text-sm font-medium transition hover:bg-white/10"
            >
              Next Chapter →
            </button>
          ) : (
            <button
              onClick={backToManga}
              className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-gray-200"
            >
              Back to Manga
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
