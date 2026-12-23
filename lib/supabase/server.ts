import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

export async function GET() {
  try {
    const supabase = createPublicClient();

    const { data: series, error: seriesError } = await supabase
      .from("manga_series")
      .select("*")
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (seriesError) {
      console.error("Public series list error:", seriesError);
      return NextResponse.json(
        { error: "Could not load manga series." },
        { status: 500 }
      );
    }

    const seriesIds = (series || []).map((item) => item.id);

    let chapters: {
      id: string;
      series_id: string;
      chapter_number: string;
      title: string | null;
      description: string | null;
      status: string;
      published_at: string | null;
    }[] = [];

    if (seriesIds.length > 0) {
      const { data: chapterData, error: chapterError } = await supabase
        .from("manga_chapters")
        .select(
          "id, series_id, chapter_number, title, description, status, published_at"
        )
        .in("series_id", seriesIds)
        .eq("status", "published")
        .order("published_at", { ascending: false });

      if (chapterError) {
        console.error("Public chapter list error:", chapterError);
        return NextResponse.json(
          { error: "Could not load published chapters." },
          { status: 500 }
        );
      }

      chapters = chapterData || [];
    }

    const result = (series || []).map((item) => {
      const latestChapter = chapters.find(
        (chapter) => chapter.series_id === item.id
      );

      return {
        ...item,
        latest_chapter: latestChapter
          ? {
              id: latestChapter.id,
              chapter_number: latestChapter.chapter_number,
              title: latestChapter.title,
              description: latestChapter.description,
              published_at: latestChapter.published_at,
            }
          : null,
      };
    });

    return NextResponse.json(
      { series: result },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Public series list error:", error);

    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while loading the manga library.",
      },
      { status: 500 }
    );
  }
}