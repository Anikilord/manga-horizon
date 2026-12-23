
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();

    // Проверка на потребителя
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please sign in with a confirmed email address." },
        { status: 401 }
      );
    }

    // Проверка на ролята
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (
      profileError ||
      !profile ||
      !["reader", "creator", "admin"].includes(profile.role)
    ) {
      return NextResponse.json(
        { error: "Your account does not have permission to view manga." },
        { status: 403 }
      );
    }

    // Извличане на всички публикувани заглавия
    const { data: seriesRows, error: seriesError } = await supabase
      .from("manga_series")
      .select(
        "id, title, description, genres, language, series_status, reading_direction, cover_path, created_at, updated_at"
      )
      .eq("status", "published")
      .order("updated_at", { ascending: false });

    if (seriesError) {
      return NextResponse.json(
        { error: seriesError.message },
        { status: 500 }
      );
    }

    const series = seriesRows || [];

    if (series.length === 0) {
      return NextResponse.json({ series: [] });
    }

    // Извличане на публикуваните глави
    const seriesIds = series.map((item) => item.id);

    const { data: chapters, error: chaptersError } = await supabase
      .from("manga_chapters")
      .select("id, series_id, chapter_number, title, published_at")
      .in("series_id", seriesIds)
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (chaptersError) {
      return NextResponse.json(
        { error: chaptersError.message },
        { status: 500 }
      );
    }

    // Подготовка на резултатите за Explore
    const result = await Promise.all(
      series.map(async (item) => {
        const itemChapters = (chapters || []).filter(
          (chapter) => chapter.series_id === item.id
        );

        let coverUrl: string | null = null;

        if (item.cover_path) {
          const { data: signedCover } = await supabase.storage
            .from("manga-covers")
            .createSignedUrl(item.cover_path, 3600);

          coverUrl = signedCover?.signedUrl || null;
        }

        return {
          id: item.id,
          title: item.title,
          description: item.description,
          genres: item.genres,
          language: item.language,
          series_status: item.series_status,
          reading_direction: item.reading_direction,
          created_at: item.created_at,
          updated_at: item.updated_at,
          cover_url: coverUrl,
          chapter_count: itemChapters.length,
          latest_chapter: itemChapters[0] || null,
        };
      })
    );

    return NextResponse.json({ series: result });
  } catch (error) {
    console.error("Public series list error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
