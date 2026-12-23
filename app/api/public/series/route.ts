import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

export async function GET() {
  try {
    const supabase = createPublicClient();

    const { data: series, error: seriesError } = await supabase
      .from("manga_series")
      .select("*")
      .eq("title", "The Pearl of Wishes")
      .eq("status", "published")
      .single();

    if (seriesError || !series) {
      console.error("Public manga details error:", seriesError);

      return NextResponse.json(
        { error: "Manga not found." },
        { status: 404 }
      );
    }

    const { data: chapters, error: chaptersError } = await supabase
      .from("manga_chapters")
      .select(
        "id, series_id, chapter_number, title, description, status, published_at"
      )
      .eq("series_id", series.id)
      .eq("status", "published")
      .order("created_at", { ascending: true });

    if (chaptersError) {
      console.error("Public manga chapters error:", chaptersError);

      return NextResponse.json(
        { error: "Could not load published chapters." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        series,
        chapters: chapters || [],
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Public manga details error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}