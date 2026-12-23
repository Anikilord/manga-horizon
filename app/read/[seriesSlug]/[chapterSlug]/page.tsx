
import { Suspense } from "react";
import MangaReaderClient from "./reader-client";

type PageProps = {
  params: Promise<{
    seriesSlug: string;
    chapterSlug: string;
  }>;
};

async function ReaderContent({ params }: PageProps) {
  const { seriesSlug, chapterSlug } = await params;

  return (
    <MangaReaderClient
      seriesSlug={seriesSlug}
      chapterSlug={chapterSlug}
    />
  );
}

export default function ReaderPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-black text-white">
          Loading reader...
        </main>
      }
    >
      <ReaderContent params={params} />
    </Suspense>
  );
}
