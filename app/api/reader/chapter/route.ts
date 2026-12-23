
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function chapterNumberFromSlug(value: string) {
  const match = value.match(/^chapter-(\d+)$/i);

  if (!match) return value.replace(/-/g, " ");

  return `Chapter ${match[1].padStart(2, "0")}`;
}

function chapterSlugFromNumber(value: string) {
  const match = value.match(/(\d+)/);

  if (!match) return "";

  return `chapter-${Number(match[1])}`;
}

export async function GET(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email_confirmed_at) {
    return NextResponse.json(
      {
        error:
          "Please sign in with a confirmed email address to read manga.",
      },
      { status: 401 }
    );
  }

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
      {
        error:
          "Your account does not have permission to read manga.",
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);

  const seriesSlug = searchParams.get("series") || "";
  const chapterSlug = searchParams.get("chapter") || "";

  if (!seriesSlug || !chapterSlug) {
    return NextResponse.json(
      { error: "Series and chapter are required." },
      { status: 400 }
    );
  }

  const { data: seriesRows, error: seriesError } = await supabase
    .from("manga_series")
    .select("id, title, reading_direction")
    .limit(500);

  if (seriesError) {
    return NextResponse.json(
      { error: seriesError.message },
      { status: 500 }
    );
  }

  const series = (seriesRows || []).find(
    (item: { title: string }) =>
      slugify(item.title) === seriesSlug
  );

  if (!series) {
    return NextResponse.json(
      { error: "Manga series not found." },
      { status: 404 }
    );
  }

  // Load all published chapters in this series.
  const { data: chapters, error: chaptersError } = await supabase
    .from("manga_chapters")
    .select(
      "id, chapter_number, title, description, status, published_at"
    )
    .eq("series_id", series.id)
    .eq("status", "published")
    .order("created_at", { ascending: true });

  if (chaptersError) {
    return NextResponse.json(
      { error: chaptersError.message },
      { status: 500 }
    );
  }

  const publishedChapters = chapters || [];
  const chapterNumber = chapterNumberFromSlug(chapterSlug);

  const currentIndex = publishedChapters.findIndex(
    (item) => item.chapter_number === chapterNumber
  );

  if (currentIndex === -1) {
    return NextResponse.json(
      { error: "Chapter not found." },
      { status: 404 }
    );
  }

  const chapter = publishedChapters[currentIndex];

  const previousChapter =
    currentIndex > 0
      ? publishedChapters[currentIndex - 1]
      : null;

  const nextChapter =
    currentIndex < publishedChapters.length - 1
      ? publishedChapters[currentIndex + 1]
      : null;

  // Load chapter pages.
  const { data: pageRows, error: pagesError } = await supabase
    .from("manga_pages")
    .select("id, page_number, storage_path")
    .eq("chapter_id", chapter.id)
    .order("page_number", { ascending: true });

  if (pagesError) {
    return NextResponse.json(
      { error: pagesError.message },
      { status: 500 }
    );
  }

  // Generate signed URLs for available pages.
  const results = await Promise.all(
    (pageRows || []).map(async (page) => {
      const { data: signed, error } = await supabase.storage
        .from("manga-pages")
        .createSignedUrl(page.storage_path, 60 * 30);

      if (error || !signed?.signedUrl) {
        return null;
      }

      return {
        id: page.id,
        page_number: page.page_number,
        url: signed.signedUrl,
      };
    })
  );

  const availablePages = results.filter(
    (page): page is NonNullable<typeof page> => page !== null
  );

  return NextResponse.json({
    series: {
      title: series.title,
      reading_direction: series.reading_direction,
    },

    chapter,

    pages: availablePages,

    navigation: {
      previous: previousChapter
        ? {
            chapter_number: previousChapter.chapter_number,
            slug: chapterSlugFromNumber(
              previousChapter.chapter_number
            ),
          }
        : null,

      next: nextChapter
        ? {
            chapter_number: nextChapter.chapter_number,
            slug: chapterSlugFromNumber(
              nextChapter.chapter_number
            ),
          }
        : null,
    },
  });
}
